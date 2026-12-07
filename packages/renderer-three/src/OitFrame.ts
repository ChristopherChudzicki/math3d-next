import {
  BlendMode,
  CustomBlending,
  DepthTexture,
  FloatType,
  HalfFloatType,
  Mesh,
  NoBlending,
  NodeMaterial,
  OneFactor,
  OneMinusSrcColorFactor,
  OrthographicCamera,
  PerspectiveCamera,
  QuadMesh,
  RGFormat,
  RedFormat,
  RenderTarget,
  Vector2,
} from "three/webgpu";
import type { Camera, Node, Scene, WebGPURenderer } from "three/webgpu";
import {
  Fn,
  cameraViewMatrix,
  clamp,
  abs,
  diffuseColor,
  exp,
  float,
  ivec2,
  mix,
  mrt,
  output,
  pow,
  screenCoordinate,
  smoothstep,
  texture,
  uniform,
  vec2,
  vec4,
} from "three/tsl";
import { accumulatingLast } from "./drawOrder";
import { itemId } from "./items";
import { viewZ, zBiasOf } from "./shader/depthStyle";
import { accumulates } from "./shader/material";

/**
 * How fast a translucent fragment's share of the blended color falls with
 * depth: e^NEARNESS_GAIN per scene radius. At 0 every layer counts alike and
 * nothing says which is in front; much higher and a far layer's color is lost
 * behind any near one.
 */
const NEARNESS_GAIN = 4;

/**
 * An orthographic view draws behind the camera too, so its records measure
 * depth from a point this many visible half-heights behind the camera, or
 * from the scene's far side if that is farther back. A float is precise to a
 * share of its value, so the point sits no farther back than it needs to; a
 * fragment behind it records 0.
 */
const ORTHO_EYE = 128;

/**
 * How far behind a pixel's nearest translucent depth a fragment leaves the
 * front layer for the blend, in scene radii: its zone. A fragment of the item
 * nearest there gets `SAME_ITEM_ZONE`, deep enough for the disagreement of
 * its own triangles at a grazing angle. Any other gets `OTHER_ITEM_ZONE`, so
 * two items drawn on one shape don't stripe where their triangles disagree.
 */
const SAME_ITEM_ZONE = 0.004;
const OTHER_ITEM_ZONE = 0.001;

/**
 * In the record, each unit of `zBias` moves a fragment this many of
 * `OTHER_ITEM_ZONE` toward the viewer, up to `BIAS_CAP` units either way: a
 * fixed distance in the scene, so a bias orders coincident items at any zoom.
 */
const BIAS_STEP = 1.5;
const BIAS_CAP = 4;

/** The scene radii a unit of `zBias` moves a record. */
const BIAS_UNIT = BIAS_STEP * OTHER_ITEM_ZONE;

/** The share of its zone a fragment lies behind before it starts to leave. */
const ZONE_FROM = 0.25;

/**
 * A front-layer fragment's color weight is e^(-FRONT_SHARPNESS d), d the
 * scene radii it lies behind the nearest depth, so the nearer surface wins,
 * but never below 1 - the nearest alpha, the weight an over-composite gives
 * the layer behind.
 */
const FRONT_SHARPNESS = 8000;

/** The layer of the marks that accumulate, which alone draw the nearest depth. */
const ACCUMULATING_LAYER = 1;

/**
 * `accumulating` in the shader of a material that accumulates, `rest` in any
 * other. three builds a pass's outputs into each material's shader, handing
 * a `Fn` with no inputs the builder.
 */
const byMaterial = <T extends "float" | "vec4">(
  accumulating: Node<T>,
  rest: Node<T>,
): Node<T> =>
  // three types the call's result conditionally on the callback's, which
  // TypeScript can't resolve for a generic `T`.
  Fn((builder) =>
    accumulates(builder.material) ? accumulating : rest,
  )() as Node<T>;

const added = new BlendMode(CustomBlending);
added.blendSrc = OneFactor;
added.blendDst = OneFactor;

// a + dst (1 - a): the share of a pixel that accumulating fragments cover.
const covered = new BlendMode(CustomBlending);
covered.blendSrc = OneFactor;
covered.blendDst = OneMinusSrcColorFactor;

/**
 * Splits a fragment's alpha between the front layer and the blend, by how far
 * it lies `behind` the pixel's nearest translucent depth, in scene radii:
 * wholly front at that depth or nearer (as where nothing translucent covers
 * the pixel's center, whose depth reads the cleared 1), wholly blend its
 * `zone` or more behind it, and (1 - front)(1 - blend) = 1 - alpha
 * throughout. `weight` is the front part's color weight (`FRONT_SHARPNESS`).
 */
const splitAlpha = (
  behind: Node<"float">,
  zone: Node<"float">,
  alpha: Node<"float">,
  nearestAlpha: Node<"float">,
) => {
  const frontShare = float(1).sub(smoothstep(ZONE_FROM, 1, behind.div(zone)));
  const clear = float(1).sub(alpha).max(1e-6);
  return {
    front: float(1).sub(pow(clear, frontShare)),
    blend: float(1).sub(pow(clear, float(1).sub(frontShare))),
    // 1e-4, where the nearest alpha reads back as 1, keeps the weight
    // representable in the half-float `front` attachment.
    weight: exp(behind.max(0).mul(-FRONT_SHARPNESS)).max(
      float(1).sub(nearestAlpha).max(1e-4),
    ),
  };
};

/**
 * Puts the scene's visible meshes that accumulate on `ACCUMULATING_LAYER`,
 * and the rest off it; true if any does. Marks come and go, and swap
 * materials as their opacity changes, so this runs every frame.
 */
const markAccumulating = (scene: Scene): boolean => {
  let any = false;
  scene.traverseVisible((object) => {
    if (!(object instanceof Mesh)) return;
    const { material } = object;
    const accumulating = Array.isArray(material)
      ? material.some(accumulates)
      : accumulates(material);
    any ||= accumulating;
    if (accumulating) object.layers.enable(ACCUMULATING_LAYER);
    else object.layers.disable(ACCUMULATING_LAYER);
  });
  return any;
};

/**
 * The first draw: the marks that accumulate, alone, one sample per pixel. A
 * depth buffer of their own keeps the nearest `record` at each pixel's
 * center, and a color attachment keeps that fragment's item id and alpha.
 * The depth buffer clears to 1, which no record in front of the far plane
 * reaches.
 */
class NearestDepth {
  private readonly target = new RenderTarget(1, 1);

  private readonly depth = new DepthTexture(1, 1, FloatType);

  private readonly outputs: ReturnType<typeof mrt>;

  /**
   * `record`: the value a fragment writes as its depth, in [0, 1]; `item`:
   * its item's id; `alpha`: its alpha.
   */
  constructor(
    record: Node<"float">,
    item: Node<"float">,
    alpha: Node<"float">,
  ) {
    this.target.depthTexture = this.depth;
    const [itemAndAlpha] = this.target.textures;
    itemAndAlpha.name = "itemAndAlpha";
    itemAndAlpha.format = RGFormat;
    itemAndAlpha.type = HalfFloatType;
    // The depth test keeps the nearest fragment's id and alpha, unblended.
    this.outputs = mrt({ itemAndAlpha: vec2(item, alpha), depth: record })
      .setBlendMode("itemAndAlpha", new BlendMode(NoBlending))
      .setClearColor("itemAndAlpha", 0x000000, 0);
  }

  /** After a `draw`: the nearest record at each pixel, or 1 for none. */
  get depthTexture(): DepthTexture {
    return this.depth;
  }

  /**
   * After a `draw`: the nearest fragment's item id and alpha at each pixel,
   * or 0 and 0.
   */
  get itemAndAlphaTexture(): RenderTarget["texture"] {
    return this.target.texture;
  }

  /** Draws the marks on `ACCUMULATING_LAYER`, each writing depth. */
  draw(
    renderer: WebGPURenderer,
    scene: Scene,
    camera: Camera,
    size: Vector2,
  ): void {
    this.target.setSize(size.x, size.y);
    renderer.setRenderTarget(this.target);
    renderer.setMRT(this.outputs);
    const { mask } = camera.layers;
    camera.layers.set(ACCUMULATING_LAYER);
    // Accumulating materials write no depth (`shader/material.ts`); turn it
    // on for this draw alone.
    const previous = renderer.getRenderObjectFunction();
    renderer.setRenderObjectFunction((...args) => {
      const material = args[4];
      const { depthWrite } = material;
      material.depthWrite = true;
      try {
        if (previous) previous.call(renderer, ...args);
        else renderer.renderObject(...args);
      } finally {
        material.depthWrite = depthWrite;
      }
    });
    try {
      renderer.render(scene, camera);
    } finally {
      renderer.setRenderObjectFunction(previous);
      // eslint-disable-next-line no-param-reassign
      camera.layers.mask = mask;
    }
  }

  dispose(): void {
    this.depth.dispose();
    this.target.dispose();
  }
}

/**
 * Draws a scene with order-independent transparency as a composite of three
 * layers: the opaque marks, a weighted blend of translucent fragments
 * (McGuire and Bavoil), and, with `front`, the nearest translucent fragments
 * over that blend at their own alpha: the core and tail of hybrid
 * transparency (Maule et al., I3D 2013), with a core of one layer.
 *
 * The pass is ours: three's `OITPassNode` addon has no exact front layer, and
 * its two render targets share a depth texture, which WebGL2 can't
 * multisample, so thin gridlines break into dots there. ADR-0009 has the
 * reasoning and, for `blend`, the way back to the addon.
 *
 * With `front`, a first draw (`NearestDepth`) keeps each pixel's nearest
 * translucent depth. The main draw writes one multisampled target's
 * attachments, one per layer: a mark that accumulates (see `accumulates`)
 * writes `sum` and `coverage`, and with `front` its share there; any other
 * writes `output`. Each writes zeros to the attachments that aren't its own,
 * which changes nothing there. Accumulating marks draw last
 * (`accumulatingLast`), so they test against the others' depth. The colors
 * composite unconverted, as sRGB values.
 */
export class OitFrame {
  private readonly target: RenderTarget;

  private readonly outputs: ReturnType<typeof mrt>;

  /** With `front`: the first draw. */
  private readonly nearestDepth: NearestDepth | null = null;

  private readonly compositeMaterial = new NodeMaterial();

  private readonly composite = new QuadMesh(this.compositeMaterial);

  /** The scene's radius around the origin, in view units. */
  private readonly radius = uniform(1);

  /** The eye's view z: 0, or behind an orthographic camera (`ORTHO_EYE`). */
  private readonly eyeZ = uniform(0);

  /** Scales a fragment's depth in front of the eye to 1 at the far plane. */
  private readonly recordScale = uniform(1);

  private readonly size = new Vector2();

  /**
   * What keeps the pass from drawing on the renderer's backend, once that is
   * up, or null. It needs each attachment blended its own way and a
   * multisampled half-float one; without the first, translucent marks vanish.
   */
  static obstacle(renderer: WebGPURenderer): string | null {
    const { backend } = renderer;
    if ("isWebGPUBackend" in backend) {
      // Untyped. three sets it for a device in WebGPU's compatibility mode,
      // where it blends every attachment as the material does.
      return "compatibilityMode" in backend && backend.compatibilityMode
        ? "WebGPU is in compatibility mode"
        : null;
    }
    // The context three made: a canvas hands out one per type.
    const gl = renderer.domElement.getContext("webgl2");
    if (!gl) return "no WebGL2 context";
    const missing = ["OES_draw_buffers_indexed", "EXT_color_buffer_float"].find(
      (name) => gl.getExtension(name) === null,
    );
    if (missing) return `${missing} is missing`;
    // With it three attaches multisampled textures, a path this pass's
    // multi-attachment targets are untested on.
    return gl.getExtension("WEBGL_multisampled_render_to_texture") === null
      ? null
      : "WEBGL_multisampled_render_to_texture is present";
  }

  /**
   * `front`: composite the nearest translucent fragments exactly, over the
   * blend of the rest. Without it every translucent fragment blends, in one
   * draw.
   */
  constructor(
    private readonly renderer: WebGPURenderer,
    private readonly scene: Scene,
    { front }: { front: boolean },
  ) {
    const { samples } = renderer;
    this.target = new RenderTarget(1, 1, {
      count: front ? 4 : 3,
      samples,
      // Nothing reads depth after the draw.
      resolveDepthBuffer: false,
    });
    const [color, sum, coverage, frontColor] = this.target.textures;
    color.name = "output";
    sum.name = "sum";
    sum.type = HalfFloatType;
    coverage.name = "coverage";
    coverage.format = front ? RGFormat : RedFormat;

    // The blend's weight is relative to the scene, so a layer's share of the
    // color is the same at any zoom and projection.
    const origin = cameraViewMatrix.mul(vec4(0, 0, 0, 1)).z;
    const relativeDepth = viewZ.sub(origin).div(this.radius);
    const nearness = clamp(relativeDepth, -1.5, 1.5);
    const gain = exp(nearness.mul(NEARNESS_GAIN));
    // `output.a` reads 1 in the first draw, whose `output` takes the type of
    // its two-channel first attachment.
    const alpha = diffuseColor.a;

    let split: ReturnType<typeof splitAlpha> | null = null;
    if (front) {
      frontColor.name = "front";
      frontColor.type = HalfFloatType;
      // Both draws compute a fragment's record from the same nodes, in two
      // shaders, so the nearest fragment finds its own value to within
      // rounding: a `behind` of about 0, all `splitAlpha` needs.
      const step = clamp(zBiasOf, -BIAS_CAP, BIAS_CAP)
        .mul(BIAS_UNIT)
        .mul(this.radius);
      const record = this.eyeZ
        .sub(viewZ.add(step))
        .mul(this.recordScale)
        .max(0);
      const item = uniform(0).onObjectUpdate(({ object }) =>
        object ? itemId(object) : 0,
      );
      this.nearestDepth = new NearestDepth(record, item, alpha);
      // On WebGL2 three flips y twice here, in `screenCoordinate` and in
      // `load` from a render target, and the two cancel.
      const here = ivec2(screenCoordinate);
      const nearest = texture(this.nearestDepth.depthTexture).load(here).x;
      const nearestItemAndAlpha = texture(
        this.nearestDepth.itemAndAlphaTexture,
      ).load(here);
      const nearestItem = nearestItemAndAlpha.x;
      const zone = abs(nearestItem.sub(item))
        .lessThan(0.5)
        .select(SAME_ITEM_ZONE, OTHER_ITEM_ZONE);
      const behind = record.sub(nearest).div(this.radius.mul(this.recordScale));
      split = splitAlpha(behind, zone, alpha, nearestItemAndAlpha.y);
    }

    // A mark writes zeros to the attachments that aren't its own. Blended,
    // as all are on WebGPU, a zero adds nothing. three's WebGL2 backend
    // writes an opaque mark's unblended, before any mark accumulates, so the
    // clear values must be zero too: `coverage` stores coverage, not three's
    // revealage, which clears to one.
    const blendAlpha = split?.blend ?? alpha;
    const outputs = mrt({
      // Zero alpha under the material's own blend leaves the color as it is.
      output: byMaterial(vec4(0), output),
      sum: byMaterial(
        vec4(output.rgb.mul(blendAlpha), blendAlpha).mul(blendAlpha.mul(gain)),
        vec4(0),
      ),
      coverage: split
        ? byMaterial(vec4(split.blend, split.front, 0, 0), vec4(0))
        : byMaterial(alpha, float(0)),
    })
      .setBlendMode("sum", added)
      .setBlendMode("coverage", covered)
      .setClearColor("sum", 0x000000, 0)
      .setClearColor("coverage", 0x000000, 0);
    this.outputs = split
      ? outputs.merge(
          mrt({
            front: byMaterial(
              vec4(output.rgb.mul(split.front), split.front).mul(split.weight),
              vec4(0),
            ),
          })
            .setBlendMode("front", added)
            .setClearColor("front", 0x000000, 0),
        )
      : outputs;

    const opaque = texture(color);
    const blended = texture(sum);
    const cover = texture(coverage);
    const underFront = mix(
      opaque.rgb,
      blended.rgb.div(blended.a.max(1e-5)),
      cover.r,
    );
    let composited = underFront;
    if (split) {
      const frontLayer = texture(frontColor);
      composited = mix(
        underFront,
        frontLayer.rgb.div(frontLayer.a.max(1e-5)),
        cover.g,
      );
    }
    this.compositeMaterial.fragmentNode = vec4(composited, opaque.a);
    this.compositeMaterial.depthTest = false;
    this.compositeMaterial.depthWrite = false;

    renderer.setTransparentSort(accumulatingLast);
  }

  setRadius(radius: number): void {
    this.radius.value = radius;
  }

  render(camera: PerspectiveCamera | OrthographicCamera): void {
    const { renderer, scene, target, size } = this;
    // With nothing to accumulate the composite would only copy `output`.
    if (!markAccumulating(scene)) {
      renderer.render(scene, camera);
      return;
    }
    renderer.getDrawingBufferSize(size);
    // A projection's y scale: 1 / tan(fov / 2), or 1 / the half-height.
    const yScale = camera.projectionMatrix.elements[5];
    const perspective = camera instanceof PerspectiveCamera;
    camera.updateMatrixWorld();
    // The view z of the scene's far side behind the camera, if it reaches
    // back that far, plus the largest `zBias` step toward the camera.
    const farSide =
      camera.matrixWorldInverse.elements[14] +
      this.radius.value * (1 + BIAS_CAP * BIAS_UNIT);
    const eyeZ = perspective ? 0 : Math.max(ORTHO_EYE / yScale, farSide);
    this.eyeZ.value = eyeZ;
    this.recordScale.value = 1 / (eyeZ + camera.far);
    target.setSize(size.x, size.y);
    this.nearestDepth?.draw(renderer, scene, camera, size);
    renderer.setRenderTarget(target);
    renderer.setMRT(this.outputs);
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    renderer.setMRT(null);
    this.composite.render(renderer);
  }

  dispose(): void {
    this.target.dispose();
    this.nearestDepth?.dispose();
    this.compositeMaterial.dispose();
  }
}

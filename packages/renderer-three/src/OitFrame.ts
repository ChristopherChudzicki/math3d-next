import {
  BlendMode,
  CustomBlending,
  HalfFloatType,
  MaxEquation,
  Mesh,
  NodeMaterial,
  OneFactor,
  OneMinusSrcColorFactor,
  QuadMesh,
  RGFormat,
  RedFormat,
  RenderTarget,
  Vector2,
} from "three/webgpu";
import type {
  Camera,
  Node,
  Scene,
  Texture,
  WebGPURenderer,
} from "three/webgpu";
import {
  Fn,
  cameraViewMatrix,
  clamp,
  exp,
  float,
  ivec2,
  log,
  mix,
  mrt,
  output,
  pow,
  screenCoordinate,
  smoothstep,
  texture,
  uniform,
  vec4,
} from "three/tsl";
import { accumulatingLast } from "./drawOrder";
import { unbiasedViewZ } from "./shader/depthStyle";
import { accumulates } from "./shader/material";

/**
 * How fast a translucent fragment's share of the blended color falls with
 * depth: e^NEARNESS_GAIN per scene radius. At 0 every layer counts alike and
 * nothing says which is in front; much higher and a far layer's color is lost
 * behind any near one.
 */
const NEARNESS_GAIN = 4;

/**
 * Scene radii behind a pixel's nearest translucent depth over which a
 * fragment leaves the front layer for the blend. Half float stores the depth
 * to about 0.0005 radii, so `FRONT_FROM` can't be much lower.
 */
const FRONT_FROM = 0.001;
const FRONT_TO = 0.004;

/**
 * Within the front layer, a fragment's weight falls by e per 1 /
 * FRONT_SHARPNESS radii behind the nearest depth, so where two surfaces meet
 * the nearer one's color wins: by e^8 at `FRONT_TO`. The depth's rounding
 * is the same for every fragment of a pixel and cancels in the layer's ratio.
 */
const FRONT_SHARPNESS = 8 / FRONT_TO;

/** The nearest depth's clamp, in scene radii: e^8 fits a half float. */
const DEPTH_RANGE = 8;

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

// max(src, dst): the nearest fragment's encoded depth.
const nearest = new BlendMode(CustomBlending);
nearest.blendEquation = MaxEquation;
nearest.blendSrc = OneFactor;
nearest.blendDst = OneFactor;

/**
 * Splits a fragment's alpha between the front layer and the blend, by how far
 * it lies behind the nearest translucent depth that `recorded` holds: wholly
 * front at that depth, wholly blend `FRONT_TO` or more behind it, and
 * (1 - front)(1 - blend) = 1 - alpha throughout.
 */
const splitAlpha = (
  recorded: Texture,
  depth: Node<"float">,
  alpha: Node<"float">,
) => {
  // Averaged over the pixel's samples: x is the mean of exp(depth) where a
  // translucent fragment was, y the share of samples that had one. On WebGL2
  // three flips y twice here, in `screenCoordinate` and in `load` from a
  // render target, and the two cancel.
  const { x, y } = texture(recorded).load(ivec2(screenCoordinate));
  const behind = y.lessThan(0.01).select(float(0), log(x.div(y)).sub(depth));
  const frontShare = float(1).sub(smoothstep(FRONT_FROM, FRONT_TO, behind));
  const clear = float(1).sub(alpha).max(1e-6);
  return {
    front: float(1).sub(pow(clear, frontShare)),
    blend: float(1).sub(pow(clear, float(1).sub(frontShare))),
    // At a silhouette `behind` can be far below zero, where the weight would
    // overflow a half float (e^20 > 65504); from -FRONT_FROM it is at most e^2.
    nearness: exp(behind.max(-FRONT_FROM).mul(-FRONT_SHARPNESS)),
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
 * The first draw: the marks that accumulate, alone, into one max-blended
 * attachment that keeps each pixel's nearest translucent depth.
 */
class NearestDepth {
  private readonly target: RenderTarget;

  private readonly outputs: ReturnType<typeof mrt>;

  /** `depth`: a fragment's depth in scene radii, within `DEPTH_RANGE`. */
  constructor(samples: number, depth: Node<"float">) {
    // Its marks write no depth.
    this.target = new RenderTarget(1, 1, { samples, depthBuffer: false });
    const [recorded] = this.target.textures;
    recorded.name = "nearest";
    recorded.type = HalfFloatType;
    recorded.format = RGFormat;
    this.outputs = mrt({ nearest: vec4(exp(depth), 1, 0, 0) })
      .setBlendMode("nearest", nearest)
      .setClearColor("nearest", 0x000000, 0);
  }

  /** After a `draw`: x is exp(depth) times y, the share of samples covered. */
  get texture(): Texture {
    return this.target.textures[0];
  }

  /** Draws the marks on `ACCUMULATING_LAYER`. */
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
    try {
      renderer.render(scene, camera);
    } finally {
      // eslint-disable-next-line no-param-reassign
      camera.layers.mask = mask;
    }
  }

  dispose(): void {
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

    // Relative to the scene, so the same at any zoom and projection.
    const origin = cameraViewMatrix.mul(vec4(0, 0, 0, 1)).z;
    const relativeDepth = unbiasedViewZ.sub(origin).div(this.radius);
    const nearness = clamp(relativeDepth, -1.5, 1.5);
    const gain = exp(nearness.mul(NEARNESS_GAIN));
    const alpha = output.a;

    let split: ReturnType<typeof splitAlpha> | null = null;
    if (front) {
      frontColor.name = "front";
      frontColor.type = HalfFloatType;
      const depth = clamp(relativeDepth, -DEPTH_RANGE, DEPTH_RANGE);
      this.nearestDepth = new NearestDepth(samples, depth);
      split = splitAlpha(this.nearestDepth.texture, depth, alpha);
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
              vec4(output.rgb.mul(split.front), split.front).mul(
                split.front.mul(split.nearness),
              ),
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

  render(camera: Camera): void {
    const { renderer, scene, target, size } = this;
    // With nothing to accumulate the composite would only copy `output`.
    if (!markAccumulating(scene)) {
      renderer.render(scene, camera);
      return;
    }
    renderer.getDrawingBufferSize(size);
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

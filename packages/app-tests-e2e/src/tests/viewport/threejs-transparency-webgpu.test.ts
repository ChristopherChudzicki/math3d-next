import { expect } from "@playwright/test";
import { test } from "@/fixtures/users";
import type { SceneBuilder } from "@math3d/mock-api";
import { collectPageErrors } from "@/utils/collectPageErrors";
import { expectThreeViewport } from "@/utils/threeViewport";
import {
  FRONT_OVER_BACK_COLOR,
  crossing,
  expectDifferentColor,
  expectExactCrossing,
  expectRedToHideBlue,
  expectSameColor,
  frontOverBack,
  frontOverBackNear,
  narrowWindow,
  opaqueAmongAxes,
  overlapColor,
  pixelGap,
  redOverBlue,
  threeLayersOfOneItem,
  threeLayersOfThreeItems,
  translucentPair,
  underRed,
} from "@/utils/threeTransparency";
import { webgpuLaunchOptions } from "@/utils/webgpuLaunchOptions";

// Without an adapter three.js falls back to WebGL2, which
// `threejs-transparency.test.ts` covers.
test.use({ disable3d: false, launchOptions: webgpuLaunchOptions });

test("three.js order-independent transparency on WebGPU tests depth, also after a resize", async ({
  page,
  prepareScene,
}) => {
  // three.js reports WGSL and validation errors through console.error.
  const errors = collectPageErrors(page);
  const key = await prepareScene(redOverBlue().json());
  await page.goto(`/${key}?renderer=threejs&controls=0`);

  await expectThreeViewport(page);
  const canvas = page.getByTestId("scene").locator("canvas");
  await expect(canvas).toHaveAttribute("data-backend", "webgpu");
  await expect(canvas).toHaveAttribute("data-transparency", "oit");
  await expectRedToHideBlue(page);

  await narrowWindow(page);
  await expectRedToHideBlue(page);
  expect(errors).toEqual([]);
});

test("three.js order-independent transparency on WebGPU blends two translucent items alike in either zOrder", async ({
  page,
  prepareScene,
}) => {
  // It loads two scenes.
  test.slow();
  const errors = collectPageErrors(page);
  const canvas = page.getByTestId("scene").locator("canvas");
  const overlapWith = async (first: "blue" | "red") => {
    const key = await prepareScene(translucentPair(first).json());
    await page.goto(`/${key}?renderer=threejs&controls=0`);
    await expectThreeViewport(page);
    await expect(canvas).toHaveAttribute("data-backend", "webgpu");
    await expect(canvas).toHaveAttribute("data-transparency", "oit");
    return overlapColor(page);
  };

  const blueFirst = await overlapWith("blue");
  const redFirst = await overlapWith("red");
  expectSameColor(redFirst, blueFirst);
  expect(errors).toEqual([]);
});

test("three.js order-independent transparency on WebGPU composites the nearer of two translucent layers exactly", async ({
  page,
  prepareScene,
}) => {
  const errors = collectPageErrors(page);
  const key = await prepareScene(frontOverBack().json());
  await page.goto(`/${key}?renderer=threejs&controls=0`);
  await expectThreeViewport(page);
  await expect(page.getByTestId("scene").locator("canvas")).toHaveAttribute(
    "data-backend",
    "webgpu",
  );
  expectSameColor(await overlapColor(page), FRONT_OVER_BACK_COLOR);
  expect(errors).toEqual([]);
});

test("three.js order-independent transparency on WebGPU composites two items 0.0002 scene radii apart exactly", async ({
  page,
  prepareScene,
}) => {
  const errors = collectPageErrors(page);
  const key = await prepareScene(frontOverBackNear().json());
  await page.goto(`/${key}?renderer=threejs&controls=0`);
  await expectThreeViewport(page);
  await expect(page.getByTestId("scene").locator("canvas")).toHaveAttribute(
    "data-backend",
    "webgpu",
  );
  expectSameColor(await overlapColor(page), FRONT_OVER_BACK_COLOR);
  expect(errors).toEqual([]);
});

test("three.js order-independent transparency on WebGPU blends three sheets of one item 0.0005 scene radii apart, unlike three items", async ({
  page,
  prepareScene,
}) => {
  // It loads two scenes.
  test.slow();
  const errors = collectPageErrors(page);
  const overlapOf = async (scene: SceneBuilder) => {
    const key = await prepareScene(scene.json());
    await page.goto(`/${key}?renderer=threejs&controls=0`);
    await expectThreeViewport(page);
    await expect(page.getByTestId("scene").locator("canvas")).toHaveAttribute(
      "data-backend",
      "webgpu",
    );
    return overlapColor(page);
  };
  const threeItems = await overlapOf(threeLayersOfThreeItems());
  // A limit, not a goal: one item's sheets get the same-item zone, deeper
  // than their gaps, so all three share the front layer, where the third
  // weighs as much as the second. On WebGPU this alone fails if the item id
  // reads 0.
  expectDifferentColor(await overlapOf(threeLayersOfOneItem()), threeItems);
  expect(errors).toEqual([]);
});

test("three.js order-independent transparency on WebGPU composites two crossing layers exactly close to where they cross", async ({
  page,
  prepareScene,
}) => {
  // It fails if the nearest record, id and alpha are read mirrored top to
  // bottom, as a change in how three flips y on one backend would read them;
  // for the id and alpha alone it is the only WebGPU case that does.
  const errors = collectPageErrors(page);
  const key = await prepareScene(crossing().json());
  await page.goto(`/${key}?renderer=threejs&controls=0`);
  await expectThreeViewport(page);
  await expect(page.getByTestId("scene").locator("canvas")).toHaveAttribute(
    "data-backend",
    "webgpu",
  );
  await expectExactCrossing(page);
  expect(errors).toEqual([]);
});

test("three.js order-independent transparency on WebGPU draws a scene with nothing translucent as its composite would", async ({
  page,
  prepareScene,
}) => {
  // It loads two scenes.
  test.slow();
  const errors = collectPageErrors(page);
  const viewport = page.getByTestId("scene");
  const draw = async (scene: ReturnType<typeof opaqueAmongAxes>) => {
    const key = await prepareScene(scene.json());
    await page.goto(`/${key}?renderer=threejs&controls=0`);
    await expectThreeViewport(page);
    const canvas = viewport.locator("canvas");
    await expect(canvas).toHaveAttribute("data-backend", "webgpu");
    await expect(canvas).toHaveAttribute("data-transparency", "oit");
    return viewport.screenshot();
  };
  const direct = await draw(opaqueAmongAxes());
  // A translucent plane that no pixel shows still takes the composite.
  const composited = await draw(opaqueAmongAxes(underRed()));
  expect(await pixelGap(direct, composited)).toBe(0);
  expect(errors).toEqual([]);
});

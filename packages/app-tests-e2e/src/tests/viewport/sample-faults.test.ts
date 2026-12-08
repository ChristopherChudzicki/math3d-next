import { expect } from "@playwright/test";
import { SceneBuilder } from "@math3d/mock-api";
import { test } from "@/fixtures/users";
import { collectPageErrors } from "@/utils/collectPageErrors";
import { getByFieldLabel, getItemForm } from "@/utils/selectors";
import { coloredShare, expectThreeViewport } from "@/utils/threeViewport";

test.use({ disable3d: false });

test("graphs with no value on part of their domain draw the rest and say where", async ({
  page,
  prepareScene,
}) => {
  const errors = collectPageErrors(page);
  const scene = new SceneBuilder();
  const folder = scene.folder();
  folder.variable(
    { value: { type: "assignment", lhs: "f(x)", rhs: "[1, 2] + [1, 2, 3]" } },
    "f",
  );
  // The wrong shape for x > 0.
  folder.explicitSurface(
    {
      expr: {
        type: "function",
        params: ["x", "y"],
        rhs: "x > 0 ? [1, 2] : x + y",
      },
    },
    "surface",
  );
  // Throws for t > 0.
  folder.parametricCurve(
    {
      expr: {
        type: "function",
        params: ["t"],
        rhs: "t > 0 ? f(t) : [t, t, t]",
      },
    },
    "curve",
  );
  const key = await prepareScene(scene.json());
  await page.goto(`/${key}?renderer=threejs`);
  await expectThreeViewport(page);

  expect(await coloredShare(page)).toBeGreaterThan(0.05);

  const surface = getByFieldLabel(
    getItemForm(page, { id: "surface" }),
    "Expression",
    { exact: true },
  );
  await expect(surface).toHaveAttribute("aria-invalid", "true");
  await surface.focus();
  await expect(page.getByRole("tooltip")).toHaveText(
    /^At \(x, y\) = \(.+\): Expected a number, got a vector with 2 components$/,
  );

  const curve = getByFieldLabel(
    getItemForm(page, { id: "curve" }),
    "Expression",
    { exact: true },
  );
  await curve.focus();
  await expect(page.getByRole("tooltip")).toHaveText(
    /^At t = .+: Error evaluating f: /,
  );
  expect(errors).toEqual([]);
});

import { act } from "@testing-library/react";
import { SceneBuilder } from "@math3d/mock-api";
import { sampleFault } from "@math3d/validators";
import type { ImplicitSurfaceSpec, SurfaceSpec } from "@math3d/viewport-spec";
import { trackGraphicSpec } from "@/test_util/renderGraphicSpec";
import { actions } from "@/store/scene/state/scene.slice";
import { mathScopeId } from "@/store/scene/evaluation/mathScope";

type Store = ReturnType<typeof trackGraphicSpec>["store"];

const itemFunction = (params: string[], rhs: string) => ({
  type: "function" as const,
  params,
  rhs,
});

const ranges = (...exprs: string[]) => ({
  type: "array" as const,
  items: exprs.map((expr) => ({ type: "expr" as const, expr })),
});

const result = (store: Store, id: string, prop: string) =>
  store.mathScope.get().results.get(mathScopeId(id, prop));

const assignment = (lhs: string, rhs: string) => ({
  type: "assignment" as const,
  lhs,
  rhs,
});

/** A scene with `a = 1` for a domain to end at, and `b = 1` for an opacity. */
const sceneWithVariables = () => {
  const scene = new SceneBuilder();
  const folder = scene.folder();
  folder.variable({ value: assignment("a", "1") }, "a");
  folder.variable({ value: assignment("b", "1") }, "b");
  return { scene, folder };
};

const setVariable = (store: Store, name: string, rhs: string) =>
  act(() => {
    store.dispatch(
      actions.patchProperty({
        id: name,
        path: "/value",
        value: assignment(name, rhs),
      }),
    );
  });

/**
 * Asserts item `id`'s function `prop` has a fault, and that `a = 0`, which
 * moves the domain off the bad samples, clears it. `prop` isn't evaluated
 * again, so the fault isn't cleared by being another function's.
 */
const expectFaultUntilDomainMoves = (
  store: Store,
  id: string,
  prop: string,
) => {
  const f = result(store, id, prop);
  expect(sampleFault(f)).toBeDefined();
  setVariable(store, "a", "0");
  expect(result(store, id, prop)).toBe(f);
  expect(sampleFault(f)).toBeUndefined();
};

test("a parametric curve's fault is one in the domain it draws", () => {
  const { scene, folder } = sceneWithVariables();
  folder.parametricCurve(
    {
      expr: itemFunction(["t"], "t > 0 ? 1 : [t, t, t]"),
      domain: ranges("[-1, a]"),
    },
    "c",
  );
  const { store } = trackGraphicSpec(scene, "c");
  expectFaultUntilDomainMoves(store, "c", "expr");
});

test("a vector field's fault is one in the domain it draws", () => {
  const { scene, folder } = sceneWithVariables();
  folder.vectorField(
    {
      expr: itemFunction(["x", "y", "z"], "x > 0 ? 1 : [x, y, z]"),
      domain: ranges("[-1, a]", "[-1, 1]", "[-1, 1]"),
    },
    "f",
  );
  const { store } = trackGraphicSpec(scene, "f");
  expectFaultUntilDomainMoves(store, "f", "expr");
});

const rangeFunctions = (first: string, second: string) => ({
  type: "array" as const,
  items: [itemFunction(["v"], first), itemFunction(["u"], second)],
});

test("a surface's faults are ones in the domain it draws", () => {
  const { scene, folder } = sceneWithVariables();
  folder.parametricSurface(
    {
      color: "rainbow",
      opacity: "b",
      expr: itemFunction(["u", "v"], "u > 0 ? 1 : [u, v, 0]"),
      colorExpr: itemFunction(
        ["X", "Y", "Z", "u", "v"],
        "u > 0 ? [1, 2] : 0.5",
      ),
      domain: rangeFunctions("[-1, a]", "[0, 1]"),
    },
    "s",
  );
  const { store, specs } = trackGraphicSpec<SurfaceSpec>(scene, "s");
  // As a renderer samples: positions, then each one's color.
  [0, 1].forEach((U) => {
    const point = specs[0].position(U, 0);
    specs[0].colorAt(U, 0, point);
  });
  const colorExpr = result(store, "s", "colorExpr");
  expect(sampleFault(colorExpr)).toBeDefined();
  // The renderer keeps the positions it has, so their fault stands.
  setVariable(store, "b", "0.5");
  expect(specs).toHaveLength(2);
  expectFaultUntilDomainMoves(store, "s", "expr");
  expect(sampleFault(colorExpr)).toBeUndefined();
});

test("an implicit surface's faults are ones in the domain it draws", () => {
  const { scene, folder } = sceneWithVariables();
  folder.implicitSurface(
    {
      opacity: "b",
      lhs: itemFunction(["x", "y", "z"], "x > 0 ? [1, 2] : x"),
      rhs: itemFunction(["x", "y", "z"], "x > 0 ? [1, 2] : 0"),
      domain: ranges("[-1, a]", "[-1, 1]", "[-1, 1]"),
    },
    "s",
  );
  const { store, specs } = trackGraphicSpec<ImplicitSurfaceSpec>(scene, "s");
  specs[0].value(1, 0, 0);
  const rhs = result(store, "s", "rhs");
  expect(sampleFault(rhs)).toBeDefined();
  // The renderer keeps the mesh it has, so its fault stands.
  setVariable(store, "b", "0.5");
  expect(specs).toHaveLength(2);
  expectFaultUntilDomainMoves(store, "s", "lhs");
  expect(sampleFault(rhs)).toBeUndefined();
});

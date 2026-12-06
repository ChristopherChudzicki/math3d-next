import { MathItemType as MIT } from "@math3d/mathitem-configs";
import type { ParseableObjs } from "@math3d/parser";
import { getTimedEvents } from "@math3d/test-utils";
import userEvent from "@testing-library/user-event";
import { act, nodeId, screen, within } from "@/test_util";
import { setupItemTest } from "@/test_util/mathItems";

const func = (params: string[], rhs: string): ParseableObjs["function"] => ({
  type: "function",
  params,
  rhs,
});

/** Focuses `input` and gives the tooltip that describes it. */
const describedBy = async (input: HTMLElement) => {
  act(() => input.focus());
  return screen.findByRole("tooltip");
};

test("an expression shows where a sample of it has no value", async () => {
  const { item, form, store } = await setupItemTest(MIT.ParametricCurve, {
    expr: func(["t"], "t > 0 ? 1 : [t, t, t]"),
  });
  const expr = store.mathScope.get().results.get(nodeId(item)("expr")) as (
    t: number,
  ) => unknown;
  // As a renderer samples it.
  act(() => {
    expr(0.5);
  });
  const input = within(form).getByLabelText("Expression");
  expect(await describedBy(input)).toHaveTextContent(
    "At t = 0.5: Expected a vector with 3 components, got a number",
  );
});

test("a parameter's range shows where a sample of it has no value", async () => {
  const { item, form, store } = await setupItemTest(MIT.ParametricSurface, {
    domain: {
      type: "array",
      items: [func(["v"], "[0, 1]"), func(["u"], "u")],
    },
  });
  const domain = store.mathScope.get().results.get(nodeId(item)("domain")) as {
    value: ((other: number) => unknown)[];
  };
  act(() => {
    domain.value[1](0.5);
  });
  const input = within(form).getByLabelText("Domain for 2nd parameter");
  expect(await describedBy(input)).toHaveTextContent(
    "At u = 0.5: Expected a vector with 2 components, got a number",
  );
  expect(
    within(form).getByLabelText("Domain for 1st parameter"),
  ).toHaveAttribute("aria-invalid", "false");
});

test("a color expression shows where a sample of it has no value, leaving out unused parameters", async () => {
  const user = userEvent.setup();
  const { item, store } = await setupItemTest(MIT.ParametricSurface, {
    colorExpr: func(["\\$x", "\\$y", "z", "u", "v"], "[z, u]"),
  });
  const colorExpr = store.mathScope
    .get()
    .results.get(nodeId(item)("colorExpr")) as (...args: number[]) => unknown;
  act(() => {
    colorExpr(1, 2, 3, 4, 5);
  });
  await getTimedEvents(user).pointerPrimary({
    target: await screen.findByRole("button", { name: "Show Graphic" }),
    duration: 500,
  });
  const dialog = await screen.findByRole("dialog", { name: "Color" });
  await user.click(within(dialog).getByRole("tab", { name: "Color Map" }));
  const input = within(dialog).getByRole("math", { name: "Color Expression" });
  expect(await describedBy(input)).toHaveTextContent(
    "At (z, u, v) = (3, 4, 5): Expected a number, got a vector with 2 components",
  );
});

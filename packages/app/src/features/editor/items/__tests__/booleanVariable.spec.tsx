import { MathItemType as MIT } from "@math3d/mathitem-configs";
import { nodeId, renderTestApp, screen, user, within } from "@/test_util";
import { seedDb, makeItem } from "@math3d/mock-api";
import { findItemByDescription, itemEntries } from "@/test_util/mathItems";

test("left-hand parse errors are indicated on left-hand side", async () => {
  const variable = makeItem(MIT.BooleanVariable, {
    value: { lhs: "a+", rhs: "123", type: "assignment" },
  });
  const scene = await seedDb.withSceneFromItems([variable]);
  const { store } = await renderTestApp(`/${scene.key}`);

  const lhs = await screen.findByLabelText("Switch name", {
    exact: false,
  });
  const mathScope = store.mathScope.get();
  expect(itemEntries(mathScope.errors).size).toBe(1);
  expect(lhs).toHaveClass("has-error");
});

test("Clicking switch on Boolean variable toggles value", async () => {
  const variable = makeItem(MIT.BooleanVariable, {
    value: { lhs: "a", rhs: "true", type: "assignment" },
    description: "Test Switch",
  });
  const scene = await seedDb.withSceneFromItems([variable]);
  const id = nodeId(variable);
  const { store } = await renderTestApp(`/${scene.key}`);
  const form = await findItemByDescription("Test Switch");
  const mathScope = store.mathScope.get();
  const switchEl = await within(form).findByRole("switch", {
    name: "Value",
  });

  expect(mathScope.results.get(id("value"))).toBe(true);
  await user.click(switchEl);
  expect(mathScope.results.get(id("value"))).toBe(false);
  await user.click(switchEl);
  expect(mathScope.results.get(id("value"))).toBe(true);
});

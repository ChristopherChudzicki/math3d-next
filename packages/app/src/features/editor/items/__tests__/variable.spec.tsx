import { MathItemType as MIT } from "@math3d/mathitem-configs";
import { renderTestApp, screen, waitFor } from "@/test_util";
import { seedDb, makeItem } from "@math3d/mock-api";
import { itemEntries } from "@/test_util/mathItems";

test("left-hand parse errors are indicated on left-hand side", async () => {
  const variable = makeItem(MIT.Variable, {
    value: { lhs: "a+", rhs: "123", type: "assignment" },
  });
  const scene = await seedDb.withSceneFromItems([variable]);
  const { store } = await renderTestApp(`/${scene.key}`);

  const lhs = await screen.findByLabelText("left-hand side", { exact: false });
  const rhs = await screen.findByLabelText("right-hand side", { exact: false });
  const mathScope = store.mathScope.get();
  expect(itemEntries(mathScope.errors).size).toBe(1);
  expect(lhs).toHaveClass("has-error");
  expect(rhs).not.toHaveClass("has-error");
});

test("right-hand parse errors are indicated on right-hand side", async () => {
  const variable = makeItem(MIT.Variable, {
    value: { lhs: "a", rhs: "123 + ", type: "assignment" },
  });
  const scene = await seedDb.withSceneFromItems([variable]);
  const { store } = await renderTestApp(`/${scene.key}`);

  const lhs = await screen.findByLabelText("left-hand side", { exact: false });
  const rhs = await screen.findByLabelText("right-hand side", { exact: false });
  const mathScope = store.mathScope.get();
  expect(itemEntries(mathScope.errors).size).toBe(1);
  expect(lhs).not.toHaveClass("has-error");
  expect(rhs).toHaveClass("has-error");
});

/** The read-only fields showing each Variable's value. */
const valueDisplays = () =>
  screen
    .getAllByRole("math")
    .filter((el) => el.hasAttribute("readonly"))
    .map((el) => (el as HTMLTextAreaElement).value)
    .filter((value) => value !== "=");

test("a cases that matches no piece says so", async () => {
  const variable = makeItem(MIT.Variable, {
    value: {
      lhs: "a",
      rhs: String.raw`\begin{cases}1 & 0>1\end{cases}`,
      type: "assignment",
    },
  });
  const scene = await seedDb.withSceneFromItems([variable]);
  await renderTestApp(`/${scene.key}`);
  await screen.findByLabelText("left-hand side", { exact: false });
  await waitFor(() =>
    expect(valueDisplays()).toEqual([
      String.raw`\text{undefined: no piece matches}`,
    ]),
  );
});

test("a NaN without cases still shows NaN", async () => {
  const variable = makeItem(MIT.Variable, {
    value: { lhs: "b", rhs: String.raw`\frac{0}{0}`, type: "assignment" },
  });
  const scene = await seedDb.withSceneFromItems([variable]);
  await renderTestApp(`/${scene.key}`);
  await screen.findByLabelText("left-hand side", { exact: false });
  await waitFor(() => expect(valueDisplays()).toEqual(["NaN"]));
});

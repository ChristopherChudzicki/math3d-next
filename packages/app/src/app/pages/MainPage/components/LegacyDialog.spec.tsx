import { test, expect } from "vitest";
import { renderTestApp, screen, user, waitFor, within } from "@/test_util";
import { navigateTo } from "@/test_util/routerTesting";
import { makeItem, seedDb } from "@math3d/mock-api";
import { MathItemType as MIT } from "@math3d/mathitem-configs";
import { findItemByTestId } from "@/test_util/mathItems";

test.each([
  { isLegacy: true, case: "is" },
  { isLegacy: false, case: "is not" },
])(
  "Legacy Scene button $case rendered when isLegacy=$isLegacy",
  async ({ isLegacy }) => {
    const item = makeItem(MIT.Point);
    const scene = await seedDb.withSceneFromItems([item], { isLegacy });
    await renderTestApp(`/${scene.key}`);

    await findItemByTestId(item.id);
    const legacyButton = screen.queryByRole("button", { name: "Legacy Scene" });
    expect(!!legacyButton).toBe(isLegacy);
  },
);

test("Legacy Dialog opens and closes", async () => {
  const item = makeItem(MIT.Point);
  const scene = await seedDb.withSceneFromItems([item], { isLegacy: true });
  await renderTestApp(`/${scene.key}`);

  const legacyButton = await screen.findByRole("button", {
    name: "Legacy Scene",
  });
  await user.click(legacyButton);

  const dialog = await screen.findByRole("dialog", { name: "Legacy Scene" });
  expect(dialog).toBeVisible();

  await user.click(within(dialog).getByRole("button", { name: "OK" }));
  await waitFor(() => expect(dialog).not.toBeInTheDocument());
  expect(legacyButton).toHaveFocus();
});

test("leaving the dialog open on one legacy scene does not pop it open on a different legacy scene navigated to client-side", async () => {
  const itemA = makeItem(MIT.Point);
  const sceneA = await seedDb.withSceneFromItems([itemA], { isLegacy: true });
  const itemB = makeItem(MIT.Point);
  const sceneB = await seedDb.withSceneFromItems([itemB], { isLegacy: true });

  const { router } = await renderTestApp(`/${sceneA.key}`);
  const legacyButton = await screen.findByRole("button", {
    name: "Legacy Scene",
  });
  await user.click(legacyButton);
  const dialog = await screen.findByRole("dialog", { name: "Legacy Scene" });

  await navigateTo(router, `/${sceneB.key}`);
  await findItemByTestId(itemB.id);

  await waitFor(() => expect(dialog).not.toBeInTheDocument());
});

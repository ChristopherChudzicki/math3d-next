import { test } from "@/fixtures/users";
import { expect } from "@playwright/test";
import { SceneBuilder } from "@math3d/mock-api";
import { makeUserIdentity } from "@/utils/api/auth";
import AppPage from "@/utils/pages/AppPage";

const user = makeUserIdentity();
test.use({ user });

const PAGE_SIZE = 50;
const SCENE_COUNT = 2 * PAGE_SIZE + 20;

test("Scrolling to the end of My Scenes loads the next page", async ({
  page,
  prepareScene,
}) => {
  // In batches: one burst of SCENE_COUNT requests overwhelms the dev server.
  for (let made = 0; made < SCENE_COUNT; made += 10) {
    // eslint-disable-next-line no-await-in-loop
    await Promise.all(
      Array.from({ length: 10 }, () => prepareScene(new SceneBuilder().json())),
    );
  }

  const app = new AppPage(page);
  const myScenes = app.myScenes();
  await myScenes.goTo();
  await myScenes.assertReady();

  const cards = page
    .getByRole("tabpanel", { name: "My Scenes" })
    .getByRole("listitem");
  await expect(cards).toHaveCount(PAGE_SIZE);

  await cards.last().scrollIntoViewIfNeeded();
  await expect(cards).toHaveCount(2 * PAGE_SIZE);

  await cards.last().scrollIntoViewIfNeeded();
  await expect(cards).toHaveCount(SCENE_COUNT);
});

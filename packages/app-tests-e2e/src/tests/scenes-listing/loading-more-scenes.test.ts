import { test } from "@/fixtures/users";
import { expect } from "@playwright/test";
import AppPage from "@/utils/pages/AppPage";

// seed_test_data gives the static user 100 scenes: two pages of My Scenes.
test.use({ user: "static" });

/** MY_SCENES_PAGE_SIZE in the app's features/library/constants.ts. */
const PAGE_SIZE = 50;

test("Scrolling to the end of My Scenes loads the next page", async ({
  page,
}) => {
  const app = new AppPage(page);
  const myScenes = app.myScenes();
  await myScenes.goTo();
  await myScenes.assertReady();

  const cards = myScenes.items();
  await expect(cards).toHaveCount(PAGE_SIZE);

  await cards.last().scrollIntoViewIfNeeded();
  await expect(cards).toHaveCount(2 * PAGE_SIZE);
});

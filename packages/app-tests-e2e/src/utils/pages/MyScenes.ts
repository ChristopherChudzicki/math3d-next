import { expect } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

type FieldName = "Filter scenes" | "Include archived";

class MySceneItem {
  root: Locator;

  private page: Page;

  constructor(page: Page, title: string) {
    this.page = page;
    this.root = page
      .getByRole("tabpanel", { name: "My Scenes" })
      .getByRole("listitem")
      .filter({ hasText: title });
  }

  menuTrigger(): Locator {
    return this.root.getByRole("button", { name: /^Actions for / });
  }

  menuItem = {
    delete: () => {
      return this.page.getByRole("menuitem", { name: "Delete" });
    },
    archive: () => {
      return this.page.getByRole("menuitem", { name: "Archive" });
    },
    unarchive: () => {
      return this.page.getByRole("menuitem", { name: "Unarchive" });
    },
  };
}

class MyScenes {
  private page: Page;

  private root: Locator;

  constructor(page: Page) {
    this.page = page;
    this.root = page.getByRole("tabpanel", { name: "My Scenes" });
  }

  async assertReady(): Promise<void> {
    await expect(
      this.page.getByRole("tab", { name: "My Scenes", selected: true }),
    ).toBeVisible();
    await expect(this.root).toBeVisible();
    await expect(this.root.getByRole("listitem").first()).not.toBeEmpty();
  }

  field(name: FieldName): Locator {
    // By role: getByLabel also matches the checkbox's hidden native input.
    const role = name === "Include archived" ? "checkbox" : "textbox";
    return this.root.getByRole(role, { name });
  }

  /** Every scene card in the list. */
  items(): Locator {
    return this.root.getByRole("listitem");
  }

  sceneItem(title: string): MySceneItem {
    return new MySceneItem(this.page, title);
  }

  async goTo(): Promise<void> {
    await this.page.goto("/?overlay=scenes&list=me");
  }
}

export default MyScenes;

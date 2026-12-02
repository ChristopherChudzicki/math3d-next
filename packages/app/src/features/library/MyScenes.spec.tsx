import { test, expect, onTestFinished, vi } from "vitest";
import { http, HttpResponse } from "msw/http";
import { delay } from "msw/utils/delay";
import { server } from "@math3d/mock-api/node";
import { seedDb } from "@math3d/mock-api";
import {
  act,
  expectToast,
  matchMediaQueries,
  renderTestApp,
  screen,
  user,
  waitFor,
  within,
} from "@/test_util";
import { navigateTo } from "@/test_util/routerTesting";
import { MY_SCENES_PAGE_SIZE } from "./constants";

const ME_LIST = "*/v1/me/scenes/";
// The drawer's 672px width, spelled out so a wrong unit or width in
// fillsViewportQuery fails.
const DRAWER_COVERS_SCENE = "(max-width: 672px)";

/** Seeds scenes for a new user, newest first in the order given. */
const seedScenes = async (titles: string[]) => {
  const owner = await seedDb.withUser();
  const scenes = await Promise.all(
    titles.map((title, i) =>
      seedDb.withSceneFromItems([], {
        title,
        author: owner.id,
        modifiedDate: new Date(Date.UTC(2026, 0, 30 - i)).toISOString(),
      }),
    ),
  );
  return { owner, scenes };
};

const openMyScenes = async (
  owner: Awaited<ReturnType<typeof seedDb.withUser>>,
  path = "/",
) => {
  const { location } = await renderTestApp(`${path}?overlay=scenes&list=me`, {
    user: owner,
  });
  const dialog = await screen.findByRole("dialog", { name: "Scenes" });
  return { location, dialog };
};

const chooseAction = async (title: string, action: string) => {
  await user.click(
    screen.getByRole("button", { name: `Actions for ${title}` }),
  );
  await user.click(await screen.findByRole("menuitem", { name: action }));
};

/**
 * Replaces the setup's silent IntersectionObserver. Like a real one, each
 * observer reports whether its target is in view when it starts observing;
 * `reachEnd` brings every target into view, as scrolling to the end would.
 */
const stubIntersection = () => {
  let inView = false;
  const notifiers = new Set<() => void>();
  const silent = globalThis.IntersectionObserver;
  onTestFinished(() => {
    vi.stubGlobal("IntersectionObserver", silent);
  });
  vi.stubGlobal(
    "IntersectionObserver",
    function IntersectionObserverMock(callback: IntersectionObserverCallback) {
      let notify = () => {};
      return {
        observe: (target: Element) => {
          notify = () =>
            callback(
              [{ isIntersecting: inView, target } as IntersectionObserverEntry],
              {} as IntersectionObserver,
            );
          notifiers.add(notify);
          notify();
        },
        unobserve() {},
        disconnect: () => notifiers.delete(notify),
      };
    },
  );
  return {
    reachEnd: () =>
      act(() => {
        inView = true;
        notifiers.forEach((notify) => notify());
      }),
  };
};

const PAGE_SIZE = MY_SCENES_PAGE_SIZE;
const titles = (n: number) =>
  Array.from({ length: n }, (_, i) => `Scene ${i + 1}`);

test("pages keep loading while the end of the list stays in view", async () => {
  const { reachEnd } = stubIntersection();
  const { owner } = await seedScenes(titles(2 * PAGE_SIZE + 1));
  await openMyScenes(owner);
  await screen.findByRole("link", { name: `Scene ${PAGE_SIZE}` });
  expect(
    screen.queryByRole("link", { name: `Scene ${PAGE_SIZE + 1}` }),
  ).toBeNull();

  reachEnd();

  expect(
    await screen.findByRole("link", { name: `Scene ${2 * PAGE_SIZE + 1}` }),
  ).toBeInTheDocument();
});

test("a failed next page waits for Retry loading more", async () => {
  const { reachEnd } = stubIntersection();
  const { owner } = await seedScenes(titles(PAGE_SIZE + 1));
  let failing = true;
  let nextPageRequests = 0;
  let release = () => {};
  const released = new Promise<void>((resolve) => {
    release = resolve;
  });
  server.use(
    http.get(ME_LIST, async ({ request }) => {
      if (!Number(new URL(request.url).searchParams.get("offset"))) {
        return undefined;
      }
      nextPageRequests += 1;
      if (!failing) {
        await released;
        return undefined;
      }
      // Slow enough that the list renders while it fetches, as on a network.
      await delay(20);
      return HttpResponse.json({ detail: "boom" }, { status: 500 });
    }),
  );
  await openMyScenes(owner);
  await screen.findByRole("link", { name: `Scene ${PAGE_SIZE}` });

  reachEnd();
  const retry = await screen.findByRole("button", {
    name: "Retry loading more",
  });
  // Time for an unwanted automatic retry or two, with the end still in view.
  await act(() => delay(100));
  expect(nextPageRequests).toBe(1);

  failing = false;
  await user.click(retry);
  await waitFor(() => expect(retry).toHaveAttribute("aria-disabled", "true"));
  expect(retry).toHaveFocus();
  expect(
    screen.queryByRole("progressbar", { name: "Loading more scenes" }),
  ).toBeNull();

  act(() => release());
  expect(
    await screen.findByRole("link", { name: `Scene ${PAGE_SIZE + 1}` }),
  ).toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: "Retry loading more" }),
  ).toBeNull();
});

test("a slow filter response keeps the current results, and the field keeps focus", async () => {
  const { owner } = await seedScenes(["Alpha", "Beta"]);
  await openMyScenes(owner);
  await screen.findByRole("link", { name: "Alpha" });

  let release = () => {};
  let started = false;
  server.use(
    http.get(ME_LIST, async () => {
      started = true;
      await new Promise<void>((resolve) => {
        release = resolve;
      });
      // Returning nothing falls through to the default handler.
    }),
  );
  const field = screen.getByRole("textbox", { name: "Filter scenes" });
  await user.type(field, "Al");
  await waitFor(() => expect(started).toBe(true));

  expect(screen.getByRole("link", { name: "Beta" })).toBeInTheDocument();
  expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
  expect(field).toHaveFocus();

  act(() => release());
  await waitFor(() =>
    expect(screen.queryByRole("link", { name: "Beta" })).toBeNull(),
  );
  expect(screen.getByRole("link", { name: "Alpha" })).toBeInTheDocument();
});

test("empty states say whether nothing is saved or nothing matches", async () => {
  const { owner } = await seedScenes([]);
  await openMyScenes(owner);

  expect(
    await screen.findByText(/You haven't saved any scenes yet/),
  ).toBeInTheDocument();
  expect(screen.getByText(/check Include archived/)).toBeInTheDocument();

  await user.type(
    screen.getByRole("textbox", { name: "Filter scenes" }),
    "zzz",
  );
  expect(await screen.findByText("No scenes match “zzz”.")).toBeInTheDocument();
});

test("archiving hides the card, announces it, and focuses the next card", async () => {
  const { owner } = await seedScenes(["Alpha", "Beta", "Gamma"]);
  const { dialog } = await openMyScenes(owner);
  await screen.findByRole("link", { name: "Alpha" });

  await chooseAction("Alpha", "Archive");

  await waitFor(() =>
    expect(screen.queryByRole("link", { name: "Alpha" })).toBeNull(),
  );
  expect(screen.getByRole("link", { name: "Beta" })).toHaveFocus();
  expect(within(dialog).getByRole("status")).toHaveTextContent(
    "Archived Alpha",
  );
});

test("where the drawer covers the scene, choosing the open scene closes the drawer, popping its entry", async () => {
  matchMediaQueries([DRAWER_COVERS_SCENE]);
  const { owner, scenes } = await seedScenes(["Alpha"]);
  const [{ key }] = scenes;
  const { router, location } = await renderTestApp(`/${key}`, { user: owner });
  await user.click(
    await screen.findByRole("button", { name: "Math3d, open scenes" }),
  );

  await user.click(await screen.findByRole("link", { name: "Alpha" }));

  await waitFor(() =>
    expect(screen.queryByRole("dialog", { name: "Scenes" })).toBeNull(),
  );
  expect(location.current.pathname).toBe(`/${key}`);
  expect(location.current.search).toBe("");
  expect(router.history.canGoBack()).toBe(false);
});

test("where the drawer covers the scene, cards link to scenes without the drawer, and archiving focuses the next card", async () => {
  matchMediaQueries([DRAWER_COVERS_SCENE]);
  const { owner, scenes } = await seedScenes(["Alpha", "Beta"]);
  await openMyScenes(owner);
  await screen.findByRole("link", { name: "Alpha" });

  await chooseAction("Alpha", "Archive");

  await waitFor(() =>
    expect(screen.queryByRole("link", { name: "Alpha" })).toBeNull(),
  );
  const beta = screen.getByRole("link", { name: "Beta" });
  expect(beta).toHaveAttribute("href", `/${scenes[1].key}`);
  expect(beta).toHaveFocus();
});

test("a failed archive toasts, and archiving on retry dismisses the toast", async () => {
  const { owner } = await seedScenes(["Alpha"]);
  server.use(
    http.patch(
      "*/v1/scenes/:key/",
      () => HttpResponse.json({ detail: "boom" }, { status: 500 }),
      { once: true },
    ),
  );
  await openMyScenes(owner);
  await screen.findByRole("link", { name: "Alpha" });
  const message = "Couldn’t archive “Alpha”. Try again.";

  await chooseAction("Alpha", "Archive");
  await expectToast(message);

  await chooseAction("Alpha", "Archive");
  await waitFor(() =>
    expect(screen.queryByRole("link", { name: "Alpha" })).toBeNull(),
  );
  const region = screen.getByRole("region", { name: "Notifications" });
  await waitFor(() => expect(within(region).queryByText(message)).toBeNull());
});

test("deleting confirms first, then focuses the next card", async () => {
  const { owner } = await seedScenes(["Alpha", "Beta"]);
  await openMyScenes(owner);
  await screen.findByRole("link", { name: "Alpha" });

  await chooseAction("Alpha", "Delete");
  const confirm = await screen.findByRole("alertdialog", {
    name: "Delete scene?",
  });
  await waitFor(() =>
    expect(
      within(confirm).getByRole("button", { name: "Cancel" }),
    ).toHaveFocus(),
  );
  await user.click(within(confirm).getByRole("button", { name: "Delete" }));

  await waitFor(() =>
    expect(screen.queryByRole("link", { name: "Alpha" })).toBeNull(),
  );
  await waitFor(() =>
    expect(screen.getByRole("link", { name: "Beta" })).toHaveFocus(),
  );
});

test("deleting the only card focuses the filter field", async () => {
  const { owner } = await seedScenes(["Alpha"]);
  await openMyScenes(owner);
  await screen.findByRole("link", { name: "Alpha" });

  await chooseAction("Alpha", "Delete");
  const confirm = await screen.findByRole("alertdialog");
  await user.click(within(confirm).getByRole("button", { name: "Delete" }));

  await waitFor(() =>
    expect(
      screen.getByRole("textbox", { name: "Filter scenes" }),
    ).toHaveFocus(),
  );
});

test("deleting the open scene replaces its URL with the scenes list, keeping controls=0", async () => {
  const { owner, scenes } = await seedScenes(["Alpha"]);
  const { location } = await renderTestApp(
    `/${scenes[0].key}?controls=0&overlay=scenes&list=me`,
    { user: owner },
  );
  await screen.findByRole("link", { name: "Alpha" });

  await chooseAction("Alpha", "Delete");
  const confirm = await screen.findByRole("alertdialog");
  await user.click(within(confirm).getByRole("button", { name: "Delete" }));

  await waitFor(() => expect(location.current.pathname).toBe("/"));
  expect(location.current.search).toBe("?overlay=scenes&list=me&controls=0");
});

test("beside the scene, clicking the open scene's card does nothing, so Close still pops the drawer's entry", async () => {
  const { owner, scenes } = await seedScenes(["Alpha"]);
  const [{ key }] = scenes;
  const { router, location } = await renderTestApp(`/${key}`, { user: owner });
  // As useOverlay's open(): a pushed entry, marked so close() pops it.
  await navigateTo(router, `/${key}?overlay=scenes&list=me`, {
    state: { overlayPushed: true },
  });

  await user.click(await screen.findByRole("link", { name: "Alpha" }));
  expect(screen.getByRole("dialog", { name: "Scenes" })).toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Close" }));

  await waitFor(() =>
    expect(screen.queryByRole("dialog", { name: "Scenes" })).toBeNull(),
  );
  expect(location.current.search).toBe("");
  // Popped, not replaced: a replace would leave a duplicate entry behind, and
  // the next Back would appear to do nothing.
  expect(router.state.location.state.__TSR_index).toBe(0);
});

test("cancelling a delete returns focus to the card's menu button", async () => {
  const { owner } = await seedScenes(["Alpha"]);
  await openMyScenes(owner);
  await screen.findByRole("link", { name: "Alpha" });

  await chooseAction("Alpha", "Delete");
  const confirm = await screen.findByRole("alertdialog");
  await user.click(within(confirm).getByRole("button", { name: "Cancel" }));

  await waitFor(() =>
    expect(
      screen.getByRole("button", { name: "Actions for Alpha" }),
    ).toHaveFocus(),
  );
  expect(screen.getByRole("link", { name: "Alpha" })).toBeInTheDocument();
});

test("a failed delete says so in the confirmation, which stays open", async () => {
  const { owner } = await seedScenes(["Alpha"]);
  server.use(
    http.delete("*/v1/scenes/:key/", () =>
      HttpResponse.json({ detail: "boom" }, { status: 500 }),
    ),
  );
  await openMyScenes(owner);
  await screen.findByRole("link", { name: "Alpha" });

  await chooseAction("Alpha", "Delete");
  const confirm = await screen.findByRole("alertdialog");
  await user.click(within(confirm).getByRole("button", { name: "Delete" }));

  expect(await within(confirm).findByRole("alert")).toHaveTextContent(
    "Couldn’t delete the scene.",
  );
  expect(confirm).toBeInTheDocument();
});

test("filtering announces the result count", async () => {
  const { owner } = await seedScenes(["Alpha", "Beta", "Gamma"]);
  const { dialog } = await openMyScenes(owner);
  await screen.findByRole("link", { name: "Alpha" });

  await user.type(screen.getByRole("textbox", { name: "Filter scenes" }), "a");

  await waitFor(() =>
    expect(within(dialog).getByRole("status")).toHaveTextContent("3 scenes"),
  );
});

test("Try again keeps the error and focus while it retries", async () => {
  const { owner } = await seedScenes(["Alpha"]);
  let calls = 0;
  let release = () => {};
  server.use(
    http.get(ME_LIST, async () => {
      calls += 1;
      if (calls === 1) {
        return HttpResponse.json({ detail: "boom" }, { status: 500 });
      }
      await new Promise<void>((resolve) => {
        release = resolve;
      });
      // Returning nothing falls through to the default handler.
      return undefined;
    }),
  );
  const { dialog } = await openMyScenes(owner);

  const tryAgain = await within(dialog).findByRole("button", {
    name: "Try again",
  });
  await user.click(tryAgain);
  await waitFor(() => expect(calls).toBe(2));
  expect(within(dialog).getByRole("alert")).toHaveTextContent(
    "Couldn’t load scenes.",
  );
  expect(tryAgain).toHaveFocus();

  act(() => release());
  expect(
    await screen.findByRole("link", { name: "Alpha" }),
  ).toBeInTheDocument();
});

test("a failed filter keeps its error through a retry", async () => {
  const { owner } = await seedScenes(["Alpha", "Beta"]);
  const { dialog } = await openMyScenes(owner);
  await screen.findByRole("link", { name: "Beta" });
  let filtered = 0;
  let release = () => {};
  server.use(
    http.get(ME_LIST, async ({ request }) => {
      if (!new URL(request.url).searchParams.get("title")) return undefined;
      filtered += 1;
      if (filtered > 1) {
        await new Promise<void>((resolve) => {
          release = resolve;
        });
      }
      return HttpResponse.json({ detail: "boom" }, { status: 500 });
    }),
  );

  await user.type(screen.getByRole("textbox", { name: "Filter scenes" }), "Al");
  await user.click(
    await within(dialog).findByRole("button", { name: "Try again" }),
  );
  await waitFor(() => expect(filtered).toBe(2));
  expect(within(dialog).getByRole("alert")).toHaveTextContent(
    "Couldn’t load scenes.",
  );
  expect(screen.queryByRole("link", { name: "Beta" })).toBeNull();

  act(() => release());
  await waitFor(() =>
    expect(
      within(dialog).getByRole("button", { name: "Try again" }),
    ).not.toHaveAttribute("aria-disabled", "true"),
  );
  expect(within(dialog).getByRole("alert")).toHaveTextContent(
    "Couldn’t load scenes.",
  );
  expect(screen.queryByRole("link", { name: "Beta" })).toBeNull();
});

test("cards show the scene's imageUrl as their thumbnail", async () => {
  const owner = await seedDb.withUser();
  const imageUrl = "https://s.test/screenshots/scene/x.png?fallback=none&v=1";
  await seedDb.withSceneFromItems([], {
    title: "Alpha",
    author: owner.id,
    imageUrl,
    modifiedDate: new Date(Date.UTC(2026, 0, 30)).toISOString(),
  });
  await seedDb.withSceneFromItems([], {
    title: "Beta",
    author: owner.id,
    modifiedDate: new Date(Date.UTC(2026, 0, 29)).toISOString(),
  });
  await openMyScenes(owner);
  await screen.findByRole("link", { name: "Alpha" });

  const [alpha, beta] = screen.getAllByRole("listitem");
  expect(within(alpha).getByRole("presentation")).toHaveAttribute(
    "src",
    imageUrl,
  );
  expect(within(beta).queryByRole("presentation")).toBeNull();
});

test("an untitled scene's card reads Untitled", async () => {
  const { owner } = await seedScenes([""]);
  await openMyScenes(owner);

  expect(
    await screen.findByRole("link", { name: "Untitled" }),
  ).toBeInTheDocument();
});

test("signed out, the panel offers sign-in and points to Unsaved", async () => {
  const { location } = await renderTestApp("/?overlay=scenes&list=me");

  expect(
    await screen.findByText(/^Sign in to keep scenes in your account\./),
  ).toHaveTextContent(
    "Sign in to keep scenes in your account. Changes you don’t save are kept in this browser for up to 7 days, in Unsaved.",
  );
  expect(screen.getByRole("button", { name: "Sign in" })).toBeVisible();

  await user.click(screen.getByRole("button", { name: "Unsaved" }));

  await waitFor(() =>
    expect(location.current.search).toBe("?overlay=scenes&list=unsaved"),
  );
  expect(screen.getByRole("tab", { name: "Unsaved" })).toHaveFocus();
});

import type { AnyRouter } from "@tanstack/react-router";
import { startAnalytics } from "./analytics";

type OnResolved = (event: { pathChanged: boolean }) => void;

const fakeRouter = () => {
  const listeners: OnResolved[] = [];
  const router = {
    subscribe: (_event: string, fn: OnResolved) => listeners.push(fn),
  } as unknown as AnyRouter;
  const resolve: OnResolved = (event) => listeners.forEach((fn) => fn(event));
  return { router, resolve };
};

/** The gtag commands queued so far, each as an array of its arguments. */
const commands = () =>
  (window.dataLayer ?? []).map((entry) =>
    Array.from(entry as ArrayLike<unknown>),
  );

const tagScript = () =>
  document.head.querySelector(
    'script[src^="https://www.googletagmanager.com"]',
  );

const NO_ADS = {
  ad_storage: "denied",
  ad_user_data: "denied",
  ad_personalization: "denied",
};

beforeEach(() => {
  delete window.dataLayer;
  tagScript()?.remove();
});
afterEach(() => {
  vi.unstubAllEnvs();
  window.history.replaceState(null, "", "/");
});

test("does nothing when no measurement ID is configured", () => {
  vi.stubEnv("VITE_GA_MEASUREMENT_ID", "");
  const { router, resolve } = fakeRouter();
  startAnalytics(router);
  resolve({ pathChanged: true });
  expect(window.dataLayer).toBeUndefined();
  expect(tagScript()).toBeNull();
});

test("does nothing on the frame route, which OG screenshots render", () => {
  vi.stubEnv("VITE_GA_MEASUREMENT_ID", "G-TEST");
  window.history.replaceState(null, "", "/app/frame/abc123");
  const { router, resolve } = fakeRouter();
  startAnalytics(router);
  resolve({ pathChanged: true });
  expect(window.dataLayer).toBeUndefined();
  expect(tagScript()).toBeNull();
});

test("loads the tag with regional consent defaults and the `app` parameter", () => {
  vi.stubEnv("VITE_GA_MEASUREMENT_ID", "G-TEST");
  startAnalytics(fakeRouter().router);
  expect(tagScript()?.getAttribute("src")).toBe(
    "https://www.googletagmanager.com/gtag/js?id=G-TEST",
  );
  const defaults = commands()
    .filter(([command]) => command === "consent")
    .map(([, , settings]) => settings as Record<string, unknown>);
  // Google applies the more specific (regional) default whatever the order.
  const regional = defaults.find((settings) => "region" in settings);
  const everywhere = defaults.find((settings) => !("region" in settings));
  expect(regional).toEqual({
    ...NO_ADS,
    analytics_storage: "denied",
    region: expect.arrayContaining(["DE", "GB", "GI", "CH"]),
  });
  expect(everywhere).toEqual({ ...NO_ADS, analytics_storage: "granted" });
  expect(commands()).toContainEqual([
    "config",
    "G-TEST",
    {
      send_page_view: false,
      allow_google_signals: false,
      allow_ad_personalization_signals: false,
      app: "math3d-next",
    },
  ]);
});

test("sends a page view, at the current URL, for the first page and each new path", () => {
  vi.stubEnv("VITE_GA_MEASUREMENT_ID", "G-TEST");
  const { router, resolve } = fakeRouter();
  startAnalytics(router);
  const pageViews = () =>
    commands()
      .filter((c) => c[1] === "page_view")
      .map((c) => (c[2] as { page_location: string }).page_location);

  resolve({ pathChanged: true });
  expect(pageViews()).toEqual([`${window.location.origin}/`]);
  resolve({ pathChanged: false });
  expect(pageViews()).toHaveLength(1);
  window.history.replaceState(null, "", "/abc123");
  resolve({ pathChanged: true });
  expect(pageViews()).toEqual([
    `${window.location.origin}/`,
    `${window.location.origin}/abc123`,
  ]);
});

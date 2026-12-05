import type { AnyRouter } from "@tanstack/react-router";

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

beforeEach(() => {
  vi.resetModules();
  delete window.dataLayer;
  tagScript()?.remove();
});
afterEach(() => {
  vi.unstubAllEnvs();
});

test("does nothing when no measurement ID is configured", async () => {
  vi.stubEnv("VITE_GA_MEASUREMENT_ID", "");
  const { trackPageViews } = await import("./analytics");
  const { router, resolve } = fakeRouter();
  trackPageViews(router);
  resolve({ pathChanged: true });
  expect(window.dataLayer).toBeUndefined();
  expect(tagScript()).toBeNull();
});

test("loads the tag with storage denied in the EEA, UK and Switzerland", async () => {
  vi.stubEnv("VITE_GA_MEASUREMENT_ID", "G-TEST");
  await import("./analytics");
  expect(tagScript()?.getAttribute("src")).toBe(
    "https://www.googletagmanager.com/gtag/js?id=G-TEST",
  );
  const [regional, everywhere, ...rest] = commands();
  expect(regional).toEqual([
    "consent",
    "default",
    expect.objectContaining({
      analytics_storage: "denied",
      region: expect.arrayContaining(["DE", "GB", "CH"]),
    }),
  ]);
  expect(everywhere).toEqual([
    "consent",
    "default",
    expect.objectContaining({
      analytics_storage: "granted",
      ad_storage: "denied",
    }),
  ]);
  expect(everywhere[2]).not.toHaveProperty("region");
  expect(rest).toContainEqual([
    "config",
    "G-TEST",
    { send_page_view: false, app: "math3d-next" },
  ]);
});

test("does nothing on the frame route OG screenshots render", async () => {
  vi.stubEnv("VITE_GA_MEASUREMENT_ID", "G-TEST");
  window.history.replaceState(null, "", "/app/frame/abc123");
  onTestFinished(() => window.history.replaceState(null, "", "/"));
  const { trackPageViews } = await import("./analytics");
  const { router, resolve } = fakeRouter();
  trackPageViews(router);
  resolve({ pathChanged: true });
  expect(window.dataLayer).toBeUndefined();
  expect(tagScript()).toBeNull();
});

test("sends a page view for the first page and each new path", async () => {
  vi.stubEnv("VITE_GA_MEASUREMENT_ID", "G-TEST");
  const { trackPageViews } = await import("./analytics");
  const { router, resolve } = fakeRouter();
  trackPageViews(router);
  const pageViews = () => commands().filter((c) => c[1] === "page_view");

  resolve({ pathChanged: true });
  expect(pageViews()).toEqual([
    ["event", "page_view", { page_location: window.location.href }],
  ]);
  resolve({ pathChanged: false });
  expect(pageViews()).toHaveLength(1);
  resolve({ pathChanged: true });
  expect(pageViews()).toHaveLength(2);
});

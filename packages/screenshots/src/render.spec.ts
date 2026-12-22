import { env } from "cloudflare:test";
import { expect, it, vi } from "vitest";
import { renderScene } from "./render";
import { withTimeout } from "./withTimeout";

it("withTimeout rejects and lets finally run when work outlives the deadline", async () => {
  vi.useFakeTimers();
  const never = new Promise(() => {});
  const p = withTimeout(50, () => never);
  vi.advanceTimersByTime(51);
  await expect(p).rejects.toThrow(/deadline/i);
  vi.useRealTimers();
});

it("withTimeout resolves with fn's value when work finishes before the deadline", async () => {
  await expect(withTimeout(50, async () => "ok")).resolves.toBe("ok");
});

it("closes the browser and rejects when a render outlives the deadline", async () => {
  const close = vi.fn().mockResolvedValue(undefined);
  const fakeBrowser = {
    newPage: async () => ({
      setViewport: async () => {},
      goto: () => new Promise(() => {}), // never settles → outlives the deadline
      waitForSelector: async () => {},
      screenshot: async () => new Uint8Array(),
    }),
    close,
  };
  const launch = vi.fn().mockResolvedValue(fakeBrowser);
  // Tiny REAL deadline (1ms): no fake-timer/microtask interleaving to get right,
  // and nothing real launches, so this resolves in ~1ms — NOT the production
  // RENDER_DEADLINE_MS. The never-settling goto guarantees the deadline wins.
  await expect(
    renderScene(env as never, "k", 1, launch as never),
  ).rejects.toThrow(/deadline/i);
  expect(close).toHaveBeenCalled(); // closed on timeout, aborting the hung op
});

// Standard sessions have no WebGL since Chrome 159:
// https://developers.cloudflare.com/changelog/post/2026-12-14-lab-webgl/
it("screenshots a ready scene in a lab browser, the only kind with WebGL", async () => {
  const png = new Uint8Array([1]);
  const fakeBrowser = {
    newPage: async () => ({
      setViewport: async () => {},
      goto: async () => {},
      waitForSelector: async () => ({ evaluate: async () => null }),
      screenshot: async () => png,
    }),
    close: vi.fn().mockResolvedValue(undefined),
  };
  const launch = vi.fn().mockResolvedValue(fakeBrowser);

  await expect(
    renderScene(env as never, "k", 1000, launch as never),
  ).resolves.toBe(png);
  expect(launch).toHaveBeenCalledWith(env.BROWSER, { lab: true });
});

it("rejects at once when the scene reports it can't draw", async () => {
  const screenshot = vi.fn();
  const fakeBrowser = {
    newPage: async () => ({
      setViewport: async () => {},
      goto: async () => {},
      waitForSelector: async () => ({ evaluate: async () => "unsupported" }),
      screenshot,
    }),
    close: vi.fn().mockResolvedValue(undefined),
  };
  const launch = vi.fn().mockResolvedValue(fakeBrowser);

  await expect(
    renderScene(env as never, "k", 1000, launch as never),
  ).rejects.toThrow("scene error: unsupported");
  expect(screenshot).not.toHaveBeenCalled();
});

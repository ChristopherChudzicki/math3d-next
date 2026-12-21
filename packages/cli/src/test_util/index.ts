import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { onTestFinished, vi } from "vitest";
import type { Config } from "../config.ts";
import type { Tokens } from "../credentials.ts";
import type { Clock } from "../oauth.ts";

export const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });

/**
 * Replaces the global fetch, for this test, with one that answers with
 * `answers` in turn, rejecting with those that are errors. `requests` lists
 * its calls.
 */
export function stubFetch(...answers: (Response | Error)[]) {
  const queue = [...answers];
  const requests: Request[] = [];
  const fetch = vi.fn<typeof globalThis.fetch>(async (input, init) => {
    requests.push(new Request(input, init));
    const next = queue.shift();
    if (!next) throw new Error("stubFetch has no answer left");
    if (next instanceof Error) throw next;
    return next;
  });
  vi.stubGlobal("fetch", fetch);
  onTestFinished(() => {
    vi.unstubAllGlobals();
  });
  return Object.assign(fetch, { requests });
}

export const formOf = async (request: Request) =>
  Object.fromEntries(new URLSearchParams(await request.text()));

/** A clock that only moves when slept on; `slept` lists the sleeps. */
export function fakeClock(): Clock & { slept: number[] } {
  let now = 1_000_000;
  const slept: number[] = [];
  return {
    slept,
    now: () => now,
    sleep: async (ms) => {
      slept.push(ms);
      now += ms;
    },
  };
}

/** A new directory, removed when the test ends. */
export function makeTemporaryDirectory(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "math3d-cli-"));
  onTestFinished(() => fs.rmSync(dir, { recursive: true }));
  return dir;
}

/** A config whose credentials file is in a new temporary directory. */
export function makeConfig(): Config {
  return {
    apiUrl: "https://api.example.test",
    appUrl: "https://app.example.test",
    credentialsFile: path.join(
      makeTemporaryDirectory(),
      "math3d",
      "credentials.json",
    ),
  };
}

let tokenCount = 0;
export function makeTokens(overrides: Partial<Tokens> = {}): Tokens {
  tokenCount += 1;
  return {
    accessToken: `access-${tokenCount}`,
    refreshToken: `refresh-${tokenCount}`,
    expiresAt: 2_000_000_000_000,
    ...overrides,
  };
}

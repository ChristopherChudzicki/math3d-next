import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { vi } from "vitest";
import type { Config } from "../config.ts";
import type { Tokens } from "../credentials.ts";
import type { Clock } from "../oauth.ts";

export const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });

/** A fetch that answers with `responses` in turn and records its requests. */
export function fakeFetch(...responses: Response[]) {
  const queue = [...responses];
  return vi.fn<typeof globalThis.fetch>(async () => {
    const next = queue.shift();
    if (!next) throw new Error("fakeFetch has no response left");
    return next;
  });
}

/** The form fields of the nth request a `fakeFetch` received. */
export function formOf(fetch: ReturnType<typeof fakeFetch>, nth = 0) {
  const init = fetch.mock.calls[nth][1];
  return Object.fromEntries(new URLSearchParams(init?.body as string));
}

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

/** A config whose credentials file is in a new temporary directory. */
export function makeConfig(apiUrl = "https://api.example.test"): Config {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "math3d-cli-"));
  return {
    apiUrl,
    appUrl: "https://app.example.test",
    credentialsFile: path.join(dir, "math3d", "credentials.json"),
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

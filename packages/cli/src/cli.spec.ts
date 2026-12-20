import * as fs from "node:fs";
import * as path from "node:path";
import { runCommand } from "citty";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { main } from "./cli.ts";
import { readConfig } from "./config.ts";
import { loadTokens, saveTokens } from "./credentials.ts";
import {
  fakeFetch,
  formOf,
  jsonResponse,
  makeTemporaryDirectory,
  makeTokens,
} from "./test_util/index.ts";

const written = (stream: NodeJS.WriteStream) =>
  vi
    .mocked(stream.write)
    .mock.calls.map(([chunk]) => chunk)
    .join("");

const run = (...rawArgs: string[]) => runCommand(main, { rawArgs });

beforeEach(() => {
  vi.stubEnv("XDG_CONFIG_HOME", makeTemporaryDirectory());
  vi.stubEnv("MATH3D_API_URL", "https://api.example.test");
  vi.stubEnv("MATH3D_APP_URL", "https://app.example.test");
  vi.spyOn(process.stdout, "write").mockReturnValue(true);
  vi.spyOn(process.stderr, "write").mockReturnValue(true);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  process.exitCode = undefined;
});

test("post prints the new scene's key and link, and nothing else, to stdout", async () => {
  saveTokens(readConfig(), makeTokens());
  const fetch = fakeFetch(jsonResponse({ key: "abc123" }, 201));
  vi.stubGlobal("fetch", fetch);
  const file = path.join(makeTemporaryDirectory(), "scene.json");
  const scene = { items: [], itemOrder: {} };
  fs.writeFileSync(file, JSON.stringify(scene));

  await run("post", file);

  expect(await fetch.requests[0].json()).toEqual(scene);
  expect(JSON.parse(written(process.stdout))).toEqual({
    key: "abc123",
    url: "https://app.example.test/abc123",
  });
  expect(process.exitCode).toBeUndefined();
});

test("an expected failure is one line on stderr and exit code 1", async () => {
  await run("update", "abc123", "/no/such/file.json");

  expect(written(process.stderr)).toMatch(/^Could not read JSON from .*\n$/);
  expect(written(process.stdout)).toBe("");
  expect(process.exitCode).toBe(1);
});

test("logout revokes the refresh token and forgets the login", async () => {
  const tokens = makeTokens();
  saveTokens(readConfig(), tokens);
  const fetch = fakeFetch(new Response(null, { status: 200 }));
  vi.stubGlobal("fetch", fetch);

  await run("logout");

  const [request] = fetch.requests;
  expect(request.url).toBe("https://api.example.test/identity/o/api/revoke");
  expect((await formOf(request)).token).toBe(tokens.refreshToken);
  expect(loadTokens(readConfig())).toBeUndefined();
});

test("a logout the server could not answer keeps the login, to try again", async () => {
  const tokens = makeTokens();
  saveTokens(readConfig(), tokens);
  vi.stubGlobal("fetch", fakeFetch(jsonResponse({}, 503)));

  await run("logout");

  expect(loadTokens(readConfig())).toEqual(tokens);
  expect(process.exitCode).toBe(1);
});

import * as fs from "node:fs";
import * as path from "node:path";
import { runCommand } from "citty";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { main } from "./cli.ts";
import { readConfig } from "./config.ts";
import { loadTokens, saveTokens } from "./credentials.ts";
import {
  stubFetch,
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
  vi.restoreAllMocks();
  process.exitCode = undefined;
});

test("post prints the new scene's key and link, and nothing else, to stdout", async () => {
  saveTokens(readConfig(), makeTokens());
  const fetch = stubFetch(jsonResponse({ key: "abc123" }, 201));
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

const API = "https://api.example.test";
const device = {
  device_code: "device-code",
  user_code: "ABCD-EFGH",
  verification_uri_complete: `${API}/identity/o/device?code=ABCD-EFGH`,
  expires_in: 300,
  interval: 0,
};
const granted = () =>
  jsonResponse({
    access_token: "access",
    refresh_token: "refresh",
    expires_in: 3600,
  });

test("login prints the approval link and saves the tokens it is granted", async () => {
  const fetch = stubFetch(jsonResponse(device), granted());

  await run("login");

  expect(written(process.stderr)).toContain(device.verification_uri_complete);
  expect(loadTokens(readConfig())).toMatchObject({
    accessToken: "access",
    refreshToken: "refresh",
  });
  expect(fetch).toHaveBeenCalledTimes(2);
});

test("login revokes the sign-in it replaces", async () => {
  const previous = makeTokens();
  saveTokens(readConfig(), previous);
  const fetch = stubFetch(
    jsonResponse(device),
    granted(),
    new Response(null, { status: 200 }),
  );

  await run("login");

  const revocation = fetch.requests[2];
  expect(revocation.url).toBe(`${API}/identity/o/api/revoke`);
  expect((await formOf(revocation)).token).toBe(previous.refreshToken);
  expect(loadTokens(readConfig())?.refreshToken).toBe("refresh");
});

test("login stands when the sign-in it replaces cannot be revoked", async () => {
  saveTokens(readConfig(), makeTokens());
  stubFetch(jsonResponse(device), granted(), jsonResponse({}, 503));

  await run("login");

  expect(loadTokens(readConfig())?.refreshToken).toBe("refresh");
  expect(process.exitCode).toBeUndefined();
});

test("logout revokes the refresh token and forgets the login", async () => {
  const tokens = makeTokens();
  saveTokens(readConfig(), tokens);
  const fetch = stubFetch(new Response(null, { status: 200 }));

  await run("logout");

  const [request] = fetch.requests;
  expect(request.url).toBe("https://api.example.test/identity/o/api/revoke");
  expect((await formOf(request)).token).toBe(tokens.refreshToken);
  expect(loadTokens(readConfig())).toBeUndefined();
});

test("a logout the server could not answer keeps the login, to try again", async () => {
  const tokens = makeTokens();
  saveTokens(readConfig(), tokens);
  stubFetch(jsonResponse({}, 503));

  await run("logout");

  expect(loadTokens(readConfig())).toEqual(tokens);
  expect(process.exitCode).toBe(1);
});

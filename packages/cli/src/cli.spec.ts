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

test("scene create prints the new scene's key and link, and nothing else, to stdout", async () => {
  saveTokens(readConfig(), makeTokens());
  const fetch = stubFetch(jsonResponse({ key: "abc123" }, 201));
  const file = path.join(makeTemporaryDirectory(), "scene.json");
  const scene = { items: [], itemOrder: {} };
  fs.writeFileSync(file, JSON.stringify(scene));

  await run("scene", "create", file);

  expect(await fetch.requests[0].json()).toEqual(scene);
  expect(JSON.parse(written(process.stdout))).toEqual({
    key: "abc123",
    url: "https://app.example.test/abc123",
  });
  expect(process.exitCode).toBeUndefined();
});

test("scene get prints the scene, asking for it with no token", async () => {
  saveTokens(readConfig(), makeTokens());
  const scene = { key: "abc123", title: "A scene", items: [], itemOrder: {} };
  const fetch = stubFetch(jsonResponse(scene));

  await run("scene", "get", "abc123");

  const [request] = fetch.requests;
  expect(request.url).toBe("https://api.example.test/v1/scenes/abc123/");
  expect(request.headers.has("Authorization")).toBe(false);
  expect(JSON.parse(written(process.stdout))).toEqual(scene);
});

test("scene list prints the page of scenes it asked for", async () => {
  const tokens = makeTokens();
  saveTokens(readConfig(), tokens);
  const page = { items: [{ key: "abc123", title: "A scene" }], count: 7 };
  const fetch = stubFetch(jsonResponse(page));

  await run("scene", "list", "--offset", "2");

  const [request] = fetch.requests;
  // Only the options given are sent.
  expect(request.url).toBe("https://api.example.test/v1/me/scenes/?offset=2");
  expect(request.headers.get("Authorization")).toBe(
    `Bearer ${tokens.accessToken}`,
  );
  expect(JSON.parse(written(process.stdout))).toEqual(page);
});

test("an expected failure is one line on stderr and exit code 1", async () => {
  await run("scene", "update", "abc123", "/no/such/file.json");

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

test("auth login prints the approval link and saves the tokens it is granted", async () => {
  const fetch = stubFetch(jsonResponse(device), granted());

  await run("auth", "login");

  expect(written(process.stderr)).toContain(device.verification_uri_complete);
  expect(loadTokens(readConfig())).toMatchObject({
    accessToken: "access",
    refreshToken: "refresh",
  });
  expect(fetch).toHaveBeenCalledTimes(2);
});

test("auth login revokes the sign-in it replaces", async () => {
  const previous = makeTokens();
  saveTokens(readConfig(), previous);
  const fetch = stubFetch(
    jsonResponse(device),
    granted(),
    new Response(null, { status: 200 }),
  );

  await run("auth", "login");

  const revocation = fetch.requests[2];
  expect(revocation.url).toBe(`${API}/identity/o/api/revoke`);
  expect((await formOf(revocation)).token).toBe(previous.refreshToken);
  expect(loadTokens(readConfig())?.refreshToken).toBe("refresh");
});

test("auth login stands when the sign-in it replaces cannot be revoked", async () => {
  saveTokens(readConfig(), makeTokens());
  stubFetch(jsonResponse(device), granted(), jsonResponse({}, 503));

  await run("auth", "login");

  expect(loadTokens(readConfig())?.refreshToken).toBe("refresh");
  expect(process.exitCode).toBeUndefined();
});

const account = () => jsonResponse({ id: 1, email: "me@example.test" });

test("auth status asks the server whose token it holds, and names the account", async () => {
  const tokens = makeTokens();
  saveTokens(readConfig(), tokens);
  const fetch = stubFetch(account());

  await run("auth", "status");

  const [request] = fetch.requests;
  expect(request.url).toBe("https://api.example.test/v1/me/");
  expect(request.headers.get("Authorization")).toBe(
    `Bearer ${tokens.accessToken}`,
  );
  expect(written(process.stderr)).toBe(
    "Signed in to https://api.example.test as me@example.test.\n",
  );
  expect(process.exitCode).toBeUndefined();
});

test("auth status exits with 1 when the server refuses the token", async () => {
  saveTokens(readConfig(), makeTokens());
  stubFetch(jsonResponse({ detail: "Invalid or expired token." }, 401));

  await run("auth", "status");

  expect(written(process.stderr)).toMatch(/math3d auth login/);
  expect(process.exitCode).toBe(1);
});

test("auth status refreshes a sign-in whose access token has lapsed", async () => {
  saveTokens(readConfig(), makeTokens({ expiresAt: 0 }));
  stubFetch(granted(), account());

  await run("auth", "status");

  expect(loadTokens(readConfig())?.refreshToken).toBe("refresh");
  expect(process.exitCode).toBeUndefined();
});

test("auth status exits with 1 when not signed in", async () => {
  await run("auth", "status");

  expect(written(process.stderr)).toMatch(/^Not signed in\./);
  expect(process.exitCode).toBe(1);
});

test("auth logout revokes the refresh token and forgets the login", async () => {
  const tokens = makeTokens();
  saveTokens(readConfig(), tokens);
  const fetch = stubFetch(new Response(null, { status: 200 }));

  await run("auth", "logout");

  const [request] = fetch.requests;
  expect(request.url).toBe("https://api.example.test/identity/o/api/revoke");
  expect((await formOf(request)).token).toBe(tokens.refreshToken);
  expect(loadTokens(readConfig())).toBeUndefined();
});

test("an auth logout the server could not answer keeps the login, to try again", async () => {
  const tokens = makeTokens();
  saveTokens(readConfig(), tokens);
  stubFetch(jsonResponse({}, 503));

  await run("auth", "logout");

  expect(loadTokens(readConfig())).toEqual(tokens);
  expect(process.exitCode).toBe(1);
});

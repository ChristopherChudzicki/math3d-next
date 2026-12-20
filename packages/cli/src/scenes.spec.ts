import { expect, test } from "vitest";
import { createScene, updateScene } from "./scenes.ts";
import { fakeFetch, jsonResponse, makeConfig } from "./test_util/index.ts";

const body = { items: [], itemOrder: {} };

/** openapi-fetch calls fetch with one Request. */
const requestOf = (fetch: ReturnType<typeof fakeFetch>) =>
  fetch.mock.calls[0][0] as Request;

test("createScene posts the body with the token and returns the scene", async () => {
  const config = makeConfig();
  const fetch = fakeFetch(jsonResponse({ key: "abc123" }, 201));

  const scene = await createScene(config, "the-token", fetch, body);

  expect(scene.key).toBe("abc123");
  const request = requestOf(fetch);
  expect(request.method).toBe("POST");
  expect(request.url).toBe(`${config.apiUrl}/v1/scenes/`);
  expect(request.headers.get("Authorization")).toBe("Bearer the-token");
  expect(await request.json()).toEqual(body);
});

test("updateScene patches the scene with that key", async () => {
  const config = makeConfig();
  const fetch = fakeFetch(jsonResponse({ key: "abc123" }));

  await updateScene(config, "the-token", fetch, "abc123", { title: "New" });

  const request = requestOf(fetch);
  expect(request.method).toBe("PATCH");
  expect(request.url).toBe(`${config.apiUrl}/v1/scenes/abc123/`);
  expect(await request.json()).toEqual({ title: "New" });
});

test("a refusal carries the server's explanation", async () => {
  const detail = [{ loc: ["body", "payload", "items"], msg: "Field required" }];
  const fetch = fakeFetch(jsonResponse({ detail }, 422));

  await expect(
    createScene(makeConfig(), "the-token", fetch, body),
  ).rejects.toThrow(/422.*Field required/);
});

test("a 401 says to sign in again", async () => {
  const fetch = fakeFetch(jsonResponse({ detail: "Invalid token." }, 401));

  await expect(
    createScene(makeConfig(), "the-token", fetch, body),
  ).rejects.toThrow(/math3d login/);
});

import { expect, test } from "vitest";
import { createScene, updateScene, type Api } from "./scenes.ts";
import { fakeFetch, jsonResponse } from "./test_util/index.ts";

const body = { items: [], itemOrder: {} };

const makeApi = (fetch: Api["fetch"]): Api => ({
  apiUrl: "https://api.example.test",
  accessToken: "the-token",
  fetch,
});

test("createScene posts the body with the token and returns the scene", async () => {
  const fetch = fakeFetch(jsonResponse({ key: "abc123" }, 201));
  const api = makeApi(fetch);

  const scene = await createScene(api, body);

  expect(scene.key).toBe("abc123");
  const [request] = fetch.requests;
  expect(request.method).toBe("POST");
  expect(request.url).toBe(`${api.apiUrl}/v1/scenes/`);
  expect(request.headers.get("Authorization")).toBe(
    `Bearer ${api.accessToken}`,
  );
  expect(await request.json()).toEqual(body);
});

test("updateScene patches the scene with that key", async () => {
  const fetch = fakeFetch(jsonResponse({ key: "abc123" }));
  const api = makeApi(fetch);

  await updateScene(api, "abc123", { title: "New" });

  const [request] = fetch.requests;
  expect(request.method).toBe("PATCH");
  expect(request.url).toBe(`${api.apiUrl}/v1/scenes/abc123/`);
  expect(await request.json()).toEqual({ title: "New" });
});

test("a refusal carries the server's explanation", async () => {
  const detail = [{ loc: ["body", "payload", "items"], msg: "Field required" }];
  const fetch = fakeFetch(jsonResponse({ detail }, 422));

  await expect(createScene(makeApi(fetch), body)).rejects.toThrow(
    /422.*Field required/,
  );
});

test("a 401 says to sign in again", async () => {
  const fetch = fakeFetch(jsonResponse({ detail: "Invalid token." }, 401));

  await expect(createScene(makeApi(fetch), body)).rejects.toThrow(
    /math3d login/,
  );
});

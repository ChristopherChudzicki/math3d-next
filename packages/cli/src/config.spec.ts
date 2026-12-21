import { afterEach, expect, test, vi } from "vitest";
import { readConfig } from "./config.ts";

afterEach(() => {
  vi.unstubAllEnvs();
});

test("an http API on another computer is refused, so tokens never cross the network in the clear", () => {
  vi.stubEnv("MATH3D_API_URL", "http://api.example.test");

  expect(readConfig).toThrow(/must be https/);
});

test("an http API on localhost is allowed, for local development", () => {
  vi.stubEnv("MATH3D_API_URL", "http://api.math3d.localhost:8000/");

  expect(readConfig().apiUrl).toBe("http://api.math3d.localhost:8000");
});

test("an API that is not a URL is reported", () => {
  vi.stubEnv("MATH3D_API_URL", "api.math3d.org");

  expect(readConfig).toThrow(/not a URL/);
});

import * as fs from "node:fs";
import { expect, test } from "vitest";
import { clearTokens, loadTokens, saveTokens } from "./credentials.ts";
import { makeConfig, makeTokens } from "./test_util/index.ts";

test("a saved login is read back", () => {
  const config = makeConfig();
  const tokens = makeTokens();
  saveTokens(config, tokens);
  expect(loadTokens(config)).toEqual(tokens);
});

test("there is no login before one is saved", () => {
  expect(loadTokens(makeConfig())).toBeUndefined();
});

test("only the owner can read the file, even one that was readable by all", () => {
  const config = makeConfig();
  saveTokens(config, makeTokens());
  fs.chmodSync(config.credentialsFile, 0o644);

  saveTokens(config, makeTokens());

  // eslint-disable-next-line no-bitwise
  expect(fs.statSync(config.credentialsFile).mode & 0o777).toBe(0o600);
});

test("each server has its own login", () => {
  const production = makeConfig("https://api.example.test");
  const local = { ...production, apiUrl: "http://localhost:8000" };
  const productionTokens = makeTokens();
  saveTokens(production, productionTokens);
  saveTokens(local, makeTokens());

  clearTokens(local);

  expect(loadTokens(local)).toBeUndefined();
  expect(loadTokens(production)).toEqual(productionTokens);
});

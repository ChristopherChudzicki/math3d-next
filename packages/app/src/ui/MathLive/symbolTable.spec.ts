import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { test, expect } from "vitest";

const readJson = (path: string) => JSON.parse(readFileSync(path, "utf8"));

// The legacy translator's table of what this MathLive writes for each non-ASCII
// character. After a MathLive bump, regenerate it with
// packages/app-tests-e2e/scripts/mathlive_symbol_table.mjs.
test("the legacy translator's symbol table is from the installed MathLive", () => {
  const entry = createRequire(__filename).resolve("mathlive");
  const table = resolve(
    __dirname,
    "../../../../../webserver/scenes/legacy_scene_utils/mathlive_symbols.json",
  );
  expect(readJson(table).mathlive).toBe(
    readJson(resolve(dirname(entry), "package.json")).version,
  );
});

/**
 * Legacy audit, pass 4, step 2: loads each string into the app's own math
 * field in a browser and reads it back, untouched and after a minimal edit
 * (docs/reports/legacy-audit/2026-12-08-pass4-spec.md).
 *
 *   yarn pass4 --strings <strings.jsonl> --out <roundtrip.jsonl> [--limit n] [--concurrency n]
 *
 * Appends to --out and skips strings already in it, except failures, so an
 * interrupted run resumes. A later line for a string replaces an earlier one.
 */
import * as fs from "node:fs";
import * as path from "node:path";
import * as readline from "node:readline";
import { parseArgs } from "node:util";
import { chromium, type Page } from "@playwright/test";
import { createServer } from "vite";
import type { Caret, Loaded, Read } from "./page/api.ts";

const { values } = parseArgs({
  options: {
    strings: { type: "string" },
    out: { type: "string" },
    limit: { type: "string" },
    concurrency: { type: "string", default: "6" },
  },
});
if (!values.strings || !values.out) {
  console.error("Usage: yarn pass4 --strings <file> --out <file>");
  process.exit(2);
}

const TIMEOUT_MS = 10_000;
const INPUT_TIMEOUT_MS = 1_000;
const APP_SRC = path.resolve(import.meta.dirname, "../../../app/src");

export type Edit = Read & {
  caret: Caret;
  /** Both keys fired their input event within INPUT_TIMEOUT_MS. */
  settled: boolean;
};
export type RoundTrip = {
  latex: string;
  load?: Loaded;
  edits?: Edit[];
  /** The edited value loaded again, when an edit changed it. */
  reload?: Loaded;
  failure?: string;
};

const readJsonl = async <T>(file: string, each: (row: T) => void) => {
  if (!fs.existsSync(file)) return;
  const lines = readline.createInterface({
    input: fs.createReadStream(file),
    crlfDelay: Infinity,
  });
  for await (const line of lines) if (line) each(JSON.parse(line));
};

const load = (page: Page, latex: string, caret: Caret) =>
  page.evaluate(([l, c]) => window.pass4.load(l, c), [latex, caret] as const);

/**
 * Types a character at the caret and deletes it, as a user's smallest edit.
 * A digit, because no inline shortcut ends in one.
 */
const edit = async (page: Page, latex: string, caret: Caret) => {
  await load(page, latex, caret);
  // MathLive fires `input` after the key event returns.
  const inputs = (n: number) =>
    page.evaluate(([k, ms]) => window.pass4.inputs(k, ms), [
      n,
      INPUT_TIMEOUT_MS,
    ] as const);
  await page.keyboard.type("1");
  const typed = await inputs(1);
  await page.keyboard.press("Backspace");
  const deleted = await inputs(typed ? 2 : 1);
  const read = (await page.evaluate(() => window.pass4.read())) as Read;
  return { ...read, caret, settled: typed && deleted };
};

const roundTrip = async (page: Page, latex: string): Promise<RoundTrip> => {
  const loaded = await load(page, latex, "end");
  const edits = [
    await edit(page, latex, "end"),
    await edit(page, latex, "start"),
  ];
  const changed = edits.find((e) => e.stored !== null && e.stored !== latex);
  const reload = changed ? await load(page, changed.stored!, "end") : undefined;
  return { latex, load: loaded, edits, reload };
};

const withTimeout = <T>(promise: Promise<T>) =>
  Promise.race([
    promise,
    new Promise<never>((_, reject) => {
      setTimeout(() => reject(new Error("timeout")), TIMEOUT_MS);
    }),
  ]);

const main = async () => {
  const done = new Set<string>();
  await readJsonl<RoundTrip>(values.out!, (r) => {
    if (!r.failure) done.add(r.latex);
  });
  const todo: string[] = [];
  const limit = values.limit ? Number(values.limit) : Infinity;
  await readJsonl<{ latex: string }>(values.strings!, (s) => {
    if (todo.length < limit && !done.has(s.latex)) todo.push(s.latex);
  });
  console.error(`${done.size} done, ${todo.length} to go`);

  const server = await createServer({
    configFile: false,
    root: path.join(import.meta.dirname, "page"),
    resolve: { alias: { "@": APP_SRC } },
    logLevel: "warn",
    server: {
      port: 0,
      fs: { allow: [path.resolve(APP_SRC, "../../..")] },
      // A reload mid-run would destroy every page's state.
      hmr: false,
      watch: null,
    },
  });
  await server.listen();
  const url = server.resolvedUrls!.local[0];
  const browser = await chromium.launch();
  const out = fs.openSync(values.out!, "a");
  const start = Date.now();
  let next = 0;
  let finished = 0;

  const openPage = async () => {
    const page = await browser.newPage();
    await page.goto(url);
    await page.waitForFunction(() => window.pass4?.ready, null, {
      timeout: 60_000,
    });
    // A fresh page drops its first keystroke.
    for (let i = 0; i < 5; i += 1) {
      if ((await edit(page, "x", "end")).settled) return page;
    }
    throw new Error("The page never settled an edit");
  };

  const worker = async () => {
    let page = await openPage();
    while (next < todo.length) {
      const latex = todo[next];
      next += 1;
      let result: RoundTrip;
      try {
        result = await withTimeout(roundTrip(page, latex));
      } catch (err) {
        result = { latex, failure: (err as Error).message.split("\n")[0] };
        await page.close().catch(() => {});
        page = await openPage();
      }
      fs.writeSync(out, `${JSON.stringify(result)}\n`);
      finished += 1;
      if (finished % 2000 === 0) {
        const s = (Date.now() - start) / 1000;
        console.error(`${finished}/${todo.length}, ${s.toFixed(0)}s`);
      }
    }
    await page.close();
  };

  const n = Number(values.concurrency);
  await Promise.all(Array.from({ length: n }, worker));
  fs.closeSync(out);
  await browser.close();
  await server.close();
  console.error(
    `${finished} strings in ${((Date.now() - start) / 1000).toFixed(0)}s`,
  );
};

await main();

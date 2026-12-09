/**
 * Legacy audit, pass 4, step 3: classifies each round trip, counts the scenes
 * and views behind each class, and evaluates the scenes of each candidate
 * meaning change before and after the edit
 * (docs/reports/legacy-audit/2026-12-08-pass4-spec.md).
 *
 * Input: PASS4_DIR holding legacy.jsonl, strings.jsonl and roundtrip.jsonl.
 * Output, in the same directory: classes.jsonl (every string that isn't
 * identical) and summary.json. Skipped unless PASS4_DIR is set.
 */
import * as fs from "node:fs";
import * as path from "node:path";
import * as readline from "node:readline";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { MathItemPatch } from "@math3d/mathitem-configs";
import { evaluateScene } from "../evaluateNext";
import {
  CLASSES,
  causes,
  changeSignature,
  type Cause,
  compare,
  hasPlainBracket,
  worse,
  type Class,
  type Parsed,
} from "./classify";
import { mathStrings, type Role } from "./strings";

const dir = process.env.PASS4_DIR;

/** Scenes evaluated per candidate string, most-viewed first. */
const EVAL_SCENES = 3;
/** Examples kept per class and change signature. */
const SIGNATURES = 40;

type StringEntry = {
  latex: string;
  roles: Role[];
  scenes: number;
  weight: number;
  occurrences: number;
  top: { key: string; times_accessed: number }[];
};
type Edit = { caret: string; stored: string | null; settled: boolean };
type RoundTrip = {
  latex: string;
  load?: { value: string; errors: string[] };
  edits?: Edit[];
  failure?: string;
};
type Occurrence = {
  key: string;
  times_accessed: number;
  items: MathItemPatch[];
  itemId: string;
  path: string;
};
type Verdict = {
  latex: string;
  class: Class;
  flags: string[];
  stored: string[];
  errors: string[];
  signature?: string;
  /** For a meaning change or an edit that breaks a string. */
  causes?: Cause[];
  parsed?: Record<string, [Parsed, Parsed]>;
  scenes: number;
  weight: number;
  top: StringEntry["top"];
  evaluated?: {
    key: string;
    times_accessed: number;
    itemId: string;
    path: string;
    edited: string;
    differs: string[];
  }[];
};

const FLAGS = [
  "plain_bracket",
  "mathlive_error",
  "caret_dependent",
  "load_differs",
] as const;

const readJsonl = async <T>(file: string, each: (row: T) => void) => {
  const lines = readline.createInterface({
    input: fs.createReadStream(file),
    crlfDelay: Infinity,
  });
  // eslint-disable-next-line no-restricted-syntax
  for await (const line of lines) if (line) each(JSON.parse(line));
};

const classify = (s: StringEntry, rt: RoundTrip): Verdict => {
  const flags: string[] = [];
  if (hasPlainBracket(s.latex)) flags.push("plain_bracket");
  const errors = rt.load?.errors ?? [];
  if (errors.length) flags.push("mathlive_error");
  if (rt.load && rt.load.value !== s.latex) flags.push("load_differs");
  const base = {
    latex: s.latex,
    flags,
    errors,
    scenes: s.scenes,
    weight: s.weight,
    top: s.top,
  };
  if (!rt.edits) return { ...base, class: "unsettled", stored: [] };
  const stored = [...new Set(rt.edits.map((e) => e.stored))];
  if (stored.length > 1) flags.push("caret_dependent");
  let cls = "identical" as Class;
  let parsed: Verdict["parsed"];
  let signature: string | undefined;
  rt.edits.forEach((e) => {
    const c = e.settled ? compare(s.latex, e.stored, s.roles) : null;
    const next = c ? c.class : "unsettled";
    if (next !== "identical" && worse(cls, next) === next) {
      parsed = c?.parsed;
      signature =
        e.stored === null ? undefined : changeSignature(s.latex, e.stored);
    }
    cls = worse(cls, next);
  });
  const changed = stored.find((v): v is string => v !== null && v !== s.latex);
  return {
    ...base,
    class: cls,
    stored: stored.filter((v): v is string => v !== null),
    parsed,
    signature,
    ...((cls === "meaning_change" || cls === "breaks_on_edit") &&
      changed !== undefined && { causes: causes(s.latex, changed) }),
  };
};

const setPath = (
  obj: Record<string, unknown>,
  keys: string[],
  value: string,
) => {
  const [head, ...rest] = keys;
  if (!rest.length) {
    // eslint-disable-next-line no-param-reassign
    obj[head] = value;
  } else {
    setPath(obj[head] as Record<string, unknown>, rest, value);
  }
};

const withEdited = (o: Occurrence, edited: string): MathItemPatch[] =>
  o.items.map((item) => {
    if (item.id !== o.itemId) return item;
    const copy = structuredClone(item);
    setPath(
      copy.properties as Record<string, unknown>,
      o.path.split("."),
      edited,
    );
    return copy;
  });

type SceneResult = ReturnType<typeof evaluateScene>;
/** The fields whose status or value differ; two errors count as alike. */
const differingFields = (a: SceneResult, b: SceneResult): string[] =>
  Object.keys(a).flatMap((itemId) =>
    Object.keys(a[itemId]).flatMap((field) => {
      const x = a[itemId][field];
      const y = b[itemId]?.[field];
      if (!y) return [`${itemId}.${field}`];
      if (x.status !== "ok" && y.status !== "ok") return [];
      const same =
        x.status === y.status &&
        JSON.stringify(x.value) === JSON.stringify(y.value);
      return same ? [] : [`${itemId}.${field}: ${x.status} → ${y.status}`];
    }),
  );

const tally = () => ({ strings: 0, occurrences: 0, scenes: 0, weight: 0 });

describe.skipIf(!dir)("pass 4: classify", () => {
  beforeAll(() => {
    // parser/src/evaluate.ts warns on every mathjs error.
    vi.spyOn(console, "warn").mockImplementation(() => {});
  });
  afterAll(() => {
    vi.restoreAllMocks();
  });

  it("classifies every round trip", async () => {
    const started = Date.now();
    const strings = new Map<string, StringEntry>();
    await readJsonl<StringEntry>(path.join(dir!, "strings.jsonl"), (s) =>
      strings.set(s.latex, s),
    );
    const verdicts = new Map<string, Verdict>();
    await readJsonl<RoundTrip>(path.join(dir!, "roundtrip.jsonl"), (rt) => {
      const s = strings.get(rt.latex);
      if (s) verdicts.set(rt.latex, classify(s, rt));
    });
    const missing = strings.size - verdicts.size;

    const byClass = Object.fromEntries(CLASSES.map((c) => [c, tally()]));
    const byFlag = Object.fromEntries(FLAGS.map((f) => [f, tally()]));
    const byCause: Record<string, ReturnType<typeof tally>> = {};
    // Scenes with a string an edit changes in meaning or breaks.
    const atRisk = { scenes: 0, weight: 0 };
    const crossTab: Record<string, number> = {};
    verdicts.forEach((v) => {
      const s = strings.get(v.latex)!;
      byClass[v.class].strings += 1;
      byClass[v.class].occurrences += s.occurrences;
      v.causes?.forEach((c) => {
        byCause[c] ??= tally();
        byCause[c].strings += 1;
        byCause[c].occurrences += s.occurrences;
      });
      v.flags.forEach((f) => {
        byFlag[f].strings += 1;
        byFlag[f].occurrences += s.occurrences;
        crossTab[`${f}|${v.class}`] = (crossTab[`${f}|${v.class}`] ?? 0) + 1;
      });
    });

    // Scenes and views per class and flag, and the candidates' scenes.
    const CANDIDATE: Class[] = ["meaning_change", "breaks_on_edit"];
    const occurrences = new Map<string, Occurrence[]>();
    let scenes = 0;
    let totalWeight = 0;
    await readJsonl<{
      key: string;
      times_accessed: number;
      migrated: { items: MathItemPatch[] } | null;
    }>(path.join(dir!, "legacy.jsonl"), (scene) => {
      if (!scene.migrated) return;
      scenes += 1;
      const weight = scene.times_accessed ?? 0;
      totalWeight += weight;
      const classes = new Set<string>();
      const flags = new Set<string>();
      const sceneCauses = new Set<string>();
      mathStrings(scene.migrated.items).forEach((o) => {
        const v = verdicts.get(o.latex);
        if (!v) return;
        classes.add(v.class);
        v.flags.forEach((f) => flags.add(f));
        v.causes?.forEach((c) => sceneCauses.add(c));
        if (!CANDIDATE.includes(v.class)) return;
        const list = occurrences.get(o.latex) ?? [];
        if (list.some((x) => x.key === scene.key)) return;
        list.push({
          key: scene.key,
          times_accessed: weight,
          items: scene.migrated!.items,
          itemId: o.itemId,
          path: o.path,
        });
        list.sort((a, b) => b.times_accessed - a.times_accessed);
        list.length = Math.min(list.length, EVAL_SCENES);
        occurrences.set(o.latex, list);
      });
      if (CANDIDATE.some((c) => classes.has(c))) {
        atRisk.scenes += 1;
        atRisk.weight += weight;
      }
      classes.forEach((c) => {
        byClass[c].scenes += 1;
        byClass[c].weight += weight;
      });
      flags.forEach((f) => {
        byFlag[f].scenes += 1;
        byFlag[f].weight += weight;
      });
      sceneCauses.forEach((c) => {
        byCause[c].scenes += 1;
        byCause[c].weight += weight;
      });
    });

    // Evaluate each candidate's scenes as stored and as the edit leaves them.
    const evalTally = { strings_differ: 0, strings_same: 0, crashed: 0 };
    occurrences.forEach((list, latex) => {
      const v = verdicts.get(latex)!;
      const edited = v.stored.find((x) => x !== latex);
      if (edited === undefined) return;
      v.evaluated = list.map((o) => {
        let differs: string[];
        try {
          differs = differingFields(
            evaluateScene({ items: o.items }),
            evaluateScene({ items: withEdited(o, edited) }),
          );
        } catch (err) {
          evalTally.crashed += 1;
          differs = [`crash: ${(err as Error).message}`];
        }
        return {
          key: o.key,
          times_accessed: o.times_accessed,
          itemId: o.itemId,
          path: o.path,
          edited,
          differs,
        };
      });
      if (v.evaluated.some((e) => e.differs.length)) {
        evalTally.strings_differ += 1;
      } else {
        evalTally.strings_same += 1;
      }
    });

    // The heaviest change signatures per class.
    const signatures: Record<
      string,
      { signature: string; strings: number; weight: number; example: string }[]
    > = {};
    CLASSES.filter((c) => c !== "identical").forEach((c) => {
      const groups = new Map<
        string,
        { signature: string; strings: number; weight: number; example: string }
      >();
      verdicts.forEach((v) => {
        if (v.class !== c) return;
        const sig = v.signature ?? "(none)";
        const g = groups.get(sig) ?? {
          signature: sig,
          strings: 0,
          weight: 0,
          example: v.latex,
        };
        g.strings += 1;
        g.weight += v.weight;
        groups.set(sig, g);
      });
      signatures[c] = [...groups.values()]
        .sort((a, b) => b.weight - a.weight)
        .slice(0, SIGNATURES);
    });
    const errorCodes: Record<string, number> = {};
    verdicts.forEach((v) =>
      v.errors.forEach((e) => {
        const code = e.split(":")[0];
        errorCodes[code] = (errorCodes[code] ?? 0) + 1;
      }),
    );

    const fd = fs.openSync(path.join(dir!, "classes.jsonl"), "w");
    [...verdicts.values()]
      .filter((v) => v.class !== "identical" || v.flags.length)
      .sort((a, b) => b.weight - a.weight)
      .forEach((v) => fs.writeSync(fd, `${JSON.stringify(v)}\n`));
    fs.closeSync(fd);
    const summary = {
      scenes,
      weight: totalWeight,
      strings: strings.size,
      missing,
      byClass,
      byFlag,
      byCause,
      atRisk,
      crossTab,
      evaluation: evalTally,
      errorCodes,
      signatures,
      seconds: Math.round((Date.now() - started) / 1000),
    };
    fs.writeFileSync(
      path.join(dir!, "summary.json"),
      `${JSON.stringify(summary, null, 2)}\n`,
    );
    process.stderr.write(
      `${JSON.stringify({ byClass, byFlag, byCause, evaluation: evalTally }, null, 1)}\n`,
    );
    expect(verdicts.size).toBeGreaterThan(0);
  }, 7_200_000);
});

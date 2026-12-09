/**
 * Legacy audit, pass 4, step 1: the distinct strings in translated scenes'
 * math fields (docs/reports/legacy-audit/2026-12-08-pass4-spec.md).
 *
 * Input: PASS4_LEGACY, legacy.jsonl from export_legacy_audit. Output:
 * PASS4_STRINGS, one line per distinct string, most-viewed first. Skipped
 * unless PASS4_STRINGS is set.
 */
import * as fs from "node:fs";
import * as readline from "node:readline";
import { describe, expect, it } from "vitest";
import { mathStrings, type Role } from "./strings";

const input = process.env.PASS4_LEGACY;
const output = process.env.PASS4_STRINGS;

/** The most-viewed scenes a string appears in, kept per string. */
const TOP = 5;

type Entry = {
  latex: string;
  roles: Set<Role>;
  scenes: number;
  weight: number;
  occurrences: number;
  fields: Map<string, number>;
  top: {
    key: string;
    times_accessed: number;
    itemId: string;
    type: string;
    path: string;
  }[];
};

describe.skipIf(!output)("pass 4: math strings", () => {
  it("collects every distinct string", async () => {
    if (!input) throw new Error("Set PASS4_LEGACY");
    const entries = new Map<string, Entry>();
    const lines = readline.createInterface({
      input: fs.createReadStream(input),
      crlfDelay: Infinity,
    });
    let scenes = 0;
    // eslint-disable-next-line no-restricted-syntax
    for await (const line of lines) {
      if (!line) continue; // eslint-disable-line no-continue
      const scene = JSON.parse(line);
      if (!scene.migrated) continue; // eslint-disable-line no-continue
      scenes += 1;
      const weight: number = scene.times_accessed ?? 0;
      const seen = new Set<string>();
      mathStrings(scene.migrated.items).forEach((o) => {
        let entry = entries.get(o.latex);
        if (!entry) {
          entry = {
            latex: o.latex,
            roles: new Set(),
            scenes: 0,
            weight: 0,
            occurrences: 0,
            fields: new Map(),
            top: [],
          };
          entries.set(o.latex, entry);
        }
        entry.roles.add(o.role);
        entry.occurrences += 1;
        const field = `${o.type}.${o.path.replace(/\.\d+/g, ".n")}`;
        entry.fields.set(field, (entry.fields.get(field) ?? 0) + 1);
        if (seen.has(o.latex)) return;
        seen.add(o.latex);
        entry.scenes += 1;
        entry.weight += weight;
        const { top } = entry;
        if (top.length < TOP || weight > top[top.length - 1].times_accessed) {
          top.push({
            key: scene.key,
            times_accessed: weight,
            itemId: o.itemId,
            type: o.type,
            path: o.path,
          });
          top.sort((a, b) => b.times_accessed - a.times_accessed);
          top.length = Math.min(top.length, TOP);
        }
      });
    }
    const sorted = [...entries.values()].sort((a, b) => b.weight - a.weight);
    const fd = fs.openSync(output!, "w");
    sorted.forEach((e) => {
      fs.writeSync(
        fd,
        `${JSON.stringify({
          ...e,
          roles: [...e.roles].sort(),
          fields: Object.fromEntries(e.fields),
        })}\n`,
      );
    });
    fs.closeSync(fd);
    process.stderr.write(
      `${scenes} scenes, ${sorted.length} distinct strings\n`,
    );
    expect(sorted.length).toBeGreaterThan(0);
  }, 3_600_000);
});

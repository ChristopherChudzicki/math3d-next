import { describe, expect, it } from "vitest";
import {
  reuseSample,
  selectSample,
  summarize,
  type SceneSummary,
} from "./sample.ts";

const scene = (
  key: string,
  weight: number,
  extra: Partial<SceneSummary> = {},
): SceneSummary => ({
  key,
  weight,
  features: [],
  tags: [],
  pass2: "equal",
  clusters: [],
  ...extra,
});

const options = {
  top: 0,
  random: 0,
  seed: 1,
  examples: {},
  calibrationClusters: 0,
  examplesPerCluster: 0,
};

const groupsOf = (entries: ReturnType<typeof selectSample>) =>
  Object.fromEntries(entries.map((e) => [e.key, e.groups]));

describe("summarize", () => {
  it("labels pass 2 equal, clean or unclean", () => {
    const legacy = { key: "k", times_accessed: 1, migrated: { items: [] } };
    expect(summarize(legacy, [], { verdict: "clean", pairs: [] }).pass2).toBe(
      "equal",
    );
    expect(summarize(legacy, [], { verdict: "clean", pairs: [{}] }).pass2).toBe(
      "clean",
    );
    expect(
      summarize(legacy, [], { verdict: "unclean", pairs: [{}] }).pass2,
    ).toBe("unclean");
    expect(summarize(legacy, [], undefined).pass2).toBe("excluded");
  });
});

describe("selectSample", () => {
  const scenes = Array.from({ length: 50 }, (_, i) => scene(`s${i}`, i));

  it("takes the most-viewed scenes as `top`", () => {
    const entries = selectSample(scenes, { ...options, top: 2 });
    expect(groupsOf(entries)).toEqual({ s49: ["top"], s48: ["top"] });
  });

  it("draws `random` reproducibly from its seed", () => {
    const pick = (seed: number) =>
      selectSample(scenes, { ...options, random: 10, seed }).map((e) => e.key);
    expect(pick(1)).toHaveLength(10);
    expect(pick(1)).toEqual(pick(1));
    expect(pick(1)).not.toEqual(pick(2));
  });

  it("adds the most-viewed scene with a feature no sampled scene has", () => {
    const withFeature = [
      scene("a", 100, { features: ["type:AXIS"] }),
      scene("b", 5, { features: ["type:LINE"] }),
      scene("c", 3, { features: ["type:LINE"] }),
    ];
    const entries = selectSample(withFeature, { ...options, top: 1 });
    expect(groupsOf(entries)).toEqual({ a: ["top"], b: ["feature:type:LINE"] });
  });

  it("adds examples of the heaviest `differ` clusters", () => {
    const light = "LINE|coords|differ|other";
    const heavy = "POINT|coords|differ|other";
    const withClusters = [
      scene("a", 1, { clusters: [light] }),
      scene("b", 9, { clusters: [heavy] }),
      scene("c", 9, { clusters: ["POINT|coords|regression|x"] }),
    ];
    const entries = selectSample(withClusters, {
      ...options,
      examples: { [light]: ["a"], [heavy]: ["b"] },
      calibrationClusters: 1,
      examplesPerCluster: 1,
    });
    expect(groupsOf(entries)).toEqual({ b: [`calibration:${heavy}`] });
  });
});

describe("reuseSample", () => {
  it("keeps an earlier sample's keys and groups, with current summaries", () => {
    const entries = reuseSample(
      [scene("a", 1), scene("b", 5, { pass2: "unclean" }), scene("c", 9)],
      [
        { key: "b", groups: ["random"] },
        { key: "gone", groups: ["top"] },
      ],
    );
    expect(entries).toEqual([
      { ...scene("b", 5, { pass2: "unclean" }), groups: ["random"] },
    ]);
  });
});

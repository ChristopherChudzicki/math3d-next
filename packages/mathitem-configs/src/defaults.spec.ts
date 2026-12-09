import { describe, expect, test } from "vitest";
import { mathItemConfigs } from "./configs";

/** Every string in a value, however deeply nested. */
const strings = (value: unknown): string[] => {
  if (typeof value === "string") return [value];
  if (value && typeof value === "object") {
    return Object.values(value).flatMap(strings);
  }
  return [];
};

describe.each(Object.values(mathItemConfigs))("$type defaults", (config) => {
  // MathLive pairs a retyped "[" with a \right] but not with a plain "]":
  // delete and retype the "[" of "[0,0,0]" and the field shows "[0,0,0]]".
  test("every bracket is a \\left[ or \\right]", () => {
    const { properties } = config.make("id");
    const bare = strings(properties).filter((s) =>
      /(?<!\\left)\[|(?<!\\right)\]/.test(s),
    );
    expect(bare).toEqual([]);
  });
});

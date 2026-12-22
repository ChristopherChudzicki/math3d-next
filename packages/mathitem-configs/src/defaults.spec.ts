import { expect, test } from "vitest";
import { mathItemConfigs } from "./configs";

/** Every string in a value, however deeply nested. */
const strings = (value: unknown): string[] => {
  if (typeof value === "string") return [value];
  if (value && typeof value === "object") {
    return Object.values(value).flatMap(strings);
  }
  return [];
};

// MathLive pairs a retyped "[" with a \right] but not with a plain "]":
// delete and retype the "[" of "[0,0,0]" and the field shows "[0,0,0]]".
test.each(Object.values(mathItemConfigs))(
  "every bracket in $type defaults is fenced by \\left or \\right",
  (config) => {
    const { properties } = config.make("id");
    const bare = strings(properties).filter((s) =>
      /(?<!\\left)(\[|\\lbrack)|(?<!\\right)(\]|\\rbrack)/.test(s),
    );
    expect(bare).toEqual([]);
  },
);

// An unbraced argument is the next token alone: MathLive reads "\sqrt(x)" as
// a root over "(" and writes it back as "\sqrt{(}x)".
test.each(Object.values(mathItemConfigs))(
  "no \\sqrt or \\frac in $type defaults takes a bare parenthesis as its argument",
  (config) => {
    const { properties } = config.make("id");
    const bare = strings(properties).filter((s) =>
      /\\(sqrt|frac)\s*\(/.test(s),
    );
    expect(bare).toEqual([]);
  },
);

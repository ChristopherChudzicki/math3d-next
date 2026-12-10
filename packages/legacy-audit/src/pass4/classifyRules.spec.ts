import { describe, expect, it } from "vitest";
import {
  causes,
  changeSignature,
  compare,
  dropsLogBase,
  hasPlainBracket,
} from "./classify";

describe("compare", () => {
  it.each([
    { original: "x^2", stored: "x^2", roles: ["expr"], expected: "identical" },
    {
      original: "x_a",
      stored: "x_{a}",
      roles: ["expr"],
      expected: "same_parse",
    },
    {
      original: "(a)+b",
      stored: "a+b",
      roles: ["expr"],
      expected: "same_parse",
    },
    {
      original: "γ+1",
      stored: "\\gamma+1",
      roles: ["expr"],
      expected: "meaning_change",
    },
    {
      original: "(a+b)c",
      stored: "a+bc",
      roles: ["expr"],
      expected: "meaning_change",
    },
    {
      original: "x",
      stored: "y",
      roles: ["param"],
      expected: "meaning_change",
    },
    {
      original: "\\sin((a))",
      stored: "\\sin(a))",
      roles: ["expr"],
      expected: "breaks_on_edit",
    },
    { original: "x+", stored: "x", roles: ["expr"], expected: "fixed_on_edit" },
    { original: "x+", stored: "x+{}", roles: ["expr"], expected: "both_fail" },
  ] as const)(
    "$original → $stored is $expected",
    ({ original, stored, roles, expected }) => {
      expect(compare(original, stored, [...roles]).class).toBe(expected);
    },
  );

  it("takes the worse class over the string's roles", () => {
    // `ab` → `a b`: a name becomes a product, and a parameter becomes invalid.
    expect(compare("ab", "a b", ["expr"]).class).toBe("meaning_change");
    expect(compare("ab", "a b", ["expr", "param"]).class).toBe(
      "breaks_on_edit",
    );
    // `2a` is a value but not a name.
    expect(compare("a", "2a", ["expr", "lhs"]).class).toBe("breaks_on_edit");
  });
});

describe("hasPlainBracket", () => {
  it.each([
    ["[0,0,0]", true],
    ["\\lbrack0,0\\rbrack", true],
    ["\\left[0,0\\right]", false],
    ["\\left\\lbrack0,0\\right\\rbrack", false],
    ["\\sqrt[3]{x}", false],
  ])("%s → %s", (latex, expected) => {
    expect(hasPlainBracket(latex)).toBe(expected);
  });
});

describe("changeSignature", () => {
  it("names a change of spaces only", () => {
    expect(changeSignature("[0.5, 1]", "[0.5,1]")).toBe("whitespace");
  });

  it("keeps only the differing part, with numbers written 0", () => {
    expect(changeSignature("2γ+13", "2\\gamma+13")).toBe("γ → \\gamma");
    expect(changeSignature("x_12+y", "x_{12}+y")).toBe("0 → {0}");
  });
});

describe("causes", () => {
  it.each([
    ["2γ", "2\\gamma", "non_ascii"],
    ["x−1", "x-1", "non_ascii"],
    ["γ^(2)", "γ^{(}2)", "unbraced_superscript"],
    ["x^(2)", "x^{(}2)", "unbraced_superscript"],
    ["x^.5", "x^{.}5", "unbraced_superscript"],
    ["\\sin((a))", "\\sin(a))", "paren_dropped"],
    ["a_{1,b}_2", "a_{1,b2}", "double_script"],
    ["e^{-x}^2", "e^{-x2}", "double_script"],
    ["z'", "z^{\\prime}", "prime"],
    ["a", "b", "other"],
  ])("%s → %s is %s", (a, b, expected) => {
    expect(causes(a, b)).toEqual([expected]);
  });
});

describe("dropsLogBase", () => {
  it("is true only when an edit loses a `\\log` base", () => {
    expect(dropsLogBase("\\log_2(x)", "(x)")).toBe(true);
    expect(dropsLogBase("\\log_2(x)", "\\log_{2}(x)")).toBe(false);
  });
});

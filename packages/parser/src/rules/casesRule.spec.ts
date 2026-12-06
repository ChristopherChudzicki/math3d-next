import { describe, expect, test } from "vitest";
import { splitRows } from "./casesRule";

describe("splitRows", () => {
  test("splits rows at \\\\ and cells at &", () => {
    expect(splitRows(String.raw`a & b\\ c & \text{otherwise}`)).toEqual([
      { value: "a", condition: "b" },
      { value: "c", condition: String.raw`\text{otherwise}` },
    ]);
  });

  test("drops the empty row after a trailing \\\\", () => {
    expect(splitRows(String.raw`\frac{a}{b} & x<0\\`)).toEqual([
      { value: String.raw`\frac{a}{b}`, condition: "x<0" },
    ]);
  });

  test("doesn't split at an escaped \\&", () => {
    expect(splitRows(String.raw`a\&b & x=0`)).toEqual([
      { value: String.raw`a\&b`, condition: "x=0" },
    ]);
  });

  test("a row with no & has an empty condition", () => {
    expect(splitRows(String.raw`a & b\\ c`)).toEqual([
      { value: "a", condition: "b" },
      { value: "c", condition: "" },
    ]);
  });
});

import { describe, test, expect } from "vitest";
import { latexParser as parser } from "../parsers";
import { NullDelimiterError } from "./nullDelimiterRule";

describe("a null delimiter errors", () => {
  test.each([
    // Each shows as [1,2]: a plain bracket stands where the null delimiter is.
    "\\left\\lbrack1,2]\\right.",
    "\\left.[1,2\\right]",
    // TeX allows a space before the dot.
    "\\left\\lbrack1,2]\\right .5",
    // At the end of a cell, where casesRule drops a full stop.
    "\\begin{cases}\\left(1)\\right. & x>0\\end{cases}",
  ])("%s", (latex) => {
    expect(() => parser.parse(latex)).toThrow(NullDelimiterError);
  });
});

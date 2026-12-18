import { describe, test, expect } from "vitest";
import invariant from "tiny-invariant";
import { isTypesettable, LATEX_SPAN } from "../latexLabel";
import { DetailedAssignmentError } from "../MathJsParser";
import { latexParser as parser } from "../parsers";
import { ParameterErrors } from "./validateParameters";
import { PrimeError } from "./primeRule";

const MESSAGE = String.raw`Primes aren't supported. For a derivative, type diff: \(\frac{\differentialD f(t)}{\differentialD t}\).`;

/** The error parsing `parseable` throws. */
const parseError = (parseable: Parameters<typeof parser.parse>[0]) => {
  try {
    parser.parse(parseable);
  } catch (err) {
    invariant(err instanceof Error);
    return err;
  }
  throw new Error("Expected parser.parse to throw.");
};

describe("a prime errors", () => {
  test.each([
    // As stored by legacy scenes, and as pasted.
    "f'(t)",
    "f′(t)",
    "f″(t)",
    "f‴(t)",
    // MathLive's ' and ''.
    "f^{\\prime}(t)",
    "f^\\prime (t)",
    "f^{\\doubleprime}(t)",
  ])("%s", (latex) => {
    const err = parseError(latex);
    expect(err).toBeInstanceOf(PrimeError);
    expect(err).toHaveProperty("message", MESSAGE);
  });

  test("a prime in a subscript has the subscript's message", () => {
    expect(() => parser.parse("x_{\\prime}")).toThrow(
      `"′" can't go in a subscript.`,
    );
  });

  test("a left side names the problem", () => {
    const err = parseError({
      type: "assignment",
      lhs: "f^{\\prime}(t)",
      rhs: "1",
    });
    invariant(err instanceof DetailedAssignmentError);
    expect(err.lhs?.message).toBe(MESSAGE);
  });

  test("an item function's parameter has its own error", () => {
    const err = parseError({
      type: "function",
      params: ["t", "s'"],
      rhs: "t",
    });
    invariant(err instanceof DetailedAssignmentError);
    invariant(err.lhs instanceof ParameterErrors);
    expect(Object.keys(err.lhs.paramErrors)).toEqual(["1"]);
    expect(err.lhs.paramErrors[1]).toHaveProperty("message", MESSAGE);
  });

  test("the message's derivative is typeset", () => {
    const spans = [...MESSAGE.matchAll(LATEX_SPAN)].map(([, latex]) => latex);
    expect(spans).toHaveLength(1);
    expect(spans.every(isTypesettable)).toBe(true);
  });
});

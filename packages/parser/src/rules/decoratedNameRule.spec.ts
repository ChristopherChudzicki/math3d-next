import { describe, test, expect } from "vitest";
import invariant from "tiny-invariant";
import { DetailedAssignmentError } from "../MathJsParser";
import { latexParser as parser } from "../parsers";
import { ParameterErrors } from "./validateParameters";

const evaluate = (latex: string, scope: Record<string, unknown> = {}) =>
  parser.parse(latex).evaluate(new Map(Object.entries(scope)));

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

describe("an accent makes a name of its own", () => {
  test.each([
    ["\\hat{e}", "e$hat"],
    ["\\hat e", "e$hat"],
    ["\\hat{e}_{r}", "e$hat_r"],
    ["\\hat{e}_r", "e$hat_r"],
    ["\\hat{e_{r}}", "e$hat_r"],
    ["\\vec{v}", "v$vec"],
    ["\\bar{x}", "x$bar"],
    ["\\tilde{y}", "y$tilde"],
    ["\\hat{\\theta}", "theta$hat"],
    ["\\hat\\theta", "theta$hat"],
    ["\\hat{\\mathrm{e}}", "e$hat"],
    ["v_{\\hat{e}}", "v_e$hat"],
    ["\\hat{i}_1", "i$hat_1"],
  ])("%s is %s", (latex, name) => {
    expect(parser.parse(latex).dependencies).toEqual(new Set([name]));
  });

  test.each([
    ["\\hat{i}", [1, 0, 0]],
    ["\\hat{\\imath}", [1, 0, 0]],
    ["\\hat{\\jmath}", [0, 1, 0]],
    ["\\hat{z}", [0, 0, 1]],
    ["\\hat{\\mathbf{i}}", [1, 0, 0]],
    ["\\mathbf{\\hat{i}}", [1, 0, 0]],
    ["\\bm{\\hat{y}}", [0, 1, 0]],
    ["\\boldsymbol{\\hat{k}}", [0, 0, 1]],
    ["\\bold{\\hat{x}}", [1, 0, 0]],
    ["\\boldsymbol{\\hat{\\imath}}", [1, 0, 0]],
    ["\\mathbf{\\hat j}", [0, 1, 0]],
  ])("%s is the unit vector %o", (latex, expected) => {
    expect(evaluate(latex)).toEqual(expected);
  });

  test("a user's \\hat{x} replaces only the plain-hat x", () => {
    const scope = { x$hat: [5, 5, 5] };
    expect(evaluate("\\hat{x}", scope)).toEqual([5, 5, 5]);
    expect(evaluate("\\hat{\\mathbf{x}}", scope)).toEqual([1, 0, 0]);
  });

  test("a bold-hat unit vector is spaced off a letter or digit after it", () => {
    expect(evaluate("\\hat{\\mathbf{i}}t", { t: 2 })).toEqual([2, 0, 0]);
    expect(evaluate("\\hat{\\mathbf{i}}2")).toEqual([2, 0, 0]);
  });
});

describe("a decorated name reads as any other name", () => {
  test.each([
    ["x\\hat{e}", { x: 2, e$hat: 3 }, 6],
    ["\\hat{e}x", { x: 2, e$hat: 3 }, 6],
    ["\\hat{e}\\frac{1}{2}", { e$hat: 3 }, 1.5],
    ["\\hat{\\theta}\\sin t", { theta$hat: 2, t: Math.PI / 2 }, 2],
    [
      String.raw`x\hat{e}\begin{cases}1 & x<0\\ 2 & \text{else}\end{cases}`,
      { x: 2, e$hat: 3 },
      12,
    ],
    ["\\hat{e}(2)", { e$hat: (t: number) => t + 1 }, 3],
  ])("%s at %o", (latex, scope, expected) => {
    expect(evaluate(latex, scope)).toBeCloseTo(expected);
  });

  test("defines a name and a function", () => {
    expect(
      parser.parse({ type: "assignment", lhs: "\\hat{e}_{r}", rhs: "1" }),
    ).toHaveProperty("name", "e$hat_r");
    const f = parser.parse({
      type: "assignment",
      lhs: "\\vec{r}(t)",
      rhs: "2t",
    });
    expect(f).toHaveProperty("name", "r$vec");
    expect((f.evaluate() as (t: number) => number)(3)).toBe(6);
  });

  test("is an item function's parameter", () => {
    const node = parser.parse({
      type: "function",
      params: ["\\hat{u}"],
      rhs: "2\\hat{u}",
    });
    expect((node.evaluate() as (u: number) => number)(3)).toBe(6);
  });

  test("is a derivative's variable", () => {
    expect(
      parser
        .parse("\\frac{\\partial \\hat{u}^3}{\\partial \\hat{u}}")
        .toString(),
    ).toBe("diff($$f(u$0) = u$0 ^ (3), u$hat)");
  });
});

describe("errors", () => {
  const ONE_LETTER = "\\hat goes over one letter, like \\hat{e}.";
  test.each([
    ["\\hat{}", "\\hat needs a letter under it, like \\hat{e}."],
    ["x+\\hat", "\\hat needs a letter under it, like \\hat{e}."],
    ["\\vec{\\placeholder{}}", "\\vec needs a letter under it, like \\vec{e}."],
    [
      "\\vec{ex}",
      "\\vec goes over one letter, like \\vec{e}. Press Space after the letter to leave the accent.",
    ],
    ["\\hat{2}", ONE_LETTER],
    ["\\hat{\\vec{v}}", ONE_LETTER],
    ["\\hat{\\uniti}", ONE_LETTER],
    ["\\hat{e_{r}x}", ONE_LETTER],
    ["\\mathbf{w}", "Bold names aren't supported. For a vector, use \\vec{w}."],
    [
      "\\hat{\\mathbf{i}}_1",
      "Bold names aren't supported. For a vector, use \\vec{w}.",
    ],
    [
      "\\dot{x}",
      "\\dot isn't supported. Give the derivative its own name, like v.",
    ],
    [
      "\\ddot{x}",
      "\\ddot isn't supported. Give the derivative its own name, like v.",
    ],
    [
      "\\mathbb{R}",
      "\\mathbb isn't supported. Use \\hat, \\vec, \\bar or \\tilde.",
    ],
    ["\\sum_{n=1}^{3}n", "Sums and integrals aren't supported."],
    ["\\int_0^1x", "Sums and integrals aren't supported."],
  ])("%s", (latex, message) => {
    expect(() => parser.parse(latex)).toThrow(message);
  });

  test("a left side names the problem", () => {
    const err = parseError({ type: "assignment", lhs: "\\hat{ex}", rhs: "1" });
    invariant(err instanceof DetailedAssignmentError);
    expect(err.lhs?.message).toMatch(/^\\hat goes over one letter/);
  });

  test("an item function's parameter has its own error", () => {
    const err = parseError({
      type: "function",
      params: ["t", "\\hat{ex}"],
      rhs: "t",
    });
    invariant(err instanceof DetailedAssignmentError);
    invariant(err.lhs instanceof ParameterErrors);
    expect(Object.keys(err.lhs.paramErrors)).toEqual(["1"]);
    expect(err.lhs.paramErrors[1].message).toMatch(
      /^\\hat goes over one letter/,
    );
  });
});

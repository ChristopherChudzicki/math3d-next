import { describe, it, test, expect } from "vitest";
import math from "./mathjs";

describe("mathjs instance", () => {
  it("defines trig functions", () => {
    expect(math.sin).toBeDefined();
    expect(math.cos).toBeDefined();
    expect(math.tan).toBeDefined();
    expect(math.asin).toBeDefined();
    expect(math.acos).toBeDefined();
    expect(math.atan).toBeDefined();

    expect(math.sec).toBeDefined();
    expect(math.csc).toBeDefined();
    expect(math.cot).toBeDefined();
    expect(math.asec).toBeDefined();
    expect(math.acsc).toBeDefined();
    expect(math.acot).toBeDefined();
  });

  it("takes y first in 2-argument arctan, like atan2(y, x)", () => {
    expect(math.evaluate("arctan(1, -2)")).toBeCloseTo(Math.atan2(1, -2));
    expect(math.evaluate("arctan(1)")).toBeCloseTo(Math.PI / 4);
  });

  test.each([
    { expr: "[10, 20, 30][1]", expected: 10 },
    { expr: "[10, 20, 30][end]", expected: 30 },
    { expr: "[10, 20, 30][2:3]", expected: [20, 30] },
    { expr: "[10, 20, 30][:]", expected: [10, 20, 30] },
    { expr: "map([10, 20], f(x, i) = i[1])", expected: [1, 2] },
    { expr: "1:3", expected: [1, 2, 3] },
    { expr: "column([1, 2; 3, 4], 1)", expected: [[1], [3]] },
    { expr: "max([1, 5; 3, 2], 1)", expected: [3, 5] },
    { expr: "min([1, 5; 3, 2], 2)", expected: [1, 2] },
    { expr: "sum([1, 5; 3, 2], 2)", expected: [6, 5] },
    { expr: "mean([1, 5; 3, 2], 1)", expected: [2, 3.5] },
    {
      expr: "concat([1, 2; 3, 4], [5, 6; 7, 8], 1)",
      expected: [
        [1, 2],
        [3, 4],
        [5, 6],
        [7, 8],
      ],
    },
  ])("indexes from 1 in expressions: $expr", ({ expr, expected }) => {
    expect(math.evaluate(expr).valueOf()).toEqual(expected);
  });

  it("indexes diff's Jacobian from 1 with subset and index", () => {
    const F = (x: number, y: number, z: number) => [x * y, y * z, z * x];
    const entry = (i: number, j: number) =>
      math.evaluate("subset(diff(F, 1, 2, 3), index(i, j))", { F, i, j });
    // Row i holds the partials with respect to the i-th variable:
    // [[y, 0, z], [x, z, 0], [0, y, x]] at (1, 2, 3).
    expect(entry(1, 3)).toBeCloseTo(3);
    expect(entry(3, 2)).toBeCloseTo(2);
  });

  it("reports an out-of-range index from 1", () => {
    expect(() => math.evaluate("subset([1, 2, 3], index(4))")).toThrow(
      "Index out of range (4 > 3)",
    );
  });

  it("defines hyperbolic trig functions", () => {
    expect(math.sinh).toBeDefined();
    expect(math.cosh).toBeDefined();
    expect(math.tanh).toBeDefined();
    expect(math.asinh).toBeDefined();
    expect(math.acosh).toBeDefined();
    expect(math.atanh).toBeDefined();

    expect(math.sech).toBeDefined();
    expect(math.csch).toBeDefined();
    expect(math.coth).toBeDefined();
    expect(math.asech).toBeDefined();
    expect(math.acsch).toBeDefined();
    expect(math.acoth).toBeDefined();
  });

  it("defines exp functions", () => {
    expect(math.exp).toBeDefined();
    expect(math.log).toBeDefined();
    expect(math.log2).toBeDefined();
    expect(math.log10).toBeDefined();
    // @ts-expect-error added by me
    expect(math.ln).toBeDefined();
  });

  // math3d-react imported these from mathjs 3, whose conventions mathjs 15
  // keeps: min/max/sum/mean take either several scalars or one matrix.
  it.each([
    ["max(1, 5, 3)", 5],
    ["max([1, 5, 3])", 5],
    ["min(2, -1)", -1],
    ["sum(1, 2, 3)", 6],
    ["sum([[1, 2], [3, 4]])", 10],
    ["mean([1, 2, 3])", 2],
    ["arg(-1)", Math.PI],
    ["lcm(4, 6)", 12],
    ["ones(3)", [1, 1, 1]],
    ["dotMultiply([1, 2, 3], [4, 5, 6])", [4, 10, 18]],
  ])("evaluates %s like math3d-react", (expr, expected) => {
    expect(math.evaluate(expr).valueOf()).toEqual(expected);
  });

  it("builds identity matrices as identity, and as eye like math3d-react", () => {
    expect(math.evaluate("identity(2)").valueOf()).toEqual([
      [1, 0],
      [0, 1],
    ]);
    expect(math.evaluate("eye(2, 3)").valueOf()).toEqual([
      [1, 0, 0],
      [0, 1, 0],
    ]);
  });

  it.each([
    ["(-8)^(1/3)", "-2"],
    ["pow(-8, 2/3)", "4"],
    ["(-32)^0.2", "-2"],
    ["(-8)^(1/2)", "2.82843i"],
    ["(-8 + 0I)^(1/3)", "1 + 1.73205i"],
    ["8^(1/3)", "2"],
    ["(-2)^3", "-8"],
    ["[1, 2; 3, 4]^2", "[[7, 10], [15, 22]]"],
  ])(
    "pow differs from mathjs's only for a negative number to an odd-denominator fraction: %s",
    (expr, expected) => {
      expect(math.format(math.evaluate(expr), 6)).toBe(expected);
    },
  );

  it.each([
    ["root(-8, 3)", "-2"],
    ["root(16, 4)", "2"],
    ["root(16)", "4"],
    ["root(-16, 4)", "NaN"],
    ["root(-16)", "NaN"],
    ["root(-8, 1.5)", "NaN"],
    ["root(-8, -3)", "-0.5"],
  ])(
    "root gives the real root, or NaN where there is none: %s",
    (expr, expected) => {
      expect(math.format(math.evaluate(expr), 6)).toBe(expected);
    },
  );

  test.each([
    // mathjs's own mod gives -5.6e-17.
    { x: 0.3, y: 0.1, expected: 0.09999999999999998 },
    { x: -0.5, y: 1, expected: 0.5 },
    { x: -1, y: 1, expected: 0 },
    // 1 - 1e-17 rounds to 1.
    { x: -1e-17, y: 1, expected: 0 },
    { x: 0.5, y: -1, expected: -0.5 },
    { x: 2.5, y: 0, expected: 2.5 },
  ])("mod($x, $y) is $expected", ({ x, y, expected }) => {
    expect(math.mod(x, y)).toBe(expected);
  });

  it("leaves mod of a vector to mathjs", () => {
    expect(math.mod([1.5, -0.5], 1)).toEqual([0.5, 0.5]);
  });

  /**
   * Where a function has no real value it gives Infinity, NaN or a complex
   * number, which a graph leaves out. A throw is for a mistake in the
   * expression, and costs microseconds where a value costs nanoseconds.
   */
  describe("an input with no real value gives a value, not a throw", () => {
    test.each([
      { expr: "1 / x", expected: Infinity },
      { expr: "log(x)", expected: -Infinity },
      { expr: "0 / x", expected: NaN },
      // Infinity from one side, 0 from the other.
      { expr: "root(4, x)", expected: NaN },
    ])("no value at 0: $expr is $expected", ({ expr, expected }) => {
      expect(math.evaluate(expr, { x: 0 })).toBe(expected);
    });

    test.each(["sqrt(x)", "log(x)", "x^0.5"])(
      "leaving the reals: %s at -1 is complex",
      (expr) => {
        expect(math.isComplex(math.evaluate(expr, { x: -1 }))).toBe(true);
      },
    );

    // z = sqrt(-2), a complex number.
    test.each([
      "mod(z, 1)",
      "mod(1, z)",
      "max(z, 0)",
      "max(0, z)",
      "max([1, z])",
      "min(z, 0)",
      "atan2(z, 1)",
      "atan2(1, z)",
      "arctan(z, 1)",
      "root(z)",
      "root(z, 3)",
      "root(0, z)",
      "nthRoot(z, 3)",
      "theta_H(z)",
    ])("a real-only function of a complex number: %s is NaN", (expr) => {
      expect(math.evaluate(expr, { z: math.sqrt(-2) })).toBeNaN();
    });

    test("nthRoot(-4, 2) is NaN, as root(-4, 2) is", () => {
      expect(math.evaluate("nthRoot(-4, 2)")).toBeNaN();
    });

    test("mod of a vector with a complex entry is NaN in that entry", () => {
      const v = [1.5, math.sqrt(-2)];
      expect(math.evaluate("mod(v, 1)", { v })).toEqual([0.5, NaN]);
    });

    // As a value is shown: evaluate.ts's numericTypeSimplify. At x = -2.5,
    // x^0.5 * x^0.5 is -2.5 + 3.1e-16i.
    test.each([
      { expr: "mod(x^0.5 * x^0.5, 1)", expected: 0.5 },
      { expr: "max(x^0.5 * x^0.5, -5)", expected: -2.5 },
      { expr: "theta_H(x^0.5 * x^0.5)", expected: 0 },
    ])(
      "a complex number that is real up to rounding is real: $expr",
      ({ expr, expected }) => {
        expect(math.evaluate(expr, { x: -2.5 })).toBeCloseTo(expected);
      },
    );

    // 0.001 is far from rounding error; where rounding ends is `isNearlyReal`'s
    // to choose, so no test pins it.
    test("an imaginary part of 0.001 is not rounding", () => {
      const z = math.complex(2.5, 0.001);
      expect(math.evaluate("mod(z, 1)", { z })).toBeNaN();
    });
  });

  it("defines expected constants", () => {
    expect(math.i).toEqual([1, 0, 0]);
    expect(math.j).toEqual([0, 1, 0]);
    expect(math.k).toEqual([0, 0, 1]);
    expect(math.uniti).toEqual([1, 0, 0]);
    expect(math.unitj).toEqual([0, 1, 0]);
    expect(math.unitk).toEqual([0, 0, 1]);
    expect(math.unitx).toEqual([1, 0, 0]);
    expect(math.unity).toEqual([0, 1, 0]);
    expect(math.unitz).toEqual([0, 0, 1]);
    expect(math.i$hat).toEqual([1, 0, 0]);
    expect(math.j$hat).toEqual([0, 1, 0]);
    expect(math.k$hat).toEqual([0, 0, 1]);
    expect(math.x$hat).toEqual([1, 0, 0]);
    expect(math.y$hat).toEqual([0, 1, 0]);
    expect(math.z$hat).toEqual([0, 0, 1]);
    expect(math.I.re).toBe(0);
    expect(math.I.im).toBe(1);
  });
});

describe("comparisons and logic", () => {
  test("!= compares", () => {
    expect(math.evaluate("1 != 2")).toBe(true);
    expect(math.evaluate("1 != 1")).toBe(false);
  });

  test("and/or skip their second side when the first decides", () => {
    // Evaluating `undefinedName` would throw "Undefined symbol".
    expect(math.evaluate("false and undefinedName")).toBe(false);
    expect(math.evaluate("true or undefinedName")).toBe(true);
  });

  test.each(["<", "<=", ">", ">="])(
    "%s with a non-real complex operand is false",
    (op) => {
      expect(math.evaluate(`sqrt(-1) ${op} 2`)).toBe(false);
      expect(math.evaluate(`2 ${op} sqrt(-1)`)).toBe(false);
    },
  );

  test("max and min keep a true/false argument", () => {
    expect(math.evaluate("max(1 > 0, 0.5)")).toBe(true);
    expect(math.evaluate("min(1 < 0, 0.5)")).toBe(false);
  });

  test("a complex number that is real up to rounding compares as real", () => {
    // -2.5 + 3.1e-16i
    expect(math.evaluate("x^0.5 * x^0.5 < 0", { x: -2.5 })).toBe(true);
    // -250 + 3.1e-14i
    expect(math.evaluate("x^0.5 * x^0.5 == x", { x: -250 })).toBe(true);
    expect(math.evaluate("x^0.5 * x^0.5 != x", { x: -250 })).toBe(false);
  });

  test("== keeps a complex number that isn't real", () => {
    expect(math.evaluate("I == I")).toBe(true);
    expect(math.evaluate("I != I")).toBe(false);
    expect(math.evaluate("I != 2 I")).toBe(true);
  });

  test("a comparison with NaN is false", () => {
    expect(math.evaluate("NaN < 1")).toBe(false);
  });

  test("comparisons keep mathjs's tolerance", () => {
    expect(math.evaluate("1 == 1 + 1e-13")).toBe(true);
    expect(math.evaluate("1 < 1 + 1e-13")).toBe(false);
  });

  test("chained relations", () => {
    expect(math.evaluate("0 < x < 1", { x: 0.5 })).toBe(true);
    expect(math.evaluate("0 < x < 1", { x: 2 })).toBe(false);
  });
});

describe("theta_H, the Heaviside step", () => {
  test.each([
    { x: -2, expected: 0 },
    { x: 0, expected: 0.5 },
    { x: 3, expected: 1 },
    // Exact at 0, with no tolerance.
    { x: -1e-300, expected: 0 },
    { x: 1e-300, expected: 1 },
    { x: NaN, expected: NaN },
  ])("theta_H($x) is $expected", ({ x, expected }) => {
    expect(math.evaluate("theta_H(x)", { x })).toBe(expected);
  });

  test.each([
    { expr: "theta_H([1, -1])", error: "doesn't apply to matrices" },
    { expr: "theta_H(1 < 2)", error: "c ? 1 : 0" },
  ])("$expr throws", ({ expr, error }) => {
    expect(() => math.evaluate(expr)).toThrow(error);
  });
});

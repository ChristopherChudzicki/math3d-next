import { expect, test, describe } from "vitest";
import * as mathjs from "mathjs";
import { faker } from "@faker-js/faker/locale/en";
import { validators } from "./validators";

const expectFuncsEqual = (
  f1: (...args: number[]) => void,
  f2: (...args: number[]) => void,
) => {
  const sample = Array.from({ length: 10 }, () => faker.number.float());
  expect(f1(...sample)).toEqual(f2(...sample));
};

describe("realFunc", () => {
  const evaluate = (expr: string) => {
    const fOrig = mathjs.evaluate(expr);
    const f = (...args: unknown[]) => {
      const out = fOrig(...args);
      if (mathjs.isMatrix(out)) {
        return out.toArray();
      }
      return out;
    };
    return f;
  };
  test("Requires domain to be R^n", () => {
    const f11 = (x: unknown) => evaluate("f(x)=x^2")(x);
    const f21 = (x: unknown) => evaluate("f(x,y)=x^y")(x);
    const f12 = (x: unknown) => evaluate("f(x)=[x,sin(x)]")(x);
    const v11 = validators.realFunc[1][1];
    expectFuncsEqual(v11(f11), f11);

    expect(() => v11(f21)).toThrow(
      "Too few arguments in function f (expected: any, index: 1)",
    );
    expect(() => v11(f12)).toThrow(
      "Expected a function from R^1 -> R^1 (or C^1). Outputs are not real (or complex)",
    );

    const f23 = (x: unknown, y: unknown) =>
      evaluate("f(x, y)=[y^x,y^3, x^y]")(x, y);
    const f33 = (x: unknown, y: unknown, z: unknown) =>
      evaluate("f(x, y, z)=[cos(x*y),sin(x*y),tan(x*y)]")(x, y, z);
    const f22 = (x: unknown, y: unknown) => evaluate("f(x,y)=[x^y, y^x]")(x, y);

    const v23 = validators.realFunc[2][3];
    expectFuncsEqual(v23(f23), f23);
    expect(() => v23(f33)).toThrow(
      "Expected a function from R^2 -> R^3 (or C^3). This is not a function from R^2.",
    );
    expect(() => v23(f22)).toThrow(
      "Expected a function from R^2 -> R^3 (or C^3). Output has wrong number of components (2)",
    );
  });

  test("Non-real outputs converted to NaN", () => {
    const f = (x: unknown, y: unknown) => evaluate("f(x, y)=sqrt(x - y)")(x, y);
    const v = validators.realFunc[2][1](f);
    expect(v(5, 1)).toEqual(2);
    expect(v(1, 2)).toEqual(NaN);
  });
});

test("nonzero accepts a negative number and rejects zero", () => {
  expect(validators.nonzero(-2)).toBe(-2);
  expect(() => validators.nonzero(0)).toThrow("Expected a nonzero number.");
});

describe("realVec", () => {
  test("accepts a column vector as the same vector", () => {
    expect(validators.realVec[3]([[1], [2], [3]])).toEqual([1, 2, 3]);
  });

  test("leaves a list of 3D points as separate points", () => {
    const points = [
      [1, 2, 3],
      [4, 5, 6],
      [7, 8, 9],
    ];
    expect(validators.oneOrMany(validators.realVec[3])(points)).toEqual(points);
  });
});

describe("NaN where a vector is expected", () => {
  const halfNaN = (t: number) => (t < 0.5 ? NaN : [t, 0, 0]);

  test("the validated function returns a NaN vector", () => {
    const f = validators.realFunc[1][3](halfNaN);
    expect(f(0.1)).toEqual([NaN, NaN, NaN]);
    expect(f(0.9)).toEqual([0.9, 0, 0]);
  });

  test("a function that is NaN everywhere validates", () => {
    const allNaN = Object.defineProperty(() => NaN, "length", { value: 1 });
    expect(validators.realFunc[1][3](allNaN)(0)).toEqual([NaN, NaN, NaN]);
  });

  test("an infinite number is still not a vector", () => {
    const infinite = Object.defineProperty(() => Infinity, "length", {
      value: 1,
    });
    expect(() => validators.realFunc[1][3](infinite)).toThrow();
  });

  test("a single vector value can't be NaN", () => {
    expect(() => validators.realVec[3](NaN)).toThrow();
  });
});

describe("checking a function's outputs", () => {
  test("rejects a function that is NaN in places and a number elsewhere", () => {
    // Right for t < 1 and wrong past it, so the check must try inputs past 1.
    const f = (t: number) => (t < 1 ? NaN : 1);
    expect(() => validators.realFunc[1][3](f)).toThrow();
  });

  test("rejects a function that is a vector in places and a number elsewhere", () => {
    // Right for t < 1 and wrong past it.
    const f = (t: number) => (t < 1 ? [t, 0, 0] : 1);
    expect(() => validators.realFunc[1][3](f)).toThrow();
  });

  test("accepts a function that throws at some inputs", () => {
    const f = (t: number) => {
      if (t < 0) throw new Error("no value");
      return [t, 0, 0];
    };
    expect(() => validators.realFunc[1][3](f)).not.toThrow();
  });

  test("accepts true and false as 1 and 0", () => {
    const f = (x: number, y: number) => y >= 0;
    const g = validators.realFunc[2][1](f);
    expect([g(0, 1), g(0, -1)]).toEqual([1, 0]);
  });

  test("accepts a true or false vector component as 1 or 0", () => {
    const f = (t: number) => [t, t > 0, 0];
    expect(validators.realFunc[1][3](f)(0.5)).toEqual([0.5, 1, 0]);
  });

  test("accepts a column vector", () => {
    const f = (t: number) => [[t], [t], [t]];
    expect(validators.realFunc[1][3](f)(0.5)).toEqual([0.5, 0.5, 0.5]);
  });

  test("accepts a function defined only where every input is positive", () => {
    const f = (x: number, y: number) => {
      if (x < 0 || y < 0) throw new Error("no ordering relation");
      return x + y;
    };
    expect(() => validators.realFunc[2][1](f)).not.toThrow();
  });

  test("rejects a complex number where a vector is expected", () => {
    const f = (t: number) => mathjs.complex(t, 1);
    expect(() => validators.realFunc[1][3](f)).toThrow();
  });

  test("rejects a function where a vector is expected", () => {
    const f = (t: number) => (s: number) => s * t;
    expect(() => validators.realFunc[1][3](f)).toThrow();
  });

  test("reports the error when every input throws", () => {
    const f = (t: number): number[] => {
      throw new Error(`no value at ${t}`);
    };
    expect(() => validators.realFunc[1][3](f)).toThrow("no value at");
  });
});

describe("a validated function at a bad sample", () => {
  test("gives a NaN vector where the function throws", () => {
    const f = (t: number) => {
      if (t > 20) throw new Error("out of range");
      return [t, 0, 0];
    };
    expect(validators.realFunc[1][3](f)(30)).toEqual([NaN, NaN, NaN]);
  });

  test("gives a NaN vector where the output has the wrong shape", () => {
    const f = (t: number) => (t === 20 ? 1 : [t, 0, 0]);
    expect(validators.realFunc[1][3](f)(20)).toEqual([NaN, NaN, NaN]);
  });

  test("gives NaN where a real-valued function throws", () => {
    const f = (x: number, y: number) => {
      if (x > 20) throw new Error("out of range");
      return x + y;
    };
    expect(validators.realFunc[2][1](f)(30, 0)).toBeNaN();
  });
});

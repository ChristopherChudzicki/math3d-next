import * as yup from "yup";
import { aggregate } from "@math3d/utils";
import type { TupleOf } from "@math3d/utils";
import { isComplex } from "@math3d/mathjs-utils";
import type { Validator } from "./interfaces";

const firstArg = <A, B, C>(f: (a: A, b?: B) => C) => {
  return (x: A) => f(x);
};

/**
 * Allow all values as boolean, but coerce them.
 */
const boolean = (x: unknown) => !!x;

const num = yup.number().strict().required();
const array = yup.array().strict().required();

type Dim = 1 | 2 | 3 | 4;

type RealVectors = {
  1: [number];
  2: [number, number];
  3: [number, number, number];
  4: [number, number, number, number];
};

export const real = num;

export const complex = yup.mixed().test({
  test: isComplex,
  message: "Expected a complex number",
});
export const maybeComplex = yup.mixed().test({
  test: (val) => typeof val === "number" || isComplex(val),
  message: "Expected a real or complex number",
});

const positive = real.positive();
const nonnegative = real.test({
  test: (x) => x >= 0,
  message: "Expected a nonnegative number.",
  name: "nonnegative",
});
const nonzero = real.test({
  test: (x) => x !== 0,
  message: "Expected a nonzero number.",
  name: "nonzero",
});

const realVectors = {
  1: yup.tuple([num]).strict().required(),
  2: yup.tuple([num, num]).strict().required(),
  3: yup.tuple([num, num, num]).strict().required(),
  4: yup.tuple([num, num, num, num]).strict().required(),
};

const maybeComplexVectors = {
  1: yup.tuple([maybeComplex]).strict().required(),
  2: yup.tuple([maybeComplex, maybeComplex]).strict().required(),
  3: yup.tuple([maybeComplex, maybeComplex, maybeComplex]).strict().required(),
  4: yup
    .tuple([maybeComplex, maybeComplex, maybeComplex, maybeComplex])
    .strict()
    .required(),
};

type RealFuncs = {
  1: {
    1: (x: number) => number;
    2: (x: number) => RealVectors[2];
    3: (x: number) => RealVectors[3];
    4: (x: number) => RealVectors[4];
  };
  2: {
    1: (x: number, y: number) => number;
    2: (x: number, y: number) => RealVectors[2];
    3: (x: number, y: number) => RealVectors[3];
    4: (x: number, y: number) => RealVectors[4];
  };
  3: {
    1: (x: number, y: number, z: number) => number;
    2: (x: number, y: number, z: number) => RealVectors[2];
    3: (x: number, y: number, z: number) => RealVectors[3];
    4: (x: number, y: number, z: number) => RealVectors[4];
  };
  4: {
    1: (w: number, x: number, y: number, z: number) => number;
    2: (w: number, x: number, y: number, z: number) => RealVectors[2];
    3: (w: number, x: number, y: number, z: number) => RealVectors[3];
    4: (w: number, x: number, y: number, z: number) => RealVectors[4];
  };
  5: {
    1: (w: number, x: number, y: number, z: number) => number;
    2: (w: number, x: number, y: number, z: number) => RealVectors[2];
    3: (w: number, x: number, y: number, z: number) => RealVectors[3];
    4: (w: number, x: number, y: number, z: number) => RealVectors[4];
  };
};

/**
 * A number that stands for "undefined here" where a vector is expected, such
 * as a piecewise function's NaN where no piece matches. It becomes a vector of
 * NaNs, which a graph leaves out.
 */
const isUndefinedNumber = (value: unknown) =>
  typeof value === "number" && !Number.isFinite(value);

const realFunc = <M extends Dim | 5, N extends Dim>(fromDim: M, toDim: N) => {
  const message = (detail: string) =>
    `Expected a function from R^${fromDim} -> R^${toDim} (or C^${toDim}). ${detail}`;
  const schema = yup
    .mixed<RealFuncs[M][N]>()
    .required()
    .test({
      name: "Input dimension",
      message: message(`This is not a function from R^${fromDim}.`),
      test: (f) => {
        return f?.length === fromDim;
      },
    })
    .test({
      name: "output dimension",
      test: (f, ctx) => {
        const sample = Array(fromDim)
          .fill(0)
          .map(() => Math.random());
        /**
         * ASSUMPTION: outputs of f are always have same length and are always
         * or (never) numbers.
         *
         * A terrible assumption for software functions, but good for math
         * functions.
         */
        // @ts-expect-error TS can't tell that sample has correct number of params
        const out = f?.(...sample);
        // Undefined at the sample, as a piecewise function with no matching
        // piece is: the transform below makes it a NaN vector.
        if (toDim > 1 && isUndefinedNumber(out)) return true;
        if (toDim === 1) {
          return maybeComplex.isValidSync(out)
            ? true
            : ctx.createError({
                message: message("Outputs are not real (or complex)."),
              });
        }
        if (Array.isArray(out) && out.length !== toDim) {
          return ctx.createError({
            message: message(
              `Output has wrong number of components (${out.length})`,
            ),
          });
        }
        maybeComplexVectors[toDim].validateSync(out);
        return true;
      },
    })
    .transform((f) => {
      const ff = (...args: unknown[]) => {
        const out = f(...args);
        if (typeof out === "number") {
          return toDim > 1 && isUndefinedNumber(out)
            ? Array(toDim).fill(NaN)
            : out;
        }
        return Array.isArray(out) ? out.map(Number) : +Number(out);
      };

      return Object.defineProperty(ff, "length", { value: f.length });
    });
  return schema;
};

const realFuncSchemas = {
  1: {
    1: realFunc(1, 1),
    2: realFunc(1, 2),
    3: realFunc(1, 3),
    4: realFunc(1, 4),
  },
  2: {
    1: realFunc(2, 1),
    2: realFunc(2, 2),
    3: realFunc(2, 3),
    4: realFunc(2, 4),
  },
  3: {
    1: realFunc(3, 1),
    2: realFunc(3, 2),
    3: realFunc(3, 3),
    4: realFunc(3, 4),
  },
  4: {
    1: realFunc(4, 1),
    2: realFunc(4, 2),
    3: realFunc(4, 3),
    4: realFunc(4, 4),
  },
  5: {
    1: realFunc(5, 1),
  },
};

const realFuncValidators = {
  1: {
    1: firstArg(realFuncSchemas[1][1].validateSync.bind(realFuncSchemas[1][1])),
    2: firstArg(realFuncSchemas[1][2].validateSync.bind(realFuncSchemas[1][2])),
    3: firstArg(realFuncSchemas[1][3].validateSync.bind(realFuncSchemas[1][3])),
    4: firstArg(realFuncSchemas[1][4].validateSync.bind(realFuncSchemas[1][4])),
  },
  2: {
    1: firstArg(realFuncSchemas[2][1].validateSync.bind(realFuncSchemas[2][1])),
    2: firstArg(realFuncSchemas[2][2].validateSync.bind(realFuncSchemas[2][2])),
    3: firstArg(realFuncSchemas[2][3].validateSync.bind(realFuncSchemas[2][3])),
    4: firstArg(realFuncSchemas[2][4].validateSync.bind(realFuncSchemas[2][4])),
  },
  3: {
    1: firstArg(realFuncSchemas[3][1].validateSync.bind(realFuncSchemas[3][1])),
    2: firstArg(realFuncSchemas[3][2].validateSync.bind(realFuncSchemas[3][2])),
    3: firstArg(realFuncSchemas[3][3].validateSync.bind(realFuncSchemas[3][3])),
    4: firstArg(realFuncSchemas[3][4].validateSync.bind(realFuncSchemas[3][4])),
  },
  4: {
    1: firstArg(realFuncSchemas[4][1].validateSync.bind(realFuncSchemas[4][1])),
    2: firstArg(realFuncSchemas[4][2].validateSync.bind(realFuncSchemas[4][2])),
    3: firstArg(realFuncSchemas[4][3].validateSync.bind(realFuncSchemas[4][3])),
    4: firstArg(realFuncSchemas[4][4].validateSync.bind(realFuncSchemas[4][4])),
  },
  5: {
    1: firstArg(realFuncSchemas[5][1].validateSync.bind(realFuncSchemas[5][1])),
  },
};

// A column vector such as [1;2;3] evaluates to [[1],[2],[3]].
const flattenColumn = (value: unknown) =>
  Array.isArray(value) &&
  value.every((row) => Array.isArray(row) && row.length === 1)
    ? value.map((row) => row[0])
    : value;

const realVec =
  <N extends Dim>(n: N) =>
  (value: unknown) =>
    isUndefinedNumber(value)
      ? (Array(n).fill(NaN) as RealVectors[N])
      : (realVectors[n].validateSync(flattenColumn(value)) as RealVectors[N]);

const realVecValidators = {
  1: realVec(1),
  2: realVec(2),
  3: realVec(3),
  4: realVec(4),
};

function arrayOf<T, N extends number>(
  itemValidator: Validator<T>,
  n: N,
): Validator<TupleOf<T, N>>;
function arrayOf<T>(itemValidator: Validator<T>): Validator<T[]>;
function arrayOf<T, N extends number>(itemValidator: Validator<T>, n?: N) {
  return (value: unknown) => {
    if (!Array.isArray(value)) {
      throw new Error(`Expected an array, received a ${typeof value}`);
    }
    if (n !== undefined && value.length !== n) {
      throw new Error(
        `Expected an array of length ${n}, received ${value.length}`,
      );
    }
    return aggregate(value, itemValidator);
  };
}

const oneOrMany: <T>(itemValidator: Validator<T>) => Validator<T[]> =
  (itemValidator) => (value) => {
    try {
      return [itemValidator(value)];
    } catch (err) {
      try {
        return arrayOf(itemValidator)(value);
      } catch (batchError) {
        /** pass */
      }
      throw err;
    }
  };

export const schemas = {
  real,
};

export const validators = {
  real: firstArg(real.validateSync.bind(real)),
  nonnegative: firstArg(positive.validateSync.bind(nonnegative)),
  positive: firstArg(positive.validateSync.bind(positive)),
  nonzero: firstArg(nonzero.validateSync.bind(nonzero)),
  array: firstArg(array.validateSync.bind(array)),
  realFunc: realFuncValidators,
  realVec: realVecValidators,
  boolean,
  arrayOf,
  oneOrMany,
};

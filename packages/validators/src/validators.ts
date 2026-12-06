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
 * NaN stands for "undefined here" where a vector is expected, such as a
 * conditional's `0/0` branch. It becomes a vector of NaNs, which a graph
 * leaves out.
 */
const isUndefinedNumber = (value: unknown) =>
  typeof value === "number" && Number.isNaN(value);

const undefinedOutput = (toDim: Dim) =>
  toDim === 1 ? NaN : Array(toDim).fill(NaN);

/**
 * Inputs the output check tries: spread over about ±9, avoiding 0 and the
 * integers, where functions like 1/x and log(x) have no value. Coordinate j
 * of input i is PROBES[(i + j) % 8].
 */
const PROBES = [0.31, -0.73, 1.7, -2.9, 4.3, -6.1, 8.9, -8.3];

const probeInputs = (fromDim: number) =>
  PROBES.map((_, i) =>
    Array.from(
      { length: fromDim },
      (_unused, j) => PROBES[(i + j) % PROBES.length],
    ),
  );

/**
 * `f`, safe to sample: where it throws or gives the wrong shape, it gives NaN
 * (or a vector of NaNs), which a graph leaves out. A throw would otherwise
 * reach the viewport's error boundary and blank every graphic. The output
 * check below catches most wrong shapes up front, but a piecewise function
 * can be wrong only between the inputs it tries.
 */
const toSafeFunction = (
  f: (...args: unknown[]) => unknown,
  toDim: Dim,
): ((...args: unknown[]) => unknown) => {
  const ff = (...args: unknown[]) => {
    let out: unknown;
    try {
      out = f(...args);
    } catch {
      return undefinedOutput(toDim);
    }
    if (toDim === 1) return typeof out === "number" ? out : +Number(out);
    return Array.isArray(out) && out.length === toDim
      ? out.map(Number)
      : undefinedOutput(toDim);
  };
  return Object.defineProperty(ff, "length", { value: f.length });
};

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
        /**
         * ASSUMPTION: wherever f has a value, its outputs have one shape.
         * Inputs where it throws or gives NaN say nothing about the shape;
         * if it throws at every input, that error is the result.
         */
        const outputs: unknown[] = [];
        let firstError: unknown;
        probeInputs(fromDim).forEach((input) => {
          try {
            // @ts-expect-error TS can't tell that input has the right length
            outputs.push(f?.(...input));
          } catch (err) {
            firstError ??= err;
          }
        });
        if (outputs.length === 0) throw firstError;
        if (toDim === 1) {
          return outputs.every((out) => maybeComplex.isValidSync(out))
            ? true
            : ctx.createError({
                message: message("Outputs are not real (or complex)."),
              });
        }
        const wrongLength = outputs.find(
          (out) => Array.isArray(out) && out.length !== toDim,
        );
        if (Array.isArray(wrongLength)) {
          return ctx.createError({
            message: message(
              `Output has wrong number of components (${wrongLength.length})`,
            ),
          });
        }
        outputs
          .filter((out) => !isUndefinedNumber(out))
          .forEach((out) => maybeComplexVectors[toDim].validateSync(out));
        return true;
      },
    });
  return {
    validateSync: (f: unknown) =>
      toSafeFunction(
        schema.validateSync(f) as (...args: unknown[]) => unknown,
        toDim,
      ) as RealFuncs[M][N],
  };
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

import { registerBatch } from "@math3d/batch-eval";
import math, {
  getUserFunctionSignature,
  isNearlyReal,
  setUserFunctionSignature,
  spreadPoint,
} from "@math3d/custom-mathjs";
import type { UserFunctionSignature } from "@math3d/custom-mathjs";
import type * as mjs from "mathjs";
import type { AnonMathNode } from "@math3d/mathscope";
import { displayMessageOf, EvaluationError } from "@math3d/mathscope";
import invariant from "tiny-invariant";
import type { ParseValidate } from "./interfaces";
import { UNNAMED_FUNCTION } from "./interfaces";
import { fastCompile, isFastCompiled, numbersOf } from "./fastCompile";
import { isModOne } from "./outerMod";
import { displayCall, displayName, latexLabel, latexSpan } from "./latexLabel";

/**
 * An error from calling a user's function. Its message names the innermost
 * function with a name that failed; an item function has none.
 */
class FunctionEvaluationError extends EvaluationError {
  constructor(name: string, error: Error) {
    const keepMessage =
      error instanceof FunctionEvaluationError || name === UNNAMED_FUNCTION;
    super(
      keepMessage
        ? error.message
        : `Error evaluating ${name}: ${error.message}.`,
      keepMessage
        ? displayMessageOf(error)
        : `Error evaluating ${displayName(name)}: ${displayMessageOf(error)}.`,
    );
  }
}

const numericTypeSimplify = (val: unknown): unknown => {
  // A vector of numbers, the usual sample, has nothing to simplify. Copied,
  // since `numbersOf` returns the operand's own array.
  const numbers = numbersOf(val);
  if (numbers) return numbers.slice();
  if (math.isMatrix(val)) {
    return val.toArray().map(numericTypeSimplify);
  }
  if (Array.isArray(val)) {
    return val.map(numericTypeSimplify);
  }
  if (math.isComplex(val) && isNearlyReal(val)) return val.re;
  return val;
};

const identity = <T>(x: T): T => x;

const count = (n: number, noun: string) => `${n} ${noun}${n === 1 ? "" : "s"}`;

const shape = (x: unknown): number[] => {
  const dims: number[] = [];
  let entry = math.isMatrix(x) ? x.toArray() : x;
  while (Array.isArray(entry)) {
    dims.push(entry.length);
    [entry] = entry;
  }
  return dims;
};

/** Why the user function can't take `args`, which spread to `spread`. */
const arityError = (
  { name, params }: UserFunctionSignature,
  args: unknown[],
  spread: unknown[],
): EvaluationError | undefined => {
  const n = params.length;
  if (spread.length === n) return undefined;
  const dims = n >= 2 && args.length === 1 ? shape(args[0]) : [];
  let got: string;
  if (dims.length === 1) {
    got = `a vector with ${count(dims[0], "component")}`;
  } else if (dims.length > 1) {
    got = `a ${dims.join("×")} matrix`;
  } else {
    got = `${args.length}`;
  }
  const offerPoint = n >= 2 && dims.length === 0;
  const text = (call: string, point: string) =>
    `${call} needs ${count(n, "input")}${offerPoint ? `, or one point ${point}` : ""}, but got ${got}`;
  return new EvaluationError(
    text(`${name}(${params.join(", ")})`, `[${params.join(", ")}]`),
    text(
      displayCall(name, params),
      latexSpan(`[${params.map(latexLabel).join(", ")}]`),
    ),
  );
};

const NOT_A_FUNCTION = /^'([^']+)' is not a function/;

/**
 * mathjs's error said for a math3d user: a condition that is a vector, or a
 * call to a name that isn't a function, with the name typeset in
 * `displayMessage`.
 */
const explain = (error: Error): Error => {
  if (
    /^Unsupported type of condition "(?:Array|DenseMatrix|SparseMatrix)"/.test(
      error.message,
    )
  ) {
    return new Error(
      "A condition must be a single number or true/false, not a vector. To compare a vector, use norm(…) or dot(…)",
    );
  }
  const notAFunction = NOT_A_FUNCTION.exec(error.message);
  if (notAFunction) {
    const [quoted, name] = notAFunction;
    return new EvaluationError(
      error.message,
      error.message.replace(quoted, `'${displayName(name)}' is not a function`),
    );
  }
  return error;
};

/**
 * Wraps an item's function value. A function assignment is marked as a user
 * function; an alias carries its target's mark.
 */
const wrapFunction = (
  mjsNode: mjs.MathNode,
  rawResult: (...args: unknown[]) => unknown,
) => {
  const name =
    math.isAssignmentNode(mjsNode) || math.isFunctionAssignmentNode(mjsNode)
      ? mjsNode.name
      : "";
  const own = math.isFunctionAssignmentNode(mjsNode)
    ? { name, params: mjsNode.params }
    : undefined;
  const signature = own ?? getUserFunctionSignature(rawResult);
  const f = (...args: unknown[]) => {
    try {
      let spread = args;
      // Matching arity: nothing to spread or reject.
      if (own && args.length !== own.params.length) {
        spread = spreadPoint(f, args);
        const error = arityError(own, args, spread);
        if (error) throw error;
      }
      const rawEval = rawResult(...spread);
      return typeof rawEval === "number"
        ? rawEval
        : numericTypeSimplify(rawEval);
    } catch (e) {
      if (!(e instanceof Error)) {
        throw new Error('Expected error to be an instance of "Error"');
      }
      throw new FunctionEvaluationError(name, explain(e));
    }
  };
  if (signature) setUserFunctionSignature(f, signature);
  Object.defineProperty(f, "length", {
    value: own ? own.params.length : rawResult.length,
  });
  return f;
};

type AnyFunction = (...args: never[]) => unknown;

const wrapping = new WeakSet<object>();

/**
 * Whether `f` was evaluated from `f(…) = mod(g, 1)`, so its values wrap at 1:
 * 0.99 is near 0.01. `mod` is reserved, so it is always the built-in.
 */
const wrapsAtOne = (f: AnyFunction): boolean => wrapping.has(f);

const getValidatedEvaluate = (
  mjsNode: mjs.MathNode,
  validate: ParseValidate = identity,
): AnonMathNode["evaluate"] => {
  const compiled = fastCompile(mjsNode);
  const modOne =
    math.isFunctionAssignmentNode(mjsNode) && isModOne(mjsNode.expr);
  const evaluate: AnonMathNode["evaluate"] = (scope) => {
    try {
      const rawResult = compiled.evaluate(scope);
      const result = validate(
        typeof rawResult === "function"
          ? wrapFunction(mjsNode, rawResult)
          : numericTypeSimplify(rawResult),
        mjsNode,
      );
      // Registered now: a batched form reads the scope once, as a function
      // fastCompile built does. It is keyed on the validated function, which
      // gives what the body gives wherever the body gives plain numbers of
      // the right shape, until the body throws; where it doesn't give those,
      // a batched form declines. A body that gives a plain number has only a
      // number form, and no vector-valued graph asks for one.
      if (typeof result === "function" && isFastCompiled(rawResult)) {
        registerBatch(result, mjsNode, scope ?? new Map());
      }
      if (modOne && typeof result === "function") {
        wrapping.add(result);
      }
      return result;
    } catch (err) {
      invariant(err instanceof Error);
      if (err instanceof EvaluationError) {
        throw err;
      }
      // eslint-disable-next-line no-console
      console.warn(err);
      throw new EvaluationError(explain(err));
    }
  };
  return evaluate;
};

export { getValidatedEvaluate, wrapsAtOne };

import { mathWithTransform } from "@math3d/custom-mathjs";

/**
 * Functions in the scope a definition may hide: syntax (operators,
 * comparisons, `a:b`, `v[i]`, `[…]`) reaches them through mathjs, not the
 * scope, and the parser writes no call to them by name.
 */
const INTERNAL_FUNCTIONS: ReadonlySet<string> = new Set([
  // operators
  "add",
  "subtract",
  "multiply",
  "unaryMinus",
  "unaryPlus",
  "and",
  "or",
  "not",
  // comparisons
  "equal",
  "unequal",
  "smaller",
  "smallerEq",
  "larger",
  "largerEq",
  // syntax
  "range",
  "subset",
  "index",
  "matrix",
  // machinery
  "column",
  "evaluate",
  "simplify",
  "simplifyConstant",
  "simplifyCore",
  "parse",
  "resolve",
  "replacer",
  "config",
  "typed",
  "typeOf",
  "format",
  "getMatrixDataType",
  "bignumber",
  "fraction",
  "number",
  "numeric",
  "addScalar",
  "subtractScalar",
  "multiplyScalar",
  "divideScalar",
  "equalScalar",
]);

/**
 * Every other function in the scope (`sin`, `round`, …) is reserved: no
 * definition or parameter may take its name. `divide` is among them: `\frac`
 * becomes a call to it, which reads the scope.
 */
const RESERVED_FUNCTIONS: ReadonlySet<string> = new Set(
  Object.keys(mathWithTransform).filter(
    (name) =>
      typeof mathWithTransform[name] === "function" &&
      !INTERNAL_FUNCTIONS.has(name),
  ),
);

export { RESERVED_FUNCTIONS };

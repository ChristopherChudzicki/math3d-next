import { mathWithTransform } from "@math3d/custom-mathjs";

/**
 * Functions in the scope that aren't offered to users: what operators,
 * comparisons and syntax such as `a:b` and `v[i]` call, and mathjs's own
 * machinery. A user may define these names: that syntax looks its functions
 * up in mathjs, not the scope, and no expression calls the machinery.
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

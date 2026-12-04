import type * as mjs from "mathjs";

import type { Parse } from "@math3d/mathscope";

// A parse-time validator. It runs the evaluated result through a check that
// throws on invalid input and otherwise returns the (possibly narrowed) value.
// Sourced from a math-item property config (`Validate<V>` in mathitem-configs,
// where the return is pinned to the property's EvaluatedProperties type) and
// attached to a parseable at sync time by syncMathScope — it is NOT part of the
// serialized item shape. Named `ParseValidate` to distinguish it from the
// stronger, generic `Validate<V>` in mathitem-configs. Return is `unknown`
// because the value flows on as the node's evaluated result.
type ParseValidate = (evaluated: unknown, parsed: mjs.MathNode) => unknown;
type ArrayValidate = (evaluated: unknown[], node: mjs.ArrayNode) => unknown;

// --- Serializable parseable shapes (the stored/wire form; no validators). ---
// These mirror the generated v1 client's value models, so the math-item
// property types that reference them stay structurally equal to the backend.
type ParseableObjs = {
  expr: {
    type: "expr";
    expr: string;
  };
  assignment: {
    type: "assignment";
    lhs: string;
    rhs: string;
  };
  "function-assignment": {
    type: "function-assignment";
    name: string;
    params: string[];
    rhs: string;
  };
  array: {
    type: "array";
    items: Parseable[];
  };
};

type ParseableObj = ParseableObjs[keyof ParseableObjs];
type Parseable = string | ParseableObj;
type ParseableArray<I extends Parseable = Parseable> = Omit<
  ParseableObjs["array"],
  "items"
> & {
  items: I[];
};

// --- Parse-time shapes: the serializable shapes plus what is never stored,
// the optional validator the parser reads and an assignment's `appWritten`. syncMathScope builds these by attaching a config validator
// to the stored (validate-free) parseable; the parser consumes them. Array
// `items` stay validate-free `Parseable` (only the top-level parseable for a
// property carries a validator), and a validate-free `Parseable` is assignable
// to `ValidatedParseable` since `validate` is optional. ---
type ValidatedParseableObjs = {
  expr: ParseableObjs["expr"] & { validate?: ParseValidate };
  assignment: ParseableObjs["assignment"] & {
    validate?: ParseValidate;
    /**
     * Which text the app wrote, not a user: the name ("lhs") or both sides
     * ("all"). The rules for user text skip it.
     */
    appWritten?: "lhs" | "all";
  };
  "function-assignment": ParseableObjs["function-assignment"] & {
    validate?: ParseValidate;
  };
  array: ParseableObjs["array"] & { validate?: ArrayValidate };
};
type ValidatedParseableObj =
  ValidatedParseableObjs[keyof ValidatedParseableObjs];
type ValidatedParseable = string | ValidatedParseableObj;

enum ParserRuleType {
  MathJs = "mathjs",
  Text = "text",
  TextRegexp = "text-regexp",
}

interface TextParserRule {
  type: ParserRuleType.Text;
  transform: (text: string) => string;
}

interface MathJsRule {
  type: ParserRuleType.MathJs;
  transform: (node: mjs.MathNode) => mjs.MathNode;
}

type ParserRule = TextParserRule | MathJsRule;

interface IMathJsParser {
  preprocess: (text: string) => string;
  parse: Parse<ValidatedParseable>;
}

/**
 * The name every unnamed function is built under: an item function, and the
 * function `diff` differentiates. mathjs writes a function's name into the
 * scope its body reads, so the body would read this name as the function
 * itself. It must be a name user text can't use.
 */
const UNNAMED_FUNCTION = "$f";

export { ParserRuleType, UNNAMED_FUNCTION };
export type {
  Parseable,
  ParseableObjs,
  ParseableArray,
  ValidatedParseable,
  ValidatedParseableObjs,
  IMathJsParser,
  MathJsRule,
  ParserRule,
  TextParserRule,
  ParseValidate,
};

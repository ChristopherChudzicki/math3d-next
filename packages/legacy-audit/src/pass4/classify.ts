/**
 * Legacy audit, pass 4, step 3: what an edit in a MathLive field does to a
 * stored string (docs/reports/legacy-audit/2026-12-08-pass4-spec.md).
 */
import type * as mjs from "mathjs";
import math from "@math3d/custom-mathjs";
import { latexParser, type Parseable } from "@math3d/parser";
import type { Role } from "./strings";

export type Parsed = { ok: true; tree: string } | { ok: false; error: string };

export const CLASSES = [
  "identical",
  "same_parse",
  "meaning_change",
  "breaks_on_edit",
  "fixed_on_edit",
  "both_fail",
  "unsettled",
] as const;
export type Class = (typeof CLASSES)[number];

const stripParens = (node: mjs.MathNode): mjs.MathNode =>
  node.transform((n) =>
    math.isParenthesisNode(n) ? stripParens(n.content) : n,
  );

const PARSEABLE: Record<Role, (latex: string) => Parseable> = {
  expr: (latex) => latex,
  lhs: (lhs) => ({ type: "assignment", lhs, rhs: "0" }),
  param: (param) => ({ type: "function", params: [param], rhs: "0" }),
};

/**
 * The parser's reading of `latex` in `role`: its rewritten expression, read
 * back by mathjs and printed with grouping parentheses dropped.
 */
export const parse = (latex: string, role: Role): Parsed => {
  let text: string;
  try {
    text = latexParser.parse(PARSEABLE[role](latex)).toString();
  } catch (err) {
    return { ok: false, error: (err as Error).message };
  }
  try {
    const tree = stripParens(math.parse(text)).toString({
      parenthesis: "all",
      implicit: "show",
    });
    return { ok: true, tree };
  } catch {
    return { ok: true, tree: text };
  }
};

const RANK: Record<Class, number> = {
  identical: 0,
  same_parse: 1,
  both_fail: 2,
  fixed_on_edit: 3,
  unsettled: 4,
  meaning_change: 5,
  breaks_on_edit: 6,
};

/** The more serious of two classes. */
export const worse = (a: Class, b: Class): Class =>
  RANK[a] >= RANK[b] ? a : b;

/** How the value an edit stores compares with the original, in every role the string has. */
export const compare = (
  original: string,
  stored: string | null,
  roles: Role[],
): { class: Class; parsed: Record<string, [Parsed, Parsed]> } => {
  if (stored === null) return { class: "unsettled", parsed: {} };
  if (stored === original) return { class: "identical", parsed: {} };
  let result: Class = "identical";
  const parsed: Record<string, [Parsed, Parsed]> = {};
  roles.forEach((role) => {
    const a = parse(original, role);
    const b = parse(stored, role);
    parsed[role] = [a, b];
    let c: Class;
    if (a.ok && b.ok) c = a.tree === b.tree ? "same_parse" : "meaning_change";
    else if (a.ok) c = "breaks_on_edit";
    else if (b.ok) c = "fixed_on_edit";
    else c = "both_fail";
    result = worse(result, c);
  });
  return { class: result, parsed };
};

/**
 * Whether `latex` has a bracket MathLive loads as a lone atom, which its
 * smart fence can't pair: `[` or `]` without `\left` or `\right`, and the
 * same for `\lbrack` and `\rbrack`.
 */
export const hasPlainBracket = (latex: string): boolean =>
  /(?<!\\left|\\right)(\[|\]|\\[lr]brack(?![a-zA-Z]))/.test(
    latex
      .replace(/\\(left|right)\\[lr]brack(?![a-zA-Z])/g, "")
      // A root's index, \sqrt[3]{x}, is not a fence.
      .replace(/\\sqrt\[[^\]]*\]/g, ""),
  );

/**
 * The part of `a` and `b` that differs, after their common prefix and
 * suffix, with each number written 0 so that like changes group together.
 */
export const changeSignature = (a: string, b: string): string => {
  if (a.replace(/\s/g, "") === b.replace(/\s/g, "")) return "whitespace";
  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) {
    start += 1;
  }
  let end = 0;
  while (
    end < a.length - start &&
    end < b.length - start &&
    a[a.length - 1 - end] === b[b.length - 1 - end]
  ) {
    end += 1;
  }
  const part = (s: string) =>
    s.slice(start, s.length - end).replace(/\d+/g, "0");
  return `${part(a)} → ${part(b)}`;
};

/** The MathLive behaviours pass 4 has found to change a stored string on edit. */
export const CAUSES = {
  /** Greek written as a Unicode letter loads as `\gamma` and so on. */
  unicode_greek: (a: string, b: string) =>
    /[\u0370-\u03ff]/.test(a) && /\\[a-zA-Z]+/.test(b) && b.length > a.length,
  /** An unbraced exponent is one character: `x^(2)` → `x^{(}2)`, `x^.5` → `x^{.}5`. */
  unbraced_superscript: (a: string, b: string) =>
    /\^[(.]/.test(a) && /\^\{[(.]\}/.test(b),
  /** A plain `(` inside a function's plain `(…)` is dropped: `\sin((a))` → `\sin(a))`. */
  paren_dropped: (a: string, b: string) =>
    (a.match(/\(/g) ?? []).length > (b.match(/\(/g) ?? []).length,
  /** A second subscript or exponent joins the first: `w_{1,w}_2` → `w_{1,w2}`. */
  double_script: (a: string) => /([_^])\{[^{}]*\}\1/.test(a),
  /** `z'` becomes `z^{\prime}`. */
  prime: (a: string, b: string) => a.includes("'") && b.includes("\\prime"),
} as const;
export type Cause = keyof typeof CAUSES | "other";

/** Which of CAUSES explain the change from `a` to `b`. */
export const causes = (a: string, b: string): Cause[] => {
  const found = (Object.keys(CAUSES) as (keyof typeof CAUSES)[]).filter((c) =>
    CAUSES[c](a, b),
  );
  return found.length ? found : ["other"];
};

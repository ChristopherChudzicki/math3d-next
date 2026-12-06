import RegexpParserRule from "./RegexpParserRule";

const OPERATORS: Record<string, string> = {
  lt: "<",
  gt: ">",
  le: "<=",
  leq: "<=",
  leqslant: "<=",
  ge: ">=",
  geq: ">=",
  geqslant: ">=",
  ne: "!=",
  neq: "!=",
  land: "and",
  lor: "or",
  lnot: "not",
  neg: "not",
};

// Longest names first, so \leq isn't read as \le followed by q.
const names = Object.keys(OPERATORS)
  .sort((a, b) => b.length - a.length)
  .join("|");

/**
 * Relation and logic commands become mathjs operators: `x\le1` is
 * `x <= 1`. A command only matches whole (`\left` is not `\le` + `ft`), and
 * the operator is spaced off so `\le1` doesn't read as the name `le1`.
 *
 * `\wedge` and `\vee` are left alone: legacy scenes may use `\wedge` for the
 * cross product.
 */
const relationRule = new RegexpParserRule(
  new RegExp(String.raw`\\(${names})(?![a-zA-Z])`, "g"),
  (match) => ` ${OPERATORS[match[1]]} `,
);

export default relationRule;

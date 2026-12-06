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

const names = Object.keys(OPERATORS).join("|");

/**
 * Relation and logic commands become mathjs operators: `x\le1` is
 * `x <= 1`. A command only matches whole (`\left` is not `\le` + `ft`), and
 * the operator is spaced off so `a\land b` doesn't read as the name `aand`.
 */
const relationRule = new RegexpParserRule(
  new RegExp(String.raw`\\(${names})(?![a-zA-Z])`, "g"),
  (match) => ` ${OPERATORS[match[1]]} `,
);

/**
 * The upright words `\operatorname{and}`, `\operatorname{or}` and
 * `\operatorname{not}` become mathjs's operators, spaced off from their
 * neighbours. MathLive writes either `\operatorname{or}` or
 * `\operatorname{\mathrm{or}}`.
 */
const logicWordRule = new RegexpParserRule(
  /\\operatorname\{(?:(and|or|not)|\\mathrm\{(and|or|not)\})\}/g,
  (match) => ` ${match[1] ?? match[2]} `,
);

export default relationRule;
export { logicWordRule };

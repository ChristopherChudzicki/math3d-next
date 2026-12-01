const rules = new Intl.PluralRules("en-US", { type: "ordinal" });

const suffixes: Partial<Record<Intl.LDMLPluralRule, string>> = {
  one: "st",
  two: "nd",
  few: "rd",
};

/** An English ordinal: 1st, 2nd, 3rd, 4th, 11th, 21st. */
const ordinal = (n: number): string =>
  `${n}${suffixes[rules.select(n)] ?? "th"}`;

export default ordinal;

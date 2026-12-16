import { ParserRuleType, TextParserRule } from "../interfaces";

/** Thrown for any prime. */
class PrimeError extends Error {}

/**
 * MathLive writes a typed `'` as `^{\prime}` and `''` as `^{\doubleprime}`;
 * legacy scenes hold `'`, and pasted text may hold `′`, `″` or `‴`. mathjs
 * would read `'` as a transpose.
 */
const PRIME = /['′″‴]|\\(?:prime|doubleprime)(?![a-zA-Z])/;

/** Any prime errors. A prime in a subscript has subscriptRule's message. */
const primeRule: TextParserRule = {
  type: ParserRuleType.Text,
  transform: (text) => {
    if (PRIME.test(text)) {
      throw new PrimeError(
        "Primes aren't supported. For a derivative, use diff: diff(f, t).",
      );
    }
    return text;
  },
};

export default primeRule;
export { PrimeError };

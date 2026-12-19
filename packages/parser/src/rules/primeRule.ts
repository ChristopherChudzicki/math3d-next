import { ParserRuleType, TextParserRule, TextRuleError } from "../interfaces";
import { latexSpan } from "../latexLabel";

/** Thrown for any prime. */
class PrimeError extends TextRuleError {}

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
        `Primes aren't supported. For a derivative, type diff: ${latexSpan(String.raw`\frac{\differentialD f(t)}{\differentialD t}`)}.`,
      );
    }
    return text;
  },
};

export default primeRule;
export { PRIME, PrimeError };

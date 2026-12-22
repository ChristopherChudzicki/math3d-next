import { ParserRuleType, TextParserRule, TextRuleError } from "../interfaces";

/** Thrown for any null delimiter. */
class NullDelimiterError extends TextRuleError {}

/**
 * `\left.` and `\right.` draw nothing. MathLive writes one when a side of a
 * bracket pair is deleted, so a field can show `[1,2]` while one bracket has
 * no partner: `\left\lbrack1,2]\right.`.
 */
const NULL_DELIMITER = /\\(?:left|right)\s*\./;

const nullDelimiterRule: TextParserRule = {
  type: ParserRuleType.Text,
  transform: (text) => {
    if (NULL_DELIMITER.test(text)) {
      throw new NullDelimiterError(
        "A bracket here is missing its other side. If both sides show, delete the closing bracket and type it again.",
      );
    }
    return text;
  },
};

export default nullDelimiterRule;
export { NullDelimiterError };

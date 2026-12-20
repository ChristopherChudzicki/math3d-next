import { ParserRuleType, TextParserRule } from "../interfaces";

// A `)` and the number after it, as mathjs reads a number: `2`, `2.`, `9.81`,
// `.5`, `1e-3`. A `.` before `/`, `*` or `^` is an element-wise operator.
const NUMBER_AFTER_GROUP =
  /\)(\s*)((?:\d+(?:\.(?![/*^]))?\d*|\.\d+)(?:[eE][+-]?\d+)?)/g;

// A sign after one of these is binary: `x - (1)2`.
const OPERAND_END = /[\w$.)\]!'%]/;

const skipSpaces = (text: string, from: number) => {
  let i = from;
  while (i >= 0 && text[i] === " ") i -= 1;
  return i;
};

/** Whether the group ending at `close`, a call or a parenthesis, has a unary sign. */
const isNegatedGroup = (text: string, close: number): boolean => {
  let depth = 0;
  let i = close;
  for (; i >= 0; i -= 1) {
    if (text[i] === ")") depth += 1;
    if (text[i] === "(") depth -= 1;
    if (depth === 0) break;
  }
  const nameEnd = i - 1;
  i = nameEnd;
  while (i >= 0 && /[\w$]/.test(text[i])) i -= 1;
  // `2(1)` and `2x(1)`: a number before the group.
  if (i < nameEnd && /\d/.test(text[i + 1])) return false;
  i = skipSpaces(text, i);
  if (text[i] !== "-" && text[i] !== "+") return false;
  i = skipSpaces(text, i - 1);
  return i < 0 || !OPERAND_END.test(text[i]);
};

/**
 * mathjs reads a number right after a group as a factor, `(1)2`, but not
 * after a negated one, `-(1)2`: it refuses a number after an operator, so as
 * not to read `-2 3` as a product. A number in parentheses is a factor there
 * too. Writing `*` instead would bind looser than the implicit product, so
 * `1/-\frac{1}{2}3` would no longer divide by the product.
 */
const negatedGroupRule: TextParserRule = {
  type: ParserRuleType.Text,
  transform: (text) =>
    text.replace(NUMBER_AFTER_GROUP, (match, space, num, offset: number) =>
      isNegatedGroup(text, offset) ? `)${space}(${num})` : match,
    ),
};

export default negatedGroupRule;

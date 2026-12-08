import { ParserRuleType, TextParserRule } from "../interfaces";
import { findNestedExpression, unwrapDecorativeText } from "./util";

const NAME_CHAR = /[a-zA-Z0-9]/;

/** `tex` with the braces of each `_{…}` in it removed. */
const removeSubscriptBraces = (tex: string): string => {
  const start = tex.indexOf("_{");
  if (start < 0) return tex;
  const range = findNestedExpression(tex, "{", "}", start);
  if (!range) throw new Error("Unexpected null range");
  return removeSubscriptBraces(
    tex.slice(0, range.start) +
      tex.slice(range.start + 1, range.end - 1) +
      tex.slice(range.end),
  );
};

/**
 * The subscript after the `_` at `sub`, flattened, and where it ends; null if
 * none follows.
 */
const readSubscript = (
  tex: string,
  sub: number,
): { name: string; end: number } | null => {
  if (tex[sub + 1] === "{") {
    const range = findNestedExpression(tex, "{", "}", sub + 1);
    if (!range) throw new Error("Unexpected null range");
    const group = tex.slice(range.start + 1, range.end - 1);
    return {
      name: removeSubscriptBraces(unwrapDecorativeText(group)),
      end: range.end,
    };
  }
  if (NAME_CHAR.test(tex[sub + 1] ?? "")) {
    return { name: tex[sub + 1], end: sub + 2 };
  }
  return null;
};

/**
 * A subscript is `_` and one letter or digit or one braced group, as in LaTeX.
 * A braced group joins the name, nested subscripts and upright text included:
 * `x_{12foo_{bar}}` → `x_12foo_bar`, `t_{a\operatorname{max}}` → `t_amax`.
 * A letter or digit after the subscript is spaced off: `a_12x` is a₁·2·x.
 */
const subscriptRule: TextParserRule = {
  type: ParserRuleType.Text,
  transform: (tex) => {
    let out = "";
    let from = 0;
    for (let sub = tex.indexOf("_"); sub >= 0; sub = tex.indexOf("_", from)) {
      const subscript = readSubscript(tex, sub);
      if (subscript) {
        const { name, end } = subscript;
        const space = NAME_CHAR.test(tex[end] ?? "") ? " " : "";
        out += `${tex.slice(from, sub)}_${name}${space}`;
        from = end;
      } else {
        out += tex.slice(from, sub + 1);
        from = sub + 1;
      }
    }
    return out + tex.slice(from);
  },
};

export default subscriptRule;

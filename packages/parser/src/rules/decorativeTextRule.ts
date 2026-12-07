import { ParserRuleType, TextParserRule } from "../interfaces";
import { replaceDecorativeText } from "./util";

/**
 * `\operatorname{…}` and `\mathrm{…}` become their text, spaced off from a
 * letter or digit before them so `x\operatorname{vel}` doesn't read as the
 * name `xvel`. subscriptRule has already unwrapped those inside a braced
 * subscript. A `}` before may close a `\mathrm{…}` not yet replaced.
 */
const decorativeTextRule: TextParserRule = {
  type: ParserRuleType.Text,
  transform: (text) =>
    replaceDecorativeText(text, (command, current) => {
      const space = /[a-zA-Z0-9}]/.test(current[command.start - 1] ?? "");
      return `${space ? " " : ""}${command.params[0]}`;
    }),
};

export default decorativeTextRule;

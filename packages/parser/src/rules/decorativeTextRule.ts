import { ParserRuleType, TextParserRule } from "../interfaces";
import { replaceDecorativeText } from "./util";

/**
 * `\operatorname{…}` and `\mathrm{…}` become their text, spaced off from a
 * letter or digit on either side so `x\operatorname{vel}y` doesn't read as the
 * name `xvely`. subscriptRule has already unwrapped those inside a braced
 * subscript. A `}` before may close a `\mathrm{…}` not yet replaced.
 */
const decorativeTextRule: TextParserRule = {
  type: ParserRuleType.Text,
  transform: (text) =>
    replaceDecorativeText(text, (command, current) => {
      const before = /[a-zA-Z0-9}]/.test(current[command.start - 1] ?? "");
      const after = /[a-zA-Z0-9]/.test(current[command.end] ?? "");
      return `${before ? " " : ""}${command.params[0]}${after ? " " : ""}`;
    }),
};

export default decorativeTextRule;

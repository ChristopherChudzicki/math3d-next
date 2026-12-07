import { ParserRuleType, TextParserRule } from "../interfaces";
import { CommandReplacer, replaceAllTexCommand } from "./util";

const commands = ["operatorname", "mathrm"];

// A letter that doesn't continue a subscript name. subscriptRule has already
// removed the braces: `t_{a\operatorname{max}}` arrives as `t_a\operatorname{max}`.
const ENDS_IN_LETTER = /(?<!_[a-zA-Z0-9]*)[a-zA-Z]$/;

const textReplacer: CommandReplacer = (command, text) => {
  // The tail is enough for the pattern, and testing all of a long text
  // against a pattern ending in `$` is quadratic.
  const before = text.slice(Math.max(0, command.start - 64), command.start);
  const space = ENDS_IN_LETTER.test(before) ? " " : "";
  return `${space}${command.params[0]}`;
};

/**
 * `\operatorname{…}` and `\mathrm{…}` become their text, spaced off from a
 * letter before them so `x\operatorname{vel}` doesn't read as the name `xvel`.
 */
const decorativeTextRule: TextParserRule = {
  type: ParserRuleType.Text,
  transform: (text) =>
    commands.reduce(
      (acc, command) => replaceAllTexCommand(acc, command, 1, textReplacer),
      text,
    ),
};

export default decorativeTextRule;

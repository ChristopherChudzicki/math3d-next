import { ParserRuleType, TextParserRule } from "../interfaces";
import { CommandReplacer, replaceAllTexCommand } from "./util";

const commands = ["operatorname", "mathrm"];

const replaceDecorativeText = (text: string, replacer: CommandReplacer) =>
  commands.reduce(
    (acc, command) => replaceAllTexCommand(acc, command, 1, replacer),
    text,
  );

/** `\operatorname{…}` and `\mathrm{…}` become their text, unspaced. */
const unwrapDecorativeText = (text: string) =>
  replaceDecorativeText(text, (command) => command.params[0]);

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

export { unwrapDecorativeText };
export default decorativeTextRule;

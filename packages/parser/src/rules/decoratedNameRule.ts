import { ParserRuleType, TextParserRule } from "../interfaces";
import {
  GREEK_LETTERS,
  findNestedExpression,
  unwrapDecorativeText,
} from "./util";

/** LaTeX this rule rejects, with a message for the user. */
class DecoratedNameError extends Error {}

const BOLD = ["mathbf", "bm", "boldsymbol", "bold"];
const BOLD_COMMAND = `(?:${BOLD.join("|")})`;

/** A backslash that starts a command, not the second of a `\\` pair. */
const COMMAND = String.raw`(?<=(?:^|[^\\])(?:\\\\)*)\\`;

/** `\command{inner}`, or `\command inner` as TeX reads it, as a pattern. */
const group = (command: string, inner: string) =>
  String.raw`${COMMAND}${command}(?:\s*\{\s*${inner}\s*\}|\s+${inner}|(?=\\)${inner})`;
const UNIT_LETTER = String.raw`(?:[ijkxyz]|\\[ij]math)`;
/** The unit vector's letter at the end of a `BOLD_HAT_UNIT` match. */
const UNIT_LETTER_AT_END = /(?:\\([ij])math|([ijkxyz]))[\s}]*$/;

/**
 * `\uniti` displays as `\hat{\mathbf{i}}`, so bold plus hat over i j k x y z,
 * in either order and any bold spelling, reads as `\uniti`. With a subscript
 * after it, it's a bold name, which errors.
 */
const BOLD_HAT_UNIT = new RegExp(
  String.raw`(?:${group(BOLD_COMMAND, group("hat", UNIT_LETTER))}|${group("hat", group(BOLD_COMMAND, UNIT_LETTER))})(?!\s*_)`,
  "g",
);

const UNSUPPORTED: {
  commands: string[];
  message: (command: string) => string;
}[] = [
  {
    commands: [...BOLD, "bf", "textbf"],
    message: () =>
      "Bold names aren't supported. For a vector, type vec, then a letter.",
  },
  {
    commands: ["dot", "ddot"],
    message: (command) =>
      `\\${command} isn't supported. Give the derivative its own name, like v.`,
  },
  {
    commands: [
      "overline",
      "overrightarrow",
      "widehat",
      "widetilde",
      "check",
      "breve",
      "acute",
      "grave",
    ],
    message: (command) =>
      `\\${command} isn't supported. Type hat, vec, bar or tilde, then a letter.`,
  },
  {
    commands: ["mathbb", "sum", "prod", "int", "iint", "iiint", "oint"],
    message: (command) => `\\${command} isn't supported.`,
  },
];
const UNSUPPORTED_MESSAGES = new Map<string, string>(
  UNSUPPORTED.flatMap(({ commands, message }) =>
    commands.map((command) => [command, message(command)] as const),
  ),
);
const UNSUPPORTED_COMMAND = new RegExp(
  String.raw`${COMMAND}(${[...UNSUPPORTED_MESSAGES.keys()].join("|")})(?![a-zA-Z])`,
);

const ACCENT = new RegExp(
  String.raw`${COMMAND}(hat|vec|bar|tilde)(?![a-zA-Z])`,
);

/**
 * The accent's argument, read from `from`: a braced group, or a lone command
 * or character, as TeX reads `\hat e`. Null if no group, command, letter or
 * digit follows.
 */
const readArgument = (
  text: string,
  from: number,
): { content: string; end: number } | null => {
  let start = from;
  while (/[\s~]/.test(text[start] ?? "")) start += 1;
  if (text[start] === "{") {
    const range = findNestedExpression(text, "{", "}", start);
    if (!range) return null;
    return {
      content: text.slice(range.start + 1, range.end - 1),
      end: range.end,
    };
  }
  const command = /^\\[a-zA-Z]+/.exec(text.slice(start));
  if (command) return { content: command[0], end: start + command[0].length };
  if (/[a-zA-Z0-9]/.test(text[start] ?? "")) {
    return { content: text[start], end: start + 1 };
  }
  return null;
};

const BASE = new RegExp(
  String.raw`^(?:([a-zA-Z])|\\(${GREEK_LETTERS}|imath|jmath)(?![a-zA-Z]))\s*`,
);
const DOTLESS: Record<string, string> = { imath: "i", jmath: "j" };

/** Whether `text` is exactly one subscript: `_r` or `_{…}`. */
const isSubscript = (text: string): boolean => {
  if (/^_[a-zA-Z0-9]$/.test(text)) return true;
  if (!text.startsWith("_{")) return false;
  return findNestedExpression(text, "{", "}", 1)?.end === text.length;
};

/**
 * The name an accent over `rawContent` makes, `e$hat`, and the subscript
 * under the accent, `_{r}` in `\hat{e_{r}}`, which moves out after the name.
 */
const decoratedName = (
  accent: string,
  rawContent: string,
): { name: string; subscript: string } => {
  const content = unwrapDecorativeText(rawContent).trim();
  if (content === "" || /^\\placeholder\{[^{}]*\}$/.test(content)) {
    throw new DecoratedNameError(
      `\\${accent} needs a letter under it, like \\${accent}{e}.`,
    );
  }
  const base = BASE.exec(content);
  const subscript = base ? content.slice(base[0].length) : "";
  if (!base || !(subscript === "" || isSubscript(subscript))) {
    const hint = /^[a-zA-Z]{2,}$/.test(content)
      ? " Press Space after the letter to leave the accent."
      : "";
    throw new DecoratedNameError(
      `\\${accent} goes over one letter, like \\${accent}{e}.${hint}`,
    );
  }
  const letter = base[1] ?? DOTLESS[base[2]] ?? base[2];
  return { name: `${letter}$${accent}`, subscript };
};

/** `text` from `from` on, each accented name replaced by its name. */
const replaceAccents = (text: string, from = 0): string => {
  const match = ACCENT.exec(text.slice(from));
  if (!match) return text.slice(from);
  const [command, accent] = match;
  const start = from + match.index;
  const argument = readArgument(text, start + command.length);
  const { name, subscript } = decoratedName(accent, argument?.content ?? "");
  const end = argument?.end ?? text.length;
  // Spaced so that `x\hat{e}` doesn't read as `xe$hat`.
  const before = /[a-zA-Z0-9}]/.test(text[start - 1] ?? "") ? " " : "";
  const after = /[a-zA-Z0-9]/.test(text[end] ?? "") ? " " : "";
  return `${text.slice(from, start)}${before}${name}${replaceAccents(subscript)}${after}${replaceAccents(text, end)}`;
};

/**
 * An accented name is a name of its own: `\hat{e}_{r}` → `e$hat_{r}`, which
 * subscriptRule flattens to `e$hat_r`. Bold, `\dot`, sums and the other
 * accents error.
 */
const decoratedNameRule: TextParserRule = {
  type: ParserRuleType.Text,
  transform: (input) => {
    const text = input.replace(
      BOLD_HAT_UNIT,
      (match: string, offset: number) => {
        const [, dotless, letter] = UNIT_LETTER_AT_END.exec(match) ?? [];
        const next = input[offset + match.length] ?? "";
        return `\\unit${dotless ?? letter}${/[a-zA-Z0-9]/.test(next) ? " " : ""}`;
      },
    );
    const unsupported = UNSUPPORTED_COMMAND.exec(text);
    if (unsupported) {
      throw new DecoratedNameError(UNSUPPORTED_MESSAGES.get(unsupported[1]));
    }
    return replaceAccents(text);
  },
};

export default decoratedNameRule;
export { DecoratedNameError };

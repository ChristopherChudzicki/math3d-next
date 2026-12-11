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

const ACCENTS = ["hat", "vec", "bar", "tilde"];

/** An accent's or bold command's lone argument, braced: `\hat e` → `\hat{e}`. */
const UNBRACED_ARGUMENT = new RegExp(
  String.raw`${COMMAND}(${[...ACCENTS, ...BOLD].join("|")})(?![a-zA-Z])\s*([a-zA-Z0-9]|\\[a-zA-Z]+)`,
  "g",
);

/** `\command{inner}` as a pattern. */
const group = (command: string, inner: string) =>
  String.raw`${COMMAND}${command}\s*\{\s*${inner}\s*\}`;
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
      "Bold names aren't supported. For a vector, type the letter, then vec: vvec.",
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
      `\\${command} isn't supported. Type the letter, then hat, vec, bar or tilde: ehat.`,
  },
  {
    commands: ["mathbb", "sum", "prod", "int", "iint", "iiint", "oint"],
    message: (command) => `\\${command} isn't supported.`,
  },
];
const UNSUPPORTED_COMMAND = new RegExp(
  String.raw`${COMMAND}(${UNSUPPORTED.flatMap(({ commands }) => commands).join("|")})(?![a-zA-Z])`,
);

const ACCENT = new RegExp(
  String.raw`${COMMAND}(${ACCENTS.join("|")})(?![a-zA-Z])`,
);

/** The braced group at `from`, after any spaces. Null if none. */
const readArgument = (
  text: string,
  from: number,
): { content: string; end: number } | null => {
  const start = from + (/^\s*/.exec(text.slice(from))?.[0].length ?? 0);
  if (text[start] !== "{") return null;
  const range = findNestedExpression(text, "{", "}", start);
  if (!range) return null;
  return {
    content: text.slice(range.start + 1, range.end - 1),
    end: range.end,
  };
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
      `\\${accent} needs a letter under it. Type the letter, then ${accent}: e${accent}.`,
    );
  }
  const base = BASE.exec(content);
  const subscript = base ? content.slice(base[0].length) : "";
  if (!base || !(subscript === "" || isSubscript(subscript))) {
    throw new DecoratedNameError(
      `\\${accent} goes over one letter. Type the letter, then ${accent}: e${accent}.`,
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
 * subscriptRule flattens to `e$hat_r`. The commands in `UNSUPPORTED` error.
 */
const decoratedNameRule: TextParserRule = {
  type: ParserRuleType.Text,
  transform: (input) => {
    const text = input
      .replace(UNBRACED_ARGUMENT, "\\$1{$2}")
      .replace(
        BOLD_HAT_UNIT,
        (match: string, offset: number, whole: string) => {
          const [, dotless, letter] = UNIT_LETTER_AT_END.exec(match) ?? [];
          const next = whole[offset + match.length] ?? "";
          return `\\unit${dotless ?? letter}${/[a-zA-Z0-9]/.test(next) ? " " : ""}`;
        },
      );
    const command = UNSUPPORTED_COMMAND.exec(text)?.[1] ?? "";
    const unsupported = UNSUPPORTED.find(({ commands }) =>
      commands.includes(command),
    );
    if (unsupported) throw new DecoratedNameError(unsupported.message(command));
    return replaceAccents(text);
  },
};

export default decoratedNameRule;
export { ACCENTS, DecoratedNameError };

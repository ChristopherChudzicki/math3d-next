import { ACCENTS } from "./rules/decoratedNameRule";
import { WORD_COMMANDS } from "./rules/subscriptRule";
import { GREEK_LETTERS } from "./rules/util";

const GREEK = GREEK_LETTERS.split("|");

const trig = ["sin", "cos", "tan", "csc", "sec", "cot"];
/**
 * Function words the math field writes as a command of their own, `\tan`.
 * It writes the rest of `WORD_COMMANDS` as `\operatorname{max}`.
 */
const COMMAND_WORDS = new Set([
  ...trig,
  ...trig.map((n) => `arc${n}`),
  ...trig.map((n) => `${n}h`),
  "exp",
  "ln",
  "log",
]);

const SIGNS = new Map([
  ["$plus", "+"],
  ["$minus", "-"],
]);

const ACCENT = new RegExp(String.raw`\$(${ACCENTS.join("|")})`);

/** A whole word: `\theta`, `\tan`, `\operatorname{max}`, or as it is. */
const word = (text: string): string => {
  if (GREEK.includes(text) || COMMAND_WORDS.has(text)) return `\\${text}`;
  if (WORD_COMMANDS.includes(text)) return `\\operatorname{${text}}`;
  return text;
};

/**
 * Letters and digits with each accent over the letter before it:
 * `ae$hat` → `a\hat{e}`. A Greek letter counts as one letter.
 */
const withAccents = (text: string): string => {
  const match = ACCENT.exec(text);
  if (!match) return word(text);
  const before = text.slice(0, match.index);
  const [greek] = GREEK.filter((g) => before.endsWith(g)).sort(
    (a, b) => b.length - a.length,
  );
  const letter = greek ?? before.slice(-1);
  const head = before.slice(0, before.length - letter.length);
  const after = text.slice(match.index + match[0].length);
  return `${head}\\${match[1]}{${word(letter)}}${withAccents(after)}`;
};

/**
 * The LaTeX the math field writes for the name the parser reads as `name`:
 * `v_theta` → `v_{\theta}`, `e$hat_r` → `\hat{e}_{r}`, `v_$plus` → `v_{+}`.
 * Each `_` opens a subscript that runs to the end of the name.
 */
const latexLabel = (name: string): string => {
  const dollars = /^\$*/.exec(name)?.[0] ?? "";
  const [base, ...subscripts] = name.slice(dollars.length).split("_");
  const sub = subscripts.reduceRight(
    (inner, part) => `_{${SIGNS.get(part) ?? withAccents(part)}${inner}}`,
    "",
  );
  return `${"\\$".repeat(dollars.length)}${withAccents(base)}${sub}`;
};

/** `tex` marked as math in a `displayMessage`. */
const latexSpan = (tex: string): string => `\\(${tex}\\)`;

/** `name` as a `displayMessage` writes it. */
const displayName = (name: string): string => latexSpan(latexLabel(name));

export { displayName, latexLabel, latexSpan };

import type * as mjs from "mathjs";
import math from "@math3d/custom-mathjs";
import { ACCENTS } from "./rules/decoratedNameRule";
import { trig } from "./rules/functionNames";
import { WORD_COMMANDS } from "./rules/subscriptRule";
import { GREEK_LETTERS } from "./rules/util";

const GREEK = GREEK_LETTERS.split("|");

/**
 * Function words the app's shortcuts write as a command of their own, `\tan`.
 * They write the rest of `WORD_COMMANDS` as `\operatorname{max}`.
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
 * The LaTeX that typing the name `name` writes, which the parser reads back
 * as `name`:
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

/** `f(x, y)` as a `displayMessage` writes it. */
const displayCall = (name: string, params: string[]): string =>
  latexSpan(`${latexLabel(name)}(${params.map(latexLabel).join(", ")})`);

/** mathjs's text for `node`, with each name as its label. */
const labelled = (node: mjs.MathNode): string =>
  node.toString({
    handler: (n: mjs.MathNode) => {
      if (math.isSymbolNode(n)) return latexLabel(n.name);
      // An index prints its dimensions without this handler.
      if (math.isIndexNode(n) && !n.dotNotation) {
        return `[${n.dimensions.map(labelled).join(", ")}]`;
      }
      return undefined;
    },
  });

export { displayCall, displayName, labelled, latexLabel, latexSpan };

import type * as mjs from "mathjs";
import math from "@math3d/custom-mathjs";
import { ACCENTS } from "./rules/decoratedNameRule";
import { SIGNS, WORD_COMMANDS } from "./rules/subscriptRule";
import { GREEK_LETTERS } from "./rules/util";

const GREEK = GREEK_LETTERS.split("|");

/** `$plus` → `+`. */
const SIGN_OF = new Map(
  Object.entries(SIGNS).map(([sign, spelled]) => [spelled, sign]),
);

const ACCENT = new RegExp(String.raw`\$(?:${ACCENTS.join("|")})`);

/** A Greek letter, longest first so `theta` beats `eta`, or one character; then an accent. */
const LETTER = new RegExp(
  String.raw`(${[...GREEK].sort((a, b) => b.length - a.length).join("|")}|.)(?:\$(${ACCENTS.join("|")}))?`,
  "gs",
);

/** A whole word: `\theta`, `\operatorname{max}`, or as it is. */
const word = (text: string): string => {
  if (GREEK.includes(text)) return `\\${text}`;
  if (WORD_COMMANDS.includes(text)) return `\\operatorname{${text}}`;
  return text;
};

/**
 * `text` as LaTeX, letter by letter, each accent over the letter before it:
 * `ae$hat` → `a\hat{e}`, `mutheta` → `\mu\theta`.
 */
const letters = (text: string): string =>
  [...text.matchAll(LETTER)]
    .map(([, letter, accent]) => {
      const tex = GREEK.includes(letter) ? `\\${letter}` : letter;
      return accent ? `\\${accent}{${tex}}` : tex;
    })
    // `\theta x`, not `\thetax`.
    .reduce(
      (out, tex) =>
        /\\[a-zA-Z]+$/.test(out) && /^[a-zA-Z]/.test(tex)
          ? `${out} ${tex}`
          : out + tex,
      "",
    );

/**
 * LaTeX the parser reads back as `name`: `v_theta` → `v_{\theta}`,
 * `e$hat_r` → `\hat{e}_{r}`, `v_$plus` → `v_{+}`. Each `_` opens a subscript
 * that runs to the end of the name. A leading `$` is a typed `\$`; a later
 * one marks an accent or a sign.
 */
const latexLabel = (name: string): string => {
  const dollars = /^\$*/.exec(name)?.[0] ?? "";
  const [base, ...subscripts] = name.slice(dollars.length).split("_");
  const sub = subscripts.reduceRight((inner, part) => {
    const tex =
      SIGN_OF.get(part) ??
      (WORD_COMMANDS.includes(part)
        ? `\\operatorname{${part}}`
        : letters(part));
    return `_{${tex}${inner}}`;
  }, "");
  // A base is one word, since separate letters read back as a product
  // (`\mu\nu` is μ·ν); an accented base is one letter.
  const head = ACCENT.test(base) ? letters(base) : word(base);
  return `${"\\$".repeat(dollars.length)}${head}${sub}`;
};

/** `tex` marked as math in a message, for the app to typeset. */
const latexSpan = (tex: string): string => `\\(${tex}\\)`;

/** Each `latexSpan` in a message; its group is the LaTeX. */
const LATEX_SPAN = /\\\((.*?)\\\)/gs;

/** `name` as a message writes it. */
const displayName = (name: string): string => latexSpan(latexLabel(name));

/** `f(x, y)` as a message writes it. */
const displayCall = (name: string, params: string[]): string =>
  latexSpan(`${latexLabel(name)}(${params.map(latexLabel).join(", ")})`);

/** mathjs's text for `node`, with each name as its label. */
const labelled = (node: mjs.MathNode): string =>
  node.toString({
    handler: (n: mjs.MathNode) => {
      if (math.isSymbolNode(n)) return latexLabel(n.name);
      // mathjs prints an index's dimensions without passing the handler on.
      if (math.isIndexNode(n) && !n.dotNotation) {
        return `[${n.dimensions.map(labelled).join(", ")}]`;
      }
      return undefined;
    },
  });

const COMMAND = /\\([a-zA-Z]+|.)/gs;

/** Commands a message writes outside a label: a derivative, as `diff` types it. */
const MESSAGE_COMMANDS = ["frac", "differentialD"];

/**
 * Whether the app may typeset `latex`: it uses only commands `latexLabel` or a
 * message writes, none of which writes HTML attributes.
 */
const isTypesettable = (latex: string): boolean =>
  [...latex.matchAll(COMMAND)].every(
    ([, command]) =>
      command === "$" ||
      command === "operatorname" ||
      MESSAGE_COMMANDS.includes(command) ||
      ACCENTS.includes(command) ||
      GREEK.includes(command),
  );

export {
  displayCall,
  displayName,
  isTypesettable,
  LATEX_SPAN,
  labelled,
  latexLabel,
  latexSpan,
};

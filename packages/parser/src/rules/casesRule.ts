import { ParserRuleType, TextParserRule } from "../interfaces";

/** A problem with one cell of a `cases` environment, counted from 1. */
class PieceError extends Error {
  constructor(piece: number, cell: "value" | "condition", detail: string) {
    super(`Piece ${piece}, ${cell}: ${detail}`);
  }
}

/**
 * `read()`, with an error it throws naming the cell. An error from a nested
 * environment keeps its own piece: `Piece 2, value: piece 1, condition: …`.
 */
const inPiece = <T>(
  piece: number,
  cell: "value" | "condition",
  read: () => T,
): T => {
  try {
    return read();
  } catch (err) {
    const { message } = err as Error;
    throw new PieceError(
      piece,
      cell,
      err instanceof PieceError ? `p${message.slice(1)}` : message,
    );
  }
};

/**
 * The cells of each row of a `cases` body: rows end at `\\`, cells at `&`.
 * Separators inside braces or a nested environment, and an escaped `\&`,
 * don't count. The empty row after a trailing `\\` is dropped.
 */
const splitRows = (body: string): string[][] => {
  const rows: string[][] = [[]];
  let cell = "";
  let depth = 0;
  const endCell = () => {
    rows[rows.length - 1].push(cell.trim());
    cell = "";
  };
  for (let i = 0; i < body.length; i += 1) {
    const char = body[i];
    if (char === "\\" && depth === 0 && body[i + 1] === "\\") {
      endCell();
      rows.push([]);
      i += 1;
      // A row gap: `\\[4pt]`.
      const gap = body.slice(i + 1).match(/^\s*\[\s*-?[\d.]+\s*[a-z]{2}\s*\]/);
      if (gap) i += gap[0].length;
    } else if (char === "\\") {
      if (body.startsWith("begin{", i + 1)) depth += 1;
      if (body.startsWith("end{", i + 1)) depth -= 1;
      // An escaped character, or a command's first letter: never a separator.
      cell += char + (body[i + 1] ?? "");
      i += 1;
    } else {
      if (char === "{") depth += 1;
      if (char === "}") depth -= 1;
      if (char === "&" && depth === 0) endCell();
      else cell += char;
    }
  }
  endCell();
  const last = rows[rows.length - 1];
  if (rows.length > 1 && last.length === 1 && last[0] === "") rows.pop();
  return rows;
};

// Pasted LaTeX may write these in `\text`, `\textrm` or `\mbox`, capitalized
// or with trailing punctuation.
const OTHERWISE =
  /^\\(?:text|textrm|mbox)\{\s*(?:otherwise|else)\s*[,.;]?\s*\}$/i;
const LEADING_WORD = /^\\(?:text|textrm|mbox)\{\s*(?:if|for)\s*\}/i;
// A lone `=`, not part of `<=`, `>=`, `!=` or `==`.
const LONE_EQUALS = /(?<![<>!=])=(?!=)/g;

type CheckCell = (cell: string) => void;

/**
 * `cell` with its environments lowered, and the `\quad` spacing and trailing
 * punctuation of pasted LaTeX gone. Throws on a `\placeholder{}`.
 */
const cleanCell = (cell: string, check: CheckCell | undefined): string => {
  // eslint-disable-next-line @typescript-eslint/no-use-before-define
  const lowered = lowerCases(cell, check);
  if (lowered.includes("\\placeholder{")) throw new Error("Fill this in.");
  return lowered
    .replace(/\\q?quad(?![a-zA-Z])/g, " ")
    .trim()
    .replace(/[,.;]$/, "")
    .trim();
};

/**
 * `rows` as one nested conditional, first match winning, NaN when none does.
 * Cells are read in order, so an error names the first bad one; `check`, if
 * given, runs on each cell that holds an expression.
 */
const lowerRows = (rows: string[][], check: CheckCell | undefined): string => {
  const last = rows.length - 1;
  const pieces = rows.map(([rawValue = "", rawCondition = "", ...extra], i) => {
    const piece = i + 1;
    const value = inPiece(piece, "value", () => {
      const text = cleanCell(rawValue, check);
      if (text === "") throw new Error("Add a value.");
      check?.(text);
      return text;
    });
    const condition = inPiece(piece, "condition", () => {
      if (extra.length > 0) {
        throw new Error(
          "A piece has a value and a condition; remove the extra &.",
        );
      }
      const text = cleanCell(rawCondition, check)
        .replace(LEADING_WORD, "")
        .trim();
      if (text === "" || OTHERWISE.test(text)) {
        if (i !== last) {
          throw new Error(
            text === ""
              ? "Add a condition; only the last piece can leave it empty."
              : 'Only the last piece can be "otherwise".',
          );
        }
        return null;
      }
      const comparison = text.replace(LONE_EQUALS, "==");
      check?.(comparison);
      return comparison;
    });
    return { value, condition };
  });
  const tail = pieces.reduceRight(
    (rest, { value, condition }) =>
      condition === null
        ? `(${value})`
        : `((${condition}) ? (${value}) : ${rest})`,
    "NaN",
  );
  return `(${tail})`;
};

const BEGIN = /\\begin\{(?:cases|dcases|rcases)\}/;
// `\left\{\begin{array}{ll} … \end{array}\right.`, as pasted from papers.
const PASTED_BEGIN = /\\left(?:\\\{|\\lbrace)\s*\\begin\{array\}\{[^}]*\}/g;
const PASTED_END = /\\end\{array\}\s*\\right\./g;
const ENVIRONMENT_EDGE = /\\(begin|end)\{[a-zA-Z*]+\}/g;

/** Where the environment that begins at `start` has its `\end{…}`. */
const findEnd = (text: string, start: number) => {
  let depth = 0;
  const edge = new RegExp(ENVIRONMENT_EDGE);
  edge.lastIndex = start;
  for (let m = edge.exec(text); m; m = edge.exec(text)) {
    depth += m[1] === "begin" ? 1 : -1;
    if (depth === 0) return { body: m.index, after: m.index + m[0].length };
  }
  return null;
};

// Commands that stand for a name: Greek letters, and the unit vectors the
// on-screen keyboard inserts.
const NAME_COMMANDS =
  "alpha|beta|gamma|delta|epsilon|varepsilon|zeta|eta|theta|vartheta|iota|kappa|lambda|mu|nu|xi|omicron|pi|varpi|rho|sigma|tau|upsilon|phi|varphi|chi|psi|omega|Gamma|Delta|Theta|Lambda|Xi|Pi|Sigma|Upsilon|Phi|Psi|Omega|uniti|unitj|unitk|unitx|unity|unitz";

/**
 * Text ending in a name: a letter that doesn't end a command, a subscript
 * (MathLive braces a multi-letter one as `_{\operatorname{max}}`), or one of
 * NAME_COMMANDS. The lowered conditional starts with `(`, so a name right
 * before it would read as a call, `x(…)`.
 */
const ENDS_IN_NAME = new RegExp(
  String.raw`(?:(?<!\\[a-zA-Z]*)[a-zA-Z]|_\{(?:[^{}]|\{[^{}]*\})*\}|_[a-zA-Z0-9]|\\(?:${NAME_COMMANDS}))\s*$`,
);

/**
 * `text` with each `cases`, `dcases` or `rcases` environment, or pasted
 * braced array, lowered to a nested conditional, outermost first, so that an
 * error in a nested piece names the pieces around it too. `check`, if given,
 * runs on each cell that holds an expression, and its error is thrown naming
 * the piece.
 */
const lowerCases = (text: string, check?: CheckCell): string => {
  let lowered = "";
  let rest = text
    .replace(PASTED_BEGIN, "\\begin{cases}")
    .replace(PASTED_END, "\\end{cases}");
  for (let begin = rest.match(BEGIN); begin; begin = rest.match(BEGIN)) {
    const start = begin.index ?? 0;
    const end = findEnd(rest, start);
    if (!end) break;
    // Only `rest` can end in a name: `lowered` ends in `)`. No plausible name
    // is 64 characters long, and testing all of a long text against
    // ENDS_IN_NAME's `$` is quadratic.
    const times = ENDS_IN_NAME.test(rest.slice(Math.max(0, start - 64), start))
      ? " \\cdot "
      : "";
    const body = rest.slice(start + begin[0].length, end.body);
    lowered += rest.slice(0, start) + times + lowerRows(splitRows(body), check);
    rest = rest.slice(end.after);
  }
  return lowered + rest;
};

const casesRule: TextParserRule = {
  type: ParserRuleType.Text,
  transform: (text) => lowerCases(text),
};

export default casesRule;
export { lowerCases };

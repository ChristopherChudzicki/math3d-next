import { ParserRuleType, TextParserRule } from "../interfaces";

type CasesRow = { value: string; condition: string };

/** A problem with one cell of a `cases` environment, counted from 1. */
class PieceError extends Error {
  piece: number;

  cell: "value" | "condition";

  constructor(piece: number, cell: "value" | "condition", detail: string) {
    super(`Piece ${piece}, ${cell}: ${detail}`);
    this.piece = piece;
    this.cell = cell;
  }
}

/**
 * The rows of a `cases` body: rows end at `\\`, cells at `&`. Separators
 * inside braces, and an escaped `\&`, don't count. A row with no `&` has an
 * empty condition; the empty row after a trailing `\\` is dropped.
 */
const splitRows = (body: string): CasesRow[] => {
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
  return rows.map(([value = "", condition = ""]) => ({ value, condition }));
};

const OTHERWISE = /^\\text\{\s*(?:otherwise|else)\s*\}$/;
const LEADING_WORD = /^\\text\{\s*(?:if|for)\s*\}/;
// A lone `=`, not part of `<=`, `>=`, `!=` or `==`.
const LONE_EQUALS = /(?<![<>!=])=(?!=)/g;

const cleanCell = (
  cell: string,
  piece: number,
  kind: "value" | "condition",
) => {
  if (cell.includes("\\placeholder{")) {
    throw new PieceError(piece, kind, `fill in the ${kind}.`);
  }
  // Pasted LaTeX spaces a cell with \quad and ends it with punctuation.
  return cell
    .replace(/\\q?quad(?![a-zA-Z])/g, " ")
    .trim()
    .replace(/[,.]$/, "")
    .trim();
};

/** `rows` as one nested conditional, first match winning, NaN when none does. */
const lowerRows = (rows: CasesRow[]): string => {
  const last = rows.length - 1;
  let tail = "NaN";
  for (let i = last; i >= 0; i -= 1) {
    const piece = i + 1;
    const value = cleanCell(rows[i].value, piece, "value");
    const condition = cleanCell(rows[i].condition, piece, "condition")
      .replace(LEADING_WORD, "")
      .trim();
    if (value === "") throw new PieceError(piece, "value", "needs a value.");
    if (OTHERWISE.test(condition) || condition === "") {
      if (i !== last) {
        throw new PieceError(
          piece,
          "condition",
          condition === ""
            ? "needs a condition."
            : 'only the last piece can be "otherwise".',
        );
      }
      tail = `(${value})`;
    } else {
      tail = `((${condition.replace(LONE_EQUALS, "==")}) ? (${value}) : ${tail})`;
    }
  }
  return `(${tail})`;
};

// `\left\{\begin{array}{ll} … \end{array}\right.`, as pasted from papers.
const BRACED_ARRAY =
  /\\left\\\{\s*\\begin\{array\}\{[^}]*\}([\s\S]*?)\\end\{array\}\s*\\right\./g;

const normalizeCases = (text: string): string =>
  text.replace(BRACED_ARRAY, "\\begin{cases}$1\\end{cases}");

const ENVIRONMENT_END = /\\end\{(cases|dcases|rcases)\}/;

/**
 * Each `cases`, `dcases` or `rcases` environment as a nested conditional,
 * innermost first, so an inner environment's `&` and `\\` are gone before
 * its outer one is split.
 */
const lowerCases = (text: string): string => {
  let result = normalizeCases(text);
  for (;;) {
    const end = result.match(ENVIRONMENT_END);
    if (!end || end.index === undefined) return result;
    const begin = `\\begin{${end[1]}}`;
    const start = result.lastIndexOf(begin, end.index);
    if (start < 0) return result;
    const body = result.slice(start + begin.length, end.index);
    result =
      result.slice(0, start) +
      lowerRows(splitRows(body)) +
      result.slice(end.index + end[0].length);
  }
};

const casesRule: TextParserRule = {
  type: ParserRuleType.Text,
  transform: lowerCases,
};

export default casesRule;
export { splitRows, lowerCases, PieceError };
export type { CasesRow };

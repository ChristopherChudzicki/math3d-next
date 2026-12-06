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
    throw new PieceError(piece, kind, "Fill this in.");
  }
  // Pasted LaTeX spaces a cell with \quad and ends it with punctuation.
  return cell
    .replace(/\\q?quad(?![a-zA-Z])/g, " ")
    .trim()
    .replace(/[,.]$/, "")
    .trim();
};

/**
 * `rows` as one nested conditional, first match winning, NaN when none does.
 * Rows are checked top to bottom, so an error names the first bad piece.
 */
const lowerRows = (rows: CasesRow[]): string => {
  const last = rows.length - 1;
  const pieces = rows.map((row, i) => {
    const piece = i + 1;
    const value = cleanCell(row.value, piece, "value");
    const condition = cleanCell(row.condition, piece, "condition")
      .replace(LEADING_WORD, "")
      .trim();
    if (value === "") throw new PieceError(piece, "value", "Add a value.");
    const otherwise = OTHERWISE.test(condition) || condition === "";
    if (otherwise && i !== last) {
      throw new PieceError(
        piece,
        "condition",
        condition === ""
          ? "Add a condition; only the last piece can leave it empty."
          : 'Only the last piece can be "otherwise".',
      );
    }
    return { value, condition: otherwise ? null : condition };
  });
  const tail = pieces.reduceRight(
    (rest, { value, condition }) =>
      condition === null
        ? `(${value})`
        : `((${condition.replace(LONE_EQUALS, "==")}) ? (${value}) : ${rest})`,
    "NaN",
  );
  return `(${tail})`;
};

// `\left\{\begin{array}{ll} … \end{array}\right.`, as pasted from papers.
const BRACED_ARRAY =
  /\\left\\\{\s*\\begin\{array\}\{[^}]*\}([\s\S]*?)\\end\{array\}\s*\\right\./g;

const normalizeCases = (text: string): string =>
  text.replace(BRACED_ARRAY, "\\begin{cases}$1\\end{cases}");

const ENVIRONMENT_END = /\\end\{(cases|dcases|rcases)\}/;

// Commands that stand for a name: Greek letters, and the unit vectors the
// on-screen keyboard inserts.
const NAME_COMMANDS =
  "alpha|beta|gamma|delta|epsilon|varepsilon|zeta|eta|theta|vartheta|iota|kappa|lambda|mu|nu|xi|omicron|pi|varpi|rho|sigma|tau|upsilon|phi|varphi|chi|psi|omega|Gamma|Delta|Theta|Lambda|Xi|Pi|Sigma|Upsilon|Phi|Psi|Omega|uniti|unitj|unitk|unitx|unity|unitz";

/**
 * Text ending in a name: a letter that doesn't end a command, a subscript,
 * or one of NAME_COMMANDS. The lowered conditional starts with `(`, so a
 * name right before it would read as a call, `x(…)`.
 */
const ENDS_IN_NAME = new RegExp(
  String.raw`(?:(?<!\\[a-zA-Z]*)[a-zA-Z]|_\{[^{}]*\}|_[a-zA-Z0-9]|\\(?:${NAME_COMMANDS}))\s*$`,
);

/** The first environment that contains no other, and where it sits. */
const innermost = (text: string) => {
  const end = text.match(ENVIRONMENT_END);
  if (!end || end.index === undefined) return null;
  const begin = `\\begin{${end[1]}}`;
  const start = text.lastIndexOf(begin, end.index);
  if (start < 0) return null;
  return {
    body: text.slice(start + begin.length, end.index),
    replace: (lowered: string) => {
      const before = text.slice(0, start);
      const times = ENDS_IN_NAME.test(before) ? " \\cdot " : "";
      return before + times + lowered + text.slice(end.index! + end[0].length);
    },
  };
};

/**
 * Each `cases`, `dcases` or `rcases` environment as a nested conditional,
 * innermost first, so an inner environment's `&` and `\\` are gone before
 * its outer one is split.
 */
const lowerCases = (text: string): string => {
  let result = normalizeCases(text);
  for (let env = innermost(result); env; env = innermost(result)) {
    result = env.replace(lowerRows(splitRows(env.body)));
  }
  return result;
};

/**
 * The first cell, innermost environment first, that `parseCell` rejects,
 * as a PieceError with its message. For text whose lowered form doesn't
 * parse; `null` when every cell parses alone.
 */
const findFailingCell = (
  text: string,
  parseCell: (cell: string) => void,
): PieceError | null => {
  let result = normalizeCases(text);
  for (let env = innermost(result); env; env = innermost(result)) {
    const rows = splitRows(env.body);
    const cells = rows.flatMap((row, i) => {
      const condition = row.condition.replace(LEADING_WORD, "").trim();
      return [
        { piece: i + 1, kind: "value" as const, cell: row.value },
        {
          piece: i + 1,
          kind: "condition" as const,
          cell: OTHERWISE.test(condition)
            ? ""
            : condition.replace(LONE_EQUALS, "=="),
        },
      ];
    });
    let failure: PieceError | null = null;
    cells.some(({ piece, kind, cell }) => {
      if (!cell) return false;
      try {
        parseCell(cleanCell(cell, piece, kind));
        return false;
      } catch (err) {
        failure = new PieceError(piece, kind, (err as Error).message);
        return true;
      }
    });
    if (failure) return failure;
    result = env.replace(lowerRows(rows));
  }
  return null;
};

const casesRule: TextParserRule = {
  type: ParserRuleType.Text,
  transform: lowerCases,
};

export default casesRule;
export { splitRows, lowerCases, findFailingCell, PieceError };
export type { CasesRow };

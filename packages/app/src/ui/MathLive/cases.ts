import type { MathfieldElement } from "mathlive";

type Atom = { type: string; value?: string };
type ArrayAtom = Atom & {
  environmentName: string;
  rows: Atom[][][];
  /** The atom before it; every branch starts with a "first" atom. */
  leftSibling: Atom;
};
type Model = {
  parentEnvironment?: ArrayAtom;
  parentCell?: [number, number];
  /** The caret offset just after `atom`. */
  offsetOf: (atom: Atom) => number;
};

/**
 * MathLive's editing model. Its public API can't say which environment or
 * cell holds the caret, so this module reads the private model (as of
 * MathLive 0.111): `parentEnvironment` is the innermost array atom around the
 * caret and `parentCell` its `[row, column]`; `offsetOf(atom)` is the offset
 * just after an atom, and an atom's `leftSibling` the atom before it.
 */
const getModel = (mf: MathfieldElement): Model | undefined =>
  (mf as unknown as { _mathfield?: { model: Model } })._mathfield?.model;

const CASES_ENVIRONMENTS = ["cases", "dcases", "rcases"];

type CasesPosition = {
  row: number;
  column: number;
  rows: number;
  /** The caret's row is the last one and its condition is "otherwise", "else" or empty. */
  otherwise: boolean;
};

const isOtherwise = (cell: Atom[] | undefined) => {
  const atoms = (cell ?? []).filter((atom) => atom.type !== "first");
  // An empty condition on the last row means "otherwise" too.
  if (atoms.length === 0) return true;
  if (!atoms.every((atom) => atom.type === "text")) return false;
  const text = atoms
    .map((atom) => atom.value)
    .join("")
    .trim();
  return text === "otherwise" || text === "else";
};

/** Where the caret is in the innermost `cases`, or null if it isn't in one. */
const casesPosition = (mf: MathfieldElement): CasesPosition | null => {
  const model = getModel(mf);
  const env = model?.parentEnvironment;
  const cell = model?.parentCell;
  if (!env || !cell || !CASES_ENVIRONMENTS.includes(env.environmentName)) {
    return null;
  }
  const [row, column] = cell;
  const rows = env.rows.length;
  return {
    row,
    column,
    rows,
    otherwise: row === rows - 1 && isOtherwise(env.rows[row][1]),
  };
};

/**
 * Moves the caret to the next (1) or previous (-1) cell of the innermost
 * `cases`, in reading order: value, condition, next row. Forward lands at the
 * cell's start, backward at its end, as arrow keys would. Returns false, with
 * the caret unmoved, when there is no such cell.
 */
const moveToCell = (mf: MathfieldElement, direction: 1 | -1): boolean => {
  const model = getModel(mf);
  const env = model?.parentEnvironment;
  const start = model?.parentCell;
  if (!casesPosition(mf) || !env || !start) return false;
  const startOffset = mf.position;
  const command = direction === 1 ? "moveToNextChar" : "moveToPreviousChar";
  for (;;) {
    const before = mf.position;
    mf.executeCommand(command);
    if (mf.position === before) break;
    const cell = model.parentCell;
    // A nested environment is another array; only a different cell of this
    // one counts.
    if (model.parentEnvironment === env && cell) {
      if (cell[0] !== start[0] || cell[1] !== start[1]) return true;
    } else if (!model.parentEnvironment) {
      break;
    }
  }
  // eslint-disable-next-line no-param-reassign
  mf.position = startOffset;
  return false;
};

/**
 * Puts the caret just after (1) or before (-1) the innermost `cases`, so Tab
 * from its last cell continues past it rather than into text or a toolbar.
 */
const leaveCases = (mf: MathfieldElement, direction: 1 | -1) => {
  const model = getModel(mf);
  const env = model?.parentEnvironment;
  if (!model || !env) return;
  // eslint-disable-next-line no-param-reassign
  mf.position = model.offsetOf(direction === 1 ? env : env.leftSibling);
};

/** Adds a piece above or below the caret's; below "otherwise" goes above it. */
const addPiece = (mf: MathfieldElement, where: "above" | "below") => {
  const position = casesPosition(mf);
  if (!position) return;
  const above = where === "above" || position.otherwise;
  mf.executeCommand(above ? "addRowBefore" : "addRowAfter");
};

/** A cell holding nothing but placeholders. */
const isEmptyCell = (cell: Atom[] | undefined) =>
  (cell ?? []).every(
    (atom) => atom.type === "first" || atom.type === "placeholder",
  );

/** The caret's piece has an empty value and an empty condition. */
const pieceIsEmpty = (mf: MathfieldElement) => {
  const model = getModel(mf);
  const env = model?.parentEnvironment;
  const cell = model?.parentCell;
  if (!env || !cell) return false;
  return env.rows[cell[0]].every(isEmptyCell);
};

/** Removes the caret's piece, unless it is the only one. */
const removePiece = (mf: MathfieldElement) => {
  const position = casesPosition(mf);
  if (!position || position.rows === 1) return;
  mf.executeCommand("removeRow");
};

const isModEnter = (event: KeyboardEvent) =>
  event.key === "Enter" && (event.ctrlKey || event.metaKey || event.altKey);

/**
 * Tab and shift+Tab move between a `cases`'s cells, and from its last (or
 * first) cell to just past it. Enter and mod+Enter add a piece
 * (shift+alt+Enter above); Enter in an empty piece instead removes it and
 * puts the caret just past the `cases`, as Enter on an empty bullet ends a
 * list. Register it in the capture phase on the math-field, so it runs before
 * MathLive's own keyboard handling.
 */
const handleCasesKeydown = (mf: MathfieldElement, event: KeyboardEvent) => {
  const consume = () => {
    event.preventDefault();
    event.stopPropagation();
  };
  if (event.key === "Tab" && !event.ctrlKey && !event.metaKey) {
    if (!casesPosition(mf)) return;
    const direction = event.shiftKey ? -1 : 1;
    if (!moveToCell(mf, direction)) leaveCases(mf, direction);
    consume();
    return;
  }
  if (isModEnter(event)) {
    addPiece(mf, event.shiftKey && event.altKey ? "above" : "below");
    consume();
    return;
  }
  if (event.key === "Enter" && !event.shiftKey) {
    const position = casesPosition(mf);
    if (!position) return;
    if (position.rows > 1 && pieceIsEmpty(mf)) {
      removePiece(mf);
      leaveCases(mf, 1);
    } else {
      addPiece(mf, "below");
    }
    consume();
  }
};

export {
  casesPosition,
  moveToCell,
  addPiece,
  removePiece,
  handleCasesKeydown,
  CASES_ENVIRONMENTS,
};
export type { CasesPosition };

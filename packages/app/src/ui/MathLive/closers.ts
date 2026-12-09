import type { MathfieldElement } from "mathlive";

/*
 * Typed inside a fraction, root or script, a ")" or "]" that should close the
 * fence around it goes wrong: "[1/2]" gives "[1/2]]", and "[(1/2)" closes the
 * "[" with ")" (https://github.com/arnog/mathlive/issues/3178). Typed directly
 * inside the fence it closes it, so this module moves the caret there first.
 *
 * It reads the caret's surroundings from `getElementInfo` and relies on one
 * thing MathLive (0.111) doesn't document: an atom's offset follows its
 * children's. The E2E tests in mathfield.test.ts catch a change to that.
 *
 * Not handled:
 * - The virtual keyboard's ")" and "]" (keyboards.ts) insert without a
 *   keydown and still show the bug.
 * - A closer typed at the end of a numerator, or in a script on an operator
 *   such as "\sin", which sits on the operator's atom.
 * - A permanent "\right]" is typed over like an unfinished one, so ")" there
 *   replaces it, as MathLive does with the caret directly inside the fence.
 */

const CLOSERS = [")", "]"];
const STEP_OUT_OF = /^(\\[dt]?frac|\\sqrt|[\^_])/;
/** ( and [ fences, which MathLive closes with either closer; brace fences are left out. */
const FENCE = /^\\left(\(|\[|\\lbrack)/;

/**
 * Where a closer typed at the caret belongs: just after the outermost of the
 * fractions, roots and scripts that end at the caret, when a ( or [ fence
 * holds them. Null otherwise.
 */
const stepOutOffset = (mf: MathfieldElement): number | null => {
  const info = (o: number) => mf.getElementInfo(o) ?? {};
  // At the end of a group, the next offset is the atom that holds the group.
  const holder = (o: number) =>
    o < mf.lastOffset && (info(o + 1).depth ?? 0) < (info(o).depth ?? 0)
      ? info(o + 1).latex ?? ""
      : "";
  let offset = mf.position;
  while (STEP_OUT_OF.test(holder(offset))) offset += 1;
  return offset !== mf.position && FENCE.test(holder(offset)) ? offset : null;
};

/**
 * Before MathLive handles a typed ")" or "]", moves the caret out of the
 * fractions, roots and scripts that end at it, so the key closes the fence
 * around them.
 */
const handleCloserKeydown = (mf: MathfieldElement, event: KeyboardEvent) => {
  if (!CLOSERS.includes(event.key) || event.ctrlKey || event.metaKey) return;
  if (mf.mode !== "math" || mf.readOnly || !mf.selectionIsCollapsed) return;
  const offset = stepOutOffset(mf);
  // eslint-disable-next-line no-param-reassign
  if (offset !== null) mf.position = offset;
};

export { handleCloserKeydown };

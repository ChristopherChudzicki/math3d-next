import type { MathfieldElement } from "mathlive";

/**
 * Accents and `\sqrt`. Committed bare from LaTeX mode (`\hat` then Enter or
 * Space), each leaves an empty box selected that the next key replaces, so
 * `\hat` `e` gives plain `e`. The unsupported accents are here too, so they
 * reach the parser's error instead of vanishing.
 */
const SLOTTED =
  /^\\(hat|vec|bar|tilde|dot|ddot|overline|overrightarrow|widehat|widetilde|check|breve|acute|grave|sqrt)$/;

/** Inserts `\hat{#?}` in place of a bare `\hat`, with the caret in the slot. */
const handleSlotBeforeInput = (mf: MathfieldElement, event: InputEvent) => {
  const command = event.data ?? "";
  if (!SLOTTED.test(command)) return;
  event.preventDefault();
  // MathLive silences notifications while it dispatches beforeinput: an
  // insert made now fires no input event, and undo loses track of it.
  queueMicrotask(() =>
    mf.executeCommand([
      "insert",
      `${command}{#?}`,
      { selectionMode: "placeholder" },
    ]),
  );
};

export { handleSlotBeforeInput };

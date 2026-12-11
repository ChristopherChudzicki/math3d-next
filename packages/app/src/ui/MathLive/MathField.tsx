import "./mathlive";

import type { Keybinding, MathfieldElement } from "mathlive";
import React, { useEffect, useMemo, useRef, useState } from "react";

import { nonAsciiChars } from "@math3d/parser";
import composeRefs from "@/util/composeRefs";
import { handleCloserKeydown } from "./closers";
import { handleSlotBeforeInput } from "./slots";
import type { MathFieldWebComponentProps } from "./types";

type MathfieldPropsOptions = Pick<
  MathfieldElement,
  "inlineShortcuts" | "macros" | "readOnly" | "menuItems" | "placeholder"
>;
interface MathfieldProps extends MathFieldWebComponentProps {
  value?: string;
  options?: Partial<MathfieldPropsOptions>;
}

type OnMathFieldChange = NonNullable<MathfieldProps["onChange"]>;

/**
 * MathLive's Escape switches math and text mode to raw-LaTeX mode, stranding
 * later typing. Without the binding, Escape passes through to the page, as in
 * a text input, so an enclosing popover or dialog still closes.
 */
const withoutEscapeToLatex = (keybindings: readonly Keybinding[]) =>
  keybindings.filter((kb) => !(kb.key === "[Escape]" && kb.ifMode !== "latex"));

let textSizeSheet: CSSStyleSheet | undefined;

/**
 * Sets `\text{}` in the app's text size. Math is 1.25 times that
 * (globals.css), and MathLive offers no hook for text size, only for its font
 * (`--text-font-family`), so this goes into the field's shadow root. MathLive
 * measures the rendered text, so the caret and selection still fit it.
 */
const addTextSizeSheet = (mf: MathfieldElement) => {
  const root = mf.shadowRoot;
  if (!root) return;
  if (!textSizeSheet) {
    textSizeSheet = new CSSStyleSheet();
    textSizeSheet.replaceSync(".ML__text { font-size: 0.8em; }");
  }
  if (root.adoptedStyleSheets.includes(textSizeSheet)) return;
  root.adoptedStyleSheets = [...root.adoptedStyleSheets, textSizeSheet];
};

/**
 * A React component for MathLive's MathField.
 *
 * Note: Following React's convention, `props.onChange` is bound to the `input`
 * event. See https://reactjs.org/docs/dom-elements.html#onchange
 */
const MathField = (props: MathfieldProps) => {
  const {
    onKeyDown,
    onChange,
    className,
    value,
    defaultValue,
    options,
    ref,
    ...others
  } = props;
  const [mf, setMf] = useState<MathfieldElement | null>(null);
  const appliedRef = useRef<Partial<MathfieldPropsOptions>>({});

  useEffect(() => {
    if (!mf) return undefined;
    addTextSizeSheet(mf);
    // The suggestion list can't be filtered, and it offers commands the
    // parser rejects (`\mathbb`, `\overline`).
    mf.popoverPolicy = "off";
    const apply = () => {
      mf.keybindings = withoutEscapeToLatex(mf.keybindings);
    };
    apply();
    // MathLive resets keybindings when the element is moved in the DOM.
    mf.addEventListener("mount", apply);
    return () => mf.removeEventListener("mount", apply);
  }, [mf]);

  useEffect(() => {
    if (!mf) return undefined;
    const onBeforeInput = (event: InputEvent) =>
      handleSlotBeforeInput(mf, event);
    mf.addEventListener("beforeinput", onBeforeInput);
    return () => mf.removeEventListener("beforeinput", onBeforeInput);
  }, [mf]);

  useEffect(() => {
    if (!mf) return undefined;
    const onKeydown = (event: KeyboardEvent) => handleCloserKeydown(mf, event);
    // Capture, so it runs before MathLive's keyboard handling.
    mf.addEventListener("keydown", onKeydown, { capture: true });
    return () =>
      mf.removeEventListener("keydown", onKeydown, { capture: true });
  }, [mf]);

  useEffect(() => {
    if (!mf || !options) return undefined;
    const apply = () => {
      const applied = appliedRef.current;
      (Object.keys(options) as (keyof MathfieldPropsOptions)[]).forEach(
        (key) => {
          // Assigning macros re-parses the field, which turns the provisional
          // ")" of a just-typed "(" into a permanent one.
          if (options[key] === applied[key]) return;
          // @ts-expect-error keys, values not correlated well.
          mf[key] = options[key];
          // @ts-expect-error keys, values not correlated well.
          applied[key] = options[key];
        },
      );
    };
    apply();
    // MathLive resets these options when the element is moved in the DOM
    // (e.g., a keyed reorder), firing "mount" once it has reconnected.
    const reapply = () => {
      appliedRef.current = {};
      apply();
    };
    mf.addEventListener("mount", reapply);
    return () => mf.removeEventListener("mount", reapply);
  }, [mf, options]);

  useEffect(() => {
    if (!mf) return;
    const mfValue = mf.getValue();
    if (mfValue !== value) {
      mf.setValue(value);
      /**
       * In an empty mathfield:
       *  1. Typing "[" results in LaTeX "\left\lbrack\right?"
       *  2. But in a controlled field, the cursor is put at end of line rather
       *     than in between the fences.
       * This attempts to account for that issue. *Likely there is a better way
       * to make a controlled field.*
       */
      if (value?.endsWith("?") && !mfValue.endsWith("?")) {
        mf.executeCommand("moveToPreviousWord");
      }
    }
  });

  const handleInput: OnMathFieldChange = (e) => {
    const field = e.currentTarget;
    const { inputType } = e.nativeEvent as InputEvent;
    // MathLive keeps text typed or pasted into an empty field as it came:
    // rewrite it as commands (γ → \gamma).
    const commands = nonAsciiChars(field.value).length
      ? field.getValue("latex-unstyled")
      : field.value;
    if (commands !== field.value) {
      if (inputType === "historyUndo" || inputType === "historyRedo") {
        // The rewrite is its own undo step: step past the state before it.
        // The repeated command fires its own input event.
        field.executeCommand(inputType === "historyUndo" ? "undo" : "redo");
        return;
      }
      const { position } = field;
      field.setValue(commands);
      field.position = position; // the same symbols, so the same position
    }
    onChange?.(e);
  };

  // A new ref callback each render would detach and reattach the ref,
  // setting `mf` twice per render.
  const composedRef = useMemo(() => composeRefs(ref, setMf), [ref]);
  return (
    <math-field
      {...others}
      class={className}
      onInput={handleInput}
      ref={composedRef}
    />
  );
};

export default MathField;
export type { MathfieldProps, OnMathFieldChange };

import classNames from "classnames";
import React, { useEffect, useMemo, useState } from "react";
import composeRefs from "@/util/composeRefs";
import { MathField, MathfieldElement, MathfieldProps } from "./MathLive";
import * as mfOptions from "./MathLive/options";
import { casesPosition, handleCasesKeydown } from "./MathLive/cases";
import CasesToolbar, { pieceActions } from "./MathLive/CasesToolbar";

/**
 * The context menu: the piece commands, shown only with the caret in a
 * `cases`. Built once per field: MathField reassigns an option whenever its
 * identity changes.
 */
const casesMenuItems = (mf: MathfieldElement): MathfieldElement["menuItems"] =>
  pieceActions.map((action) => ({
    id: action.name,
    label: action.name,
    visible: () => casesPosition(mf) !== null,
    enabled: () => {
      const position = casesPosition(mf);
      return !!position && action.enabled(position);
    },
    onMenuSelect: () => action.run(mf),
  }));

const SmallMathField: React.FC<
  MathfieldProps & { ref?: React.Ref<MathfieldElement> }
> = (props) => {
  const [mf, setMf] = useState<MathfieldElement | null>(null);
  const { className, ref, ...others } = props;
  // A read-only field is never edited, so it gets no piece commands.
  const readOnly = !!props.options?.readOnly;
  const macros = useMemo(
    () => mf && { ...mf.macros, ...mfOptions.extraMacros },
    [mf],
  );
  const menuItems = useMemo(
    () => mf && (readOnly ? [] : casesMenuItems(mf)),
    [mf, readOnly],
  );
  useEffect(() => {
    if (!mf || readOnly) return undefined;
    const onKeydown = (event: KeyboardEvent) => handleCasesKeydown(mf, event);
    // MathLive leaves the caret where it was on a right-click, but the menu's
    // piece commands act at the caret: move it to the pointer first.
    const onContextMenu = (event: MouseEvent) => {
      if (!mf.selectionIsCollapsed) return;
      mf.position = mf.getOffsetFromPoint(event.clientX, event.clientY);
    };
    mf.addEventListener("keydown", onKeydown, { capture: true });
    mf.addEventListener("contextmenu", onContextMenu, { capture: true });
    return () => {
      mf.removeEventListener("keydown", onKeydown, { capture: true });
      mf.removeEventListener("contextmenu", onContextMenu, { capture: true });
    };
  }, [mf, readOnly]);
  const options: MathfieldProps["options"] =
    macros && menuItems
      ? {
          ...props.options,
          inlineShortcuts: mfOptions.inlineShortcuts,
          macros,
          menuItems,
        }
      : undefined;
  // A new ref callback each render would detach and reattach the ref,
  // setting `mf` twice per render.
  const composedRef = useMemo(() => composeRefs(ref, setMf), [ref]);
  return (
    <>
      <MathField
        {...others}
        options={options}
        ref={composedRef}
        className={classNames("small-math-field", className)}
      />
      {mf && !readOnly && <CasesToolbar mf={mf} />}
    </>
  );
};
SmallMathField.displayName = "SmallMathField";

export default SmallMathField;

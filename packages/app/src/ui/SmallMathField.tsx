import classNames from "classnames";
import React, { useEffect, useMemo, useState } from "react";
import composeRefs from "@/util/composeRefs";
import { MathField, MathfieldElement, MathfieldProps } from "./MathLive";
import * as mfOptions from "./MathLive/options";
import { casesPosition, handleCasesKeydown } from "./MathLive/cases";
import CasesToolbar, { pieceActions } from "./MathLive/CasesToolbar";

/**
 * The context menu: the piece commands, shown only with the caret in a
 * `cases`. MathField reassigns an option whenever its value's identity
 * changes, and assigning macros re-parses the field, so each option value
 * stays stable: this is built once per field.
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
  const macros = useMemo(
    () => mf && { ...mf.macros, ...mfOptions.extraMacros },
    [mf],
  );
  const menuItems = useMemo(() => mf && casesMenuItems(mf), [mf]);
  useEffect(() => {
    if (!mf) return undefined;
    const onKeydown = (event: KeyboardEvent) => handleCasesKeydown(mf, event);
    mf.addEventListener("keydown", onKeydown, { capture: true });
    return () =>
      mf.removeEventListener("keydown", onKeydown, { capture: true });
  }, [mf]);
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
      {mf && <CasesToolbar mf={mf} />}
    </>
  );
};
SmallMathField.displayName = "SmallMathField";

export default SmallMathField;

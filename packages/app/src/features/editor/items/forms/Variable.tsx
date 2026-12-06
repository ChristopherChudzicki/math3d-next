import React from "react";
import {
  MathItem,
  mathItemConfigs as configs,
  MathItemType as MIT,
} from "@math3d/mathitem-configs";
import { toLaTeX } from "@math3d/mathjs-utils";

import * as u from "@/util/styles/utils.module.css";
import classNames from "classnames";
import {
  MathAssignment,
  useOnWidgetChange,
} from "@/features/editor/items/FieldWidget";
import { useMathScope } from "@/store/scene/evaluation/useMathScope";
import {
  useMathErrors,
  useMathItemResults,
} from "@/store/scene/evaluation/mathScope";
import ItemTemplate from "@/features/editor/items/templates/ItemTemplate";
import ReadonlyMathField from "@/features/editor/items/FieldWidget/ReadonlyMathField";
import { MathItemForm } from "./interfaces";
import styles from "./Variable.module.css";

const config = configs[MIT.Variable];

const configProps = config.properties;

const errorNames = ["value"] as const;
const valueNames = ["value"] as const;

const CASES = /\\begin\{[dr]?cases\}|\\left\\\{\s*\\begin\{array\}/;

/**
 * The value as LaTeX. A NaN from a `cases` is named as "no piece matches":
 * a NaN carries no tag, so this reads the right side's text, and a chosen
 * piece that is itself NaN reads the same.
 */
const valueLatex = (value: unknown, rhs: string): string | null =>
  typeof value === "number" && Number.isNaN(value) && CASES.test(rhs)
    ? String.raw`\text{undefined: no piece matches}`
    : toLaTeX(value);

type ValueDisplayProps = {
  item: MathItem<MIT.Variable>;
  className?: string;
};
/**
 * Show the value of a Variable item if it is scalar/vector/matrix.
 *
 * This is a separate component from the Variable form itself since it could
 * update much more often.
 */
const ValueDisplay: React.FC<ValueDisplayProps> = ({ item, className }) => {
  const mathScope = useMathScope();
  const { value } = useMathItemResults(mathScope, item, valueNames);
  const latex = valueLatex(value, item.properties.value.rhs);
  if (!latex) return null;
  return <ReadonlyMathField className={className} value={latex} />;
};

const Variable: MathItemForm<MIT.Variable> = ({ item }) => {
  const onWidgetChange = useOnWidgetChange(item);
  const mathScope = useMathScope();
  const errors = useMathErrors(mathScope, item.id, errorNames);
  return (
    <ItemTemplate item={item} config={config}>
      <MathAssignment
        lhsWrapperClassName={styles.lhsWrapper}
        rhsWrapperClassName={styles.rhsWrapper}
        lhsClassName={styles.field}
        rhsClassName={styles.field}
        label={configProps.value.label}
        error={errors.value}
        name="value"
        value={item.properties.value}
        onChange={onWidgetChange}
      />
      <div className={classNames(u.dFlex, u.justifyContentEnd)}>
        <ValueDisplay item={item} className={styles.display} />
      </div>
    </ItemTemplate>
  );
};

export default Variable;

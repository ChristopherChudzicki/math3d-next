/**
 * Legacy audit, pass 4: the distinct strings in the math fields of translated
 * scenes, each with the scenes it appears in.
 */
import {
  MathItemType,
  mathItemConfigs,
  WidgetType,
} from "@math3d/mathitem-configs";
import type { MathItemPatch } from "@math3d/mathitem-configs";
import type { Parseable } from "@math3d/parser";
import { MATH_WIDGETS } from "../evaluateNext";

/** How the parser reads a string, which decides how pass 4 parses it. */
export type Role = "expr" | "lhs" | "param";

export type Occurrence = {
  itemId: string;
  type: string;
  /** The property, then the path to the string inside it: `expr.params.0`. */
  path: string;
  role: Role;
};

// A MathBoolean holding a literal shows a toggle, not a math field
// (app FieldWidget/MathBoolean.tsx).
const LITERAL_BOOLEANS = new Set(["true", "false"]);

// The editor has parameter fields only for an item's first expression
// (app RangedMathItemForm); a domain's and a color function's parameters are
// read-only.
const paramsEditedIn = (type: string) =>
  type === MathItemType.ImplicitSurface ? "lhs" : "expr";

const leaves = (
  parseable: Parseable,
  path: string,
  role: Role,
  editsParams: boolean,
): { latex: string; path: string; role: Role }[] => {
  if (typeof parseable === "string") return [{ latex: parseable, path, role }];
  switch (parseable.type) {
    case "expr":
      return [{ latex: parseable.expr, path: `${path}.expr`, role }];
    case "assignment":
      return [
        { latex: parseable.lhs, path: `${path}.lhs`, role: "lhs" },
        { latex: parseable.rhs, path: `${path}.rhs`, role: "expr" },
      ];
    case "function":
      return [
        ...(editsParams ? parseable.params : []).map((p, i) => ({
          latex: p,
          path: `${path}.params.${i}`,
          role: "param" as const,
        })),
        { latex: parseable.rhs, path: `${path}.rhs`, role: "expr" },
      ];
    default:
      return parseable.items.flatMap((item, i) =>
        leaves(item, `${path}.items.${i}`, role, false),
      );
  }
};

/** Every string a user edits in a MathLive field of `items`. */
export const mathStrings = (
  items: MathItemPatch[],
): (Occurrence & { latex: string })[] =>
  items.flatMap((item) => {
    const config = mathItemConfigs[item.type];
    const properties = item.properties as Record<string, Parseable>;
    return Object.values(config.properties)
      .filter((prop) => MATH_WIDGETS.has(prop.widget))
      .filter((prop) => properties[prop.name] != null)
      .flatMap((prop) =>
        leaves(
          properties[prop.name],
          prop.name,
          "expr",
          prop.name === paramsEditedIn(item.type),
        )
          .filter(
            (leaf) =>
              !(
                prop.widget === WidgetType.MathBoolean &&
                LITERAL_BOOLEANS.has(leaf.latex)
              ),
          )
          .map((leaf) => ({ ...leaf, itemId: item.id, type: item.type })),
      );
  });

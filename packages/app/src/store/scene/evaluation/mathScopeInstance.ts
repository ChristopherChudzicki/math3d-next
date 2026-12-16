import MathScope from "@math3d/mathscope";
import { displayName, latexParser, Parseable } from "@math3d/parser";
import { mathWithTransform } from "@math3d/custom-mathjs";
import { AppMathScope } from "@/store/scene/state/interfaces";
import { APP_OWNED_PREFIX, AXIS_HELPERS } from "./axisHelpers";

const builtins = new Set(Object.keys(mathWithTransform));
const makeMathScope = (): AppMathScope => {
  const scope = new MathScope<Parseable>({
    parse: latexParser.parse,
    builtins,
    isOverridable: (id) => id.startsWith(APP_OWNED_PREFIX),
    displayName,
  });
  scope.setExpressions(AXIS_HELPERS);
  return scope;
};

export { makeMathScope, builtins };

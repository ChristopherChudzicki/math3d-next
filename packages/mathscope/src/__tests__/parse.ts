import * as math from "mathjs";
import { getDependencies } from "@math3d/mathjs-utils";

import type { Parse } from "../interfaces";
import { MathNodeType } from "../interfaces";

/**
 * A minimal `Parse` over plain mathjs, for this package's specs. The app's
 * parser is `@math3d/parser`.
 */
const parse: Parse<string> = (expr) => {
  const mjsNode = math.parse(expr);
  const base = {
    evaluate: mjsNode.compile().evaluate,
    dependencies: getDependencies(mjsNode),
    toString: () => mjsNode.toString(),
  };
  if (math.isFunctionAssignmentNode(mjsNode)) {
    return {
      ...base,
      type: MathNodeType.FunctionAssignmentNode,
      name: mjsNode.name,
      params: mjsNode.params,
    };
  }
  if (math.isAssignmentNode(mjsNode)) {
    return { ...base, type: MathNodeType.ValueAssignment, name: mjsNode.name };
  }
  return { ...base, type: MathNodeType.Value };
};

export default parse;

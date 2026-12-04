import * as math from "mathjs";
import { getDependencies } from "@math3d/mathjs-utils";

import type { Parse } from "../interfaces";

/** A minimal `Parse` over plain mathjs, for this package's specs. */
const parse: Parse<string> = (expr) => {
  const mjsNode = math.parse(expr);
  const isDefinition =
    math.isAssignmentNode(mjsNode) || math.isFunctionAssignmentNode(mjsNode);
  return {
    evaluate: mjsNode.compile().evaluate,
    dependencies: getDependencies(mjsNode),
    ...(isDefinition && { name: mjsNode.name }),
  };
};

export default parse;

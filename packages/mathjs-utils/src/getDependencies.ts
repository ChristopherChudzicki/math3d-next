import type * as math from "mathjs";
import {
  isAssignmentNode,
  isFunctionAssignmentNode,
  isIndexNode,
  isSymbolNode,
} from "mathjs";

/**
 * Returns the symbols that are used in the given node.
 *
 * Notes:
 *  - for AssignmentNodes and FunctionAssignmentNodes, only symbols used in the
 *    right-hand side are returned, minus any parameters. That includes the
 *    name `node` itself assigns (`a = a + 1` uses `a`), but not a name
 *    assigned by a node nested inside it.
 *  - `end` inside an index (`a[end]`) is the indexed object's size, not a
 *    symbol from scope.
 */
const getDependencies = (node: math.MathNode): Set<string> => {
  const omit = new Set<string>();
  const skip = new Set<math.MathNode>();
  const dependencies = new Set<string>();
  // traverse visits a node before its children, so an IndexNode marks its
  // `end`s before they are reached.
  node.traverse((n) => {
    if (isIndexNode(n)) {
      n.dimensions.forEach((d) =>
        d.traverse((s) => {
          if (isSymbolNode(s) && s.name === "end") skip.add(s);
        }),
      );
    } else if (isAssignmentNode(n)) {
      if (n !== node) omit.add(n.name);
      // `a[1] = 5` reads `a`; `a = 5` does not.
      else if (!n.index) skip.add(n.object);
    } else if (isFunctionAssignmentNode(n)) {
      if (n !== node) omit.add(n.name);
      n.params.forEach((p) => omit.add(p));
    } else if (isSymbolNode(n) && !omit.has(n.name) && !skip.has(n)) {
      dependencies.add(n.name);
    }
  });
  return dependencies;
};

export default getDependencies;

import type { AnonAssignmentNode, AnonMathNode } from "./interfaces";
import { isAssignmentNode, stronglyConnectedComponents } from "./util";

const overridesNothing = () => false;

const NONE: ReadonlySet<never> = new Set();

const addTo = <K, V>(index: Map<K, Set<V>>, key: K, value: V): void => {
  const values = index.get(key) ?? new Set<V>();
  values.add(value);
  index.set(key, values);
};

const removeFrom = <K, V>(index: Map<K, Set<V>>, key: K, value: V): void => {
  const values = index.get(key);
  if (!values) return;
  values.delete(value);
  if (values.size === 0) index.delete(key);
};

/**
 * The dependency graph of a set of mathematical expressions.
 *
 * For example:
 * ```ts
 * import { parse } from 'mathjs'
 * const manager = new ExpressionGraphManager()
 * const a = parse('a = 2')
 * const b = parse('b = a + 1')
 * const expr1 = parse('a + b')
 * manager.addExpressions([a, b, expr1])
 * ```
 *
 * `getSuccessors` reads a node's edges from two indexes, the nodes assigning
 * each name and the nodes using it:
 *  - an assignment leads to every node that uses its name;
 *  - unshadowed assignments of one name lead to each other, a cycle, so
 *    deleting one re-evaluates the rest; a name matching
 *    `allowedDuplicateLeafRegex` that nothing uses is exempt;
 *  - an assignment leads to the same-named ones it shadows.
 *
 * An assignment for which `isOverridable` is true is *shadowed* while the
 * manager also holds a non-overridable assignment of the same name. A shadowed
 * node is never a duplicate, and its value must not reach its dependents;
 * `getEvaluationOrder` cuts its edges to enforce that.
 */
export default class ExpressionGraphManager<
  N extends AnonMathNode = AnonMathNode,
> {
  /** Names matching this may be assigned more than once while nothing uses them. */
  private readonly allowedDuplicateLeafRegex: RegExp;

  private readonly isOverridable: (node: N) => boolean;

  private assignmentsByName = new Map<string, Set<N & AnonAssignmentNode>>();

  private dependentsByName = new Map<string, Set<N>>();

  constructor(
    nodes: N[] = [],
    {
      allowedDuplicateLeafRegex = /^_/,
      isOverridable = overridesNothing,
    }: {
      allowedDuplicateLeafRegex?: RegExp;
      isOverridable?: (node: N) => boolean;
    } = {},
  ) {
    this.allowedDuplicateLeafRegex = allowedDuplicateLeafRegex;
    this.isOverridable = isOverridable;
    this.addExpressions(nodes);
  }

  addExpressions(nodes: N[]): void {
    nodes.forEach((node) => {
      if (isAssignmentNode(node)) {
        addTo(this.assignmentsByName, node.name, node);
      }
      node.dependencies.forEach((name) => {
        addTo(this.dependentsByName, name, node);
      });
    });
  }

  deleteExpressions(nodes: N[]): void {
    nodes.forEach((node) => {
      if (isAssignmentNode(node)) {
        removeFrom(this.assignmentsByName, node.name, node);
      }
      node.dependencies.forEach((name) => {
        removeFrom(this.dependentsByName, name, node);
      });
    });
  }

  isShadowed(node: N): boolean {
    if (!isAssignmentNode(node) || !this.isOverridable(node)) return false;
    const sameName = this.assignmentsByName.get(node.name) ?? [];
    return [...sameName].some((other) => !this.isOverridable(other));
  }

  /** `node`'s direct successors. See the class comment. */
  getSuccessors(node: N): ReadonlySet<N> {
    if (!isAssignmentNode(node)) return NONE;
    const dependents = this.dependentsByName.get(node.name) ?? NONE;
    if (this.isShadowed(node)) return new Set(dependents);

    const sameName = this.assignmentsByName.get(node.name) ?? NONE;
    const mayRepeat =
      this.allowedDuplicateLeafRegex.test(node.name) && dependents.size === 0;
    return new Set<N>([
      ...dependents,
      // The assignments it shadows, and its duplicates unless the name may repeat.
      ...[...sameName].filter(
        (other) => other !== node && (!mayRepeat || this.isShadowed(other)),
      ),
    ]);
  }

  /** `sources` and every node reachable from them. */
  getReachable(sources: Iterable<N>): Set<N> {
    const reached = new Set<N>();
    const pending = [...sources];
    while (pending.length > 0) {
      const node = pending.pop() as N;
      if (!reached.has(node)) {
        reached.add(node);
        pending.push(...this.getSuccessors(node));
      }
    }
    return reached;
  }

  getEvaluationOrder(sources: Iterable<N>): {
    order: N[];
    cycles: (N & AnonAssignmentNode)[][];
  } {
    const reachable = this.getReachable(sources);

    // A shadowed node's value never reaches its dependents.
    const cutSuccessors = (node: N): ReadonlySet<N> =>
      this.isShadowed(node) ? NONE : this.getSuccessors(node);

    const order: N[] = [];
    // Only assignment nodes have successors, so only they form cycles.
    const cycles: (AnonAssignmentNode & N)[][] = [];
    stronglyConnectedComponents(reachable, cutSuccessors).forEach(
      (component) => {
        const [node] = component;
        // A lone node is a cycle only if it is its own successor.
        if (component.length > 1 || cutSuccessors(node).has(node)) {
          cycles.push(component as (AnonAssignmentNode & N)[]);
        } else {
          order.push(node);
        }
      },
    );

    return { order, cycles };
  }
}

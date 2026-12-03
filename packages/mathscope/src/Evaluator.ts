import ExpressionGraphManager from "./ExpressionGraphManager";
import {
  AssignmentNode,
  Diff,
  EvaluationChange,
  EvaluationResult,
  EvaluationScope,
  MathNode,
  MathNodeType,
} from "./interfaces";
import {
  assertIsError,
  DiffingMap,
  isAssignmentNode,
  isNotNil,
  LayeredScope,
  setDifference,
  setUnion,
} from "./util";
import { EvaluationError } from "./errors";

interface EvaluatorAction {
  type: "delete" | "add";
  nodes: MathNode[];
}

export class UnmetDependencyError extends EvaluationError {
  constructor(unmetDependencyNames: string[]) {
    const sorted = [...unmetDependencyNames].sort();
    const message = `Undefined symbol${sorted.length > 1 ? "s" : ""} ${sorted.join(", ")}`;
    super(message);
  }
}

export class AssignmentError extends EvaluationError {}
export class CyclicAssignmentError extends AssignmentError {
  constructor(cycle: AssignmentNode[]) {
    // A cycle through a duplicated name holds that name more than once.
    const sorted = [...new Set(cycle.map((n) => `'${n.name}'`))].sort();
    const message =
      cycle.length === 1
        ? `Name ${cycle[0].name} cannot be defined in terms of itself.`
        : `Cyclic dependencies: ${sorted.join(", ")}`;
    super(message);
  }
}

export class DuplicateAssignmentError extends AssignmentError {
  constructor(node: AssignmentNode) {
    const message = `Name ${node.name} has been assigned multiple times.`;
    super(message);
  }
}

const makeAssignmentError = (node: AssignmentNode, cycle: AssignmentNode[]) => {
  const isDuplicate = cycle.some((c) => c.name === node.name && c !== node);
  if (isDuplicate) return new DuplicateAssignmentError(node);
  return new CyclicAssignmentError(cycle);
};

const getUnmetDependencies = (
  node: MathNode,
  scope: EvaluationScope,
  builtins: Set<string>,
): string[] => {
  const unmet = [...node.dependencies].filter(
    (dep) => !scope.has(dep) && !builtins.has(dep),
  );
  return unmet;
};

/**
 * Evaluates a collection of mathematical expressions.
 *
 * For example:
 * ```ts
 * // node implements (id: string, expr: string) => MathNode
 * const a = node("id-a", "a = 2");
 * const b = node("id-b", "b = a^2");
 * const expr1 = node("id-expr1", "a + b");
 * const expr2 = node("id-expr2", "b + c");
 * const evaluator = new Evaluator();
 * evaluator.enqueueAddExpressions([a, b, expr1, expr2]);
 * evaluator.evaluate();
 * console.log(evaluator.results)
 * // Map(3) { 'id-a' => 3, 'id-b' => 9, 'id-expr1' => 12 }
 * console.log(evaluator.errors)
 * // Map(1) { 'id-expr2' => UnmetDependencyError: Undefined symbol(s): c }
 * ```
 *
 * Calling `evaluator.evaluate()` applies any enqueued changes and returns a
 * diff of the changes.
 */
export default class Evaluator {
  private readonly builtins: Set<string>;

  results: EvaluationResult = new Map();

  scope: EvaluationScope;

  errors = new Map<string, Error>();

  private nodesById: Map<string, MathNode> = new Map();

  private changeQueue: EvaluatorAction[] = [];

  private graphManager: ExpressionGraphManager<MathNode>;

  /**
   * @param isOverridable Whether the assignment with this id yields to a
   * same-named one that isn't overridable, as builtins do.
   */
  constructor(
    builtins: Set<string> = new Set(),
    isOverridable: (id: string) => boolean = () => false,
  ) {
    this.scope = new Map();
    this.builtins = builtins;
    this.graphManager = new ExpressionGraphManager<MathNode>([], {
      isOverridable: (node) => isOverridable(node.id),
    });
  }

  private updateAssignmentErrors(
    errors: DiffingMap<string, Error>,
    cycles: AssignmentNode[][],
  ): void {
    const currentErrors = new Map(
      cycles.flatMap((cycle) =>
        cycle.map((node) => [node.id, makeAssignmentError(node, cycle)]),
      ),
    );
    currentErrors.forEach((error, key) => {
      // Each call builds new error objects; writing one whose message is
      // already there would report an unchanged error as updated.
      if (this.errors.get(key)?.message !== error.message) {
        errors.set(key, error);
      }
    });
  }

  enqueueAddExpressions(nodes: MathNode[]): void {
    nodes.forEach((node) => {
      const { id } = node;
      if (this.nodesById.has(id)) {
        throw new Error(`node id "${id}" is already in use.`);
      }
      this.nodesById.set(id, node);
    });
    const action: EvaluatorAction = {
      type: "add",
      nodes,
    };
    this.changeQueue.push(action);
  }

  enqueueDeleteExpressions(ids: string[]): void {
    const nodes: MathNode[] = ids
      .map((id) => this.nodesById.get(id))
      .filter(isNotNil);
    ids.forEach((id) => {
      this.nodesById.delete(id);
    });
    const action: EvaluatorAction = { type: "delete", nodes };
    this.changeQueue.push(action);
  }

  /**
   * Apply changes in the changeQueue to the graphManager and return info about
   * the affected nodes.
   */
  private applyChanges(): Diff<MathNode> {
    const deleted = new Set<MathNode>();
    const added = new Set<MathNode>();
    this.changeQueue.forEach(({ type, nodes }) => {
      if (type === "add") {
        nodes.forEach((n) => added.add(n));
        this.graphManager.addExpressions(nodes);
      } else if (type === "delete") {
        nodes.forEach((n) => deleted.add(n));
        this.graphManager.deleteExpressions(nodes);
      }
    });
    this.changeQueue = [];
    return {
      added,
      deleted,
      updated: new Set(),
      touched: setUnion(added, deleted),
    };
  }

  /**
   * Updates `results` and `errors` properties with enqueued changes to the
   * expression graph.
   * - Only re-evaluates the affected subgraph: the changed expressions and
   *   every expression that depends on one, so a function value may capture
   *   the scope values it reads when evaluated.
   * - Returns a diff indicating changes.
   */
  evaluate(): EvaluationChange {
    const results = new DiffingMap(this.results);
    const errors = new DiffingMap(this.errors);

    const willDelete = this.changeQueue
      .filter((a) => a.type === "delete")
      .flatMap((a) => a.nodes);
    // Before applyChanges: a node's edges are read from what the manager
    // holds, so the deleted nodes must still be in it.
    const nodesAffectedByDelete = this.graphManager.getReachable(willDelete);
    nodesAffectedByDelete.forEach((node) => {
      results.delete(node.id);
      errors.delete(node.id);
      if (isAssignmentNode(node) && !this.graphManager.isShadowed(node)) {
        this.scope.delete(node.name);
      }
    });

    const changes = this.applyChanges();
    const affected = setUnion(
      setDifference(nodesAffectedByDelete, changes.deleted),
      changes.added,
    );
    const { order, cycles } = this.graphManager.getEvaluationOrder(affected);

    this.updateAssignmentErrors(errors, cycles);

    cycles.flat().forEach((node) => {
      const exprId = node.id;
      results.delete(exprId);
      this.scope.delete(node.name);
    });

    order.forEach((node) => {
      const { evaluate } = node;
      const exprId = node.id;
      if (this.graphManager.isShadowed(node)) {
        results.delete(exprId);
        errors.delete(exprId);
        return;
      }
      try {
        if (isAssignmentNode(node)) {
          const unmet = getUnmetDependencies(node, this.scope, this.builtins);
          if (unmet.length > 0) {
            throw new UnmetDependencyError(unmet);
          }
        }
        // mathjs runs an assignment inside an expression, as in `f(t = 0)`,
        // against the scope it's given; the layer keeps it local.
        const evaluated = evaluate(new LayeredScope(this.scope));
        results.set(exprId, evaluated);
        errors.delete(exprId);
        if (
          node.type === MathNodeType.FunctionAssignmentNode ||
          node.type === MathNodeType.ValueAssignment
        ) {
          this.scope.set(node.name, evaluated);
        }
      } catch (error) {
        assertIsError(error);
        results.delete(exprId);
        if (isAssignmentNode(node)) {
          this.scope.delete(node.name);
        }
        errors.set(exprId, error);
      }
    });

    return {
      results: results.getDiff(),
      errors: errors.getDiff(),
    };
  }
}

import ExpressionGraphManager from "./ExpressionGraphManager";
import {
  AssignmentNode,
  Diff,
  EvaluationChange,
  EvaluationResult,
  EvaluationScope,
  MathNode,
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

/** How a name is written in an error's `displayMessage`. */
type DisplayName = (name: string) => string;

const asIs: DisplayName = (name) => name;

export class UnmetDependencyError extends EvaluationError {
  constructor(unmetDependencyNames: string[], displayName = asIs) {
    const sorted = [...unmetDependencyNames].sort();
    const text = (show: DisplayName) =>
      `Undefined symbol${sorted.length > 1 ? "s" : ""} ${sorted.map(show).join(", ")}`;
    super(text(asIs), text(displayName));
  }
}

export class AssignmentError extends EvaluationError {}
export class CyclicAssignmentError extends AssignmentError {
  constructor(cycle: AssignmentNode[], displayName = asIs) {
    // A cycle through a duplicated name holds that name more than once.
    // Sorted quoted, as `message` lists them: `'x$y'` before `'x'`.
    const sorted = [...new Set(cycle.map((n) => `'${n.name}'`))]
      .sort()
      .map((quoted) => quoted.slice(1, -1));
    const text = (show: DisplayName) =>
      cycle.length === 1
        ? `Name ${show(cycle[0].name)} cannot be defined in terms of itself.`
        : `Cyclic dependencies: ${sorted.map((n) => `'${show(n)}'`).join(", ")}`;
    super(text(asIs), text(displayName));
  }
}

export class DuplicateAssignmentError extends AssignmentError {
  constructor(node: AssignmentNode, displayName = asIs) {
    const text = (show: DisplayName) =>
      `Name ${show(node.name)} has been assigned multiple times.`;
    super(text(asIs), text(displayName));
  }
}

const makeAssignmentError = (
  node: AssignmentNode,
  cycle: AssignmentNode[],
  displayName: DisplayName,
) => {
  const isDuplicate = cycle.some((c) => c.name === node.name && c !== node);
  if (isDuplicate) return new DuplicateAssignmentError(node, displayName);
  return new CyclicAssignmentError(cycle, displayName);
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

const updateAssignmentErrors = (
  errors: DiffingMap<string, Error>,
  cycles: AssignmentNode[][],
  displayName: DisplayName,
): void => {
  const currentErrors = new Map(
    cycles.flatMap((cycle) =>
      cycle.map((node) => [
        node.id,
        makeAssignmentError(node, cycle, displayName),
      ]),
    ),
  );
  currentErrors.forEach((error, key) => {
    // DiffingMap compares by identity, so rewriting an equal-message error
    // would report it as updated.
    if (errors.get(key)?.message !== error.message) {
      errors.set(key, error);
    }
  });
};

/**
 * Evaluates a collection of mathematical expressions.
 *
 * Calling `evaluator.evaluate()` applies any enqueued changes and returns a
 * diff of the changes.
 */
export default class Evaluator {
  private readonly builtins: Set<string>;

  private readonly displayName: DisplayName;

  results: EvaluationResult = new Map();

  scope: EvaluationScope;

  errors = new Map<string, Error>();

  private nodesById: Map<string, MathNode> = new Map();

  private changeQueue: EvaluatorAction[] = [];

  private graphManager: ExpressionGraphManager<MathNode>;

  /**
   * @param isOverridable Whether the assignment with this id yields to a
   * same-named one that isn't overridable, as builtins do.
   * @param displayName How a name is written in the `displayMessage` of
   * this class's errors.
   */
  constructor(
    builtins: Set<string> = new Set(),
    isOverridable: (id: string) => boolean = () => false,
    displayName: DisplayName = asIs,
  ) {
    this.scope = new Map();
    this.builtins = builtins;
    this.displayName = displayName;
    this.graphManager = new ExpressionGraphManager<MathNode>([], {
      isOverridable: (node) => isOverridable(node.id),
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
    // Before applyChanges: edges are read from what the manager holds, and the
    // deletes change them.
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

    updateAssignmentErrors(errors, cycles, this.displayName);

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
        const unmet = getUnmetDependencies(node, this.scope, this.builtins);
        if (unmet.length > 0) {
          throw (
            node.unmetError?.(unmet) ??
            new UnmetDependencyError(unmet, this.displayName)
          );
        }
        // `evaluate` may write to the scope it is given, as mathjs does for a
        // function defined inside an expression; the layer keeps that local.
        const evaluated = evaluate(new LayeredScope(this.scope));
        results.set(exprId, evaluated);
        errors.delete(exprId);
        if (isAssignmentNode(node)) {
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

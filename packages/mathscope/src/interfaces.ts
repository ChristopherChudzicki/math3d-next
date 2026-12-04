/** A Map-like scope: mathjs reads and writes it, and its `isMap` checks these four methods. */
interface Scope {
  get(key: string): unknown;
  has(key: string): boolean;
  set(key: string, value: unknown): Scope;
  keys(): IterableIterator<string>;
}

type Evaluate = (scope?: Scope) => unknown;
interface MathNode {
  id: string;
  /** The name this node defines. A node without one defines nothing. */
  name?: string;
  evaluate: Evaluate;
  /** The names `evaluate` reads from scope. */
  dependencies: Set<string>;
  /**
   * Builds the error recorded when `names`, some of `dependencies`, are
   * undefined, in place of `UnmetDependencyError`. Lets a node made of parts
   * put each name's error on its part.
   */
  unmetError?: (names: string[]) => Error;
}

type AnonMathNode = Omit<MathNode, "id">;

type AssignmentNode = MathNode & { name: string };

export type AnonAssignmentNode = Omit<AssignmentNode, "id">;

type Parse<P> = (parseable: P) => AnonMathNode;

type EvaluationScope = Map<string, unknown>;

type EvaluationResult = Map<string, unknown>;

interface Diff<T> {
  added: Set<T>;
  updated: Set<T>;
  deleted: Set<T>;
  touched: Set<T>;
}

export interface FullDiff<T> extends Diff<T> {
  unchanged: Set<T>;
}

export interface EvaluationChange {
  results: Diff<string>;
  errors: Diff<string>;
}

export type {
  AnonMathNode,
  AssignmentNode,
  Diff,
  EvaluationResult,
  EvaluationScope,
  MathNode,
  Parse,
  Scope,
};

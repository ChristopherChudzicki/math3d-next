export type DirectedEdge<T> = {
  from: T;
  to: T;
};

export default class DirectedGraph<T> {
  private successors: Map<T, Set<T>>;

  private predecessors: Map<T, Set<T>>;

  constructor(nodes: T[], edges: DirectedEdge<T>[]) {
    this.successors = new Map();
    this.predecessors = new Map();

    nodes.forEach((node) => this.addNode(node));
    edges.forEach((e) => this.addEdge(e.from, e.to));
  }

  hasNode(node: T): boolean {
    const p = this.predecessors.has(node);
    const s = this.successors.has(node);
    if (p && s) return true;
    if (!p && !s) return false;
    throw new Error("Unexpected: Inconsistent node record");
  }

  private assertNodeExists(node: T): void {
    if (this.hasNode(node)) return;
    throw new Error("Graph does not contain specified node.");
  }

  addNode(node: T): void {
    if (!this.successors.has(node)) {
      this.successors.set(node, new Set());
    }
    if (!this.predecessors.has(node)) {
      this.predecessors.set(node, new Set());
    }
  }

  addEdge(from: T, to: T): void {
    if (!this.hasNode(from)) {
      throw new Error('Cannot add edge; "from" node does not exist');
    }
    if (!this.hasNode(to)) {
      throw new Error('Cannot add edge; "to" node does not exist');
    }
    this.successors.get(from)?.add(to);
    this.predecessors.get(to)?.add(from);
  }

  hasEdge(from: T, to: T): boolean {
    const s = this.successors.get(from)?.has(to);
    const p = this.predecessors.get(to)?.has(from);
    if (s && p) return true;
    if (!s && !p) return false;
    throw new Error("Unexpected: Inconsistent edge record");
  }

  deleteEdge(from: T, to: T): void {
    if (!this.hasEdge(from, to)) {
      throw new Error("Specified edge does not exist; it cannot be deleted.");
    }
    this.successors.get(from)?.delete(to);
    this.predecessors.get(to)?.delete(from);
  }

  deleteNode(node: T) {
    this.assertNodeExists(node);
    this.getSuccessors(node).forEach((to) => {
      this.deleteEdge(node, to);
    });
    this.getPredecessors(node).forEach((from) => {
      this.deleteEdge(from, node);
    });
    this.successors.delete(node);
    this.predecessors.delete(node);
  }

  getSuccessors(node: T): Set<T> {
    this.assertNodeExists(node);
    const successors = this.successors.get(node);
    if (successors) return successors;
    throw new Error("Unreachable.");
  }

  getPredecessors(node: T): Set<T> {
    this.assertNodeExists(node);
    const predecessors = this.predecessors.get(node);
    if (predecessors) return predecessors;
    throw new Error("Unreachable.");
  }

  isLeaf(node: T): boolean {
    return this.getSuccessors(node).size === 0;
  }

  /** `sources` and every node reachable from them. */
  getReachable(sources: Iterable<T>): Set<T> {
    const reached = new Set<T>();
    const pending = [...sources];
    while (pending.length > 0) {
      const node = pending.pop() as T;
      if (!reached.has(node)) {
        reached.add(node);
        pending.push(...this.getSuccessors(node));
      }
    }
    return reached;
  }
}

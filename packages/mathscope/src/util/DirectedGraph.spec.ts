import { describe, it, expect } from "vitest";
import DirectedGraph from "./DirectedGraph";

const node = (id: string) => ({ id });
const edge = <T>(from: T, to: T) => ({ from, to });

describe("DirectedGraph", () => {
  /**
   * Graph 1:
   *
   *  a --> b --> c   e
   *        \
   *         \--> d -\
   *               \<-
   *
   */
  describe("#getSuccessors", () => {
    it("retrieves successor nodes", () => {
      const nodes = [..."abcde"].map(node);
      const [a, b, c, d, e] = nodes;
      const edges = [edge(a, b), edge(b, c), edge(b, d), edge(d, d)];
      const graph = new DirectedGraph(nodes, edges);

      expect(nodes.every((n) => !!n)).toBe(true);
      expect(graph.getSuccessors(a)).toStrictEqual(new Set([b]));
      expect(graph.getSuccessors(b)).toStrictEqual(new Set([c, d]));
      expect(graph.getSuccessors(c)).toStrictEqual(new Set([]));
      expect(graph.getSuccessors(d)).toStrictEqual(new Set([d]));
      expect(graph.getSuccessors(e)).toStrictEqual(new Set([]));
    });
  });

  describe("#getPredecessors", () => {
    it("retrieves predecessor nodes", () => {
      const nodes = [..."abcde"].map(node);
      const [a, b, c, d, e] = nodes;
      const edges = [edge(a, b), edge(b, c), edge(b, d), edge(d, d)];
      const graph = new DirectedGraph(nodes, edges);

      expect(nodes.every((n) => !!n)).toBe(true);
      expect(graph.getPredecessors(a)).toStrictEqual(new Set());
      expect(graph.getPredecessors(b)).toStrictEqual(new Set([a]));
      expect(graph.getPredecessors(c)).toStrictEqual(new Set([b]));
      expect(graph.getPredecessors(d)).toStrictEqual(new Set([d, b]));
      expect(graph.getPredecessors(e)).toStrictEqual(new Set([]));
    });
  });

  describe("#addEdge", () => {
    it("updates the graph with new edge", () => {
      const nodes = [..."abcde"].map(node);
      const [a, b, c, d] = nodes;
      const edges = [edge(a, b), edge(b, c), edge(b, d), edge(d, d)];
      const graph = new DirectedGraph(nodes, edges);

      expect(nodes.every((n) => !!n)).toBe(true);

      graph.addEdge(d, b);
      expect(graph).toStrictEqual(
        new DirectedGraph(nodes, [...edges, edge(d, b)]),
      );
    });

    it("throws an error if the graph does not contain 'from' node", () => {
      const graph = new DirectedGraph<string>([], []);
      expect(() => graph.addEdge("a", "b")).toThrow(
        /Cannot add edge; "from" node does not exist/,
      );
    });

    it("throws an error if the graph does not contain 'to' node", () => {
      const graph = new DirectedGraph<string>(["a"], []);
      expect(() => graph.addEdge("a", "b")).toThrow(
        /Cannot add edge; "to" node does not exist/,
      );
    });
  });

  describe("#deleteEdge", () => {
    it("updates the graph with removed edge", () => {
      const nodes = [..."abcde"].map(node);
      const [a, b, c, d] = nodes;
      const edges = [edge(a, b), edge(b, c), edge(b, d), edge(d, d)];
      const graph = new DirectedGraph(nodes, edges);

      expect(nodes.every((n) => !!n)).toBe(true);
      graph.deleteEdge(b, d);
      expect(graph).toStrictEqual(
        new DirectedGraph(nodes, [edge(a, b), edge(b, c), edge(d, d)]),
      );
    });

    it("throws an error if the edge does not exist", () => {
      const graph = new DirectedGraph<string>([], []);
      expect(() => graph.deleteEdge("a", "b")).toThrow(
        /Specified edge does not exist/,
      );
    });
  });

  describe("#eleteNode", () => {
    it("updates the graph with removed edge", () => {
      const nodes = [..."abcde"].map(node);
      const [a, b, c, d, e] = nodes;
      const edges = [
        edge(a, b),
        edge(a, d),
        edge(b, c),
        edge(b, d),
        edge(d, d),
      ];
      const graph = new DirectedGraph(nodes, edges);

      graph.deleteNode(b);
      expect(graph).toStrictEqual(
        new DirectedGraph([a, c, d, e], [edge(a, d), edge(d, d)]),
      );
    });

    it("throws an error if the edge does not exist", () => {
      const graph = new DirectedGraph<string>([], []);
      expect(() => graph.deleteEdge("a", "b")).toThrow(
        /Specified edge does not exist/,
      );
    });
  });

  describe("#hasNode", () => {
    it("returns true [false] if graph has [does not have] node", () => {
      const graph = new DirectedGraph<string>(["a"], []);
      expect(graph.hasNode("a")).toBe(true);
      expect(graph.hasNode("b")).toBe(false);
    });
  });

  describe("#hasEdge", () => {
    it("returns true [false] if graph has [does not have] node", () => {
      const [a, b] = [node("a"), node("b")];
      const c = node("c");
      const graph = new DirectedGraph([a, b], [edge(a, b)]);
      expect(graph.hasEdge(a, b)).toBe(true);
      expect(graph.hasEdge(b, a)).toBe(false);
      expect(graph.hasEdge(a, c)).toBe(false);
      expect(graph.hasEdge(c, a)).toBe(false);
    });
  });

  /**
   * Graph 2: all edges are downward
   *
   *      a ->-\
   *      \     |
   *       \    b    c
   *        \  /  \ / \
   *         d    e    f
   *        /     \
   *       g      h
   *      /
   *     i
   */
  const makeGraph2 = () => {
    const nodes = [..."abcdefghi"].map(node);
    const [a, b, c, d, e, f, g, h, i] = nodes;
    const edges = [
      edge(a, b),
      edge(a, d),
      edge(b, d),
      edge(b, e),
      edge(c, e),
      edge(c, f),
      edge(d, g),
      edge(e, h),
      edge(g, i),
    ];
    expect(nodes.every((n) => !!n)).toBe(true);
    const graph = new DirectedGraph(nodes, edges);
    return { nodes, graph };
  };

  describe("#getReachable", () => {
    it("returns the given nodes and everything reachable from them", () => {
      const { graph, nodes } = makeGraph2();
      const [, b, c, d, e, f, g, h, i] = nodes;

      expect(graph.getReachable([b])).toStrictEqual(
        new Set([b, d, e, g, h, i]),
      );
      expect(graph.getReachable([c, g])).toStrictEqual(
        new Set([c, e, f, g, h, i]),
      );
    });

    it("terminates when the graph has cycles", () => {
      const [a, b, c] = [..."abc"].map(node);
      const graph = new DirectedGraph([a, b, c], [edge(a, b), edge(b, a)]);

      expect(graph.getReachable([a])).toStrictEqual(new Set([a, b]));
    });
  });
});

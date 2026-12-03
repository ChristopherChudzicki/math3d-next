import { describe, it, expect } from "vitest";
import * as math from "mathjs";

import { SimplerMathJsParser } from "./adapter";
import ExpressionGraphManager from "./ExpressionGraphManager";
import type { AnonMathNode } from "./interfaces";

const { parse } = new SimplerMathJsParser(math);

/** Each node's successors, for the nodes that have any. */
const successorsOf = <N extends AnonMathNode>(
  manager: ExpressionGraphManager<N>,
  nodes: N[],
) =>
  new Map(
    nodes
      .map((node) => [node, new Set(manager.getSuccessors(node))] as const)
      .filter(([, successors]) => successors.size > 0),
  );

/** Every node in a cycle that `manager` reports. */
const cycleNodes = <N extends AnonMathNode>(
  manager: ExpressionGraphManager<N>,
  nodes: N[],
) => new Set(manager.getEvaluationOrder(nodes).cycles.flat());

describe("ExpressionGraphManager", () => {
  /**
   * ```
   * /----->--------\
   * a ----> b ----> c ----> x1
   * \      \     \---->----/
   *  \      \------->-----/
   *   \----------->------/
   * ```
   */
  const getExpressions1 = () => {
    const expressions = [
      parse("a = 2"),
      parse("b = 2*a"),
      parse("c = 2*b + a"),
      parse("a + b + c"),
    ];
    const [a, b, c, x1] = expressions;
    return { a, b, c, x1 };
  };

  describe("edges", () => {
    it("leads from each assignment to the nodes that use its name", () => {
      const { a, b, c, x1 } = getExpressions1();
      const expressions = [a, b, c, x1];

      const manager = new ExpressionGraphManager();
      manager.addExpressions(expressions);

      expect(successorsOf(manager, expressions)).toStrictEqual(
        new Map([
          [a, new Set([b, c, x1])],
          [b, new Set([c, x1])],
          [c, new Set([x1])],
        ]),
      );
    });

    it("drops a deleted node's edges", () => {
      const { a, b, c, x1 } = getExpressions1();

      const manager = new ExpressionGraphManager([a, b, c, x1]);
      manager.deleteExpressions([b]);

      expect(successorsOf(manager, [a, c, x1])).toStrictEqual(
        new Map([
          [a, new Set([c, x1])],
          [c, new Set([x1])],
        ]),
      );
    });

    it("leads from each duplicate assignment to the others", () => {
      const a1 = parse("a = 2");
      const a2 = parse("a = 2 + b");
      const b1 = parse("b = 1");
      const b2 = parse("b = 2");
      const x1 = parse("x = a + b");
      const expressions = [a1, a2, b1, b2, x1];

      const manager = new ExpressionGraphManager(expressions);

      expect(successorsOf(manager, expressions)).toStrictEqual(
        new Map([
          [a1, new Set([x1, a2])],
          [a2, new Set([x1, a1])],
          [b1, new Set([x1, a2, b2])],
          [b2, new Set([x1, a2, b1])],
        ]),
      );
    });

    it("leads from an overriding assignment to the one it shadows, which has no successors", () => {
      const app = parse("k = 1");
      const user = parse("k = 2");
      const use = parse("k + 1");
      const expressions = [app, user, use];
      const manager = new ExpressionGraphManager(expressions, {
        isOverridable: (node) => node === app,
      });

      expect(successorsOf(manager, expressions)).toStrictEqual(
        new Map([[user, new Set([use, app])]]),
      );
    });

    it("stops linking duplicates once only one is left", () => {
      const a1 = parse("a = 1");
      const a2 = parse("a = 2");
      const manager = new ExpressionGraphManager([a1, a2]);

      manager.deleteExpressions([a2]);

      expect(successorsOf(manager, [a1])).toStrictEqual(new Map());
    });
  });

  describe("repeated names", () => {
    it.each([
      {
        regex: undefined,
        expectedDuplicateNames: ["g1", "g2"] as const,
      },
      {
        regex: /gg/,
        expectedDuplicateNames: ["f1", "f2"] as const,
      },
    ])(
      "allows matching names to repeat while unused",
      ({ regex, expectedDuplicateNames }) => {
        const f1 = parse("_f(x)=1");
        const f2 = parse("_f(x)=2");
        const g1 = parse("gg(x)=1");
        const g2 = parse("gg(x)=2");
        const nodes = { f1, f2, g1, g2 };
        const expressions = [f1, f2, g1, g2];

        const manager = new ExpressionGraphManager(expressions, {
          allowedDuplicateLeafRegex: regex,
        });
        expect(cycleNodes(manager, expressions)).toStrictEqual(
          new Set(expectedDuplicateNames.map((id) => nodes[id])),
        );
      },
    );

    it("makes a matching name's definitions duplicates once something uses it", () => {
      const f1 = parse("_f(x)=x");
      const f2 = parse("_f(x)=x");
      const a = parse("_f(5)");
      const expressions = [f1, f2, a];
      const manager = new ExpressionGraphManager(expressions);
      expect(cycleNodes(manager, expressions)).toStrictEqual(new Set([f1, f2]));
    });

    it("leads from an overriding assignment to the one it shadows even when the name may repeat", () => {
      const app = parse("_k = 1");
      const user = parse("_k = 2");
      const manager = new ExpressionGraphManager([app, user], {
        isOverridable: (node) => node === app,
      });
      expect(successorsOf(manager, [app, user])).toStrictEqual(
        new Map([[user, new Set([app])]]),
      );
    });
  });

  /**
   * ```
   *       a     b
   *      /\\  /  \
   *     /  \c    d         x
   *    /  / \\     \       |
   *     e    f     g      y     z
   *    |   /
   *     h
   * ```
   */
  const getExpressions2 = () => {
    const a = parse("a = 2");
    const b = parse("b(x) = x^2");
    const c = parse("c(y) = a + b(y)");
    const d = parse("d = b(2)");
    const e = parse("e = a + c(1)");
    const f = parse("f = c(a)");
    const g = parse("d + 1");
    const h = parse("e + f");
    const x = parse("x = 2");
    const y = parse("y = x^2");
    const z = parse("sin(omega)");
    return { a, b, c, d, e, f, g, h, x, y, z };
  };

  /** `order` holds exactly `members`, each after the members it depends on. */
  const expectValidOrder = <N extends AnonMathNode>(
    manager: ExpressionGraphManager<N>,
    order: N[],
    members: N[],
  ) => {
    expect(order).toHaveLength(members.length);
    expect(new Set(order)).toStrictEqual(new Set(members));
    order.forEach((node, index) => {
      manager.getSuccessors(node).forEach((successor) => {
        if (!order.includes(successor)) return;
        expect(order.indexOf(successor)).toBeGreaterThan(index);
      });
    });
  };

  const asSets = <N>(cycles: N[][]) => cycles.map((cycle) => new Set(cycle));

  describe("#getEvaluationOrder", () => {
    it("returns a valid evaluation order", () => {
      const { a, b, c, d, e, f, g, h, x, y, z } = getExpressions2();
      const expressions = [a, b, c, d, e, f, g, h, x, y, z];
      const expressionGraphManager = new ExpressionGraphManager(expressions);

      const { order, cycles } =
        expressionGraphManager.getEvaluationOrder(expressions);
      expectValidOrder(expressionGraphManager, order, expressions);
      expect(cycles).toStrictEqual([]);
    });

    it("omits cycles, but includes cycle predecessor/successors", () => {
      const a = parse("a = 1");
      const b = parse("b = a + 1");
      const c = parse("c = b + d");
      const d = parse("d = b + c");
      const x = parse("x = c^2");
      const y = parse("y = x^2");
      const z = parse("z = c^2");
      const expressions = [a, b, c, d, x, y, z];

      const expressionGraphManager = new ExpressionGraphManager(expressions);
      const { order, cycles } =
        expressionGraphManager.getEvaluationOrder(expressions);

      /**
       * x and y will error during evaluation since their dependencies are not
       * met, but that's ok.
       */
      expectValidOrder(expressionGraphManager, order, [a, b, x, y, z]);
      expect(asSets(cycles)).toStrictEqual([new Set([c, d])]);
    });

    it("includes duplicates as cycles", () => {
      const a = parse("a = 1");
      const b = parse("b = a + 1");
      const c1 = parse("c = b + 1");
      const c2 = parse("c = b + 2");
      const x = parse("x = b^2");
      const y1 = parse("_f(x) = x^2");
      const y2 = parse("_f(x) = x^3");
      const z = parse("z = c^2");
      const expressions = [a, b, c1, c2, x, y1, y2, z];

      const manager = new ExpressionGraphManager(expressions);
      const { order, cycles } = manager.getEvaluationOrder(expressions);

      expectValidOrder(manager, order, [a, b, x, y1, y2, z]);
      expect(asSets(cycles)).toStrictEqual([new Set([c1, c2])]);
    });

    it("treats a node that depends on itself as a cycle", () => {
      const a = parse("a = a + 1");
      const b = parse("b = a + 1");
      const manager = new ExpressionGraphManager([a, b]);

      const { order, cycles } = manager.getEvaluationOrder([a, b]);

      expect(order).toStrictEqual([b]);
      expect(cycles).toStrictEqual([[a]]);
    });

    it("orders only the given nodes and what they reach", () => {
      const { a, b, c, d, e, f, g, h, x, y, z } = getExpressions2();
      const expressions = [a, b, c, d, e, f, g, h, x, y, z];
      const expressionGraphManager = new ExpressionGraphManager(expressions);

      const { order, cycles } = expressionGraphManager.getEvaluationOrder([
        c,
        x,
      ]);
      expectValidOrder(expressionGraphManager, order, [c, e, f, h, x, y]);
      expect(cycles).toStrictEqual([]);
    });

    it("includes only the reachable cycles", () => {
      const a = parse("a = b + 1");
      const b = parse("b = a + 1");
      const c1 = parse("c = 1");
      const c2 = parse("c = 2");
      const x = parse("x = 2");
      const y = parse("y = x^2");
      const z = parse("z = y^2");
      const expressions = [a, b, c1, c2, x, y, z];
      const manager = new ExpressionGraphManager(expressions);

      const { order, cycles } = manager.getEvaluationOrder([y, a]);
      expectValidOrder(manager, order, [y, z]);
      expect(asSets(cycles)).toStrictEqual([new Set([a, b])]);
    });
  });
});

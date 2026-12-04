import { describe, it, expect, vi } from "vitest";
import * as math from "mathjs";
import parse from "./__tests__/parse";
import Evaluator, {
  CyclicAssignmentError,
  DuplicateAssignmentError,
  UnmetDependencyError,
} from "./Evaluator";
import { MathNode } from "./interfaces";
import { assertIsAssignmentNode } from "./util";

const node = (id: string, parseable: string): MathNode => {
  return { ...parse(parseable), id };
};

const asMap = (obj: Record<string, unknown>) => new Map(Object.entries(obj));

describe("Evaluator", () => {
  describe("#evaluate()", () => {
    it("evaluates the given nodes, exposing result on Evaluator.result", () => {
      const a = node("id-a", "a = b^2");
      const b = node("id-b", "b = 2");
      const expr1 = node("id-expr1", "a + b");
      const evaluator = new Evaluator();
      evaluator.enqueueAddExpressions([a, b, expr1]);
      evaluator.evaluate();
      expect(evaluator.results).toStrictEqual(
        asMap({
          "id-a": 4,
          "id-b": 2,
          "id-expr1": 6,
        }),
      );
    });

    it("records every undefined name an expression uses", () => {
      const a = node("id-a", "a = 2");
      const b = node("id-b", "b = a^2");
      const c = node("id-c", "c = b + x");
      const expr1 = node("id-expr1", "b + c + x");
      const evaluator = new Evaluator();
      evaluator.enqueueAddExpressions([a, b, c, expr1]);
      evaluator.evaluate();
      expect(evaluator.results).toStrictEqual(
        asMap({
          "id-a": 2,
          "id-b": 4,
        }),
      );
      expect(evaluator.errors).toStrictEqual(
        asMap({
          "id-c": new UnmetDependencyError(["x"]),
          "id-expr1": new UnmetDependencyError(["c", "x"]),
        }),
      );
    });

    it("records every undefined name a function's body uses", () => {
      const f = node("id-f", "f(x, y) = a + b + x + y");
      const evaluator = new Evaluator();
      evaluator.enqueueAddExpressions([f]);
      const diff = evaluator.evaluate();
      expect(evaluator.results).toStrictEqual(asMap({}));

      expect(evaluator.errors).toStrictEqual(
        asMap({
          "id-f": new UnmetDependencyError(["a", "b"]),
        }),
      );
      expect(diff.errors).toStrictEqual({
        added: new Set(["id-f"]),
        updated: new Set(),
        deleted: new Set(),
        touched: new Set(["id-f"]),
      });
    });

    it("does not count a builtin as undefined", () => {
      const evaluator = new Evaluator(new Set(["sqrt"]));
      evaluator.enqueueAddExpressions([node("id-expr", "sqrt(4) + cbrt(8)")]);
      evaluator.evaluate();

      expect(evaluator.errors.get("id-expr")).toStrictEqual(
        new UnmetDependencyError(["cbrt"]),
      );
    });

    it("records a node's own unmetError, and does not evaluate the node", () => {
      const error = new Error("mine");
      const expr = { ...node("id-expr", "a + b + 1"), unmetError: vi.fn() };
      expr.unmetError.mockReturnValue(error);
      const evaluate = vi.spyOn(expr, "evaluate");
      const evaluator = new Evaluator();
      evaluator.enqueueAddExpressions([expr, node("id-a", "a = 1")]);
      evaluator.evaluate();

      expect(expr.unmetError).toHaveBeenCalledWith(["b"]);
      expect(evaluator.errors.get("id-expr")).toBe(error);
      expect(evaluate).not.toHaveBeenCalled();
    });

    it("records duplicate assignment errors", () => {
      const x1 = node("id-x1", "x = 1");
      const x2 = node("id-x2", "x = 1");
      assertIsAssignmentNode(x1);
      assertIsAssignmentNode(x2);

      const evaluator = new Evaluator();
      evaluator.enqueueAddExpressions([x1, x2]);
      const diff = evaluator.evaluate();
      expect(evaluator.results).toStrictEqual(asMap({}));
      expect(evaluator.errors).toStrictEqual(
        asMap({
          "id-x1": new DuplicateAssignmentError(x1),
          "id-x2": new DuplicateAssignmentError(x2),
        }),
      );
      expect(diff.errors).toStrictEqual({
        added: new Set(["id-x1", "id-x2"]),
        updated: new Set(),
        deleted: new Set(),
        touched: new Set(["id-x1", "id-x2"]),
      });
    });

    it("removes old assignment from results when duplicate assignments occur", () => {
      const x1 = node("id-x1", "x = 1");
      const x2 = node("id-x2", "x = 1");
      const y = node("id-y", "x + 1");
      assertIsAssignmentNode(x1);
      assertIsAssignmentNode(x2);
      const evaluator = new Evaluator();
      evaluator.enqueueAddExpressions([x1, y]);
      evaluator.evaluate();

      expect(evaluator.results).toStrictEqual(
        asMap({
          "id-x1": 1,
          "id-y": 2,
        }),
      );
      expect(evaluator.errors).toStrictEqual(asMap({}));

      evaluator.enqueueAddExpressions([x2]);
      evaluator.evaluate();

      expect(evaluator.results).toStrictEqual(asMap({}));
      expect(evaluator.errors).toStrictEqual(
        asMap({
          "id-x1": new DuplicateAssignmentError(x1),
          "id-x2": new DuplicateAssignmentError(x2),
          "id-y": new UnmetDependencyError(["x"]),
        }),
      );
    });

    it("removes old values from scope when assignments have unmet deps", () => {
      const x1a = node("id-x", "x = 1");
      const x1b = node("id-x", "x = 1 + z");
      const y = node("id-y", "x + 1");
      const evaluator = new Evaluator();
      evaluator.enqueueAddExpressions([x1a, y]);
      evaluator.evaluate();

      expect(evaluator.results).toStrictEqual(
        asMap({
          "id-x": 1,
          "id-y": 2,
        }),
      );
      expect(evaluator.errors).toStrictEqual(asMap({}));

      evaluator.enqueueDeleteExpressions(["id-x"]);
      evaluator.enqueueAddExpressions([x1b]);
      evaluator.evaluate();
      expect(evaluator.results).toStrictEqual(asMap({}));
      expect(evaluator.errors).toStrictEqual(
        asMap({
          "id-x": new UnmetDependencyError(["z"]),
          "id-y": new UnmetDependencyError(["x"]),
        }),
      );
    });

    it("records cyclic assignment errors", () => {
      const x = node("id-x", "x = y^2");
      const y = node("id-y", "y = x^2");
      assertIsAssignmentNode(x);
      assertIsAssignmentNode(y);
      const evaluator = new Evaluator();
      evaluator.enqueueAddExpressions([x, y]);
      const diff = evaluator.evaluate();
      expect(evaluator.results).toStrictEqual(asMap({}));
      expect(evaluator.errors).toStrictEqual(
        asMap({
          "id-x": new CyclicAssignmentError([y, x]),
          "id-y": new CyclicAssignmentError([y, x]),
        }),
      );
      expect(evaluator.errors.get("id-x")?.message).toBe(
        "Cyclic dependencies: 'x', 'y'",
      );
      expect(diff.errors).toStrictEqual({
        added: new Set(["id-x", "id-y"]),
        updated: new Set(),
        deleted: new Set(),
        touched: new Set(["id-x", "id-y"]),
      });
    });

    it("replaces a cycle error when the node becomes a duplicate, and the cycle lists each name once", () => {
      const evaluator = new Evaluator();
      evaluator.enqueueAddExpressions([
        node("id-x", "x = y"),
        node("id-y", "y = x"),
      ]);
      evaluator.evaluate();
      evaluator.enqueueAddExpressions([node("id-x2", "x = 5")]);
      evaluator.evaluate();

      expect(evaluator.errors.get("id-x")).toBeInstanceOf(
        DuplicateAssignmentError,
      );
      expect(evaluator.errors.get("id-y")?.message).toBe(
        "Cyclic dependencies: 'x', 'y'",
      );
    });

    it("replaces a cycle error when the cycle gains a name", () => {
      const evaluator = new Evaluator();
      evaluator.enqueueAddExpressions([
        node("id-x", "x = y + z"),
        node("id-y", "y = x"),
      ]);
      evaluator.evaluate();
      evaluator.enqueueAddExpressions([node("id-z", "z = x")]);
      evaluator.evaluate();

      expect(evaluator.errors.get("id-y")?.message).toBe(
        "Cyclic dependencies: 'x', 'y', 'z'",
      );
    });

    it("does not report a cycle's errors as changed when an add leaves them the same", () => {
      const evaluator = new Evaluator();
      evaluator.enqueueAddExpressions([
        node("id-x", "x = y + a"),
        node("id-y", "y = x"),
      ]);
      evaluator.evaluate();
      evaluator.enqueueAddExpressions([node("id-a", "a = 1")]);
      const diff = evaluator.evaluate();

      expect(diff.errors.touched).toStrictEqual(new Set());
    });

    it("does not re-evaluate what uses a name when a shadowed definition of it changes", () => {
      const use = node("use", "k + 1");
      const evaluate = vi.spyOn(use, "evaluate");
      const evaluator = new Evaluator(new Set(), (id) => id === "app-k");
      evaluator.enqueueAddExpressions([
        node("app-k", "k = 1"),
        node("user-k", "k = 10"),
        use,
      ]);
      evaluator.evaluate();
      evaluate.mockClear();

      evaluator.enqueueDeleteExpressions(["app-k"]);
      evaluator.enqueueAddExpressions([node("app-k", "k = 2")]);
      evaluator.evaluate();

      expect(evaluate).not.toHaveBeenCalled();
      expect(evaluator.results.get("use")).toBe(11);
      expect(evaluator.scope.get("k")).toBe(10);
    });

    it("can add and remove nodes", () => {
      const a = node("id-a", "a = [b, b]");
      const b = node("id-b", "b = 2");
      const c = node("id-c", "c = 3");
      const d = node("id-d", "d = 5");
      const expr1 = node("id-expr1", "[b, b, x]");
      const expr2 = node("id-expr2", "c^2");
      const evaluator = new Evaluator();
      evaluator.enqueueAddExpressions([a, b, c, d, expr1, expr2]);
      evaluator.evaluate();
      expect(evaluator.results).toStrictEqual(
        asMap({
          "id-a": math.matrix([2, 2]),
          "id-b": 2,
          "id-c": 3,
          "id-d": 5,
          "id-expr2": 9,
        }),
      );
      expect(evaluator.errors).toStrictEqual(
        asMap({
          "id-expr1": new UnmetDependencyError(["x"]),
        }),
      );

      const x = node("id-x", "x = 1");
      const b2 = node("id-b", "b = 4");
      evaluator.enqueueDeleteExpressions([b, c].map((n) => n.id));
      evaluator.enqueueAddExpressions([x, b2]);

      const diff = evaluator.evaluate();

      expect(evaluator.results).toStrictEqual(
        asMap({
          "id-a": math.matrix([4, 4]),
          "id-b": 4,
          "id-d": 5,
          "id-x": 1,
          "id-expr1": math.matrix([4, 4, 1]),
        }),
      );
      expect(evaluator.errors).toStrictEqual(
        asMap({
          "id-expr2": new UnmetDependencyError(["c"]),
        }),
      );

      expect(diff).toStrictEqual({
        results: {
          added: new Set(["id-x", "id-expr1"]),
          updated: new Set(["id-b", "id-a"]),
          deleted: new Set(["id-c", "id-expr2"]),
          touched: new Set([
            "id-x",
            "id-expr1",
            "id-b",
            "id-a",
            "id-c",
            "id-expr2",
          ]),
        },
        errors: {
          added: new Set(["id-expr2"]),
          updated: new Set([]),
          deleted: new Set(["id-expr1"]),
          touched: new Set(["id-expr1", "id-expr2"]),
        },
      });
    });

    it("only re-evaluates the affected portion of results", () => {
      const a = node("id-a", "a = [b, b]");
      const b = node("id-b", "b = 2");
      const c = node("id-c", "c = 3");
      const d = node("id-d", "d = 5");
      const x = node("id-x", "x = 30");
      const exp1 = node("id-exp1", "b + c + x");
      const exp2 = node("id-exp2", "d^2");
      const exp3 = node("id-exp3", "w^2");
      const evaluator = new Evaluator();
      evaluator.enqueueAddExpressions([a, b, c, d, x, exp1, exp2, exp3]);
      evaluator.evaluate();

      const c2 = node("id-c", "c=4");
      evaluator.enqueueDeleteExpressions([c].map((n) => n.id));
      evaluator.enqueueAddExpressions([c2]);

      expect(evaluator.results).toStrictEqual(
        asMap({
          "id-a": math.matrix([2, 2]),
          "id-b": 2,
          "id-c": 3,
          "id-d": 5,
          "id-x": 30,
          "id-exp1": 35,
          "id-exp2": 25,
        }),
      );
      const a1 = evaluator.results.get("id-a");
      expect(a1).toStrictEqual(math.matrix([2, 2]));

      const diff = evaluator.evaluate();
      expect(evaluator.results).toStrictEqual(
        asMap({
          "id-a": math.matrix([2, 2]),
          "id-b": 2,
          "id-c": 4,
          "id-d": 5,
          "id-x": 30,
          "id-exp1": 36,
          "id-exp2": 25,
        }),
      );
      expect(diff).toStrictEqual({
        results: {
          added: new Set([]),
          updated: new Set(["id-c", "id-exp1"]),
          deleted: new Set([]),
          touched: new Set(["id-c", "id-exp1"]),
        },
        errors: {
          added: new Set([]),
          updated: new Set([]),
          deleted: new Set([]),
          touched: new Set([]),
        },
      });

      const a2 = evaluator.results.get("id-a");
      expect(a2).toStrictEqual(math.matrix([2, 2]));

      // Since 'id-a' was not part of the re-evaluated subgraph, it should be
      // equal-by-reference.
      expect(a1).toBe(a2);
    });

    it("keeps an assignment in a call argument local to its expression", () => {
      const evaluator = new Evaluator();
      evaluator.enqueueAddExpressions([
        node("id-t", "t = 5"),
        node("id-f", "f(s) = s"),
        node("id-a", "a = f(t = 0)"),
        node("id-g", "g(u) = u + t"),
      ]);
      evaluator.evaluate();
      evaluator.enqueueAddExpressions([node("id-expr", "g(1)")]);
      evaluator.evaluate();

      expect(evaluator.results.get("id-a")).toBe(0);
      expect(evaluator.results.get("id-expr")).toBe(6);
      expect(evaluator.scope.get("t")).toBe(5);
    });

    it("keeps an assignment in a function body local to the function", () => {
      const evaluator = new Evaluator();
      evaluator.enqueueAddExpressions([
        node("id-t", "t = 5"),
        node("id-f", "f(s) = s"),
        node("id-h", "h(x) = f(t = 0) + x"),
        node("id-g", "g(u) = u + t"),
      ]);
      evaluator.evaluate();
      evaluator.enqueueAddExpressions([node("id-h1", "h(1)")]);
      evaluator.evaluate();
      evaluator.enqueueAddExpressions([node("id-g1", "g(1)")]);
      evaluator.evaluate();

      expect(evaluator.results.get("id-h1")).toBe(1);
      expect(evaluator.results.get("id-g1")).toBe(6);
      expect(evaluator.scope.get("t")).toBe(5);
    });
  });

  describe("enqueueAddExpressions", () => {
    it("throws an error if duplicate ids are in the same batch", () => {
      const evaluator = new Evaluator();
      const shouldThrow1 = () => {
        const [a1, a2] = [node("a", "a = 1"), node("a", "a = 2")];
        evaluator.enqueueAddExpressions([a1, a2]);
      };

      expect(shouldThrow1).toThrow(/id "a" is already in use/);
    });

    it("throws an error if duplicate ids are in different batches", () => {
      const evaluator = new Evaluator();
      const shouldThrow2 = () => {
        const [a1, a2] = [node("a", "a = 1"), node("a", "a = 2")];
        evaluator.enqueueAddExpressions([a1]);
        evaluator.enqueueAddExpressions([a2]);
      };
      expect(shouldThrow2).toThrow(/id "a" is already in use/);
    });

    it("does not throw if the id is removed before being added again", () => {
      const evaluator = new Evaluator();
      const shouldNotThrow = () => {
        const [a1, a2] = [node("a", "a = 1"), node("a", "a = 2")];
        evaluator.enqueueAddExpressions([a1]);
        evaluator.enqueueDeleteExpressions([a1].map((n) => n.id));
        evaluator.enqueueAddExpressions([a2]);
      };
      expect(shouldNotThrow).not.toThrow();
    });
  });
});

import type * as mjs from "mathjs";
import math from "@math3d/custom-mathjs";

import { getDependencies } from "@math3d/mathjs-utils";
import {
  AnonMathNode,
  AssignmentError,
  UnmetDependencyError,
} from "@math3d/mathscope";
import { aggregate } from "@math3d/utils";
import invariant from "tiny-invariant";
import { getValidatedEvaluate } from "./evaluate";
import {
  IMathJsParser,
  MathJsRule,
  ParseValidate,
  ValidatedParseable,
  ValidatedParseableObjs,
  ParserRule,
  ParserRuleType,
  TextParserRule,
  UNNAMED_FUNCTION,
} from "./interfaces";

const toMathNode = (
  mjsNode: mjs.MathNode,
  evaluate: AnonMathNode["evaluate"],
): AnonMathNode => {
  const isDefinition =
    math.isAssignmentNode(mjsNode) || math.isFunctionAssignmentNode(mjsNode);
  const node = {
    evaluate,
    dependencies: getDependencies(mjsNode),
    // Not part of mathscope's node: the rewritten expression. Specs assert on it.
    toString: () => mjsNode.toString(),
    ...(isDefinition && { name: mjsNode.name }),
  };
  return node;
};

type Definition = mjs.AssignmentNode | mjs.FunctionAssignmentNode;

/** Whether `tree` defines a plain name: `a = …` or `f(x) = …`, not `a[1] = …`. */
const isDefinition = (tree: mjs.MathNode): tree is Definition =>
  math.isFunctionAssignmentNode(tree) ||
  (math.isAssignmentNode(tree) && !tree.index);

const bodyOf = (definition: Definition): mjs.MathNode =>
  math.isFunctionAssignmentNode(definition)
    ? definition.expr
    : definition.value;

const RESERVED = "Names starting with $ are reserved.";

/** Text a user wrote holds no definition. */
const assertNoDefinition = (tree: mjs.MathNode): void => {
  tree.traverse((node) => {
    if (math.isAssignmentNode(node) || math.isFunctionAssignmentNode(node)) {
      throw new Error("Remove the definition: this field takes a value.");
    }
  });
};

/**
 * Text a user wrote reads no `$` name other than `allowed`, the parameters of
 * the function whose body it is.
 */
const assertNoReservedName = (
  tree: mjs.MathNode,
  allowed: string[] = [],
): void => {
  tree.traverse((node) => {
    if (
      math.isSymbolNode(node) &&
      node.name.startsWith("$") &&
      !allowed.includes(node.name)
    ) {
      throw new Error(RESERVED);
    }
  });
};

const isBeforeMathjsRule = (rule: ParserRule): rule is TextParserRule => {
  if (rule.type === ParserRuleType.Text) return true;
  return false;
};

const isMathJsRule = (rule: ParserRule): rule is MathJsRule => {
  return rule.type === ParserRuleType.MathJs;
};

class DetailedAssignmentError extends Error {
  lhs?: Error;

  rhs?: Error;

  constructor(msg: string, { lhs, rhs }: { lhs?: Error; rhs?: Error }) {
    super(msg);
    this.lhs = lhs;
    this.rhs = rhs;
  }
}

/**
 * Parses math3d's stored expression shapes into mathscope nodes. README.md
 * lists the steps.
 */
class MathJsParser implements IMathJsParser {
  private rules: ParserRule[];

  constructor(rules: ParserRule[]) {
    this.rules = rules;
  }

  preprocess = (expression: string): string => {
    const textRules = this.rules.filter(isBeforeMathjsRule);
    const expressionFinal = textRules.reduce((text, rule) => {
      return rule.transform(text);
    }, expression);
    return expressionFinal;
  };

  private toTree = (text: string): mjs.MathNode =>
    math.parse(this.preprocess(text));

  /** Applies the tree rules to `tree`, as mathjs parsed it, and compiles it. */
  private build = (
    tree: mjs.MathNode,
    validate?: ParseValidate,
  ): readonly [AnonMathNode, mjs.MathNode] => {
    const mjsNode = this.rules
      .filter(isMathJsRule)
      .reduce((node, rule) => rule.transform(node), tree);
    const evaluate = getValidatedEvaluate(mjsNode, validate);
    return [toMathNode(mjsNode, evaluate), mjsNode];
  };

  /**
   * Each side is parsed in a definition of its own, so that an error names
   * the side it is on.
   */
  private parseAssignment = ({
    lhs,
    rhs,
    validate,
    appWritten,
  }: Omit<ValidatedParseableObjs["assignment"], "type">): readonly [
    AnonMathNode,
    mjs.MathNode,
  ] => {
    let lhsError: Error | undefined;
    let rhsError: Error | undefined;
    let params: string[] = [];
    let body: string | undefined;
    try {
      const head = this.toTree(`${lhs} = 0`);
      // Exactly a name or `name(params)`: none of `lhs` is in the body, and
      // no `#` comment hides the `= 0`.
      if (
        lhs.includes("#") ||
        !isDefinition(head) ||
        bodyOf(head).toString() !== "0"
      ) {
        throw new Error();
      }
      if (!appWritten && head.name.startsWith("$")) {
        throw new AssignmentError(RESERVED);
      }
      if (math.isFunctionAssignmentNode(head)) params = head.params;
      this.build(head);
    } catch (err) {
      if (err instanceof AssignmentError) {
        lhsError = err;
      } else {
        lhsError = new AssignmentError("Invalid left-hand side.");
      }
    }
    try {
      const value = this.toTree(`x = ${rhs}`);
      // `1; 2` is a block, whose definition would end at the `;`.
      if (!math.isAssignmentNode(value)) {
        throw new Error("Invalid right-hand side.");
      }
      if (appWritten !== "all") {
        assertNoDefinition(value.value);
        // Without the left side, the parameters the body may read are unknown.
        if (!lhsError) assertNoReservedName(value.value, params);
      }
      body = value.value.toString();
      this.build(value);
    } catch (err) {
      invariant(err instanceof Error);
      rhsError = err;
    }
    if (!lhsError && !rhsError) {
      const tree = this.toTree(`${lhs}=${rhs}`);
      // Each side passed alone. Joined, they must be that name with that
      // body: text from the left side has not been checked as a body.
      if (isDefinition(tree) && bodyOf(tree).toString() === body) {
        return this.build(tree, validate);
      }
      lhsError = new AssignmentError("Invalid left-hand side.");
    }
    throw new DetailedAssignmentError("Invalid assignment", {
      lhs: lhsError,
      rhs: rhsError,
    });
  };

  /**
   * An item function. The node has no name, so it is the expression's value
   * and nothing else can refer to it.
   */
  private parseItemFunction = ({
    params,
    rhs,
    validate,
  }: Omit<ValidatedParseableObjs["function-assignment"], "type">): readonly [
    AnonMathNode,
    mjs.MathNode,
  ] => {
    const lhs = `${UNNAMED_FUNCTION}(${params.join(",")})`;
    const [{ evaluate, dependencies }, mjsNode] = this.parseAssignment({
      lhs,
      rhs,
      validate,
      appWritten: "lhs",
    });
    return [{ evaluate, dependencies }, mjsNode];
  };

  private parseArray = ({
    items,
    validate,
  }: ValidatedParseableObjs["array"]): readonly [
    AnonMathNode,
    mjs.MathNode,
  ] => {
    const parsed = aggregate(items, (item) => this.$parse(item));
    const nodes = parsed.map((p) => p[0]);
    const mjsNodes = parsed.map((p) => p[1]);
    const mjsNode = new math.ArrayNode(mjsNodes);
    return [
      MathJsParser.aggregateNodes(nodes, mjsNode, validate),
      mjsNode,
    ] as const;
  };

  private $parse = (
    parseable: ValidatedParseable,
  ): readonly [AnonMathNode, mjs.MathNode] => {
    const parseableObj: ValidatedParseable =
      typeof parseable === "string"
        ? { expr: parseable, type: "expr" }
        : parseable;
    if (parseableObj.type === "assignment") {
      return this.parseAssignment(parseableObj);
    }
    if (parseableObj.type === "function-assignment") {
      return this.parseItemFunction(parseableObj);
    }
    if (parseableObj.type === "array") {
      return this.parseArray(parseableObj);
    }
    const tree = this.toTree(parseableObj.expr);
    // Before the tree rules: the derivative rule adds a definition of its own.
    assertNoDefinition(tree);
    assertNoReservedName(tree);
    return this.build(tree, parseableObj.validate);
  };

  parse: IMathJsParser["parse"] = (parseable) => {
    return this.$parse(parseable)[0];
  };

  private static aggregateNodes = (
    nodes: AnonMathNode[],
    mjsNode: mjs.ArrayNode,
    validate: NonNullable<ValidatedParseableObjs["array"]["validate"]> = (x) =>
      x,
  ): AnonMathNode => {
    const evaluate: AnonMathNode["evaluate"] = (scope) => {
      const result = aggregate(nodes, (node) => node.evaluate(scope));
      return validate(result, mjsNode);
    };
    const dependencies = new Set(
      nodes.flatMap((node) => [...node.dependencies]),
    );

    // Each item's error lists only the undefined names it reads, so the error
    // sits on that item.
    const unmetError = (names: string[]) =>
      new AggregateError(
        nodes.map((node) => {
          const mine = names.filter((name) => node.dependencies.has(name));
          return mine.length > 0 ? new UnmetDependencyError(mine) : undefined;
        }),
      );

    return { evaluate, dependencies, unmetError };
  };
}

export default MathJsParser;
export { DetailedAssignmentError };

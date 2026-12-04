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

/**
 * The rules for text a user wrote: it holds no definition, and reads no name
 * starting with `$` other than `allowed`, the parameters it is the body of.
 */
const assertUserText = (tree: mjs.MathNode, allowed: string[] = []): void => {
  tree.traverse((node) => {
    if (math.isAssignmentNode(node) || math.isFunctionAssignmentNode(node)) {
      throw new Error("Remove the definition: this field takes a value.");
    }
    if (
      math.isSymbolNode(node) &&
      node.name.startsWith("$") &&
      !allowed.includes(node.name)
    ) {
      throw new AssignmentError("Names starting with $ are reserved.");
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
 * A parser that transforms strings into MathNodes for MathScope. The general
 * process is:
 *  1. pre-process the input string (string -> string) with user-provided rules.
 *    This is good for things like turning LaTeX fractions into normal division.
 *  2. parse with mathjs
 *  3. process the mathjs node (mjsNode -> mjsNode) with user-provided rules.
 *    This is good for things like simplifying the mjsNode or replacing unused
 *    operator functions (e.g., use `%` for cross product.)
 *
 * The parser accepts `ParserRule`s which determine its behavior. For example,
 * these can be used to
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

  /**
   * `userText` applies the rules for user text. They read the tree before the
   * tree rules, which add a function and `$` names of their own.
   */
  private parseText = (
    text: string,
    validate?: ParseValidate,
    userText = false,
  ): readonly [AnonMathNode, mjs.MathNode] => {
    const tree = math.parse(this.preprocess(text));
    if (userText) assertUserText(tree);
    const mjsNode = this.rules
      .filter(isMathJsRule)
      .reduce((node, rule) => rule.transform(node), tree);
    const evaluate = getValidatedEvaluate(mjsNode, validate);
    return [toMathNode(mjsNode, evaluate), mjsNode];
  };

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
    try {
      const [, mjsNode] = this.parseText(`${lhs} = 0`);
      if (math.isFunctionAssignmentNode(mjsNode)) params = mjsNode.params;
      if (!appWritten) assertUserText(math.parse(this.preprocess(lhs)));
    } catch (err) {
      if (err instanceof AssignmentError) {
        lhsError = err;
      } else {
        lhsError = new AssignmentError("Invalid left-hand side.");
      }
    }
    try {
      this.parseText(`x = ${rhs}`);
      if (appWritten !== "all") {
        assertUserText(math.parse(this.preprocess(rhs)), params);
      }
    } catch (err) {
      invariant(err instanceof Error);
      rhsError = err;
    }
    if (lhsError || rhsError) {
      throw new DetailedAssignmentError("Invalid assignment", {
        lhs: lhsError,
        rhs: rhsError,
      });
    }

    return this.parseText(`${lhs}=${rhs}`, validate);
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
    return this.parseText(parseableObj.expr, parseableObj.validate, true);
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

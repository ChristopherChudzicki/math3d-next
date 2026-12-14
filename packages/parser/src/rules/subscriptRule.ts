import { ParserRuleType, TextParserRule } from "../interfaces";
import { FUNCTION_ARITY } from "./functionNames";
import { findNestedExpression, isNameCommand } from "./util";

/** LaTeX in a subscript that this rule rejects, with a message for the user. */
class SubscriptError extends Error {}

const LEAVE = "To leave a subscript, press →.";

const NAME_CHAR = /[a-zA-Z0-9]/;

const SIGNS: Record<string, string> = { "+": "$plus", "-": "$minus" };

/** How a user sees what they typed, when it differs from its LaTeX. */
const SHOWN: Record<string, string> = {
  "-": "−",
  cdot: "·",
  times: "×",
  le: "≤",
  ge: "≥",
  ne: "≠",
  lt: "<",
  gt: ">",
  pm: "±",
  infty: "∞",
  prime: "′",
  perp: "⊥",
  parallel: "∥",
  to: "→",
  lbrack: "[",
  rbrack: "]",
  vert: "|",
  div: "÷",
};

const SPACE_COMMANDS = [" ", ",", ";", ":", "!"];

// Function names join as words; `\div` is the ÷ sign, not the function div.
const WORD_COMMANDS = Object.keys(FUNCTION_ARITY).filter((n) => n !== "div");
const UPRIGHT_COMMANDS = ["operatorname", "mathrm"];

const cantGo = (shown: string, here = "") =>
  new SubscriptError(`"${shown}" can't go in a subscript${here}. ${LEAVE}`);

/** The braced group at `open`, or throws. */
const groupAt = (tex: string, open: number) => {
  const range = findNestedExpression(tex, "{", "}", open);
  if (!range) throw new Error("Unexpected null range");
  return { content: tex.slice(range.start + 1, range.end - 1), end: range.end };
};

/**
 * Where the subscript after the `_` at `sub` ends: after its braced group or
 * its one token. -1 if no subscript follows.
 */
const subscriptEnd = (tex: string, sub: number): number => {
  const next = tex[sub + 1] ?? "";
  if (next === "{") return groupAt(tex, sub + 1).end;
  if (NAME_CHAR.test(next) || next in SIGNS) return sub + 2;
  const command = /^\\([a-zA-Z]+)/.exec(tex.slice(sub + 1));
  if (command && isNameCommand(command[1])) {
    return sub + 1 + command[0].length;
  }
  return -1;
};

/** The name an unbraced subscript joins as: `+` → `$plus`, `\theta` → `theta`. */
const tokenName = (token: string): string =>
  SIGNS[token] ?? token.replace(/^\\/, "");

/** The name a braced subscript's contents join as. */
const groupName = (group: string): string => {
  const trimmed = group.trim();
  if (trimmed in SIGNS) return SIGNS[trimmed];
  if (trimmed === "" || /^\\placeholder\{[^{}]*\}$/.test(trimmed)) {
    throw new SubscriptError("Fill in the subscript, or delete it.");
  }
  let name = "";
  let i = 0;
  while (i < group.length) {
    const rest = group.slice(i);
    const char = group[i];
    const command = /^\\([a-zA-Z]+)\s*/.exec(rest);
    if (/\s|~/.test(char)) {
      i += 1;
    } else if (NAME_CHAR.test(char)) {
      name += char;
      i += 1;
    } else if (/^\$[a-zA-Z]+/.test(rest)) {
      // decoratedNameRule's output: `\hat{e}` is `e$hat` by now.
      const [accent] = /^\$[a-zA-Z]+/.exec(rest) ?? [""];
      name += accent;
      i += accent.length;
    } else if (char === "_") {
      const end = subscriptEnd(group, i);
      if (end < 0) throw cantGo("_");
      if (group.slice(end).trim() !== "") {
        throw new SubscriptError(
          "A nested subscript must come last in its subscript.",
        );
      }
      const nested = group.slice(i + 1, end);
      name += `_${nested.startsWith("{") ? groupName(nested.slice(1, -1)) : tokenName(nested)}`;
      i = end;
    } else if (char === "{") {
      const { content, end } = groupAt(group, i);
      name += groupName(content);
      i = end;
    } else if (char === "\\" && SPACE_COMMANDS.includes(group[i + 1])) {
      i += 2;
    } else if (command && UPRIGHT_COMMANDS.includes(command[1])) {
      const { content, end } = groupAt(group, i + command[0].length);
      name += groupName(content);
      i = end;
    } else if (
      command &&
      (isNameCommand(command[1]) || WORD_COMMANDS.includes(command[1]))
    ) {
      name += command[1];
      i += command[0].length;
    } else if (command?.[1] === "frac") {
      throw new SubscriptError(`A fraction can't go in a subscript. ${LEAVE}`);
    } else if (command?.[1] === "left" || command?.[1] === "right") {
      const [, delimiter = "("] =
        /^\\(?:left|right)\s*(\\[a-zA-Z]+|.)/.exec(rest) ?? [];
      throw cantGo(SHOWN[delimiter.replace(/^\\/, "")] ?? delimiter);
    } else if (command) {
      throw cantGo(SHOWN[command[1]] ?? `\\${command[1]}`);
    } else if (char in SIGNS) {
      throw cantGo(SHOWN[char] ?? char, " here");
    } else {
      throw cantGo(char === "\\" ? group[i + 1] ?? char : char);
    }
  }
  return name;
};

/**
 * The subscript after the `_` at `sub`, as the name it joins, and where it
 * ends; null if none follows.
 */
const readSubscript = (
  tex: string,
  sub: number,
): { name: string; end: number } | null => {
  const end = subscriptEnd(tex, sub);
  if (end < 0) return null;
  const token = tex.slice(sub + 1, end);
  if (token.startsWith("{")) {
    return { name: groupName(token.slice(1, -1)), end };
  }
  return { name: tokenName(token), end };
};

/**
 * A subscript is `_` and one letter, digit, Greek letter, sign or braced group,
 * as in LaTeX, and joins the name: `x_{12foo}` → `x_12foo`, `v_{\theta}` →
 * `v_theta`, `v_{+}` → `v_$plus`. Anything else in a subscript throws.
 * A letter or digit after the subscript is spaced off: `a_12x` is a₁·2·x.
 */
const subscriptRule: TextParserRule = {
  type: ParserRuleType.Text,
  transform: (tex) => {
    let out = "";
    let from = 0;
    for (let sub = tex.indexOf("_"); sub >= 0; sub = tex.indexOf("_", from)) {
      const subscript = readSubscript(tex, sub);
      if (subscript) {
        const { name, end } = subscript;
        const space = NAME_CHAR.test(tex[end] ?? "") ? " " : "";
        out += `${tex.slice(from, sub)}_${name}${space}`;
        from = end;
      } else {
        out += tex.slice(from, sub + 1);
        from = sub + 1;
      }
    }
    return out + tex.slice(from);
  },
};

export default subscriptRule;
export { SubscriptError, subscriptEnd };

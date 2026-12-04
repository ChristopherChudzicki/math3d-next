# parser

The parser turns what math3d stores for an expression into a node that [`@math3d/mathscope`](../mathscope/README.md) can evaluate. The text is LaTeX-style, as MathLive writes it. [mathjs](https://mathjs.org) does the parsing and the arithmetic.

```ts
import { latexParser } from "@math3d/parser";

const node = latexParser.parse("\\frac{a}{2}+1");
node.dependencies; // Set { "divide", "a" }
node.evaluate(new Map([["a", 4]])); // 3
```

`divide` is a dependency like any other name. It is a function of `@math3d/custom-mathjs`, whose names the app passes to mathscope as `builtins`, so it never counts as undefined.

## The stored shapes

`parse` takes a string or one of four objects:

| Shape                 | Example                                                                       | What it is                                                                                                                     |
| --------------------- | ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `expr`, or a string   | `{ type: "expr", expr: "a+1" }`                                               | A value. (Text that is itself a definition, such as `a = 2`, still defines `a`.)                                               |
| `assignment`          | `{ type: "assignment", lhs: "f(x)", rhs: "x^2" }`                             | A definition: `lhs` is a name, or a name with parameters.                                                                      |
| `function-assignment` | `{ type: "function-assignment", name: "_f", params: ["x", "y"], rhs: "x+y" }` | An _item function_: the function a surface, curve or vector field draws. It defines no name, and the stored `name` is ignored. |
| `array`               | `{ type: "array", items: ["-5", "5"] }`                                       | Several of the above evaluated as one expression, such as a slider's range.                                                    |

Each shape may also carry `validate`, a check on the evaluated value such as "must be a 3D vector". It is not stored: the app attaches it from the item's config in `@math3d/mathitem-configs`.

## From text to a node

1. **Text rules** rewrite the string into mathjs syntax: `\frac{a}{b}` becomes `divide(a, b)`.
2. **mathjs parses** the string into a tree.
3. **Tree rules** rewrite the tree: `\frac{\partial f}{\partial x}` becomes a call to `diff`.
4. **Compiling** turns the tree into `evaluate(scope)`, which checks the value with the shape's `validate` and wraps a function value so that its errors name it.
5. **Conversion** reads the tree for the node's `name`, if it is a definition, and the names it reads (`dependencies`).

The rules are in `src/rules/`.

## What the parser owns

- **What text means.** Every rule about notation is here.
- **Item functions have no name.** The parser builds each one under the fixed name `$f` and returns a node with no `name`, so mathscope never puts it in scope and no other expression can read it.
- **Reserved names.** An `assignment` whose name starts with `$` is rejected.
- **Errors by part.** When an `assignment` fails to parse, the error says which side is wrong (`DetailedAssignmentError`). When an item of an array fails, the error is an `AggregateError` with one entry per item. That includes undefined names, through the node's `unmetError`, so an undefined name in a slider's maximum marks the maximum alone.

## Who answers what

| Question                                                                 | Answered by                                                                                                      |
| ------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------- |
| Is this text valid?                                                      | parser: `parse` throws                                                                                           |
| Which names does the expression read? Does it define one?                | parser: the node's `dependencies` and `name`                                                                     |
| Is every name it reads defined?                                          | mathscope                                                                                                        |
| Is a name defined twice? Do definitions depend on each other?            | mathscope                                                                                                        |
| In what order are expressions evaluated? What does a change re-evaluate? | mathscope                                                                                                        |
| What is the value?                                                       | parser: the node's `evaluate`                                                                                    |
| Is it the right kind of value?                                           | the item's config in `@math3d/mathitem-configs`: the app attaches its rule as `validate`, and `evaluate` runs it |
| Which item of an array is missing a name?                                | parser: the node's `unmetError`, which mathscope calls                                                           |
| May a user define this name?                                             | parser                                                                                                           |
| Which names are built in?                                                | `@math3d/custom-mathjs`: the app passes the names of its functions to mathscope as `builtins`                    |

mathscope works with any parser that returns its kind of node. Of the two packages, only this one knows about LaTeX or mathjs.

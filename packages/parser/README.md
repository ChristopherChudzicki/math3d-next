# parser

The parser turns what math3d stores for an expression into a node that [`@math3d/mathscope`](../mathscope/README.md) can evaluate. The text is LaTeX-style, as MathLive writes it. [mathjs](https://mathjs.org) does the parsing and the arithmetic.

```ts
import { latexParser } from "@math3d/parser";

const node = latexParser.parse("\\frac{a}{2}+1");
node.dependencies; // Set { "divide", "a" }
node.evaluate(new Map([["a", 4]])); // 3
```

`divide` is a dependency like any other name. It is a mathjs function, one of the `builtins` the app passes to mathscope, so it never counts as undefined.

## The stored shapes

`parse` takes a string or one of four objects:

| Shape                 | Example                                                                       | What it is                                                                                   |
| --------------------- | ----------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| `expr`, or a string   | `{ type: "expr", expr: "a+1" }`                                               | A value.[^inner]                                                                             |
| `assignment`          | `{ type: "assignment", lhs: "f(x)", rhs: "x^2" }`                             | A definition: `lhs` is a name, or a name with parameters.                                    |
| `function-assignment` | `{ type: "function-assignment", name: "_f", params: ["x", "y"], rhs: "x+y" }` | An _item function_: the function a surface, curve or vector field draws. It defines no name. |
| `array`               | `{ type: "array", items: ["-5", "5"] }`                                       | Several of the above evaluated as one expression, such as a slider's range.                  |

## From text to a node

1. **Text rules** rewrite the string into mathjs syntax: `\frac{a}{b}` becomes `divide(a, b)`.
2. **mathjs parses** the string into a tree.
3. **Tree rules** rewrite the tree: `\frac{\partial f}{\partial x}` becomes a call to `diff`.
4. **Compiling** turns the tree into `evaluate(scope)`. This step also runs the caller's `validate` on the result ("must be a 3D vector") and wraps a function value so that its errors name it.
5. **Conversion** reads the tree for the node's `type`, its `name`, and the names it reads (`dependencies`).

## What the parser owns

- **What text means.** Every rule about notation is here.
- **Item functions have no name.** The parser builds each one under the fixed name `$f` and returns it as a plain value, so mathscope never puts it in scope and no other expression can read it. The stored `name` is ignored.
- **Reserved names.** An `assignment` whose name starts with `$` is rejected.
- **Errors by part.** A definition's errors say whether they belong to the left or the right side (`DetailedAssignmentError`). An array's errors are an `AggregateError` with one entry per item. That includes undefined names, through the node's `unmetError`, so an undefined name in a slider's maximum marks the maximum alone.

## Who answers what

| Question                                                                 | Answered by                                                  |
| ------------------------------------------------------------------------ | ------------------------------------------------------------ |
| Is this text valid?                                                      | parser: `parse` throws                                       |
| Which names does the expression read? Does it define one?                | parser: the node's `dependencies` and `name`                 |
| Is every name it reads defined?                                          | mathscope                                                    |
| Is a name defined twice? Do definitions depend on each other?            | mathscope                                                    |
| In what order are expressions evaluated? What does a change re-evaluate? | mathscope                                                    |
| What is the value, and is it the right kind of value?                    | parser: the node's `evaluate`, which runs `validate`         |
| Which item of an array is missing a name?                                | parser: the node's `unmetError`, which mathscope calls       |
| May a user define this name?                                             | parser                                                       |
| Which names are built in?                                                | the app: it passes mathjs's names to mathscope as `builtins` |

mathscope works with any parser that returns its node type. This package is the only place that knows about LaTeX or mathjs.

[^inner]: Text that is itself a definition, such as `a = 2`, also defines a name.

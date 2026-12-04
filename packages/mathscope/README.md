# mathscope

mathscope keeps a set of expressions evaluated as they change. It knows nothing about notation. A parser that you supply turns each expression into a small object, and mathscope decides what to evaluate, in what order, and which errors are about names.

In math3d the parser is [`@math3d/parser`](../parser/README.md). [Who answers what](../parser/README.md#who-answers-what) compares the two packages.

## What it does

```ts
const scope = new MathScope({ parse });

scope.setExpressions([
  { id: "1", parseable: "price = 10" },
  { id: "2", parseable: "total = price + tax" },
  { id: "3", parseable: "total + 1" },
]);
scope.results; // Map { "1" => 10 }
scope.errors; // Map { "2" => Undefined symbol tax, "3" => Undefined symbol total }

scope.setExpressions([{ id: "4", parseable: "tax = 2" }]);
scope.results; // Map { "1" => 10, "4" => 2, "2" => 12, "3" => 13 }
scope.errors; // Map {}
```

- Every expression has an id that you choose. `results` and `errors` are maps from id to a value or an `Error`.
- An expression that defines a name is a _definition_. The expressions form a directed graph: each definition has an edge to every expression that uses its name.
- Evaluation follows a topological order of that graph, so a definition is evaluated before anything that uses it.
- A change re-evaluates the changed expressions and whatever is reachable from them, and nothing else. Above, adding `tax` re-evaluated expressions 2 and 3 but not 1.
- `change` and `change-errors` events list the ids whose result or error changed.

## What it asks of a parser

One function, `parse(parseable)`. It returns a node, or throws, and then the error is recorded under the expression's id. `parseable` can be any type; mathscope only passes it along.

| Member of the node   | Meaning                                                                                                                               |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `type`               | `Value` for an expression that defines nothing. `ValueAssignment` or `FunctionAssignmentNode` for a definition; the two behave alike. |
| `name`               | A definition's name.                                                                                                                  |
| `dependencies`       | The set of names the expression reads.                                                                                                |
| `evaluate(scope)`    | Returns the expression's value. `scope` maps each name to its value. For a definition, mathscope stores the result under `name`.      |
| `unmetError?(names)` | Optional. See [What it does not know](#what-it-does-not-know).                                                                        |

A complete parser for sums such as `total = price + 2`, with no math library:

```ts
import MathScope, { MathNodeType } from "@math3d/mathscope";
import type { Parse } from "@math3d/mathscope";

const isName = (term: string) => Number.isNaN(Number(term));

// An optional name, then numbers and names to add up.
const parse: Parse<string> = (text) => {
  const [body, name] = text.split("=").reverse();
  const terms = body.split("+").map((term) => term.trim());
  const base = {
    dependencies: new Set(terms.filter(isName)),
    evaluate: (scope?: { get(name: string): unknown }) =>
      terms
        .map((term) => Number(isName(term) ? scope?.get(term) : term))
        .reduce((sum, value) => sum + value, 0),
  };
  return name === undefined
    ? { ...base, type: MathNodeType.Value }
    : { ...base, type: MathNodeType.ValueAssignment, name: name.trim() };
};
```

This is the `parse` used in the example above.

## What it reports

Three errors are about names, and mathscope reports them the same way for any parser:

| Error                      | When                                                                                                                   | Example                                 |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------- | --------------------------------------- |
| `UnmetDependencyError`     | An expression reads a name that has no value: nothing defines it, or its definition has an error.                      | `total + 1` with no `total`             |
| `DuplicateAssignmentError` | Two definitions have the same name. Both get the error.                                                                | `tax = 2` and `tax = 3`                 |
| `CyclicAssignmentError`    | Definitions depend on each other: a strongly connected component of the graph, or a definition that uses its own name. | `tax = total` and `total = price + tax` |

- mathscope checks for undefined names before it calls `evaluate`, so `evaluate` never runs with a dependency missing.
- The `builtins` option lists names that `evaluate` supplies by itself, such as `sin`. They never count as undefined.
- Anything `parse` or `evaluate` throws is recorded as that expression's error.

## What it does not know

- **Syntax, or what any text means.** That is all in `parse`. mathscope's own code does not import mathjs; only its tests do.
- **Which names a user may write.** A rule such as "names starting with `$` are reserved" belongs to the parser.
- **That an expression can have parts.** A slider's range is one expression with a minimum and a maximum. If `b` is undefined in `[a, b]`, mathscope knows only that the expression is missing `b`. A node can supply `unmetError(names)` to build the recorded error itself, and math3d's parser uses it to put the error on the maximum alone.

## Definitions that can be overridden

An app can add definitions of its own that a user's definition replaces. The `isOverridable` option says which ids those are:

```ts
const scope = new MathScope({
  parse,
  isOverridable: (id) => id.startsWith("app:"),
});
scope.setExpressions([
  { id: "app:tax", parseable: "tax = 2" },
  { id: "3", parseable: "tax + 1" },
]);
scope.results.get("3"); // 3

scope.setExpressions([{ id: "mine", parseable: "tax = 5" }]);
scope.results.get("3"); // 6, and no duplicate error
```

While `mine` exists, `app:tax` has no result and no error. Deleting `mine` brings it back.

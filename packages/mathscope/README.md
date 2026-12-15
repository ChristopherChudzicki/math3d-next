# mathscope

mathscope keeps a set of expressions evaluated as they change. It knows nothing about notation. A parser that you supply turns each expression into a small object, and mathscope decides what to evaluate and in what order, and reports names that are undefined, defined twice, or defined in a cycle.

In math3d the parser is [`@math3d/parser`](../parser/README.md). [Who answers what](../parser/README.md#who-answers-what) compares the two packages.

## What it does

```ts
const mathScope = new MathScope({ parse });

mathScope.setExpressions([
  { id: "p", parseable: "price = 10" },
  { id: "t", parseable: "total = price + tax" },
  { id: "use", parseable: "total + 1" },
]);
mathScope.results; // Map { "p" => 10 }
mathScope.errors; // Map { "t" => Undefined symbol tax, "use" => Undefined symbol total }

mathScope.setExpressions([{ id: "x", parseable: "tax = 2" }]);
mathScope.results; // Map { "p" => 10, "x" => 2, "t" => 12, "use" => 13 }
mathScope.errors; // Map {}
```

- Every expression has an id that you choose. `results` and `errors` are maps from id to a value or an `Error`.
- `setExpressions` adds expressions, replacing any that have the same id. `deleteExpressions(ids)` removes them.
- An expression that defines a name is a _definition_. The expressions form a directed graph: each definition has an edge to every expression that uses its name.
- Evaluation follows a topological order of that graph, so a definition is evaluated before anything that uses it.
- A change re-evaluates the changed expressions and whatever is reachable from them, and nothing else. Above, adding `tax` re-evaluated `t` and `use` but not `p`.
- `change` and `change-errors` events list the ids whose result or error changed.

## What it asks of a parser

One function, `parse(parseable)`. It returns a node. If it throws, the error is recorded under the expression's id. `parseable` can be any type; mathscope only passes it along.

| Member of the node   | Meaning                                                                                                                                                                                                      |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `name`               | Only on a definition: the name it defines.                                                                                                                                                                   |
| `dependencies`       | The set of names the expression reads from scope. Leave out names it binds itself, such as a function's parameters. Every name listed must be defined or built in, even one in a branch that is never taken. |
| `evaluate(scope)`    | Returns the expression's value. `scope` maps each name to its value. For a definition, mathscope stores the result under `name`.                                                                             |
| `unmetError?(names)` | Optional. Builds the error recorded when some of `dependencies` are undefined, in place of `UnmetDependencyError`. [What it does not know](#what-it-does-not-know) says why.                                 |

A complete parser for sums such as `total = price + 2`, with no math library:

```ts
import MathScope from "@math3d/mathscope";
import type { Parse } from "@math3d/mathscope";

const isName = (term: string) => Number.isNaN(Number(term));

// An optional name, then numbers and names to add up.
const parse: Parse<string> = (text) => {
  const [body, name] = text.split("=").reverse();
  const terms = body.split("+").map((term) => term.trim());
  const node = {
    dependencies: new Set(terms.filter(isName)),
    evaluate: (scope?: { get(name: string): unknown }) =>
      terms
        .map((term) => Number(isName(term) ? scope?.get(term) : term))
        .reduce((sum, value) => sum + value, 0),
  };
  return name === undefined ? node : { ...node, name: name.trim() };
};
```

This is the `parse` used in the example above.

## What it reports

mathscope detects three errors about names, whatever the parser:

| Error                      | When                                                                                              | Example                                 |
| -------------------------- | ------------------------------------------------------------------------------------------------- | --------------------------------------- |
| `UnmetDependencyError`     | An expression reads a name that has no value: nothing defines it, or its definition has an error. | `total + 1` with no `total`             |
| `DuplicateAssignmentError` | Two definitions have the same name. Both get the error.                                           | `tax = 2` and `tax = 3`                 |
| `CyclicAssignmentError`    | Definitions form a cycle in the graph. A definition that uses its own name is a cycle of one.     | `tax = total` and `total = price + tax` |

- mathscope checks for undefined names before it calls `evaluate`, so `evaluate` never runs with a dependency missing.
- The `builtins` option lists names that `evaluate` supplies by itself, such as `sin`. They never count as undefined.
- Each of these errors also has a `displayMessage`: the same text with each name written by the `displayName` option, for a user to read. `message` keeps the names as they are. math3d's parser stores `\hat{e}_{r}` as `e$hat_r`, and passes a `displayName` that writes it as LaTeX for the editor to typeset. `displayMessageOf(error)` gives an error's `displayMessage`, or its `message` if it has none.
- Anything `parse` or `evaluate` throws is recorded as that expression's error.

## What it does not know

- **Syntax, or what any text means.** That is all in `parse`. mathscope's own code does not import mathjs; only its tests do.
- **Which names a user may define or read.** A rule such as "names starting with `$$` are the app's own" belongs to the parser.
- **That an expression can have parts.** A slider's range is one expression with a minimum and a maximum. If the maximum reads an undefined `b`, mathscope knows only that the expression is missing `b`. A node can supply `unmetError(names)` to build the recorded error itself, and math3d's parser uses it to put the error on the maximum alone.

## Definitions that can be overridden

An app can add definitions of its own that a user's definition replaces. The `isOverridable` option says which ids those are:

```ts
const mathScope = new MathScope({
  parse,
  isOverridable: (id) => id.startsWith("app:"),
});
mathScope.setExpressions([
  { id: "app:tax", parseable: "tax = 2" },
  { id: "use", parseable: "tax + 1" },
]);
mathScope.results.get("use"); // 3

mathScope.setExpressions([{ id: "mine", parseable: "tax = 5" }]);
mathScope.results.get("use"); // 6, and no duplicate error
```

While `mine` exists, `app:tax` has no result and no error. Deleting `mine` brings it back.

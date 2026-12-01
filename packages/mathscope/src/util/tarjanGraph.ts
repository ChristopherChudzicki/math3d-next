import GraphOrModule from "tarjan-graph";

type GraphClass = typeof GraphOrModule;

/**
 * tarjan-graph is TypeScript-compiled CommonJS (`exports.default = Graph`).
 * Vite gives a `"type": "module"` importer all of `module.exports` as the
 * default import, while Vitest unwraps `.default`; accept either.
 * https://rolldown.rs/in-depth/bundling-cjs#ambiguous-default-import-from-cjs-modules
 */
const imported = GraphOrModule as GraphClass | { default: GraphClass };
const Graph: GraphClass = "default" in imported ? imported.default : imported;

export default Graph;
export type { Vertex } from "tarjan-graph";

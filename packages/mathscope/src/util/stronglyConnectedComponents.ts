/**
 * The strongly connected components reachable from `roots`, found with
 * Tarjan's algorithm. For an edge u → v between two components, u's component
 * comes first.
 */
const stronglyConnectedComponents = <T>(
  roots: Iterable<T>,
  getSuccessors: (node: T) => Iterable<T>,
): T[][] => {
  const indexes = new Map<T, number>();
  const stack: T[] = [];
  const onStack = new Set<T>();
  const components: T[][] = [];

  /** Returns `node`'s low-link: its own index only when it roots a component. */
  const visit = (node: T): number => {
    const index = indexes.size;
    indexes.set(node, index);
    const stackStart = stack.length;
    stack.push(node);
    onStack.add(node);

    let lowest = index;
    Array.from(getSuccessors(node)).forEach((successor) => {
      const seenAt = indexes.get(successor);
      if (seenAt === undefined) {
        lowest = Math.min(lowest, visit(successor));
      } else if (onStack.has(successor)) {
        lowest = Math.min(lowest, seenAt);
      }
    });

    if (lowest === index) {
      const component = stack.splice(stackStart);
      component.forEach((member) => onStack.delete(member));
      components.push(component);
    }
    return lowest;
  };

  Array.from(roots).forEach((root) => {
    if (!indexes.has(root)) visit(root);
  });

  // Tarjan's algorithm completes a component only after every component it
  // leads to.
  return components.reverse();
};

export default stronglyConnectedComponents;

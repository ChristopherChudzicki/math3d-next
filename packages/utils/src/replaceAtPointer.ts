/** RFC 6901 syntax for a pointer below the root: a `~` must begin `~0` or `~1`. */
const POINTER_BELOW_ROOT = /^(\/([^/~]|~[01])*)+$/;
/** RFC 6901 array index: no leading zeros, no sign. */
const ARRAY_INDEX = /^(0|[1-9]\d*)$/;

function assertHasMember(
  node: unknown,
  token: string,
  pointer: string,
): asserts node is Record<string, unknown> {
  const exists = Array.isArray(node)
    ? ARRAY_INDEX.test(token) && Number(token) < node.length
    : typeof node === "object" && node !== null && Object.hasOwn(node, token);
  if (!exists) {
    throw new Error(`JSON Pointer "${pointer}" names no existing location.`);
  }
}

/**
 * RFC 6902 `replace`, mutating `doc` at the RFC 6901 `pointer`. Throws if the
 * pointer is malformed or names no existing location, and, unlike RFC 6902,
 * for the root pointer `""`, since `doc` cannot be replaced in place.
 */
const replaceAtPointer = (
  doc: unknown,
  pointer: string,
  value: unknown,
): void => {
  if (!POINTER_BELOW_ROOT.test(pointer)) {
    throw new Error(
      `"${pointer}" is not a JSON Pointer to a location below the root.`,
    );
  }
  const tokens = pointer
    .slice(1)
    .split("/")
    .map((token) => token.replaceAll("~1", "/").replaceAll("~0", "~"));
  const key = tokens.pop() as string;
  const parent = tokens.reduce((node, token) => {
    assertHasMember(node, token, pointer);
    return node[token];
  }, doc);
  assertHasMember(parent, key, pointer);
  parent[key] = value;
};

export default replaceAtPointer;

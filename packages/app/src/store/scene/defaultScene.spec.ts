import defaultScene from "./defaultScene";

// MathLive pairs a retyped "[" with a \right] but not with a plain "]":
// delete and retype the "[" of "[0,0,0]" and the field shows "[0,0,0]]".
test("every bracket in the default scene is fenced by \\left or \\right", () => {
  const bare = defaultScene.items
    .flatMap((item) => Object.values(item.properties))
    .filter(
      (value) =>
        typeof value === "string" &&
        /(?<!\\left)(\[|\\lbrack)|(?<!\\right)(\]|\\rbrack)/.test(value),
    );
  expect(bare).toEqual([]);
});

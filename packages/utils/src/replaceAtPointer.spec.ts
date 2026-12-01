import { test, expect } from "vitest";
import replaceAtPointer from "./replaceAtPointer";

test("replaces in place through objects and array indexes", () => {
  const doc = { domain: { items: [{ rhs: "x" }, { rhs: "y" }] } };
  replaceAtPointer(doc, "/domain/items/1/rhs", "z");
  expect(doc).toEqual({ domain: { items: [{ rhs: "x" }, { rhs: "z" }] } });
});

test("decodes ~1 before ~0", () => {
  const doc = { "a/b~1": 0 };
  replaceAtPointer(doc, "/a~1b~01", 1);
  expect(doc).toEqual({ "a/b~1": 1 });
});

test.each([
  { name: "a missing key", pointer: "/missing" },
  { name: "an index past the end", pointer: "/arr/2" },
  { name: "a non-canonical index", pointer: "/arr/01" },
  { name: "an array's length", pointer: "/arr/length" },
])("throws for $name", ({ pointer }) => {
  const doc = { arr: [0, 1] };
  expect(() => replaceAtPointer(doc, pointer, 9)).toThrow(
    "names no existing location",
  );
  expect(doc).toEqual({ arr: [0, 1] });
});

test("throws for an inherited property at any depth", () => {
  // A custom prototype, so a failure cannot pollute Object.prototype.
  const proto = { inherited: { x: 0 } };
  const doc = Object.create(proto);
  expect(() => replaceAtPointer(doc, "/inherited/x", 9)).toThrow(
    "names no existing location",
  );
  expect(proto).toEqual({ inherited: { x: 0 } });
});

test.each([
  // RFC 6902 allows replacing the root; an in-place mutation cannot.
  { name: "the root pointer", pointer: "" },
  { name: "an invalid escape", pointer: "/~2" },
])("throws for $name", ({ pointer }) => {
  const doc = { "~2": 0 };
  expect(() => replaceAtPointer(doc, pointer, 9)).toThrow(
    "is not a JSON Pointer",
  );
});

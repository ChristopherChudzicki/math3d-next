/**
 * Intended-difference tags: which entries of the three.js renderer's list of
 * deliberate differences from MathBox could apply to a scene, read from its
 * migrated items. The list lives on the pass-3 witan task; its source is the
 * `approximate` rows of packages/app/src/features/viewport/three/coverage.ts.
 *
 * Properties are LaTeX strings, so a value that isn't a plain number (a
 * variable, an expression) is treated as possibly applying: a wrong tag only
 * costs a review.
 */

export type Item = {
  id: string;
  type: string;
  properties: Record<string, unknown>;
};

export const TAGS = {
  implicit_surface:
    "Implicit surfaces have smooth normals (MathBox lights each triangle flat), and `samples` is capped at 128 cells per axis (MathBox draws nothing above 5400 triangles).",
  translucent_implicit_surface:
    "A translucent closed implicit surface shows its far side through its near side; MathBox does only when lhs − rhs is negative outside the surface.",
  orthographic_camera:
    "Orthographic is a true orthographic camera; MathBox's is a dolly, and there any zBias wins outright.",
  axis_style:
    "Axis ticks take the axis's opacity, zBias and zIndex; MathBox draws them opaque at zBias and zIndex 0.",
  surface_gridlines:
    "Surface gridlines follow the surface (zBias + 5 and its zIndex); MathBox's stay at zBias 5 and zIndex 0, so a surface with zBias above 5 or zIndex 1 or more hides its own gridlines there.",
} as const;

export type Tag = keyof typeof TAGS;

const GRIDDED_SURFACES = new Set([
  "EXPLICIT_SURFACE",
  "EXPLICIT_SURFACE_POLAR",
  "PARAMETRIC_SURFACE",
]);

/** The number a property's LaTeX spells, or null if it isn't a plain number. */
export const literal = (value: unknown): number | null => {
  if (typeof value === "number") return value;
  if (typeof value !== "string") return null;
  const text = value.replace(/\\[ ,!;]/g, "").trim();
  if (!/^[+-]?(\d+\.?\d*|\.\d+)$/.test(text)) return null;
  return Number(text);
};

/** Whether a property could hold a value other than `expected`. */
const mayDiffer = (value: unknown, expected: number) =>
  literal(value) !== expected;

/** Whether a property could hold a value `test` accepts. */
const mayBe = (value: unknown, test: (n: number) => boolean) => {
  const n = literal(value);
  return n === null || test(n);
};

const mayBeVisible = (item: Item) =>
  item.properties.visible !== false ||
  item.properties.useCalculatedVisibility === true;

export const tagsFor = (items: Item[]): Tag[] => {
  const tags = new Set<Tag>();
  for (const item of items) {
    const p = item.properties;
    if (item.type === "CAMERA") {
      if (p.isOrthographic !== "false") tags.add("orthographic_camera");
      continue;
    }
    if (!mayBeVisible(item)) continue;
    if (item.type === "IMPLICIT_SURFACE") {
      tags.add("implicit_surface");
      if (mayDiffer(p.opacity, 1)) tags.add("translucent_implicit_surface");
    }
    if (
      item.type === "AXIS" &&
      (mayDiffer(p.opacity, 1) ||
        mayDiffer(p.zBias, 0) ||
        mayDiffer(p.zIndex, 0))
    ) {
      tags.add("axis_style");
    }
    if (
      GRIDDED_SURFACES.has(item.type) &&
      (mayBe(p.zBias, (n) => n > 5) || mayBe(p.zIndex, (n) => n >= 1))
    ) {
      tags.add("surface_gridlines");
    }
  }
  return [...tags].sort();
};

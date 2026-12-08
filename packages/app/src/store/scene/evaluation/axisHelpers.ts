import type { IdentifiedParseable } from "@math3d/mathscope";
import type { ValidatedParseableObjs } from "@math3d/parser";

/**
 * Id prefix of the app's own scope definitions. A user's definition of the
 * same name overrides them.
 */
const APP_OWNED_PREFIX = "app:";

const AXES = ["x", "y", "z"] as const;
const BOUNDS = ["min", "max"] as const;

/**
 * Each axis's bound as the axis item defines it, e.g. `$$x_{min}`, which names
 * `$$x_min`. No user text can read or define a `$$` name.
 */
const axisBoundName = (axis: string, bound: string) => `$$${axis}_{${bound}}`;

/**
 * `rescale_x(t)` maps t to [0, 1] across the x axis's range; `x_min` and
 * `x_max` are its bounds. Likewise for y and z.
 * They read `$$x_min` etc., which each axis item's min and max define.
 */
const AXIS_HELPERS: IdentifiedParseable<
  ValidatedParseableObjs["assignment"]
>[] = AXES.flatMap((axis) => {
  const min = axisBoundName(axis, "min");
  const max = axisBoundName(axis, "max");
  return [
    {
      id: `${APP_OWNED_PREFIX}rescale_${axis}`,
      parseable: {
        type: "assignment" as const,
        lhs: `rescale_${axis}(t)`,
        rhs: `(t-${min})/(${max}-${min})`,
        appWritten: "all" as const,
      },
    },
    ...BOUNDS.map((bound) => ({
      id: `${APP_OWNED_PREFIX}${axis}_${bound}`,
      parseable: {
        type: "assignment" as const,
        lhs: `${axis}_{${bound}}`,
        rhs: axisBoundName(axis, bound),
        appWritten: "all" as const,
      },
    })),
  ];
});

export { APP_OWNED_PREFIX, AXIS_HELPERS, axisBoundName };

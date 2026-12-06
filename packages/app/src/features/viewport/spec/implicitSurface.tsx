import { useLayoutEffect, useMemo } from "react";
import { MathItemType as MIT } from "@math3d/mathitem-configs";
import { resetSampleFault } from "@math3d/validators";
import { useMathScope } from "@/store/scene/evaluation/useMathScope";
import {
  useFinalVisibility,
  useMathItemResults,
} from "@/store/scene/evaluation/mathScope";
import type { GraphicSpec } from "@math3d/viewport-spec";
import { implicitValues } from "@/features/viewport/shared/implicitValues";
import { baseStyle, sampleCount } from "./style";
import { useReportSpec } from "./collector";
import type { SpecComponent } from "./collector";

const IMPLICIT_PROPS = [
  "lhs",
  "rhs",
  "domain",
  "samples",
  "opacity",
  "shaded",
  "zBias",
  "zIndex",
] as const;

const ImplicitSurface: SpecComponent<MIT.ImplicitSurface> = ({ item }) => {
  const scope = useMathScope();
  const visible = useFinalVisibility(scope, item);
  const { lhs, rhs, domain, samples, opacity, shaded, zBias, zIndex } =
    useMathItemResults(scope, item, IMPLICIT_PROPS);
  const { color } = item.properties;
  // What a renderer samples, memoized apart from the spec: through a
  // style-only change it gets the `value` it has already sampled, and a new
  // one exactly when it samples again.
  const field = useMemo(() => {
    if (!lhs || !rhs || !domain) return null;
    const values = implicitValues(lhs, rhs);
    return {
      domain,
      samples: sampleCount(samples, 20),
      value: (x: number, y: number, z: number) => lhs(x, y, z) - rhs(x, y, z),
      ...(values && { values }),
    };
  }, [lhs, rhs, domain, samples]);
  const spec = useMemo<GraphicSpec | null>(() => {
    if (!visible || !field) return null;
    return {
      kind: "implicit",
      ...field,
      ...baseStyle({ opacity, zBias, zIndex }, color),
      shaded: shaded ?? true,
    };
  }, [visible, field, color, opacity, shaded, zBias, zIndex]);
  // Forget faults from samples a renderer no longer holds: it samples again
  // on a new `field`, and holds none while hidden. Before the report hands
  // it the spec.
  useLayoutEffect(() => {
    resetSampleFault(lhs);
    resetSampleFault(rhs);
  }, [lhs, rhs, field, visible]);
  useReportSpec(item.id, spec);
  return null;
};

export default ImplicitSurface;

import { useMemo } from "react";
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
    // Reset before sampling, and while hidden: a function that threw isn't
    // called again until reset, and an earlier fault isn't about these samples.
    resetSampleFault(lhs);
    resetSampleFault(rhs);
    if (!visible || !lhs || !rhs || !domain) return null;
    const values = implicitValues(lhs, rhs);
    return {
      domain,
      samples: sampleCount(samples, 20),
      value: (x: number, y: number, z: number) => lhs(x, y, z) - rhs(x, y, z),
      ...(values && { values }),
    };
  }, [visible, lhs, rhs, domain, samples]);
  const spec = useMemo<GraphicSpec | null>(() => {
    if (!field) return null;
    return {
      kind: "implicit",
      ...field,
      ...baseStyle({ opacity, zBias, zIndex }, color),
      shaded: shaded ?? true,
    };
  }, [field, color, opacity, shaded, zBias, zIndex]);
  useReportSpec(item.id, spec);
  return null;
};

export default ImplicitSurface;

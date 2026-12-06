import { useMemo } from "react";
import type { MathItem } from "@math3d/mathitem-configs";
import type { Parseable, ParseableArray } from "@math3d/parser";
import { useMathScope } from "@/store/scene/evaluation/useMathScope";
import { useMathResults } from "@/store/scene/evaluation/mathScope";
import {
  sampleFaultError,
  useSampleFaults,
} from "@/store/scene/evaluation/sampleFaults";

/** The parameter names of a stored item function; none for any other value. */
const paramsOf = (stored: unknown): string[] | undefined =>
  typeof stored === "object" && stored !== null && "params" in stored
    ? (stored.params as string[])
    : undefined;

/**
 * For each of `item`'s function properties in `names`, the error to show for
 * its sample fault, if it has one. `names` must keep its identity.
 */
export const useSampleFaultErrors = <K extends string>(
  item: MathItem,
  names: readonly K[],
): Partial<Record<K, Error>> => {
  const scope = useMathScope();
  const results = useMathResults(scope, item.id, names);
  const faults = useSampleFaults(names.map((name) => results[name]));
  const { properties } = item;
  return useMemo(() => {
    const errors: Partial<Record<K, Error>> = {};
    names.forEach((name, i) => {
      const fault = faults[i];
      const params = paramsOf(Reflect.get(properties, name));
      if (fault && params) errors[name] = sampleFaultError(fault, params);
    });
    return errors;
  }, [names, faults, properties]);
};

const DOMAIN = ["domain"] as const;
const NO_FUNCTIONS: unknown[] = [];

/**
 * The error to show for the sample faults of the range functions in `item`'s
 * `domain`: an `AggregateError` with each range's error at its index.
 * `undefined` when there are none, as for a domain of plain ranges.
 */
export const useDomainFaultError = (item: {
  id: string;
  properties: { domain: ParseableArray<Parseable> };
}): AggregateError | undefined => {
  const scope = useMathScope();
  const { domain } = useMathResults(scope, item.id, DOMAIN);
  const ranges = (domain as { value?: unknown[] } | undefined)?.value;
  const faults = useSampleFaults(ranges ?? NO_FUNCTIONS);
  const { items } = item.properties.domain;
  return useMemo(() => {
    if (!faults.some(Boolean)) return undefined;
    return new AggregateError(
      faults.map((fault, i) => {
        const params = paramsOf(items[i]);
        return fault && params ? sampleFaultError(fault, params) : undefined;
      }),
    );
  }, [faults, items]);
};

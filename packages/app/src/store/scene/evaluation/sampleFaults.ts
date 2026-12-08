import { useRef, useSyncExternalStore } from "react";
import { onSampleFaultChange, sampleFault } from "@math3d/validators";
import type { SampleFault } from "@math3d/validators";

type Faults = (SampleFault | undefined)[];

/** Whether two faults read the same: a graphic sampled again records anew. */
const sameFault = (a: SampleFault | undefined, b: SampleFault | undefined) =>
  a === b ||
  (!!a &&
    !!b &&
    a.error.message === b.error.message &&
    a.args.length === b.args.length &&
    a.args.every((arg, i) => Object.is(arg, b.args[i])));

/**
 * The current sample fault of each of `functions`; see `sampleFault`. The
 * same array until a fault reads differently.
 */
export const useSampleFaults = (functions: readonly unknown[]): Faults => {
  const latest = useRef<Faults>([]);
  return useSyncExternalStore(onSampleFaultChange, () => {
    const faults = functions.map(sampleFault);
    const same =
      faults.length === latest.current.length &&
      faults.every((fault, i) => sameFault(fault, latest.current[i]));
    if (!same) latest.current = faults;
    return latest.current;
  });
};

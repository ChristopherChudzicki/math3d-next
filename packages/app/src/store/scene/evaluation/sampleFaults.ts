import { useRef, useSyncExternalStore } from "react";
import { onSampleFaultChange, sampleFault } from "@math3d/validators";
import type { SampleFault } from "@math3d/validators";

// A fault can change while React renders, when a render samples the
// function; React may only be told afterwards.
const subscribe = (onChange: () => void) => {
  let subscribed = true;
  const leave = onSampleFaultChange(() =>
    queueMicrotask(() => {
      if (subscribed) onChange();
    }),
  );
  return () => {
    subscribed = false;
    leave();
  };
};

type Faults = (SampleFault | undefined)[];

/** The current sample fault of each of `functions`; see `sampleFault`. */
export const useSampleFaults = (functions: readonly unknown[]): Faults => {
  const latest = useRef<Faults>([]);
  return useSyncExternalStore(subscribe, () => {
    const faults = functions.map(sampleFault);
    const same =
      faults.length === latest.current.length &&
      faults.every((fault, i) => fault === latest.current[i]);
    if (!same) latest.current = faults;
    return latest.current;
  });
};

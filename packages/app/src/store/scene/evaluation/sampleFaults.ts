import { useRef, useSyncExternalStore } from "react";
import { onSampleFaultChange, sampleFault } from "@math3d/validators";
import type { SampleFault } from "@math3d/validators";

const formatArg = (arg: unknown) =>
  typeof arg === "number" ? String(Number(arg.toPrecision(3))) : String(arg);

/**
 * The error to show for `fault` on the field of a function with these
 * `params`: "At t = 0.31: …". A `$` parameter is a stand-in the user can't
 * read, so it is left out.
 */
export const sampleFaultError = (
  fault: SampleFault,
  params: readonly string[],
): Error => {
  const inputs = params
    .map((param, i) => ({
      name: param.replaceAll("\\", ""),
      value: formatArg(fault.args[i]),
    }))
    .filter(({ name }) => !name.startsWith("$"));
  const names = inputs.map(({ name }) => name).join(", ");
  const values = inputs.map(({ value }) => value).join(", ");
  const at =
    inputs.length === 1 ? `${names} = ${values}` : `(${names}) = (${values})`;
  return new Error(`At ${at}: ${fault.error.message}`);
};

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

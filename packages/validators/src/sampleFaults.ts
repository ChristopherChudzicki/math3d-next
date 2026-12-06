/** A sample where a validated function has no usable value. */
export type SampleFault = {
  /** What the function was called with. */
  args: unknown[];
  /** What it threw, or what is wrong with what it returned. */
  error: Error;
};

const faults = new WeakMap<object, SampleFault>();
const listeners = new Set<() => void>();

const notify = () => listeners.forEach((listener) => listener());

/** The first fault at a sample of `f` since `f` was validated or reset. */
export const sampleFault = (f: unknown): SampleFault | undefined =>
  typeof f === "function" ? faults.get(f) : undefined;

/**
 * Forgets `f`'s fault, so that the next one is recorded. For a caller about
 * to sample `f` somewhere new: a fault outside the new samples says nothing
 * about them.
 */
export const resetSampleFault = (f: unknown): void => {
  if (typeof f === "function" && faults.delete(f)) notify();
};

/**
 * Calls `listener` when any function's fault is recorded or reset, as it
 * happens: possibly mid-render. Returns a function that stops the calls.
 */
export const onSampleFaultChange = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

/** Whether `f` has a fault already, so that another needn't be described. */
export const hasSampleFault = (f: object): boolean => faults.has(f);

/** Records `fault` as `f`'s. `f` must have none. */
export const recordSampleFault = (f: object, fault: SampleFault): void => {
  faults.set(f, fault);
  notify();
};

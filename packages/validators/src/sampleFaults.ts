/** A sample where a validated function has no usable value. */
export type SampleFault = {
  /** What the function was called with. */
  args: unknown[];
  /** What it threw, or what is wrong with what it returned. */
  error: Error;
};

/** What a validated function's samples have shown since its last reset. */
export type Samples = {
  /** The one that threw, or else the first with a wrong shape. */
  fault?: SampleFault;
  /** Whether one threw, after which the function isn't called. */
  stopped: boolean;
};

const samplesOf = new WeakMap<object, Samples>();
const listeners = new Set<() => void>();

let pending = false;
// Later, and once for changes made together: a graphic can be sampled while
// React renders, when a listener must not update a component.
const notify = () => {
  if (pending) return;
  pending = true;
  queueMicrotask(() => {
    pending = false;
    listeners.forEach((listener) => listener());
  });
};

/** Makes `samples` what is read and reset through `f`. */
export const trackSamples = (f: object, samples: Samples): void => {
  samplesOf.set(f, samples);
};

/**
 * The sample where `f` threw, or else the first where it gave a wrong shape,
 * since `f` was validated or reset.
 */
export const sampleFault = (f: unknown): SampleFault | undefined =>
  typeof f === "function" ? samplesOf.get(f)?.fault : undefined;

/**
 * Forgets `f`'s fault, so that the next one is recorded, and has `f` called
 * again if it had thrown. For a caller about to sample `f` somewhere new: a
 * fault outside the new samples says nothing about them.
 */
export const resetSampleFault = (f: unknown): void => {
  const samples = typeof f === "function" ? samplesOf.get(f) : undefined;
  if (!samples) return;
  samples.stopped = false;
  if (!samples.fault) return;
  samples.fault = undefined;
  notify();
};

/**
 * Calls `listener` soon after any function's fault is recorded or reset.
 * Returns a function that stops the calls.
 */
export const onSampleFaultChange = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

/* eslint-disable no-param-reassign */
/**
 * Records a wrong shape at `args`, unless `samples` has a fault. `describe`
 * gives its error, and is called only then.
 */
export const recordWrongShape = (
  samples: Samples,
  args: unknown[],
  describe: () => Error,
): void => {
  if (samples.fault) return;
  samples.fault = { args, error: describe() };
  notify();
};

/**
 * Records that the function threw `error` at `args`, and stops it. This is
 * its fault even after a wrong shape: it is what ends the samples.
 */
export const recordThrow = (
  samples: Samples,
  args: unknown[],
  error: Error,
): void => {
  samples.stopped = true;
  samples.fault = { args, error };
  notify();
};
/* eslint-enable no-param-reassign */

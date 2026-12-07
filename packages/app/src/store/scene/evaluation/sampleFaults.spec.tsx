import { act, renderHook, waitFor } from "@testing-library/react";
import { resetSampleFault, validators } from "@math3d/validators";
import { useSampleFaults } from "./sampleFaults";

test("gives a function's fault once one is recorded, and none once it is reset", async () => {
  const f = validators.realFunc[1][1]((t: number) => {
    if (t > 20) throw new Error("no value");
    return t;
  });
  const { result } = renderHook(() => useSampleFaults([f]));
  expect(result.current).toEqual([undefined]);

  f(30);
  await waitFor(() =>
    expect(result.current).toEqual([
      { args: [30], error: new Error("no value") },
    ]),
  );

  resetSampleFault(f);
  await waitFor(() => expect(result.current).toEqual([undefined]));
});

test("keeps what it gave when a fault is recorded again at the same sample", async () => {
  const f = validators.realFunc[1][1]((t: number) => [t] as never);
  const { result } = renderHook(() => useSampleFaults([f]));
  f(30);
  await waitFor(() => expect(result.current[0]).toBeDefined());
  const first = result.current;

  // As a graphic sampled again, each frame of an animation.
  await act(async () => {
    resetSampleFault(f);
    f(30);
  });
  expect(result.current).toBe(first);
});

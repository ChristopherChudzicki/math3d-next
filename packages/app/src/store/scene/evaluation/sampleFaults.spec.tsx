import { renderHook, waitFor } from "@testing-library/react";
import { resetSampleFault, validators } from "@math3d/validators";
import { sampleFaultError, useSampleFaults } from "./sampleFaults";

test.each([
  { args: [0.31234], params: ["t"], message: "At t = 0.312: no value" },
  {
    args: [-1, 2],
    params: ["r", "\\theta"],
    message: "At (r, theta) = (-1, 2): no value",
  },
])("names the sample as $message", ({ args, params, message }) => {
  const fault = { args, error: new Error("no value") };
  expect(sampleFaultError(fault, params)).toEqual(new Error(message));
});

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

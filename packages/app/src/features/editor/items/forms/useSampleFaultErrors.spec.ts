import { sampleFaultError } from "./useSampleFaultErrors";

test.each([
  { args: [0.31234], params: ["t"], message: "At \\(t\\) = 0.312: no value" },
  {
    args: [-1, 2],
    params: ["r", "\\theta"],
    message: "At \\((r, \\theta)\\) = (-1, 2): no value",
  },
  // A half-typed parameter while the last function that parsed still faults.
  { args: [1], params: ["t_{}"], message: "At \\(t_{}\\) = 1: no value" },
])("names the sample as $message", ({ args, params, message }) => {
  const fault = { args, error: new Error("no value") };
  expect(sampleFaultError(fault, params)).toEqual(new Error(message));
});

import { MathScopeError } from "@math3d/mathscope";
import { sampleFaultError } from "./useSampleFaultErrors";

test.each([
  {
    args: [0.31234],
    params: ["t"],
    error: new Error("no value"),
    message: "At t = 0.312: no value",
    displayMessage: "At \\(t\\) = 0.312: no value",
  },
  {
    args: [-1, 2],
    params: ["r", "\\theta"],
    error: new MathScopeError(
      "Undefined symbol v_theta",
      "Undefined symbol \\(v_{\\theta}\\)",
    ),
    message: "At (r, theta) = (-1, 2): Undefined symbol v_theta",
    displayMessage:
      "At \\((r, \\theta)\\) = (-1, 2): Undefined symbol \\(v_{\\theta}\\)",
  },
])(
  "names the sample as $message",
  ({ args, params, error, message, displayMessage }) => {
    expect(sampleFaultError({ args, error }, params)).toMatchObject({
      message,
      displayMessage,
    });
  },
);

/** A failure reported as its message alone, with no stack trace. */
export class ReportedError extends Error {
  override name = "ReportedError";
}

export const signInAgain = () =>
  new ReportedError(
    "Your sign-in is no longer valid. Run `math3d login` again.",
  );

/** A failure reported as its message alone, with no stack trace. */
export class ReportedError extends Error {
  override name = "ReportedError";
}

/** No answer came back from the server, as when the network drops. */
export class UnreachableError extends ReportedError {
  override name = "UnreachableError";
}

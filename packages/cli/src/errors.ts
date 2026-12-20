/** A failure to report as its message alone, with no stack trace. */
export class CliError extends Error {
  override name = "CliError";
}

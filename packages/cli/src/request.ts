import { UnreachableError } from "./errors.ts";

/** `fetch`, with a network failure reported as one line. */
export const request: typeof fetch = (input, init) =>
  fetch(input, init).catch((error: Error) => {
    // Node's fetch puts the network error in `cause`, and a refused
    // connection there can have a code and no message.
    const cause = (error.cause ?? error) as NodeJS.ErrnoException;
    const { origin } = new URL(input instanceof Request ? input.url : input);
    throw new UnreachableError(
      `Could not reach ${origin}: ${cause.message || cause.code}`,
    );
  });

/** `error`'s `displayMessage`, or else its `message`. */
export const displayMessageOf = (error: Error): string =>
  "displayMessage" in error && typeof error.displayMessage === "string"
    ? error.displayMessage
    : error.message;

/**
 * An error that may carry `displayMessage`: its message for a user, with
 * names written for display. `message` keeps the names as they are.
 */
export class MathScopeError extends Error {
  displayMessage?: string;

  /** Given an error, takes its message and its `displayMessage`. */
  constructor(msg: string | Error, displayMessage?: string) {
    super(typeof msg === "string" ? msg : msg.message);
    const display =
      displayMessage ??
      (typeof msg === "string" ? undefined : displayMessageOf(msg));
    if (display !== undefined) this.displayMessage = display;
  }
}

export class EvaluationError extends MathScopeError {}

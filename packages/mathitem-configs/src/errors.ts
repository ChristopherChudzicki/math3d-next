import { EvaluationError } from "@math3d/mathscope";

/**
 * A value over a field's limit: the field shows this error, and the item draws
 * at `value`. An `EvaluationError` because the parser rewraps any other error
 * an expression's validator throws, dropping `value`.
 */
class ClampedError extends EvaluationError {
  constructor(
    message: string,
    readonly value: number,
  ) {
    super(message);
  }
}

export { ClampedError };

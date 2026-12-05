import { DetailedAssignmentError } from "@math3d/parser";

/**
 * The error to show on a field that edits only a definition's right side:
 * that side's error, when the definition has one.
 */
const rhsError = (error?: Error): Error | undefined =>
  error instanceof DetailedAssignmentError ? error.rhs ?? error : error;

export default rhsError;

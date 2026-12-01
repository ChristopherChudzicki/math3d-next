import { useState } from "react";
import * as Sentry from "@sentry/react";
import { isApiFailure } from "@math3d/api";
import { failureMessage } from "@/util/failureCopy";

/**
 * Runs an async submit handler for a Base UI `Form`'s `onFormSubmit`. A
 * rejection becomes `error`, a message for the whole form, and is reported to
 * Sentry unless it's an API failure, which the mutation cache reports.
 */
const useFormSubmit = <Values>(onSubmit: (values: Values) => Promise<void>) => {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const onFormSubmit = async (values: Values) => {
    setError(null);
    setIsSubmitting(true);
    try {
      await onSubmit(values);
    } catch (err) {
      setError(failureMessage(err));
      // Nothing awaits this handler, so rethrowing would reach Sentry only as
      // an unhandled rejection.
      if (!isApiFailure(err)) Sentry.captureException(err);
    } finally {
      setIsSubmitting(false);
    }
  };
  return { onFormSubmit, isSubmitting, error };
};

export { useFormSubmit };

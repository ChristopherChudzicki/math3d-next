import { useState } from "react";
import * as Sentry from "@sentry/react";
import { isApiFailure } from "@math3d/api";
import { failureMessage } from "@/util/failureCopy";

/**
 * Props for `Dialog.Form` that run an async submit. A rejection becomes
 * `error`, a message for the whole form, and is reported to Sentry unless it's
 * an API failure, which the mutation cache reports.
 */
const useFormSubmit = <Values>(onSubmit: (values: Values) => Promise<void>) => {
  const [error, setError] = useState<string | null>(null);
  // Set within the submit event, so a second click already sees it; a
  // mutation's isPending updates a tick later.
  const [submitting, setSubmitting] = useState(false);
  const formProps = {
    // Capture runs before Form's own submit handler, so an attempt its
    // validation blocks clears the error too.
    onSubmitCapture: () => setError(null),
    onFormSubmit: async (values: Values) => {
      setSubmitting(true);
      try {
        await onSubmit(values);
      } catch (err) {
        setError(failureMessage(err));
        // Nothing awaits this handler, so rethrowing would reach Sentry only
        // as an unhandled rejection.
        if (!isApiFailure(err)) Sentry.captureException(err);
      } finally {
        setSubmitting(false);
      }
    },
  };
  return { formProps, error, submitting };
};

export default useFormSubmit;

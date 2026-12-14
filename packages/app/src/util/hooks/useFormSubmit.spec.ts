import { expect, test } from "vitest";
import { act, renderHook } from "@testing-library/react";
import * as Sentry from "@sentry/react";
import { ApiError } from "@math3d/api";
import { DEFAULT_ERROR_COPY, TOO_LARGE_COPY } from "@/util/failureCopy";
import useFormSubmit from "./useFormSubmit";

test("a non-API failure shows the generic message and is reported", async () => {
  const err = new Error("bug");
  const { result } = renderHook(() => useFormSubmit(() => Promise.reject(err)));

  await act(() => result.current.formProps.onFormSubmit({}));

  expect(result.current.error).toBe(DEFAULT_ERROR_COPY);
  expect(Sentry.captureException).toHaveBeenCalledWith(err);
});

test("a 413 says the scene is too large", async () => {
  const err = new ApiError(413, {}, new Response(null, { status: 413 }));
  const { result } = renderHook(() => useFormSubmit(() => Promise.reject(err)));

  await act(() => result.current.formProps.onFormSubmit({}));

  expect(result.current.error).toBe(TOO_LARGE_COPY);
});

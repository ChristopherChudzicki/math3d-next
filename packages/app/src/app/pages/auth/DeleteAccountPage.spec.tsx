import { test, expect } from "vitest";
import * as Sentry from "@sentry/react";
import { http, HttpResponse } from "msw/http";
import { delay } from "msw/utils/delay";
import { UNREACHABLE_COPY } from "@/util/failureCopy";
import { server } from "@math3d/mock-api/node";
import { mockAuth, urls } from "@math3d/mock-api";
import {
  countRequests,
  expectToast,
  renderTestApp,
  screen,
  user,
  waitFor,
  within,
} from "@/test_util";
import { goBack, navigateTo } from "@/test_util/routerTesting";

const FORBIDDEN_TOAST =
  "Your sign-in couldn’t be verified, so nothing was deleted. Try again.";

test("If not authenticated, switches to the sign-in dialog", async () => {
  const { location } = await renderTestApp("/?overlay=delete-account");
  // Not stacked: whoever signs in might be a different account.
  await waitFor(() => expect(location.current.search).toBe("?signin="));
  expect(screen.queryByRole("dialog", { name: "Delete Account" })).toBe(null);
});

test("deleting your own account does not redirect to login", async () => {
  const { location } = await renderTestApp("/?overlay=delete-account", {
    isAuthenticated: true,
  });
  const dialog = await screen.findByRole("dialog", {
    name: "Delete Account",
  });
  await user.type(
    within(dialog).getByLabelText("Confirm"),
    "Yes, permanently delete",
  );
  await user.click(
    within(dialog).getByRole("button", { name: "Delete Account" }),
  );
  // Deleting signs you out; the "Account Deleted" notice must show — not login.
  await screen.findByRole("heading", { name: "Account Deleted" });
  expect(location.current.search).not.toContain("signin");
});

test("opens on the confirmation field", async () => {
  await renderTestApp("/?overlay=delete-account", { isAuthenticated: true });
  const dialog = await screen.findByRole("dialog", {
    name: "Delete Account",
  });

  await waitFor(() =>
    expect(within(dialog).getByLabelText("Confirm")).toHaveFocus(),
  );
});

test("the wrong confirmation phrase does not delete the account", async () => {
  const deletes = countRequests("DELETE", "/v1/me/");
  await renderTestApp("/?overlay=delete-account", { isAuthenticated: true });
  const dialog = await screen.findByRole("dialog", {
    name: "Delete Account",
  });

  const confirm = within(dialog).getByLabelText("Confirm");
  await user.type(confirm, "yes delete it");
  await user.click(
    within(dialog).getByRole("button", { name: "Delete Account" }),
  );

  // Validation failing is the positive signal: the dialog staying mounted is
  // also what a still-in-flight deletion looks like.
  await waitFor(() => expect(confirm).toBeInvalid());
  expect(dialog).toBeInTheDocument();
  expect(deletes.count).toBe(0);
});

test("a failed deletion surfaces the error instead of silently reopening", async () => {
  server.use(
    http.delete("*/v1/me/", () =>
      HttpResponse.json({ detail: "boom" }, { status: 500 }),
    ),
  );
  await renderTestApp("/?overlay=delete-account", { isAuthenticated: true });
  const dialog = await screen.findByRole("dialog", {
    name: "Delete Account",
  });

  await user.type(
    within(dialog).getByLabelText("Confirm"),
    "Yes, permanently delete",
  );
  await user.click(
    within(dialog).getByRole("button", { name: "Delete Account" }),
  );

  // The confirmation phrase is the form's only field, so a server-side failure
  // has no field to attach to and is invisible unless the form's error renders.
  expect(
    await within(dialog).findByText(/something went wrong/i),
  ).toBeVisible();
  expect(Sentry.captureException).toHaveBeenCalledWith(
    expect.objectContaining({ status: 500 }),
    expect.anything(),
  );
  expect(Sentry.captureException).toHaveBeenCalledTimes(1);
});

test("a resubmit with the wrong phrase clears a failed deletion's error", async () => {
  server.use(
    http.delete("*/v1/me/", () =>
      HttpResponse.json({ detail: "boom" }, { status: 500 }),
    ),
  );
  await renderTestApp("/?overlay=delete-account", { isAuthenticated: true });
  const dialog = await screen.findByRole("dialog", {
    name: "Delete Account",
  });
  const confirm = within(dialog).getByLabelText("Confirm");
  const submit = within(dialog).getByRole("button", { name: "Delete Account" });
  await user.type(confirm, "Yes, permanently delete");
  await user.click(submit);
  const error = await within(dialog).findByText(/something went wrong/i);

  await user.type(confirm, "!");
  await waitFor(() => expect(confirm).toBeInvalid());
  await user.click(submit);

  expect(error).not.toBeInTheDocument();
});

test("a deletion that can't reach the server says so", async () => {
  server.use(http.delete("*/v1/me/", () => HttpResponse.error()));
  await renderTestApp("/?overlay=delete-account", { isAuthenticated: true });
  const dialog = await screen.findByRole("dialog", {
    name: "Delete Account",
  });

  await user.type(
    within(dialog).getByLabelText("Confirm"),
    "Yes, permanently delete",
  );
  await user.click(
    within(dialog).getByRole("button", { name: "Delete Account" }),
  );

  expect(await within(dialog).findByText(UNREACHABLE_COPY)).toBeVisible();
});

test("a 403 sends the user to sign in again instead of a generic failure", async () => {
  // Drop the session as well as answering 403: the refetch the 403 triggers is
  // what the redirect reads, and a session that is still good there would keep
  // the dialog where it is.
  server.use(
    http.delete("*/v1/me/", () => {
      mockAuth.setCurrentUser(null);
      return HttpResponse.json({ detail: "Forbidden." }, { status: 403 });
    }),
  );
  const { location } = await renderTestApp("/?overlay=delete-account", {
    isAuthenticated: true,
  });
  const dialog = await screen.findByRole("dialog", {
    name: "Delete Account",
  });

  await user.type(
    within(dialog).getByLabelText("Confirm"),
    "Yes, permanently delete",
  );
  await user.click(
    within(dialog).getByRole("button", { name: "Delete Account" }),
  );

  await waitFor(() => expect(location.current.search).toBe("?signin="));
  await expectToast(FORBIDDEN_TOAST);
  expect(Sentry.captureException).not.toHaveBeenCalled();
});

test("a 403 with the session intact keeps the dialog open under the toast", async () => {
  // A CSRF token that didn't check out: the session is still good, so there
  // is no sign-in to switch to, and the user can try again.
  server.use(
    http.delete("*/v1/me/", () =>
      HttpResponse.json({ detail: "Forbidden." }, { status: 403 }),
    ),
    // Outlasts React Query's next render, as a real re-check does; the
    // resolver returns nothing, so the default handler answers.
    http.get(urls.auth.me, () => delay(20)),
  );
  const { location } = await renderTestApp("/?overlay=delete-account", {
    isAuthenticated: true,
  });
  const dialog = await screen.findByRole("dialog", {
    name: "Delete Account",
  });
  await user.type(
    within(dialog).getByLabelText("Confirm"),
    "Yes, permanently delete",
  );
  await user.click(
    within(dialog).getByRole("button", { name: "Delete Account" }),
  );

  await expectToast(FORBIDDEN_TOAST);
  // The same dialog, never remounted: the typed phrase is still there.
  expect(dialog).toBeInTheDocument();
  expect(within(dialog).getByLabelText("Confirm")).toHaveValue(
    "Yes, permanently delete",
  );
  expect(location.current.search).toBe("?overlay=delete-account");

  // Dismissing the toast is a press outside the dialog; it mustn't close it.
  // Close stays aria-hidden until hovering expands the toast.
  const region = screen.getByRole("region", { name: "Notifications" });
  await user.hover(within(region).getByText(FORBIDDEN_TOAST));
  await user.click(within(region).getByRole("button", { name: "Dismiss" }));
  await waitFor(() =>
    expect(within(region).queryByText(FORBIDDEN_TOAST)).toBeNull(),
  );
  expect(dialog).toBeInTheDocument();
});

test("a successful retry after a 403 clears the toast", async () => {
  server.use(
    http.delete(
      "*/v1/me/",
      () => HttpResponse.json({ detail: "Forbidden." }, { status: 403 }),
      { once: true },
    ),
  );
  await renderTestApp("/?overlay=delete-account", { isAuthenticated: true });
  const dialog = await screen.findByRole("dialog", {
    name: "Delete Account",
  });
  await user.type(
    within(dialog).getByLabelText("Confirm"),
    "Yes, permanently delete",
  );
  const submit = within(dialog).getByRole("button", { name: "Delete Account" });
  await user.click(submit);
  await expectToast(FORBIDDEN_TOAST);

  await user.click(submit);

  await screen.findByRole("alertdialog", { name: "Account Deleted" });
  const region = screen.getByRole("region", { name: "Notifications" });
  await waitFor(() =>
    expect(within(region).queryByText(FORBIDDEN_TOAST)).toBeNull(),
  );
});

test("while the delete is in flight, the dialog can't be closed", async () => {
  let release: () => void = () => {};
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  server.use(
    http.delete("*/v1/me/", async () => {
      await gate;
      return HttpResponse.json({ detail: "late" }, { status: 500 });
    }),
  );
  const { location } = await renderTestApp("/?overlay=delete-account", {
    isAuthenticated: true,
  });
  const dialog = await screen.findByRole("dialog", {
    name: "Delete Account",
  });
  await user.type(
    within(dialog).getByLabelText("Confirm"),
    "Yes, permanently delete",
  );
  const submit = within(dialog).getByRole("button", {
    name: "Delete Account",
  });
  await user.click(submit);

  await waitFor(() => expect(submit).toHaveAttribute("aria-disabled", "true"));
  expect(within(dialog).getByRole("button", { name: "Close" })).toBeDisabled();
  expect(within(dialog).getByRole("button", { name: "Cancel" })).toBeDisabled();
  await user.keyboard("{Escape}");
  expect(dialog).toBeInTheDocument();
  expect(location.current.search).toBe("?overlay=delete-account");

  release();
  await waitFor(() => expect(submit).not.toHaveAttribute("aria-disabled"));
  await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
  await waitFor(() =>
    expect(location.current.search).not.toContain("overlay="),
  );
});

test("My Scenes in the warning opens the user's scene list", async () => {
  const { location } = await renderTestApp("/?overlay=delete-account", {
    isAuthenticated: true,
  });
  const dialog = await screen.findByRole("dialog", {
    name: "Delete Account",
  });

  await user.click(within(dialog).getByRole("button", { name: "My Scenes" }));

  expect(location.current.search).toBe("?overlay=scenes&list=me");
});

test("reopening starts with an empty confirmation", async () => {
  const { location, router } = await renderTestApp("/?overlay=delete-account", {
    isAuthenticated: true,
  });
  const dialog = await screen.findByRole("dialog", {
    name: "Delete Account",
  });
  await user.type(within(dialog).getByLabelText("Confirm"), "abc");
  await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
  await waitFor(() => expect(location.current.search).toBe(""));

  await navigateTo(router, "/?overlay=delete-account");

  const reopened = await screen.findByRole("dialog", {
    name: "Delete Account",
  });
  expect(within(reopened).getByLabelText("Confirm")).toHaveValue("");
});

test("Back to the dialog after a delete sends the user to sign in", async () => {
  const { location, router } = await renderTestApp("/?overlay=delete-account", {
    isAuthenticated: true,
  });
  const dialog = await screen.findByRole("dialog", {
    name: "Delete Account",
  });
  await user.type(
    within(dialog).getByLabelText("Confirm"),
    "Yes, permanently delete",
  );
  await user.click(
    within(dialog).getByRole("button", { name: "Delete Account" }),
  );
  await screen.findByRole("heading", { name: "Account Deleted" });
  await waitFor(() => expect(location.current.search).toBe(""));

  await goBack(router);

  await waitFor(() => expect(location.current.search).toBe("?signin="));
  expect(screen.queryByRole("dialog", { name: "Delete Account" })).toBe(null);
});

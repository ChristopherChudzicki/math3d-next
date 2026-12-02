import { test, expect, vi } from "vitest";
import * as Sentry from "@sentry/react";

type Transport = ReturnType<NonNullable<Sentry.BrowserOptions["transport"]>>;
type Envelope = Parameters<Transport["send"]>[0];
const envelopes: Envelope[] = [];

// The real SDK, with a transport that records envelopes instead of sending them.
vi.mock("@sentry/react", async (importOriginal) => {
  const actual = await importOriginal<typeof Sentry>();
  return {
    ...actual,
    init: (options: Sentry.BrowserOptions) =>
      actual.init({
        ...options,
        transport: (): Transport => ({
          send: async (envelope) => {
            envelopes.push(envelope);
            return {};
          },
          flush: async () => true,
        }),
      }),
  };
});

vi.stubEnv("VITE_SENTRY_DSN", "https://abc123@o1.ingest.sentry.io/42");
await import("./sentry");

const sentEvents = () =>
  envelopes.flatMap(([, items]) =>
    items.flatMap(([header, payload]) =>
      header.type === "event" ? [payload as Sentry.Event] : [],
    ),
  );

test("asks Sentry not to infer the user's IP address", () => {
  expect(Sentry.getClient()?.getSdkMetadata()?.sdk?.settings?.infer_ip).toBe(
    "never",
  );
});

test("an info-level message carries no synthetic exception", async () => {
  Sentry.captureMessage("x", { level: "info" });
  await Sentry.flush();
  const [event] = sentEvents();
  expect(event).toMatchObject({ message: "x", level: "info" });
  expect(event.exception).toBeUndefined();
});

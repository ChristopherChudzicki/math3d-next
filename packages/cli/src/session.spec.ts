import { expect, test } from "vitest";
import { loadTokens, saveTokens } from "./credentials.ts";
import { CliError } from "./errors.ts";
import { getAccessToken } from "./session.ts";
import {
  fakeClock,
  fakeFetch,
  formOf,
  jsonResponse,
  makeConfig,
  makeTokens,
} from "./test_util/index.ts";

test("a token with time left is used as is", async () => {
  const config = makeConfig();
  const clock = fakeClock();
  const tokens = makeTokens({ expiresAt: clock.now() + 10 * 60_000 });
  saveTokens(config, tokens);
  const fetch = fakeFetch();

  expect(await getAccessToken(config, fetch, clock)).toBe(tokens.accessToken);
  expect(fetch).not.toHaveBeenCalled();
});

test("a token about to expire is refreshed, and the new pair is saved", async () => {
  const config = makeConfig();
  const clock = fakeClock();
  const tokens = makeTokens({ expiresAt: clock.now() + 30_000 });
  saveTokens(config, tokens);
  const fetch = fakeFetch(
    jsonResponse({
      access_token: "new-access",
      refresh_token: "new-refresh",
      expires_in: 3600,
    }),
  );

  expect(await getAccessToken(config, fetch, clock)).toBe("new-access");
  expect(formOf(fetch).refresh_token).toBe(tokens.refreshToken);
  // The server has retired the old refresh token, so the new one must be kept.
  expect(loadTokens(config)?.refreshToken).toBe("new-refresh");
});

test("a refused refresh ends the login and says to sign in again", async () => {
  const config = makeConfig();
  const clock = fakeClock();
  saveTokens(config, makeTokens({ expiresAt: clock.now() - 1 }));
  const fetch = fakeFetch(jsonResponse({ error: "invalid_grant" }, 400));

  await expect(getAccessToken(config, fetch, clock)).rejects.toThrow(
    /math3d login/,
  );
  expect(loadTokens(config)).toBeUndefined();
});

test("with no login, says to sign in", async () => {
  await expect(
    getAccessToken(makeConfig(), fakeFetch(), fakeClock()),
  ).rejects.toThrow(CliError);
});

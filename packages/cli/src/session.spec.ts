import { expect, test } from "vitest";
import { loadTokens, saveTokens } from "./credentials.ts";
import { getAccessToken } from "./session.ts";
import {
  fakeClock,
  stubFetch,
  formOf,
  jsonResponse,
  makeConfig,
  makeTokens,
} from "./test_util/index.ts";

/** A config with a stored login whose access token has just expired. */
function makeExpiredLogin() {
  const config = makeConfig();
  const clock = fakeClock();
  const tokens = makeTokens({ expiresAt: clock.now() - 1 });
  saveTokens(config, tokens);
  return { config, clock, tokens };
}

test("a token with time left is used as is", async () => {
  const config = makeConfig();
  const clock = fakeClock();
  const tokens = makeTokens({ expiresAt: clock.now() + 10 * 60_000 });
  saveTokens(config, tokens);
  const fetch = stubFetch();

  expect(await getAccessToken(config, clock)).toBe(tokens.accessToken);
  expect(fetch).not.toHaveBeenCalled();
});

test("a token about to expire is refreshed, and the new pair is saved", async () => {
  const config = makeConfig();
  const clock = fakeClock();
  const tokens = makeTokens({ expiresAt: clock.now() + 30_000 });
  saveTokens(config, tokens);
  const fetch = stubFetch(
    jsonResponse({
      access_token: "new-access",
      refresh_token: "new-refresh",
      expires_in: 3600,
    }),
  );

  expect(await getAccessToken(config, clock)).toBe("new-access");
  expect((await formOf(fetch.requests[0])).refresh_token).toBe(
    tokens.refreshToken,
  );
  // The server has retired the old refresh token, so the new one must be kept.
  expect(loadTokens(config)?.refreshToken).toBe("new-refresh");
});

test("a refused refresh ends the login and says to sign in again", async () => {
  const { config, clock } = makeExpiredLogin();
  stubFetch(jsonResponse({ error: "invalid_grant" }, 400));

  await expect(getAccessToken(config, clock)).rejects.toThrow(
    /math3d auth login/,
  );
  expect(loadTokens(config)).toBeUndefined();
});

test("a refresh the server could not answer keeps the login", async () => {
  const { config, clock, tokens } = makeExpiredLogin();
  stubFetch(jsonResponse({}, 503));

  await expect(getAccessToken(config, clock)).rejects.toThrow(/503/);
  expect(loadTokens(config)).toEqual(tokens);
});

test("a refresh refused because another run refreshed first waits for that run's token", async () => {
  const { config, clock } = makeExpiredLogin();
  const theirs = makeTokens();
  stubFetch(jsonResponse({ error: "invalid_grant" }, 400));
  // The other run saves a moment after the server retires the old token.
  clock.sleep = async () => saveTokens(config, theirs);

  expect(await getAccessToken(config, clock)).toBe(theirs.accessToken);
  expect(loadTokens(config)).toEqual(theirs);
});

test("with no login, says to sign in", async () => {
  await expect(getAccessToken(makeConfig(), fakeClock())).rejects.toThrow(
    /math3d auth login/,
  );
});

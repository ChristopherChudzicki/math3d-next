import type { Config } from "./config.ts";
import { clearTokens, loadTokens, saveTokens } from "./credentials.ts";
import { CliError } from "./errors.ts";
import { OAuthError, refreshTokens, type Clock } from "./oauth.ts";

/** Refresh an access token this close to its expiry, not only after it. */
const EXPIRY_MARGIN_MS = 60_000;

/** The stored login's access token, refreshed first if it is about to expire. */
export async function getAccessToken(
  config: Config,
  fetch: typeof globalThis.fetch,
  clock: Clock,
): Promise<string> {
  const tokens = loadTokens(config);
  if (!tokens) {
    throw new CliError("Not signed in. Run `math3d login` first.");
  }
  if (tokens.expiresAt - clock.now() > EXPIRY_MARGIN_MS) {
    return tokens.accessToken;
  }
  try {
    const refreshed = await refreshTokens(
      config.apiUrl,
      tokens.refreshToken,
      fetch,
      clock,
    );
    saveTokens(config, refreshed);
    return refreshed.accessToken;
  } catch (error) {
    if (!(error instanceof OAuthError)) throw error;
    clearTokens(config);
    throw new CliError("Your sign-in has expired. Run `math3d login` again.");
  }
}

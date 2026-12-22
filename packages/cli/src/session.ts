import type { Config } from "./config.ts";
import { clearTokens, loadTokens, saveTokens } from "./credentials.ts";
import { ReportedError } from "./errors.ts";
import { OAuthError, refreshTokens, type Clock } from "./oauth.ts";

/** Refresh an access token this close to its expiry, not only after it. */
const EXPIRY_MARGIN_MS = 60_000;

/** How long another run gets, after it refreshes, to save its new tokens. */
const OTHER_RUN_SAVE_MS = 1000;

/** The stored login's access token, refreshed first if it is about to expire. */
export async function getAccessToken(
  config: Config,
  clock: Clock,
): Promise<string> {
  const tokens = loadTokens(config);
  if (!tokens) {
    throw new ReportedError("Not signed in. Run `math3d auth login` first.");
  }
  if (tokens.expiresAt - clock.now() > EXPIRY_MARGIN_MS) {
    return tokens.accessToken;
  }
  try {
    const refreshed = await refreshTokens(
      config.apiUrl,
      tokens.refreshToken,
      clock,
    );
    saveTokens(config, refreshed);
    return refreshed.accessToken;
  } catch (error) {
    // Any other failure, a server error say, leaves the login as it is.
    if (!(error instanceof OAuthError && error.code === "invalid_grant")) {
      throw error;
    }
    // Another run refreshing first also retires the token this one sent, a
    // moment before it saves its own.
    await clock.sleep(OTHER_RUN_SAVE_MS);
    const current = loadTokens(config);
    if (current && current.refreshToken !== tokens.refreshToken) {
      return current.accessToken;
    }
    clearTokens(config);
    throw new ReportedError(
      `Your sign-in is no longer valid: it expired, was revoked, or was used from a copy of ${config.credentialsFile}. Run \`math3d auth login\` again.`,
    );
  }
}

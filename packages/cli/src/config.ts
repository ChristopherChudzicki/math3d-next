import * as os from "node:os";
import * as path from "node:path";
import { ReportedError } from "./errors.ts";

export type Config = {
  /** The API's origin, which is also the OAuth server. */
  apiUrl: string;
  /** The web app's origin, for the scene links the CLI prints. */
  appUrl: string;
  credentialsFile: string;
};

const withoutTrailingSlash = (url: string) => url.replace(/\/+$/, "");

const LOCAL_HOSTS = /^(localhost|.*\.localhost|127\.0\.0\.1|\[::1\])$/;

/** The origin tokens are sent to: https, or http on this computer. */
function apiOrigin(value: string): string {
  if (!URL.canParse(value)) {
    throw new ReportedError(`MATH3D_API_URL is not a URL: ${value}`);
  }
  const url = new URL(value);
  const local = url.protocol === "http:" && LOCAL_HOSTS.test(url.hostname);
  if (url.protocol !== "https:" && !local) {
    throw new ReportedError(
      `MATH3D_API_URL must be https, except on localhost: ${value}`,
    );
  }
  return url.origin;
}

/** Production by default; `MATH3D_API_URL` and `MATH3D_APP_URL` override. */
export function readConfig(): Config {
  const { env } = process;
  const configHome = env.XDG_CONFIG_HOME || path.join(os.homedir(), ".config");
  return {
    apiUrl: apiOrigin(env.MATH3D_API_URL || "https://api.math3d.org"),
    // ADR-0011 (Proposed) redirects this host to www.math3d.org, keeping the
    // path.
    appUrl: withoutTrailingSlash(
      env.MATH3D_APP_URL || "https://next.math3d.org",
    ),
    credentialsFile: path.join(configHome, "math3d", "credentials.json"),
  };
}

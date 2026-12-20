import * as os from "node:os";
import * as path from "node:path";

export type Config = {
  /** The API's origin, which is also the OAuth server. */
  apiUrl: string;
  /** The web app's origin, for the scene links the CLI prints. */
  appUrl: string;
  credentialsFile: string;
};

const withoutTrailingSlash = (url: string) => url.replace(/\/+$/, "");

/** Production by default; `MATH3D_API_URL` and `MATH3D_APP_URL` override. */
export function readConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const configHome = env.XDG_CONFIG_HOME || path.join(os.homedir(), ".config");
  return {
    apiUrl: withoutTrailingSlash(
      env.MATH3D_API_URL || "https://api.math3d.org",
    ),
    // After the cutover this host redirects to www.math3d.org, keeping the
    // path (ADR-0011).
    appUrl: withoutTrailingSlash(
      env.MATH3D_APP_URL || "https://next.math3d.org",
    ),
    credentialsFile: path.join(configHome, "math3d", "credentials.json"),
  };
}

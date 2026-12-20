import * as fs from "node:fs";
import * as path from "node:path";
import type { Config } from "./config.ts";

export type Tokens = {
  accessToken: string;
  refreshToken: string;
  /** When the access token stops working, in ms since the epoch. */
  expiresAt: number;
};

/** The file holds one login per API origin, so dev and production coexist. */
type CredentialsFile = Record<string, Tokens>;

function readFile(config: Config): CredentialsFile {
  try {
    return JSON.parse(fs.readFileSync(config.credentialsFile, "utf8"));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return {};
    throw error;
  }
}

function writeFile(config: Config, contents: CredentialsFile): void {
  const file = config.credentialsFile;
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  fs.writeFileSync(file, `${JSON.stringify(contents, null, 2)}\n`, {
    mode: 0o600,
  });
  // `mode` above only applies when the write creates the file.
  fs.chmodSync(file, 0o600);
}

export function loadTokens(config: Config): Tokens | undefined {
  return readFile(config)[config.apiUrl];
}

export function saveTokens(config: Config, tokens: Tokens): void {
  writeFile(config, { ...readFile(config), [config.apiUrl]: tokens });
}

export function clearTokens(config: Config): void {
  const { [config.apiUrl]: removed, ...rest } = readFile(config);
  if (removed) writeFile(config, rest);
}

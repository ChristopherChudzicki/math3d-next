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

/** A file that isn't a JSON object counts as no logins; a login replaces it. */
function readFile(config: Config): CredentialsFile {
  let text: string;
  try {
    text = fs.readFileSync(config.credentialsFile, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return {};
    throw error;
  }
  try {
    const contents: unknown = JSON.parse(text);
    return contents && typeof contents === "object"
      ? (contents as CredentialsFile)
      : {};
  } catch {
    return {};
  }
}

function writeFile(config: Config, contents: CredentialsFile): void {
  const file = config.credentialsFile;
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  // Written whole and renamed into place, so another run reading the file
  // never sees half of it.
  const temporary = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(temporary, `${JSON.stringify(contents, null, 2)}\n`, {
    mode: 0o600,
  });
  fs.renameSync(temporary, file);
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

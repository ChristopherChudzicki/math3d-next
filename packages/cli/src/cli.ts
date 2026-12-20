/**
 * Posts scenes to a math3d account (ADR-0013). Usage: README.md.
 *
 *   node packages/cli/src/cli.ts <command>
 */
import * as fs from "node:fs";
import { defineCommand, runMain } from "citty";
import { readConfig } from "./config.ts";
import { clearTokens, loadTokens, saveTokens } from "./credentials.ts";
import { ReportedError } from "./errors.ts";
import {
  OAuthError,
  pollForTokens,
  revokeToken,
  startDeviceFlow,
  systemClock,
} from "./oauth.ts";
import {
  createScene,
  updateScene,
  type SceneCreate,
  type ScenePatch,
} from "./scenes.ts";
import { getAccessToken } from "./session.ts";

const fetch: typeof globalThis.fetch = (...args) =>
  globalThis.fetch(...args).catch((error: Error) => {
    // Node's fetch puts the network error in `cause`, and a refused
    // connection there can have a code and no message.
    const cause = (error.cause ?? error) as NodeJS.ErrnoException;
    throw new ReportedError(
      `Could not reach ${readConfig().apiUrl}: ${cause.message || cause.code}`,
    );
  });

/** Results go to stdout as JSON, for a caller to parse; the rest to stderr. */
const say = (message: string) => process.stderr.write(`${message}\n`);
const result = (value: unknown) =>
  process.stdout.write(`${JSON.stringify(value, null, 2)}\n`);

function readJson(file: string): unknown {
  try {
    return JSON.parse(fs.readFileSync(file === "-" ? 0 : file, "utf8"));
  } catch (error) {
    throw new ReportedError(
      `Could not read JSON from ${file}: ${(error as Error).message}`,
    );
  }
}

/** Runs a command, reporting an expected failure as one line. */
const reporting =
  <Context>(run: (context: Context) => Promise<void>) =>
  async (context: Context) => {
    try {
      await run(context);
    } catch (error) {
      if (!(error instanceof ReportedError)) throw error;
      say(error.message);
      process.exitCode = 1;
    }
  };

/** How `login` words the ways a code ends without being approved. */
const NOT_APPROVED: Record<string, string> = {
  access_denied: "The request was denied in the browser.",
  expired_token: "The code was not approved in time. Run `math3d login` again.",
  // The server has forgotten the code, as it does when the code expires.
  invalid_grant: "The code was not approved in time. Run `math3d login` again.",
};

const sceneFile = {
  type: "positional",
  description: 'A JSON file, or "-" to read standard input',
  valueHint: "file",
  required: true,
} as const;

const login = defineCommand({
  meta: {
    name: "login",
    description:
      "Sign in: prints a link to approve in a browser where you are signed in to math3d",
  },
  run: reporting(async () => {
    const config = readConfig();
    const device = await startDeviceFlow(config.apiUrl, fetch);
    say(`Open ${device.verification_uri_complete}`);
    say(`and confirm that it shows the code ${device.user_code}.`);
    say("Waiting for approval…");
    try {
      const tokens = await pollForTokens(
        config.apiUrl,
        device,
        fetch,
        systemClock,
      );
      saveTokens(config, tokens);
    } catch (error) {
      if (error instanceof OAuthError && error.code in NOT_APPROVED) {
        throw new ReportedError(NOT_APPROVED[error.code]);
      }
      throw error;
    }
    say("Signed in.");
  }),
});

const logout = defineCommand({
  meta: {
    name: "logout",
    description: "Sign out and revoke the stored tokens",
  },
  run: reporting(async () => {
    const config = readConfig();
    const tokens = loadTokens(config);
    if (tokens) {
      // Revoking the refresh token also revokes every access token from this
      // sign-in. If it fails the tokens stay, so that logout can be retried.
      await revokeToken(config.apiUrl, tokens.refreshToken, fetch);
      clearTokens(config);
    }
    say("Signed out.");
  }),
});

const post = defineCommand({
  meta: {
    name: "post",
    description:
      "Create a scene in your account from { title?, items, itemOrder }",
  },
  args: { file: sceneFile },
  run: reporting(async ({ args }) => {
    const config = readConfig();
    const body = readJson(args.file) as SceneCreate;
    const accessToken = await getAccessToken(config, fetch, systemClock);
    const scene = await createScene({ ...config, accessToken, fetch }, body);
    result({ key: scene.key, url: `${config.appUrl}/${scene.key}` });
  }),
});

const update = defineCommand({
  meta: {
    name: "update",
    description:
      "Change one of your scenes: any of { title, items, itemOrder, archived }",
  },
  args: {
    key: {
      type: "positional",
      description: "The scene's key, the last part of its link",
      required: true,
    },
    file: sceneFile,
  },
  run: reporting(async ({ args }) => {
    const config = readConfig();
    const body = readJson(args.file) as ScenePatch;
    const accessToken = await getAccessToken(config, fetch, systemClock);
    const scene = await updateScene(
      { ...config, accessToken, fetch },
      args.key,
      body,
    );
    result({ key: scene.key, url: `${config.appUrl}/${scene.key}` });
  }),
});

export const main = defineCommand({
  meta: {
    name: "math3d",
    description: "Post scenes to your math3d account",
  },
  subCommands: { login, logout, post, update },
});

if (import.meta.main) runMain(main);

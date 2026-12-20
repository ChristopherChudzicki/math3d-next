#!/usr/bin/env node
/**
 * Posts scenes to a math3d account (ADR-0013). Usage: README.md.
 *
 *   yarn workspace @math3d/cli math3d <command>
 */
import * as fs from "node:fs";
import { defineCommand, runMain } from "citty";
import { readConfig } from "./config.ts";
import { clearTokens, loadTokens, saveTokens } from "./credentials.ts";
import { CliError } from "./errors.ts";
import {
  OAuthError,
  pollForTokens,
  revokeToken,
  startDeviceFlow,
  systemClock,
} from "./oauth.ts";
import { createScene, updateScene } from "./scenes.ts";
import { getAccessToken } from "./session.ts";

const fetch: typeof globalThis.fetch = (...args) =>
  globalThis.fetch(...args).catch((error: Error) => {
    // Node's fetch puts the network error in `cause`; a refused connection
    // there has a code and no message.
    const cause = (error.cause ?? error) as NodeJS.ErrnoException;
    throw new CliError(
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
    throw new CliError(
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
      if (!(error instanceof CliError)) throw error;
      say(error.message);
      process.exitCode = 1;
    }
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
      "Sign this computer in: prints a link to approve in a browser where you are signed in to math3d",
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
      if (!(error instanceof OAuthError)) throw error;
      throw new CliError(
        error.code === "access_denied"
          ? "The request was denied in the browser."
          : "The code was not approved in time. Run `math3d login` again.",
      );
    }
    say("Signed in.");
  }),
});

const logout = defineCommand({
  meta: {
    name: "logout",
    description: "Sign this computer out and revoke its tokens",
  },
  run: reporting(async () => {
    const config = readConfig();
    const tokens = loadTokens(config);
    if (tokens) {
      // Revoking a refresh token also revokes the access tokens it issued.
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
    const body = readJson(args.file) as Parameters<typeof createScene>[3];
    const token = await getAccessToken(config, fetch, systemClock);
    const scene = await createScene(config, token, fetch, body);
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
    const body = readJson(args.file) as Parameters<typeof updateScene>[4];
    const token = await getAccessToken(config, fetch, systemClock);
    const scene = await updateScene(config, token, fetch, args.key, body);
    result({ key: scene.key, url: `${config.appUrl}/${scene.key}` });
  }),
});

runMain(
  defineCommand({
    meta: {
      name: "math3d",
      description: "Post scenes to your math3d account",
    },
    subCommands: { login, logout, post, update },
  }),
);

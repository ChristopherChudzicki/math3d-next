import createClient from "openapi-fetch";
import type { components, paths } from "@math3d/api/v1";
import type { Config } from "./config.ts";
import { CliError } from "./errors.ts";

type Schemas = components["schemas"];
type Scene = Schemas["SceneSchema"];

const client = (
  config: Config,
  accessToken: string,
  fetch: typeof globalThis.fetch,
) =>
  createClient<paths>({
    baseUrl: config.apiUrl,
    fetch,
    headers: { Authorization: `Bearer ${accessToken}` },
  });

function refusal(response: Response, error: unknown): CliError {
  if (response.status === 401) {
    return new CliError("Your sign-in has expired. Run `math3d login` again.");
  }
  return new CliError(
    `The server refused (${response.status}): ${JSON.stringify(error)}`,
  );
}

export async function createScene(
  config: Config,
  accessToken: string,
  fetch: typeof globalThis.fetch,
  body: Schemas["SceneCreateSchema"],
): Promise<Scene> {
  const { data, error, response } = await client(
    config,
    accessToken,
    fetch,
  ).POST("/v1/scenes/", { body });
  if (!data) throw refusal(response, error);
  return data;
}

export async function updateScene(
  config: Config,
  accessToken: string,
  fetch: typeof globalThis.fetch,
  key: string,
  body: Schemas["ScenePatchSchema"],
): Promise<Scene> {
  const { data, error, response } = await client(
    config,
    accessToken,
    fetch,
  ).PATCH("/v1/scenes/{key}/", { params: { path: { key } }, body });
  if (!data) throw refusal(response, error);
  return data;
}

# `@math3d/cli`

Posts scenes to your math3d account from the command line, for agents and scripts. [ADR-0013](../../docs/adr/0013-oauth-tokens-for-a-cli.md) records how it signs in.

```bash
yarn workspace @math3d/cli math3d <command>
```

From outside the repo, run the file itself: `node <repo>/packages/cli/src/cli.ts <command>`.

| Command               | What it does                                                                                 |
| --------------------- | -------------------------------------------------------------------------------------------- |
| `login`               | Prints a link. Open it in a browser where you are signed in to math3d, and confirm the code. |
| `logout`              | Revokes this computer's tokens and forgets them.                                             |
| `post <file>`         | Creates a scene in your account from `{ "title"?, "items", "itemOrder" }`.                   |
| `update <key> <file>` | Changes one of your scenes: any of `{ "title", "items", "itemOrder", "archived" }`.          |

- `<file>` is JSON, or `-` for standard input. The shapes are `SceneCreateSchema` and `ScenePatchSchema` in `webserver/openapi.v1.yaml`.
- `post` and `update` print `{ "key", "url" }` to standard output. Everything else goes to standard error.
- **Posted math is not checked or rewritten.** Some LaTeX that renders correctly edits badly in the app's math fields; `webserver/scenes/seed_scenes/` has example scenes.

## Signing in

`login` uses the OAuth device flow, so it works over SSH: the browser can be on another machine. Tokens are kept in `~/.config/math3d/credentials.json` (or under `$XDG_CONFIG_HOME`), one sign-in per server. A sign-in lasts while the CLI is used at least every 30 days.

## Another server

Production is the default. For local development:

```bash
MATH3D_API_URL=http://api.math3d.localhost:8000 MATH3D_APP_URL=http://math3d.localhost:3000 yarn workspace @math3d/cli math3d login
```

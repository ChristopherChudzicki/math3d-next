# 0013 — OAuth tokens for a command-line client

**Status:** Proposed

## Context

Anyone can post a scene anonymously, but a scene only lands in an account when the request carries a browser session. An agent such as Claude Code, or a script, has no browser session, so it cannot save a scene to its owner's account or update one later.

[ADR-0004](0004-oauth-only-authentication.md) leaves the app with no credential of its own: every sign-in goes through a provider. A personal API token minted in a settings page would be a second kind of credential, long-lived and pasted into config files.

For now this is for one person, the owner. Nothing here is advertised to users.

## Decision

**The API is its own OAuth server for one client, the CLI in `packages/cli`. The CLI signs in with the device flow ([RFC 8628](https://www.rfc-editor.org/rfc/rfc8628)) and sends a bearer token, which two scene endpoints accept. Only staff accounts can use it.**

"OAuth only" still holds: a token exists only because a person signed in through a provider and approved a code in that browser session.

### The server

- **allauth's `allauth.idp.oidc`**, part of the package the app already uses for sign-in.
- **Only the device flow is mounted** (`authentication/oauth_server.py`): the code request, the approval page, the token endpoint and revocation. `allauth.idp.urls` would also mount the authorization-code flow, userinfo, logout and OpenID discovery.
- **Staff only.** The approval page refuses any other account, and so does a token's use. allauth's approval page names no account and no scope, so a link to it could talk any signed-in user into approving someone else's code.
- **One client, `math3d-cli`, registered by a migration.** It is public (a CLI cannot keep a secret) and may request one scope, `scenes:write`.
- **Tokens are opaque and stored hashed.** An access token lasts an hour. A refresh token lasts 30 days and is replaced on each use, so a CLI stays signed in while it is used at least monthly.
- **The approval page is Django's**, on the API host, with a minimal layout of its own. Signed out, it redirects to the app's sign-in and does not come back; the person reopens the link.
- **Django's default cache is a database table.** allauth keeps a device code in the cache between the CLI's request, the browser's approval and the CLI's poll, and Django's default cache is per process, so two server processes would lose approvals.
- **The `resource` parameter (RFC 8707) is refused.** allauth answers a malformed one with a 500 and stores any other in the cache; the CLI sends none.

### The API

| Endpoint                  | Accepts                        |
| ------------------------- | ------------------------------ |
| `POST /v1/scenes/`        | nothing, a session, or a token |
| `PATCH /v1/scenes/{key}/` | a session or a token (author)  |
| everything else           | as before; a token is not read |

A request whose token is unknown, expired, lacks the scope or is not a staff account's gets `401`. It is never treated as anonymous: a CLI whose sign-in lapsed must not save a scene with no author.

### The CLI

`packages/cli`, built on [citty](https://github.com/unjs/citty) and run by Node directly: `login`, `logout`, `post <file>`, `update <key> <file>`. It keeps its tokens in `~/.config/math3d/credentials.json`, readable only by your user account, and refreshes them itself. Its README has the usage.

## Consequences

- **The API accepts math that the editor would not have written.** Nothing validates or rewrites a posted scene beyond the existing schema, and some LaTeX that renders correctly edits badly in MathLive. This is the main reason the CLI stays owner-only.
- **Expired tokens stay in the database** until `manage.py oidc_cleartokens` runs. Nothing schedules it.
- **A person cannot see or end their CLI sign-ins from the app.** `math3d logout` revokes the one on that computer; Django admin lists the rest. Signing in again does not end an earlier sign-in, so a copied credentials file works until its tokens are deleted there.
- **Anyone can ask for device codes**, which nothing throttles. Each takes two cache rows for five minutes, and past 10,000 rows the cache evicts pending codes.
- **allauth's rate limits now count across server processes**, since they use the same cache, at the cost of a database write per counted request.
- **Before the staff check is lifted:** an approval page that names the account and what is granted, a list of sign-ins in the app, the return trip through sign-in, a limit on code requests, and validation of posted math.

## Alternatives considered

- **Personal access tokens.** Less to build, but a credential minted outside any provider sign-in, with a page needed to create and revoke it.
- **An MCP server.** It would need this same OAuth server underneath, with the authorization-code flow and client registration added. The CLI is the smaller first step, and an agent can run it today.
- **The authorization-code flow with a loopback redirect.** The CLI would have to run a local web server and be on the machine with the browser. The device flow also works over SSH.

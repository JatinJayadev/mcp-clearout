# clearout-mcp

An MCP (Model Context Protocol) server that gives AI clients access to
[Clearout](https://clearout.io) tools — email verification, email finding,
name validation, and account credit lookups — directly from a chat/agent
interface.

This repo contains two ways to run the server:

- **stdio** — the version published to npm and meant to run locally,
  spawned directly by an AI client (Claude Desktop, etc.)
- **HTTP** — a cloud-deployed version with OAuth/JWT authentication, meant
  to be hosted as a remote service, not installed via npm

If you're an end user just wanting to use Clearout tools inside an AI
client, you only need the **Setup** section below.

## Prerequisites

- Node.js `>= 18`
- A Clearout account and API token — generate one from your
  [Clearout dashboard](https://app.clearout.io/developer/api/list) under API settings

## Setup

Add this to your MCP client's configuration file:

```json
{
  "mcpServers": {
    "clearout": {
      "command": "npx",
      "args": ["clearout-mcp"],
      "env": {
        "CLEAROUT_API_TOKEN": "your-clearout-api-token-here"
      }
    }
  }
}
```

Replace `your-clearout-api-token-here` with the token from your Clearout
dashboard. Restart your AI client after saving the config.

No installation step needed — `npx` downloads and runs the package on
demand.

By default the server talks to Clearout's production API. If you need to
point it at a different environment, add an optional
`CLEAROUT_API_BASE_URL` entry alongside `CLEAROUT_API_TOKEN` in the `env`
block above.

### Verifying it's working

Once configured, ask your AI client to list available tools, or try a
simple request like "verify the email address test@example.com". If it
responds with a missing-token error, double check `CLEAROUT_API_TOKEN` is
set correctly in your config and that you've restarted the client.

## Available tools

| Tool | Description |
|---|---|
| `email_verify_instant` | Verify a single email address immediately |
| `email_verify_bulk_start` / `_status` / `_download` / `_cancel` / `_remove` | Bulk email verification via file upload |
| `email_finder_instant` | Find an email address from a name + domain |
| `email_finder_bulk_start` / `_status` / `_download` / `_cancel` / `_remove` | Bulk email finding via file upload |
| `name_validate` | Validate whether a name is legitimate/well-formed |
| `account_get_available_credits` | Check remaining Clearout account credits |

## Troubleshooting

**"CLEAROUT_API_TOKEN is not set"** — Add the env var to your MCP client
config as shown above, then restart the client.

**"Missing access token" on every tool call** — Same as above; the server
started but has no token to use.

**Tool calls fail with an authentication error from Clearout itself** —
Your token may be invalid or expired. Generate a new one from your
Clearout dashboard.

---

## Development

Clone the repo and install dependencies:

```bash
git clone https://github.com/you/clearout-mcp.git
cd clearout-mcp
npm install
```

Run the stdio server locally (what gets published to npm):

```bash
npm run dev:stdio
```

Run the HTTP server locally (cloud-deployment version, not published):

```bash
npm run dev
```

### Building

```bash
npm run build
```

Compiles TypeScript to `dist/`. Note that `dist/http.js` and
`dist/middleware/` are stripped out automatically before publishing
(see `prepublishOnly` in `package.json`) — they're only used by the
HTTP/cloud deployment, not the published stdio package.

### Running a production build locally

```bash
npm run build
npm run start:stdio   # stdio version
npm start              # HTTP version
```

## Deploying the HTTP server

The HTTP server (`src/http.ts`) is meant to run as a long-lived cloud
service, separate from the npm package. It requires additional
environment variables not needed by stdio:

| Variable | Description | Example |
|---|---|---|
| `PORT` | Port to listen on | `3001` |
| `MCP_SERVER_URL` | Public URL this server is reachable at | `http://localhost:3001` |
| `BACKEND_API_URL` | Your OAuth authorization server URL | `http://localhost:8084` |
| `CLEAROUT_API_BASE_URL` | Base URL for the Clearout API itself | `http://localhost:8084/api/v2` |
| `JWT_SECRET` | Secret used to verify incoming JWTs | `JWT_OAUTH_SECRET` |
| `ALLOWED_HOSTS` | Comma-separated list of additional allowed hosts — should include both the MCP server's own URL and the backend API URL | `http://localhost:3001,http://localhost:8084` |

> Note: the example values above are for local development. In production,
> replace `localhost` URLs with your actual deployed domains.
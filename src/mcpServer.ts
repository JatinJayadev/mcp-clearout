import {
  McpServer,
  ServerContext,
  type AuthInfo,
} from "@modelcontextprotocol/server";
import { registerVerifyEmailTool } from "./tools/email_verify/instant.js";
import { registerFindEmailTool } from "./tools/email_finder/instant.js";
import { registerBulkVerifyTools } from "./tools/email_verify/bulk_email_verify.js";
import { registerBulkFinderTools } from "./tools/email_finder/bulk_email_finder.js";
import { registerGetAvailableCreditsTool } from "./tools/accounts/credits.js";
import { registerNameValidateTool } from "./tools/name/validate.js";
import { ToolContext } from "./tools/types.js";

// stdio passes a raw token string (or a function resolving to one).
// HTTP passes nothing here - each request's token comes from ctx instead,
// since a single server instance in HTTP handles many different users.
export type StaticAccessToken =
  | string
  | (() => Promise<string | null> | string | null);

const CLEAROUT_MCP_USER_AGENT = "Clearout-MCP/1.0";

// Builds one McpServer instance with all Clearout tools registered.
// staticAccessToken is only used by stdio (one token for the whole process);
// HTTP calls this with no argument and relies on per-request auth instead.
export function createMcpServer(staticAccessToken?: StaticAccessToken) {
  const clearoutApiBaseUrl =
    process.env.CLEAROUT_API_BASE_URL || "http://localhost:8084/api/v2";

  function getClearoutApiHeaders(accessToken: string) {
    return {
      Authorization: `Bearer ${accessToken}`,
      "User-Agent": CLEAROUT_MCP_USER_AGENT,
    };
  }

  // Normalizes staticAccessToken (string or function) into a plain value.
  async function resolveStaticToken(): Promise<string | null> {
    if (!staticAccessToken) return null;
    return typeof staticAccessToken === "string"
      ? staticAccessToken
      : await staticAccessToken();
  }

  // Single source of truth every tool calls to get a usable access token,
  // regardless of which transport is running:
  // - HTTP: token comes from ctx.http.authInfo, set per-request by authMiddleware.
  // - stdio: ctx.http is undefined, so we fall back to the static token
  //   resolved once at server startup.
  async function requireAccessToken(ctx?: ServerContext) {
    const isHttp = ctx?.http !== undefined;
    const accessToken =
      ctx?.http?.authInfo?.token ?? (await resolveStaticToken());

    // No token available - return a ready-made isError tool result so every
    // tool can just do `if (!auth.ok) return auth.error;` and stop there.
    if (!accessToken) {
      const text = isHttp
        ? "Missing access token. Please authenticate once again to use this tool."
        : "Missing access token. Set the CLEAROUT_API_TOKEN environment variable in your MCP client config and restart the server.";

      return {
        ok: false as const,
        error: {
          isError: true as const,
          content: [{ type: "text" as const, text: text }],
        },
      };
    }

    return { ok: true as const, accessToken };
  }

  const mcpServer = new McpServer({ name: "clearout-mcp", version: "1.0.0" });

  // Bundled up and handed to every tool's register function below, so tools
  // don't each need to know how auth or API URLs/headers work.
  const context: ToolContext = {
    clearoutApiBaseUrl,
    getClearoutApiHeaders,
    requireAccessToken,
  };

  // Register tools
  registerVerifyEmailTool(mcpServer, context);
  registerFindEmailTool(mcpServer, context);
  registerBulkVerifyTools(mcpServer, context);
  registerBulkFinderTools(mcpServer, context);
  registerNameValidateTool(mcpServer, context);
  registerGetAvailableCreditsTool(mcpServer, context);

  return mcpServer;
}

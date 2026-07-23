import { McpServer } from "@modelcontextprotocol/server";
import { registerVerifyEmailTool } from "./tools/email_verify/instant";
import { registerFindEmailTool } from "./tools/email_finder/instant";
import { registerBulkVerifyTools } from "./tools/email_verify/bulk_email_verify";
import { registerBulkFinderTools } from "./tools/email_finder/bulk_email_finder";
import { registerGetAvailableCreditsTool } from "./tools/accounts/credits";
import { registerNameValidateTool } from "./tools/name/validate";
import { ToolContext } from "./tools/types";

export type GetAccessToken = () => Promise<string | null> | string | null;

const CLEAROUT_MCP_USER_AGENT = "Clearout-MCP/1.0";

export function createMcpServer(getAccessToken: GetAccessToken = () => null) {
  const clearoutApiBaseUrl =
    process.env.CLEAROUT_API_BASE_URL || "http://localhost:8084/api/v2";

  function getClearoutApiHeaders(accessToken: string) {
    return {
      Authorization: `Bearer ${accessToken}`,
      "User-Agent": CLEAROUT_MCP_USER_AGENT,
    };
  }

  async function requireAccessToken() {
    const accessToken = await getAccessToken();

    if (!accessToken) {
      return {
        ok: false as const,
        error: {
          isError: true,
          content: [
            {
              type: "text" as const,
              text: "Missing access token.",
            },
          ],
        },
      };
    }

    return {
      ok: true as const,
      accessToken,
    };
  }

  // Create the MCP server instance
  // update my-mcp to your desired name and version
  const mcpServer = new McpServer({
    name: "clearout-mcp",
    version: "1.0.0",
  });

  // Define context to be passed to tools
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

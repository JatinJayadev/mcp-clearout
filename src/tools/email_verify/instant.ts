import { McpServer } from "@modelcontextprotocol/server";
import axios from "axios";
import { z } from "zod";
import type { ToolContext } from "../types";

// Registers the "verify one email right now" tool with the MCP server.
export function registerVerifyEmailTool(
  mcpServer: McpServer,
  context: ToolContext,
) {
  const { clearoutApiBaseUrl, getClearoutApiHeaders, requireAccessToken } =
    context;

  mcpServer.registerTool(
    "email_verify_instant",
    {
      title: "Instant Email Verification",
      description: "Verify a single email address immediately.",
      inputSchema: z.object({
        email: z.email().describe("Email address to verify"),
        timeout: z
          .number()
          .int()
          .max(180000)
          .optional()
          .describe("Request wait time in milliseconds"),
      }),
    },
    async ({ email, timeout }, ctx) => {
      // Get the caller's access token (from HTTP auth or the stdio env token).
      // If there isn't one, auth.error is already a valid tool response - just return it.
      const auth = await requireAccessToken(ctx);

      if (!auth.ok) {
        return auth.error;
      }

      try {
        const response = await axios.post(
          `${clearoutApiBaseUrl}/email_verify/instant`,
          {
            email,
            ...(timeout !== undefined ? { timeout } : {}),
          },
          {
            headers: getClearoutApiHeaders(auth.accessToken),
          },
        );

        return {
          content: [
            {
              type: "text",
              text: JSON.stringify(response.data, null, 2),
            },
          ],
        };
      } catch (error) {
        // Prefer the API's own error body if we got one, otherwise fall
        // back to a generic message. isError:true tells the AI client
        // this tool call failed.
        const message = axios.isAxiosError(error)
          ? JSON.stringify(
              error.response?.data ?? { message: error.message },
              null,
              2,
            )
          : error instanceof Error
            ? error.message
            : "Unknown error";

        return {
          isError: true,
          content: [
            {
              type: "text",
              text: message,
            },
          ],
        };
      }
    },
  );
}

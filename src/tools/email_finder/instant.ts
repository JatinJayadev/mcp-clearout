import { McpServer } from "@modelcontextprotocol/server";
import axios from "axios";
import { z } from "zod";
import type { ToolContext } from "../types";

export function registerFindEmailTool(
  mcpServer: McpServer,
  context: ToolContext,
) {
  const { clearoutApiBaseUrl, getClearoutApiHeaders, requireAccessToken } =
    context;

  mcpServer.registerTool(
    "email_finder_instant",
    {
      title: "Instant Email Finder",
      description:
        "Find an email address for a person using their name and domain.",
      inputSchema: z.object({
        name: z.string().describe("Name of the person"),
        domain: z.string().describe("Domain or company name"),
        timeout: z
          .number()
          .int()
          .max(180000)
          .optional()
          .describe("Request wait time in milliseconds"),
        queue: z
          .boolean()
          .optional()
          .describe("Whether discovery can continue in background"),
      }),
    },
    async ({ name, domain, timeout, queue }, ctx) => {
      const auth = await requireAccessToken(ctx);

      if (!auth.ok) {
        return auth.error;
      }

      try {
        const response = await axios.post(
          `${clearoutApiBaseUrl}/email_finder/instant`,
          {
            name,
            domain,
            ...(timeout !== undefined ? { timeout } : {}),
            ...(queue !== undefined ? { queue } : {}),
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

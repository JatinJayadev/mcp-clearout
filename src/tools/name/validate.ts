import { McpServer } from "@modelcontextprotocol/server";
import axios from "axios";
import { z } from "zod";
import type { ToolContext } from "../types";

export function registerNameValidateTool(
  mcpServer: McpServer,
  context: ToolContext,
) {
  const { clearoutApiBaseUrl, getClearoutApiHeaders, requireAccessToken } =
    context;

  mcpServer.registerTool(
    "name_validate",
    {
      title: "Name Validate",
      description:
        "Instantly verify the legitimacy of a person's name to ensure clean data at the point of capture.",
      inputSchema: z.object({
        name: z.string().describe("The full name or name string to validate."),
        settings: z
          .object({
            gibberish_threshold: z
              .enum(["off", "medium", "high"])
              .default("high")
              .optional()
              .describe(
                "Adjusts the sensitivity of the AI model's gibberish detection.",
              ),
          })
          .optional()
          .describe("Optional validation settings."),
        timeout: z
          .number()
          .int()
          .min(1000)
          .max(10000)
          .default(8000)
          .optional()
          .describe("Request timeout in milliseconds"),
      }),
    },
    async ({ name, settings, timeout }, ctx) => {
      const auth = await requireAccessToken(ctx);

      if (!auth.ok) {
        return auth.error;
      }

      try {
        const response = await axios.post(
          `${clearoutApiBaseUrl}/name/validate`,
          {
            name,
            ...(settings !== undefined ? { settings } : {}),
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

import { McpServer } from "@modelcontextprotocol/server";
import axios from "axios";
import { z } from "zod";
import type { ToolContext } from "../types";

export function registerGetAvailableCreditsTool(
  mcpServer: McpServer,
  context: ToolContext,
) {
  const { clearoutApiBaseUrl, getClearoutApiHeaders, requireAccessToken } =
    context;

  mcpServer.registerTool(
    "account_get_available_credits",
    {
      title: "Get Account Credits",
      description:
        "Retrieve the total remaining credit balance along with a categorized breakdown (subscription, pay-as-you-go, and bonus credits) for both individual and organization accounts.",
      outputSchema: z.object({
        status: z.string().describe("Response status"),
        data: z
          .object({
            total_remaining_credits: z
              .number()
              .describe("Total credits available in the account"),
            plan_remaining_credits: z
              .object({
                "pay-as-you-go": z.number().optional(),
                subscription: z.number().optional(),
                bonus: z.number().optional(),
              })
              .describe("Remaining credits split by plan type"),
            low_credit_balance_min_threshold: z
              .number()
              .describe("Minimum threshold to trigger low credit alert"),
          })
          .optional(),
      }),
    },
    async (ctx) => {
      const auth = await requireAccessToken(ctx);
      if (!auth.ok) return auth.error;

      try {
        const response = await axios.get(
          `${clearoutApiBaseUrl}/account/credits`,
          { headers: getClearoutApiHeaders(auth.accessToken) },
        );

        return {
          structuredContent: response.data,
          content: [
            { type: "text", text: JSON.stringify(response.data, null, 2) },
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
        return { isError: true, content: [{ type: "text", text: message }] };
      }
    },
  );
}

// src/server.ts
import "dotenv/config";
import { McpServer } from "@modelcontextprotocol/server";
import axios from "axios";
import { z } from "zod";

export const mcpServer = new McpServer({
  name: "my-mcp",
  version: "1.0.0",
});

const clearoutApiBaseUrl = "https://api.clearout.io/v2";

function getAccessToken(ctx: any) {
  const accessToken = ctx.authInfo?.accessToken;

  if (!accessToken) {
    throw new Error("Missing access token");
  }

  return accessToken;
}

mcpServer.registerTool(
  "ping",
  {
    title: "Ping",
    description: "Health check",
  },
  async () => ({
    content: [
      {
        type: "text",
        text: "pong",
      },
    ],
  }),
);

mcpServer.registerTool(
  "verifyEmail",
  {
    title: "Verify Email",
    description: "Instant Verify",
    inputSchema: z.object({
      email: z.email(),
    }),
  },
  async ({ email }, ctx: any) => {
    try {
      const accessToken = getAccessToken(ctx);

      const response = await axios.post(
        `${clearoutApiBaseUrl}/email_verify/instant`,
        {
          email,
        },
        {
          headers: {
            Authorization: `Bearer ${accessToken}`,
          },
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
      return {
        isError: true,
        content: [
          {
            type: "text",
            text: error instanceof Error ? error.message : "Unknown error",
          },
        ],
      };
    }
  },
);

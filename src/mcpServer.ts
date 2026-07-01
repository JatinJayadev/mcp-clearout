import { McpServer } from "@modelcontextprotocol/server";
import axios from "axios";
import { z } from "zod";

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

  const mcpServer = new McpServer({
    name: "my-mcp",
    version: "1.0.0",
  });

  mcpServer.registerTool(
    "ping",
    {
      title: "Ping",
      description: "Health check. Returns pong.",
    },
    async () => ({
      content: [{ type: "text", text: "pong" }],
    }),
  );

  mcpServer.registerTool(
    "add",
    {
      title: "Add",
      description: "Add two numbers.",
      inputSchema: z.object({
        a: z.number().describe("First number"),
        b: z.number().describe("Second number"),
      }),
    },
    async ({ a, b }) => ({
      content: [{ type: "text", text: String(a + b) }],
    }),
  );

  mcpServer.registerTool(
    "echo",
    {
      title: "Echo",
      description: "Echoes back the message you send.",
      inputSchema: z.object({
        message: z.string().describe("Message to echo"),
      }),
    },
    async ({ message }) => ({
      content: [{ type: "text", text: message }],
    }),
  );

  mcpServer.registerTool(
    "verifyEmail",
    {
      title: "Verify Email",
      description: "Instant Verify",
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
      const auth = await requireAccessToken();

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

  mcpServer.registerTool(
    "getAvailableCredits",
    {
      title: "Get Available Credits",
      description: "Get Available Credits",
    },
    async () => {
      const auth = await requireAccessToken();

      if (!auth.ok) {
        return auth.error;
      }

      try {
        const response = await axios.get(
          `${clearoutApiBaseUrl}/email_verify/getcredits`,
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

  mcpServer.registerTool(
    "findEmail",
    {
      title: "Find Email",
      description: "Instant Email Finder",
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
    async ({ name, domain, timeout, queue }) => {
      const auth = await requireAccessToken();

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

  return mcpServer;
}

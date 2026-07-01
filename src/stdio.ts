import "dotenv/config";
import { StdioServerTransport } from "@modelcontextprotocol/server";
import { createMcpServer } from "./mcpServer.js";

export async function startStdioServer() {
  const bearerToken = process.env.MCP_STDIO_BEARER_TOKEN?.trim();

  if (!bearerToken) {
    throw new Error(
      "MCP_STDIO_BEARER_TOKEN is required when MCP_TRANSPORT=stdio",
    );
  }

  console.error(
    "MCP_STDIO_BEARER_TOKEN is set, starting stdio server with bearer token auth",
    bearerToken,
  );

  const getAccessToken = () => bearerToken;
  const mcpServer = createMcpServer(getAccessToken);
  const transport = new StdioServerTransport();

  console.error("Starting MCP stdio server");
  console.error("Stdio bearer token auth enabled");

  await mcpServer.connect(transport);
}

await startStdioServer();

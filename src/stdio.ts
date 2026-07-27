#!/usr/bin/env node

import "dotenv/config";
import { StdioServerTransport } from "@modelcontextprotocol/server";
import { createMcpServer } from "./mcpServer.js";

export async function startStdioServer() {
  // stdio has no HTTP request to pull a token from, so the token comes
  // straight from the environment the AI client sets when it spawns this process.
  const accessToken = process.env.CLEAROUT_API_TOKEN?.trim();

  // Don't exit here - let the server start so requireAccessToken()
  // can send a proper error to the AI client on the first tool call.
  if (!accessToken) {
    console.error(
      "CLEAROUT_API_TOKEN is not set. See https://github.com/you/clearout-mcp#setup",
    );
  }

  // One process = one user = one token for its entire lifetime, so we
  // resolve it once here rather than per-request (unlike the HTTP server).
  const mcpServer = createMcpServer(accessToken);
  const transport = new StdioServerTransport();

  // stdout is reserved for JSON-RPC protocol messages only.
  // Anything meant for a human/log must go to stderr via console.error.
  console.error("Starting Clearout MCP server (stdio transport)");

  // Wires the server up to read from stdin / write to stdout.
  await mcpServer.connect(transport);

  process.on("SIGINT", async () => {
    await mcpServer.close();
    process.exit(0);
  });

  process.on("SIGTERM", async () => {
    await mcpServer.close();
    process.exit(0);
  });
}

startStdioServer().catch((err) => {
  console.error(
    "Failed to start MCP server:",
    err instanceof Error ? err.message : err,
  );
  process.exit(1);
});

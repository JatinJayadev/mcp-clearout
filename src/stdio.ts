import "dotenv/config";
import jwt from "jsonwebtoken";
import {
  type AuthInfo,
  StdioServerTransport,
} from "@modelcontextprotocol/server";
import { createMcpServer } from "./mcpServer.js";

function toAuthInfo(token: string): AuthInfo {
  const decoded = jwt.decode(token) as any;

  return {
    token,
    clientId: decoded.payload.client_id ?? decoded.payload.clientId ?? "",
    scopes: decoded.payload.scope
      ? String(decoded.payload.scope).split(" ")
      : Array.isArray(decoded.payload.scopes)
        ? decoded.payload.scopes
        : [],
    expiresAt: decoded.payload.exp,
    extra: decoded.payload,
  };
}

export async function startStdioServer() {
  const accessToken = process.env.MCP_ACCESS_TOKEN?.trim();

  if (!accessToken) {
    throw new Error("MCP_ACCESS_TOKEN is required when MCP_TRANSPORT=stdio");
  }

  const authInfo = toAuthInfo(accessToken);
  const mcpServer = createMcpServer(authInfo);
  const transport = new StdioServerTransport();

  console.error("Starting MCP stdio server with JWT bearer token auth");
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

await startStdioServer();

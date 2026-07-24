import "dotenv/config";
import { NodeStreamableHTTPServerTransport } from "@modelcontextprotocol/node";
import { createMcpExpressApp } from "@modelcontextprotocol/express";
import type { Request, Response } from "express";
import { createMcpServer } from "./mcpServer.js";
import {
  authMiddleware,
  type McpAuthedRequest,
} from "./middleware/authMiddleware.js";

const SUPPORTED_SCOPES = ["all_products", "account"];

const allowedHosts = process.env.ALLOWED_HOSTS?.split(",") ?? [];

const PORT = Number.parseInt(process.env.PORT ?? "3001", 10);
const MCP_SERVER_URL = process.env.MCP_SERVER_URL ?? "http://localhost:3000";
const BACKEND_API_URL =
  process.env.BACKEND_API_URL ?? "http://localhost:8084/oauth2";

const app = createMcpExpressApp({
  allowedHosts: ["localhost", "127.0.0.1", "[::1]", ...allowedHosts],
});

app.get("/.well-known/oauth-protected-resource", (_req, res) => {
  res.json({
    resource: `${MCP_SERVER_URL}/mcp`,
    authorization_servers: [BACKEND_API_URL],
    scopes_supported: SUPPORTED_SCOPES,
  });
});

app.get("/health", (_req, res) => {
  res.status(200).json({ status: "ok" });
});

app.post("/mcp", authMiddleware, async (req: Request, res: Response) => {
  try {
    const mcpServer = createMcpServer();
    const transport = new NodeStreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
    });

    res.on("close", () => {
      console.log("Request closed");
      transport.close();
      mcpServer.close();
    });

    // `authMiddleware` augments the request with `auth`, so cast here to access it
    const authedReq = req as McpAuthedRequest;

    await mcpServer.connect(transport);
    await transport.handleRequest(authedReq, res, authedReq.body);
  } catch (error) {
    console.error("Error handling MCP request:", error);
    if (!res.headersSent) {
      res.status(500).json({
        jsonrpc: "2.0",
        error: {
          code: -32603,
          message: "Internal server error",
        },
        id: null,
      });
    }
  }
});

app.get("/mcp", async (req, res) => {
  console.log("Received GET MCP request");
  res.writeHead(405).end(
    JSON.stringify({
      jsonrpc: "2.0",
      error: {
        code: -32000,
        message: "Method not allowed.",
      },
      id: null,
    }),
  );
});

app.delete("/mcp", async (req, res) => {
  console.log("Received DELETE MCP request");
  res.writeHead(405).end(
    JSON.stringify({
      jsonrpc: "2.0",
      error: {
        code: -32000,
        message: "Method not allowed.",
      },
      id: null,
    }),
  );
});

const httpServer = app.listen(PORT, () => {
  console.log(`\n🚀 MCP Server Started (Port ${PORT})`);
  console.log(`   MCP endpoint: ${MCP_SERVER_URL}/mcp`);
  console.log(`   Health check: ${MCP_SERVER_URL}/health`);
  console.log(
    `   OAuth resource metadata: ${MCP_SERVER_URL}/.well-known/oauth-protected-resource`,
  );
  console.log(`\n🔐 Backend API Server (for OAuth): ${BACKEND_API_URL}`);
  console.log(`   Should have: /register, /authorize, /token endpoints`);
  console.log(
    `   Should have: /.well-known/oauth-authorization-server endpoint\n`,
  );
});

httpServer.on("error", (err) => {
  console.error("Server failed to start:", err);
  process.exit(1);
});

process.on("SIGINT", () => {
  console.log("\nSIGINT received. Shutting down...");
  httpServer.close(() => process.exit(0));
});

process.on("SIGTERM", () => {
  console.log("\nSIGTERM received. Shutting down...");
  httpServer.close(() => process.exit(0));
});

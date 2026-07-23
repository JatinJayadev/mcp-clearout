import "dotenv/config";
import { NodeStreamableHTTPServerTransport } from "@modelcontextprotocol/node";
import { createMcpExpressApp } from "@modelcontextprotocol/express";
import { createMcpServer } from "./mcpServer.js";

const SUPPORTED_SCOPES = ["all_products", "account"];

function hostFromUrl(url: string) {
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
}

function parseAllowedHosts(value?: string) {
  if (!value) {
    return [];
  }

  try {
    return JSON.parse(value);
  } catch {
    return value
      .split(",")
      .map((host) => host.trim())
      .filter(Boolean);
  }
}

const PORT = Number.parseInt(process.env.PORT ?? "3001", 10);
const MCP_SERVER_URL = process.env.MCP_SERVER_URL ?? "http://localhost:3000";
const BACKEND_API_URL =
  process.env.BACKEND_API_URL ?? "http://localhost:8084/oauth2";
const ALLOWED_HOSTS = process.env.ALLOWED_HOSTS;

const app = createMcpExpressApp({
  allowedHosts: [
    "localhost",
    "127.0.0.1",
    "[::1]",
    hostFromUrl(MCP_SERVER_URL),
    hostFromUrl(BACKEND_API_URL),
    ...parseAllowedHosts(ALLOWED_HOSTS),
  ],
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

app.post("/mcp", async (req, res) => {
  try {
    const authHeader = req.headers.authorization;

    console.log(
      "Received request at /mcp with Authorization header:",
      authHeader,
    );

    if (!authHeader) {
      console.log(
        "No Authorization header received - returning discovery hint",
      );

      //log the resource metadata URL for debugging
      console.log(
        "Resource metadata URL:",
        `${MCP_SERVER_URL}/.well-known/oauth-protected-resource`,
      );
      res.setHeader(
        "WWW-Authenticate",
        `Bearer resource_metadata="${MCP_SERVER_URL}/.well-known/oauth-protected-resource"`,
      );

      return res.status(401).json({
        jsonrpc: "2.0",
        error: {
          code: -32001,
          message: "Authorization required. See WWW-Authenticate header.",
        },
        id: null,
      });
    }

    if (!authHeader.startsWith("Bearer ")) {
      console.log("Invalid authorization format");
      return res.status(401).json({
        jsonrpc: "2.0",
        error: {
          code: -32001,
          message: "Invalid authorization format. Expected 'Bearer <token>'.",
        },
        id: null,
      });
    }

    const token = authHeader.slice("Bearer ".length).trim();

    if (!token) {
      console.log("Bearer token is empty");
      return res.status(401).json({
        jsonrpc: "2.0",
        error: {
          code: -32001,
          message: "Bearer token is empty",
        },
        id: null,
      });
    }

    const getAccessToken = () => token;
    const mcpServer = createMcpServer(getAccessToken);
    const transport = new NodeStreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
    });

    res.on("close", () => {
      console.log("Request closed");
      transport.close();
      mcpServer.close();
    });

    await mcpServer.connect(transport);
    await transport.handleRequest(req, res, req.body);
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

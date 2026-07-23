import "dotenv/config";
import { StdioServerTransport } from "@modelcontextprotocol/server";
import { createMcpServer } from "./mcpServer.js";

export async function startStdioServer() {
  const accessToken = process.env.MCP_ACCESS_TOKEN?.trim();

  if (!accessToken) {
    throw new Error("MCP_ACCESS_TOKEN is required when MCP_TRANSPORT=stdio");
  }

  console.error(
    "MCP_ACCESS_TOKEN is set, validating before starting stdio server",
  );

  const introspectRes = await fetch(
    `${process.env.BACKEND_API_URL}/introspect`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Authorization:
          "Basic " +
          Buffer.from(
            `${process.env.INTROSPECT_CLIENT_ID}:${process.env.INTROSPECT_CLIENT_SECRET}`,
          ).toString("base64"),
      },
      body: new URLSearchParams({
        token: accessToken,
        token_type_hint: "access_token",
      }),
    },
  );

  if (!introspectRes.ok) {
    throw new Error("Failed to reach introspection endpoint");
  }

  const data = await introspectRes.json();

  if (!data.active) {
    throw new Error("MCP_ACCESS_TOKEN is invalid or expired");
  }

  const authInfo = {
    token: accessToken,
    scope: data.scope ? data.scope.split(" ") : [],
    sub: data.sub,
  };

  const mcpServer = createMcpServer(authInfo);
  const transport = new StdioServerTransport();

  console.error("Starting MCP stdio server");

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

await startStdioServer().catch((error) => {
  console.error("Failed to start stdio server:", error.message);
  process.exit(1);
});

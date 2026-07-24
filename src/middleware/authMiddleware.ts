import "dotenv/config";
import jwt from "jsonwebtoken";
import { type AuthInfo } from "@modelcontextprotocol/server";
import type { Request, Response, NextFunction } from "express";

const MCP_SERVER_URL = process.env.MCP_SERVER_URL ?? "http://localhost:3000";

export type McpAuthedRequest = Request & {
  auth?: AuthInfo;
};

export function authMiddleware(
  req: McpAuthedRequest,
  res: Response,
  next: NextFunction,
) {
  const authHeader = req.headers.authorization;

  if (!authHeader) {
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
    return res.status(401).json({
      jsonrpc: "2.0",
      error: {
        code: -32001,
        message: "Bearer token is empty",
      },
      id: null,
    });
  }

  try {
    const decoded = jwt.decode(token) as any;

    req.auth = {
      token,
      clientId: decoded.payload.client_id ?? decoded.payload.clientId ?? "",
      scopes: decoded.payload.scope
        ? String(decoded.payload.scope).split(" ")
        : (decoded.payload.scopes ?? []),
      expiresAt: decoded.payload.exp,
      extra: decoded.payload,
    };

    return next();
  } catch {
    return res.status(401).json({
      jsonrpc: "2.0",
      error: {
        code: -32001,
        message: "Invalid or expired bearer token.",
      },
      id: null,
    });
  }
}

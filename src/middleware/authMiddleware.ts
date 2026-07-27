import "dotenv/config";
import jwt from "jsonwebtoken";
import type { AuthInfo } from "@modelcontextprotocol/server";
import type { Request, Response, NextFunction } from "express";

const MCP_SERVER_URL = process.env.MCP_SERVER_URL ?? "http://localhost:3000";
const JWT_SECRET = process.env.JWT_SECRET;
const BACKEND_API_URL =
  process.env.BACKEND_API_URL ?? "http://localhost:8084/oauth2";

// Express's Request type doesn't know about `auth` by default. This adds
// it to the type system so `req.auth = ...` below doesn't error in TS,
// and so tool code elsewhere can safely read `req.auth` too.
declare module "express-serve-static-core" {
  interface Request {
    auth?: AuthInfo;
  }
}

// Runs before every /mcp request. Checks the Authorization header, verifies
// the JWT, and attaches the result to req.auth for the route handler to use.
export function authMiddleware(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const authHeader = req.headers.authorization;

  // No header at all - tell the client where to go authenticate.
  if (!authHeader) {
    res.setHeader(
      "WWW-Authenticate",
      `Bearer resource_metadata="${MCP_SERVER_URL}/.well-known/oauth-protected-resource"`,
    );

    console.log(
      "No Authorization header found. Sending 401 response with WWW-Authenticate header.",
    ); // Debugging line

    return res.status(401).json({
      jsonrpc: "2.0",
      error: {
        code: -32001,
        message: "Authorization required. See WWW-Authenticate header.",
      },
      id: null,
    });
  }

  // Header exists but isn't in "Bearer <token>" form.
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
  console.log("Extracted Bearer Token:", token); // Debugging line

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

  // Secret missing = our config is broken, not the client's fault.
  if (!JWT_SECRET) {
    console.error("JWT_SECRET is not configured — refusing all requests.");
    return res.status(500).json({
      jsonrpc: "2.0",
      error: { code: -32603, message: "Server auth misconfigured." },
      id: null,
    });
  }

  try {
    const decoded = jwt.verify(token, JWT_SECRET, {
      issuer: BACKEND_API_URL,
    }) as any;

    // Normalize the decoded JWT into the shape the rest of the app expects,
    // and attach it to the request for the route handler / tools to read.
    req.auth = {
      token,
      clientId: decoded.client_id ?? decoded.clientId ?? "",
      scopes: decoded.scope
        ? String(decoded.scope).split(" ")
        : (decoded.scopes ?? []),
      expiresAt: decoded.exp,
      extra: decoded,
    };

    return next();
  } catch (err) {
    console.log("JWT verification failed. Sending 401 response.");
    // Bad signature, expired, wrong issuer - all client-side auth failures, so 401.
    const message =
      err instanceof jwt.TokenExpiredError
        ? "Bearer token has expired."
        : "Invalid bearer token.";

    return res.status(401).json({
      jsonrpc: "2.0",
      error: { code: -32001, message },
      id: null,
    });
  }
}

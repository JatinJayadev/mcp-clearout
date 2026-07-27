import type { ServerContext } from "@modelcontextprotocol/server";

// Shared dependencies passed to every tool's register function, so tools
// don't each need to know how to build API URLs, headers, or check auth.
export interface ToolContext {
  clearoutApiBaseUrl: string;
  getClearoutApiHeaders: (accessToken: string) => Record<string, string>;

  // Resolves the caller's access token (from HTTP per-request auth or the
  // stdio static token). Returns ok:false with a ready-to-return isError
  // result if no token is available, so tools can just do:
  //   const auth = await requireAccessToken(ctx);
  //   if (!auth.ok) return auth.error;
  requireAccessToken: (ctx?: ServerContext) => Promise<
    | { ok: true; accessToken: string }
    | {
        ok: false;
        error: { isError: true; content: { type: "text"; text: string }[] };
      }
  >;
}

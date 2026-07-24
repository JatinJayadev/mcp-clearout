import type { ServerContext } from "@modelcontextprotocol/server";

export type ToolContext = {
  clearoutApiBaseUrl: string;
  getClearoutApiHeaders: (accessToken: string) => Record<string, string>;
  requireAccessToken: (
    ctx?: ServerContext,
  ) => Promise<{ ok: true; accessToken: string } | { ok: false; error: any }>;
};

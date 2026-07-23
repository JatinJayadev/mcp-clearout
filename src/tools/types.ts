export type ToolContext = {
  clearoutApiBaseUrl: string;
  getClearoutApiHeaders: (accessToken: string) => Record<string, string>;
  requireAccessToken: () => Promise<
    { ok: true; accessToken: string } | { ok: false; error: any }
  >;
};

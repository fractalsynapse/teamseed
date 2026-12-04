import type { APIRoute } from "astro";
import { getRuntime } from "../../../server/runtime.mjs";

export const GET: APIRoute = () => {
  const { origin, issuer } = getRuntime().config;
  if (!issuer) return Response.json({ code: "unavailable", message: "Identity is not configured." }, { status: 503 });
  return Response.json({
    resource: origin + "/mcp",
    authorization_servers: [issuer],
    bearer_methods_supported: ["header"],
    scopes_supported: ["knowledge:read", "knowledge:draft"],
  }, { headers: { "Cache-Control": "no-store" } });
};

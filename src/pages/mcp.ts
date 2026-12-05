import type { APIRoute } from "astro";
import { getRuntime } from "../server/runtime.mjs";

export const ALL: APIRoute = ({ request }) => getRuntime().mcp(request);

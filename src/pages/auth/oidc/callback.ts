import type { APIRoute } from "astro";
import { getRuntime } from "../../../server/runtime.mjs";
import { SESSION_COOKIE } from "../../../server/identity.mjs";
import { Problem } from "../../../server/problem.mjs";

export const GET: APIRoute = async ({ request, cookies, redirect }) => {
  const runtime = getRuntime();
  try {
    const result = await runtime.identity.finish(request);
    cookies.set(SESSION_COOKIE, result.session, {
      httpOnly: true, secure: runtime.config.secure, sameSite: "lax", maxAge: result.maxAge, path: "/",
    });
    return redirect(result.next, 303);
  } catch (error) {
    return new Response(error instanceof Problem ? error.message : "Sign-in is temporarily unavailable.", {
      status: error instanceof Problem ? error.status : 503,
      headers: { "Cache-Control": "no-store", "Content-Type": "text/plain" },
    });
  }
};

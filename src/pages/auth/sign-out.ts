import type { APIRoute } from "astro";
import { getRuntime } from "../../server/runtime.mjs";
import { SESSION_COOKIE } from "../../server/identity.mjs";
import { Problem } from "../../server/problem.mjs";

export const POST: APIRoute = async ({ request, cookies, redirect }) => {
  try {
    const form = await request.formData();
    getRuntime().identity.signOut(request, form.get("csrf"));
    cookies.delete(SESSION_COOKIE, { path: "/" });
    return redirect("/", 303);
  } catch (error) {
    return new Response(error instanceof Problem ? error.message : "Sign-out is temporarily unavailable.", {
      status: error instanceof Problem ? error.status : 503, headers: { "Cache-Control": "no-store", "Content-Type": "text/plain" },
    });
  }
};

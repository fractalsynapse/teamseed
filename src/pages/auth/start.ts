import type { APIRoute } from "astro";
import { getRuntime } from "../../server/runtime.mjs";
import { Problem } from "../../server/problem.mjs";

export const POST: APIRoute = async ({ request, redirect }) => {
  try {
    const location = await getRuntime().identity.start(request, await request.formData());
    return redirect(location, 303);
  } catch (error) {
    const status = error instanceof Problem ? error.status : 503;
    const message = error instanceof Problem ? error.message : "Sign-in is temporarily unavailable.";
    return new Response(message, { status, headers: { "Cache-Control": "no-store", "Content-Type": "text/plain" } });
  }
};

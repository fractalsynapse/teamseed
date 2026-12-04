import MarkdownIt from "markdown-it";
import { getRuntime } from "./runtime.mjs";
import { cookie, CSRF_COOKIE } from "./identity.mjs";
import { token } from "./store.mjs";
import { Problem } from "./problem.mjs";

const renderer = new MarkdownIt({ html: false, linkify: false });
export const markdown = body => renderer.render(body);

export function browserToken(context, runtime = getRuntime()) {
  const existing = cookie(context.request, CSRF_COOKIE);
  if (existing) return existing;
  const fresh = token();
  context.cookies.set(CSRF_COOKIE, fresh, {
    path: "/", sameSite: "lax", secure: runtime.config.secure, httpOnly: true, maxAge: 24 * 3600,
  });
  return fresh;
}

export function workspace(context, routeId, params = {}) {
  const runtime = getRuntime();
  context.response.headers.set("Cache-Control", "no-store");
  context.response.headers.set("Referrer-Policy", "same-origin");
  const csrf = browserToken(context, runtime);
  const actor = runtime.identity.actorFromBrowser(context.request);
  if (!actor) {
    try {
      const { id } = runtime.identity.continuation(routeId, params, csrf);
      return { response: context.redirect("/sign-in?intent=" + encodeURIComponent(id)) };
    } catch (error) {
      if (!(error instanceof Problem)) throw error;
      return { response: new Response("This page is unavailable.", { status: 404 }) };
    }
  }
  return { runtime, actor, csrf };
}

export function pageResult(context, work) {
  try { return { value: work() }; }
  catch (error) {
    if (!(error instanceof Problem)) throw error;
    context.response.status = error.status;
    return { error: error.message };
  }
}

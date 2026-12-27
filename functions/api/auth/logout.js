import { cookie, getCookie, json, originIsAllowed, sha256Hex } from "../../_lib/auth.js";

export async function onRequestPost({ request, env }) {
  if (!env.PUBLIC_ORIGIN || request.headers.get("origin") !== env.PUBLIC_ORIGIN) {
    return json({ error: "origin_not_allowed" }, 403, {
      "set-cookie": cookie("loshnica_session", "", { path: "/", maxAge: 0 })
    });
  }

  const token = getCookie(request, "loshnica_session");
  if (token && env.DB) {
    try {
      const tokenHash = await sha256Hex(token);
      await env.DB.prepare("DELETE FROM auth_sessions WHERE token_hash = ?").bind(tokenHash).run();
    } catch {
      return json({ error: "logout_unavailable" }, 503);
    }
  }

  return json({ ok: true }, 200, {
    "set-cookie": cookie("loshnica_session", "", { path: "/", maxAge: 0 })
  });
}

import { getCookie, json, sha256Hex } from "../../_lib/auth.js";

export async function onRequestGet({ request, env }) {
  if (!env.DB) return json({ authenticated: false }, 503);
  const token = getCookie(request, "loshnica_session");
  if (!token) {
    if (!env.TELEGRAM_CLIENT_ID || !env.TELEGRAM_CLIENT_SECRET) {
      return json({ authenticated: false, login_configured: false }, 503);
    }
    return json({ authenticated: false }, 401);
  }

  try {
    const tokenHash = await sha256Hex(token);
    const user = await env.DB.prepare(
      "SELECT u.id, u.display_name, u.badge, u.telegram_username " +
      "FROM auth_sessions s JOIN users u ON u.id = s.user_id " +
      "WHERE s.token_hash = ? AND s.expires_at > ? AND u.status = 'active' LIMIT 1"
    ).bind(tokenHash, new Date().toISOString()).first();

    if (!user) return json({ authenticated: false }, 401);
    return json({
      authenticated: true,
      user: {
        id: user.id,
        display_name: user.display_name,
        badge: user.badge,
        telegram_username: user.telegram_username
      }
    });
  } catch {
    return json({ authenticated: false, error: "session_unavailable" }, 503);
  }
}

const ALLOWED_BADGES = new Set(["Житель", "Дачник", "Водитель", "Гость"]);

export async function onRequestPatch({ request, env }) {
  if (!env.DB || !env.PUBLIC_ORIGIN) return json({ error: "service_not_ready" }, 503);
  if (request.headers.get("origin") !== env.PUBLIC_ORIGIN) return json({ error: "origin_not_allowed" }, 403);

  const token = getCookie(request, "loshnica_session");
  if (!token) return json({ error: "authentication_required" }, 401);

  let body;
  try { body = await request.json(); } catch { return json({ error: "invalid_json" }, 400); }
  if (!body || typeof body !== "object" || Array.isArray(body)) return json({ error: "invalid_payload" }, 400);

  const displayName = typeof body.display_name === "string" ? body.display_name.trim() : "";
  const badge = typeof body.badge === "string" ? body.badge : "";
  if (displayName.length < 2 || displayName.length > 60) return json({ error: "invalid_display_name" }, 400);
  if (!ALLOWED_BADGES.has(badge)) return json({ error: "invalid_badge" }, 400);

  try {
    const tokenHash = await sha256Hex(token);
    const session = await env.DB.prepare(
      "SELECT u.id FROM auth_sessions s JOIN users u ON u.id = s.user_id " +
      "WHERE s.token_hash = ? AND s.expires_at > ? AND u.status = 'active' LIMIT 1"
    ).bind(tokenHash, new Date().toISOString()).first();
    if (!session) return json({ error: "authentication_required" }, 401);

    await env.DB.prepare(
      "UPDATE users SET display_name = ?, badge = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?"
    ).bind(displayName, badge, session.id).run();
    return json({ ok: true, user: { display_name: displayName, badge } });
  } catch {
    return json({ error: "profile_update_failed" }, 503);
  }
}

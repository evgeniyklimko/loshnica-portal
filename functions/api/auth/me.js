import { getCookie, json, sha256Hex } from "../../_lib/auth.js";

export async function onRequestGet({ request, env }) {
  if (!env.DB) return json({ authenticated: false }, 503);
  const token = getCookie(request, "loshnica_session");
  if (!token) return json({ authenticated: false }, 401);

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

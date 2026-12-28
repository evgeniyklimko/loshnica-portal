import { getCookie, json, sha256Hex } from "../../_lib/auth.js";
import { getPublicOrigin } from "../../_lib/public-origin.js";

const PARTICIPANT_TYPES = new Set(["Гость", "Житель Лошницы"]);

async function getProfile(env, userId) {
  return env.DB.prepare(
    "SELECT u.id, u.display_name, u.telegram_username, u.telegram_picture_url, u.participant_type, " +
    "u.community_moderator_revoked_at, u.honorary_resident_awarded_at, " +
    "(SELECT COUNT(*) FROM submissions s WHERE s.author_id = u.id AND s.status = 'published') AS published_count " +
    "FROM users u WHERE u.id = ? AND u.status = 'active' LIMIT 1"
  ).bind(userId).first();
}

function publicProfile(user, siteAdmin = false) {
  const publishedCount = Number(user.published_count) || 0;
  const honorary = Boolean(user.honorary_resident_awarded_at);
  return {
    id: user.id,
    display_name: user.display_name,
    badge: honorary ? "Почётный житель" : user.participant_type,
    participant_type: user.participant_type,
    published_count: publishedCount,
    honorary_resident: honorary,
    community_moderator: honorary && !user.community_moderator_revoked_at,
    telegram_username: user.telegram_username,
    avatar_url: user.telegram_picture_url,
    site_admin: siteAdmin
  };
}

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
    const session = await env.DB.prepare(
      "SELECT u.id, u.telegram_sub FROM auth_sessions s JOIN users u ON u.id = s.user_id " +
      "WHERE s.token_hash = ? AND s.expires_at > ? AND u.status = 'active' LIMIT 1"
    ).bind(tokenHash, new Date().toISOString()).first();

    if (!session) return json({ authenticated: false }, 401);
    const user = await getProfile(env, session.id);
    if (!user) return json({ authenticated: false }, 401);

    return json({ authenticated: true, user: publicProfile(user, Boolean(env.ADMIN_TELEGRAM_SUBJECT && session.telegram_sub === env.ADMIN_TELEGRAM_SUBJECT)) });
  } catch {
    return json({ authenticated: false, error: "session_unavailable" }, 503);
  }
}

export async function onRequestPatch({ request, env }) {
  if (!env.DB || !env.PUBLIC_ORIGIN) return json({ error: "service_not_ready" }, 503);
  let publicOrigin;
  try {
    publicOrigin = getPublicOrigin(request, env);
  } catch {
    return json({ error: "service_not_ready" }, 503);
  }
  if (request.headers.get("origin") !== publicOrigin) return json({ error: "origin_not_allowed" }, 403);

  const token = getCookie(request, "loshnica_session");
  if (!token) return json({ error: "authentication_required" }, 401);

  let body;
  try { body = await request.json(); } catch { return json({ error: "invalid_json" }, 400); }
  if (!body || typeof body !== "object" || Array.isArray(body)) return json({ error: "invalid_payload" }, 400);

  const displayName = typeof body.display_name === "string" ? body.display_name.trim() : "";
  const participantType = typeof body.participant_type === "string" ? body.participant_type : "";
  if (displayName.length < 2 || displayName.length > 60) return json({ error: "invalid_display_name" }, 400);
  if (!PARTICIPANT_TYPES.has(participantType)) return json({ error: "invalid_participant_type" }, 400);

  try {
    const tokenHash = await sha256Hex(token);
    const session = await env.DB.prepare(
      "SELECT u.id, u.telegram_sub FROM auth_sessions s JOIN users u ON u.id = s.user_id " +
      "WHERE s.token_hash = ? AND s.expires_at > ? AND u.status = 'active' LIMIT 1"
    ).bind(tokenHash, new Date().toISOString()).first();
    if (!session) return json({ error: "authentication_required" }, 401);

    await env.DB.prepare(
      "UPDATE users SET display_name = ?, participant_type = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?"
    ).bind(displayName, participantType, session.id).run();

    const user = await getProfile(env, session.id);
    return json({ ok: true, user: publicProfile(user, Boolean(env.ADMIN_TELEGRAM_SUBJECT && session.telegram_sub === env.ADMIN_TELEGRAM_SUBJECT)) });
  } catch {
    return json({ error: "profile_update_failed" }, 503);
  }
}

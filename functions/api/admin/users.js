import { json } from "../../_lib/auth.js";
import { getSessionUser } from "../../_lib/session.js";

export async function onRequestGet({ request, env }) {
  if (!env.DB || !env.ADMIN_TELEGRAM_SUBJECT) return json({ error: "admin_not_configured" }, 503);
  const admin = await getSessionUser(request, env);
  if (!admin || admin.telegram_sub !== env.ADMIN_TELEGRAM_SUBJECT) return json({ error: "forbidden" }, 403);

  try {
    const result = await env.DB.prepare(
      "SELECT u.id, u.display_name, u.telegram_username, u.participant_type, " +
      "u.community_moderator_revoked_at, u.community_moderator_revoke_note, u.honorary_resident_awarded_at, " +
      "(SELECT COUNT(*) FROM submissions s WHERE s.author_id = u.id AND s.status = 'published' AND s.category <> 'Работа или услуга') AS published_count " +
      "FROM users u WHERE u.status = 'active' ORDER BY published_count DESC, u.created_at DESC LIMIT 200"
    ).all();
    return json({ items: result.results || [] });
  } catch {
    return json({ error: "users_unavailable" }, 503);
  }
}

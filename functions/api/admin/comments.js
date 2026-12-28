import { json } from "../../_lib/auth.js";
import { getSessionUser } from "../../_lib/session.js";

export async function onRequestGet({ request, env }) {
  if (!env.DB || !env.ADMIN_TELEGRAM_SUBJECT) return json({ error: "admin_not_configured" }, 503);
  const admin = await getSessionUser(request, env);
  if (!admin || admin.telegram_sub !== env.ADMIN_TELEGRAM_SUBJECT) return json({ error: "forbidden" }, 403);

  try {
    const result = await env.DB.prepare(
      "SELECT c.id, c.post_path, c.body, c.created_at, " +
      "u.id AS author_id, u.display_name AS author_name, u.telegram_username, " +
      "CASE WHEN u.honorary_resident_awarded_at IS NOT NULL THEN 'Почётный житель' ELSE u.participant_type END AS author_badge " +
      "FROM comments c JOIN users u ON u.id = c.author_id " +
      "WHERE c.status = 'pending' AND u.status = 'active' " +
      "ORDER BY c.created_at ASC LIMIT 100"
    ).all();
    return json({ items: result.results || [] });
  } catch {
    return json({ error: "comments_unavailable" }, 503);
  }
}

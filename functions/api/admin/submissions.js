import { json } from "../../_lib/auth.js";
import { getSessionUser } from "../../_lib/session.js";

export async function onRequestGet({ request, env }) {
  if (!env.DB || !env.ADMIN_TELEGRAM_SUBJECT) return json({ error: "admin_not_configured" }, 503);
  const user = await getSessionUser(request, env);
  if (!user || user.telegram_sub !== env.ADMIN_TELEGRAM_SUBJECT) {
    return json({ error: "forbidden" }, 403);
  }

  try {
    const result = await env.DB.prepare(
      "SELECT s.id, s.category, s.title, s.body, s.place, s.event_date, s.editor_contact, " +
      "s.status, s.created_at, u.display_name AS author_name, CASE WHEN (SELECT COUNT(*) FROM submissions ps WHERE ps.author_id = u.id AND ps.status = 'published') >= 5 THEN 'Почётный житель' ELSE u.participant_type END AS author_badge, " +
      "(SELECT COUNT(*) FROM submission_photos p WHERE p.submission_id = s.id) AS photo_count, " +
      "(SELECT GROUP_CONCAT(p.id, ',') FROM submission_photos p WHERE p.submission_id = s.id) AS photo_ids " +
      "FROM submissions s JOIN users u ON u.id = s.author_id " +
      "WHERE s.status IN ('pending', 'needs_info') ORDER BY s.created_at ASC LIMIT 100"
    ).all();
    return json({ items: result.results || [] });
  } catch {
    return json({ error: "moderation_queue_unavailable" }, 503);
  }
}

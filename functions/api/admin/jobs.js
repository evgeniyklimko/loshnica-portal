import { json } from "../../_lib/auth.js";
import { getSessionUser } from "../../_lib/session.js";

export async function onRequestGet({ request, env }) {
  if (!env.DB || !env.ADMIN_TELEGRAM_SUBJECT) return json({ error: "admin_not_configured" }, 503);
  const admin = await getSessionUser(request, env);
  if (!admin) return json({ error: "authentication_required" }, 401);
  if (admin.telegram_sub !== env.ADMIN_TELEGRAM_SUBJECT) {
    return json({ error: "forbidden" }, 403);
  }

  try {
    const result = await env.DB.prepare(
      "SELECT s.id, s.title, s.body, s.place, s.event_date, s.status, " +
      "s.created_at, s.updated_at, s.published_at, " +
      "datetime(COALESCE(s.published_at, s.updated_at), '+3 months', 'floor') AS expires_at, " +
      "CASE WHEN s.status = 'published' AND datetime(COALESCE(s.published_at, s.updated_at), '+3 months', 'floor') <= datetime('now') THEN 1 ELSE 0 END AS expired, " +
      "u.display_name AS author_name, " +
      "(SELECT COUNT(*) FROM submission_photos p WHERE p.submission_id = s.id) AS photo_count " +
      "FROM submissions s JOIN users u ON u.id = s.author_id " +
      "WHERE s.category = 'Работа или услуга' " +
      "ORDER BY CASE s.status WHEN 'pending' THEN 0 WHEN 'needs_info' THEN 0 WHEN 'published' THEN 1 WHEN 'archived' THEN 2 ELSE 3 END, " +
      "COALESCE(s.published_at, s.updated_at) DESC LIMIT 200"
    ).all();
    const items = result.results || [];
    return json({
      items,
      counts: {
        all: items.length,
        pending: items.filter(item => ["pending", "needs_info"].includes(item.status)).length,
        active: items.filter(item => item.status === "published" && !item.expired).length,
        expired: items.filter(item => item.status === "published" && item.expired).length,
        archived: items.filter(item => ["archived", "rejected"].includes(item.status)).length
      }
    });
  } catch {
    return json({ error: "jobs_unavailable" }, 503);
  }
}

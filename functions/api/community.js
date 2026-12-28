import { json } from "../_lib/auth.js";

export async function onRequestGet({ env }) {
  if (!env.DB) return json({ items: [] }, 503);
  try {
    const result = await env.DB.prepare(
      "SELECT s.id, s.category, s.title, s.body, s.place, s.event_date, " +
      "COALESCE(s.published_at, s.updated_at) AS published_at, " +
      "u.display_name AS author_name, CASE WHEN (SELECT COUNT(*) FROM submissions ps WHERE ps.author_id = u.id AND ps.status = 'published') >= 5 THEN 'Почётный житель' ELSE u.participant_type END AS author_badge, " +
      "(SELECT GROUP_CONCAT(p.id, ',') FROM submission_photos p WHERE p.submission_id = s.id) AS photo_ids " +
      "FROM submissions s JOIN users u ON u.id = s.author_id " +
      "WHERE s.status = 'published' AND u.status = 'active' " +
      "ORDER BY COALESCE(s.published_at, s.updated_at) DESC LIMIT 50"
    ).all();
    return json({ items: result.results || [] });
  } catch {
    return json({ items: [], error: "community_feed_unavailable" }, 503);
  }
}

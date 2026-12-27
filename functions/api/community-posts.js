import { json } from "../_lib/auth.js";

export async function onRequestGet({ env }) {
  if (!env.DB) return json({ items: [] }, 503);
  try {
    const result = await env.DB.prepare(
      "SELECT s.id, s.category, s.title, s.body, s.place, s.event_date, " +
      "COALESCE(s.published_at, s.updated_at) AS published_at, " +
      "u.display_name AS author_name, u.badge AS author_badge " +
      "FROM submissions s JOIN users u ON u.id = s.author_id " +
      "WHERE s.status = 'published' AND u.status = 'active' " +
      "ORDER BY COALESCE(s.published_at, s.updated_at) DESC LIMIT 50"
    ).all();
    return json({ items: result.results || [] });
  } catch {
    return json({ items: [], error: "community_posts_unavailable" }, 503);
  }
}

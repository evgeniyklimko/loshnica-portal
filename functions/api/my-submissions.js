import { json } from "../_lib/auth.js";
import { getSessionUser } from "../_lib/session.js";

export async function onRequestGet({ request, env }) {
  if (!env.DB) return json({ error: "service_not_ready" }, 503);

  const user = await getSessionUser(request, env);
  if (!user) return json({ error: "authentication_required" }, 401);

  try {
    const result = await env.DB.prepare(
      "SELECT s.id, s.category, s.title, s.place, s.event_date, s.status, " +
      "s.created_at, s.updated_at, s.published_at, s.moderator_note, " +
      "(SELECT COUNT(*) FROM submission_photos p WHERE p.submission_id = s.id) AS photo_count " +
      "FROM submissions s WHERE s.author_id = ? " +
      "ORDER BY s.created_at DESC LIMIT 100"
    ).bind(user.id).all();

    return json({ items: result.results || [] });
  } catch {
    return json({ error: "my_submissions_unavailable" }, 503);
  }
}

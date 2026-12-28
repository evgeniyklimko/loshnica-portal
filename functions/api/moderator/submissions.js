import { json } from "../../_lib/auth.js";
import { getCommunityModerator } from "../../_lib/community-moderator.js";

export async function onRequestGet({ request, env }) {
  if (!env.DB) return json({ error: "service_not_ready" }, 503);
  const moderator = await getCommunityModerator(request, env);
  if (!moderator) return json({ error: "moderator_access_required" }, 403);

  try {
    const result = await env.DB.prepare(
      "SELECT s.id, s.category, s.title, s.body, s.place, s.event_date, s.status, s.created_at, " +
      "u.display_name AS author_name, " +
      "CASE WHEN (SELECT COUNT(*) FROM submissions ps WHERE ps.author_id = u.id AND ps.status = 'published') >= 5 " +
      "THEN 'Почётный житель' ELSE u.participant_type END AS author_badge, " +
      "(SELECT COUNT(*) FROM submission_photos p WHERE p.submission_id = s.id) AS photo_count, " +
      "(SELECT GROUP_CONCAT(p.id, ',') FROM submission_photos p WHERE p.submission_id = s.id) AS photo_ids " +
      "FROM submissions s JOIN users u ON u.id = s.author_id " +
      "WHERE s.status IN ('pending', 'needs_info', 'published') AND s.author_id <> ? AND u.status = 'active' " +
      "ORDER BY s.created_at ASC LIMIT 100"
    ).bind(moderator.id).all();
    return json({ items: result.results || [], moderator: { published_count: moderator.published_count } });
  } catch {
    return json({ error: "moderation_queue_unavailable" }, 503);
  }
}

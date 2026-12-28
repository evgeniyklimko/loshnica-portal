import { json } from "../../_lib/auth.js";
import { getSessionUser } from "../../_lib/session.js";
import { getCommunityModerator } from "../../_lib/community-moderator.js";

export async function onRequestGet({ request, env }) {
  if (!env.DB) return json({ error: "service_not_ready" }, 503);
  const user = await getSessionUser(request, env);
  const isOwner = Boolean(user && env.ADMIN_TELEGRAM_SUBJECT && user.telegram_sub === env.ADMIN_TELEGRAM_SUBJECT);
  const moderator = isOwner ? null : await getCommunityModerator(request, env);
  if (!isOwner && !moderator) return json({ error: "forbidden" }, 403);

  try {
    const result = await env.DB.prepare(
      "SELECT c.id, c.post_path, c.body, c.created_at, c.parent_id, c.depth, " +
      "u.id AS author_id, u.display_name AS author_name, u.telegram_username, " +
      "CASE WHEN u.honorary_resident_awarded_at IS NOT NULL THEN 'Почётный житель' ELSE u.participant_type END AS author_badge " +
      "FROM comments c JOIN users u ON u.id = c.author_id " +
      "WHERE c.status = 'pending' AND u.status = 'active' " +
      (isOwner ? "" : "AND c.author_id <> ? ") +
      "ORDER BY c.created_at ASC LIMIT 100"
    );
    const rows = isOwner ? await result.all() : await result.bind(moderator.id).all();
    return json({ items: rows.results || [], moderator_role: isOwner ? "owner" : "community_moderator" });
  } catch {
    return json({ error: "comments_unavailable" }, 503);
  }
}

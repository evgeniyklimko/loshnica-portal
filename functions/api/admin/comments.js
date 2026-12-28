import { json } from "../../_lib/auth.js";
import { getSessionUser } from "../../_lib/session.js";
import { getCommunityModerator } from "../../_lib/community-moderator.js";

export async function onRequestGet({ request, env }) {
  if (!env.DB) return json({ error: "service_not_ready" }, 503);
  const user = await getSessionUser(request, env);
  const isOwner = Boolean(user && env.ADMIN_TELEGRAM_SUBJECT && user.telegram_sub === env.ADMIN_TELEGRAM_SUBJECT);
  const moderator = isOwner ? null : await getCommunityModerator(request, env);
  if (!isOwner && !moderator) return json({ error: "forbidden" }, 403);

  const requestedStatus = new URL(request.url).searchParams.get("status") || "pending";
  if (!["pending", "published"].includes(requestedStatus)) return json({ error: "invalid_status" }, 400);

  try {
    const statement = env.DB.prepare(
      "SELECT c.id, c.post_path, c.body, c.created_at, c.parent_id, c.depth, c.hidden_at, c.hidden_note, " +
      "u.id AS author_id, u.display_name AS author_name, u.telegram_username, " +
      "CASE WHEN u.honorary_resident_awarded_at IS NOT NULL THEN 'Почётный житель' ELSE u.participant_type END AS author_badge " +
      "FROM comments c JOIN users u ON u.id = c.author_id " +
      "WHERE c.status = ? AND u.status = 'active' " +
      (isOwner ? "" : "AND c.author_id <> ? ") +
      "ORDER BY c.created_at ASC LIMIT 100"
    );
    const rows = isOwner
      ? await statement.bind(requestedStatus).all()
      : await statement.bind(requestedStatus, moderator.id).all();
    return json({ items: rows.results || [], moderator_role: isOwner ? "owner" : "community_moderator", status: requestedStatus });
  } catch {
    return json({ error: "comments_unavailable" }, 503);
  }
}

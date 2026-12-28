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
    const statement = env.DB.prepare(
      "SELECT r.id, r.comment_id, r.reason, r.details, r.created_at, " +
      "reporter.display_name AS reporter_name, c.body AS comment_body, c.post_path, " +
      "author.id AS author_id, author.display_name AS author_name " +
      "FROM comment_reports r JOIN comments c ON c.id = r.comment_id " +
      "JOIN users reporter ON reporter.id = r.reporter_id " +
      "JOIN users author ON author.id = c.author_id " +
      "WHERE r.status = 'pending' " +
      (isOwner ? "" : "AND author.id <> ? ") +
      "ORDER BY r.created_at ASC LIMIT 100"
    );
    const result = isOwner ? await statement.all() : await statement.bind(moderator.id).all();
    return json({ items: result.results || [], moderator_role: isOwner ? "owner" : "community_moderator" });
  } catch {
    return json({ error: "comment_reports_unavailable" }, 503);
  }
}

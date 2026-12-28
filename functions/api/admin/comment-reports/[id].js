import { json } from "../../../_lib/auth.js";
import { getSessionUser } from "../../../_lib/session.js";
import { getCommunityModerator } from "../../../_lib/community-moderator.js";
import { isSameOrigin } from "../../../_lib/rides.js";

const ALLOWED = new Set(["reviewed", "dismissed"]);

export async function onRequestPatch({ request, env, params }) {
  if (!env.DB) return json({ error: "service_not_ready" }, 503);
  if (!isSameOrigin(request)) return json({ error: "origin_not_allowed" }, 403);
  const user = await getSessionUser(request, env);
  const isOwner = Boolean(user && env.ADMIN_TELEGRAM_SUBJECT && user.telegram_sub === env.ADMIN_TELEGRAM_SUBJECT);
  const moderator = isOwner ? null : await getCommunityModerator(request, env);
  const actor = isOwner ? user : moderator;
  if (!actor) return json({ error: "forbidden" }, 403);

  let body;
  try { body = await request.json(); } catch { return json({ error: "invalid_json" }, 400); }
  const status = typeof body?.status === "string" ? body.status : "";
  const note = typeof body?.note === "string" ? body.note.trim().slice(0, 1000) : "";
  if (!ALLOWED.has(status)) return json({ error: "invalid_status" }, 400);

  try {
    const report = await env.DB.prepare(
      "SELECT r.id, r.status, c.author_id FROM comment_reports r " +
      "JOIN comments c ON c.id = r.comment_id WHERE r.id = ? LIMIT 1"
    ).bind(params.id).first();
    if (!report || report.status !== "pending") return json({ error: "not_found" }, 404);
    if (!isOwner && report.author_id === actor.id) {
      return json({ error: "cannot_review_own_comment_report" }, 403);
    }

    const now = new Date().toISOString();
    const auditId = crypto.randomUUID();
    const results = await env.DB.batch([
      env.DB.prepare(
        "UPDATE comment_reports SET status = ?, reviewed_at = ?, reviewed_by = ? " +
        "WHERE id = ? AND status = 'pending' AND (? = 1 OR comment_id IN (" +
        "SELECT id FROM comments WHERE author_id <> ?))"
      ).bind(status, now, actor.id, params.id, isOwner ? 1 : 0, actor.id),
      env.DB.prepare(
        "INSERT INTO comment_moderation_audit " +
        "(id, report_id, actor_id, actor_role, action, previous_state, new_state, note) " +
        "SELECT ?, ?, ?, ?, ?, 'pending', ?, ? WHERE EXISTS (" +
        "SELECT 1 FROM comment_reports WHERE id = ? AND status = ? AND reviewed_at = ? AND reviewed_by = ?)"
      ).bind(auditId, params.id, actor.id, isOwner ? "owner" : "community_moderator",
        status === "reviewed" ? "report_reviewed" : "report_dismissed",
        status, note || null, params.id, status, now, actor.id)
    ]);
    if ((results[0]?.meta?.changes ?? 0) !== 1) {
      return json({ error: "invalid_status_transition" }, 409);
    }
    return json({ ok: true, id: params.id, status });
  } catch {
    return json({ error: "comment_report_update_failed" }, 503);
  }
}

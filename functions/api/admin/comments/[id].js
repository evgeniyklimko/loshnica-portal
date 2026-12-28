import { json } from "../../../_lib/auth.js";
import { getSessionUser } from "../../../_lib/session.js";
import { getCommunityModerator } from "../../../_lib/community-moderator.js";
import { isSameOrigin } from "../../../_lib/rides.js";

const ALLOWED = new Set(["published", "rejected", "hidden", "restored"]);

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
  const action = typeof body?.status === "string" ? body.status : "";
  const note = typeof body?.note === "string" ? body.note.trim().slice(0, 1000) : "";
  if (!ALLOWED.has(action)) return json({ error: "invalid_status" }, 400);

  try {
    const existing = await env.DB.prepare(
      "SELECT id, author_id, status, hidden_at FROM comments WHERE id = ? LIMIT 1"
    ).bind(params.id).first();
    if (!existing) return json({ error: "not_found" }, 404);
    if (!isOwner && existing.author_id === actor.id) {
      return json({ error: "cannot_moderate_own_comment" }, 403);
    }

    const isStatusDecision = action === "published" || action === "rejected";
    if (isStatusDecision && existing.status !== "pending") {
      return json({ error: "invalid_status_transition" }, 409);
    }
    if (action === "hidden" && (existing.status !== "published" || existing.hidden_at)) {
      return json({ error: "invalid_status_transition" }, 409);
    }
    if (action === "restored" && (existing.status !== "published" || !existing.hidden_at)) {
      return json({ error: "invalid_status_transition" }, 409);
    }

    const now = new Date().toISOString();
    const auditId = crypto.randomUUID();
    const actorRole = isOwner ? "owner" : "community_moderator";
    let update;
    if (isStatusDecision) {
      update = env.DB.prepare(
        "UPDATE comments SET status = ?, moderator_note = ?, updated_at = ?, " +
        "published_at = CASE WHEN ? = 'published' THEN ? ELSE published_at END " +
        "WHERE id = ? AND status = 'pending' AND (? = 1 OR author_id <> ?)"
      ).bind(action, note || null, now, action, now, params.id, isOwner ? 1 : 0, actor.id);
    } else if (action === "hidden") {
      update = env.DB.prepare(
        "UPDATE comments SET hidden_at = ?, hidden_by = ?, hidden_note = ?, updated_at = ? " +
        "WHERE id = ? AND status = 'published' AND hidden_at IS NULL AND (? = 1 OR author_id <> ?)"
      ).bind(now, actor.id, note || null, now, params.id, isOwner ? 1 : 0, actor.id);
    } else {
      update = env.DB.prepare(
        "UPDATE comments SET hidden_at = NULL, hidden_by = NULL, hidden_note = NULL, updated_at = ? " +
        "WHERE id = ? AND status = 'published' AND hidden_at IS NOT NULL AND (? = 1 OR author_id <> ?)"
      ).bind(now, params.id, isOwner ? 1 : 0, actor.id);
    }

    const previousState = JSON.stringify({ status: existing.status, hidden: Boolean(existing.hidden_at) });
    const newState = JSON.stringify({
      status: isStatusDecision ? action : existing.status,
      hidden: action === "hidden" ? true : action === "restored" ? false : Boolean(existing.hidden_at)
    });
    const statements = [update];
    if (isStatusDecision) {
      statements.push(env.DB.prepare(
        "INSERT INTO comment_moderation_events (id, comment_id, actor_id, action, note) " +
        "SELECT ?, ?, ?, ?, ? WHERE EXISTS (" +
        "SELECT 1 FROM comments WHERE id = ? AND status = ? AND updated_at = ?)"
      ).bind(crypto.randomUUID(), params.id, actor.id, action, note || null, params.id, action, now));
    }
    statements.push(env.DB.prepare(
      "INSERT INTO comment_moderation_audit " +
      "(id, comment_id, actor_id, actor_role, action, previous_state, new_state, note) " +
      "SELECT ?, ?, ?, ?, ?, ?, ?, ? WHERE EXISTS (" +
      "SELECT 1 FROM comments WHERE id = ? AND updated_at = ?)"
    ).bind(auditId, params.id, actor.id, actorRole, action, previousState, newState, note || null, params.id, now));

    const results = await env.DB.batch(statements);
    if ((results[0]?.meta?.changes ?? 0) !== 1) {
      return json({ error: "invalid_status_transition" }, 409);
    }
    return json({ ok: true, id: params.id, status: action });
  } catch {
    return json({ error: "comment_moderation_failed" }, 503);
  }
}

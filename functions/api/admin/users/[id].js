import { json } from "../../../_lib/auth.js";
import { getSessionUser } from "../../../_lib/session.js";
import { isSameOrigin } from "../../../_lib/rides.js";

export async function onRequestPatch({ request, env, params }) {
  if (!env.DB || !env.ADMIN_TELEGRAM_SUBJECT) {
    return json({ error: "admin_not_configured" }, 503);
  }
  if (!isSameOrigin(request)) return json({ error: "origin_not_allowed" }, 403);
  const admin = await getSessionUser(request, env);
  if (!admin || admin.telegram_sub !== env.ADMIN_TELEGRAM_SUBJECT) return json({ error: "forbidden" }, 403);

  let body;
  try { body = await request.json(); } catch { return json({ error: "invalid_json" }, 400); }
  if (typeof body?.revoked !== "boolean") return json({ error: "invalid_payload" }, 400);
  const note = typeof body.note === "string" ? body.note.trim().slice(0, 1000) : "";

  try {
    const target = await env.DB.prepare(
      "SELECT id, telegram_sub FROM users WHERE id = ? AND status = 'active' LIMIT 1"
    ).bind(params.id).first();
    if (!target) return json({ error: "not_found" }, 404);
    if (target.telegram_sub === env.ADMIN_TELEGRAM_SUBJECT) return json({ error: "cannot_change_admin" }, 403);

    const now = new Date().toISOString();
    await env.DB.batch([
      env.DB.prepare(
        "UPDATE users SET community_moderator_revoked_at = ?, " +
        "community_moderator_revoked_by = ?, community_moderator_revoke_note = ?, " +
        "updated_at = CURRENT_TIMESTAMP WHERE id = ?"
      ).bind(body.revoked ? now : null, body.revoked ? admin.id : null, body.revoked ? (note || null) : null, target.id),
      env.DB.prepare(
        "INSERT INTO community_moderator_admin_events (id, target_user_id, actor_user_id, action, note) " +
        "VALUES (?, ?, ?, ?, ?)"
      ).bind(crypto.randomUUID(), target.id, admin.id, body.revoked ? "revoked" : "restored", note || null)
    ]);
    return json({ ok: true, user_id: target.id, community_moderator_revoked: body.revoked });
  } catch {
    return json({ error: "moderator_access_update_failed" }, 503);
  }
}

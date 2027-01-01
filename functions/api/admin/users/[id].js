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
      "SELECT id, telegram_sub, community_moderator_revoked_at FROM users WHERE id = ? AND status = 'active' LIMIT 1"
    ).bind(params.id).first();
    if (!target) return json({ error: "not_found" }, 404);
    if (target.telegram_sub === env.ADMIN_TELEGRAM_SUBJECT) return json({ error: "cannot_change_admin" }, 403);

    const now = new Date().toISOString();
    await env.DB.batch([
      env.DB.prepare(
        "UPDATE users SET community_moderator_revoked_at = ?, " +
        "community_moderator_revoked_by = ?, community_moderator_revoke_note = ?, " +
        "updated_at = CURRENT_TIMESTAMP WHERE id = ? AND status = 'active' " +
        "AND telegram_sub <> ? AND community_moderator_revoked_at IS ?"
      ).bind(
        body.revoked ? now : null,
        body.revoked ? admin.id : null,
        body.revoked ? (note || null) : null,
        target.id,
        env.ADMIN_TELEGRAM_SUBJECT,
        target.community_moderator_revoked_at
      ),
      env.DB.prepare(
        "SELECT CASE WHEN changes() = 1 THEN 1 ELSE abs(-9223372036854775808) END"
      ),
      env.DB.prepare(
        "INSERT INTO community_moderator_admin_events (id, target_user_id, actor_user_id, action, note) " +
        "SELECT ?, ?, ?, ?, ? WHERE changes() = 1"
      ).bind(crypto.randomUUID(), target.id, admin.id, body.revoked ? "revoked" : "restored", note || null),
      env.DB.prepare(
        "SELECT CASE WHEN changes() = 1 THEN 1 ELSE abs(-9223372036854775808) END"
      )
    ]);
    return json({ ok: true, user_id: target.id, community_moderator_revoked: body.revoked });
  } catch (error) {
    if (String(error?.message || "").toLowerCase().includes("integer overflow")) {
      return json({ error: "moderator_state_changed", message: "Статус участника уже изменился. Обновите список и повторите действие." }, 409);
    }
    return json({ error: "moderator_access_update_failed" }, 503);
  }
}

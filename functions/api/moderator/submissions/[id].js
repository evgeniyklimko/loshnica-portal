import { json } from "../../../_lib/auth.js";
import { getCommunityModerator } from "../../../_lib/community-moderator.js";
import { isSameOrigin } from "../../../_lib/rides.js";

const ALLOWED = new Set(["published", "rejected", "archived"]);

export async function onRequestPatch({ request, env, params }) {
  if (!env.DB) return json({ error: "service_not_ready" }, 503);
  if (!isSameOrigin(request)) return json({ error: "origin_not_allowed" }, 403);
  const moderator = await getCommunityModerator(request, env);
  if (!moderator) return json({ error: "moderator_access_required" }, 403);

  let body;
  try { body = await request.json(); } catch { return json({ error: "invalid_json" }, 400); }
  const status = typeof body?.status === "string" ? body.status : "";
  const note = typeof body?.note === "string" ? body.note.trim().slice(0, 1000) : "";
  if (!ALLOWED.has(status)) return json({ error: "invalid_status" }, 400);

  try {
    const existing = await env.DB.prepare(
      "SELECT id, author_id, status FROM submissions WHERE id = ?"
    ).bind(params.id).first();
    if (!existing) return json({ error: "not_found" }, 404);
    if (existing.author_id === moderator.id) return json({ error: "cannot_moderate_own_material" }, 403);

    const allowedTransition = status === "archived"
      ? existing.status === "published"
      : ["pending", "needs_info", "approved"].includes(existing.status);
    if (!allowedTransition) return json({ error: "invalid_status_transition" }, 409);

    const now = new Date().toISOString();
    await env.DB.batch([
      env.DB.prepare(
        "UPDATE submissions SET status = ?, moderator_note = ?, updated_at = ?, " +
        "published_at = CASE WHEN ? = 'published' THEN ? ELSE published_at END " +
        "WHERE id = ? AND status = ?"
      ).bind(status, note || null, now, status, now, params.id, existing.status),
      env.DB.prepare(
        "SELECT CASE WHEN changes() = 1 THEN 1 ELSE abs(-9223372036854775808) END"
      ),
      env.DB.prepare(
        "UPDATE users SET honorary_resident_awarded_at = COALESCE(honorary_resident_awarded_at, ?) " +
        "WHERE id = (SELECT author_id FROM submissions WHERE id = ? AND status = 'published') " +
        "AND (SELECT COUNT(*) FROM submissions s WHERE s.author_id = users.id AND s.status = 'published') >= 5"
      ).bind(now, params.id),
      env.DB.prepare(
        "INSERT INTO notifications (id, recipient_id, actor_id, type, resource_type, resource_id, title, body, dedupe_key) " +
        "SELECT ?, s.author_id, ?, 'submission_status', 'submission', s.id, " +
        "CASE s.status WHEN 'published' THEN 'Ваш материал опубликован' " +
        "WHEN 'rejected' THEN 'Редакция приняла решение по материалу' " +
        "WHEN 'archived' THEN 'Материал снят с публикации' ELSE 'Изменился статус материала' END, " +
        "'Откройте личный кабинет, чтобы посмотреть актуальный статус.', " +
        "'submission_status:' || s.id || ':' || s.status || ':' || ? " +
        "FROM submissions s WHERE s.id = ? AND s.status = ?"
      ).bind(crypto.randomUUID(), moderator.id, now, params.id, status),
      env.DB.prepare(
        "SELECT CASE WHEN changes() = 1 THEN 1 ELSE abs(-9223372036854775808) END"
      ),
      env.DB.prepare(
        "INSERT INTO community_moderation_events (id, submission_id, actor_id, action, note) " +
        "VALUES (?, ?, ?, ?, ?)"
      ).bind(crypto.randomUUID(), params.id, moderator.id, status, note || null)
    ]);
    return json({ ok: true, id: params.id, status });
  } catch (error) {
    if (String(error?.message || "").toLowerCase().includes("integer overflow")) {
      return json({ error: "invalid_status_transition" }, 409);
    }
    return json({ error: "moderation_update_failed" }, 503);
  }
}

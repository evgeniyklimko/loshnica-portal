import { json } from "../../../_lib/auth.js";
import { getSessionUser } from "../../../_lib/session.js";

const ALLOWED = new Set(["needs_info", "published", "rejected", "archived"]);

export async function onRequestPatch({ request, env, params }) {
  if (!env.DB || !env.ADMIN_TELEGRAM_SUBJECT) return json({ error: "admin_not_configured" }, 503);
  if (request.headers.get("origin") !== env.PUBLIC_ORIGIN) return json({ error: "origin_not_allowed" }, 403);
  const user = await getSessionUser(request, env);
  if (!user || user.telegram_sub !== env.ADMIN_TELEGRAM_SUBJECT) return json({ error: "forbidden" }, 403);

  let body;
  try { body = await request.json(); } catch { return json({ error: "invalid_json" }, 400); }
  const status = typeof body?.status === "string" ? body.status : "";
  const note = typeof body?.note === "string" ? body.note.trim().slice(0, 1000) : "";
  if (!ALLOWED.has(status)) return json({ error: "invalid_status" }, 400);

  const id = params.id;
  try {
    const existing = await env.DB.prepare("SELECT id FROM submissions WHERE id = ?").bind(id).first();
    if (!existing) return json({ error: "not_found" }, 404);

    const now = new Date().toISOString();
    const eventAction = status === "needs_info" ? "requested_changes" : status;

    // Keep the material status and its moderation audit event in one D1 batch.
    // If either statement fails, the batch is rolled back instead of leaving
    // a changed publication state without its corresponding audit record.
    await env.DB.batch([
      env.DB.prepare(
        "UPDATE submissions SET status = ?, moderator_note = ?, updated_at = ?, " +
        "published_at = CASE WHEN ? = 'published' THEN ? ELSE published_at END WHERE id = ?"
      ).bind(status, note || null, now, status, now, id),
      env.DB.prepare(
        "SELECT CASE WHEN changes() = 1 THEN 1 ELSE abs(-9223372036854775808) END"
      ),
      env.DB.prepare(
        "UPDATE users SET honorary_resident_awarded_at = COALESCE(honorary_resident_awarded_at, ?) " +
        "WHERE id = (SELECT author_id FROM submissions WHERE id = ? AND status = 'published') " +
        "AND (SELECT COUNT(*) FROM submissions s WHERE s.author_id = users.id AND s.status = 'published' AND s.category <> 'Работа или услуга') >= 5"
      ).bind(now, id),
      env.DB.prepare(
        "INSERT INTO notifications (id, recipient_id, actor_id, type, resource_type, resource_id, title, body, dedupe_key) " +
        "SELECT ?, s.author_id, ?, 'submission_status', 'submission', s.id, " +
        "CASE s.status WHEN 'published' THEN 'Ваш материал опубликован' " +
        "WHEN 'needs_info' THEN 'По материалу нужны уточнения' " +
        "WHEN 'rejected' THEN 'Редакция приняла решение по материалу' " +
        "WHEN 'archived' THEN 'Материал снят с публикации' ELSE 'Изменился статус материала' END, " +
        "'Откройте личный кабинет, чтобы посмотреть актуальный статус.', " +
        "'submission_status:' || s.id || ':' || s.status || ':' || ? " +
        "FROM submissions s WHERE s.id = ? AND s.status = ?"
      ).bind(crypto.randomUUID(), user.id, now, id, status),
      env.DB.prepare(
        "SELECT CASE WHEN changes() = 1 THEN 1 ELSE abs(-9223372036854775808) END"
      ),
      env.DB.prepare(
        "INSERT INTO moderation_events (id, submission_id, actor_kind, actor_id, action, note) " +
        "VALUES (?, ?, 'admin', ?, ?, ?)"
      ).bind(crypto.randomUUID(), id, user.id, eventAction, note || null)
    ]);

    return json({ ok: true, id, status });
  } catch {
    return json({ error: "moderation_update_failed" }, 503);
  }
}

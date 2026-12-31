import { json } from "../../../_lib/auth.js";
import { getSessionUser } from "../../../_lib/session.js";

const ALLOWED_STATUSES = new Set(["published", "archived", "rejected"]);
const has = (value, key) => Object.prototype.hasOwnProperty.call(value, key);

export async function onRequestPatch({ request, env, params }) {
  if (!env.DB || !env.ADMIN_TELEGRAM_SUBJECT || !env.PUBLIC_ORIGIN) {
    return json({ error: "admin_not_configured" }, 503);
  }
  let requestOrigin;
  try { requestOrigin = new URL(request.url).origin; } catch { return json({ error: "origin_not_allowed" }, 403); }
  if (request.headers.get("origin") !== requestOrigin) {
    return json({ error: "origin_not_allowed" }, 403);
  }

  const admin = await getSessionUser(request, env);
  if (!admin) return json({ error: "authentication_required" }, 401);
  if (admin.telegram_sub !== env.ADMIN_TELEGRAM_SUBJECT) {
    return json({ error: "forbidden" }, 403);
  }

  let body;
  try { body = await request.json(); } catch { return json({ error: "invalid_json" }, 400); }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return json({ error: "invalid_payload" }, 400);
  }

  const fields = [];
  const values = [];
  if (has(body, "title")) {
    const title = typeof body.title === "string" ? body.title.trim() : "";
    if (title.length < 5 || title.length > 120) return json({ error: "invalid_title" }, 400);
    fields.push("title = ?");
    values.push(title);
  }
  if (has(body, "body")) {
    const description = typeof body.body === "string" ? body.body.trim() : "";
    if (description.length < 20 || description.length > 5000) return json({ error: "invalid_body" }, 400);
    fields.push("body = ?");
    values.push(description);
  }
  if (has(body, "place")) {
    const place = typeof body.place === "string" ? body.place.trim() : "";
    if (place.length > 120) return json({ error: "invalid_place" }, 400);
    fields.push("place = ?");
    values.push(place || null);
  }
  if (has(body, "event_date")) {
    const eventDate = body.event_date === null ? "" : typeof body.event_date === "string" ? body.event_date.trim() : "__invalid__";
    if (eventDate && (!/^\d{4}-\d{2}-\d{2}$/.test(eventDate) || Number.isNaN(new Date(eventDate + "T00:00:00Z").getTime()) || new Date(eventDate + "T00:00:00Z").toISOString().slice(0, 10) !== eventDate)) {
      return json({ error: "invalid_event_date" }, 400);
    }
    if (eventDate === "__invalid__") return json({ error: "invalid_event_date" }, 400);
    fields.push("event_date = ?");
    values.push(eventDate || null);
  }

  const status = has(body, "status") ? (typeof body.status === "string" ? body.status : "") : "";
  if (status && !ALLOWED_STATUSES.has(status)) return json({ error: "invalid_status" }, 400);
  const note = typeof body.note === "string" ? body.note.trim().slice(0, 1000) : "";
  if (!fields.length && !status) return json({ error: "nothing_to_update" }, 400);
  if (status || note) {
    fields.push("moderator_note = ?");
    values.push(note || null);
  }

  try {
    const existing = await env.DB.prepare(
      "SELECT id, status FROM submissions WHERE id = ? AND category = 'Работа или услуга'"
    ).bind(params.id).first();
    if (!existing) return json({ error: "not_found" }, 404);

    if (status === "published" && !["pending", "needs_info", "published", "archived", "rejected"].includes(existing.status)) {
      return json({ error: "invalid_status_transition" }, 409);
    }
    if (status === "archived" && existing.status !== "published") {
      return json({ error: "invalid_status_transition" }, 409);
    }
    if (status === "rejected" && !["pending", "needs_info"].includes(existing.status)) {
      return json({ error: "invalid_status_transition" }, 409);
    }

    const now = new Date().toISOString();
    if (status) {
      fields.push("status = ?");
      values.push(status);
      if (status === "published") {
        fields.push("published_at = ?");
        values.push(now);
      }
    }
    fields.push("updated_at = ?");
    values.push(now);
    values.push(params.id, existing.status);

    const action = status || "edited";
    const statements = [
      env.DB.prepare(
        "UPDATE submissions SET " + fields.join(", ") + " WHERE id = ? AND category = 'Работа или услуга' AND status = ?"
      ).bind(...values),
      env.DB.prepare(
        "SELECT CASE WHEN changes() = 1 THEN 1 ELSE abs(-9223372036854775808) END"
      ),
      env.DB.prepare(
        "INSERT INTO moderation_events (id, submission_id, actor_kind, actor_id, action, note) " +
        "VALUES (?, ?, 'admin', ?, ?, ?)"
      ).bind(crypto.randomUUID(), params.id, admin.id, action, note || null)
    ];

    if (status === "published") {
      statements.push(env.DB.prepare(
        "UPDATE users SET honorary_resident_awarded_at = COALESCE(honorary_resident_awarded_at, ?) " +
        "WHERE id = (SELECT author_id FROM submissions WHERE id = ? AND status = 'published') " +
        "AND (SELECT COUNT(*) FROM submissions s WHERE s.author_id = users.id AND s.status = 'published') >= 5"
      ).bind(now, params.id));
      const wasAlreadyPublished = existing.status === "published";
      statements.push(env.DB.prepare(
        "INSERT INTO notifications (id, recipient_id, actor_id, type, resource_type, resource_id, title, body, dedupe_key) " +
        "SELECT ?, s.author_id, ?, 'submission_status', 'submission', s.id, " +
        (wasAlreadyPublished ? "'Срок показа объявления продлён'" : "'Ваше объявление о работе опубликовано'") + ", " +
        (wasAlreadyPublished ? "'Срок показа продлён ещё на три месяца. Откройте личный кабинет для подробностей.'" : "'Объявление опубликовано и доступно в разделе объявлений. Откройте личный кабинет для подробностей.'") + ", " +
        "'job_published:' || s.id || ':' || ? FROM submissions s WHERE s.id = ? AND s.status = 'published'"
      ).bind(crypto.randomUUID(), admin.id, now, params.id));
    } else if (status === "archived" || status === "rejected") {
      statements.push(env.DB.prepare(
        "INSERT INTO notifications (id, recipient_id, actor_id, type, resource_type, resource_id, title, body, dedupe_key) " +
        "SELECT ?, s.author_id, ?, 'submission_status', 'submission', s.id, " +
        "CASE WHEN s.status = 'archived' THEN 'Ваше объявление снято с публикации' ELSE 'Редакция отклонила объявление' END, " +
        "'Откройте личный кабинет, чтобы посмотреть актуальный статус.', " +
        "'job_status:' || s.id || ':' || s.status || ':' || ? FROM submissions s WHERE s.id = ?"
      ).bind(crypto.randomUUID(), admin.id, now, params.id));
    }

    await env.DB.batch(statements);
    return json({ ok: true, id: params.id, status: status || existing.status, updated: fields.length > 1 });
  } catch (error) {
    if (String(error?.message || "").toLowerCase().includes("integer overflow")) {
      return json({ error: "invalid_status_transition" }, 409);
    }
    return json({ error: "job_update_failed" }, 503);
  }
}

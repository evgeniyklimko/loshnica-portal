import { json } from "../_lib/auth.js";
import { getSessionUser } from "../_lib/session.js";
import { getPublicOrigin } from "../_lib/public-origin.js";

export async function onRequestGet({ request, env }) {
  if (!env.DB) return json({ error: "service_not_ready" }, 503);

  const user = await getSessionUser(request, env);
  if (!user) return json({ error: "authentication_required" }, 401);

  try {
    const result = await env.DB.prepare(
      "SELECT s.id, s.category, s.title, s.body, s.place, s.event_date, s.status, " +
      "s.created_at, s.updated_at, s.published_at, s.moderator_note, " +
      "(SELECT COUNT(*) FROM submission_photos p WHERE p.submission_id = s.id) AS photo_count, " +
      "COALESCE((SELECT json_group_array(json_object('id', p.id, 'position', p.position, 'content_type', p.content_type, 'size_bytes', p.size_bytes)) " +
      "FROM submission_photos p WHERE p.submission_id = s.id ORDER BY p.position), '[]') AS photos " +
      "FROM submissions s WHERE s.author_id = ? " +
      "ORDER BY s.created_at DESC LIMIT 100"
    ).bind(user.id).all();

    const items = (result.results || []).map(item => {
      let photos = [];
      try { photos = JSON.parse(item.photos || "[]"); } catch { photos = []; }
      return { ...item, photos };
    });
    return json({ items });
  } catch {
    return json({ error: "my_submissions_unavailable" }, 503);
  }
}


export async function onRequestPatch({ request, env }) {
  if (!env.DB || !env.PUBLIC_ORIGIN) return json({ error: "service_not_ready" }, 503);
  let publicOrigin;
  try {
    publicOrigin = getPublicOrigin(request, env);
  } catch {
    return json({ error: "service_not_ready" }, 503);
  }
  if (request.headers.get("origin") !== publicOrigin) {
    return json({ error: "origin_not_allowed" }, 403);
  }

  const user = await getSessionUser(request, env);
  if (!user) return json({ error: "authentication_required" }, 401);

  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: "invalid_json" }, 400);
  }
  const id = new URL(request.url).searchParams.get("id");
  if (!id || id.length > 80) return json({ error: "invalid_id" }, 400);
  const now = new Date().toISOString();

  if (body?.action === "edit") {
    const categories = new Set([
      "Новость", "Событие", "Объявление", "Отдам бесплатно",
      "Работа или услуга", "История и воспоминание", "Полезная информация", "Другое"
    ]);
    const category = typeof body.category === "string" ? body.category.trim() : "";
    const title = typeof body.title === "string" ? body.title.trim() : "";
    const content = typeof body.body === "string" ? body.body.trim() : "";
    const place = typeof body.place === "string" ? body.place.trim() : "";
    const eventDate = typeof body.event_date === "string" ? body.event_date.trim() : "";
    if (!categories.has(category)) return json({ error: "invalid_category" }, 400);
    if (title.length < 5 || title.length > 120) return json({ error: "invalid_title" }, 400);
    if (content.length < 20 || content.length > 5000) return json({ error: "invalid_body" }, 400);
    if (place.length > 120) return json({ error: "field_too_long" }, 400);
    if (eventDate) {
      const parsed = new Date(eventDate + "T00:00:00Z");
      if (!/^\d{4}-\d{2}-\d{2}$/.test(eventDate) || Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== eventDate) {
        return json({ error: "invalid_event_date" }, 400);
      }
    }
    try {
      const results = await env.DB.batch([
        env.DB.prepare(
          "UPDATE submissions SET category = ?, title = ?, body = ?, place = ?, event_date = ?, " +
          "status = 'pending', moderator_note = NULL, updated_at = ? " +
          "WHERE id = ? AND author_id = ? AND status IN ('pending', 'needs_info')"
        ).bind(category, title, content, place || null, eventDate || null, now, id, user.id),
        env.DB.prepare(
          "INSERT INTO moderation_events (id, submission_id, actor_kind, actor_id, action, note) " +
          "SELECT ?, s.id, 'author', ?, 'edited', 'Автор изменил материал, отправлен повторно на модерацию' " +
          "FROM submissions s WHERE s.id = ? AND s.author_id = ? " +
          "AND s.status = 'pending' AND s.updated_at = ? AND changes() = 1"
        ).bind(crypto.randomUUID(), user.id, id, user.id, now),
        env.DB.prepare("SELECT CASE WHEN changes() = 1 THEN 1 ELSE abs(-9223372036854775808) END")
      ]);
      if ((results?.[0]?.meta?.changes ?? 0) !== 1) {
        const existing = await env.DB.prepare("SELECT status FROM submissions WHERE id = ? AND author_id = ?")
          .bind(id, user.id).first();
        if (!existing) return json({ error: "not_found" }, 404);
        return json({ error: "edit_not_available", status: existing.status }, 409);
      }
      if ((results?.[1]?.meta?.changes ?? 0) !== 1) return json({ error: "audit_event_failed" }, 503);
      return json({ ok: true, id, status: "pending" });
    } catch {
      return json({ error: "edit_failed" }, 503);
    }
  }

  if (body?.action !== "withdraw") return json({ error: "invalid_action" }, 400);

  try {
    const results = await env.DB.batch([
      env.DB.prepare(
        "UPDATE submissions SET status = 'archived', updated_at = ?, " +
        "moderator_note = NULL WHERE id = ? AND author_id = ? " +
        "AND status IN ('pending', 'needs_info', 'approved', 'published')"
      ).bind(now, id, user.id),
      env.DB.prepare(
        "INSERT INTO moderation_events (id, submission_id, actor_kind, actor_id, action, note) " +
        "SELECT ?, s.id, 'author', ?, 'archived', 'Автор снял материал' " +
        "FROM submissions s WHERE s.id = ? AND s.author_id = ? " +
        "AND s.status = 'archived' AND s.updated_at = ? AND changes() = 1"
      ).bind(crypto.randomUUID(), user.id, id, user.id, now),
      env.DB.prepare("SELECT CASE WHEN changes() = 1 THEN 1 ELSE abs(-9223372036854775808) END")
    ]);

    if ((results?.[0]?.meta?.changes ?? 0) !== 1) {
      const existing = await env.DB.prepare(
        "SELECT status FROM submissions WHERE id = ? AND author_id = ?"
      ).bind(id, user.id).first();
      if (!existing) return json({ error: "not_found" }, 404);
      return json({ error: "withdraw_not_available", status: existing.status }, 409);
    }

    if ((results?.[1]?.meta?.changes ?? 0) !== 1) {
      return json({ error: "audit_event_failed" }, 503);
    }

    return json({ ok: true, id, status: "archived" });
  } catch {
    return json({ error: "withdraw_failed" }, 503);
  }
}

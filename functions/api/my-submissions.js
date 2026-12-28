import { json } from "../_lib/auth.js";
import { getSessionUser } from "../_lib/session.js";

export async function onRequestGet({ request, env }) {
  if (!env.DB) return json({ error: "service_not_ready" }, 503);

  const user = await getSessionUser(request, env);
  if (!user) return json({ error: "authentication_required" }, 401);

  try {
    const result = await env.DB.prepare(
      "SELECT s.id, s.category, s.title, s.place, s.event_date, s.status, " +
      "s.created_at, s.updated_at, s.published_at, s.moderator_note, " +
      "(SELECT COUNT(*) FROM submission_photos p WHERE p.submission_id = s.id) AS photo_count " +
      "FROM submissions s WHERE s.author_id = ? " +
      "ORDER BY s.created_at DESC LIMIT 100"
    ).bind(user.id).all();

    return json({ items: result.results || [] });
  } catch {
    return json({ error: "my_submissions_unavailable" }, 503);
  }
}


const WITHDRAWABLE_STATUSES = ["pending", "needs_info", "approved", "published"];

export async function onRequestPatch({ request, env }) {
  if (!env.DB || !env.PUBLIC_ORIGIN) return json({ error: "service_not_ready" }, 503);
  if (request.headers.get("origin") !== env.PUBLIC_ORIGIN) {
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
  if (body?.action !== "withdraw") return json({ error: "invalid_action" }, 400);

  const id = new URL(request.url).searchParams.get("id");
  if (!id || id.length > 80) return json({ error: "invalid_id" }, 400);
  const now = new Date().toISOString();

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
        "AND s.status = 'archived' AND s.updated_at = ?"
      ).bind(crypto.randomUUID(), user.id, id, user.id, now)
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

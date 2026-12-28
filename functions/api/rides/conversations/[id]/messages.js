import { json } from "../../../../_lib/auth.js";
import { getSessionUser } from "../../../../_lib/session.js";
import { cleanText, isSameOrigin } from "../../../../_lib/rides.js";

export async function onRequestGet({ request, env, params }) {
  if (!env.DB) return json({ error: "service_not_ready" }, 503);
  const user = await getSessionUser(request, env);
  if (!user) return json({ error: "authentication_required" }, 401);
  const url = new URL(request.url);
  const before = cleanText(url.searchParams.get("before"), 40);
  try {
    const conversation = await env.DB.prepare(
      "SELECT id FROM ride_conversations WHERE id = ? AND (driver_id = ? OR passenger_id = ?) LIMIT 1"
    ).bind(params.id, user.id, user.id).first();
    if (!conversation) return json({ error: "not_found" }, 404);

    const query = before
      ? env.DB.prepare(
          "SELECT id, sender_id, body, created_at, read_at FROM ride_messages " +
          "WHERE conversation_id = ? AND created_at < ? ORDER BY created_at DESC LIMIT 50"
        ).bind(params.id, before)
      : env.DB.prepare(
          "SELECT id, sender_id, body, created_at, read_at FROM ride_messages " +
          "WHERE conversation_id = ? ORDER BY created_at DESC LIMIT 50"
        ).bind(params.id);
    const result = await query.all();
    await env.DB.prepare(
      "UPDATE ride_messages SET read_at = CURRENT_TIMESTAMP WHERE conversation_id = ? " +
      "AND sender_id <> ? AND read_at IS NULL"
    ).bind(params.id, user.id).run();
    return json({
      items: (result.results || []).reverse().map(item => {
        const { sender_id, ...visible } = item;
        return { ...visible, is_mine: sender_id === user.id };
      })
    });
  } catch {
    return json({ error: "messages_unavailable" }, 503);
  }
}

export async function onRequestPost({ request, env, params }) {
  if (!env.DB) return json({ error: "service_not_ready" }, 503);
  if (!isSameOrigin(request)) return json({ error: "origin_not_allowed" }, 403);
  const user = await getSessionUser(request, env);
  if (!user) return json({ error: "authentication_required" }, 401);
  let body;
  try { body = await request.json(); } catch { return json({ error: "invalid_json" }, 400); }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return json({ error: "invalid_payload" }, 400);
  }
  const message = cleanText(body.message, 2000);
  if (!message) return json({ error: "empty_message" }, 400);
  if (typeof body.message === "string" && body.message.trim().length > 2000) {
    return json({ error: "message_too_long" }, 400);
  }
  try {
    const limit = await env.DB.prepare(
      "SELECT COUNT(*) AS count FROM ride_messages WHERE sender_id = ? " +
      "AND created_at >= datetime('now', '-1 minute')"
    ).bind(user.id).first();
    if ((limit?.count || 0) >= 20) {
      return json({ error: "rate_limit", message: "Слишком много сообщений. Попробуйте чуть позже." }, 429);
    }
    const id = crypto.randomUUID();
    const inserted = await env.DB.prepare(
      "INSERT INTO ride_messages (id, conversation_id, sender_id, body) " +
      "SELECT ?, c.id, ?, ? FROM ride_conversations c " +
      "WHERE c.id = ? AND (c.driver_id = ? OR c.passenger_id = ?) AND c.status IN ('active', 'confirmed')"
    ).bind(id, user.id, message, params.id, user.id, user.id).run();
    if ((inserted.meta?.changes ?? 0) !== 1) {
      const exists = await env.DB.prepare(
        "SELECT id FROM ride_conversations WHERE id = ? AND (driver_id = ? OR passenger_id = ?) LIMIT 1"
      ).bind(params.id, user.id, user.id).first();
      return exists
        ? json({ error: "conversation_closed" }, 409)
        : json({ error: "not_found" }, 404);
    }
    await env.DB.prepare(
      "UPDATE ride_conversations SET updated_at = CURRENT_TIMESTAMP WHERE id = ?"
    ).bind(params.id).run();
    return json({ ok: true, id, created_at: new Date().toISOString() }, 201);
  } catch {
    return json({ error: "message_send_failed" }, 503);
  }
}

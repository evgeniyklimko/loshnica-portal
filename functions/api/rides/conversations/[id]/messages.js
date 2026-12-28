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
    const page = result.results || [];
    const incomingIds = page.filter(item => item.sender_id !== user.id && !item.read_at).map(item => item.id);
    if (incomingIds.length) {
      const placeholders = incomingIds.map(() => "?").join(", ");
      await env.DB.prepare(
        "UPDATE ride_messages SET read_at = CURRENT_TIMESTAMP WHERE conversation_id = ? " +
        "AND sender_id <> ? AND read_at IS NULL AND id IN (" + placeholders + ")"
      ).bind(params.id, user.id, ...incomingIds).run();
    }
    return json({
      items: page.reverse().map(item => {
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
    const id = crypto.randomUUID();
    const inserted = await env.DB.batch([
      env.DB.prepare(
        "INSERT INTO ride_messages (id, conversation_id, sender_id, body) " +
        "SELECT ?, c.id, ?, ? FROM ride_conversations c " +
        "WHERE c.id = ? AND (c.driver_id = ? OR c.passenger_id = ?) " +
        "AND c.status IN ('active', 'confirmed') " +
        "AND (SELECT COUNT(*) FROM ride_messages WHERE sender_id = ? " +
        "AND created_at >= datetime('now', '-1 minute')) < 20"
      ).bind(id, user.id, message, params.id, user.id, user.id, user.id),
      env.DB.prepare(
        "INSERT INTO notifications (id, recipient_id, actor_id, type, resource_type, resource_id, title, body, dedupe_key) " +
        "SELECT ?, CASE WHEN c.driver_id = ? THEN c.passenger_id ELSE c.driver_id END, ?, " +
        "'ride_message', 'ride_conversation', c.id, 'Новое сообщение по поездке', " +
        "'Откройте переписку, чтобы прочитать сообщение.', 'ride_message:' || ? " +
        "FROM ride_conversations c WHERE c.id = ? AND (c.driver_id = ? OR c.passenger_id = ?) " +
        "AND c.status IN ('active', 'confirmed') AND changes() = 1"
      ).bind(crypto.randomUUID(), user.id, user.id, id, params.id, user.id, user.id),
      env.DB.prepare("SELECT CASE WHEN changes() = 1 THEN 1 ELSE abs(-9223372036854775808) END"),
      env.DB.prepare("UPDATE ride_conversations SET updated_at = CURRENT_TIMESTAMP WHERE id = ?").bind(params.id)
    ]);
    if ((inserted?.[0]?.meta?.changes ?? 0) !== 1) {
      const exists = await env.DB.prepare(
        "SELECT status FROM ride_conversations WHERE id = ? AND (driver_id = ? OR passenger_id = ?) LIMIT 1"
      ).bind(params.id, user.id, user.id).first();
      if (!exists) return json({ error: "not_found" }, 404);
      if (!["active", "confirmed"].includes(exists.status)) {
        return json({ error: "conversation_closed" }, 409);
      }
      const limit = await env.DB.prepare(
        "SELECT COUNT(*) AS count FROM ride_messages WHERE sender_id = ? " +
        "AND created_at >= datetime('now', '-1 minute')"
      ).bind(user.id).first();
      if ((limit?.count || 0) >= 20) {
        return json({ error: "rate_limit", message: "Слишком много сообщений. Попробуйте чуть позже." }, 429);
      }
      return json({ error: "message_send_conflict" }, 409);
    }
    return json({ ok: true, id, created_at: new Date().toISOString() }, 201);
  } catch {
    return json({ error: "message_send_failed" }, 503);
  }
}

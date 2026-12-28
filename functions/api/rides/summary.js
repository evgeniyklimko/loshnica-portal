import { json } from "../../_lib/auth.js";
import { getSessionUser } from "../../_lib/session.js";

export async function onRequestGet({ request, env }) {
  if (!env.DB) return json({ error: "service_not_ready" }, 503);
  const user = await getSessionUser(request, env);
  if (!user) return json({ error: "authentication_required" }, 401);

  try {
    const counts = await env.DB.prepare(
      "SELECT " +
      "(SELECT COUNT(*) FROM ride_requests rr JOIN rides r ON r.id = rr.ride_id " +
      "WHERE r.author_id = ? AND rr.status = 'pending') AS pending_incoming, " +
      "(SELECT COUNT(*) FROM ride_messages m JOIN ride_conversations c ON c.id = m.conversation_id " +
      "WHERE (c.driver_id = ? OR c.passenger_id = ?) AND m.sender_id <> ? AND m.read_at IS NULL) AS unread_messages"
    ).bind(user.id, user.id, user.id, user.id).first();

    return json({
      pending_incoming: Number(counts?.pending_incoming || 0),
      unread_messages: Number(counts?.unread_messages || 0)
    }, 200, { "Cache-Control": "private, no-store" });
  } catch {
    return json({ error: "ride_summary_unavailable" }, 503, { "Cache-Control": "private, no-store" });
  }
}

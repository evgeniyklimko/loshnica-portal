import { json } from "../../_lib/auth.js";
import { getSessionUser } from "../../_lib/session.js";

export async function onRequestGet({ request, env }) {
  if (!env.DB) return json({ error: "service_not_ready" }, 503);
  const user = await getSessionUser(request, env);
  if (!user) return json({ error: "authentication_required" }, 401);
  try {
    const result = await env.DB.prepare(
      "SELECT c.id, c.request_id, c.ride_id, c.status, c.terms_version, c.confirmed_at, " +
      "c.created_at, c.updated_at, r.origin, r.destination, r.departure_at, r.fare, " +
      "json_extract(c.terms_snapshot, '$.origin') AS terms_origin, " +
      "json_extract(c.terms_snapshot, '$.destination') AS terms_destination, " +
      "json_extract(c.terms_snapshot, '$.departure_at') AS terms_departure_at, " +
      "json_extract(c.terms_snapshot, '$.fare') AS terms_fare, " +
      "json_extract(c.terms_snapshot, '$.requested_seats') AS terms_seats, " +
      "CASE WHEN c.driver_id = ? THEN c.driver_confirmed_at ELSE c.passenger_confirmed_at END AS my_confirmed_at, " +
      "CASE WHEN c.driver_id = ? THEN c.passenger_confirmed_at ELSE c.driver_confirmed_at END AS other_confirmed_at, " +
      "CASE WHEN c.driver_id = ? THEN c.driver_outcome ELSE c.passenger_outcome END AS my_outcome, " +
      "CASE WHEN c.driver_id = ? THEN c.passenger_outcome ELSE c.driver_outcome END AS other_outcome, " +
      "CASE WHEN c.driver_id = ? THEN passenger.display_name ELSE driver.display_name END AS other_name, " +
      "(SELECT body FROM ride_messages m WHERE m.conversation_id = c.id ORDER BY m.created_at DESC LIMIT 1) AS last_message, " +
      "(SELECT created_at FROM ride_messages m WHERE m.conversation_id = c.id ORDER BY m.created_at DESC LIMIT 1) AS last_message_at, " +
      "(SELECT COUNT(*) FROM ride_messages m WHERE m.conversation_id = c.id AND m.sender_id <> ? AND m.read_at IS NULL) AS unread_count " +
      "FROM ride_conversations c JOIN rides r ON r.id = c.ride_id " +
      "JOIN users driver ON driver.id = c.driver_id JOIN users passenger ON passenger.id = c.passenger_id " +
      "WHERE (c.driver_id = ? OR c.passenger_id = ?) " +
      "ORDER BY COALESCE(last_message_at, c.updated_at) DESC LIMIT 100"
    ).bind(user.id, user.id, user.id, user.id, user.id, user.id, user.id, user.id).all();
    return json({ items: result.results || [] });
  } catch {
    return json({ error: "conversations_unavailable" }, 503);
  }
}

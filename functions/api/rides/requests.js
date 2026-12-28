import { json } from "../../_lib/auth.js";
import { getSessionUser } from "../../_lib/session.js";
import { cleanText, isSameOrigin } from "../../_lib/rides.js";

function nextWeekdayDeparture(value, offsetMinutes = 0) {
  const base = new Date(value).getTime();
  if (!Number.isFinite(base)) return value;
  const offset = Number(offsetMinutes) || 0;
  let localMs = base + offset * 60000;
  const nowLocalMs = Date.now() + offset * 60000;
  const localDate = new Date(localMs);
  while (localMs <= nowLocalMs || localDate.getUTCDay() === 0 || localDate.getUTCDay() === 6) {
    localDate.setUTCDate(localDate.getUTCDate() + 1);
    localMs = localDate.getTime();
  }
  return new Date(localMs - offset * 60000).toISOString();
}

export async function onRequestGet({ request, env }) {
  if (!env.DB) return json({ error: "service_not_ready" }, 503);
  const user = await getSessionUser(request, env);
  if (!user) return json({ error: "authentication_required" }, 401);
  try {
    const result = await env.DB.prepare(
      "SELECT * FROM (" +
      "SELECT rr.id, rr.ride_id, rr.requester_id, rr.requested_seats, rr.message, rr.status, " +
      "rr.created_at, rr.updated_at, rr.responded_at, r.mode, r.origin, r.destination, " +
      "r.departure_at, r.recurrence, r.timezone_offset_minutes, r.fare, r.seats AS listing_seats, r.author_id, " +
      "requester.display_name AS requester_name, owner.display_name AS owner_name, " +
      "c.id AS conversation_id, c.status AS conversation_status, c.driver_outcome, c.passenger_outcome, " +
      "json_extract(c.terms_snapshot, '$.departure_at') AS agreed_departure_at " +
      "FROM ride_requests rr JOIN rides r ON r.id = rr.ride_id " +
      "JOIN users requester ON requester.id = rr.requester_id " +
      "JOIN users owner ON owner.id = r.author_id " +
      "LEFT JOIN ride_conversations c ON c.request_id = rr.id " +
      "WHERE rr.requester_id = ? " +
      "UNION ALL " +
      "SELECT rr.id, rr.ride_id, rr.requester_id, rr.requested_seats, rr.message, rr.status, " +
      "rr.created_at, rr.updated_at, rr.responded_at, r.mode, r.origin, r.destination, " +
      "r.departure_at, r.recurrence, r.timezone_offset_minutes, r.fare, r.seats AS listing_seats, r.author_id, " +
      "requester.display_name AS requester_name, owner.display_name AS owner_name, " +
      "c.id AS conversation_id, c.status AS conversation_status, c.driver_outcome, c.passenger_outcome, " +
      "json_extract(c.terms_snapshot, '$.departure_at') AS agreed_departure_at " +
      "FROM ride_requests rr JOIN rides r ON r.id = rr.ride_id " +
      "JOIN users requester ON requester.id = rr.requester_id " +
      "JOIN users owner ON owner.id = r.author_id " +
      "LEFT JOIN ride_conversations c ON c.request_id = rr.id " +
      "WHERE r.author_id = ? AND rr.requester_id <> ?" +
      ") ORDER BY updated_at DESC LIMIT 100"
    ).bind(user.id, user.id, user.id).all();
    const items = (result.results || []).map(item => {
      const { requester_id, author_id, ...visible } = item;
      const effectiveDeparture = item.agreed_departure_at ||
        (item.recurrence === "weekdays"
          ? nextWeekdayDeparture(item.departure_at, item.timezone_offset_minutes)
          : item.departure_at);
      return {
        ...visible,
        departure_at: effectiveDeparture,
        direction: requester_id === user.id ? "outgoing" : "incoming",
        can_respond: author_id === user.id && item.status === "pending",
        can_cancel: (requester_id === user.id || author_id === user.id) &&
          ["pending", "accepted"].includes(item.status) &&
          ["active", "confirmed", null].includes(item.conversation_status) &&
          !(item.status === "accepted" && (
            item.driver_outcome || item.passenger_outcome ||
            (item.agreed_departure_at && new Date(item.agreed_departure_at).getTime() <= Date.now())
          ))
      };
    });
    return json({ items });
  } catch {
    return json({ error: "ride_requests_unavailable" }, 503);
  }
}

export async function onRequestPost({ request, env }) {
  if (!env.DB) return json({ error: "service_not_ready" }, 503);
  if (!isSameOrigin(request)) return json({ error: "origin_not_allowed" }, 403);
  const user = await getSessionUser(request, env);
  if (!user) return json({ error: "authentication_required" }, 401);

  let body;
  try { body = await request.json(); } catch { return json({ error: "invalid_json" }, 400); }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return json({ error: "invalid_payload" }, 400);
  }
  const rideId = cleanText(body.ride_id, 64);
  const seats = Number(body.requested_seats ?? 1);
  const message = cleanText(body.message, 500);
  if (!rideId || !Number.isInteger(seats) || seats < 1 || seats > 8) {
    return json({ error: "invalid_request", message: "Проверьте объявление и количество мест." }, 400);
  }
  if (typeof body.message === "string" && body.message.trim().length > 500) {
    return json({ error: "message_too_long" }, 400);
  }

  try {
    const id = crypto.randomUUID();
    const inserted = await env.DB.batch([
      env.DB.prepare(
        "INSERT INTO ride_requests (id, ride_id, requester_id, requested_seats, message) " +
        "SELECT ?, r.id, ?, ?, ? FROM rides r " +
        "WHERE r.id = ? AND r.author_id <> ? AND r.status = 'active' " +
        "AND datetime(r.expires_at) > CURRENT_TIMESTAMP " +
        "AND (r.recurrence = 'weekdays' OR datetime(r.departure_at) > CURRENT_TIMESTAMP) " +
        "AND ((r.mode = 'driver' AND (r.seats - COALESCE((SELECT SUM(rrc.requested_seats) " +
        "FROM ride_conversations cc JOIN ride_requests rrc ON rrc.id = cc.request_id " +
        "WHERE cc.ride_id = r.id AND cc.status = 'confirmed'), 0)) >= ?) " +
        "OR (r.mode = 'passenger' AND ? >= r.seats AND NOT EXISTS (" +
        "SELECT 1 FROM ride_conversations matched WHERE matched.ride_id = r.id AND matched.status = 'confirmed'))) " +
        "AND (SELECT COUNT(*) FROM ride_requests WHERE requester_id = ? " +
        "AND created_at >= datetime('now', '-1 hour')) < 5"
      ).bind(id, user.id, seats, message, rideId, user.id, seats, seats, user.id),
      env.DB.prepare(
        "INSERT INTO notifications (id, recipient_id, actor_id, type, resource_type, resource_id, title, body, dedupe_key) " +
        "SELECT ?, r.author_id, ?, 'ride_request', 'ride_request', rr.id, 'Новый отклик на поездку', " +
        "r.origin || ' → ' || r.destination, 'ride_request:' || rr.id " +
        "FROM ride_requests rr JOIN rides r ON r.id = rr.ride_id " +
        "WHERE rr.id = ? AND r.author_id <> ? AND changes() = 1"
      ).bind(crypto.randomUUID(), user.id, id, user.id),
      env.DB.prepare(
        "SELECT CASE WHEN NOT EXISTS (SELECT 1 FROM ride_requests WHERE id = ?) " +
        "OR EXISTS (SELECT 1 FROM notifications WHERE dedupe_key = 'ride_request:' || ?) " +
        "THEN 1 ELSE abs(-9223372036854775808) END"
      ).bind(id, id)
    ]);
    if ((inserted?.[0]?.meta?.changes ?? 0) !== 1) {
      const ride = await env.DB.prepare(
        "SELECT id, author_id, status, expires_at, departure_at, recurrence, seats FROM rides WHERE id = ?"
      ).bind(rideId).first();
      if (!ride) return json({ error: "ride_not_found" }, 404);
      if (ride.author_id === user.id) return json({ error: "own_ride" }, 409);
      if (ride.status !== "active" || new Date(ride.expires_at).getTime() <= Date.now() ||
          (ride.recurrence !== "weekdays" && new Date(ride.departure_at).getTime() <= Date.now())) {
        return json({ error: "ride_unavailable" }, 409);
      }
      const limit = await env.DB.prepare(
        "SELECT COUNT(*) AS count FROM ride_requests WHERE requester_id = ? " +
        "AND created_at >= datetime('now', '-1 hour')"
      ).bind(user.id).first();
      if ((limit?.count || 0) >= 5) {
        return json({ error: "rate_limit", message: "Не более пяти новых откликов в час." }, 429);
      }
      return json({ error: "not_enough_seats" }, 409);
    }
    return json({ ok: true, id, status: "pending" }, 201);
  } catch (error) {
    const message = String(error?.message || "");
    if (message.includes("idx_ride_requests_one_active") || message.includes("UNIQUE constraint failed")) {
      return json({ error: "duplicate_active_request", message: "У вас уже есть активный отклик на это объявление." }, 409);
    }
    return json({ error: "ride_request_failed" }, 503);
  }
}

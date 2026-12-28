import { json } from "../../../_lib/auth.js";
import { getSessionUser } from "../../../_lib/session.js";
import { isSameOrigin } from "../../../_lib/rides.js";

export async function onRequestPatch({ request, env, params }) {
  if (!env.DB) return json({ error: "service_not_ready" }, 503);
  if (!isSameOrigin(request)) return json({ error: "origin_not_allowed" }, 403);
  const user = await getSessionUser(request, env);
  if (!user) return json({ error: "authentication_required" }, 401);

  let body;
  try { body = await request.json(); } catch { return json({ error: "invalid_json" }, 400); }
  const action = typeof body?.action === "string" ? body.action : "";
  if (!["accept", "decline", "cancel"].includes(action)) {
    return json({ error: "invalid_action" }, 400);
  }

  try {
    const row = await env.DB.prepare(
      "SELECT rr.id, rr.ride_id, rr.requester_id, rr.status, r.author_id, r.mode, r.origin, " +
      "r.destination, r.departure_at, r.recurrence, r.timezone_offset_minutes, r.fare, r.seats, r.expires_at, r.status AS ride_status, " +
      "c.status AS conversation_status, c.driver_outcome, c.passenger_outcome, " +
      "json_extract(c.terms_snapshot, '$.departure_at') AS agreed_departure_at, " +
      "(datetime(r.expires_at) > CURRENT_TIMESTAMP) AS ride_not_expired " +
      "FROM ride_requests rr JOIN rides r ON r.id = rr.ride_id " +
      "LEFT JOIN ride_conversations c ON c.request_id = rr.id WHERE rr.id = ? LIMIT 1"
    ).bind(params.id).first();
    if (!row) return json({ error: "not_found" }, 404);

    if (action === "accept" || action === "decline") {
      if (row.author_id !== user.id) return json({ error: "not_found" }, 404);
      if (row.status !== "pending") return json({ error: "invalid_status_transition" }, 409);
      let scheduledDepartureAt = null;
      if (action === "accept") {
        if (row.ride_status !== "active" || row.ride_not_expired !== 1) {
          return json({ error: "ride_unavailable" }, 409);
        }
        const offset = Number(row.timezone_offset_minutes || 0);
        let localMs = new Date(row.departure_at).getTime() + offset * 60000;
        const nowLocalMs = Date.now() + offset * 60000;
        if (!Number.isFinite(localMs)) return json({ error: "ride_unavailable" }, 409);
        if (row.recurrence === "weekdays") {
          const localDate = new Date(localMs);
          while (localMs <= nowLocalMs || localDate.getUTCDay() === 0 || localDate.getUTCDay() === 6) {
            localDate.setUTCDate(localDate.getUTCDate() + 1);
            localMs = localDate.getTime();
          }
          scheduledDepartureAt = new Date(localMs - offset * 60000).toISOString();
        } else {
          if (localMs <= nowLocalMs) return json({ error: "ride_unavailable" }, 409);
          scheduledDepartureAt = row.departure_at;
        }
      }

      if (action === "decline") {
        const updated = await env.DB.batch([
          env.DB.prepare(
            "UPDATE ride_requests SET status = 'declined', responded_at = CURRENT_TIMESTAMP, " +
            "updated_at = CURRENT_TIMESTAMP WHERE id = ? AND status = 'pending' AND EXISTS " +
            "(SELECT 1 FROM rides WHERE rides.id = ride_requests.ride_id AND rides.author_id = ?)"
          ).bind(row.id, user.id),
          env.DB.prepare(
            "INSERT INTO notifications (id, recipient_id, actor_id, type, resource_type, resource_id, title, body, dedupe_key) " +
            "SELECT ?, rr.requester_id, ?, 'ride_declined', 'ride_request', rr.id, 'Отклик отклонён', " +
            "'Автор объявления пока не готов принять поездку.', 'ride_declined:' || rr.id " +
            "FROM ride_requests rr WHERE rr.id = ? AND rr.status = 'declined' AND changes() = 1"
          ).bind(crypto.randomUUID(), user.id, row.id)
        ]);
        if ((updated?.[0]?.meta?.changes ?? 0) !== 1) return json({ error: "invalid_status_transition" }, 409);
        return json({ ok: true, status: "declined" });
      }

      const conversationId = crypto.randomUUID();
      await env.DB.batch([
        env.DB.prepare(
          "UPDATE ride_requests SET status = 'accepted', responded_at = CURRENT_TIMESTAMP, " +
          "updated_at = CURRENT_TIMESTAMP WHERE id = ? AND status = 'pending' AND EXISTS " +
          "(SELECT 1 FROM rides WHERE rides.id = ride_requests.ride_id AND rides.author_id = ? " +
          "AND rides.status = 'active' AND datetime(rides.expires_at) > CURRENT_TIMESTAMP " +
          "AND (rides.recurrence = 'weekdays' OR datetime(rides.departure_at) > CURRENT_TIMESTAMP) " +
          "AND ((rides.mode = 'driver' AND (rides.seats - COALESCE((SELECT SUM(rrc.requested_seats) " +
          "FROM ride_conversations cc JOIN ride_requests rrc ON rrc.id = cc.request_id " +
          "WHERE cc.ride_id = rides.id AND cc.status = 'confirmed'), 0)) >= ride_requests.requested_seats) " +
          "OR (rides.mode = 'passenger' AND NOT EXISTS (SELECT 1 FROM ride_conversations matched " +
          "WHERE matched.ride_id = rides.id AND matched.status = 'confirmed'))))"
        ).bind(row.id, user.id),
        env.DB.prepare(
          "INSERT INTO ride_conversations " +
          "(id, request_id, ride_id, driver_id, passenger_id, terms_snapshot) " +
          "SELECT ?, rr.id, r.id, CASE WHEN r.mode = 'driver' THEN r.author_id ELSE rr.requester_id END, " +
          "CASE WHEN r.mode = 'driver' THEN rr.requester_id ELSE r.author_id END, " +
          "json_object('origin', r.origin, 'destination', r.destination, 'departure_at', ?, " +
          "'fare', r.fare, 'listing_seats', r.seats, 'requested_seats', rr.requested_seats) " +
          "FROM ride_requests rr JOIN rides r ON r.id = rr.ride_id " +
          "WHERE rr.id = ? AND rr.status = 'accepted' AND r.author_id = ?"
        ).bind(conversationId, scheduledDepartureAt, row.id, user.id),
        env.DB.prepare(
          "SELECT CASE WHEN changes() = 1 THEN 1 ELSE abs(-9223372036854775808) END"
        ),
        env.DB.prepare(
          "INSERT INTO notifications (id, recipient_id, actor_id, type, resource_type, resource_id, title, body, dedupe_key) " +
          "SELECT ?, rr.requester_id, ?, 'ride_accepted', 'ride_conversation', c.id, 'Отклик принят', " +
          "'Можно обсудить детали поездки в личном чате.', 'ride_accepted:' || rr.id " +
          "FROM ride_requests rr JOIN ride_conversations c ON c.request_id = rr.id " +
          "WHERE rr.id = ? AND rr.status = 'accepted' AND c.id = ?"
        ).bind(crypto.randomUUID(), user.id, row.id, conversationId),
        env.DB.prepare(
          "SELECT CASE WHEN changes() = 1 THEN 1 ELSE abs(-9223372036854775808) END"
        )
      ]);
      return json({ ok: true, status: "accepted", conversation_id: conversationId });
    }

    if (row.requester_id !== user.id && row.author_id !== user.id) {
      return json({ error: "not_found" }, 404);
    }
    if (row.status === "accepted" &&
        (row.driver_outcome || row.passenger_outcome ||
         (row.agreed_departure_at && new Date(row.agreed_departure_at).getTime() <= Date.now()))) {
      return json({ error: "trip_already_due", message: "После согласованного времени поездки отменить договорённость через отклик нельзя. Укажите результат поездки." }, 409);
    }
    if (!["pending", "accepted"].includes(row.status) ||
        ["completed", "no_show"].includes(row.conversation_status)) {
      return json({ error: "invalid_status_transition" }, 409);
    }
    await env.DB.batch([
      env.DB.prepare(
        "UPDATE ride_requests SET status = 'cancelled', updated_at = CURRENT_TIMESTAMP " +
        "WHERE id = ? AND status IN ('pending', 'accepted') AND " +
        "(requester_id = ? OR EXISTS (SELECT 1 FROM rides WHERE rides.id = ride_requests.ride_id AND rides.author_id = ?)) " +
        "AND (status <> 'accepted' OR EXISTS (SELECT 1 FROM ride_conversations c " +
        "WHERE c.request_id = ride_requests.id AND c.status IN ('active', 'confirmed') " +
        "AND c.driver_outcome IS NULL AND c.passenger_outcome IS NULL " +
        "AND datetime(json_extract(c.terms_snapshot, '$.departure_at')) > CURRENT_TIMESTAMP))"
      ).bind(row.id, user.id, user.id),
      env.DB.prepare(
        "SELECT CASE WHEN changes() = 1 THEN 1 ELSE abs(-9223372036854775808) END"
      ),
      env.DB.prepare(
        "UPDATE ride_conversations SET status = 'cancelled', closed_at = CURRENT_TIMESTAMP, " +
        "updated_at = CURRENT_TIMESTAMP WHERE request_id = ? AND status IN ('active', 'confirmed')"
      ).bind(row.id)
    ]);
    return json({ ok: true, status: "cancelled" });
  } catch (error) {
    if (String(error?.message || "").toLowerCase().includes("integer overflow")) {
      return json({ error: "invalid_status_transition" }, 409);
    }
    return json({ error: "ride_request_update_failed" }, 503);
  }
}

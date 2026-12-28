import { json } from "../../../_lib/auth.js";
import { getSessionUser } from "../../../_lib/session.js";
import { cleanText, isSameOrigin } from "../../../_lib/rides.js";

function parseTerms(body, mode, listingSeats, requestedSeats) {
  const origin = cleanText(body?.origin, 120);
  const destination = cleanText(body?.destination, 120);
  const fare = cleanText(body?.fare, 80);
  const departureAt = cleanText(body?.departure_at, 40);
  const seats = Number(body?.seats);
  const departure = new Date(departureAt);
  if (origin.length < 2 || destination.length < 2 || !fare ||
      !departureAt || Number.isNaN(departure.getTime()) ||
      !Number.isInteger(seats) || seats < 1 || seats > 8) {
    return { error: "Проверьте маршрут, время, стоимость и количество мест." };
  }
  if (departure.getTime() < Date.now() || departure.getTime() > Date.now() + 90 * 86400000) {
    return { error: "Дата договорённости должна быть в пределах ближайших 90 дней." };
  }
  if ((mode === "driver" && (seats > listingSeats || seats < requestedSeats)) ||
      (mode === "passenger" && seats < listingSeats)) {
    return { error: "Количество мест не соответствует исходному объявлению." };
  }
  return {
    value: {
      origin, destination, fare, departure_at: departure.toISOString(), seats
    }
  };
}

export async function onRequestPatch({ request, env, params }) {
  if (!env.DB) return json({ error: "service_not_ready" }, 503);
  if (!isSameOrigin(request)) return json({ error: "origin_not_allowed" }, 403);
  const user = await getSessionUser(request, env);
  if (!user) return json({ error: "authentication_required" }, 401);

  let body;
  try { body = await request.json(); } catch { return json({ error: "invalid_json" }, 400); }
  const action = typeof body?.action === "string" ? body.action : "";
  if (!["confirm", "withdraw_confirmation", "update_terms", "mark_completed", "mark_not_completed"].includes(action)) {
    return json({ error: "invalid_action" }, 400);
  }

  try {
    const row = await env.DB.prepare(
      "SELECT c.id, c.ride_id, c.driver_id, c.passenger_id, c.status, c.terms_version, " +
      "c.driver_confirmed_at, c.passenger_confirmed_at, c.driver_outcome, c.passenger_outcome, " +
      "json_extract(c.terms_snapshot, '$.departure_at') AS agreed_departure_at, " +
      "r.mode, r.seats AS listing_seats, rr.requested_seats AS requested_seats, " +
      "r.status AS ride_status, r.expires_at " +
      "FROM ride_conversations c JOIN ride_requests rr ON rr.id = c.request_id " +
      "JOIN rides r ON r.id = c.ride_id WHERE c.id = ? " +
      "AND (c.driver_id = ? OR c.passenger_id = ?) LIMIT 1"
    ).bind(params.id, user.id, user.id).first();
    if (!row) return json({ error: "not_found" }, 404);
    if (!["active", "confirmed"].includes(row.status)) {
      return json({ error: "invalid_status_transition" }, 409);
    }

    if (action === "mark_completed" || action === "mark_not_completed") {
      if (row.status !== "confirmed") {
        return json({ error: "trip_not_confirmed", message: "Сначала обе стороны должны подтвердить договорённость." }, 409);
      }
      const departure = await env.DB.prepare(
        "SELECT datetime(json_extract(terms_snapshot, '$.departure_at')) AS departure_at " +
        "FROM ride_conversations WHERE id = ?"
      ).bind(params.id).first();
      if (!departure?.departure_at || new Date(departure.departure_at + "Z").getTime() > Date.now()) {
        return json({ error: "trip_not_due", message: "Отметить результат можно после согласованного времени поездки." }, 409);
      }
      const outcome = action === "mark_completed" ? "completed" : "not_completed";
      await env.DB.batch([
        env.DB.prepare(
          "UPDATE ride_conversations SET " +
          "driver_outcome = CASE WHEN driver_id = ? THEN ? ELSE driver_outcome END, " +
          "driver_outcome_at = CASE WHEN driver_id = ? THEN CURRENT_TIMESTAMP ELSE driver_outcome_at END, " +
          "passenger_outcome = CASE WHEN passenger_id = ? THEN ? ELSE passenger_outcome END, " +
          "passenger_outcome_at = CASE WHEN passenger_id = ? THEN CURRENT_TIMESTAMP ELSE passenger_outcome_at END, " +
          "updated_at = CURRENT_TIMESTAMP WHERE id = ? AND (driver_id = ? OR passenger_id = ?) " +
          "AND status = 'confirmed'"
        ).bind(user.id, outcome, user.id, user.id, outcome, user.id, params.id, user.id, user.id),
        env.DB.prepare(
          "SELECT CASE WHEN changes() = 1 THEN 1 ELSE abs(-9223372036854775808) END"
        ),
        env.DB.prepare(
          "INSERT OR IGNORE INTO notifications (id, recipient_id, actor_id, type, resource_type, resource_id, title, body, dedupe_key) " +
          "SELECT ?, CASE WHEN driver_id = ? THEN passenger_id ELSE driver_id END, ?, " +
          "'ride_outcome', 'ride_conversation', id, 'Участник отметил результат поездки', " +
          "'Откройте диалог, чтобы посмотреть отметку второго участника.', 'ride_outcome:' || id || ':' || ? " +
          "FROM ride_conversations WHERE id = ? AND (driver_id = ? OR passenger_id = ?) AND changes() = 1"
        ).bind(crypto.randomUUID(), user.id, user.id, user.id, params.id, user.id, user.id),
        env.DB.prepare(
          "SELECT CASE WHEN changes() = 1 OR EXISTS (SELECT 1 FROM notifications WHERE dedupe_key = 'ride_outcome:' || ? || ':' || ?) " +
          "THEN 1 ELSE abs(-9223372036854775808) END"
        ).bind(params.id, user.id),
        env.DB.prepare(
          "UPDATE ride_conversations SET status = CASE " +
          "WHEN driver_outcome = 'completed' AND passenger_outcome = 'completed' THEN 'completed' " +
          "WHEN driver_outcome = 'not_completed' AND passenger_outcome = 'not_completed' THEN 'no_show' " +
          "ELSE 'confirmed' END, closed_at = CASE " +
          "WHEN (driver_outcome = 'completed' AND passenger_outcome = 'completed') OR " +
          "(driver_outcome = 'not_completed' AND passenger_outcome = 'not_completed') " +
          "THEN CURRENT_TIMESTAMP ELSE closed_at END, updated_at = CURRENT_TIMESTAMP " +
          "WHERE id = ? AND status = 'confirmed'"
        ).bind(params.id),
        env.DB.prepare(
          "UPDATE ride_requests SET status = 'completed', updated_at = CURRENT_TIMESTAMP " +
          "WHERE id = (SELECT request_id FROM ride_conversations WHERE id = ? AND status = 'completed') " +
          "AND status = 'accepted'"
        ).bind(params.id)
      ]);
      const current = await env.DB.prepare(
        "SELECT status, driver_outcome, passenger_outcome, driver_outcome_at, passenger_outcome_at " +
        "FROM ride_conversations WHERE id = ?"
      ).bind(params.id).first();
      return json({ ok: true, ...current });
    }

    if (action === "confirm") {
      if (!row.agreed_departure_at || new Date(row.agreed_departure_at).getTime() <= Date.now() ||
          row.driver_outcome || row.passenger_outcome) {
        return json({ error: "trip_already_due", message: "Подтверждать договорённость можно только до согласованного времени поездки." }, 409);
      }
      const updated = await env.DB.batch([
        env.DB.prepare(
        "UPDATE ride_conversations SET " +
        "driver_confirmed_at = CASE WHEN driver_id = ? THEN COALESCE(driver_confirmed_at, CURRENT_TIMESTAMP) ELSE driver_confirmed_at END, " +
        "passenger_confirmed_at = CASE WHEN passenger_id = ? THEN COALESCE(passenger_confirmed_at, CURRENT_TIMESTAMP) ELSE passenger_confirmed_at END, " +
        "status = CASE WHEN (driver_id = ? OR driver_confirmed_at IS NOT NULL) " +
        "AND (passenger_id = ? OR passenger_confirmed_at IS NOT NULL) THEN 'confirmed' ELSE 'active' END, " +
        "confirmed_at = CASE WHEN (driver_id = ? OR driver_confirmed_at IS NOT NULL) " +
        "AND (passenger_id = ? OR passenger_confirmed_at IS NOT NULL) " +
        "THEN COALESCE(confirmed_at, CURRENT_TIMESTAMP) ELSE NULL END, " +
        "updated_at = CURRENT_TIMESTAMP WHERE id = ? AND (driver_id = ? OR passenger_id = ?) " +
        "AND status IN ('active', 'confirmed') AND (" +
        "NOT ((driver_id = ? OR driver_confirmed_at IS NOT NULL) " +
        "AND (passenger_id = ? OR passenger_confirmed_at IS NOT NULL)) " +
        "OR ((SELECT mode FROM rides WHERE id = ride_conversations.ride_id) = 'driver' " +
        "AND COALESCE((SELECT SUM(rr2.requested_seats) FROM ride_conversations c2 " +
        "JOIN ride_requests rr2 ON rr2.id = c2.request_id WHERE c2.ride_id = ride_conversations.ride_id " +
        "AND c2.status = 'confirmed' AND c2.id <> ride_conversations.id), 0) + " +
        "(SELECT rr3.requested_seats FROM ride_requests rr3 WHERE rr3.id = ride_conversations.request_id) " +
        "<= (SELECT r2.seats FROM rides r2 WHERE r2.id = ride_conversations.ride_id)) " +
        "OR ((SELECT mode FROM rides WHERE id = ride_conversations.ride_id) = 'passenger' " +
        "AND NOT EXISTS (SELECT 1 FROM ride_conversations c3 WHERE c3.ride_id = ride_conversations.ride_id " +
        "AND c3.status = 'confirmed' AND c3.id <> ride_conversations.id))) " +
        "AND driver_outcome IS NULL AND passenger_outcome IS NULL " +
        "AND datetime(json_extract(terms_snapshot, '$.departure_at')) > CURRENT_TIMESTAMP " +
        "AND EXISTS (SELECT 1 FROM rides r4 WHERE r4.id = ride_conversations.ride_id " +
        "AND r4.status = 'active' AND datetime(r4.expires_at) > CURRENT_TIMESTAMP)"
      ).bind(user.id, user.id, user.id, user.id, user.id, user.id, params.id, user.id, user.id, user.id, user.id),
      env.DB.prepare(
        "INSERT OR IGNORE INTO notifications (id, recipient_id, actor_id, type, resource_type, resource_id, title, body, dedupe_key) " +
        "SELECT ?, CASE WHEN c.driver_id = ? THEN c.passenger_id ELSE c.driver_id END, ?, " +
        "'ride_confirmation', 'ride_conversation', c.id, 'Договорённость подтверждена', " +
        "'Обе стороны подтвердили условия поездки.', 'ride_confirmation:' || c.id || ':' || c.terms_version " +
        "FROM ride_conversations c WHERE c.id = ? AND c.status = 'confirmed' " +
        "AND ((c.driver_id = ? AND c.passenger_confirmed_at IS NOT NULL) OR " +
        "(c.passenger_id = ? AND c.driver_confirmed_at IS NOT NULL)) AND changes() = 1"
      ).bind(crypto.randomUUID(), user.id, user.id, params.id, user.id, user.id),
      env.DB.prepare(
        "SELECT CASE WHEN changes() = 1 OR EXISTS (SELECT 1 FROM ride_conversations WHERE id = ? AND status <> 'confirmed') " +
        "OR EXISTS (SELECT 1 FROM ride_conversations WHERE id = ? AND status = 'confirmed' " +
        "AND EXISTS (SELECT 1 FROM notifications WHERE dedupe_key = 'ride_confirmation:' || ride_conversations.id || ':' || ride_conversations.terms_version)) " +
        "THEN 1 ELSE abs(-9223372036854775808) END"
      ).bind(params.id, params.id)
      ]);
      if ((updated?.[0]?.meta?.changes ?? 0) !== 1) return json({ error: "agreement_conflict", message: "Места уже заняты или состояние отклика изменилось. Обновите список." }, 409);
      const current = await env.DB.prepare(
        "SELECT status, terms_version, driver_confirmed_at, passenger_confirmed_at, confirmed_at " +
        "FROM ride_conversations WHERE id = ?"
      ).bind(params.id).first();
      return json({ ok: true, ...current });
    }

    if (action === "withdraw_confirmation") {
      if (!row.agreed_departure_at || new Date(row.agreed_departure_at).getTime() <= Date.now() ||
          row.driver_outcome || row.passenger_outcome) {
        return json({ error: "trip_already_due", message: "После согласованного времени поездки подтверждение уже нельзя отозвать. Отметьте результат поездки." }, 409);
      }
      const updated = await env.DB.prepare(
        "UPDATE ride_conversations SET " +
        "driver_confirmed_at = CASE WHEN driver_id = ? THEN NULL ELSE driver_confirmed_at END, " +
        "passenger_confirmed_at = CASE WHEN passenger_id = ? THEN NULL ELSE passenger_confirmed_at END, " +
        "status = CASE WHEN EXISTS (SELECT 1 FROM rides r WHERE r.id = ride_conversations.ride_id " +
        "AND r.status = 'active' AND datetime(r.expires_at) > CURRENT_TIMESTAMP) THEN 'active' ELSE 'cancelled' END, " +
        "confirmed_at = NULL, closed_at = CASE WHEN EXISTS (SELECT 1 FROM rides r WHERE r.id = ride_conversations.ride_id " +
        "AND r.status = 'active' AND datetime(r.expires_at) > CURRENT_TIMESTAMP) THEN NULL ELSE CURRENT_TIMESTAMP END, " +
        "updated_at = CURRENT_TIMESTAMP WHERE id = ? AND (driver_id = ? OR passenger_id = ?) " +
        "AND status IN ('active', 'confirmed') AND driver_outcome IS NULL AND passenger_outcome IS NULL"
      ).bind(user.id, user.id, params.id, user.id, user.id).run();
      if ((updated.meta?.changes ?? 0) !== 1) return json({ error: "invalid_status_transition" }, 409);
      const current = await env.DB.prepare(
        "SELECT status, terms_version, driver_confirmed_at, passenger_confirmed_at, confirmed_at " +
        "FROM ride_conversations WHERE id = ?"
      ).bind(params.id).first();
      return json({ ok: true, ...current });
    }

    if (row.ride_status !== "active" || new Date(row.expires_at).getTime() <= Date.now()) {
      return json({ error: "ride_unavailable", message: "Объявление закрыто или срок его действия истёк." }, 409);
    }
    if (row.driver_outcome || row.passenger_outcome ||
        !row.agreed_departure_at || new Date(row.agreed_departure_at).getTime() <= Date.now()) {
      return json({ error: "trip_already_due", message: "После согласованного времени поездки или отметки результата менять условия нельзя." }, 409);
    }
    const parsed = parseTerms(body, row.mode, row.listing_seats, row.requested_seats);
    if (parsed.error) return json({ error: "invalid_terms", message: parsed.error }, 400);
    const terms = parsed.value;
    await env.DB.batch([
      env.DB.prepare(
        "UPDATE ride_requests SET requested_seats = CASE " +
        "WHEN (SELECT mode FROM rides WHERE id = ride_requests.ride_id) = 'driver' THEN ? " +
        "ELSE requested_seats END, updated_at = CURRENT_TIMESTAMP " +
        "WHERE id = (SELECT request_id FROM ride_conversations WHERE id = ? " +
        "AND (driver_id = ? OR passenger_id = ?) AND status IN ('active', 'confirmed') " +
        "AND terms_version = ? AND driver_outcome IS NULL AND passenger_outcome IS NULL " +
        "AND datetime(json_extract(terms_snapshot, '$.departure_at')) > CURRENT_TIMESTAMP " +
        "AND EXISTS (SELECT 1 FROM rides r WHERE r.id = ride_conversations.ride_id " +
        "AND r.status = 'active' AND datetime(r.expires_at) > CURRENT_TIMESTAMP)) " +
        "AND status = 'accepted'"
      ).bind(terms.seats, params.id, user.id, user.id, row.terms_version),
      env.DB.prepare(
        "SELECT CASE WHEN changes() = 1 THEN 1 ELSE abs(-9223372036854775808) END"
      ),
      env.DB.prepare(
        "UPDATE ride_conversations SET " +
        "terms_snapshot = json_set(terms_snapshot, '$.origin', ?, '$.destination', ?, " +
        "'$.departure_at', ?, '$.fare', ?, '$.requested_seats', ?), " +
        "terms_version = terms_version + 1, driver_confirmed_at = NULL, " +
        "passenger_confirmed_at = NULL, confirmed_at = NULL, status = 'active', " +
        "updated_at = CURRENT_TIMESTAMP WHERE id = ? AND (driver_id = ? OR passenger_id = ?) " +
        "AND status IN ('active', 'confirmed') AND terms_version = ? " +
        "AND driver_outcome IS NULL AND passenger_outcome IS NULL " +
        "AND datetime(json_extract(terms_snapshot, '$.departure_at')) > CURRENT_TIMESTAMP " +
        "AND EXISTS (SELECT 1 FROM rides r WHERE r.id = ride_conversations.ride_id " +
        "AND r.status = 'active' AND datetime(r.expires_at) > CURRENT_TIMESTAMP)"
      ).bind(
        terms.origin, terms.destination, terms.departure_at, terms.fare, terms.seats,
        params.id, user.id, user.id, row.terms_version
      ),
      env.DB.prepare(
        "SELECT CASE WHEN changes() = 1 THEN 1 ELSE abs(-9223372036854775808) END"
      ),
      env.DB.prepare(
        "INSERT INTO notifications (id, recipient_id, actor_id, type, resource_type, resource_id, title, body, dedupe_key) " +
        "SELECT ?, CASE WHEN c.driver_id = ? THEN c.passenger_id ELSE c.driver_id END, ?, " +
        "'ride_terms', 'ride_conversation', c.id, 'Изменились условия поездки', " +
        "'Проверьте маршрут, время и другие условия. Подтверждения нужно поставить заново.', " +
        "'ride_terms:' || c.id || ':' || c.terms_version " +
        "FROM ride_conversations c WHERE c.id = ? AND c.terms_version = ?"
      ).bind(crypto.randomUUID(), user.id, user.id, params.id, row.terms_version + 1),
      env.DB.prepare(
        "SELECT CASE WHEN changes() = 1 OR EXISTS (SELECT 1 FROM notifications WHERE dedupe_key = 'ride_terms:' || ? || ':' || ?) " +
        "THEN 1 ELSE abs(-9223372036854775808) END"
      ).bind(params.id, row.terms_version + 1)
    ]);
    return json({ ok: true, terms_version: row.terms_version + 1, confirmations_reset: true });
  } catch (error) {
    if (String(error?.message || "").toLowerCase().includes("integer overflow")) {
      return json({ error: "invalid_status_transition", message: "Результат поездки уже изменился. Обновите диалог." }, 409);
    }
    return json({ error: "conversation_update_failed" }, 503);
  }
}

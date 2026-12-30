import { json } from "../_lib/auth.js";
import { getSessionUser, verifyTurnstile } from "../_lib/session.js";
import { cleanText, isSameOrigin, parseRideInput, rideSelectSql } from "../_lib/rides.js";

export async function onRequestGet({ request, env }) {
  if (!env.DB) return json({ error: "service_not_ready" }, 503);
  const url = new URL(request.url);
  const mine = url.searchParams.get("mine") === "1";
  let where = "WHERE r.status IN ('active', 'full') AND r.expires_at > ? AND (r.recurrence = 'weekdays' OR datetime(r.departure_at) > CURRENT_TIMESTAMP)";
  let values = [new Date().toISOString()];
  if (mine) {
    const user = await getSessionUser(request, env);
    if (!user) return json({ error: "authentication_required" }, 401);
    where = "WHERE r.author_id = ?";
    values = [user.id];
  }
  try {
    const result = await env.DB.prepare(
      rideSelectSql(!mine) + where + " ORDER BY r.departure_at ASC LIMIT 100"
    ).bind(...values).all();
    return json({ items: result.results || [] });
  } catch {
    return json({ error: "rides_unavailable" }, 503);
  }
}

export async function onRequestPost({ request, env }) {
  if (!env.DB) return json({ error: "service_not_ready" }, 503);
  if (!isSameOrigin(request)) return json({ error: "origin_not_allowed" }, 403);
  const user = await getSessionUser(request, env);
  if (!user) return json({ error: "authentication_required" }, 401);

  let body;
  try { body = await request.json(); } catch { return json({ error: "invalid_json" }, 400); }
  if (!body || typeof body !== "object" || Array.isArray(body)) return json({ error: "invalid_payload" }, 400);
  if (body.consent !== true) return json({ error: "consent_required" }, 400);

  const parsed = parseRideInput(body);
  if (parsed.error) return json({ error: "invalid_ride", message: parsed.error }, 400);
  const token = cleanText(body.turnstile_token, 4096);
  const hostname = new URL(request.url).hostname;
  const previewTestMode = hostname.split(".").length === 4 &&
    hostname.endsWith(".loshnica.pages.dev") &&
    hostname !== "loshnica.pages.dev" &&
    env.ALLOW_PREVIEW_TEST_SUBMISSIONS === "true";
  const passed = previewTestMode || (env.TURNSTILE_SECRET_KEY && await verifyTurnstile(
    token, env.TURNSTILE_SECRET_KEY, request.headers.get("cf-connecting-ip"),
    hostname, "submit_ride"
  ));
  if (!passed) return json({ error: "challenge_required" }, 403);

  const ride = parsed.value;
  const id = crypto.randomUUID();
  try {
    await env.DB.batch([
      env.DB.prepare("DELETE FROM ride_rate_limits WHERE created_at < datetime('now', '-24 hours')"),
      env.DB.prepare(
        "INSERT INTO ride_rate_limits (user_id) SELECT ? WHERE " +
        "(SELECT COUNT(*) FROM ride_rate_limits WHERE user_id = ? AND created_at >= datetime('now', '-1 hour')) < 3"
      ).bind(user.id, user.id),
      env.DB.prepare(
        "SELECT CASE WHEN changes() = 1 THEN 1 ELSE abs(-9223372036854775808) END"
      ),
      env.DB.prepare(
        "INSERT INTO rides (id, author_id, mode, origin, destination, via, departure_at, time_flexible, seats, fare, " +
        "luggage, child_seat, pets, parcel, contact, contact_public, recurrence, timezone_offset_minutes, expires_at, status) " +
        "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')"
      ).bind(
        id, user.id, ride.mode, ride.origin, ride.destination, ride.via, ride.departure_at,
        ride.time_flexible, ride.seats, ride.fare, ride.luggage, ride.child_seat, ride.pets,
        ride.parcel, ride.contact, ride.contact_public, ride.recurrence, ride.timezone_offset_minutes, ride.expires_at
      )
    ]);
    return json({ ok: true, id, status: "pending" }, 201);
  } catch (error) {
    if (String(error?.message || "").toLowerCase().includes("integer overflow")) {
      return json({ error: "rate_limit", message: "Можно отправить не более трёх поездок в час." }, 429);
    }
    return json({ error: "ride_submission_unavailable" }, 503);
  }
}

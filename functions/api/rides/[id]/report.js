import { json } from "../../../_lib/auth.js";
import { getSessionUser } from "../../../_lib/session.js";
import { cleanText, isSameOrigin } from "../../../_lib/rides.js";

export async function onRequestPost({ request, env, params }) {
  if (!env.DB) return json({ error: "service_not_ready" }, 503);
  if (!isSameOrigin(request)) return json({ error: "origin_not_allowed" }, 403);
  const user = await getSessionUser(request, env);
  if (!user) return json({ error: "authentication_required" }, 401);

  let body;
  try { body = await request.json(); } catch { return json({ error: "invalid_json" }, 400); }
  const reason = cleanText(body?.reason, 500);
  if (reason.length < 3) return json({ error: "invalid_reason" }, 400);

  try {
    const inserted = await env.DB.prepare(
      "INSERT INTO ride_reports (id, ride_id, reporter_id, reason, status) " +
      "SELECT ?, r.id, ?, ?, 'pending' FROM rides r " +
      "WHERE r.id = ? AND r.author_id <> ? AND r.status IN ('active', 'full') " +
      "AND datetime(r.expires_at) > CURRENT_TIMESTAMP " +
      "AND (SELECT COUNT(*) FROM ride_reports WHERE reporter_id = ? " +
      "AND created_at >= datetime('now', '-1 hour')) < 10"
    ).bind(crypto.randomUUID(), user.id, reason, params.id, user.id, user.id).run();
    if ((inserted.meta?.changes ?? 0) === 1) return json({ ok: true }, 201);

    const ride = await env.DB.prepare(
      "SELECT id, author_id, status FROM rides WHERE id = ? AND datetime(expires_at) > CURRENT_TIMESTAMP LIMIT 1"
    ).bind(params.id).first();
    if (!ride || !["active", "full"].includes(ride.status)) return json({ error: "not_found" }, 404);
    if (ride.author_id === user.id) return json({ error: "cannot_report_own_ride" }, 403);
    const limit = await env.DB.prepare(
      "SELECT COUNT(*) AS count FROM ride_reports WHERE reporter_id = ? " +
      "AND created_at >= datetime('now', '-1 hour')"
    ).bind(user.id).first();
    if ((limit?.count || 0) >= 10) {
      return json({ error: "rate_limit", message: "Не более десяти жалоб в час." }, 429);
    }
    return json({ error: "report_conflict" }, 409);
  } catch (error) {
    const message = String(error?.message || "");
    if (message.includes("idx_ride_reports_one_per_user") || message.includes("UNIQUE constraint failed")) {
      return json({ error: "already_reported" }, 409);
    }
    return json({ error: "report_unavailable" }, 503);
  }
}

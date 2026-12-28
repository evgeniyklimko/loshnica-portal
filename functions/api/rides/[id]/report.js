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
    const ride = await env.DB.prepare(
      "SELECT id, author_id, status FROM rides WHERE id = ? AND datetime(expires_at) > CURRENT_TIMESTAMP LIMIT 1"
    ).bind(params.id).first();
    if (!ride || !["active", "full"].includes(ride.status)) return json({ error: "not_found" }, 404);
    if (ride.author_id === user.id) return json({ error: "cannot_report_own_ride" }, 403);
    const existing = await env.DB.prepare(
      "SELECT id FROM ride_reports WHERE ride_id = ? AND reporter_id = ? LIMIT 1"
    ).bind(params.id, user.id).first();
    if (existing) return json({ error: "already_reported" }, 409);

    await env.DB.prepare(
      "INSERT INTO ride_reports (id, ride_id, reporter_id, reason, status) VALUES (?, ?, ?, ?, 'pending')"
    ).bind(crypto.randomUUID(), params.id, user.id, reason).run();
    return json({ ok: true }, 201);
  } catch {
    return json({ error: "report_unavailable" }, 503);
  }
}

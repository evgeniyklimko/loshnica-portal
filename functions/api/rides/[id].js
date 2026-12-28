import { json } from "../../_lib/auth.js";
import { getSessionUser } from "../../_lib/session.js";
import { isSameOrigin } from "../../_lib/rides.js";

const OWNER_STATUSES = new Set(["full", "closed"]);

export async function onRequestPatch({ request, env, params }) {
  if (!env.DB) return json({ error: "service_not_ready" }, 503);
  if (!isSameOrigin(request)) return json({ error: "origin_not_allowed" }, 403);
  const user = await getSessionUser(request, env);
  if (!user) return json({ error: "authentication_required" }, 401);

  let body;
  try { body = await request.json(); } catch { return json({ error: "invalid_json" }, 400); }
  const status = typeof body?.status === "string" ? body.status : "";
  if (!OWNER_STATUSES.has(status)) return json({ error: "invalid_status" }, 400);

  try {
    await env.DB.batch([
      env.DB.prepare(
        "UPDATE rides SET status = ?, updated_at = CURRENT_TIMESTAMP " +
        "WHERE id = ? AND author_id = ? AND status IN ('pending', 'active', 'full') " +
        "AND (? <> 'full' OR mode = 'driver')"
      ).bind(status, params.id, user.id, status),
      env.DB.prepare(
        "SELECT CASE WHEN changes() = 1 THEN 1 ELSE abs(-9223372036854775808) END"
      ),
      env.DB.prepare(
        "UPDATE ride_requests SET status = 'cancelled', updated_at = CURRENT_TIMESTAMP " +
        "WHERE ride_id = ? AND status = 'pending'"
      ).bind(params.id),
      env.DB.prepare(
        "UPDATE ride_conversations SET status = 'cancelled', closed_at = CURRENT_TIMESTAMP, " +
        "updated_at = CURRENT_TIMESTAMP WHERE ride_id = ? AND status = 'active'"
      ).bind(params.id),
      env.DB.prepare(
        "UPDATE ride_requests SET status = 'cancelled', updated_at = CURRENT_TIMESTAMP " +
        "WHERE ride_id = ? AND status = 'accepted' AND EXISTS (" +
        "SELECT 1 FROM ride_conversations c WHERE c.request_id = ride_requests.id " +
        "AND c.status = 'cancelled')"
      ).bind(params.id)
    ]);
    return json({ ok: true, id: params.id, status });
  } catch (error) {
    if (String(error?.message || "").toLowerCase().includes("integer overflow")) {
      return json({ error: "invalid_status_transition" }, 409);
    }
    return json({ error: "ride_update_failed" }, 503);
  }
}

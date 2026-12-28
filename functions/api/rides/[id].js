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
    const ride = await env.DB.prepare(
      "SELECT id, status FROM rides WHERE id = ? AND author_id = ? LIMIT 1"
    ).bind(params.id, user.id).first();
    if (!ride) return json({ error: "not_found" }, 404);
    if (!["pending", "active", "full"].includes(ride.status)) {
      return json({ error: "invalid_status_transition" }, 409);
    }
    const update = await env.DB.prepare(
      "UPDATE rides SET status = ?, updated_at = CURRENT_TIMESTAMP " +
      "WHERE id = ? AND author_id = ? AND status IN ('pending', 'active', 'full')"
    ).bind(status, params.id, user.id).run();
    if ((update.meta?.changes ?? 0) !== 1) {
      return json({ error: "invalid_status_transition" }, 409);
    }
    return json({ ok: true, id: params.id, status });
  } catch {
    return json({ error: "ride_update_failed" }, 503);
  }
}

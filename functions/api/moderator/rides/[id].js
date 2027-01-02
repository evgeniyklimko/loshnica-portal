import { json } from "../../../_lib/auth.js";
import { getCommunityModerator } from "../../../_lib/community-moderator.js";
import { isSameOrigin } from "../../../_lib/rides.js";

const ALLOWED = new Set(["active", "rejected", "archived"]);

export async function onRequestPatch({ request, env, params }) {
  if (!env.DB) return json({ error: "service_not_ready" }, 503);
  if (!isSameOrigin(request)) return json({ error: "origin_not_allowed" }, 403);
  const moderator = await getCommunityModerator(request, env);
  if (!moderator) return json({ error: "moderator_access_required" }, 403);
  let body;
  try { body = await request.json(); } catch { return json({ error: "invalid_json" }, 400); }
  const status = typeof body?.status === "string" ? body.status : "";
  const note = typeof body?.note === "string" ? body.note.trim().slice(0, 1000) : "";
  if (!ALLOWED.has(status)) return json({ error: "invalid_status" }, 400);

  try {
    const ride = await env.DB.prepare(
      "SELECT id, author_id, status FROM rides WHERE id = ? LIMIT 1"
    ).bind(params.id).first();
    if (!ride) return json({ error: "not_found" }, 404);
    if (ride.author_id === moderator.id) return json({ error: "cannot_moderate_own_material" }, 403);
    const valid = status === "archived"
      ? ["active", "full"].includes(ride.status)
      : ride.status === "pending";
    if (!valid) return json({ error: "invalid_status_transition" }, 409);
    const now = new Date().toISOString();
    await env.DB.batch([
      env.DB.prepare(
        "UPDATE rides SET status = ?, moderator_note = ?, updated_at = ?, " +
        "published_at = CASE WHEN ? = 'active' THEN ? ELSE published_at END WHERE id = ? AND status = ?"
      ).bind(status, note || null, now, status, now, params.id, ride.status),
      env.DB.prepare(
        "SELECT CASE WHEN changes() = 1 THEN 1 ELSE abs(-9223372036854775808) END"
      ),
      env.DB.prepare(
        "INSERT INTO ride_moderation_events (id, ride_id, actor_id, actor_kind, action, note) " +
        "VALUES (?, ?, ?, 'community_moderator', ?, ?)"
      ).bind(crypto.randomUUID(), params.id, moderator.id, status === "active" ? "published" : status, note || null),
      env.DB.prepare(
        "UPDATE ride_requests SET status = 'cancelled', updated_at = CURRENT_TIMESTAMP " +
        "WHERE ride_id = ? AND status = 'pending' AND ? = 'archived'"
      ).bind(params.id, status),
      env.DB.prepare(
        "UPDATE ride_conversations SET status = 'cancelled', closed_at = CURRENT_TIMESTAMP, " +
        "updated_at = CURRENT_TIMESTAMP WHERE ride_id = ? AND status = 'active' AND ? = 'archived'"
      ).bind(params.id, status),
      env.DB.prepare(
        "UPDATE ride_requests SET status = 'cancelled', updated_at = CURRENT_TIMESTAMP " +
        "WHERE ride_id = ? AND status = 'accepted' AND ? = 'archived' AND EXISTS (" +
        "SELECT 1 FROM ride_conversations c WHERE c.request_id = ride_requests.id AND c.status = 'cancelled')"
      ).bind(params.id, status)
    ]);
    return json({ ok: true, id: params.id, status });
  } catch (error) {
    if (String(error?.message || "").toLowerCase().includes("integer overflow")) {
      return json({ error: "invalid_status_transition" }, 409);
    }
    return json({ error: "ride_moderation_failed" }, 503);
  }
}

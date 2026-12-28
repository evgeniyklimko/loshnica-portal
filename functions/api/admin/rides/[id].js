import { json } from "../../../_lib/auth.js";
import { getSessionUser } from "../../../_lib/session.js";
import { isSameOrigin } from "../../../_lib/rides.js";

const ALLOWED = new Set(["active", "rejected", "archived"]);

export async function onRequestPatch({ request, env, params }) {
  if (!env.DB || !env.ADMIN_TELEGRAM_SUBJECT) return json({ error: "admin_not_configured" }, 503);
  if (!isSameOrigin(request)) return json({ error: "origin_not_allowed" }, 403);
  const admin = await getSessionUser(request, env);
  if (!admin || admin.telegram_sub !== env.ADMIN_TELEGRAM_SUBJECT) return json({ error: "forbidden" }, 403);

  let body;
  try { body = await request.json(); } catch { return json({ error: "invalid_json" }, 400); }
  const status = typeof body?.status === "string" ? body.status : "";
  const note = typeof body?.note === "string" ? body.note.trim().slice(0, 1000) : "";
  if (!ALLOWED.has(status)) return json({ error: "invalid_status" }, 400);

  try {
    const ride = await env.DB.prepare("SELECT id, status FROM rides WHERE id = ? LIMIT 1").bind(params.id).first();
    if (!ride) return json({ error: "not_found" }, 404);
    const valid = status === "archived"
      ? ["active", "full"].includes(ride.status)
      : ride.status === "pending";
    if (!valid) return json({ error: "invalid_status_transition" }, 409);
    const now = new Date().toISOString();
    await env.DB.batch([
      env.DB.prepare(
        "UPDATE rides SET status = ?, moderator_note = ?, updated_at = ?, " +
        "published_at = CASE WHEN ? = 'active' THEN ? ELSE published_at END WHERE id = ?"
      ).bind(status, note || null, now, status, now, params.id),
      env.DB.prepare(
        "INSERT INTO ride_moderation_events (id, ride_id, actor_id, actor_kind, action, note) " +
        "VALUES (?, ?, 'admin', ?, ?, ?)"
      ).bind(crypto.randomUUID(), params.id, admin.id, status === "active" ? "published" : status, note || null)
    ]);
    return json({ ok: true, id: params.id, status });
  } catch {
    return json({ error: "ride_moderation_failed" }, 503);
  }
}

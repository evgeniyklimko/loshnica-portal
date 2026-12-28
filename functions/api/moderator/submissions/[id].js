import { json } from "../../../_lib/auth.js";
import { getCommunityModerator } from "../../../_lib/community-moderator.js";

const ALLOWED = new Set(["published", "rejected", "archived"]);

export async function onRequestPatch({ request, env, params }) {
  if (!env.DB || !env.PUBLIC_ORIGIN) return json({ error: "service_not_ready" }, 503);
  if (request.headers.get("origin") !== env.PUBLIC_ORIGIN) return json({ error: "origin_not_allowed" }, 403);
  const moderator = await getCommunityModerator(request, env);
  if (!moderator) return json({ error: "moderator_access_required" }, 403);

  let body;
  try { body = await request.json(); } catch { return json({ error: "invalid_json" }, 400); }
  const status = typeof body?.status === "string" ? body.status : "";
  const note = typeof body?.note === "string" ? body.note.trim().slice(0, 1000) : "";
  if (!ALLOWED.has(status)) return json({ error: "invalid_status" }, 400);

  try {
    const existing = await env.DB.prepare(
      "SELECT id, author_id, status FROM submissions WHERE id = ?"
    ).bind(params.id).first();
    if (!existing) return json({ error: "not_found" }, 404);
    if (existing.author_id === moderator.id) return json({ error: "cannot_moderate_own_material" }, 403);

    const allowedTransition = status === "archived"
      ? existing.status === "published"
      : ["pending", "needs_info", "approved"].includes(existing.status);
    if (!allowedTransition) return json({ error: "invalid_status_transition" }, 409);

    const now = new Date().toISOString();
    await env.DB.batch([
      env.DB.prepare(
        "UPDATE submissions SET status = ?, moderator_note = ?, updated_at = ?, " +
        "published_at = CASE WHEN ? = 'published' THEN ? ELSE published_at END WHERE id = ?"
      ).bind(status, note || null, now, status, now, params.id),
      env.DB.prepare(
        "UPDATE users SET honorary_resident_awarded_at = COALESCE(honorary_resident_awarded_at, ?) " +
        "WHERE id = (SELECT author_id FROM submissions WHERE id = ? AND status = 'published') " +
        "AND (SELECT COUNT(*) FROM submissions s WHERE s.author_id = users.id AND s.status = 'published' AND s.category <> 'Работа или услуга') >= 5"
      ).bind(now, params.id),
      env.DB.prepare(
        "INSERT INTO community_moderation_events (id, submission_id, actor_id, action, note) " +
        "VALUES (?, ?, ?, ?, ?)"
      ).bind(crypto.randomUUID(), params.id, moderator.id, status, note || null)
    ]);
    return json({ ok: true, id: params.id, status });
  } catch {
    return json({ error: "moderation_update_failed" }, 503);
  }
}

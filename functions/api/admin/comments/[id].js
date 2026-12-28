import { json } from "../../../_lib/auth.js";
import { getSessionUser } from "../../../_lib/session.js";
import { isSameOrigin } from "../../../_lib/rides.js";

const ALLOWED = new Set(["published", "rejected"]);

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
    const existing = await env.DB.prepare(
      "SELECT id, status FROM comments WHERE id = ? LIMIT 1"
    ).bind(params.id).first();
    if (!existing || existing.status !== "pending") return json({ error: "not_found" }, 404);

    const now = new Date().toISOString();
    await env.DB.batch([
      env.DB.prepare(
        "UPDATE comments SET status = ?, moderator_note = ?, updated_at = ?, " +
        "published_at = CASE WHEN ? = 'published' THEN ? ELSE published_at END WHERE id = ? AND status = 'pending'"
      ).bind(status, note || null, now, status, now, params.id),
      env.DB.prepare(
        "INSERT INTO comment_moderation_events (id, comment_id, actor_id, action, note) " +
        "VALUES (?, ?, ?, ?, ?)"
      ).bind(crypto.randomUUID(), params.id, admin.id, status, note || null)
    ]);
    return json({ ok: true, id: params.id, status });
  } catch {
    return json({ error: "comment_moderation_failed" }, 503);
  }
}

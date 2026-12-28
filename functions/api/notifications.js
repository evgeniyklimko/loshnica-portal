import { json } from "../../_lib/auth.js";
import { getSessionUser } from "../../_lib/session.js";
import { isSameOrigin } from "../../_lib/rides.js";

export async function onRequestGet({ request, env }) {
  if (!env.DB) return json({ error: "service_not_ready" }, 503);
  const user = await getSessionUser(request, env);
  if (!user) return json({ error: "authentication_required" }, 401);
  const url = new URL(request.url);
  const limit = Math.min(50, Math.max(1, Number(url.searchParams.get("limit")) || 30));
  try {
    const [items, counts] = await Promise.all([
      env.DB.prepare(
        "SELECT id, type, resource_type, resource_id, title, body, created_at, read_at " +
        "FROM notifications WHERE recipient_id = ? ORDER BY created_at DESC LIMIT ?"
      ).bind(user.id, limit).all(),
      env.DB.prepare(
        "SELECT COUNT(*) AS unread FROM notifications WHERE recipient_id = ? AND read_at IS NULL"
      ).bind(user.id).first()
    ]);
    return json({ items: items.results || [], unread: Number(counts?.unread || 0) }, 200, { "Cache-Control": "private, no-store" });
  } catch {
    return json({ error: "notifications_unavailable" }, 503, { "Cache-Control": "private, no-store" });
  }
}

export async function onRequestPatch({ request, env }) {
  if (!isSameOrigin(request)) return json({ error: "origin_not_allowed" }, 403);
  if (!env.DB) return json({ error: "service_not_ready" }, 503);
  const user = await getSessionUser(request, env);
  if (!user) return json({ error: "authentication_required" }, 401);
  let body;
  try { body = await request.json(); } catch { return json({ error: "invalid_json" }, 400); }
  if (body?.action === "read_all") {
    try {
      const result = await env.DB.prepare(
        "UPDATE notifications SET read_at = CURRENT_TIMESTAMP WHERE recipient_id = ? AND read_at IS NULL"
      ).bind(user.id).run();
      return json({ ok: true, changed: result.meta?.changes || 0 });
    } catch { return json({ error: "notification_update_failed" }, 503); }
  }
  const id = typeof body?.id === "string" ? body.id : "";
  if (body?.action !== "read" || !id || id.length > 80) return json({ error: "invalid_action" }, 400);
  try {
    const result = await env.DB.prepare(
      "UPDATE notifications SET read_at = COALESCE(read_at, CURRENT_TIMESTAMP) WHERE id = ? AND recipient_id = ?"
    ).bind(id, user.id).run();
    if ((result.meta?.changes || 0) !== 1) return json({ error: "not_found" }, 404);
    return json({ ok: true });
  } catch { return json({ error: "notification_update_failed" }, 503); }
}

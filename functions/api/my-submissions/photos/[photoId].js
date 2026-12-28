import { json } from "../../../_lib/auth.js";
import { getSessionUser } from "../../../_lib/session.js";
import { getPublicOrigin } from "../../../_lib/public-origin.js";

export async function onRequestGet({ env, params, request }) {
  if (!env.DB || !env.UPLOADS) return json({ error: "service_not_ready" }, 503);
  const user = await getSessionUser(request, env);
  if (!user) return json({ error: "authentication_required" }, 401);
  try {
    const photo = await env.DB.prepare(
      "SELECT p.object_key, p.content_type, p.size_bytes FROM submission_photos p " +
      "JOIN submissions s ON s.id = p.submission_id WHERE p.id = ? AND s.author_id = ? LIMIT 1"
    ).bind(params.photoId, user.id).first();
    if (!photo) return json({ error: "not_found" }, 404);
    const object = await env.UPLOADS.get(photo.object_key, { type: "stream" });
    if (!object) return json({ error: "not_found" }, 404);
    return new Response(object, { headers: {
      "content-type": photo.content_type,
      "content-length": String(photo.size_bytes),
      "cache-control": "private, no-store",
      "x-content-type-options": "nosniff"
    }});
  } catch {
    return json({ error: "photo_unavailable" }, 503);
  }
}

export async function onRequestDelete({ request, env, params }) {
  if (!env.DB || !env.UPLOADS || !env.PUBLIC_ORIGIN) return json({ error: "service_not_ready" }, 503);
  let publicOrigin;
  try {
    publicOrigin = getPublicOrigin(request, env);
  } catch {
    return json({ error: "service_not_ready" }, 503);
  }
  if (request.headers.get("origin") !== publicOrigin) return json({ error: "origin_not_allowed" }, 403);
  const user = await getSessionUser(request, env);
  if (!user) return json({ error: "authentication_required" }, 401);

  const photo = await env.DB.prepare(
    "SELECT p.object_key, p.submission_id FROM submission_photos p " +
    "JOIN submissions s ON s.id = p.submission_id " +
    "WHERE p.id = ? AND s.author_id = ? AND s.status IN ('pending', 'needs_info') LIMIT 1"
  ).bind(params.photoId, user.id).first();
  if (!photo) return json({ error: "not_found_or_not_editable" }, 404);

  const now = new Date().toISOString();
  try {
    const results = await env.DB.batch([
      env.DB.prepare(
        "DELETE FROM submission_photos WHERE id = ? AND submission_id = ? " +
        "AND EXISTS (SELECT 1 FROM submissions s WHERE s.id = ? AND s.author_id = ? AND s.status IN ('pending', 'needs_info')) " +
        "AND (SELECT COUNT(*) FROM submission_photos WHERE submission_id = ?) > 1"
      ).bind(params.photoId, photo.submission_id, photo.submission_id, user.id, photo.submission_id),
      env.DB.prepare(
        "UPDATE submissions SET status = 'pending', moderator_note = NULL, updated_at = ? " +
        "WHERE id = ? AND author_id = ? AND status IN ('pending', 'needs_info') AND changes() = 1"
      ).bind(now, photo.submission_id, user.id),
      env.DB.prepare(
        "INSERT INTO moderation_events (id, submission_id, actor_kind, actor_id, action, note) " +
        "SELECT ?, id, 'author', ?, 'edited', 'Автор удалил фотографию; материал отправлен на повторную модерацию' " +
        "FROM submissions WHERE id = ? AND author_id = ? AND status = 'pending' AND updated_at = ? AND changes() = 1"
      ).bind(crypto.randomUUID(), user.id, photo.submission_id, user.id, now),
      env.DB.prepare("SELECT CASE WHEN changes() = 1 THEN 1 ELSE abs(-9223372036854775808) END")
    ]);
    if ((results?.[0]?.meta?.changes ?? 0) !== 1 || (results?.[1]?.meta?.changes ?? 0) !== 1 ||
        (results?.[2]?.meta?.changes ?? 0) !== 1) {
      return json({ error: "photo_delete_not_available" }, 409);
    }
    let cleanupPending = false;
    try { await env.UPLOADS.delete(photo.object_key); } catch { cleanupPending = true; }
    return json({ ok: true, status: "pending", cleanup_pending: cleanupPending });
  } catch {
    return json({ error: "photo_delete_failed" }, 503);
  }
}

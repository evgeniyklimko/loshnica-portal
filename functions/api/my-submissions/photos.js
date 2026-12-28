import { json } from "../../_lib/auth.js";
import { getSessionUser } from "../../_lib/session.js";
import { sanitizeImage } from "../../_lib/images.js";
import { getPublicOrigin } from "../../_lib/public-origin.js";

export async function onRequestPost({ request, env }) {
  if (!env.DB || !env.UPLOADS || !env.PUBLIC_ORIGIN) return json({ error: "service_not_ready" }, 503);
  let publicOrigin;
  try {
    publicOrigin = getPublicOrigin(request, env);
  } catch {
    return json({ error: "service_not_ready" }, 503);
  }
  if (request.headers.get("origin") !== publicOrigin) return json({ error: "origin_not_allowed" }, 403);
  if (!request.headers.get("content-type")?.toLowerCase().includes("multipart/form-data")) {
    return json({ error: "multipart_required" }, 415);
  }
  const length = Number(request.headers.get("content-length") || 0);
  if (length > 9 * 1024 * 1024) return json({ error: "payload_too_large" }, 413);

  const user = await getSessionUser(request, env);
  if (!user) return json({ error: "authentication_required" }, 401);

  const submissionId = new URL(request.url).searchParams.get("id");
  if (!submissionId || submissionId.length > 80) return json({ error: "invalid_id" }, 400);

  let form;
  try { form = await request.formData(); } catch { return json({ error: "invalid_form_data" }, 400); }
  const file = form.get("photo");
  if (typeof File === "undefined" || !(file instanceof File) || file.size < 1) {
    return json({ error: "photo_required" }, 400);
  }
  let photo;
  try { photo = await sanitizeImage(file); } catch (error) {
    const code = error?.message === "unsupported_image_type" ? "unsupported_image_type" : "invalid_image";
    return json({ error: code, message: "Используйте JPEG, PNG или WebP. Фото должно быть не больше 8 МБ." }, 400);
  }

  const photoId = crypto.randomUUID();
  const objectKey = "pending/" + submissionId + "/" + photoId + "." + photo.extension;
  try {
    await env.UPLOADS.put(objectKey, photo.bytes, {
      metadata: { submissionId, photoId, contentType: photo.contentType, sizeBytes: photo.size }
    });
  } catch {
    return json({ error: "photo_storage_failed" }, 503);
  }

  const now = new Date().toISOString();
  try {
    const results = await env.DB.batch([
      env.DB.prepare(
        "UPDATE submissions SET status = 'pending', moderator_note = NULL, updated_at = ? " +
        "WHERE id = ? AND author_id = ? AND status IN ('pending', 'needs_info') " +
        "AND (SELECT COUNT(*) FROM submission_photos WHERE submission_id = submissions.id) < 5"
      ).bind(now, submissionId, user.id),
      env.DB.prepare(
        "INSERT INTO submission_photos (id, submission_id, object_key, content_type, size_bytes, position) " +
        "SELECT ?, s.id, ?, ?, ?, COALESCE((SELECT MAX(position) + 1 FROM submission_photos WHERE submission_id = s.id), 0) " +
        "FROM submissions s WHERE s.id = ? AND s.author_id = ? AND s.status = 'pending' AND s.updated_at = ? " +
        "AND (SELECT COUNT(*) FROM submission_photos WHERE submission_id = s.id) < 5 AND changes() = 1"
      ).bind(photoId, objectKey, photo.contentType, photo.size, submissionId, user.id, now),
      env.DB.prepare(
        "INSERT INTO moderation_events (id, submission_id, actor_kind, actor_id, action, note) " +
        "SELECT ?, s.id, 'author', ?, 'edited', 'Автор добавил фотографию; материал отправлен на повторную модерацию' " +
        "FROM submissions s JOIN submission_photos p ON p.submission_id = s.id " +
        "WHERE s.id = ? AND s.author_id = ? AND p.id = ? AND changes() = 1"
      ).bind(crypto.randomUUID(), user.id, submissionId, user.id, photoId),
      env.DB.prepare("SELECT CASE WHEN changes() = 1 THEN 1 ELSE abs(-9223372036854775808) END")
    ]);
    if ((results?.[1]?.meta?.changes ?? 0) !== 1 || (results?.[2]?.meta?.changes ?? 0) !== 1) {
      await env.UPLOADS.delete(objectKey).catch(() => null);
      const existing = await env.DB.prepare(
        "SELECT s.status, (SELECT COUNT(*) FROM submission_photos p WHERE p.submission_id = s.id) AS photo_count " +
        "FROM submissions s WHERE s.id = ? AND s.author_id = ?"
      ).bind(submissionId, user.id).first();
      if (!existing) return json({ error: "not_found" }, 404);
      if (!["pending", "needs_info"].includes(existing.status)) return json({ error: "photo_edit_not_available" }, 409);
      if (existing.photo_count >= 5) return json({ error: "photo_limit_reached" }, 409);
      return json({ error: "photo_update_failed" }, 503);
    }
    return json({ ok: true, photo_id: photoId, status: "pending" }, 201);
  } catch {
    await env.UPLOADS.delete(objectKey).catch(() => null);
    return json({ error: "photo_update_failed" }, 503);
  }
}

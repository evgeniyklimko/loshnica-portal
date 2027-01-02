import { json } from "../_lib/auth.js";
import { getSessionUser, verifyTurnstile } from "../_lib/session.js";
import { sanitizeImage } from "../_lib/images.js";
import { getPublicOrigin } from "../_lib/public-origin.js";

const CATEGORIES = new Set([
  "Новость",
  "Событие",
  "Объявление",
  "Отдам бесплатно",
  "Работа или услуга",
  "История и воспоминание",
  "Полезная информация",
  "Другое"
]);

const cleanText = value => typeof value === "string" ? value.trim() : "";

export async function onRequestPost({ request, env }) {
  if (!env.DB || !env.PUBLIC_ORIGIN) return json({ error: "service_not_ready" }, 503);
  if (!env.UPLOADS) return json({ error: "photo_storage_not_ready" }, 503);
  let publicOrigin;
  try { publicOrigin = getPublicOrigin(request, env); } catch { return json({ error: "origin_not_allowed" }, 403); }
  if (request.headers.get("origin") !== publicOrigin) {
    return json({ error: "origin_not_allowed" }, 403);
  }
  if (!request.headers.get("content-type")?.toLowerCase().includes("multipart/form-data")) {
    return json({ error: "multipart_required" }, 415);
  }

  const contentLength = Number(request.headers.get("content-length") || 0);
  if (contentLength > 45 * 1024 * 1024) return json({ error: "payload_too_large" }, 413);

  let form;
  try {
    form = await request.formData();
  } catch {
    return json({ error: "invalid_form_data" }, 400);
  }

  // Honeypot: silently accept bot submissions without storing them.
  if (cleanText(form.get("website"))) return json({ ok: true, status: "pending" }, 202);

  const user = await getSessionUser(request, env);
  if (!user) return json({ error: "authentication_required" }, 401);

  const category = cleanText(form.get("category"));
  const title = cleanText(form.get("title"));
  const body = cleanText(form.get("body"));
  const place = cleanText(form.get("place"));
  const eventDate = cleanText(form.get("eventDate"));
  const editorContact = cleanText(form.get("contact"));
  const consent = cleanText(form.get("consent"));
  const turnstileToken = cleanText(form.get("cf-turnstile-response"));

  if (!CATEGORIES.has(category)) return json({ error: "invalid_category" }, 400);
  if (title.length < 5 || title.length > 120) return json({ error: "invalid_title" }, 400);
  if (body.length < 20 || body.length > 5000) return json({ error: "invalid_body" }, 400);
  if (place.length > 120 || editorContact.length > 120) return json({ error: "field_too_long" }, 400);
  if (eventDate) {
    const parsedDate = new Date(eventDate + "T00:00:00Z");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(eventDate) || Number.isNaN(parsedDate.getTime()) || parsedDate.toISOString().slice(0, 10) !== eventDate) {
      return json({ error: "invalid_event_date" }, 400);
    }
  }
  if (!["1", "on", "true"].includes(consent.toLowerCase())) return json({ error: "consent_required" }, 400);

  const files = form.getAll("photos").filter(value => typeof File !== "undefined" && value instanceof File && value.size > 0);
  if (files.length < 1 || files.length > 5) return json({ error: "photo_count", message: "Добавьте от одной до пяти фотографий." }, 400);
  if (files.some(file => file.size > 8 * 1024 * 1024)) return json({ error: "photo_too_large" }, 413);

  const passedChallenge = await verifyTurnstile(
    turnstileToken,
    env.TURNSTILE_SECRET_KEY,
    request.headers.get("cf-connecting-ip"),
    new URL(publicOrigin).hostname,
    "submit_material"
  );
  if (!passedChallenge) return json({ error: "challenge_required" }, 403);

  let sanitizedFiles;
  try {
    sanitizedFiles = await Promise.all(files.map(sanitizeImage));
  } catch (error) {
    const code = error?.message === "unsupported_image_type" ? "unsupported_image_type" : "invalid_image";
    return json({ error: code, message: "Используйте JPEG, PNG или WebP. Фото HEIC должно быть преобразовано в JPEG на устройстве." }, 400);
  }

  const id = crypto.randomUUID();
  const uploadedKeys = [];
  try {
    const limit = await env.DB.batch([
      env.DB.prepare("DELETE FROM submission_rate_limits WHERE created_at < datetime('now', '-24 hours')"),
      env.DB.prepare(
        "INSERT INTO submission_rate_limits (user_id) " +
        "SELECT ? WHERE (SELECT COUNT(*) FROM submission_rate_limits " +
        "WHERE user_id = ? AND created_at >= datetime('now', '-1 hour')) < 3"
      ).bind(user.id, user.id)
    ]);

    if ((limit?.[1]?.meta?.changes ?? 0) !== 1) {
      return json({ error: "rate_limit", message: "Можно отправить не более трёх материалов в час." }, 429);
    }

    const photoRows = [];
    for (let index = 0; index < sanitizedFiles.length; index++) {
      const photo = sanitizedFiles[index];
      const photoId = crypto.randomUUID();
      const objectKey = "pending/" + id + "/" + photoId + "." + photo.extension;
      await env.UPLOADS.put(objectKey, photo.bytes, {
        metadata: {
          submissionId: id,
          photoId,
          contentType: photo.contentType,
          sizeBytes: photo.size
        }
      });
      uploadedKeys.push(objectKey);
      photoRows.push({ id: photoId, objectKey, contentType: photo.contentType, size: photo.size, position: index });
    }

    const statements = [
      env.DB.prepare(
        "INSERT INTO submissions (id, author_id, category, title, body, place, event_date, editor_contact, status) " +
        "VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending')"
      ).bind(id, user.id, category, title, body, place || null, eventDate || null, editorContact || null),
      ...photoRows.map(photo => env.DB.prepare(
        "INSERT INTO submission_photos (id, submission_id, object_key, content_type, size_bytes, position) " +
        "VALUES (?, ?, ?, ?, ?, ?)"
      ).bind(photo.id, id, photo.objectKey, photo.contentType, photo.size, photo.position)),
      env.DB.prepare(
        "INSERT INTO moderation_events (id, submission_id, actor_kind, actor_id, action) " +
        "VALUES (?, ?, 'author', ?, 'created')"
      ).bind(crypto.randomUUID(), id, user.id)
    ];
    await env.DB.batch(statements);

    return json({ ok: true, id, status: "pending", photo_count: photoRows.length }, 201);
  } catch {
    await Promise.all(uploadedKeys.map(key => env.UPLOADS.delete(key).catch(() => null)));
    return json({ error: "submission_unavailable" }, 503);
  }
}

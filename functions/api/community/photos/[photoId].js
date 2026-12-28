import { json } from "../../../_lib/auth.js";

export async function onRequestGet({ env, params }) {
  if (!env.DB || !env.UPLOADS) return json({ error: "photo_storage_not_ready" }, 503);
  try {
    const photo = await env.DB.prepare(
      "SELECT p.object_key, p.content_type, p.size_bytes " +
      "FROM submission_photos p " +
      "JOIN submissions s ON s.id = p.submission_id " +
      "JOIN users u ON u.id = s.author_id " +
      "WHERE p.id = ? AND s.status = 'published' AND u.status = 'active' LIMIT 1"
    ).bind(params.photoId).first();
    if (!photo) return json({ error: "not_found" }, 404);

    const object = await env.UPLOADS.get(photo.object_key, { type: "stream" });
    if (!object) return json({ error: "not_found" }, 404);
    return new Response(object, {
      headers: {
        "content-type": photo.content_type,
        "content-length": String(photo.size_bytes),
        "cache-control": "public, max-age=3600",
        "x-content-type-options": "nosniff"
      }
    });
  } catch {
    return json({ error: "photo_unavailable" }, 503);
  }
}

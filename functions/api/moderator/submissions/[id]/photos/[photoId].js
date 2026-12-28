import { json } from "../../../../../_lib/auth.js";
import { getCommunityModerator } from "../../../../../_lib/community-moderator.js";

export async function onRequestGet({ request, env, params }) {
  if (!env.DB || !env.UPLOADS) return json({ error: "service_not_ready" }, 503);
  const moderator = await getCommunityModerator(request, env);
  if (!moderator) return json({ error: "moderator_access_required" }, 403);

  try {
    const photo = await env.DB.prepare(
      "SELECT p.object_key, p.content_type, p.size_bytes " +
      "FROM submission_photos p JOIN submissions s ON s.id = p.submission_id " +
      "WHERE p.id = ? AND s.id = ? AND s.author_id <> ? " +
      "AND s.status IN ('pending', 'needs_info') LIMIT 1"
    ).bind(params.photoId, params.id, moderator.id).first();
    if (!photo) return json({ error: "not_found" }, 404);

    const object = await env.UPLOADS.get(photo.object_key, { type: "stream" });
    if (!object) return json({ error: "not_found" }, 404);
    return new Response(object, {
      headers: {
        "content-type": photo.content_type,
        "content-length": String(photo.size_bytes),
        "cache-control": "private, no-store",
        "x-content-type-options": "nosniff"
      }
    });
  } catch {
    return json({ error: "photo_unavailable" }, 503);
  }
}

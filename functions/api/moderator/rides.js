import { json } from "../../_lib/auth.js";
import { getCommunityModerator } from "../../_lib/community-moderator.js";
import { rideSelectSql } from "../../_lib/rides.js";

export async function onRequestGet({ request, env }) {
  if (!env.DB) return json({ error: "service_not_ready" }, 503);
  const moderator = await getCommunityModerator(request, env);
  if (!moderator) return json({ error: "moderator_access_required" }, 403);
  try {
    const result = await env.DB.prepare(
      rideSelectSql(false) +
      "WHERE r.author_id <> ? AND r.status IN ('pending', 'active', 'full') " +
      "ORDER BY CASE WHEN r.status = 'pending' THEN 0 ELSE 1 END, r.created_at ASC LIMIT 100"
    ).bind(moderator.id).all();
    return json({ moderator: { published_count: moderator.published_count }, items: result.results || [] });
  } catch {
    return json({ error: "rides_unavailable" }, 503);
  }
}

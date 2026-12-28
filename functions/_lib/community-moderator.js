import { getSessionUser } from "./session.js";

export async function getCommunityModerator(request, env) {
  const user = await getSessionUser(request, env);
  if (!user || !env.DB) return null;
  const profile = await env.DB.prepare(
    "SELECT u.id, u.display_name, u.community_moderator_revoked_at, u.honorary_resident_awarded_at, " +
    "(SELECT COUNT(*) FROM submissions s WHERE s.author_id = u.id AND s.status = 'published') AS published_count " +
    "FROM users u WHERE u.id = ? AND u.status = 'active' LIMIT 1"
  ).bind(user.id).first();
  if (!profile) return null;
  if (!profile.honorary_resident_awarded_at || profile.community_moderator_revoked_at) return null;
  return { ...user, published_count: Number(profile.published_count), display_name: profile.display_name };
}

import { json } from "../_lib/auth.js";

const PUBLIC_CATEGORIES = new Set(["Объявление", "Отдам бесплатно", "Работа или услуга"]);

export async function onRequestGet({ request, env }) {
  if (!env.DB) return json({ items: [] }, 503);
  const requestedCategory = new URL(request.url).searchParams.get("category");
  if (requestedCategory && !PUBLIC_CATEGORIES.has(requestedCategory)) {
    return json({ error: "invalid_category" }, 400);
  }

  try {
    const statement = requestedCategory
      ? env.DB.prepare(
          "SELECT s.id, s.category, s.title, s.body, s.place, s.event_date, " +
          "COALESCE(s.published_at, s.updated_at) AS published_at, " +
          "u.display_name AS author_name, u.telegram_picture_url AS author_avatar, CASE WHEN u.honorary_resident_awarded_at IS NOT NULL THEN 'Почётный житель' ELSE u.participant_type END AS author_badge, " +
          "(SELECT GROUP_CONCAT(p.id, ',') FROM submission_photos p WHERE p.submission_id = s.id) AS photo_ids " +
          "FROM submissions s JOIN users u ON u.id = s.author_id " +
          "WHERE s.status = 'published' AND u.status = 'active' AND s.category = ? AND (s.category <> 'Работа или услуга' OR datetime(COALESCE(s.published_at, s.updated_at), '+3 months', 'floor') > datetime('now')) " +
          "ORDER BY COALESCE(s.published_at, s.updated_at) DESC LIMIT 50"
        ).bind(requestedCategory)
      : env.DB.prepare(
          "SELECT s.id, s.category, s.title, s.body, s.place, s.event_date, " +
          "COALESCE(s.published_at, s.updated_at) AS published_at, " +
          "u.display_name AS author_name, u.telegram_picture_url AS author_avatar, CASE WHEN u.honorary_resident_awarded_at IS NOT NULL THEN 'Почётный житель' ELSE u.participant_type END AS author_badge, " +
          "(SELECT GROUP_CONCAT(p.id, ',') FROM submission_photos p WHERE p.submission_id = s.id) AS photo_ids " +
          "FROM submissions s JOIN users u ON u.id = s.author_id " +
          "WHERE s.status = 'published' AND u.status = 'active' AND (s.category <> 'Работа или услуга' OR datetime(COALESCE(s.published_at, s.updated_at), '+3 months', 'floor') > datetime('now')) " +
          "ORDER BY COALESCE(s.published_at, s.updated_at) DESC LIMIT 50"
        );
    const result = await statement.all();
    return json({ items: result.results || [] });
  } catch {
    return json({ items: [], error: "community_feed_unavailable" }, 503);
  }
}

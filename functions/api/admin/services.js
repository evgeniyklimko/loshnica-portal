import { json } from "../../_lib/auth.js";
import { getSessionUser } from "../../_lib/session.js";

export async function onRequestGet({ request, env }) {
  if (!env.DB || !env.ADMIN_TELEGRAM_SUBJECT) return json({ error: "admin_not_configured" }, 503);
  const admin = await getSessionUser(request, env);
  if (!admin || admin.telegram_sub !== env.ADMIN_TELEGRAM_SUBJECT) return json({ error: "forbidden" }, 403);
  try {
    const result = await env.DB.prepare(
      "SELECT s.id, s.mode, s.category, s.specialty, s.title, s.body, s.place, s.service_area, s.service_format, s.price_note, s.availability_note, s.contact, s.contact_public, s.status, s.created_at, u.display_name AS author_name FROM services s JOIN users u ON u.id = s.author_id WHERE s.status = 'pending' ORDER BY s.created_at ASC LIMIT 100"
    ).all();
    return json({ items: result.results || [] });
  } catch {
    return json({ error: "services_moderation_unavailable" }, 503);
  }
}

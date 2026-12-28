import { json } from "../../_lib/auth.js";
import { getSessionUser } from "../../_lib/session.js";

export async function onRequestGet({ request, env }) {
  if (!env.DB || !env.ADMIN_TELEGRAM_SUBJECT) return json({ error: "admin_not_configured" }, 503);
  const admin = await getSessionUser(request, env);
  if (!admin || admin.telegram_sub !== env.ADMIN_TELEGRAM_SUBJECT) return json({ error: "forbidden" }, 403);
  try {
    const result = await env.DB.prepare(
      "SELECT rr.id, rr.reason, rr.status, rr.created_at, " +
      "reporter.display_name AS reporter_name, author.display_name AS author_name, " +
      "r.origin, r.destination, r.departure_at, r.status AS ride_status " +
      "FROM ride_reports rr JOIN rides r ON r.id = rr.ride_id " +
      "JOIN users reporter ON reporter.id = rr.reporter_id " +
      "JOIN users author ON author.id = r.author_id " +
      "WHERE rr.status = 'pending' ORDER BY rr.created_at ASC LIMIT 100"
    ).all();
    return json({ items: result.results || [] });
  } catch {
    return json({ error: "reports_unavailable" }, 503);
  }
}

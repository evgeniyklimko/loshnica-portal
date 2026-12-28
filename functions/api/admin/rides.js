import { json } from "../../_lib/auth.js";
import { getSessionUser } from "../../_lib/session.js";
import { rideSelectSql } from "../../_lib/rides.js";

export async function onRequestGet({ request, env }) {
  if (!env.DB || !env.ADMIN_TELEGRAM_SUBJECT) return json({ error: "admin_not_configured" }, 503);
  const admin = await getSessionUser(request, env);
  if (!admin || admin.telegram_sub !== env.ADMIN_TELEGRAM_SUBJECT) return json({ error: "forbidden" }, 403);
  try {
    const result = await env.DB.prepare(
      rideSelectSql(false) + "WHERE r.status = 'pending' ORDER BY r.created_at ASC LIMIT 100"
    ).all();
    return json({ items: result.results || [] });
  } catch {
    return json({ error: "rides_unavailable" }, 503);
  }
}

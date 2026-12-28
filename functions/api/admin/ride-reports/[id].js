import { json } from "../../../_lib/auth.js";
import { getSessionUser } from "../../../_lib/session.js";
import { isSameOrigin } from "../../../_lib/rides.js";

const ALLOWED = new Set(["reviewed", "dismissed"]);

export async function onRequestPatch({ request, env, params }) {
  if (!env.DB || !env.ADMIN_TELEGRAM_SUBJECT) return json({ error: "admin_not_configured" }, 503);
  if (!isSameOrigin(request)) return json({ error: "origin_not_allowed" }, 403);
  const admin = await getSessionUser(request, env);
  if (!admin || admin.telegram_sub !== env.ADMIN_TELEGRAM_SUBJECT) return json({ error: "forbidden" }, 403);
  let body;
  try { body = await request.json(); } catch { return json({ error: "invalid_json" }, 400); }
  const status = typeof body?.status === "string" ? body.status : "";
  if (!ALLOWED.has(status)) return json({ error: "invalid_status" }, 400);
  try {
    const result = await env.DB.prepare(
      "UPDATE ride_reports SET status = ? WHERE id = ? AND status = 'pending'"
    ).bind(status, params.id).run();
    if ((result.meta?.changes ?? 0) !== 1) return json({ error: "not_found" }, 404);
    return json({ ok: true, id: params.id, status });
  } catch {
    return json({ error: "report_update_failed" }, 503);
  }
}

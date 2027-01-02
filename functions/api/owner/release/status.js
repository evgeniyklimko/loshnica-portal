import { json } from "../../../_lib/auth.js";
import { getSessionUser } from "../../../_lib/session.js";
import { isSameOrigin } from "../../../_lib/rides.js";

const SANDBOX_ORIGIN = "https://sandbox-integration.loshnica.pages.dev";

export async function onRequestGet({ request, env }) {
  if (!isSameOrigin(request)) return json({ error: "origin_not_allowed" }, 403);
  if (new URL(request.url).origin !== SANDBOX_ORIGIN || env.PUBLIC_ORIGIN !== SANDBOX_ORIGIN) {
    return json({ error: "sandbox_only" }, 404);
  }
  if (!env.DB || !env.ADMIN_TELEGRAM_SUBJECT) return json({ error: "admin_not_configured" }, 503);
  const admin = await getSessionUser(request, env);
  if (!admin) return json({ error: "authentication_required" }, 401);
  if (admin.telegram_sub !== env.ADMIN_TELEGRAM_SUBJECT) return json({ error: "forbidden" }, 403);

  try {
    const release = await env.DB.prepare(
      "SELECT id, source_sha, status, created_at, updated_at, completed_at, workflow_run_url, error_code " +
      "FROM owner_release_requests ORDER BY created_at DESC LIMIT 1"
    ).first();
    return json({ release: release || null });
  } catch {
    return json({ error: "release_status_unavailable" }, 503);
  }
}

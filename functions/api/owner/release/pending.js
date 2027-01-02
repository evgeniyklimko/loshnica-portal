import { json } from "../../../_lib/auth.js";

const SANDBOX_ORIGIN = "https://sandbox-integration.loshnica.pages.dev";

export async function onRequestGet({ request, env }) {
  if (new URL(request.url).origin !== SANDBOX_ORIGIN || env.PUBLIC_ORIGIN !== SANDBOX_ORIGIN) {
    return json({ pending: false, error: "sandbox_only" }, 404);
  }
  if (!env.DB) return json({ pending: false }, 503);
  try {
    const pendingRequest = await env.DB.prepare(
      "SELECT id, source_sha, created_at FROM owner_release_requests " +
      "WHERE status = 'queued' ORDER BY created_at ASC LIMIT 1"
    ).first();
    if (!pendingRequest) return json({ pending: false });
    return json({
      pending: true,
      request_id: pendingRequest.id,
      source_sha: pendingRequest.source_sha,
      created_at: pendingRequest.created_at
    });
  } catch {
    return json({ pending: false, error: "release_queue_unavailable" }, 503);
  }
}

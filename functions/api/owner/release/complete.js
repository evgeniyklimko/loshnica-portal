import { json } from "../../../_lib/auth.js";
import { verifyGitHubActionsOidc } from "../../../_lib/github-actions-oidc.js";

const SANDBOX_ORIGIN = "https://sandbox-integration.loshnica.pages.dev";
const RUN_URL_PREFIX = "https://github.com/evgeniyklimko/loshnica-portal/actions/runs/";

export async function onRequestPost({ request, env }) {
  if (new URL(request.url).origin !== SANDBOX_ORIGIN || env.PUBLIC_ORIGIN !== SANDBOX_ORIGIN) {
    return json({ error: "sandbox_only" }, 404);
  }
  if (!env.DB) return json({ error: "database_unavailable" }, 503);
  if (!(await verifyGitHubActionsOidc(request))) return json({ error: "workflow_identity_invalid" }, 401);

  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: "invalid_json" }, 400);
  }

  const id = typeof body?.request_id === "string" ? body.request_id : "";
  const sourceSha = typeof body?.source_sha === "string" ? body.source_sha : "";
  const status = typeof body?.status === "string" ? body.status : "";
  const runUrl = typeof body?.workflow_run_url === "string" && body.workflow_run_url.startsWith(RUN_URL_PREFIX)
    ? body.workflow_run_url
    : null;
  const errorCode = typeof body?.error_code === "string" ? body.error_code.slice(0, 100) : null;

  if (!/^[0-9a-f-]{36}$/i.test(id) || !/^[0-9a-f]{40}$/i.test(sourceSha)) {
    return json({ error: "invalid_release_reference" }, 400);
  }
  if (!["running", "succeeded", "failed"].includes(status)) {
    return json({ error: "invalid_release_status" }, 400);
  }

  try {
    const update = status === "running"
      ? await env.DB.prepare(
          "UPDATE owner_release_requests SET status = 'running', updated_at = CURRENT_TIMESTAMP " +
          "WHERE id = ? AND source_sha = ? AND status = 'queued'"
        ).bind(id, sourceSha).run()
      : await env.DB.prepare(
          "UPDATE owner_release_requests SET status = ?, updated_at = CURRENT_TIMESTAMP, " +
          "completed_at = CURRENT_TIMESTAMP, workflow_run_url = ?, error_code = ? " +
          "WHERE id = ? AND source_sha = ? AND status IN ('queued', 'running')"
        ).bind(status, runUrl, errorCode, id, sourceSha).run();

    if (update.meta?.changes) return json({ ok: true, status });
    const existing = await env.DB.prepare(
      "SELECT status FROM owner_release_requests WHERE id = ? AND source_sha = ? LIMIT 1"
    ).bind(id, sourceSha).first();
    if (existing?.status === status) return json({ ok: true, status, idempotent: true });
    return json({ error: "release_transition_conflict" }, 409);
  } catch {
    return json({ error: "release_status_update_failed" }, 503);
  }
}

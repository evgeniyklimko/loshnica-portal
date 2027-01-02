import { json } from "../../_lib/auth.js";
import { getSessionUser } from "../../_lib/session.js";
import { isSameOrigin } from "../../_lib/rides.js";

const REPOSITORY = "evgeniyklimko/loshnica-portal";
const SOURCE_BRANCH = "sandbox/integration";
const SANDBOX_ORIGIN = "https://sandbox-integration.loshnica.pages.dev";

async function getSandboxCommit() {
  const response = await fetch(
    "https://api.github.com/repos/" + REPOSITORY + "/commits/" + SOURCE_BRANCH,
    { headers: { "Accept": "application/vnd.github+json", "User-Agent": "Loshnica-Sandbox-Save" } }
  );
  if (!response.ok) throw new Error("sandbox_commit_unavailable");
  const commit = await response.json();
  if (!/^[0-9a-f]{40}$/i.test(commit.sha || "")) throw new Error("sandbox_commit_invalid");
  return commit.sha;
}

export async function onRequestPost({ request, env }) {
  if (!isSameOrigin(request)) return json({ error: "origin_not_allowed" }, 403);
  if (new URL(request.url).origin !== SANDBOX_ORIGIN || env.PUBLIC_ORIGIN !== SANDBOX_ORIGIN) {
    return json({ error: "sandbox_only", message: "Save запускается только из постоянной песочницы." }, 404);
  }
  if (!env.DB || !env.ADMIN_TELEGRAM_SUBJECT) return json({ error: "admin_not_configured" }, 503);

  const admin = await getSessionUser(request, env);
  if (!admin) return json({ error: "authentication_required" }, 401);
  if (admin.telegram_sub !== env.ADMIN_TELEGRAM_SUBJECT) return json({ error: "forbidden" }, 403);

  try {
    const sourceSha = await getSandboxCommit();
    await env.DB.prepare(
      "UPDATE owner_release_requests SET status = 'failed', updated_at = CURRENT_TIMESTAMP, " +
      "completed_at = CURRENT_TIMESTAMP, error_code = 'workflow_stale' " +
      "WHERE status = 'running' AND updated_at < datetime('now', '-30 minutes')"
    ).run();

    const recent = await env.DB.prepare(
      "SELECT id, source_sha, status, created_at FROM owner_release_requests " +
      "WHERE created_at > datetime('now', '-1 minute') ORDER BY created_at DESC LIMIT 1"
    ).first();
    if (recent && recent.status !== "queued" && recent.status !== "running") {
      return json({
        error: "release_rate_limited",
        message: "Подождите минуту перед следующим Save."
      }, 429);
    }

    const active = await env.DB.prepare(
      "SELECT id, source_sha, status, created_at FROM owner_release_requests " +
      "WHERE status IN ('queued', 'running') ORDER BY created_at ASC LIMIT 1"
    ).first();

    if (active) {
      if (active.source_sha !== sourceSha) {
        return json({
          error: "release_in_progress",
          message: "Предыдущий Save ещё выполняется. Дождитесь его результата.",
          request_id: active.id,
          status: active.status
        }, 409);
      }
      return json({
        ok: true,
        queued: true,
        existing: true,
        request_id: active.id,
        source_sha: active.source_sha,
        status: active.status,
        message: "Этот снимок песочницы уже поставлен в очередь на Save."
      }, 202);
    }

    const requestId = crypto.randomUUID();
    await env.DB.prepare(
      "INSERT INTO owner_release_requests (id, source_sha, status, created_at, updated_at) " +
      "VALUES (?, ?, 'queued', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)"
    ).bind(requestId, sourceSha).run();

    return json({
      ok: true,
      queued: true,
      request_id: requestId,
      source_sha: sourceSha,
      status: "queued",
      message: "Save поставлен в очередь. Автоматическая проверка начнётся в ближайшем цикле."
    }, 202);
  } catch (error) {
    const code = error?.message === "sandbox_commit_unavailable" || error?.message === "sandbox_commit_invalid"
      ? "sandbox_commit_unavailable"
      : "release_queue_unavailable";
    return json({
      error: code,
      message: "Не удалось поставить Save в очередь. Основной сайт не изменён."
    }, 503);
  }
}

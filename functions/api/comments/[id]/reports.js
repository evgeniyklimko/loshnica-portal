import { json } from "../../../_lib/auth.js";
import { getSessionUser } from "../../../_lib/session.js";
import { isSameOrigin } from "../../../_lib/rides.js";

const ALLOWED_REASONS = new Set([
  "spam",
  "harassment",
  "personal_data",
  "illegal_or_dangerous",
  "other"
]);

export async function onRequestPost({ request, env, params }) {
  if (!env.DB) return json({ error: "service_not_ready" }, 503);
  if (!isSameOrigin(request)) return json({ error: "origin_not_allowed" }, 403);
  const user = await getSessionUser(request, env);
  if (!user) return json({ error: "authentication_required" }, 401);

  let body;
  try { body = await request.json(); } catch { return json({ error: "invalid_json" }, 400); }
  const reason = typeof body?.reason === "string" ? body.reason : "";
  const details = typeof body?.details === "string" ? body.details.trim().slice(0, 1000) : "";
  if (!ALLOWED_REASONS.has(reason)) return json({ error: "invalid_reason" }, 400);

  try {
    const comment = await env.DB.prepare(
      "SELECT c.id, c.author_id FROM comments c " +
      "JOIN users u ON u.id = c.author_id AND u.status = 'active' " +
      "WHERE c.id = ? AND c.status = 'published' AND c.hidden_at IS NULL LIMIT 1"
    ).bind(params.id).first();
    if (!comment) return json({ error: "comment_not_found" }, 404);
    if (comment.author_id === user.id) return json({ error: "cannot_report_own_comment" }, 403);

    const id = crypto.randomUUID();
    await env.DB.prepare(
      "INSERT INTO comment_reports (id, comment_id, reporter_id, reason, details) " +
      "VALUES (?, ?, ?, ?, ?)"
    ).bind(id, params.id, user.id, reason, details || null).run();
    return json({ ok: true, id, status: "pending" }, 201);
  } catch (error) {
    const message = String(error?.message || "");
    if (message.includes("idx_comment_reports_one_pending") || message.includes("UNIQUE constraint failed")) {
      return json({ error: "report_already_pending", message: "Ваша жалоба на этот комментарий уже ожидает рассмотрения." }, 409);
    }
    return json({ error: "report_submission_unavailable" }, 503);
  }
}

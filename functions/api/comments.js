import { json } from "../_lib/auth.js";
import { getSessionUser } from "../_lib/session.js";
import { cleanText, isSameOrigin } from "../_lib/rides.js";

function validPostPath(value) {
  return typeof value === "string" &&
    value.startsWith("/news/") &&
    value.length >= 7 && value.length <= 200 &&
    /^\/news\/[\p{L}\p{N}_/-]+\/$/u.test(value) &&
    !value.includes("//") && !value.includes("..");
}

export async function onRequestGet({ request, env }) {
  if (!env.DB) return json({ error: "service_not_ready" }, 503);
  const postPath = new URL(request.url).searchParams.get("post") || "";
  if (!validPostPath(postPath)) return json({ error: "invalid_post" }, 400);

  try {
    const result = await env.DB.prepare(
      "SELECT c.id, c.body, c.created_at, c.published_at, " +
      "u.display_name AS author_name, " +
      "CASE WHEN u.honorary_resident_awarded_at IS NOT NULL THEN 'Почётный житель' ELSE u.participant_type END AS author_badge " +
      "FROM comments c JOIN users u ON u.id = c.author_id " +
      "WHERE c.post_path = ? AND c.status = 'published' AND u.status = 'active' " +
      "ORDER BY COALESCE(c.published_at, c.created_at) ASC LIMIT 100"
    ).bind(postPath).all();
    return json({ items: result.results || [] });
  } catch {
    return json({ error: "comments_unavailable" }, 503);
  }
}

export async function onRequestPost({ request, env }) {
  if (!env.DB) return json({ error: "service_not_ready" }, 503);
  if (!isSameOrigin(request)) return json({ error: "origin_not_allowed" }, 403);
  const user = await getSessionUser(request, env);
  if (!user) return json({ error: "authentication_required" }, 401);

  let body;
  try { body = await request.json(); } catch { return json({ error: "invalid_json" }, 400); }
  const postPath = cleanText(body?.post_path, 200);
  const commentText = cleanText(body?.body, 1000);
  if (!validPostPath(postPath)) return json({ error: "invalid_post" }, 400);
  if (commentText.length < 2) return json({ error: "invalid_body", message: "Напишите комментарий хотя бы из двух символов." }, 400);

  try {
    const id = crypto.randomUUID();
    const results = await env.DB.batch([
      env.DB.prepare("DELETE FROM comment_rate_limits WHERE created_at < datetime('now', '-24 hours')"),
      env.DB.prepare(
        "INSERT INTO comment_rate_limits (user_id) SELECT ? WHERE " +
        "(SELECT COUNT(*) FROM comment_rate_limits WHERE user_id = ? AND created_at >= datetime('now', '-1 hour')) < 3"
      ).bind(user.id, user.id),
      env.DB.prepare(
        "INSERT INTO comments (id, post_path, author_id, body, status) " +
        "SELECT ?, ?, ?, ?, 'pending' WHERE changes() = 1"
      ).bind(id, postPath, user.id, commentText)
    ]);
    if ((results?.[1]?.meta?.changes ?? 0) !== 1) {
      return json({ error: "rate_limit", message: "Можно отправить не более трёх комментариев в час." }, 429);
    }
    if ((results?.[2]?.meta?.changes ?? 0) !== 1) {
      return json({ error: "comment_submission_unavailable" }, 503);
    }
    return json({ ok: true, id, status: "pending" }, 201);
  } catch {
    return json({ error: "comment_submission_unavailable" }, 503);
  }
}

import { json } from "../_lib/auth.js";
import { getSessionUser } from "../_lib/session.js";
import { cleanText, isSameOrigin } from "../_lib/rides.js";

function validPostPath(value) {
  return typeof value === "string" &&
    value.startsWith("/news/") &&
    value.length >= 7 && value.length <= 200 &&
    /^\/news\/[\p{L}\p{N}_/-]+\/$/u.test(value) &&
    !value.includes("//") &&
    !value.includes("..");
}

export async function onRequestGet({ request, env }) {
  if (!env.DB) return json({ error: "service_not_ready" }, 503);
  const postPath = new URL(request.url).searchParams.get("post") || "";
  if (!validPostPath(postPath)) return json({ error: "invalid_post" }, 400);

  try {
    const result = await env.DB.prepare(
      "WITH RECURSIVE visible_comments(id) AS (" +
      "SELECT id FROM comments WHERE post_path = ? AND parent_id IS NULL AND status = 'published' AND hidden_at IS NULL " +
      "UNION ALL " +
      "SELECT c.id FROM comments c JOIN visible_comments p ON c.parent_id = p.id " +
      "WHERE c.post_path = ? AND c.status = 'published' AND c.hidden_at IS NULL" +
      ") " +
      "SELECT c.id, c.parent_id, c.depth, c.body, c.created_at, c.published_at, " +
      "u.display_name AS author_name, " +
      "CASE WHEN u.honorary_resident_awarded_at IS NOT NULL THEN 'Почётный житель' ELSE u.participant_type END AS author_badge " +
      "FROM comments c JOIN visible_comments v ON v.id = c.id " +
      "JOIN users u ON u.id = c.author_id " +
      "WHERE c.post_path = ? AND u.status = 'active' " +
      "ORDER BY COALESCE(c.published_at, c.created_at) ASC, c.id ASC LIMIT 200"
    ).bind(postPath, postPath, postPath).all();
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
  const parentId = typeof body?.parent_id === "string" ? body.parent_id.trim().slice(0, 80) : "";
  if (!validPostPath(postPath)) return json({ error: "invalid_post" }, 400);
  if (commentText.length < 2) return json({ error: "invalid_body", message: "Напишите комментарий хотя бы из двух символов." }, 400);

  let depth = 0;
  if (parentId) {
    try {
      const parent = await env.DB.prepare(
        "WITH RECURSIVE ancestors(id, parent_id, depth, status, hidden_at, post_path) AS (" +
        "SELECT id, parent_id, depth, status, hidden_at, post_path FROM comments WHERE id = ? " +
        "UNION ALL " +
        "SELECT p.id, p.parent_id, p.depth, p.status, p.hidden_at, p.post_path " +
        "FROM comments p JOIN ancestors a ON p.id = a.parent_id" +
        ") SELECT id, depth FROM ancestors " +
        "WHERE post_path = ? AND NOT EXISTS (" +
        "SELECT 1 FROM ancestors WHERE status <> 'published' OR hidden_at IS NOT NULL OR post_path <> ?" +
        ") LIMIT 1"
      ).bind(parentId, postPath, postPath).first();
      if (!parent) return json({ error: "reply_target_unavailable" }, 404);
      if (Number(parent.depth) >= 2) {
        return json({ error: "reply_depth_limit", message: "В обсуждении разрешено не более трёх уровней." }, 409);
      }
      depth = Number(parent.depth) + 1;
    } catch {
      return json({ error: "comment_submission_unavailable" }, 503);
    }
  }

  try {
    const limit = await env.DB.prepare(
      "INSERT INTO comment_rate_limits (user_id) SELECT ? WHERE " +
      "(SELECT COUNT(*) FROM comment_rate_limits WHERE user_id = ? AND created_at >= datetime('now', '-1 hour')) < 3"
    ).bind(user.id, user.id).run();
    if ((limit.meta?.changes ?? 0) !== 1) {
      return json({ error: "rate_limit", message: "Можно отправить не более трёх комментариев в час." }, 429);
    }

    const id = crypto.randomUUID();
    const insert = parentId
      ? await env.DB.prepare(
        "WITH RECURSIVE ancestors(id, parent_id, depth, status, hidden_at, post_path) AS (" +
        "SELECT id, parent_id, depth, status, hidden_at, post_path FROM comments WHERE id = ? " +
        "UNION ALL SELECT p.id, p.parent_id, p.depth, p.status, p.hidden_at, p.post_path " +
        "FROM comments p JOIN ancestors a ON p.id = a.parent_id" +
        ") INSERT INTO comments (id, post_path, author_id, body, status, parent_id, depth) " +
        "SELECT ?, ?, ?, ?, 'pending', ?, ? " +
        "WHERE EXISTS (SELECT 1 FROM ancestors WHERE id = ? AND depth = ? AND post_path = ? " +
        "AND status = 'published' AND hidden_at IS NULL) " +
        "AND NOT EXISTS (SELECT 1 FROM ancestors WHERE status <> 'published' OR hidden_at IS NOT NULL OR post_path <> ?)"
      ).bind(parentId, id, postPath, user.id, commentText, parentId, depth, parentId, depth - 1, postPath, postPath).run()
      : await env.DB.prepare(
        "INSERT INTO comments (id, post_path, author_id, body, status, depth) VALUES (?, ?, ?, ?, 'pending', 0)"
      ).bind(id, postPath, user.id, commentText).run();

    if ((insert.meta?.changes ?? 0) !== 1) {
      return json({ error: "reply_target_unavailable" }, 409);
    }
    return json({ ok: true, id, status: "pending", parent_id: parentId || null, depth }, 201);
  } catch {
    return json({ error: "comment_submission_unavailable" }, 503);
  }
}

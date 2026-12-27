import { json } from "../_lib/auth.js";
import { getSessionUser, verifyTurnstile } from "../_lib/session.js";

const CATEGORIES = new Set([
  "Новость",
  "Событие",
  "Объявление",
  "Работа или услуга",
  "История и воспоминание",
  "Полезная информация",
  "Другое"
]);

const cleanText = value => typeof value === "string" ? value.trim() : "";

export async function onRequestPost({ request, env }) {
  if (!env.DB || !env.PUBLIC_ORIGIN) return json({ error: "service_not_ready" }, 503);
  if (request.headers.get("origin") !== env.PUBLIC_ORIGIN) {
    return json({ error: "origin_not_allowed" }, 403);
  }
  if (!request.headers.get("content-type")?.toLowerCase().includes("application/json")) {
    return json({ error: "json_required" }, 415);
  }

  const contentLength = Number(request.headers.get("content-length") || 0);
  if (contentLength > 20000) return json({ error: "payload_too_large" }, 413);

  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: "invalid_json" }, 400);
  }

  if (!body || typeof body !== "object" || Array.isArray(body)) return json({ error: "invalid_payload" }, 400);

  // Honeypot: silently accept bot submissions without storing them.
  if (cleanText(body.website)) return json({ ok: true, status: "pending" }, 202);

  const user = await getSessionUser(request, env);
  if (!user) return json({ error: "authentication_required" }, 401);

  const category = cleanText(body.category);
  const title = cleanText(body.title);
  const text = cleanText(body.body);
  const place = cleanText(body.place);
  const eventDate = cleanText(body.eventDate);
  const editorContact = cleanText(body.contact);
  const turnstileToken = cleanText(body.turnstileToken);

  if (!CATEGORIES.has(category)) return json({ error: "invalid_category" }, 400);
  if (title.length < 5 || title.length > 120) return json({ error: "invalid_title" }, 400);
  if (text.length < 20 || text.length > 5000) return json({ error: "invalid_body" }, 400);
  if (place.length > 120 || editorContact.length > 120) return json({ error: "field_too_long" }, 400);
  if (eventDate && !/^\d{4}-\d{2}-\d{2}$/.test(eventDate)) return json({ error: "invalid_event_date" }, 400);
  if (!body.consent) return json({ error: "consent_required" }, 400);

  const passedChallenge = await verifyTurnstile(
    turnstileToken,
    env.TURNSTILE_SECRET_KEY,
    request.headers.get("cf-connecting-ip")
  );
  if (!passedChallenge) return json({ error: "challenge_required" }, 403);

  const id = crypto.randomUUID();
  try {
    const limit = await env.DB.prepare(
      "INSERT INTO submission_rate_limits (user_id) " +
      "SELECT ? WHERE (SELECT COUNT(*) FROM submission_rate_limits " +
      "WHERE user_id = ? AND created_at >= datetime('now', '-1 hour')) < 3"
    ).bind(user.id, user.id).run();

    if ((limit.meta?.changes ?? 0) !== 1) {
      return json({ error: "rate_limit", message: "Можно отправить не более трёх материалов в час." }, 429);
    }

    await env.DB.prepare(
      "INSERT INTO submissions (id, author_id, category, title, body, place, event_date, editor_contact, status) " +
      "VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending')"
    ).bind(
      id,
      user.id,
      category,
      title,
      text,
      place || null,
      eventDate || null,
      editorContact || null
    ).run();

    await env.DB.prepare(
      "INSERT INTO moderation_events (id, submission_id, actor_kind, actor_id, action) " +
      "VALUES (?, ?, 'author', ?, 'created')"
    ).bind(crypto.randomUUID(), id, user.id).run();

    return json({ ok: true, id, status: "pending" }, 201);
  } catch {
    return json({ error: "submission_unavailable" }, 503);
  }
}

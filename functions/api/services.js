import { json } from "../_lib/auth.js";
import { getSessionUser, verifyTurnstile } from "../_lib/session.js";
import { isSameOrigin } from "../_lib/rides.js";

const MODES = new Set(["provider", "seeker"]);
const CATEGORIES = new Set([
  "Дом и бытовой ремонт", "Электрика и сантехника", "Строительство и участок",
  "Автомобили и техника", "Уборка и помощь по дому", "Красота и уход",
  "Обучение и занятия", "Дети, пожилые люди и питомцы", "Фото, видео и мероприятия",
  "Компьютеры и онлайн-помощь", "Документы и профессиональная помощь",
  "Перевозка и доставка", "Другое"
]);

const FORMATS = new Set(["at_provider", "at_customer", "mobile", "remote", "mixed"]);
const clean = (value, max) => typeof value === "string" ? value.trim().slice(0, max) : "";

export async function onRequestGet({ request, env }) {
  if (!env.DB) return json({ error: "service_not_ready" }, 503);
  const url = new URL(request.url);
  const mode = url.searchParams.get("mode");
  const category = clean(url.searchParams.get("category"), 100);
  const q = clean(url.searchParams.get("q"), 100);
  if (mode && !MODES.has(mode)) return json({ error: "invalid_mode" }, 400);
  try {
    let sql = "SELECT s.id, s.mode, s.category, s.specialty, s.title, s.body, s.place, s.service_area, s.service_format, s.price_note, s.availability_note, s.contact_public, CASE WHEN s.contact_public = 1 THEN s.contact ELSE NULL END AS public_contact, s.published_at, u.display_name AS author_name, u.telegram_picture_url AS author_avatar FROM services s JOIN users u ON u.id = s.author_id WHERE s.status = 'published' AND u.status = 'active'";
    const values = [];
    if (mode) { sql += " AND s.mode = ?"; values.push(mode); }
    if (category) { sql += " AND s.category = ?"; values.push(category); }
    if (q) {
      sql += " AND (s.title LIKE ? OR s.body LIKE ? OR s.specialty LIKE ? OR s.category LIKE ? OR COALESCE(s.place, '') LIKE ? OR COALESCE(s.service_area, '') LIKE ?)";
      const term = "%" + q + "%";
      values.push(term, term, term, term, term, term);
    }
    sql += " ORDER BY s.published_at DESC LIMIT 100";
    const result = await env.DB.prepare(sql).bind(...values).all();
    return json({ items: result.results || [] });
  } catch {
    return json({ error: "services_unavailable" }, 503);
  }
}

export async function onRequestPost({ request, env }) {
  if (!env.DB || !env.PUBLIC_ORIGIN) return json({ error: "service_not_ready" }, 503);
  if (!isSameOrigin(request)) return json({ error: "origin_not_allowed" }, 403);
  const user = await getSessionUser(request, env);
  if (!user) return json({ error: "authentication_required" }, 401);
  let body;
  try { body = await request.json(); } catch { return json({ error: "invalid_json" }, 400); }
  if (!body || typeof body !== "object" || Array.isArray(body)) return json({ error: "invalid_payload" }, 400);
  if (body.consent !== true) return json({ error: "consent_required" }, 400);
  const mode = clean(body.mode, 20);
  const category = clean(body.category, 100);
  const specialty = clean(body.specialty, 120);
  const title = clean(body.title, 120);
  const description = clean(body.body, 3000);
  const place = clean(body.place, 120);
  const area = clean(body.service_area, 200);
  const format = clean(body.service_format, 20);
  const price = clean(body.price_note, 120);
  const availability = clean(body.availability_note, 160);
  const contact = clean(body.contact, 120);
  const contactPublic = body.contact_public === true;
  if (!MODES.has(mode)) return json({ error: "invalid_mode" }, 400);
  if (!CATEGORIES.has(category) || specialty.length < 2) return json({ error: "category_required" }, 400);
  if (title.length < 5 || description.length < 20) return json({ error: "invalid_content" }, 400);
  if (!FORMATS.has(format)) return json({ error: "invalid_service_format" }, 400);
  if (place.length > 120 || area.length > 200 || price.length > 120 || availability.length > 160 || contact.length > 120) return json({ error: "field_too_long" }, 400);
  if (contactPublic && !contact) return json({ error: "contact_required_for_public_display" }, 400);
  const hostname = new URL(request.url).hostname;
  const previewTestMode = hostname === "sandbox-integration.loshnica.pages.dev" && env.ALLOW_PREVIEW_TEST_SUBMISSIONS === "true";
  const passed = previewTestMode || (env.TURNSTILE_SECRET_KEY && await verifyTurnstile(
    clean(body.turnstile_token, 4096), env.TURNSTILE_SECRET_KEY,
    request.headers.get("cf-connecting-ip"), hostname, "submit_service"
  ));
  if (!passed) return json({ error: "challenge_required" }, 403);
  const id = crypto.randomUUID();
  try {
    // Keep cleanup and the per-user rate-limit reservation in one atomic D1 batch.
    // This prevents simultaneous requests from all passing the same COUNT check.
    const rateLimitResults = await env.DB.batch([
      env.DB.prepare("DELETE FROM service_rate_limits WHERE created_at < datetime('now', '-24 hours')"),
      env.DB.prepare(
        "INSERT INTO service_rate_limits (user_id) SELECT ? WHERE (SELECT COUNT(*) FROM service_rate_limits WHERE user_id = ? AND created_at >= datetime('now', '-1 hour')) < 3"
      ).bind(user.id, user.id)
    ]);
    if ((rateLimitResults?.[1]?.meta?.changes ?? 0) !== 1) return json({ error: "rate_limit" }, 429);
    await env.DB.prepare(
      "INSERT INTO services (id, author_id, mode, category, specialty, title, body, place, service_area, service_format, price_note, availability_note, contact, contact_public, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')"
    ).bind(id, user.id, mode, category, specialty, title, description, place || null, area || null, format, price || null, availability || null, contact || null, contactPublic ? 1 : 0).run();
    return json({ ok: true, id, status: "pending" }, 201);
  } catch {
    return json({ error: "service_submission_unavailable" }, 503);
  }
}

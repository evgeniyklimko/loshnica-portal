import { json } from "../_lib/auth.js";

export async function onRequestGet({ env }) {
  const missingConfiguration = [];
  if (!env.DB) missingConfiguration.push("DB");
  if (!env.TELEGRAM_CLIENT_ID) missingConfiguration.push("TELEGRAM_CLIENT_ID");
  if (!env.TELEGRAM_CLIENT_SECRET) missingConfiguration.push("TELEGRAM_CLIENT_SECRET");
  if (!env.UPLOADS) missingConfiguration.push("UPLOADS");
  if (!env.TURNSTILE_SITE_KEY) missingConfiguration.push("TURNSTILE_SITE_KEY");
  if (!env.TURNSTILE_SECRET_KEY) missingConfiguration.push("TURNSTILE_SECRET_KEY");

  if (!env.DB) {
    return json({
      status: "not_ready",
      database: "not_configured",
      auth_ready: false,
      uploads_ready: false,
      turnstile_ready: false,
      missing_configuration: missingConfiguration
    }, 503);
  }

  try {
    const result = await env.DB.prepare(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name IN (?, ?, ?, ?, ?, ?, ?)"
    ).bind(
      "users",
      "auth_sessions",
      "submissions",
      "submission_photos",
      "moderation_events",
      "auth_transactions",
      "submission_rate_limits"
    ).all();

    const tableCount = result.results?.length ?? 0;
    return json({
      status: tableCount === 7 ? "ok" : "schema_pending",
      database: "connected",
      schema_tables: tableCount,
      auth_ready: Boolean(env.TELEGRAM_CLIENT_ID && env.TELEGRAM_CLIENT_SECRET),
      uploads_ready: Boolean(env.UPLOADS),
      turnstile_ready: Boolean(env.TURNSTILE_SITE_KEY && env.TURNSTILE_SECRET_KEY),
      missing_configuration: missingConfiguration
    }, tableCount === 7 ? 200 : 503);
  } catch {
    return json({
      status: "not_ready",
      database: "query_failed",
      auth_ready: false,
      uploads_ready: false,
      turnstile_ready: false,
      missing_configuration: missingConfiguration
    }, 503);
  }
}

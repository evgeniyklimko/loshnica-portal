const json = (payload, status = 200) =>
  new Response(JSON.stringify(payload), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store"
    }
  });

export async function onRequestGet({ env }) {
  if (!env.DB) {
    return json({ status: "not_ready", database: "not_configured" }, 503);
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
      schema_tables: tableCount
    }, tableCount === 7 ? 200 : 503);
  } catch {
    return json({ status: "not_ready", database: "query_failed" }, 503);
  }
}

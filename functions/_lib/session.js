import { getCookie, sha256Hex } from "./auth.js";

export async function getSessionUser(request, env) {
  if (!env.DB) return null;
  const token = getCookie(request, "loshnica_session");
  if (!token) return null;
  const tokenHash = await sha256Hex(token);
  return env.DB.prepare(
    "SELECT u.id, u.telegram_sub, u.display_name, u.badge, u.telegram_username " +
    "FROM auth_sessions s JOIN users u ON u.id = s.user_id " +
    "WHERE s.token_hash = ? AND s.expires_at > ? AND u.status = 'active' LIMIT 1"
  ).bind(tokenHash, new Date().toISOString()).first();
}

export async function verifyTurnstile(token, secret, remoteIp, expectedHostname, expectedAction) {
  if (!token || !secret || !expectedHostname) return false;
  const body = new URLSearchParams({ secret, response: token });
  if (remoteIp) body.set("remoteip", remoteIp);
  try {
    const response = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body
    });
    if (!response.ok) return false;
    const result = await response.json();
    return result.success === true &&
      result.hostname === expectedHostname &&
      (!expectedAction || result.action === expectedAction);
  } catch {
    return false;
  }
}

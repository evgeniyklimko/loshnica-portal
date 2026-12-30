import { cookie, htmlError, randomToken, sha256Base64Url, sha256Hex } from "../../../_lib/auth.js";
import { getPublicOrigin } from "../../../_lib/public-origin.js";

export async function onRequestGet({ request, env }) {
  if (!env.DB || !env.TELEGRAM_CLIENT_ID || !env.TELEGRAM_CLIENT_SECRET || !env.PUBLIC_ORIGIN) {
    return htmlError("Вход через Telegram ещё не настроен. Редакция завершает подключение авторизации.");
  }

  let publicOrigin;
  try {
    publicOrigin = getPublicOrigin(request, env);
  } catch {
    return htmlError("Настройки входа временно недоступны.");
  }
  if (!publicOrigin.startsWith("https://")) {
    return htmlError("Для входа требуется защищённое HTTPS-соединение.");
  }

  // Pin OAuth initiation to the configured Preview/Production origin. Pages deployment-specific
  // URLs are temporary and cannot reliably share the state cookie with the canonical callback.
  const requestUrl = new URL(request.url);
  if (requestUrl.origin !== publicOrigin) {
    const canonicalUrl = new URL(requestUrl.pathname + requestUrl.search, publicOrigin);
    return new Response(null, {
      status: 302,
      headers: { "location": canonicalUrl.toString(), "cache-control": "no-store" }
    });
  }

  const state = randomToken(32);
  const nonce = randomToken(32);
  const codeVerifier = randomToken(48);
  const codeChallenge = await sha256Base64Url(codeVerifier);
  const stateHash = await sha256Hex(state);
  const now = Date.now();
  const expiresAt = new Date(now + 5 * 60 * 1000).toISOString();
  const redirectUri = publicOrigin + "/api/auth/telegram/callback";

  try {
    await env.DB.prepare("DELETE FROM auth_transactions WHERE expires_at < ?")
      .bind(new Date(now).toISOString()).run();
    await env.DB.prepare(
      "INSERT INTO auth_transactions (state_hash, nonce, code_verifier, expires_at) VALUES (?, ?, ?, ?)"
    ).bind(stateHash, nonce, codeVerifier, expiresAt).run();
  } catch {
    return htmlError("Не удалось начать вход. Попробуйте позже.", 503);
  }

  const authUrl = new URL("https://oauth.telegram.org/auth");
  authUrl.search = new URLSearchParams({
    client_id: String(env.TELEGRAM_CLIENT_ID),
    redirect_uri: redirectUri,
    response_type: "code",
    scope: "openid profile",
    state,
    nonce,
    code_challenge: codeChallenge,
    code_challenge_method: "S256"
  }).toString();

  return new Response(null, {
    status: 302,
    headers: {
      "location": authUrl.toString(),
      "cache-control": "no-store",
      "set-cookie": cookie("tg_oidc_state", state, { path: "/api/auth/telegram", maxAge: 300 })
    }
  });
}

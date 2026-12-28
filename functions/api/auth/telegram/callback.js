import { cookie, getCookie, htmlError, randomToken, sha256Hex } from "../../../_lib/auth.js";
import { verifyTelegramIdToken } from "../../../_lib/telegram-oidc.js";
import { getPublicOrigin } from "../../../_lib/public-origin.js";

const STATE_COOKIE = "tg_oidc_state";
const SESSION_COOKIE = "loshnica_session";
const SESSION_SECONDS = 30 * 24 * 60 * 60;

export async function onRequestGet({ request, env }) {
  const clearStateCookie = cookie(STATE_COOKIE, "", { path: "/api/auth/telegram", maxAge: 0 });
  const clearReturnCookie = cookie("tg_oidc_return_to", "", { path: "/api/auth/telegram", maxAge: 0 });
  if (!env.DB || !env.TELEGRAM_CLIENT_ID || !env.TELEGRAM_CLIENT_SECRET || !env.PUBLIC_ORIGIN) {
    return htmlError("Вход через Telegram ещё не настроен.");
  }

  let publicOrigin;
  try {
    publicOrigin = getPublicOrigin(request, env);
  } catch {
    return htmlError("Настройки входа временно недоступны.");
  }

  const url = new URL(request.url);
  const state = url.searchParams.get("state");
  const code = url.searchParams.get("code");
  const stateCookie = getCookie(request, STATE_COOKIE);
  const returnCookie = getCookie(request, "tg_oidc_return_to");
  if (!state || !code || !stateCookie || state !== stateCookie || url.origin !== publicOrigin) {
    return new Response("Некорректный или устаревший запрос входа. Вернитесь на сайт и попробуйте снова.", {
      status: 400,
      headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store", "set-cookie": clearStateCookie }
    });
  }

  const stateHash = await sha256Hex(state);
  const nowIso = new Date().toISOString();
  let transaction;
  try {
    transaction = await env.DB.prepare(
      "SELECT nonce, code_verifier FROM auth_transactions WHERE state_hash = ? AND expires_at > ?"
    ).bind(stateHash, nowIso).first();
    await env.DB.prepare("DELETE FROM auth_transactions WHERE state_hash = ?").bind(stateHash).run();
  } catch {
    return new Response("Вход временно недоступен. Попробуйте позже.", {
      status: 503,
      headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store", "set-cookie": clearStateCookie }
    });
  }
  if (!transaction) {
    return new Response("Срок действия запроса входа истёк. Начните вход заново.", {
      status: 400,
      headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store", "set-cookie": clearStateCookie }
    });
  }

  const redirectUri = publicOrigin + "/api/auth/telegram/callback";
  let tokenData;
  try {
    const basic = btoa(String(env.TELEGRAM_CLIENT_ID) + ":" + String(env.TELEGRAM_CLIENT_SECRET));
    const tokenResponse = await fetch("https://oauth.telegram.org/token", {
      method: "POST",
      headers: {
        "authorization": "Basic " + basic,
        "content-type": "application/x-www-form-urlencoded",
        "accept": "application/json"
      },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code,
        redirect_uri: redirectUri,
        client_id: String(env.TELEGRAM_CLIENT_ID),
        code_verifier: transaction.code_verifier
      })
    });
    if (!tokenResponse.ok) throw new Error("Token exchange failed");
    tokenData = await tokenResponse.json();
  } catch {
    return new Response("Telegram не подтвердил вход. Попробуйте ещё раз.", {
      status: 502,
      headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store", "set-cookie": clearStateCookie }
    });
  }

  let claims;
  try {
    claims = await verifyTelegramIdToken(tokenData.id_token, {
      clientId: env.TELEGRAM_CLIENT_ID,
      nonce: transaction.nonce
    });
  } catch {
    return new Response("Не удалось проверить подлинность ответа Telegram. Вход не выполнен.", {
      status: 401,
      headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store", "set-cookie": clearStateCookie }
    });
  }

  const telegramUsername = typeof claims.preferred_username === "string"
    ? claims.preferred_username.slice(0, 64)
    : null;
  const displayName = (typeof claims.name === "string" && claims.name.trim()
    ? claims.name.trim()
    : telegramUsername || "Пользователь").slice(0, 80);
  const telegramPictureUrl = (() => {
    if (typeof claims.picture !== "string" || claims.picture.length > 2048) return null;
    try {
      const picture = new URL(claims.picture);
      if (picture.protocol !== "https:" || !picture.hostname.endsWith(".telesco.pe") || !picture.pathname.startsWith("/file/")) return null;
      return picture.toString();
    } catch { return null; }
  })();
  const candidateUserId = crypto.randomUUID();

  try {
    await env.DB.prepare(
      "INSERT INTO users (id, telegram_sub, telegram_username, display_name, telegram_picture_url) VALUES (?, ?, ?, ?, ?) " +
      "ON CONFLICT(telegram_sub) DO UPDATE SET telegram_username = excluded.telegram_username, " +
      "telegram_picture_url = COALESCE(excluded.telegram_picture_url, users.telegram_picture_url), updated_at = CURRENT_TIMESTAMP"
    ).bind(candidateUserId, claims.sub, telegramUsername, displayName, telegramPictureUrl).run();

    const user = await env.DB.prepare(
      "SELECT id, display_name, badge, status FROM users WHERE telegram_sub = ?"
    ).bind(claims.sub).first();

    if (!user || user.status !== "active") {
      return new Response("Доступ к аккаунту временно ограничен. Обратитесь к редакции сайта.", {
        status: 403,
        headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store", "set-cookie": clearStateCookie }
      });
    }

    const sessionToken = randomToken(32);
    const tokenHash = await sha256Hex(sessionToken);
    const sessionId = crypto.randomUUID();
    const expiresAt = new Date(Date.now() + SESSION_SECONDS * 1000).toISOString();
    await env.DB.prepare(
      "INSERT INTO auth_sessions (id, user_id, token_hash, expires_at) VALUES (?, ?, ?, ?)"
    ).bind(sessionId, user.id, tokenHash, expiresAt).run();

    const headers = new Headers({
      "location": (() => {
        try {
          const candidate = returnCookie ? decodeURIComponent(returnCookie) : "/submit/?login=ok";
          const target = new URL(candidate, publicOrigin);
          if (target.origin !== publicOrigin || !target.pathname.startsWith("/") || target.pathname.startsWith("/api/auth/telegram/")) {
            return publicOrigin + "/submit/?login=ok";
          }
          target.searchParams.set("login", "ok");
          return target.toString();
        } catch {
          return publicOrigin + "/submit/?login=ok";
        }
      })(),
      "cache-control": "no-store"
    });
    headers.append("set-cookie", clearStateCookie);
    headers.append("set-cookie", clearReturnCookie);
    headers.append("set-cookie", cookie(SESSION_COOKIE, sessionToken, { path: "/", maxAge: SESSION_SECONDS }));
    return new Response(null, { status: 302, headers });
  } catch {
    return new Response("Не удалось создать сессию. Попробуйте позже.", {
      status: 503,
      headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store", "set-cookie": clearStateCookie }
    });
  }
}

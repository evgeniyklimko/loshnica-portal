import { base64UrlDecode } from "./auth.js";

const decoder = new TextDecoder();

export async function verifyTelegramIdToken(idToken, { clientId, nonce }) {
  if (typeof idToken !== "string") throw new Error("Missing ID token");
  const parts = idToken.split(".");
  if (parts.length !== 3) throw new Error("Malformed ID token");

  const header = JSON.parse(decoder.decode(base64UrlDecode(parts[0])));
  const claims = JSON.parse(decoder.decode(base64UrlDecode(parts[1])));
  if (header.alg !== "RS256" || typeof header.kid !== "string") {
    throw new Error("Unsupported ID token signing algorithm");
  }

  const jwksResponse = await fetch("https://oauth.telegram.org/.well-known/jwks.json", {
    headers: { "accept": "application/json" }
  });
  if (!jwksResponse.ok) throw new Error("Unable to retrieve Telegram signing keys");
  const jwks = await jwksResponse.json();
  const jwk = Array.isArray(jwks.keys)
    ? jwks.keys.find(key => key.kid === header.kid && key.kty === "RSA" && (!key.alg || key.alg === "RS256"))
    : null;
  if (!jwk) throw new Error("Unknown Telegram signing key");

  const publicKey = await crypto.subtle.importKey(
    "jwk",
    jwk,
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["verify"]
  );
  const validSignature = await crypto.subtle.verify(
    { name: "RSASSA-PKCS1-v1_5" },
    publicKey,
    base64UrlDecode(parts[2]),
    new TextEncoder().encode(parts[0] + "." + parts[1])
  );
  if (!validSignature) throw new Error("Invalid Telegram ID token signature");

  const now = Math.floor(Date.now() / 1000);
  const audienceValid = Array.isArray(claims.aud)
    ? claims.aud.includes(String(clientId))
    : claims.aud === String(clientId);

  if (claims.iss !== "https://oauth.telegram.org") throw new Error("Invalid token issuer");
  if (!audienceValid) throw new Error("Invalid token audience");
  if (claims.azp !== undefined && claims.azp !== String(clientId)) {
    throw new Error("Invalid authorized party");
  }
  if (Array.isArray(claims.aud) && claims.aud.length > 1 && claims.azp !== String(clientId)) {
    throw new Error("Missing or invalid authorized party");
  }
  if (!Number.isFinite(claims.exp) || claims.exp <= now) throw new Error("Expired Telegram ID token");
  if (!Number.isFinite(claims.iat) || claims.iat > now + 60) throw new Error("Invalid token issue time");
  if (claims.nbf !== undefined && (!Number.isFinite(claims.nbf) || claims.nbf > now + 60)) {
    throw new Error("Token is not yet valid");
  }
  if (claims.nonce !== nonce) throw new Error("Invalid OIDC nonce");
  if (typeof claims.sub !== "string" || !claims.sub) throw new Error("Missing Telegram subject");

  return claims;
}

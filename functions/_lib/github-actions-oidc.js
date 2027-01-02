const ISSUER = "https://token.actions.githubusercontent.com";
const AUDIENCE = "loshnica-owner-release";
const REPOSITORY = "evgeniyklimko/loshnica-portal";
const WORKFLOW_REF = "evgeniyklimko/loshnica-portal/.github/workflows/promote-production.yml@refs/heads/main";

function decodeBase64Url(value) {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized + "=".repeat((4 - normalized.length % 4) % 4);
  const binary = atob(padded);
  return Uint8Array.from(binary, character => character.charCodeAt(0));
}

function decodeJsonPart(value) {
  return JSON.parse(new TextDecoder().decode(decodeBase64Url(value)));
}

export async function verifyGitHubActionsOidc(request) {
  const authorization = request.headers.get("authorization") || "";
  if (!authorization.startsWith("Bearer ")) return false;
  const token = authorization.slice(7).trim();
  if (!token || token.length > 20000) return false;

  try {
    const parts = token.split(".");
    if (parts.length !== 3) return false;
    const header = decodeJsonPart(parts[0]);
    const claims = decodeJsonPart(parts[1]);
    if (header.alg !== "RS256" || typeof header.kid !== "string") return false;

    const now = Math.floor(Date.now() / 1000);
    if (claims.iss !== ISSUER || claims.aud !== AUDIENCE) return false;
    if (claims.repository !== REPOSITORY) return false;
    if (claims.ref !== "refs/heads/main") return false;
    if (claims.workflow_ref !== WORKFLOW_REF) return false;
    if (claims.event_name !== "schedule") return false;
    if (!Number.isFinite(claims.exp) || claims.exp <= now) return false;
    if (Number.isFinite(claims.nbf) && claims.nbf > now + 30) return false;
    if (Number.isFinite(claims.iat) && claims.iat > now + 60) return false;

    const jwksResponse = await fetch(ISSUER + "/.well-known/jwks", {
      headers: { "Accept": "application/json" },
      cf: { cacheTtl: 300, cacheEverything: true }
    });
    if (!jwksResponse.ok) return false;
    const jwks = await jwksResponse.json();
    const jwk = Array.isArray(jwks.keys) ? jwks.keys.find(key => key.kid === header.kid && key.kty === "RSA") : null;
    if (!jwk) return false;

    const publicKey = await crypto.subtle.importKey(
      "jwk",
      jwk,
      { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
      false,
      ["verify"]
    );
    const signedContent = parts[0] + "." + parts[1];
    const valid = await crypto.subtle.verify(
      "RSASSA-PKCS1-v1_5",
      publicKey,
      decodeBase64Url(parts[2]),
      new TextEncoder().encode(signedContent)
    );
    return valid;
  } catch {
    return false;
  }
}

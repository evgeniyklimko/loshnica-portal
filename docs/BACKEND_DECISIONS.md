# Backend decisions and deployment boundaries

Updated: 27 December 2026. This note supplements docs/TECHNICAL_SPEC.md.

## Decision

## Mobile app target (approved 28 December 2026)

The portal is planned to evolve into dedicated iOS and Android applications. The website remains an independent web client; mobile apps must reuse the same D1/KV-backed Pages Functions backend, user identities, permissions and business rules. Do not create a second application backend or duplicate business logic.

The preliminary client approach is Capacitor with a bundled mobile UI, not a thin remote-website WebView. Confirm the choice with a working prototype and current App Store / Google Play requirements before investing in a full app build. Keep the frontend responsive and touch-first. Gradually establish a stable versioned API contract under `/api/v1/` while preserving existing `/api/*` routes during migration.

Mobile Telegram OIDC must use the system browser and a verified app/universal link return. Exchange a short-lived one-time handoff code for an app session; store app tokens in iOS Keychain / Android Keystore. Never ship Telegram client secrets or Cloudflare secrets in the app. Plan for opt-in APNs/FCM push, deep links, native share, camera/photo picker and offline read-only caching of public content. Never cache authenticated or moderation responses in a public service worker.

The detailed scope, acceptance criteria and staged roadmap live in [docs/TECHNICAL_SPEC.md](./TECHNICAL_SPEC.md), section 4. These are approved requirements and future work, not claims that native apps or PWA features already exist.

Keep the existing Eleventy + Cloudflare Pages site. Add Pages Functions for server-side routes, D1 for structured application data, and Workers KV for user photographs. Do not migrate the project to Workers or another CMS.

### Authentication

Use Telegram Login with the current OpenID Connect flow as the preferred sign-in method:
- Request only the basic identity needed to create an account.
- Do not request the user's phone number by default.
- Let the user choose a display name and one badge: Житель / Дачник / Водитель / Гость.
- Validate the OIDC response on the server, including signature, issuer, audience, expiry, state and nonce.
- Store only Telegram subject, optional username, chosen display name, badge, and account status.
- Store only hashed session tokens in D1; use Secure, HttpOnly, SameSite cookies.
- Keep the Client Secret in Cloudflare Secrets, never in the browser or repository.

Telegram requires a bot and registered Allowed URLs in @BotFather. For the current Preview branch, register the origin https://feature-community-submission.loshnica.pages.dev and callback https://feature-community-submission.loshnica.pages.dev/api/auth/telegram/callback. For Production, register https://loshnica.pages.dev and https://loshnica.pages.dev/api/auth/telegram/callback. The bot's Login Widget and Allowed URLs must be configured. Production and Preview must each have TELEGRAM_CLIENT_ID and the matching encrypted TELEGRAM_CLIENT_SECRET configured in their respective Pages environments. Do not mark login as ready until GET /api/health reports auth_ready=true and /api/auth/me returns 401 for a signed-out visitor (not 503 with login_configured=false). Never paste the secret into chat or commit it to Git. Do not paste the secret into chat or commit it to Git. Keep Telegram's default RS256 signing algorithm. Do not request phone-number scope unless the owner later explicitly chooses it.

Official docs: https://core.telegram.org/bots/telegram-login

## Cloudflare resources created

Two D1 databases were created under the account's free D1 allowance:

| Purpose | Database | ID |
|---|---|---|
| Preview / test | loshnica-portal-preview | dee98903-c7f1-47b8-be5c-2866a2205260 |
| Production (empty until release) | loshnica-portal | 9dea213d-587f-4b47-9da5-546aea642601 |

Both databases were created in Cloudflare's EEUR region. The production database received the three application schema migrations on 28 December 2026. It contains no user rows, login sessions, OIDC transactions, submissions or photos.

The schema migrations are in migrations/0001_community_submissions.sql, migrations/0002_telegram_auth_transactions.sql and migrations/0003_submission_controls.sql. All three are applied to Preview and Production. Together they cover:
- users and Telegram identities;
- hashed login sessions;
- short-lived state, nonce and PKCE verifier storage for the OIDC callback;
- user submissions with moderation states;
- private photo object metadata;
- moderation event history.

All three migrations have been applied to both databases. Production schema was verified through sqlite_master and PRAGMA table_info; no user rows, login sessions, OIDC transactions or photos exist.

The Pages Wrangler config uses separate D1 bindings:
- local/default and Preview: loshnica-portal-preview;
- Production: loshnica-portal.

The health endpoint is GET /api/health. It reveals only readiness flags and a table count, never identifiers or user data. Telegram OIDC routes are implemented at GET /api/auth/telegram/start, GET /api/auth/telegram/callback, GET /api/auth/me and POST /api/auth/logout. They use Authorization Code + PKCE, a short-lived server-side state/nonce transaction, server-side RS256/JWKS validation and hashed session tokens. They require TELEGRAM_CLIENT_ID and TELEGRAM_CLIENT_SECRET in Pages Preview and Production. Production has these values; Preview still needs the matching Client ID and encrypted Client Secret, so Preview login has not been tested end-to-end.

## Photo storage: Workers KV

R2 is deliberately not used. User photographs are stored in separate private Workers KV namespaces: Preview `loshnica-uploads-preview` (ID `7996b454193c48c3b9b32e56ed94b015`) and Production `loshnica-uploads` (ID `1f2fc562ace74535a1aa154f38d2f442`). Each is bound as `UPLOADS` only in its matching Pages environment through `wrangler.jsonc`.

Workers KV is available on Cloudflare Workers Free. Current published allowance: 1 GB stored per namespace, 1,000 writes/deletes per day, 100,000 reads per day, and a 25 MiB maximum value. The form continues to limit each photo to 8 MiB and each submission to five photos. Exceeding a free allowance causes operations to fail rather than silently switching to a paid tier. KV is eventually consistent across locations, so a newly uploaded photo may take time to appear at a different edge location; the application uses unique object keys and does not rely on overwriting an existing key.

D1 stores photo metadata and object keys. KV stores the sanitized image bytes. The namespace is not exposed publicly. Pending photos are returned only by the authenticated moderator endpoint after checking the submission status; the public photo endpoint serves bytes only when the submission is published and the author account is active. EXIF/XMP/IPTC metadata is removed before storage.

Official docs:
- https://developers.cloudflare.com/kv/platform/limits/
- https://developers.cloudflare.com/kv/platform/pricing/
- https://developers.cloudflare.com/pages/functions/bindings/

## Abuse protection and request limits

A managed Turnstile widget is configured for the Preview and Production domains. Its public sitekey is in wrangler.jsonc. Each Pages environment must also have its matching encrypted TURNSTILE_SECRET_KEY configured; verify turnstile_ready=true at GET /api/health before accepting submissions. Server-side Siteverify validation checks success, hostname and action. The submission API also applies a per-user rate limit and honeypot. Do not trust client-side validation alone.

Official docs:
- https://developers.cloudflare.com/turnstile/plans/
- https://developers.cloudflare.com/turnstile/

Cloudflare's published D1 Workers Free allowance is 5 million rows read per day, 100,000 rows written per day, and 5 GB total account storage, with a 500 MB maximum per database. Pages Functions requests count toward the Workers Free request quota. Monitor usage before enabling a public launch.

Official docs:
- https://developers.cloudflare.com/d1/platform/pricing/
- https://developers.cloudflare.com/d1/platform/limits/
- https://developers.cloudflare.com/pages/functions/pricing/

## What is not enabled yet

- R2 is intentionally not used. Dedicated private Workers KV namespaces are provisioned and bound in Preview and Production.
- Telegram OIDC credentials are present in Production but still need to be added to Preview. The bot's Allowed URLs must include both Preview and Production origins and callback URLs.
- The submission POST endpoint is enabled in Production when the private Workers KV binding, Telegram credentials and Turnstile secret are present.
- The moderation queue is at /moderation/; admin API requires ADMIN_TELEGRAM_SUBJECT, which must be set after the owner completes Telegram login.
- Public approved materials are served through /community/ and the /api/community endpoint; private photos are served only after publication.
- No user data has been collected and no user material is published automatically.
- Comments and rides remain future stages.

The /submit/ form is wired to authentication, Turnstile and multipart photo submission. Production Telegram OIDC credentials and Turnstile secret are configured. The moderation queue still requires ADMIN_TELEGRAM_SUBJECT to be set after the owner completes Telegram login and confirms their identity. Preview Telegram OIDC credentials remain a separate pending setup. JPEG, PNG and WebP files are validated and stripped of metadata server-side; HEIC is converted to JPEG in the browser when supported.

## Release boundary

The owner explicitly instructed applying this implementation to the new production Pages site. Preview and Production remain isolated, each with its own D1 database and KV namespace. Production has schema, Telegram OIDC credentials, Turnstile secret and storage binding configured. `ADMIN_TELEGRAM_SUBJECT` must be set only after the owner signs in through Telegram and confirms the account. No user material is published automatically.

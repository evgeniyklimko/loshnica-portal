# Backend decisions and deployment boundaries

Updated: 30 December 2026. This note supplements docs/TECHNICAL_SPEC.md.

## Current operational status — 30 December 2026

This dated status supersedes earlier deployment snapshots and future-stage notes below. Historical decisions remain useful, but do not use their old deployment status as the current state.

### Production and Sandbox
- Production is deployed from `main` at commit `438fcd2a3e32e6bf2d9a0dc6ad4a6ce9934aad69` (verified 30 December 2026); PR #82 completed the integrated site promotion. PR #83 supplied the first visual foundation. PR #84 was closed without merging. PR #51's design-monitoring documentation was merged.
- The permanent Sandbox is branch `sandbox/integration`. It may contain unpromoted follow-up fixes and documentation; continue all new development only on this branch and keep it aligned with `main` before each promotion. Cloudflare Pages Preview is restricted to this single branch; do not create feature-branch or temporary Preview deployments.
- Production and Sandbox retain separate D1 databases and private KV upload namespaces. Never copy Preview test records into Production.
- Production Pages environment has the required Telegram, Turnstile and owner-identity configuration keys. Secret values must never be copied into Git, chat, logs or Baserow. Configuration presence is not proof of a successful owner login; complete a real Telegram OIDC sign-in before claiming the owner panel is verified.

### Current application features
- Production includes the responsive home dashboard, portal search, illustrated weather/temperature in the compact header, colorful navigation, illustrated section heroes, history, people, directory, notifications and personal account pages.
- Ride mode selection, community submissions and moderation are implemented.
- User-submitted jobs are available to ordinary users and the owner; public listings expire after three calendar months from publication.
- The honorary-resident moderation role is awarded after five published community submissions. Moderators may review other participants' submissions and rides; self-moderation is blocked. Service-listing moderation remains owner-only.
- The services directory, public API and owner moderation tools are deployed. Production D1 migration `0017_services_directory.sql` is applied (recorded in `d1_migrations` as id 14); `services`, `service_rate_limits` and `service_moderation_events` exist in Production.

### Data protection and verification
- Read-only Production D1 count check after migration: 2 users, 3 active sessions, 0 submissions and 0 services. No Preview test records were copied. These are a point-in-time count, not a promise that future user data remains unchanged.
- A pre-migration D1 export completed, but a durable retained copy and restore-to-scratch rehearsal were not verified. Do not run further Production exports, restores or migrations without an owner-approved maintenance window and an explicit backup/restore plan.
- The Preview-only `ALLOW_PREVIEW_TEST_SUBMISSIONS` bypass is restricted in code to the exact permanent host `sandbox-integration.loshnica.pages.dev`; temporary branch previews must never bypass Turnstile.
- GitHub CI and Cloudflare deployments passed for the Production integration and the follow-up Sandbox hardening. The real owner Telegram login, Turnstile submission flow, service/ride moderation flow and final iPad/iPhone visual acceptance still require end-to-end verification by the owner.

No content is automatically posted to Telegram. Never set an editorial material to «Одобрено».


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

Telegram requires a bot and registered Allowed URLs in @BotFather. For the permanent Sandbox, register the origin https://sandbox-integration.loshnica.pages.dev and callback https://sandbox-integration.loshnica.pages.dev/api/auth/telegram/callback. For Production, register https://loshnica.pages.dev and https://loshnica.pages.dev/api/auth/telegram/callback. Cloudflare Pages Preview deployments are restricted to the single branch sandbox/integration; do not register temporary deployment-ID or feature-branch URLs. The bot's Login Widget and Allowed URLs must be configured. Sandbox and Production require separate TELEGRAM_CLIENT_ID and encrypted TELEGRAM_CLIENT_SECRET values in their respective Pages environments. Do not mark login as ready until GET /api/health reports auth_ready=true and /api/auth/me returns 401 for a signed-out visitor (not 503 with login_configured=false). Never paste secrets into chat or commit them to Git. Keep Telegram's default RS256 signing algorithm. Do not request phone-number scope unless the owner later explicitly chooses it.

Official docs: https://core.telegram.org/bots/telegram-login

## Cloudflare resources created

Two D1 databases were created under the account's free D1 allowance:

| Purpose | Database | ID |
|---|---|---|
| Preview / test | loshnica-portal-preview | dee98903-c7f1-47b8-be5c-2866a2205260 |
| Production (active; contains existing records) | loshnica-portal | 9dea213d-587f-4b47-9da5-546aea642601 |

Both databases were created in Cloudflare's EEUR region. Production is an active database and must not be treated as empty or reset. Aggregate read-only snapshot on 30 December 2026: Production has 2 users, 3 auth sessions, 0 OIDC transactions, 0 submissions, 0 comments and 0 rides. Preview has 2 users, 3 auth sessions, 0 OIDC transactions, 9 submissions, 3 comments and 3 rides. These are counts only, can change over time, and do not authorize copying or deleting records. Preview additionally contains the new services tables; Production does not yet contain those tables.

The schema migrations are in migrations/0001_community_submissions.sql, migrations/0002_telegram_auth_transactions.sql and migrations/0003_submission_controls.sql. All three are applied to Preview and Production. Together they cover:
- users and Telegram identities;
- hashed login sessions;
- short-lived state, nonce and PKCE verifier storage for the OIDC callback;
- user submissions with moderation states;
- private photo object metadata;
- moderation event history.

All three initial schema migrations were applied to both databases. Current Production and Preview tables were rechecked through sqlite_master on 30 December 2026. Production contains existing user and session records; preserve them. Any new schema migration must first be tested on Sandbox D1 and must not be applied to Production until backup, restore validation and release checks are complete.

The Pages Wrangler config uses separate D1 bindings:
- local/default and Preview: loshnica-portal-preview;
- Production: loshnica-portal.

The health endpoint is GET /api/health. It reveals only readiness flags and a table count, never identifiers or user data. Telegram OIDC routes are implemented at GET /api/auth/telegram/start, GET /api/auth/telegram/callback, GET /api/auth/me and POST /api/auth/logout. They use Authorization Code + PKCE, a short-lived server-side state/nonce transaction, server-side RS256/JWKS validation and hashed session tokens. Both environments require separate TELEGRAM_CLIENT_ID and TELEGRAM_CLIENT_SECRET values. Cloudflare masks secret values in API responses, so an empty returned value does not prove a secret is absent. Confirm readiness through /api/health and real E2E login on the permanent Sandbox before release; do not claim login is ready from configuration metadata alone.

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
- Telegram OIDC credentials must be configured separately for Sandbox and Production. Secret values are masked by Cloudflare; verify each environment through /api/health and real E2E login. The bot's Allowed URLs must include the permanent Sandbox and Production origins and callback URLs.
- The submission POST endpoint is enabled in Production when the private Workers KV binding, Telegram credentials and Turnstile secret are present.
- The moderation queue is at /moderation/; admin API requires ADMIN_TELEGRAM_SUBJECT, which must be set after the owner completes Telegram login.
- Public approved materials are served through /community/ and the /api/community endpoint; private photos are served only after publication.
- Production and Sandbox already contain user/application records; do not treat either database as empty. No user material is published automatically.
- Reader comments with pre-moderation and the «Попутчики» service (requests, private conversations and agreement flow) are implemented in the current code and present on the Production branch. The full two-account acceptance scenario in `docs/RIDES_ACCEPTANCE_TEST.md` and final iPad/iPhone visual checks remain open; do not describe these features as future-stage work.

The /submit/ form is wired to authentication, Turnstile and multipart photo submission. Cloudflare API responses redact secret values, so current TELEGRAM_CLIENT_SECRET and TURNSTILE_SECRET_KEY presence/correctness cannot be inferred from configuration output. Verify auth_ready and turnstile_ready via /api/health separately on Sandbox and Production; complete real E2E tests on Sandbox first. The moderation queue requires ADMIN_TELEGRAM_SUBJECT to be set only after the owner completes Telegram login and confirms their identity. JPEG, PNG and WebP files are validated and stripped of metadata server-side; HEIC is converted to JPEG in the browser when supported.

## Release boundary

The owner explicitly instructed applying approved achievements to the existing Production Pages site only after Sandbox acceptance. The two permanent environments are Production (`main`, https://loshnica.pages.dev) and Sandbox (`sandbox/integration`, https://sandbox-integration.loshnica.pages.dev). They remain isolated, each with its own D1 database and KV namespace. Production already contains user and session records; preserve them. Secret values are masked and readiness must be verified through health checks and E2E tests, not inferred from configuration output. `ADMIN_TELEGRAM_SUBJECT` must be set only after the owner signs in through Telegram and confirms the account. No user material is published automatically.

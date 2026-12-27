# Backend decisions and deployment boundaries

Updated: 27 December 2026. This note supplements docs/TECHNICAL_SPEC.md.

## Decision

Keep the existing Eleventy + Cloudflare Pages site. Add Pages Functions for server-side routes, D1 for structured application data, and R2 for user photographs. Do not migrate the project to Workers or another CMS.

### Authentication

Use Telegram Login with the current OpenID Connect flow as the preferred sign-in method:
- Request only the basic identity needed to create an account.
- Do not request the user's phone number by default.
- Let the user choose a display name and one badge: Житель / Дачник / Водитель / Гость.
- Validate the OIDC response on the server, including signature, issuer, audience, expiry, state and nonce.
- Store only Telegram subject, optional username, chosen display name, badge, and account status.
- Store only hashed session tokens in D1; use Secure, HttpOnly, SameSite cookies.
- Keep the Client Secret in Cloudflare Secrets, never in the browser or repository.

Telegram requires a bot and registered Allowed URLs in @BotFather. For the current Preview branch, register the origin https://feature-community-submission.loshnica.pages.dev and callback https://feature-community-submission.loshnica.pages.dev/api/auth/telegram/callback. For Production, register https://loshnica.pages.dev and https://loshnica.pages.dev/api/auth/telegram/callback. The owner must configure the bot's Login Widget, add TELEGRAM_CLIENT_ID as a Pages variable and TELEGRAM_CLIENT_SECRET as an encrypted Pages secret in both Preview and Production. Do not paste the secret into chat or commit it to Git. Keep Telegram's default RS256 signing algorithm. Do not request phone-number scope unless the owner later explicitly chooses it.

Official docs: https://core.telegram.org/bots/telegram-login

## Cloudflare resources created

Two D1 databases were created under the account's free D1 allowance:

| Purpose | Database | ID |
|---|---|---|
| Preview / test | loshnica-portal-preview | dee98903-c7f1-47b8-be5c-2866a2205260 |
| Production (empty until release) | loshnica-portal | 9dea213d-587f-4b47-9da5-546aea642601 |

Both databases were created in Cloudflare's EEUR region. The production database has not received the application schema or any user data.

The schema migrations are in migrations/0001_community_submissions.sql, migrations/0002_telegram_auth_transactions.sql and migrations/0003_submission_controls.sql. All three are applied to Preview only. Together they cover:
- users and Telegram identities;
- hashed login sessions;
- short-lived state, nonce and PKCE verifier storage for the OIDC callback;
- user submissions with moderation states;
- private photo object metadata;
- moderation event history.

All three migrations have been applied and verified only in the Preview database. No user rows, login sessions, OIDC transactions or photos exist.

The Pages Wrangler config uses separate D1 bindings:
- local/default and Preview: loshnica-portal-preview;
- Production: loshnica-portal.

The health endpoint is GET /api/health. It reveals only readiness flags and a table count, never identifiers or user data. Telegram OIDC routes are implemented at GET /api/auth/telegram/start, GET /api/auth/telegram/callback, GET /api/auth/me and POST /api/auth/logout. They use Authorization Code + PKCE, a short-lived server-side state/nonce transaction, server-side RS256/JWKS validation and hashed session tokens. They require TELEGRAM_CLIENT_ID and TELEGRAM_CLIENT_SECRET in Pages Preview and Production. These credentials have not yet been configured, so login has not been tested end-to-end.

## R2 status

R2 is not yet enabled for this account. The Cloudflare API reports that R2 must first be enabled through the Dashboard. No bucket or paid subscription has been created.

R2 is required before accepting photo uploads. Once enabled, create a private bucket for user uploads; do not make the bucket public. Store original photos under random object keys, remove EXIF metadata, create safe derivatives, and only expose images after manual publication.

Official docs: https://developers.cloudflare.com/r2/pricing/

The published free allowance for R2 Standard is 10 GB-month storage, 1 million Class A requests and 10 million Class B requests per month, with free egress. Cloudflare announced a Standard storage price change for new pay-as-you-go subscriptions beginning 1 January 2027; usage above the free allowance is billable.

## Abuse protection and request limits

A managed Turnstile widget has already been created for the Preview and Production domains. Its public sitekey is in wrangler.jsonc; its secret is stored as a Cloudflare Pages secret in both environments and is not committed to Git. Server-side Siteverify validation checks success, hostname and action. The submission API also applies a per-user rate limit and honeypot. Do not trust client-side validation alone.

Official docs:
- https://developers.cloudflare.com/turnstile/plans/
- https://developers.cloudflare.com/turnstile/

Cloudflare's published D1 Workers Free allowance is 5 million rows read per day, 100,000 rows written per day, and 5 GB total account storage, with a 500 MB maximum per database. Pages Functions requests count toward the Workers Free request quota. Monitor usage before enabling a public launch.

Official docs:
- https://developers.cloudflare.com/d1/platform/pricing/
- https://developers.cloudflare.com/d1/platform/limits/
- https://developers.cloudflare.com/pages/functions/pricing/

## What is not enabled yet

- R2 is not enabled for this account, so no private upload bucket or R2 binding exists yet.
- Telegram OIDC Client ID/Secret are not configured. The owner must configure the bot's Allowed URLs and add the credentials to Cloudflare Pages.
- The submission POST endpoint is implemented but intentionally returns a not-ready response until the private R2 binding is added.
- The moderation queue is at /moderation/; admin API requires ADMIN_TELEGRAM_SUBJECT, which must be set after the owner completes Telegram login.
- Public approved materials are served through /community/ and the /api/community endpoint; private photos are served only after publication.
- No user data has been collected and no user material is published automatically.
- Comments and rides remain future stages.

The /submit/ form is wired to authentication, Turnstile and multipart photo submission, but it cannot accept submissions until Telegram credentials and R2 are configured. JPEG, PNG and WebP files are validated and stripped of metadata server-side; HEIC is converted to JPEG in the browser when supported.

## Release boundary

This work is in a draft pull request. Production main and the live site have not been changed. Keep Preview and Production databases separate. Do not merge the PR until the owner has reviewed the preview and the remaining R2/authentication setup is ready.

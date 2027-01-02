import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = path => readFile(new URL(path, import.meta.url), "utf8");
const [page, layout, queueApi, actionApi, originHelper, authStart, authCallback, account, authMe, communityApi, submissionsApi, workflow, adminUsersApi, adminUsersAction, adminSubmissionsAction, moderatorQueueApi, moderatorActionApi, moderatorHelper, honoraryMigration] = await Promise.all([
  read("../src/owner.njk"),
  read("../src/_includes/layout.njk"),
  read("../functions/api/admin/jobs.js"),
  read("../functions/api/admin/jobs/[id].js"),
  read("../functions/_lib/public-origin.js"),
  read("../functions/api/auth/telegram/start.js"),
  read("../functions/api/auth/telegram/callback.js"),
  read("../src/account.njk"),
  read("../functions/api/auth/me.js"),
  read("../functions/api/community.js"),
  read("../functions/api/submissions.js"),
  read("../.github/workflows/build.yml"),
  read("../functions/api/admin/users.js"),
  read("../functions/api/admin/users/[id].js"),
  read("../functions/api/admin/submissions/[id].js"),
  read("../functions/api/moderator/submissions.js"),
  read("../functions/api/moderator/submissions/[id].js"),
  read("../functions/_lib/community-moderator.js"),
  read("../migrations/0004_honorary_resident_roles.sql")
]);

const includes = (source, fragment, message) => {
  assert.ok(source.includes(fragment), message || `Missing expected code: ${fragment}`);
};

// Owner interface: access is hidden until the API confirms the session and role.
for (const fragment of [
  'permalink: /owner/index.html',
  'id="owner-admin-state"',
  'id="owner-jobs-panel" hidden',
  'id="owner-add-form" hidden',
  'data-filter="all"',
  'data-filter="pending"',
  'data-filter="active"',
  'data-filter="expired"',
  'data-filter="archived"',
  'dataset.action = "save"',
  'dataset.action = "publish"',
  'dataset.action = "reject"',
  'dataset.action = "renew"',
  'dataset.action = "archive"',
  'Вернуть в публикацию',
  'fetch("/api/admin/jobs"',
  'fetch("/api/admin/jobs/"',
  'credentials: "same-origin"',
  'window.confirm(',
  'panel.hidden = true;',
  'addForm.hidden = true;',
  'items = [];',
  'Данные панели скрыты. Проверьте соединение и обновите страницу.',
  'textContent'
]) includes(page, fragment, `Owner panel is missing: ${fragment}`);
assert.doesNotMatch(page, /\.innerHTML\s*=/, "Owner panel must not inject user content through innerHTML");

// The Production release action belongs in More and is visible only to the authenticated site owner.
includes(layout, 'id="owner-save-nav-link" hidden');
includes(layout, 'fetch("/api/auth/me"');
includes(layout, 'ownerSaveLink.hidden=false;');
includes(layout, 'fetch("/api/auth/me"');
includes(layout, "ownerData.user?.site_admin!==true");
includes(layout, 'href="/owner/release/"');
includes(layout, 'location.origin==="https://sandbox-integration.loshnica.pages.dev"');
assert.ok(!page.includes('href="/owner/release/'), "Keep the release action in the authenticated More menu only.");

// Queue API: active authenticated owner only; only job/service submissions are returned.
for (const fragment of [
  'if (!env.DB || !env.ADMIN_TELEGRAM_SUBJECT)',
  'authentication_required',
  'admin.telegram_sub !== env.ADMIN_TELEGRAM_SUBJECT',
  "s.category = 'Работа или услуга'",
  "LIMIT 200",
  "'+3 months', 'floor'",
  'items.filter(item => ["pending", "needs_info"]',
  'items.filter(item => item.status === "published" && !item.expired)'
]) includes(queueApi, fragment);

// Mutation API: same-origin, owner session, allowlisted states, guarded transitions and audit trail.
for (const fragment of [
  'request.headers.get("origin") !== requestOrigin',
  'const admin = await getSessionUser(request, env)',
  'admin.telegram_sub !== env.ADMIN_TELEGRAM_SUBJECT',
  'const ALLOWED_STATUSES = new Set(["published", "archived", "rejected"])',
  'invalid_status_transition',
  'WHERE id = ? AND category = \'Работа или услуга\'',
  'env.DB.batch(statements)',
  'INSERT INTO moderation_events',
  'INSERT INTO notifications',
  '.bind('
]) includes(actionApi, fragment);
assert.doesNotMatch(actionApi, /DELETE\s+FROM/i, "Owner actions must preserve history, not delete records");

// Preview auth must use the active branch origin; Production remains pinned to PUBLIC_ORIGIN.
includes(originHelper, 'env.CF_PAGES_BRANCH && env.CF_PAGES_BRANCH !== "main"');
includes(originHelper, 'env.CF_PAGES_BRANCH === "sandbox/integration"');
includes(originHelper, 'configuredOrigin.origin !== "https://sandbox-integration.loshnica.pages.dev"');
includes(originHelper, 'const requestUrl = new URL(request.url);');
includes(originHelper, 'requestUrl.protocol !== "https:"');
includes(originHelper, 'requestUrl.hostname.endsWith(".loshnica.pages.dev")');
includes(originHelper, 'return requestUrl.origin;');
includes(originHelper, 'const configuredOrigin = new URL(env.PUBLIC_ORIGIN);');
includes(originHelper, 'configuredOrigin.protocol !== "https:"');
includes(originHelper, 'return configuredOrigin.origin;');
includes(authStart, 'getPublicOrigin(request, env)');
includes(authStart, 'if (requestUrl.origin !== publicOrigin)');
includes(authStart, 'new URL(requestUrl.pathname + requestUrl.search, publicOrigin)');
includes(authCallback, 'getPublicOrigin(request, env)');
includes(authCallback, 'url.origin !== publicOrigin');
includes(authCallback, '"location": publicOrigin + "/submit/?login=ok"');
includes(account, 'if (user.site_admin)');
includes(account, 'ownerLink.href = "/owner/"')
includes(authMe, 'getPublicOrigin(request, env)');
includes(authMe, 'request.headers.get("origin") !== publicOrigin');
includes(submissionsApi, 'getPublicOrigin(request, env)');
includes(submissionsApi, 'request.headers.get("origin") !== publicOrigin');
includes(submissionsApi, 'new URL(publicOrigin).hostname');
includes(submissionsApi, '"Работа или услуга"');

includes(communityApi, "datetime(COALESCE(s.published_at, s.updated_at), '+3 months', 'floor') > datetime('now')");
assert.equal(communityApi.split("datetime(COALESCE(s.published_at, s.updated_at), '+3 months', 'floor') > datetime('now')").length - 1, 2, "Public jobs feed must apply the same three-calendar-month expiry in both query modes.");


// Keep this focused check in the required CI path before the static-site build.
includes(workflow, 'node scripts/check-owner-panel.mjs');
console.log("Owner panel checks passed: hidden-by-default UI, owner-only APIs, same-origin mutations, status guards, audit/notifications, matching three-month expiry and Preview OIDC origin.");

for (const endpoint of [adminUsersAction, adminSubmissionsAction, moderatorActionApi]) {
  includes(endpoint, 'import { isSameOrigin } from "../../../_lib/rides.js";');
  includes(endpoint, "if (!isSameOrigin(request))");
  assert.doesNotMatch(endpoint, /request\.headers\.get\("origin"\) !== env\.PUBLIC_ORIGIN/, "Preview mutations must not compare against the stale project-wide origin");
}
includes(adminUsersApi, "honorary_resident_awarded_at");
includes(adminUsersApi, "community_moderator_revoked_at");
includes(moderatorQueueApi, "getCommunityModerator");
includes(moderatorHelper, "profile.honorary_resident_awarded_at");
includes(moderatorHelper, "profile.community_moderator_revoked_at");
includes(moderatorActionApi, "cannot_moderate_own_material");
includes(moderatorActionApi, ">= 5");
includes(honoraryMigration, ">= 5");

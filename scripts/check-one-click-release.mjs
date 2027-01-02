import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = path => readFile(new URL(path, import.meta.url), "utf8");
const [endpoint, pending, status, complete, oidc, callback, page, layout, workflow, migration, activeIndexMigration, buildInfo, packageJson, releaseDoc] = await Promise.all([
  read("../functions/api/owner/release.js"),
  read("../functions/api/owner/release/pending.js"),
  read("../functions/api/owner/release/status.js"),
  read("../functions/api/owner/release/complete.js"),
  read("../functions/_lib/github-actions-oidc.js"),
  read("./owner-release-callback.mjs"),
  read("../src/owner-release.njk"),
  read("../src/_includes/layout.njk"),
  read("../.github/workflows/promote-production.yml"),
  read("../migrations/0018_owner_release_requests.sql"),
  read("../migrations/0019_owner_release_single_active.sql"),
  read("./write-build-info.mjs"),
  read("../package.json"),
  read("../docs/ONE_CLICK_RELEASE_SETUP.md")
]);

const includes = (source, fragment, message) => {
  assert.ok(source.includes(fragment), message || `Missing expected release protection: ${fragment}`);
};

includes(endpoint, "if (!isSameOrigin(request))");
includes(endpoint, "getSessionUser(request, env)");
includes(endpoint, "admin.telegram_sub !== env.ADMIN_TELEGRAM_SUBJECT");
includes(endpoint, 'new URL(request.url).origin !== SANDBOX_ORIGIN');
includes(endpoint, 'env.PUBLIC_ORIGIN !== SANDBOX_ORIGIN');
includes(endpoint, "INSERT INTO owner_release_requests");
includes(endpoint, "WHERE NOT EXISTS");
includes(endpoint, "sandbox_changed_before_start");
includes(endpoint, "WHERE id = ? AND status = 'queued' AND source_sha = ?");
includes(endpoint, 'active.status === "queued" && active.source_sha !== sourceSha');
includes(endpoint, "workflow_stale");
includes(endpoint, "datetime(");
assert.doesNotMatch(endpoint, /GITHUB_RELEASE_TOKEN|Authorization.*Bearer/i, "The website must not store or use a GitHub PAT.");

includes(pending, "const pendingRequest = await env.DB.prepare(");
includes(pending, "SELECT id, source_sha, created_at");
includes(pending, "WHERE status = 'queued'");
assert.doesNotMatch(pending, /const request\s*=/, "The queue endpoint must not redeclare the request parameter.");
assert.doesNotMatch(pending, /display_name|telegram_sub|email|phone/i, "The public poll endpoint must expose no user identity.");

includes(status, "getSessionUser(request, env)");
includes(status, "admin.telegram_sub !== env.ADMIN_TELEGRAM_SUBJECT");
includes(status, "owner_release_requests");

includes(complete, "verifyGitHubActionsOidc(request)");
includes(complete, "status IN ('queued', 'running')");
includes(oidc, 'claims.iss !== ISSUER');
includes(oidc, 'claims.repository !== REPOSITORY');
includes(oidc, 'claims.workflow_ref !== WORKFLOW_REF');
includes(oidc, 'claims.event_name !== "schedule"');
includes(oidc, 'crypto.subtle.verify');

includes(callback, "ACTIONS_ID_TOKEN_REQUEST_URL");
includes(callback, "ACTIONS_ID_TOKEN_REQUEST_TOKEN");
includes(callback, "/api/owner/release/complete");

includes(page, 'id="release-start"');
includes(page, 'fetch("/api/owner/release"');
includes(page, 'fetch("/api/owner/release/status"');
assert.doesNotMatch(page, /release_not_configured|GITHUB_RELEASE_TOKEN/, "The owner page must not refer to the removed PAT setup.");

includes(layout, 'id="owner-save-nav-link" hidden');
includes(layout, 'fetch("/api/auth/me"');
includes(layout, 'ownerSaveLink.hidden=false;');
includes(layout, 'fetch("/api/auth/me"');
includes(layout, "ownerData.user?.site_admin!==true");
includes(page, 'fetch("/api/auth/me"');
includes(page, "ownerData.user?.site_admin !== true");
includes(layout, 'if(ownerSaveLink && location.origin==="https://sandbox-integration.loshnica.pages.dev")');

includes(workflow, 'cron: "2-59/5 * * * *"');
includes(workflow, "run: npm install");
const prChecksPosition = workflow.indexOf('gh pr checks "$pr_url" --watch --interval 5');
const mergePosition = workflow.indexOf('gh api -X PUT "repos/$GITHUB_REPOSITORY/pulls/$pr_number/merge"');
assert.ok(prChecksPosition >= 0 && mergePosition > prChecksPosition, "Save must wait for the promotion PR checks before merging.");
assert.doesNotMatch(workflow, /run: npm ci/, "The Save workflow must not use npm ci without a committed lockfile.");
includes(workflow, "id-token: write");
includes(workflow, "GH_TOKEN: ${{ github.token }}");
includes(workflow, "scripts/owner-release-callback.mjs");
includes(workflow, "steps.delta.outputs.has_changes == 'true'");
includes(workflow, "git ls-remote origin refs/heads/sandbox/integration");
includes(workflow, 'pulls/$pr_number/merge" -f sha="$CHECKED_SHA"');
includes(workflow, "Wait for the exact Production Pages deployment");
includes(workflow, "build-info.json?expected=$production_sha");
includes(buildInfo, 'writeFile("_site/build-info.json"');
includes(buildInfo, "CF_PAGES_COMMIT_SHA");
includes(packageJson, "node scripts/write-build-info.mjs");
includes(releaseDoc, "не нужен Personal Access Token");
assert.doesNotMatch(releaseDoc, /Создай токен|Добавь зашифрованный Secret|GITHUB_RELEASE_TOKEN.*секрет/i, "Save documentation must not instruct the owner to configure a PAT.");
assert.doesNotMatch(workflow, /GITHUB_RELEASE_TOKEN|workflow_dispatch:/, "The scheduled workflow must not depend on a stored PAT or a button-to-GitHub dispatch.");
includes(migration, "CREATE TABLE IF NOT EXISTS owner_release_requests");
includes(activeIndexMigration, "CREATE UNIQUE INDEX");
includes(activeIndexMigration, "ON owner_release_requests ((1))");
includes(activeIndexMigration, "WHERE status IN ('queued', 'running')");

console.log("Owner Save checks passed: Sandbox-only owner request, race-safe queue, public minimal poll, GitHub OIDC callback, scheduled Actions runner, exact SHA checks, and no manually configured PAT.");

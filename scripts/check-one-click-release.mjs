import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = path => readFile(new URL(path, import.meta.url), "utf8");
const [endpoint, page, workflow] = await Promise.all([
  read("../functions/api/owner/release.js"),
  read("../src/owner-release.njk"),
  read("../.github/workflows/promote-production.yml")
]);

for (const fragment of [
  'if (!isSameOrigin(request))',
  'getSessionUser(request, env)',
  'admin.telegram_sub !== env.ADMIN_TELEGRAM_SUBJECT',
  'env.GITHUB_RELEASE_TOKEN',
  '"Content-Type": "application/json"',
  'actions/workflows/${WORKFLOW}/dispatches',
  'body: JSON.stringify({ ref: "main" })',
  'response.status !== 204'
]) assert.ok(endpoint.includes(fragment), `Missing release API protection or dispatch: ${fragment}`);

for (const fragment of [
  'id="release-start"',
  'fetch("/api/owner/release"',
  'method: "POST"',
  'credentials: "same-origin"',
  'release_not_configured'
]) assert.ok(page.includes(fragment), `Missing one-click release UI behavior: ${fragment}`);

assert.ok(workflow.includes("workflow_dispatch:"), "Release workflow must be manually dispatchable by the owner endpoint.");
assert.ok(workflow.includes("SOURCE_BRANCH: sandbox/integration"), "Workflow must only promote the unified Sandbox branch.");
assert.ok(!workflow.includes("inputs:"), "One-click release must not require GitHub form inputs.");
assert.ok(!workflow.includes("CONFIRMATION:"), "One-click release must not require a second confirmation phrase.");
assert.ok(workflow.includes("git rev-list --count refs/remotes/origin/main..HEAD"), "Release must safely skip when the Sandbox is already applied.");
assert.ok(workflow.includes("git rev-list --count refs/remotes/origin/main..HEAD"), "Release must detect whether Sandbox changes remain.");
assert.ok(workflow.includes("if: steps.delta.outputs.has_changes == 'true'"), "Merge must be skipped when Sandbox is already applied.");
assert.ok(workflow.includes("fetch-depth: 0"), "Release must fetch full history before comparing Sandbox with main.");
assert.ok(workflow.includes("gh pr merge"), "Workflow must merge only after its checks pass.");
console.log("One-click release checks passed: owner-only same-origin dispatch, fixed Sandbox source, no second GitHub form, guarded CI and merge.");

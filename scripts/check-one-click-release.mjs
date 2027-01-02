import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const workflow = await readFile(new URL("../.github/workflows/promote-production.yml", import.meta.url), "utf8");
const endpoint = await readFile(new URL("../functions/api/owner/release.js", import.meta.url), "utf8");

const includes = (source, fragment) => assert.ok(source.includes(fragment), "Missing bootstrap requirement: " + fragment);
includes(workflow, 'cron: "2-59/5 * * * *"');
includes(workflow, "id-token: write");
includes(workflow, "GH_TOKEN: ${{ github.token }}");
includes(workflow, "/api/owner/release/pending");
includes(workflow, "scripts/owner-release-callback.mjs");
includes(workflow, "node scripts/check-production-build.mjs");
includes(workflow, "build-info.json?expected=$production_sha");
assert.doesNotMatch(workflow, /GITHUB_RELEASE_TOKEN|workflow_dispatch:/);
includes(endpoint, "getSessionUser(request, env)");
includes(endpoint, "admin.telegram_sub !== env.ADMIN_TELEGRAM_SUBJECT");
includes(endpoint, "isSameOrigin(request)");

console.log("Save scheduler bootstrap checks passed. Sandbox-specific queue and OIDC checks run against the exact Sandbox snapshot by the scheduled runner.");

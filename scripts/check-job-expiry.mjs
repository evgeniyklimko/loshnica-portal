import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = path => readFile(new URL(path, import.meta.url), "utf8");
const [community, ownerQueue] = await Promise.all([
  read("../functions/api/community.js"),
  read("../functions/api/admin/jobs.js")
]);

const publicExpiryRule = "datetime(COALESCE(s.published_at, s.updated_at), '+3 months', 'floor') > datetime('now')";
const ownerExpiryRule = "datetime(COALESCE(s.published_at, s.updated_at), '+3 months', 'floor')";
assert.equal(
  community.split(publicExpiryRule).length - 1,
  2,
  "Both public community-feed query paths must apply the exact three-calendar-month expiry rule."
);
assert.ok(
  !community.includes("datetime('now', '-3 months')"),
  "Subtracting three months from now is not equivalent at month ends and can hide or retain listings early."
);
assert.ok(ownerQueue.includes(ownerExpiryRule + " AS expires_at"), "Owner panel must display the same expiry boundary.");
assert.ok(ownerQueue.includes(ownerExpiryRule + " <= datetime('now')"), "Owner panel must mark listings expired at the same boundary.");
console.log("Job expiry checks passed: public feed and owner panel share one three-calendar-month cutoff.");

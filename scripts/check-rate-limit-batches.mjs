import fs from "node:fs";
import assert from "node:assert/strict";

const rides = fs.readFileSync("functions/api/rides.js", "utf8");
const submissions = fs.readFileSync("functions/api/submissions.js", "utf8");

assert.match(rides, /await env\.DB\.batch\(\[/, "Ride rate-limit reservation and ride creation must use one atomic D1 batch.");
assert.match(rides, /DELETE FROM ride_rate_limits WHERE created_at < datetime\('now', '-24 hours'\)/, "Expired ride rate-limit rows must be cleaned in the same batch.");
assert.match(rides, /SELECT CASE WHEN changes\(\) = 1 THEN 1 ELSE abs\(-9223372036854775808\) END/, "A failed ride rate-limit reservation must abort the batch.");
assert.match(rides, /includes\("integer overflow"\)/, "A rejected ride reservation must return the rate-limit response.");

assert.match(submissions, /const limit = await env\.DB\.batch\(\[/, "Submission rate-limit cleanup and reservation must use one atomic D1 batch.");
assert.match(submissions, /DELETE FROM submission_rate_limits WHERE created_at < datetime\('now', '-24 hours'\)/, "Expired submission rate-limit rows must be cleaned in the same batch.");
assert.match(submissions, /limit\?\.\[1\]\?\.meta\?\.changes/, "A failed submission reservation must be rejected before storing uploads.");

console.log("Atomic rate-limit regression checks passed for rides and submissions.");

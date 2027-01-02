import fs from "node:fs";
import assert from "node:assert/strict";

const read = path => fs.readFileSync(path, "utf8");
const rides = read("functions/api/rides.js");
const rideLib = read("functions/_lib/rides.js");
const requests = read("functions/api/rides/requests.js");
const requestAction = read("functions/api/rides/requests/[id].js");
const conversations = read("functions/api/rides/conversations/[id].js");
const messages = read("functions/api/rides/conversations/[id]/messages.js");

const adminRideAction = read("functions/api/admin/rides/[id].js");
const moderatorRideAction = read("functions/api/moderator/rides/[id].js");


const checks = [
  ["public ride feed masks non-public contacts", /publicOnly\s*\?\s*"CASE WHEN r\.contact_public = 1 THEN r\.contact ELSE NULL END AS contact, "/.test(rideLib)],
  ["public feed uses the masked query", /rideSelectSql\(!mine\)/.test(rides)],
  ["private owner feed requires a session", /if \(mine\)\s*\{\s*const user = await getSessionUser\(request, env\);\s*if \(!user\) return json\(\{ error: "authentication_required" \}, 401\);/.test(rides)],
  ["ride creation enforces same-origin and authentication", /if \(!isSameOrigin\(request\)\)/.test(rides) && /const user = await getSessionUser\(request, env\);/.test(rides)],
  ["request inbox is authenticated", /const user = await getSessionUser\(request, env\);\s*if \(!user\) return json\(\{ error: "authentication_required" \}, 401\);/.test(requests)],
  ["request inbox scopes rows to requester or ride owner", /WHERE rr\.requester_id = \?/.test(requests) && /WHERE r\.author_id = \? AND rr\.requester_id <> \?/.test(requests)],
  ["request actions enforce same-origin and authentication", /if \(!isSameOrigin\(request\)\)/.test(requestAction) && /const user = await getSessionUser\(request, env\);/.test(requestAction)],
  ["only ride owner can accept or decline", /if \(row\.author_id !== user\.id\) return json\(\{ error: "not_found" \}, 404\);/.test(requestAction)],
  ["cancellation is limited to requester or ride owner", /if \(row\.requester_id !== user\.id && row\.author_id !== user\.id\)/.test(requestAction)],
  ["conversation updates require an authenticated participant", /AND \(c\.driver_id = \? OR c\.passenger_id = \?\)/.test(conversations)],
  ["confirmation rechecks available seats inside the update", /COALESCE\(\(SELECT SUM\(rr2\.requested_seats\)/.test(conversations) && /AND c2\.status = 'confirmed' AND c2\.id <> ride_conversations\.id/.test(conversations)],
  ["message history is limited to conversation participants", /SELECT id FROM ride_conversations WHERE id = \? AND \(driver_id = \? OR passenger_id = \?\)/.test(messages)],
  ["message sending enforces same-origin and authentication", /if \(!isSameOrigin\(request\)\)/.test(messages) && /const user = await getSessionUser\(request, env\);/.test(messages)],
  ["message sending is restricted to active or confirmed conversations", /c\.status IN \('active', 'confirmed'\)/.test(messages)]
];

for (const [label, passed] of checks) {
  assert.ok(passed, `Ride security regression: ${label}`);
  console.log(`PASS ${label}`);
}

assert.match(adminRideAction, /WHERE id = \\? AND status = \\?/, "Admin moderation must guard against stale status updates.");
assert.match(adminRideAction, /SELECT CASE WHEN changes\\(\\) = 1 THEN 1 ELSE abs\\(-9223372036854775808\\) END/, "A stale admin update must abort the whole moderation batch.");
assert.match(moderatorRideAction, /WHERE id = \\? AND status = \\?/, "Community moderation must guard against stale status updates.");
assert.match(moderatorRideAction, /SELECT CASE WHEN changes\\(\\) = 1 THEN 1 ELSE abs\\(-9223372036854775808\\) END/, "A stale community update must abort the whole moderation batch.");

console.log(`Ride security regression checks passed: ${checks.length}/${checks.length}`);

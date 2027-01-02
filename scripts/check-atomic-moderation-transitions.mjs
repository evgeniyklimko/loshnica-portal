import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = path => readFile(new URL("../" + path, import.meta.url), "utf8");
const guard = /SELECT CASE WHEN changes\(\) = 1 THEN 1 ELSE abs\(-9223372036854775808\) END/;

const commentAdmin = await read("functions/api/admin/comments/[id].js");
assert.match(commentAdmin, /WHERE id = \? AND status = 'pending'/);
assert.match(commentAdmin, guard);
assert.match(commentAdmin, /INSERT INTO comment_moderation_events[\s\S]*changes\(\) = 1/);

const jobsAdmin = await read("functions/api/admin/jobs/[id].js");
assert.match(jobsAdmin, /AND status = \?/);
assert.match(jobsAdmin, guard);

const usersAdmin = await read("functions/api/admin/users/[id].js");
assert.match(usersAdmin, /AND telegram_sub <> \?/);
assert.match(usersAdmin, /community_moderator_revoked_at IS \?/);
assert.match(usersAdmin, guard);
assert.match(usersAdmin, /INSERT INTO community_moderator_admin_events[\s\S]*WHERE changes\(\) = 1/);

const communityModerator = await read("functions/api/moderator/submissions/[id].js");
assert.match(communityModerator, /WHERE id = \? AND status = \?/);
assert.match(communityModerator, guard);
assert.match(communityModerator, /INSERT INTO notifications/);
assert.match(communityModerator, /submission_status/);

const comments = await read("functions/api/comments.js");
assert.match(comments, /env\.DB\.batch\(\[/);
assert.match(comments, /INSERT INTO comments[\s\S]*WHERE changes\(\) = 1/);

console.log("Atomic moderation and comment state-transition checks passed.");

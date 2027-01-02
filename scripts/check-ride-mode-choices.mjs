import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const page = await readFile(new URL("../src/rides.njk", import.meta.url), "utf8");
const api = await readFile(new URL("../functions/api/rides.js", import.meta.url), "utf8");
const communityModeration = await readFile(new URL("../src/rides-community-moderation.njk", import.meta.url), "utf8");
const moderation = await readFile(new URL("../src/rides-moderation.njk", import.meta.url), "utf8");
const reports = await readFile(new URL("../src/rides-reports.njk", import.meta.url), "utf8");

for (const mode of ["driver", "passenger"]) {
  assert.match(page, new RegExp(`<button class="ride-choice[^"]*" type="button" data-ride-mode="${mode}" aria-pressed="`));
}
assert.match(page, /aria-label="Выберите тип поездки"/);
assert.match(page, /select name="mode" class="ride-mode-value" aria-hidden="true" tabindex="-1" required/);
assert.match(page, /rideModeSelect\.value = mode/);
assert.match(page, /choice\.setAttribute\('aria-pressed', String\(selected\)\)/);
assert.match(page, /rideSeatsLabel\.textContent = isDriver \? 'Свободных мест в машине' : 'Количество пассажиров'/);
assert.match(page, /const scrollToElement = \(element, block = 'start'\) => element\.scrollIntoView/);
assert.match(page, /scrollToElement\(rideFormPanel, 'start'\)/);
assert.match(page, /prefers-reduced-motion: reduce/);
assert.match(page, /if \(chatReturnFocus\?\.isConnected\) chatReturnFocus\.focus/);
assert.match(page, /form\.reset\(\);\s*updateRideFormLabels\(\)/);
assert.match(api, /env\.DB\.batch\(\[/, "Ride rate-limit reservation and ride insert must be atomic.");
assert.match(api, /DELETE FROM ride_rate_limits/);
assert.match(api, /SELECT CASE WHEN changes\(\) = 1 THEN 1 ELSE abs\(-9223372036854775808\) END/);
assert.match(api, /error: "rate_limit"/);
for (const page of [communityModeration, moderation, reports]) {
  assert.match(page, /tabindex="-1"/);
  assert.match(page, /actionButtons/);
  assert.match(page, /nextCard\?\.querySelector\('button\[data-status\]'\)\?\.focus/);
}

console.log("Ride mode choice checks passed: both accessible buttons select the correct form mode, update pressed state and seat labels, and guide users to the form.");

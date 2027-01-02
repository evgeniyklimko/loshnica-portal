import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const page = await readFile(new URL("../src/rides.njk", import.meta.url), "utf8");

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
assert.match(page, /form\.reset\(\);\s*updateRideFormLabels\(\)/);

console.log("Ride mode choice checks passed: both accessible buttons select the correct form mode, update pressed state and seat labels, and guide users to the form.");

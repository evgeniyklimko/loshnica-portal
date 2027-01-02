import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const page = await readFile(new URL("../src/moderator.njk", import.meta.url), "utf8");
assert.ok(page.includes('role="status" tabindex="-1"'), "moderation status must be focusable");
assert.ok(page.includes("const actionButtons = card.querySelectorAll('button[data-action]');"), "all card actions must be collected");
assert.ok(page.includes("actionButtons.forEach(actionButton => { actionButton.disabled = true; });"), "prevent duplicate moderation submissions");
assert.ok(page.includes("nextCard?.querySelector('button[data-action]')?.focus();"), "move focus to the next item after moderation");
assert.ok(page.includes("state.focus();"), "focus the status message when the queue becomes empty");
assert.ok(page.includes("actionButtons.forEach(actionButton => { actionButton.disabled = false; });"), "restore all actions after a failed request");
console.log("Community moderation keyboard and duplicate-action checks passed.");

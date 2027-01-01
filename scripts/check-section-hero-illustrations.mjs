import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const sections = [
  ["history", "history-illustration.svg"],
  ["news", "news-illustration.svg"],
  ["announcements", "announcements-illustration.svg"],
  ["jobs", "jobs-illustration.svg"],
];
for (const [section, asset] of sections) {
  const page = await readFile(new URL(`../src/${section}.njk`, import.meta.url), "utf8");
  if (section === "history") {
    assert.ok(page.includes(`/assets/${asset}`) || page.includes('class="history-hero-stamp"'), "history hero must include its illustration or styled chronology stamp");
  } else {
    assert.ok(page.includes(`/assets/${asset}`), `${section} hero must use its illustration`);
  }
  const svg = await readFile(new URL(`../assets/${asset}`, import.meta.url), "utf8");
  assert.match(svg, /<svg[\s>]/i, `${asset} must be a real SVG`);
}
const sw = await readFile(new URL("../src/sw.js", import.meta.url), "utf8");
for (const [, asset] of sections) assert.ok(sw.includes(`/assets/${asset}`), `Service Worker must precache ${asset}`);
assert.match(sw, /const CACHE_PREFIX = "loshnica-public-"/);
assert.match(sw, /const CACHE_NAME = CACHE_PREFIX \+ "v\d+"/);
const css = await readFile(new URL("../assets/site.css", import.meta.url), "utf8");
assert.equal((css.match(/{/g) || []).length, (css.match(/}/g) || []).length, "CSS braces must be balanced");
assert.ok(!css.split("\n").some(line => /^\s*\+/.test(line)), "CSS must not contain accidental diff-marker lines");
console.log("Section hero illustration checks passed.");

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const map = JSON.parse(fs.readFileSync("src/_data/historyImages.json", "utf8"));
const template = fs.readFileSync("src/history.njk", "utf8");
assert.ok(template.includes("historyImages[item.page.fileSlug]"), "History template must resolve the local illustration by article slug.");
assert.ok(template.includes("data-fallback-src"), "Remote images must have a local illustration fallback.");

const values = Object.values(map);
assert.equal(values.length, 57, "Expected 57 article-to-illustration mappings.");
assert.equal(new Set(values).size, values.length, "A local illustration must not be assigned to multiple history cards.");

for (const filename of values) {
  assert.match(filename, /^[a-z0-9-]+\.svg$/, "Image mapping values must be safe SVG file names.");
  const asset = path.join("assets", "history", filename);
  assert.ok(fs.existsSync(asset), `Missing historical illustration: ${asset}`);
}

const postsDir = "src/posts";
if (fs.existsSync(postsDir)) {
  const files = fs.readdirSync(postsDir).filter(name => name.endsWith(".md"));
  const historySlugs = files.filter(name => {
    const content = fs.readFileSync(path.join(postsDir, name), "utf8");
    const frontmatter = content.split("---")[1] || "";
    return /^category:\s*["']?История["']?\s*$/m.test(frontmatter);
  }).map(name => name.replace(/\.md$/, ""));
  const missing = historySlugs.filter(slug => !map[slug]);
  const stale = Object.keys(map).filter(slug => !historySlugs.includes(slug));
  assert.deepEqual(missing, [], "Every history article must have a local illustration mapping.");
  assert.deepEqual(stale, [], "Every mapped illustration must point to an existing history article.");
  console.log(`History image mapping passed: ${historySlugs.length} historical articles have local illustrations.`);
} else {
  console.log(`History image asset checks passed: ${values.length} illustrations mapped; article source files are not part of this release slice.`);
}

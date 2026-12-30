import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = path => readFile(new URL("../" + path, import.meta.url), "utf8");
const [eleventy, home, search, searchIndex, layout, css, community] = await Promise.all([
  read(".eleventy.js"), read("src/index.njk"), read("src/search.njk"),
  read("src/search-index.njk"), read("src/_includes/layout.njk"),
  read("assets/site.css"), read("functions/api/community.js")
]);
assert.ok(eleventy.includes('addCollection("searchable"'), "Searchable collection is required");
assert.ok(eleventy.includes('addCollection("latestPosts"'), "Homepage latest-posts collection is required");
assert.ok(eleventy.includes('addCollection("newsPosts"'), "News must have its own collection");
assert.ok(eleventy.includes('addCollection("directory"'), "Directory collection is required");
assert.ok(home.includes("dashboard-welcome") && home.includes("kpi-grid"), "Dashboard homepage is required");
assert.ok(home.includes("collections.latestPosts"), "Homepage latest posts are required");
assert.ok(search.includes("/search-index.json"), "Search page must load the static index");
assert.ok(search.includes('fetch("/api/community"'), "Search must include published community submissions");
assert.ok(!search.includes("/api/services"), "Production search must not call the unreleased services API");
assert.ok(searchIndex.includes("collections.searchable"), "Search index must be generated from the collection");
assert.ok(layout.includes('href="/search/"'), "Search must be reachable from the site layout");
assert.ok(community.includes("s.status = 'published'"), "Community search must only use published items");
assert.ok(css.includes(".dashboard-welcome") && css.includes(".search-page-form"), "Dashboard and search styles are required");
assert.equal((css.match(/{/g) || []).length, (css.match(/}/g) || []).length, "CSS braces must be balanced");
console.log("Production dashboard and search checks passed.");

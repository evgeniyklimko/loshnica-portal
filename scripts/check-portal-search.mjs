import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = path => readFile(new URL("../" + path, import.meta.url), "utf8");
const [eleventy, news, search, searchIndex, layout, sw, css] = await Promise.all([
  read(".eleventy.js"), read("src/news.njk"), read("src/search.njk"),
  read("src/search-index.njk"), read("src/_includes/layout.njk"),
  read("src/sw.js"), read("assets/site.css")
]);
assert.ok(eleventy.includes('addCollection("searchable"'), "Searchable collection is required");
assert.ok(eleventy.includes('addCollection("newsPosts"'), "News must have its own collection");
assert.ok(eleventy.includes('addFilter("json"'), "JSON output filter is required");
assert.ok(news.includes("collections.newsPosts"), "News page must use its dedicated collection");
assert.ok(search.includes("/search-index.json"), "Search page must load the static index");
assert.ok(search.includes('fetch("/api/community"'), "Search must include published community submissions");
assert.ok(!search.includes("/api/services"), "Production search must not call the not-yet-released services API");
assert.ok(searchIndex.includes("collections.searchable"), "Search index must be generated from the collection");
assert.ok(layout.includes('href="/search/"'), "Search must be reachable from the footer");
assert.ok(!layout.includes("data-weather-icon"), "Header remains temperature-only");
assert.ok(sw.includes('"/search/"') && sw.includes('"/search-index.json"'), "Service Worker must precache search page and index");
assert.ok(css.includes(".search-page-form") && css.includes(".search-result-card"), "Search styles must be present");
console.log("Production search and news index checks passed.");

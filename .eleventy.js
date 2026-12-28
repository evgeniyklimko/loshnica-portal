module.exports = function (eleventyConfig) {
  eleventyConfig.addPassthroughCopy({ "assets": "assets" });
  eleventyConfig.addPassthroughCopy({ "admin": "admin" });
  eleventyConfig.addPassthroughCopy("robots.txt");
  eleventyConfig.addPassthroughCopy({ "src/sw.js": "sw.js" });
  eleventyConfig.addPassthroughCopy({ "src/manifest.webmanifest": "manifest.webmanifest" });
  eleventyConfig.addCollection("posts", api =>
    api.getFilteredByGlob("src/posts/*.md").sort((a,b) => b.date - a.date)
  );
  eleventyConfig.addCollection("announcements", api =>
    api.getFilteredByGlob("src/announcements/*.md").sort((a,b) => b.date - a.date)
  );
  eleventyConfig.addCollection("jobs", api =>
    api.getFilteredByGlob("src/jobs/*.md").sort((a,b) => b.date - a.date)
  );
  eleventyConfig.addCollection("directory", api =>
    api.getFilteredByGlob("src/directory/*.md").sort((a,b) => (a.data.title || "").localeCompare(b.data.title || "", "ru"))
  );
  return { dir: { input: "src", includes: "_includes", output: "_site" }, markdownTemplateEngine: "njk", htmlTemplateEngine: "njk" };
};
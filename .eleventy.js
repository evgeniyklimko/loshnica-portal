module.exports = function (eleventyConfig) {
  eleventyConfig.addPassthroughCopy({ "assets": "assets" });
  eleventyConfig.addPassthroughCopy({ "admin": "admin" });
  eleventyConfig.addPassthroughCopy("robots.txt");
  eleventyConfig.addCollection("posts", api =>
    api.getFilteredByGlob("src/posts/*.md").sort((a,b) => b.date - a.date)
  );
  return { dir: { input: "src", includes: "_includes", output: "_site" }, markdownTemplateEngine: "njk", htmlTemplateEngine: "njk" };
};
const isProductionBuild = process.env.CF_PAGES_BRANCH === "main";
const isPreviewDemo = item => isProductionBuild && String(item.page?.fileSlug || "").startsWith("demo-");

module.exports = function (eleventyConfig) {
  eleventyConfig.addGlobalData("isProductionBuild", isProductionBuild);
  eleventyConfig.addFilter("date", (value, format = "dd.LL.yyyy", timeZone = "Europe/Minsk") => {
    if (value === undefined || value === null || value === "") return "";
    const date = value instanceof Date ? value : new Date(value);
    if (Number.isNaN(date.getTime())) return String(value);
    const parts = Object.fromEntries(new Intl.DateTimeFormat("ru-RU", {
      timeZone,
      day: "2-digit",
      month: "2-digit",
      year: "numeric"
    }).formatToParts(date).map(part => [part.type, part.value]));
    if (format === "dd.LL.yyyy") return parts.day + "." + parts.month + "." + parts.year;
    return new Intl.DateTimeFormat("ru-RU", { timeZone, dateStyle: "short" }).format(date);
  });
  eleventyConfig.addPassthroughCopy({ "assets": "assets" });
  eleventyConfig.addPassthroughCopy({ "admin": "admin" });
  eleventyConfig.addPassthroughCopy("robots.txt");
  eleventyConfig.addPassthroughCopy({ "src/sw.js": "sw.js" });
  eleventyConfig.addPassthroughCopy({ "src/manifest.webmanifest": "manifest.webmanifest" });
  eleventyConfig.addCollection("posts", api =>
    api.getFilteredByGlob("src/posts/*.md").filter(item => !isPreviewDemo(item)).sort((a,b) => b.date - a.date)
  );
  eleventyConfig.addCollection("newsPosts", api =>
    api.getFilteredByGlob("src/posts/*.md").filter(item => !isPreviewDemo(item)).filter(item => item.data.category === "Новости").sort((a,b) => b.date - a.date)
  );
  eleventyConfig.addCollection("historyPosts", api =>
    api.getFilteredByGlob("src/posts/*.md").filter(item => !isPreviewDemo(item)).filter(item => item.data.category === "История").sort((a,b) => b.date - a.date)
  );
  eleventyConfig.addCollection("peoplePosts", api =>
    api.getFilteredByGlob("src/posts/*.md").filter(item => !isPreviewDemo(item)).filter(item => item.data.category === "Люди и истории").sort((a,b) => b.date - a.date)
  );
  eleventyConfig.addCollection("announcements", api =>
    api.getFilteredByGlob("src/announcements/*.md").filter(item => !isPreviewDemo(item)).sort((a,b) => b.date - a.date)
  );
  eleventyConfig.addCollection("jobs", api =>
    api.getFilteredByGlob("src/jobs/*.md").filter(item => !isPreviewDemo(item)).sort((a,b) => b.date - a.date)
  );
  eleventyConfig.addCollection("directory", api =>
    api.getFilteredByGlob("src/directory/*.md").filter(item => !isPreviewDemo(item)).sort((a,b) => (a.data.title || "").localeCompare(b.data.title || "", "ru"))
  );
  return { dir: { input: "src", includes: "_includes", output: "_site" }, markdownTemplateEngine: "njk", htmlTemplateEngine: "njk" };
};
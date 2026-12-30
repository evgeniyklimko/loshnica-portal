const isProductionBuild = process.env.CF_PAGES_BRANCH === "main";
const isDemoItem = item => isProductionBuild && String(item.page?.fileSlug || "").startsWith("demo-");

module.exports = function (eleventyConfig) {
  eleventyConfig.addGlobalData("isProductionBuild", isProductionBuild);
  eleventyConfig.addFilter("year", (value, timeZone = "Europe/Minsk") => {
    if (value === undefined || value === null || value === "") return "";
    const date = value instanceof Date ? value : new Date(value);
    if (Number.isNaN(date.getTime())) return "";
    return new Intl.DateTimeFormat("ru-RU", { timeZone, year: "numeric" }).format(date);
  });

  eleventyConfig.addFilter("date", (value, format = "dd.LL.yyyy", timeZone = "Europe/Minsk") => {
    if (value === undefined || value === null || value === "") return "";
    const date = value instanceof Date ? value : new Date(value);
    if (Number.isNaN(date.getTime())) return "";
    const options = format === "dd.LL.yyyy"
      ? { timeZone, day: "2-digit", month: "2-digit", year: "numeric" }
      : { timeZone };
    return new Intl.DateTimeFormat("ru-RU", options).format(date);
  });
  eleventyConfig.addFilter("date", (value, format = "dd.LL.yyyy", timeZone = "Europe/Minsk") => {
    if (value === undefined || value === null || value === "") return "";
    const date = value instanceof Date ? value : new Date(value);
    if (Number.isNaN(date.getTime())) return "";
    if (format === "dd.LL.yyyy") {
      const parts = new Intl.DateTimeFormat("en-GB", {
        timeZone,
        day: "2-digit",
        month: "2-digit",
        year: "numeric"
      }).formatToParts(date);
      const part = type => parts.find(item => item.type === type)?.value || "";
      return `${part("day")}.${part("month")}.${part("year")}`;
    }
    return new Intl.DateTimeFormat("ru-RU", { timeZone, dateStyle: "medium" }).format(date);
  });
  eleventyConfig.addPassthroughCopy({ "assets": "assets" });
  eleventyConfig.addPassthroughCopy({ "admin": "admin" });
  eleventyConfig.addPassthroughCopy("robots.txt");
  eleventyConfig.addPassthroughCopy({ "src/sw.js": "sw.js" });
  eleventyConfig.addPassthroughCopy({ "src/manifest.webmanifest": "manifest.webmanifest" });
  eleventyConfig.addCollection("posts", api =>
    api.getFilteredByGlob("src/posts/*.md").filter(item => !isDemoItem(item)).sort((a,b) => b.date - a.date)
  );
  eleventyConfig.addCollection("historyPosts", api =>
    api.getFilteredByGlob("src/posts/*.md").filter(item => item.data.category === "История").filter(item => !isDemoItem(item)).sort((a,b) => b.date - a.date)
  );
  eleventyConfig.addCollection("peoplePosts", api =>
    api.getFilteredByGlob("src/posts/*.md")
      .filter(item => item.data.category === "Люди и истории")
      .filter(item => !isDemoItem(item))
      .filter(item => !String(item.data.title || "").trim().toLocaleUpperCase("ru-RU").startsWith("ТЕСТ"))
      .filter(item => !String(item.page.fileSlug || "").startsWith("demo-people-"))
      .sort((a,b) => b.date - a.date)
  );
  eleventyConfig.addCollection("announcements", api =>
    api.getFilteredByGlob("src/announcements/*.md").filter(item => !isDemoItem(item)).sort((a,b) => b.date - a.date)
  );
  eleventyConfig.addCollection("jobs", api =>
    api.getFilteredByGlob("src/jobs/*.md").filter(item => !isDemoItem(item)).sort((a,b) => b.date - a.date)
  );
  eleventyConfig.addCollection("directory", api =>
    api.getFilteredByGlob("src/directory/*.md").filter(item => !isDemoItem(item)).sort((a,b) => (a.data.title || "").localeCompare(b.data.title || "", "ru"))
  );
  return { dir: { input: "src", includes: "_includes", output: "_site" }, markdownTemplateEngine: "njk", htmlTemplateEngine: "njk" };
};
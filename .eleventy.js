const isProductionBuild = process.env.CF_PAGES_BRANCH === "main";
const isDemoItem = item => isProductionBuild && String(item.page?.fileSlug || "").startsWith("demo-");

module.exports = function (eleventyConfig) {
  eleventyConfig.addGlobalData("isProductionBuild", isProductionBuild);
  eleventyConfig.addFilter("json", value => JSON.stringify(value));
  eleventyConfig.addFilter("year", (value, timeZone = "Europe/Minsk") => {
    if (value === undefined || value === null || value === "") return "";
    const date = value instanceof Date ? value : new Date(value);
    if (Number.isNaN(date.getTime())) return "";
    return new Intl.DateTimeFormat("ru-RU", { timeZone, year: "numeric" }).format(date);
  });
  eleventyConfig.addFilter("date", (value, format = "dd.LL.yyyy", timeZone = "Europe/Minsk") => {
    if (value === undefined || value === null || value === "") return "";
    const date = value instanceof Date ? value : new Date(value);
    if (Number.isNaN(date.getTime())) return String(value);
    const parts = Object.fromEntries(new Intl.DateTimeFormat("ru-RU", {
      timeZone, day: "2-digit", month: "2-digit", year: "numeric"
    }).formatToParts(date).map(part => [part.type, part.value]));
    if (format === "dd.LL.yyyy") return parts.day + "." + parts.month + "." + parts.year;
    return new Intl.DateTimeFormat("ru-RU", { timeZone, dateStyle: "short" }).format(date);
  });
  if (isProductionBuild) eleventyConfig.ignores.add("src/**/demo-*.md");
  eleventyConfig.addPassthroughCopy({ "assets": "assets" });
  eleventyConfig.addPassthroughCopy({ "admin": "admin" });
  eleventyConfig.addPassthroughCopy("robots.txt");
  eleventyConfig.addPassthroughCopy({ "src/sw.js": "sw.js" });
  eleventyConfig.addPassthroughCopy({ "src/manifest.webmanifest": "manifest.webmanifest" });

  eleventyConfig.addCollection("searchable", api => api.getAll()
    .filter(item => item.data && item.data.title && item.url && item.url !== "/search/")
    .filter(item => !item.data.eleventyExcludeFromCollections)
    .filter(item => !isDemoItem(item))
    .filter(item => !(item.data.category === "Люди и истории" && String(item.data.title || "").trim().toLocaleUpperCase("ru-RU").startsWith("ТЕСТ")))
    .map(item => ({
      title: item.data.title,
      description: item.data.description || "",
      category: item.data.category || item.data.kind || "Материал",
      url: item.url,
      date: item.date instanceof Date ? item.date.toISOString() : ""
    }))
  );
  eleventyConfig.addCollection("latestPosts", api =>
    api.getFilteredByGlob("src/posts/*.md").filter(item => !isDemoItem(item)).sort((a,b) => b.date - a.date).slice(0, 4)
  );
  eleventyConfig.addCollection("posts", api =>
    api.getFilteredByGlob("src/posts/*.md").filter(item => !isDemoItem(item)).sort((a,b) => b.date - a.date)
  );
  eleventyConfig.addCollection("newsPosts", api =>
    api.getFilteredByGlob("src/posts/*.md").filter(item => item.data.category === "Новости").filter(item => !isDemoItem(item)).sort((a,b) => b.date - a.date)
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

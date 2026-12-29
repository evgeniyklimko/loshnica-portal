module.exports = { eleventyComputed: { permalink: data => data.isProductionBuild && String(data.page.fileSlug || "").startsWith("demo-") ? false : undefined } };

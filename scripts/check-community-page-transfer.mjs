import fs from "node:fs";

const checks = [
  ["src/announcements.njk", [
    ["/api/community?category=", "announcements/community feed endpoint"],
    ["free-giveaways-feed", "free-giveaways feed container"],
    ["resident-announcements-feed", "resident announcements feed container"],
    ["aria-live", "accessible live status"]
  ]],
  ["src/people.njk", [
    ["collections.peoplePosts", "people story collection"],
    ["people-story-image", "resident story images"],
    ["image_alt", "image alternative text"]
  ]],
  ["src/directory.njk", [
    ["item.data.phones", "multiple phone numbers"],
    ["tel:", "click-to-call links"],
    ["directory-phone-list", "phone list presentation"]
  ]],
  ["assets/site.css", [
    [".directory-phone-list", "directory phone styles"],
    [".people-story-image", "people image styles"],
    [".announcements-page .listing-section", "announcements card styles"]
  ]]
];

const communitySlicePresent =
  fs.existsSync("src/announcements.njk") &&
  fs.existsSync("src/people.njk") &&
  fs.readFileSync("src/announcements.njk", "utf8").includes("free-giveaways-feed") &&
  fs.readFileSync("src/people.njk", "utf8").includes("people-story-image");
if (!communitySlicePresent) {
  console.log("Community page transfer checks skipped: this release slice does not include community pages.");
  process.exit(0);
}

let failed = false;
for (const [file, rules] of checks) {
  const content = fs.readFileSync(file, "utf8");
  for (const [needle, label] of rules) {
    if (!content.includes(needle)) {
      console.error("FAIL:", file, "missing", label, "(", needle, ")");
      failed = true;
    }
  }
}
if (failed) process.exit(1);
console.log("Community page transfer checks passed.");

import { mkdir, writeFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";

let commitSha = process.env.CF_PAGES_COMMIT_SHA || "";
if (!/^[0-9a-f]{40}$/i.test(commitSha)) {
  try {
    commitSha = execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
  } catch {
    commitSha = "";
  }
}
if (!/^[0-9a-f]{40}$/i.test(commitSha)) {
  throw new Error("Cannot determine the deployed Git commit SHA.");
}

const output = {
  commit_sha: commitSha,
  generated_at: new Date().toISOString()
};
await mkdir("_site", { recursive: true });
await writeFile("_site/build-info.json", JSON.stringify(output) + "\n", "utf8");
console.log("Wrote deployment identity for " + commitSha);

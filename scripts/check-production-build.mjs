import assert from "node:assert/strict";
import { readdir } from "node:fs/promises";
import path from "node:path";

async function walk(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const fullPath = path.join(directory, entry.name);
    if (entry.isDirectory()) files.push(...await walk(fullPath));
    else files.push(fullPath);
  }
  return files;
}

const outputDirectory = new URL("../_site", import.meta.url).pathname;
const files = await walk(outputDirectory);
const leaked = files.filter(file => path.basename(file).startsWith("demo-"));
assert.deepEqual(
  leaked.map(file => path.relative(outputDirectory, file)),
  [],
  "Production output must not contain demo pages or assets."
);
console.log("Production build check passed: no demo-* pages were generated.");

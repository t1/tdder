#!/usr/bin/env node
// Runner for per-skill evals (see skills/skill-craft/SKILL.md §3).
// Discovers test.mjs files in skills/<name>/ directories and runs them.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const skillsDir = path.join(root, "skills");

if (!fs.existsSync(skillsDir)) {
  console.log("No skills directory — no skill evals to run");
  process.exit(0);
}

// Find all directories under skills/ that contain a test.mjs file
const skillDirs = fs.readdirSync(skillsDir).filter(d => {
  const skillPath = path.join(skillsDir, d);
  if (!fs.statSync(skillPath).isDirectory()) return false;
  const testFile = path.join(skillPath, "test.mjs");
  return fs.existsSync(testFile);
});

let failures = 0;
for (const dir of skillDirs) {
  const testFile = path.join(skillsDir, dir, "test.mjs");
  console.log(`\nRunning skill evals: ${dir}...`);
  const { status, stderr, stdout } = spawnSync("node", [testFile], {
    cwd: root,
    encoding: "utf8",
  });
  if (stdout) console.log(stdout);
  if (stderr) console.error(stderr);
  if (status !== 0) {
    console.error(`FAIL: ${dir} evals failed (exit ${status})`);
    failures++;
  }
}

if (failures) {
  console.error(`\n${failures} skill eval suite(s) failed`);
  process.exit(1);
}
console.log(`\nAll ${skillDirs.length} skill eval suites passed`);

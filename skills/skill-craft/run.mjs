#!/usr/bin/env node
// Runner for per-skill evals (see skills/skill-craft/SKILL.md §3).
// Discovers test.mjs files in tests/skills/<name>/ directories and runs them.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const testsDir = path.join(root, "tests", "skills");

if (!fs.existsSync(testsDir)) {
  console.log("No tests/skills directory — no skill evals to run");
  process.exit(0);
}

// Find all directories under tests/skills/ that contain a test.mjs file
const testDirs = fs.readdirSync(testsDir).filter(d => {
  const testPath = path.join(testsDir, d);
  if (!fs.statSync(testPath).isDirectory()) return false;
  const testFile = path.join(testPath, "test.mjs");
  return fs.existsSync(testFile);
});

let failures = 0;

for (const dir of testDirs) {
  const testFile = path.join(testsDir, dir, "test.mjs");
  console.log(`\nRunning skill evals: ${dir}...`);
  const { status, stderr, stdout } = spawnSync("node", [testFile], {
    cwd: root,
    encoding: "utf8",
    timeout: 180000, // 3 minutes for tests with pi calls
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
console.log(`\nAll ${testDirs.length} skill eval suites passed`);

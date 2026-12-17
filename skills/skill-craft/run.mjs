#!/usr/bin/env node
// Runner for per-skill evals (see skills/skill-craft/SKILL.md §3).
// Discovers test.mjs files in skills/<name>/ directories and runs them.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const skillsDir = path.join(root, "skills");
const testsDir = path.join(root, "tests", "skills");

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

// Find all directories under tests/skills/ that contain a value-test.mjs file
const valueTestDirs = fs.existsSync(testsDir) ? fs.readdirSync(testsDir).filter(d => {
  const testPath = path.join(testsDir, d);
  if (!fs.statSync(testPath).isDirectory()) return false;
  const valueTestFile = path.join(testPath, "value-test.mjs");
  return fs.existsSync(valueTestFile);
}) : [];

let failures = 0;

// Run trigger tests (test.mjs in skills/)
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

// Run value tests (value-test.mjs in tests/skills/)
for (const dir of valueTestDirs) {
  const testFile = path.join(testsDir, dir, "value-test.mjs");
  console.log(`\nRunning value evals: ${dir}...`);
  const { status, stderr, stdout } = spawnSync("node", [testFile], {
    cwd: root,
    encoding: "utf8",
    timeout: 180000, // 3 minutes per value test (2 pi calls x ~1min each + buffer)
  });
  if (stdout) console.log(stdout);
  if (stderr) console.error(stderr);
  if (status !== 0) {
    console.error(`FAIL: ${dir} value evals failed (exit ${status})`);
    failures++;
  }
}

if (failures) {
  console.error(`\n${failures} skill eval suite(s) failed`);
  process.exit(1);
}
console.log(`\nAll ${skillDirs.length} skill eval suites and ${valueTestDirs.length} value test suites passed`);

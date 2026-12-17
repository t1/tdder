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
const skillTestDirs = fs.readdirSync(skillsDir).filter(d => {
  const skillPath = path.join(skillsDir, d);
  if (!fs.statSync(skillPath).isDirectory()) return false;
  const testFile = path.join(skillPath, "test.mjs");
  return fs.existsSync(testFile);
});

// Find all directories under tests/skills/ that contain a test.mjs file
const testTestDirs = fs.existsSync(testsDir) ? fs.readdirSync(testsDir).filter(d => {
  const testPath = path.join(testsDir, d);
  if (!fs.statSync(testPath).isDirectory()) return false;
  const testFile = path.join(testPath, "test.mjs");
  return fs.existsSync(testFile);
}) : [];

let failures = 0;

// Run tests from skills/ (legacy location)
for (const dir of skillTestDirs) {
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

// Run tests from tests/skills/ (new location - merged trigger + value tests)
for (const dir of testTestDirs) {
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
const totalTests = skillTestDirs.length + testTestDirs.length;
console.log(`\nAll ${totalTests} skill eval suites passed`);

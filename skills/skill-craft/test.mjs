#!/usr/bin/env node
// Evals for skills/skill-craft (see skills/skill-craft/SKILL.md §3).
// These are the *specific* checks for this skill; generic engine code is in shared.mjs.

import { assertStructuralSkill, runTriggerTest } from "./shared.mjs";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { setTimeout } from "node:timers/promises";

(async function main() {
// Resolve root from the location of THIS file (skills/skill-craft/test.mjs) -> skills/skill-craft -> skills -> repo root
const testDir = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(testDir, "..", "..");

// ---- §3a Structural tests --------------------------------------------------
// These are deterministic and must pass before any trigger/value evals.
console.log("Running skill-craft structural tests...");
assertStructuralSkill("skill-craft");
console.log("✓ skill-craft structural tests pass");

// ---- §3b Trigger evals -----------------------------------------------------
// Positive: should trigger
const shouldTrigger = [
  "create a new skill for my project",
  "write a skill definition",
  "improve a skill definition",
  "write a subagent prompt for my team",
  "write an agent prompt for my team",
  "add an eval for a skill I am writing",
  "test whether my skill triggers correctly",
  "check if my skill adds value",
  "check if my skill is just fluff",
  "prompt engineering for my agent skills and subagents",
];

// Negative: should NOT trigger
// Note: These must be phrases that won't match even with --no-skills --skill skill-craft
const shouldNotTrigger = [
  "use the tdd skill for this project",
  "review this Java code",
  "write a README file for the project",
  "start TDD for this feature",
  "do TDD on this class",
  "explain what TDD means in software development",
  "refactor this function using clean code principles",
];

// Run trigger tests via pi subprocess
// Note: These tests use pi subprocess calls which may have flakiness due to
// pi's internal caching. For most reliable results, run tests manually or
// with longer delays between calls.
console.log("\nRunning trigger evals via pi...");
const skillPath = path.join(root, "skills", "skill-craft");

// Check pi availability with a simple call
const piAvailable = runTriggerTest("test", skillPath) !== null;

if (piAvailable) {
  let positivePass = 0;
  let negativePass = 0;

  for (const utterance of shouldTrigger) {
    const skills = runTriggerTest(utterance, skillPath);
    await setTimeout(2000); // rate limit pi calls
    if (skills && skills.includes("skill-craft")) {
      positivePass++;
      console.log(`  ✓ "${utterance}" -> skill-craft loaded`);
    } else {
      console.log(`  ✗ "${utterance}" -> skill-craft NOT loaded (got: ${skills ? skills.join(", ") : "pi error"})`);
    }
  }

  for (const utterance of shouldNotTrigger) {
    const skills = runTriggerTest(utterance, skillPath);
    await setTimeout(2000); // rate limit pi calls
    if (!skills || !skills.includes("skill-craft")) {
      negativePass++;
      console.log(`  ✓ "${utterance}" -> skill-craft NOT loaded`);
    } else {
      console.log(`  ✗ "${utterance}" -> skill-craft loaded (false positive)`);
    }
  }

  if (positivePass !== shouldTrigger.length) {
    throw new Error(`Trigger recall: ${positivePass}/${shouldTrigger.length} (expected 100%)`);
  }
  if (negativePass !== shouldNotTrigger.length) {
    throw new Error(`False positives: ${shouldNotTrigger.length - negativePass} (expected 0)`);
  }
  console.log(`✓ Trigger evals pass (${positivePass}/${shouldTrigger.length} recall, ${negativePass}/${shouldNotTrigger.length} no false positives)`);
} else {
  // pi not available — just validate sets are non-empty
  if (shouldTrigger.length === 0) throw new Error("skill-craft: positive trigger set is empty");
  if (shouldNotTrigger.length === 0) throw new Error("skill-craft: negative trigger set is empty");
  console.log(`✓ skill-craft trigger eval sets defined (${shouldTrigger.length} positive, ${shouldNotTrigger.length} negative) [pi not available, skipped live tests]`);
}

// ---- §3c Value evals --------------------------------------------------------
// These require running the skill against a representative task with/without
// the skill loaded and comparing rubric scores — not yet automated here.
// For now we just assert the eval is described in the skill.
const skillText = fs.readFileSync(path.join(root, "skills", "skill-craft", "SKILL.md"), "utf8");
if (!skillText.includes("Value evals")) throw new Error("skill-craft: missing Value evals section");
console.log("✓ skill-craft value evals documented [manual A/B test required]");

console.log("\nAll skill-craft evals pass");
})();

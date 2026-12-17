#!/usr/bin/env node
// Evals for skill-craft (see skills/skill-craft/SKILL.md §3).
// Combines structural tests, trigger evals, and value evals in one file.

import { assertStructuralSkill, runTriggerTest } from "../../../skills/skill-craft/shared.mjs";
import { valueTest, assertValueTest } from "../../../skills/skill-craft/shared.mjs";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { setTimeout } from "node:timers/promises";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..");

(async function main() {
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
  console.log("\nRunning trigger evals via pi...");
  const skillsDir = path.join(root, "skills");

  // Check pi availability
  const piAvailable = runTriggerTest("test", skillsDir) !== null;

  if (piAvailable) {
    let positivePass = 0;
    let negativePass = 0;

    for (const utterance of shouldTrigger) {
      const skills = runTriggerTest(utterance, skillsDir);
      await setTimeout(2000); // rate limit pi calls
      if (skills && skills.includes("skill-craft")) {
        positivePass++;
        console.log(`  ✓ "${utterance}" -> skill-craft loaded`);
      } else {
        console.log(`  ✗ "${utterance}" -> skill-craft NOT loaded (got: ${skills ? skills.join(", ") : "pi error"})`);
      }
    }

    for (const utterance of shouldNotTrigger) {
      const skills = runTriggerTest(utterance, skillsDir);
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
  console.log("\nRunning value evals...");
  const result = await valueTest({
    skill: "skill-craft",
    task: (name) => `I need to create a skill for ${name}'s internal code review process. What are the best practices for designing this skill?`,
    rubric: [
      { pattern: /frontmatter.*name.*description/i, points: 1 },
      { pattern: /quoted.*trigger.*phrase|trigger.*phrase.*quoted/i, points: 1 },
      { pattern: /negative.*scope|not applicable/i, points: 1 },
      { pattern: /structural.*test|deterministic/i, points: 1 },
      { pattern: /trigger.*eval|recall.*false positive/i, points: 1 },
      { pattern: /value.*eval|fluff.*test|A\/B/i, points: 1 },
    ],
  });

  console.log(`Task: ${result.task}`);
  console.log(`With skill-craft: ${result.withScore}/${result.maxScore}`);
  console.log(`Without skill-craft: ${result.withoutScore}/${result.maxScore}`);
  
  assertValueTest(result);

  console.log("\nAll skill-craft evals pass");
})();

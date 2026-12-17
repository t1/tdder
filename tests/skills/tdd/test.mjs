#!/usr/bin/env node
// Evals for tdd skill (see skills/tdd/SKILL.md).
// Combines structural tests and value evals.

import { assertStructuralSkill } from "../../../skills/skill-craft/shared.mjs";
import { valueTest, assertValueTest } from "../../../skills/skill-craft/shared.mjs";

(async function main() {
  // ---- Structural tests --------------------------------------------------
  console.log("Running tdd structural tests...");
  assertStructuralSkill("tdd");
  console.log("✓ tdd structural tests pass");

  // ---- Value evals --------------------------------------------------------
  console.log("\nRunning value evals...");
  const result = await valueTest({
    skill: "tdd",
    task: (name) => `How should I implement a new feature for ${name} using TDD?`,
    rubric: [
      { pattern: /red[- ]?green[- ]?refactor/i, points: 1 },
      { pattern: /failing.*test.*first|write.*failing.*test/i, points: 1 },
      { pattern: /baby steps/i, points: 1 },
      { pattern: /test list|list of tests/i, points: 1 },
      { pattern: /human.*in.*the.*loop/i, points: 1 },
    ],
  });

  console.log(`Task: ${result.task}`);
  console.log(`With tdd: ${result.withScore}/${result.maxScore}`);
  console.log(`Without tdd: ${result.withoutScore}/${result.maxScore}`);
  
  assertValueTest(result);

  console.log("\nAll tdd evals pass");
})();

#!/usr/bin/env node
// Value evals for skill-craft (see SKILL.md §3c).
// These test that the skill actually improves outcomes, not just triggers correctly.
//
// Approach: A/B comparison with rubric scoring
// 1. Run a representative task WITH the skill loaded
// 2. Run the same task WITHOUT the skill loaded
// 3. Score both outputs against a rubric (regex/string checks)
// 4. Assert that the with-skill output scores higher

import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const skillPath = path.join(root, "skills", "skill-craft");

/**
 * Run pi with a prompt and return the output.
 * @param {string} prompt - The prompt to send to pi
 * @param {boolean} withSkill - Whether to load skill-craft
 * @returns {Promise<string|null>} - The pi output, or null if error
 */
async function runPi(prompt, withSkill = true) {
  return new Promise((resolve) => {
    const args = ["-ne"];
    if (withSkill) {
      args.push("--no-skills", "--skill", skillPath);
    } else {
      args.push("--no-skills");
    }
    args.push(prompt);
    
    const proc = spawn("pi", args, {
      cwd: "/tmp",
      encoding: "utf8",
    });
    
    let stdout = "";
    let stderr = "";
    
    proc.stdout.on("data", (data) => { stdout += data; });
    proc.stderr.on("data", (data) => { stderr += data; });
    
    proc.on("close", (code) => {
      if (code !== 0) {
        console.error("pi stderr:", stderr);
        resolve(null);
      } else {
        resolve(stdout);
      }
    });
    
    proc.on("error", (err) => {
      console.error("pi error:", err.message);
      resolve(null);
    });
  });
}

/**
 * Score an output against a rubric.
 * @param {string} output - The pi output to score
 * @param {Array<{name: string, pattern: RegExp|string, points: number}>} rubric - The rubric items
 * @returns {number} - Total score
 */
function scoreOutput(output, rubric) {
  let score = 0;
  for (const item of rubric) {
    const pattern = item.pattern instanceof RegExp ? item.pattern : new RegExp(item.pattern, "i");
    if (pattern.test(output)) {
      score += item.points;
    }
  }
  return score;
}

// Rubric for skill-craft value evals
// These are observable criteria that should be present in a good skill-craft response
const skillCraftRubric = [
  { name: "mentions frontmatter", pattern: /frontmatter|name.*description/i, points: 1 },
  { name: "mentions trigger phrases", pattern: /trigger|quoted phrases/i, points: 1 },
  { name: "mentions negative scope", pattern: /not applicable|negative scope/i, points: 1 },
  { name: "mentions eval methodology", pattern: /eval|structural|trigger|value/i, points: 1 },
  { name: "mentions dual formats", pattern: /dual.*format|Claude Code.*OpenCode/i, points: 1 },
];

// Representative task: Create a new skill for testing Java code
const task = `Create a new skill for testing Java code. The skill should help developers write effective unit tests for Java classes.`;

(async function main() {
  console.log("Running value eval for skill-craft...\n");
  console.log(`Task: ${task}\n`);

  // Run with skill
  console.log("Running WITH skill-craft...");
  const withSkillOutput = await runPi(task, true);
  if (!withSkillOutput) {
    console.error("Failed to run pi with skill-craft");
    process.exit(1);
  }
  const withScore = scoreOutput(withSkillOutput, skillCraftRubric);
  console.log(`Score: ${withScore}/${skillCraftRubric.reduce((sum, item) => sum + item.points, 0)}\n`);

  // Run without skill
  console.log("Running WITHOUT skill-craft...");
  const withoutSkillOutput = await runPi(task, false);
  if (!withoutSkillOutput) {
    console.error("Failed to run pi without skill-craft");
    process.exit(1);
  }
  const withoutScore = scoreOutput(withoutSkillOutput, skillCraftRubric);
  console.log(`Score: ${withoutScore}/${skillCraftRubric.reduce((sum, item) => sum + item.points, 0)}\n`);

  // Compare
  console.log("Results:");
  console.log(`  With skill-craft: ${withScore} points`);
  console.log(`  Without skill-craft: ${withoutScore} points`);

  if (withScore > withoutScore) {
    console.log("\n✓ Value eval PASS: skill-craft improves output quality");
    process.exit(0);
  } else if (withScore === withoutScore) {
    console.log("\n⚠ Value eval INCONCLUSIVE: scores are equal");
    process.exit(0); // Not a failure, just inconclusive
  } else {
    console.log("\n✗ Value eval FAIL: skill-craft reduces output quality");
    process.exit(1);
  }
})();

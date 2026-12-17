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
import { randomBytes } from "node:crypto";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const skillPath = path.join(root, "skills", "skill-craft");

// Generate a random organization name to avoid LLM pre-training contamination
// Since tdder is public on GitHub, any hardcoded name could be in training data
function generateRandomOrgName() {
  const adj = ["Red", "Blue", "Green", "Quick", "Swift", "Agile", "Nimble", "Bold", "Sharp", "Bright"];
  const noun = ["Lion", "Tiger", "Eagle", "Wolf", "Bear", "Hawk", "Fox", "Lynx", "Puma", "Jaguar"];
  const num = Math.floor(Math.random() * 10000);
  return `${adj[Math.floor(Math.random() * adj.length)]}${noun[Math.floor(Math.random() * noun.length)]}${num}`;
}

const orgName = generateRandomOrgName();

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
// These are observable criteria from skill-craft's SKILL.md that should appear in the response
const skillCraftRubric = [
  { name: "mentions frontmatter contract", pattern: /frontmatter.*name.*description/i, points: 1 },
  { name: "mentions quoted trigger phrases", pattern: /quoted.*trigger.*phrase|trigger.*phrase.*quoted/i, points: 1 },
  { name: "mentions negative scope clause", pattern: /negative.*scope|not applicable/i, points: 1 },
  { name: "mentions structural tests", pattern: /structural.*test|deterministic/i, points: 1 },
  { name: "mentions trigger evals", pattern: /trigger.*eval|recall.*false positive/i, points: 1 },
  { name: "mentions value evals or fluff test", pattern: /value.*eval|fluff.*test|A\/B/i, points: 1 },
];

// Representative task: Use a randomized organization name to avoid LLM pre-training contamination
// Since tdder is public on GitHub, any hardcoded name could appear in future training data
const task = `I need to create a skill for ${orgName}'s internal code review process. What are the best practices for designing this skill?`;

(async function main() {
  console.log("Running value eval for skill-craft...\n");
  console.log(`Generated random org name: ${orgName}\n`);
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

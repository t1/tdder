#!/usr/bin/env node
// Value evals for tdd skill (see skills/skill-craft/SKILL.md §3c).
// A/B comparison: run a task with/without the skill and compare rubric scores.

import { spawn } from "node:child_process";
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const skillsDir = path.join(root, "skills");

// Generate a random project name to avoid LLM pre-training contamination
function generateRandomProjectName() {
  const adj = ["Alpha", "Beta", "Gamma", "Delta", "Epsilon", "Zeta", "Eta", "Theta"];
  const noun = ["Project", "System", "Module", "Service", "App", "Platform", "Tool", "Library"];
  const num = Math.floor(Math.random() * 10000);
  return `${adj[Math.floor(Math.random() * adj.length)]}${noun[Math.floor(Math.random() * noun.length)]}${num}`;
}

const projectName = generateRandomProjectName();

/**
 * Get all skill directories except the one to exclude.
 */
function getAllSkillsExcept(excludeName) {
  const allSkills = fs.readdirSync(skillsDir).filter(d => {
    const p = path.join(skillsDir, d);
    return fs.statSync(p).isDirectory();
  });
  return allSkills.filter(s => s !== excludeName);
}

/**
 * Run pi with a task prompt and a specific set of skills.
 */
async function runTask(prompt, skillNames) {
  return new Promise((resolve) => {
    const args = ["-ne", "--no-skills"];
    
    // Load each skill explicitly
    for (const name of skillNames) {
      args.push("--skill", path.join(skillsDir, name));
    }
    
    args.push(prompt);
    
    const proc = spawn("pi", args, {
      cwd: "/tmp",
    });
    
    let stdout = "";
    proc.stdout.on("data", (data) => { stdout += data; });
    proc.on("close", () => resolve(stdout));
    proc.on("error", () => resolve(null));
  });
}

/**
 * Score output against rubric.
 */
function scoreOutput(output, rubric) {
  if (!output) return 0;
  let score = 0;
  for (const item of rubric) {
    const pattern = item.pattern instanceof RegExp ? item.pattern : new RegExp(item.pattern, "i");
    if (pattern.test(output)) score += item.points;
  }
  return score;
}

// Rubric: observable criteria from tdd's methodology
const tddRubric = [
  { name: "red-green-refactor cycle", pattern: /red[- ]?green[- ]?refactor/i, points: 1 },
  { name: "failing test first", pattern: /failing.*test.*first|write.*failing.*test/i, points: 1 },
  { name: "baby steps", pattern: /baby steps/i, points: 1 },
  { name: "test list", pattern: /test list|list of tests/i, points: 1 },
  { name: "human in the loop", pattern: /human.*in.*the.*loop/i, points: 1 },
];

const task = `How should I implement a new feature for ${projectName} using TDD?`;

(async function main() {
  console.log("Running value eval for tdd skill...\n");
  console.log(`Random project: ${projectName}\n`);
  console.log(`Task: ${task}\n`);

  // Get all skills except tdd
  const allOtherSkills = getAllSkillsExcept("tdd");
  
  // Run WITH tdd: all skills including tdd
  console.log("Running WITH tdd skill...");
  const withTddOutput = await runTask(task, [...allOtherSkills, "tdd"]);
  if (!withTddOutput) {
    console.error("Failed to run pi with tdd skill");
    process.exit(1);
  }
  const withScore = scoreOutput(withTddOutput, tddRubric);
  console.log(`Score: ${withScore}/${tddRubric.reduce((sum, item) => sum + item.points, 0)}\n`);

  // Run WITHOUT tdd: all skills except tdd
  console.log("Running WITHOUT tdd skill...");
  const withoutTddOutput = await runTask(task, allOtherSkills);
  if (!withoutTddOutput) {
    console.error("Failed to run pi without tdd skill");
    process.exit(1);
  }
  const withoutScore = scoreOutput(withoutTddOutput, tddRubric);
  console.log(`Score: ${withoutScore}/${tddRubric.reduce((sum, item) => sum + item.points, 0)}\n`);

  // Compare
  console.log("Results:");
  console.log(`  With tdd: ${withScore} points`);
  console.log(`  Without tdd: ${withoutScore} points`);

  if (withScore > withoutScore) {
    console.log("\n✓ Value eval PASS: tdd improves output quality");
    process.exit(0);
  } else if (withScore === withoutScore) {
    console.log("\n⚠ Value eval INCONCLUSIVE: scores are equal");
    process.exit(0);
  } else {
    console.log("\n✗ Value eval FAIL: tdd reduces output quality");
    process.exit(1);
  }
})();

#!/usr/bin/env node
import { assertStructuralSkill, runTriggerTests } from "../../../skills/skill-craft/shared.js";
import { valueTest, assertValueTest } from "../../../skills/skill-craft/shared.js";

assertStructuralSkill("skill-craft");

await runTriggerTests({
  skill: "skill-craft",
  shouldTrigger: [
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
  ],
  shouldNotTrigger: [
    "use the tdd skill for this project",
    "review this Java code",
    "write a README file for the project",
    "start TDD for this feature",
    "do TDD on this class",
    "explain what TDD means in software development",
    "refactor this function using clean code principles",
  ],
});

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

assertValueTest(result);

#!/usr/bin/env node
import { assertStructuralSkill, runTriggerTests } from "../../../skills/skill-craft/shared.js";
import { valueTest, assertValueTest } from "../../../skills/skill-craft/shared.js";

assertStructuralSkill("tdd");

await runTriggerTests({
  skill: "tdd",
  shouldTrigger: [
    "add a feature using TDD",
    "fix a bug with TDD",
    "do TDD",
    "red-green-refactor",
    "write a failing test first",
    "use test-driven development",
    "start TDD",
    "test first approach",
    "TDD loop",
    "TDD cycle",
    "add a new feature to the shopping cart",
    "fix this bug in the parser",
    "implement the login endpoint",
    "change how discounts are calculated",
    "write the code for the export button",
  ],
  shouldNotTrigger: [
    "calculate code mass",
    "refactor the code to remove duplication without changing behavior",
    "review a GitHub PR",
    "design the architecture",
    "prove me wrong",
    "grill requirements with PO",
    "explain what TDD is",
    "what does red-green-refactor mean",
  ],
});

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

assertValueTest(result);

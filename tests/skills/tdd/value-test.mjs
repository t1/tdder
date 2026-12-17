#!/usr/bin/env node
// Value evals for tdd skill using compact DSL from skill-craft/shared.mjs

import { valueTest, assertValueTest } from "../../../skills/skill-craft/shared.mjs";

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

console.log(`Task: ${result.task}\n`);
console.log(`With tdd: ${result.withScore}/${result.maxScore}`);
console.log(`Without tdd: ${result.withoutScore}/${result.maxScore}`);

assertValueTest(result);

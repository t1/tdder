#!/usr/bin/env node
// Value evals for skill-craft using compact DSL from skill-craft/shared.mjs

import { valueTest, assertValueTest } from "../../../skills/skill-craft/shared.mjs";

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

console.log(`Task: ${result.task}\n`);
console.log(`With skill-craft: ${result.withScore}/${result.maxScore}`);
console.log(`Without skill-craft: ${result.withoutScore}/${result.maxScore}`);

assertValueTest(result);

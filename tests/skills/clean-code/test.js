#!/usr/bin/env node
import { assertStructuralSkill, runTriggerTests } from "../../../skills/skill-craft/shared.js";

assertStructuralSkill("clean-code");

await runTriggerTests({
  skill: "clean-code",
  shouldTrigger: [
    "refactor code",
    "review code quality",
    "apply clean code principles",
    "check for code smells",
    "improve code design",
    "do a clean code review",
    "apply SOLID principles",
    "fix naming",
    "reduce complexity",
  ],
  shouldNotTrigger: [
    "add a feature using TDD",
    "calculate code mass",
    "write a skill definition",
    "review a GitHub PR",
    "write Java code",
    "design the architecture",
    "start TDD for this feature",
  ],
});

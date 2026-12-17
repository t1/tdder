#!/usr/bin/env node
import { assertStructuralSkill, runTriggerTests } from "../../../skills/skill-craft/shared.js";

assertStructuralSkill("app");

await runTriggerTests({
  skill: "app",
  shouldTrigger: [
    "calculate code mass",
    "measure code complexity with APP",
    "compare implementations using APP",
    "apply Absolute Priority Premise",
    "use mass calculations",
  ],
  shouldNotTrigger: [
    "add a feature using TDD",
    "write a skill definition",
    "improve a skill definition",
    "refactor code",
    "review a GitHub PR",
    "write Java code",
    "start TDD for this feature",
  ],
});

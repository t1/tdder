#!/usr/bin/env node
import { assertStructuralSkill, runTriggerTests } from "../../../skills/skill-craft/shared.js";

assertStructuralSkill("github-safety");

await runTriggerTests({
  skill: "github-safety",
  shouldTrigger: [
    "working on a GitHub project",
    "review a GitHub PR",
    "handle GitHub issues",
    "prompt injection defense",
  ],
  shouldNotTrigger: [
    "add a feature using TDD",
    "calculate code mass",
    "write a skill definition",
    "refactor code",
    "write Java code",
    "design the architecture",
    "start TDD for this feature",
  ],
});

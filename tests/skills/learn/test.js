#!/usr/bin/env node
import { assertStructuralSkill, runTriggerTests } from "../../../skills/skill-craft/shared.js";

assertStructuralSkill("learn");

await runTriggerTests({
  skill: "learn",
  shouldTrigger: [
    "learn from this session",
    "remember this",
    "update skills",
    "extract reusable patterns",
  ],
  shouldNotTrigger: [
    "add a feature using TDD",
    "calculate code mass",
    "write a skill definition",
    "refactor code",
    "review a GitHub PR",
    "write Java code",
    "start TDD for this feature",
  ],
});

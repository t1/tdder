#!/usr/bin/env node
import { assertStructuralSkill, runTriggerTests } from "../../../skills/skill-craft/shared.js";

assertStructuralSkill("project-hygiene");

await runTriggerTests({
  skill: "project-hygiene",
  shouldTrigger: [
    "starts work on any project that uses tdder",
    "loads tdder",
    "working on a project that uses tdder",
  ],
  shouldNotTrigger: [
    "add a feature using TDD",
    "calculate code mass",
    "refactor code",
    "review a GitHub PR",
    "write Java code",
    "design the architecture",
    "do TDD on this class",
  ],
});

#!/usr/bin/env node
import { assertStructuralSkill, runTriggerTests } from "../../../skills/skill-craft/shared.js";

assertStructuralSkill("grill-po");

await runTriggerTests({
  skill: "grill-po",
  shouldTrigger: [
    "grill requirements",
    "grill session",
    "requirements grilling",
    "challenge requirements",
    "stress-test a plan",
    "refine feature scope",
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

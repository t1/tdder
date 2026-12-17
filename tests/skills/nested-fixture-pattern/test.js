#!/usr/bin/env node
import { assertStructuralSkill, runTriggerTests } from "../../../skills/skill-craft/shared.js";

assertStructuralSkill("nested-fixture-pattern");

await runTriggerTests({
  skill: "nested-fixture-pattern",
  shouldTrigger: [
    "nested fixture",
    "fixture pattern",
    "scenario tree",
    "layered test setup",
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

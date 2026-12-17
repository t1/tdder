#!/usr/bin/env node
import { assertStructuralSkill, runTriggerTests } from "../../../skills/skill-craft/shared.js";

assertStructuralSkill("maven");

await runTriggerTests({
  skill: "maven",
  shouldTrigger: [
    "work with pom.xml",
    "create a pom.xml",
    "edit a pom.xml",
    "set up Maven project structure",
    "run Maven tests",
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

#!/usr/bin/env node
import { assertStructuralSkill, runTriggerTests } from "../../../skills/skill-craft/shared.js";

assertStructuralSkill("quarkus");

await runTriggerTests({
  skill: "quarkus",
  shouldTrigger: [
    "work on a Quarkus project",
    "use quarkus-maven-plugin",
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

#!/usr/bin/env node
import { assertStructuralSkill, runTriggerTests } from "../../../skills/skill-craft/shared.js";

assertStructuralSkill("bulma-java");

await runTriggerTests({
  skill: "bulma-java",
  shouldTrigger: [
    "bulma",
    "apply bulma conventions",
    "use bulma-java",
  ],
  shouldNotTrigger: [
    "add a feature using TDD",
    "calculate code mass",
    "refactor code",
    "review a GitHub PR",
    "write Java code",
    "design the architecture",
    "start TDD for this feature",
  ],
});

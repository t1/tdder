#!/usr/bin/env node
import { assertStructuralSkill, runTriggerTests } from "../../../skills/skill-craft/shared.js";

assertStructuralSkill("lombok");

await runTriggerTests({
  skill: "lombok",
  shouldTrigger: [
    "lombok",
    "@Data",
    "@Getter",
    "@Setter",
    "Lombok-generated members",
    "cannot find symbol",
    "JDK 21+ annotation-processor",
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

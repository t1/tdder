#!/usr/bin/env node
import { assertStructuralSkill, runTriggerTests } from "../../../skills/skill-craft/shared.js";

assertStructuralSkill("project-hygiene");

await runTriggerTests({
  skill: "project-hygiene",
  shouldTrigger: [
    "add a feature using TDD",
    "calculate code mass",
    "refactor code",
    "review a GitHub PR",
    "write Java code",
    "design the architecture",
    "do TDD on this class",
    "fix this bug",
    "hello",
    "what is 2+2?",
    "tell me a joke",
  ],
  // Always-load skill: there is no utterance for which it must NOT load,
  // so the negative set is empty (zero false positives is vacuous).
  shouldNotTrigger: [],
  allowEmptyNegatives: true,
});

#!/usr/bin/env node
import { assertStructuralSkill, runTriggerTests } from "../../../skills/skill-craft/shared.js";

assertStructuralSkill("prove-me-wrong");

await runTriggerTests({
  skill: "prove-me-wrong",
  shouldTrigger: [
    "prove me wrong",
    "challenge my thinking",
    "what am I missing",
    "play devil's advocate",
    "poke holes in this",
    "what's wrong with my reasoning",
  ],
  shouldNotTrigger: [
    "add a feature using TDD",
    "calculate code mass",
    "refactor code",
    "review a GitHub PR",
    "write Java code",
    "design the architecture",
    "grill requirements with PO",
  ],
});

#!/usr/bin/env node
import { assertStructuralSkill, runTriggerTests } from "../../../skills/skill-craft/shared.js";

assertStructuralSkill("unfolding-orchestrator");

await runTriggerTests({
  skill: "unfolding-orchestrator",
  shouldTrigger: [
    "Unfolding Specs orchestrator",
    "launch the PO",
    "forward Sensei guidance",
    "handle commissioner issues",
  ],
  shouldNotTrigger: [
    "add a feature using TDD",
    "calculate code mass",
    "refactor code",
    "review a GitHub PR",
    "write Java code",
    "design the architecture",
    "prove me wrong",
  ],
});

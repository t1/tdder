#!/usr/bin/env node
import { assertStructuralSkill, runTriggerTests } from "../../../skills/skill-craft/shared.js";

assertStructuralSkill("unfolding-architecture");

await runTriggerTests({
  skill: "unfolding-architecture",
  shouldTrigger: [
    "design the architecture",
    "should I add a service layer",
    "add an abstraction",
    "introduce an interface",
    "separate concerns",
    "add a repository",
    "use hexagonal architecture",
    "add domain events",
    "split into layers",
    "add ports and adapters",
    "decouple this",
    "add an anti-corruption layer",
    "review package structure",
    "apply a design pattern",
    "which design pattern fits",
    "introduce a factory/strategy/builder",
  ],
  shouldNotTrigger: [
    "add a feature using TDD",
    "calculate code mass",
    "refactor code",
    "review a GitHub PR",
    "write Java code",
    "prove me wrong",
    "grill requirements with PO",
  ],
});

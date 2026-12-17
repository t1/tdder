#!/usr/bin/env node
import { assertStructuralSkill, runTriggerTests } from "../../../skills/skill-craft/shared.js";

assertStructuralSkill("integration-architecture");

await runTriggerTests({
  skill: "integration-architecture",
  shouldTrigger: [
    "messaging patterns",
    "command vs event",
    "push vs pull",
    "message reliability",
    "at-least-once delivery",
    "idempotency",
    "transactional outbox",
    "saga pattern",
    "fire and forget",
    "retry strategy",
    "event-driven architecture",
    "message broker integration",
    "publish-subscribe",
    "request-reply",
    "backpressure",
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

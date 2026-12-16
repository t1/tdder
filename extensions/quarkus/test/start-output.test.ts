/**
 * Unit tests for start-output analysis.
 *
 * quarkus_start blocks until the app is RUNNING or CRASHED, but its output
 * always ends with a 30s "MCP request timed out" trailer: the stdio MCP
 * server never opens an HTTP port, so the DevUI HTTP probe can never
 * succeed. That trailer is the tool probing, not a failure.
 *
 * On failure the harness dumps the raw Maven log; the actionable lines are
 * the [ERROR] / "Caused by:" entries, not the warnings.
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { analyzeStartOutput, formatStartFailure } from "../start-output.ts";

const src = readFileSync(resolve(import.meta.dirname, "../index.ts"), "utf8");

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

/** Successful start: app reports running, then the DevUI probe times out. */
const SUCCESS_OUTPUT = [
  "2025-01-01 10:00:00,000 INFO  [io.quarkus] Quarkus 3.20.0 started in 2.1s",
  "2025-01-01 10:00:00,100 INFO  [io.quarkus] Listening on: http://0.0.0.0:8080",
  "quarkus_start: app is running",
  "MCP request timed out after 30000ms",
].join("\n");

/** Failed start: raw Maven log dump ending with the probe timeout. */
const FAILURE_OUTPUT = [
  "[INFO] Scanning for projects...",
  "[WARNING] The POM for com.example:missing:jar:1.0 is missing, no dependency information available",
  "[ERROR] Failed to execute goal io.quarkus.platform:quarkus-maven-plugin:3.20.0:dev (default-cli) on project demo: Could not resolve dependencies",
  "[ERROR] Caused by: org.eclipse.aether.resolution.DependencyResolutionException: Could not find artifact com.example:missing:jar:1.0",
  "Caused by: org.eclipse.aether.transfer.ArtifactNotFoundException: Could not find artifact com.example:missing:jar:1.0",
  "[ERROR] BUILD FAILURE",
  "MCP request timed out after 30000ms",
].join("\n");

// ---------------------------------------------------------------------------
// analyzeStartOutput — outcome classification
// ---------------------------------------------------------------------------

describe("analyzeStartOutput outcome", () => {
  it("classifies a successful start ending with the probe timeout as running", () => {
    const a = analyzeStartOutput(SUCCESS_OUTPUT);
    assert.equal(a.outcome, "running");
    assert.equal(a.probeTimeoutSeen, true);
  });

  it("classifies a raw Maven failure log as crashed", () => {
    const a = analyzeStartOutput(FAILURE_OUTPUT);
    assert.equal(a.outcome, "crashed");
    assert.equal(a.probeTimeoutSeen, true, "trailer still detected on failure");
  });

  it("treats a probe timeout with no failure markers and no explicit status as running, not crashed", () => {
    const output = "some startup chatter\nMCP request timed out after 30000ms";
    assert.equal(analyzeStartOutput(output).outcome, "running");
  });

  it("keeps the old default: no 'running', no failures, no timeout -> crashed", () => {
    assert.equal(analyzeStartOutput("just some log lines").outcome, "crashed");
  });

  it("explicit 'running' status wins over [ERROR] lines (app may log errors and keep running)", () => {
    const output = "[ERROR] something logged\napp is running\nMCP request timed out after 30000ms";
    assert.equal(analyzeStartOutput(output).outcome, "running");
  });

  it("reports probeTimeoutSeen=false when the trailer is absent", () => {
    assert.equal(analyzeStartOutput("app is running").probeTimeoutSeen, false);
  });
});

// ---------------------------------------------------------------------------
// analyzeStartOutput — actionable failure lines
// ---------------------------------------------------------------------------

describe("analyzeStartOutput actionable lines", () => {
  it("extracts [ERROR] and Caused by: lines from the Maven log", () => {
    const a = analyzeStartOutput(FAILURE_OUTPUT);
    assert.ok(
      a.actionableLines.some((l) => l.includes("[ERROR] Failed to execute goal")),
      `expected the [ERROR] goal line, got: ${JSON.stringify(a.actionableLines)}`,
    );
    assert.ok(
      a.actionableLines.filter((l) => l.includes("Caused by:")).length === 2,
      `expected both Caused by: lines, got: ${JSON.stringify(a.actionableLines)}`,
    );
  });

  it("excludes [WARNING] and other noise lines", () => {
    const a = analyzeStartOutput(FAILURE_OUTPUT);
    assert.ok(
      a.actionableLines.every((l) => !l.includes("[WARNING]") && !l.includes("Scanning for projects")),
      `warnings must not be actionable, got: ${JSON.stringify(a.actionableLines)}`,
    );
    assert.ok(!a.actionableLines.some((l) => l.includes("MCP request timed out")), "probe trailer is not an actionable line");
  });

  it("hasFailures is true for the Maven log and false for a clean start", () => {
    assert.equal(analyzeStartOutput(FAILURE_OUTPUT).hasFailures, true);
    assert.equal(analyzeStartOutput(SUCCESS_OUTPUT).hasFailures, false);
  });
});

// ---------------------------------------------------------------------------
// formatStartFailure — failure excerpt for LLM handoff
// ---------------------------------------------------------------------------

describe("formatStartFailure", () => {
  it("leads with the actionable excerpt, then includes the full log", () => {
    const text = formatStartFailure(FAILURE_OUTPUT);
    const excerptIdx = text.indexOf("[ERROR] Failed to execute goal");
    const fullIdx = text.indexOf("[WARNING] The POM for com.example:missing");
    assert.ok(excerptIdx >= 0, "excerpt must contain the [ERROR] line");
    assert.ok(fullIdx > excerptIdx, "full raw log must follow the excerpt");
    assert.ok(text.slice(0, excerptIdx).toLowerCase().includes("actionable"), "must label the excerpt as the actionable lines");
  });

  it("falls back to the plain log when there are no actionable lines", () => {
    const text = formatStartFailure("some unstructured error text");
    assert.ok(text.includes("some unstructured error text"));
    assert.ok(!text.toLowerCase().includes("actionable lines"), "no excerpt header without actionable lines");
  });
});

// ---------------------------------------------------------------------------
// index.ts wiring (source inspection — index.ts is too coupled to the pi
// lifecycle to execute behaviorally, see crash-startup-output.test.ts)
// ---------------------------------------------------------------------------

describe("index.ts wiring", () => {
  it("imports the start-output analyzer", () => {
    assert.ok(
      /import\s*{[^}]*analyzeStartOutput[^}]*}\s*from\s*["']\.\/start-output\.js["']/.test(src),
      "index.ts must import analyzeStartOutput from ./start-output.js",
    );
  });

  it("all three quarkus_start outcome sites use analyzeStartOutput instead of includes(\"running\")", () => {
    const naive = src.match(/output\.includes\("running"\)/g) ?? [];
    assert.equal(naive.length, 0, `no naive outcome classification may remain, found: ${naive.length}`);
    const uses = src.match(/analyzeStartOutput\(output\)\.outcome/g) ?? [];
    assert.ok(uses.length >= 3, `expected at least 3 analyzeStartOutput outcome sites, got ${uses.length}`);
  });

  it("a quarkus_start error result that still classifies as running is not thrown (probe timeout is not a failure)", () => {
    const idx = src.indexOf("if (result.isError)", src.indexOf("function registerMcpTools"));
    assert.ok(idx >= 0, "isError branch not found in registerMcpTools");
    const block = src.slice(idx, idx + 600);
    assert.ok(block.includes("quarkus_start") && block.includes("analyzeStartOutput"), `isError branch must special-case quarkus_start, got:\n${block}`);
  });

  it("the crash handoff formats the captured startup output with formatStartFailure", () => {
    const idx = src.indexOf("Quarkus dev mode failed to start");
    assert.ok(idx >= 0, "failed-to-start handoff not found");
    const block = src.slice(Math.max(0, idx - 400), idx + 200);
    assert.ok(block.includes("formatStartFailure"), `handoff must use formatStartFailure, got:\n${block}`);
  });

  it("quarkus_start guideline documents the probe timeout and actionable lines", () => {
    const idx = src.indexOf("quarkus_start: [");
    assert.ok(idx >= 0, "quarkus_start guideline not found");
    const block = src.slice(idx, idx + 700);
    assert.ok(/MCP request timed out/i.test(block), "guideline must mention the 30s probe timeout");
    assert.ok(/\[ERROR\]/.test(block) && /Caused by/.test(block), "guideline must point at [ERROR]/Caused by: as actionable");
  });
});

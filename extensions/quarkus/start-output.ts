/**
 * Smart interpretation of quarkus_start output.
 *
 * Two properties of quarkus_start drive this module:
 *
 * 1. A stdio MCP server never opens an HTTP port, so quarkus_start always
 *    ends with a 30s "MCP request timed out" trailer — the tool probing the
 *    DevUI over HTTP. That trailer is expected, not a failure.
 * 2. On failure the harness dumps the raw Maven log, where the actionable
 *    lines are the [ERROR] / "Caused by:" entries, not the warnings.
 */

/** Maximum number of actionable lines kept for the failure excerpt. */
const MAX_ACTIONABLE_LINES = 30;

/** Matches the expected DevUI HTTP probe trailer (stdio server opens no port). */
const PROBE_TIMEOUT_RE = /mcp request timed out/i;

/** A line is actionable when it is a Maven [ERROR] entry or a "Caused by:" cause. */
function isActionableLine(line: string): boolean {
  return line.includes("[ERROR]") || /^\s*Caused by:/.test(line) || line.includes("BUILD FAILURE");
}

export interface StartOutputAnalysis {
  outcome: "running" | "crashed";
  /** True when the expected 30s probe-timeout trailer is present (not a failure). */
  probeTimeoutSeen: boolean;
  /** Actionable failure lines extracted from the raw log ([ERROR] / Caused by:). */
  actionableLines: string[];
  /** True when any actionable failure lines were found. */
  hasFailures: boolean;
}

/**
 * Classify quarkus_start output.
 *
 * An explicit "running" status wins (the app may log [ERROR]s and keep
 * running). Otherwise failure markers mean crashed. A bare probe timeout
 * with no failure markers means the start succeeded and only the HTTP
 * probe timed out — which is always expected for a stdio server.
 */
export function analyzeStartOutput(output: string): StartOutputAnalysis {
  const actionableLines: string[] = [];
  const seen = new Set<string>();
  for (const line of output.split("\n")) {
    if (!isActionableLine(line)) continue;
    const trimmed = line.trim();
    if (seen.has(trimmed)) continue;
    seen.add(trimmed);
    if (actionableLines.length < MAX_ACTIONABLE_LINES) actionableLines.push(trimmed);
  }

  const probeTimeoutSeen = PROBE_TIMEOUT_RE.test(output);
  const hasFailures = actionableLines.length > 0;
  const running = output.includes("running");

  let outcome: "running" | "crashed";
  if (running) outcome = "running";
  else if (hasFailures) outcome = "crashed";
  else if (probeTimeoutSeen) outcome = "running";
  else outcome = "crashed";

  return {outcome, probeTimeoutSeen, actionableLines, hasFailures};
}

/**
 * Build the failure text handed to the LLM: the actionable [ERROR]/Caused by:
 * excerpt first (so it is not buried in warnings), then the full raw log.
 */
export function formatStartFailure(output: string): string {
  const {actionableLines} = analyzeStartOutput(output);
  if (actionableLines.length === 0) return output;
  return [
    "Actionable lines from the Maven log ([ERROR] / Caused by:):",
    ...actionableLines,
    "",
    "Full raw log:",
    output,
  ].join("\n");
}

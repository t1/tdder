/**
 * Per-session skill cache directory for synced MCP skills.
 *
 * Skills are materialized into a fresh tmp dir per pi process (nothing persists in
 * the agent dir), contributed as a skill path via resources_discover, and removed on
 * session shutdown. Pure node:fs/os/path only, so it is unit-testable without pi.
 */

import { mkdtempSync } from "node:fs";
import { rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

let dir: string | undefined;

/** The per-session cache dir, created on first call and reused for the process lifetime. */
export function sessionCacheDir(): string {
	if (!dir) dir = mkdtempSync(join(tmpdir(), "pi-mcp-skills-"));
	return dir;
}

/** Remove the cache dir and reset, so the next sessionCacheDir() call creates a fresh one. */
export async function disposeSessionCacheDir(): Promise<void> {
	const current = dir;
	dir = undefined;
	if (current) await rm(current, { recursive: true, force: true });
}

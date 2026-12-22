import { existsSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { disposeSessionCacheDir, sessionCacheDir } from "../session-cache.ts";

afterEach(async () => {
	await disposeSessionCacheDir();
});

describe("sessionCacheDir", () => {
	it("creates a directory under the OS tmp dir and memoizes it", () => {
		const dir = sessionCacheDir();
		expect(dir.startsWith(join(tmpdir(), "pi-mcp-skills-"))).toBe(true);
		expect(existsSync(dir)).toBe(true);
		expect(sessionCacheDir()).toBe(dir);
	});

	it("dispose removes the directory and the next call creates a fresh one", async () => {
		const first = sessionCacheDir();
		await disposeSessionCacheDir();
		expect(existsSync(first)).toBe(false);
		const second = sessionCacheDir();
		expect(second).not.toBe(first);
		expect(existsSync(second)).toBe(true);
		expect(readdirSync(second)).toEqual([]);
	});
});

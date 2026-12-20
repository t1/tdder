import { homedir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { expandHomePath } from "../server-config.ts";

describe("expandHomePath", () => {
	it("expands a bare ~ to the home directory", () => {
		expect(expandHomePath("~")).toBe(homedir());
	});

	it("expands ~/… to a path under the home directory", () => {
		expect(expandHomePath("~/.m2/repository/x.jar")).toBe(join(homedir(), ".m2/repository/x.jar"));
	});

	it("leaves other paths untouched", () => {
		expect(expandHomePath("/opt/java/bin/java")).toBe("/opt/java/bin/java");
		expect(expandHomePath("java")).toBe("java");
		expect(expandHomePath("~other/file")).toBe("~other/file");
	});
});

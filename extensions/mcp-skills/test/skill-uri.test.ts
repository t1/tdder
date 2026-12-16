import { describe, expect, it } from "vitest";
import {
	ensureSkillFrontmatter,
	parseSkillMdUri,
	relPathInSkill,
	resolveInside,
	sanitizeSkillName,
} from "../skill-uri.ts";

describe("parseSkillMdUri", () => {
	it("parses a plain SKILL.md URI", () => {
		expect(parseSkillMdUri("skill://pdf-tools/SKILL.md")).toEqual({
			rootUri: "skill://pdf-tools",
			skillPath: "pdf-tools",
			name: "pdf-tools",
		});
	});

	it("treats the final skill-path segment as the name when a prefix is present", () => {
		expect(parseSkillMdUri("skill://acme/billing/refunds/SKILL.md")).toEqual({
			rootUri: "skill://acme/billing/refunds",
			skillPath: "acme/billing/refunds",
			name: "refunds",
		});
	});

	it("rejects non-skill schemes, non-SKILL.md URIs, and unsafe segments", () => {
		expect(parseSkillMdUri("https://example.com/SKILL.md")).toBeNull();
		expect(parseSkillMdUri("skill://pdf-tools/references/a.md")).toBeNull();
		expect(parseSkillMdUri("skill://a/../../etc/SKILL.md")).toBeNull();
		expect(parseSkillMdUri("skill://a/..%2F..%2Fetc/SKILL.md")).toBeNull();
		expect(parseSkillMdUri("skill://a//SKILL.md")).toBeNull();
	});
});

describe("relPathInSkill", () => {
	it("returns the path relative to the skill root", () => {
		expect(relPathInSkill("skill://acme/billing/refunds", "skill://acme/billing/refunds/examples/email.md")).toBe(
			"examples/email.md",
		);
		expect(relPathInSkill("skill://pdf-tools", "skill://pdf-tools/SKILL.md")).toBe("SKILL.md");
	});

	it("rejects files outside the root or with unsafe segments", () => {
		expect(relPathInSkill("skill://a/b", "skill://a/c/SKILL.md")).toBeNull();
		expect(relPathInSkill("skill://a/b", "skill://a/b/../../x.md")).toBeNull();
		expect(relPathInSkill("skill://a/b", "skill://a/b2/SKILL.md")).toBeNull();
	});
});

describe("sanitizeSkillName", () => {
	it("lowercases and replaces invalid characters", () => {
		expect(sanitizeSkillName("My_PDF Tools!")).toBe("my-pdf-tools");
	});

	it("collapses and trims hyphens", () => {
		expect(sanitizeSkillName("--a--b--")).toBe("a-b");
	});

	it("caps at 64 characters without leaving a trailing hyphen", () => {
		const result = sanitizeSkillName("a".repeat(70) + "-");
		expect(result.length).toBeLessThanOrEqual(64);
		expect(result.endsWith("-")).toBe(false);
	});

	it("falls back to 'skill' for empty results", () => {
		expect(sanitizeSkillName("!!!")).toBe("skill");
	});
});

describe("ensureSkillFrontmatter", () => {
	it("passes through content that already has frontmatter", () => {
		const content = "---\nname: x\ndescription: y\n---\n\n# Body";
		expect(ensureSkillFrontmatter(content, { name: "x", description: "y" })).toBe(content);
	});

	it("synthesizes frontmatter for bare content", () => {
		expect(ensureSkillFrontmatter("# Body", { name: "pdf-tools", description: "PDF stuff" })).toBe(
			'---\nname: pdf-tools\ndescription: "PDF stuff"\n---\n\n# Body',
		);
	});

	it("escapes quotes, backslashes, and newlines in the description", () => {
		const result = ensureSkillFrontmatter("body", { name: "x", description: 'a "quoted" \\ value\nsecond line' });
		expect(result).toContain('description: "a \\"quoted\\" \\\\ value second line"');
	});

	it("truncates descriptions beyond 1024 characters", () => {
		const result = ensureSkillFrontmatter("body", { name: "x", description: "d".repeat(2000) });
		const line = result.split("\n").find((l) => l.startsWith("description:"))!;
		expect(line.length).toBeLessThanOrEqual("description: ".length + 1024 + 2);
	});

	it("falls back to a default description when none is given", () => {
		expect(ensureSkillFrontmatter("body", { name: "x", description: "" })).toContain(
			'description: "Skill x synced from an MCP server"',
		);
	});
});

describe("resolveInside", () => {
	it("resolves a normal relative path", () => {
		expect(resolveInside("/cache/server/skill", "references/a.md")).toBe("/cache/server/skill/references/a.md");
	});

	it("rejects paths escaping the base", () => {
		expect(resolveInside("/cache/server/skill", "../other")).toBeNull();
		expect(resolveInside("/cache/server/skill", "/etc/passwd")).toBeNull();
	});
});

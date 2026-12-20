import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
	declaresSkillsExtension,
	getSkillEntry,
	listSkillEntries,
	MAX_BYTES_PER_SKILL,
	MAX_FILES_PER_SKILL,
	SKILLS_EXTENSION_ID,
	syncOneServer,
	syncSkillEntries,
	verifyCachedSkills,
	type SkillEntry,
	type SkillsClient,
} from "../sync.ts";
import { sha256Hex } from "../verify.ts";

let cacheDir: string;

beforeEach(async () => {
	cacheDir = await mkdtemp(join(tmpdir(), "mcp-skills-test-"));
});

afterEach(async () => {
	await rm(cacheDir, { recursive: true, force: true });
});

function manifestFile(uri: string, text: string) {
	const bytes = new TextEncoder().encode(text);
	return { uri, digest: `sha256:${sha256Hex(bytes)}`, size: bytes.length };
}

function skillEntry(uri: string, name: string, files: Array<{ uri: string; text: string }>): SkillEntry {
	return {
		uri,
		frontmatter: { name, description: `${name} skill` },
		resources: files.map((f) => manifestFile(f.uri, f.text)),
	};
}

/** A fake MCP client serving the given skill entries, list pages, and file contents. */
function fakeClient(
	files: Record<string, string>,
	opts?: { skillsCapability?: boolean; pages?: Array<{ skills?: SkillEntry[]; nextCursor?: string }>; entries?: SkillEntry[] },
): SkillsClient & { requests: string[] } {
	const requests: string[] = [];
	const entries = opts?.entries ?? opts?.pages?.flatMap((p) => p.skills ?? []) ?? [];
	return {
		requests,
		serverCapabilities: { extensions: opts?.skillsCapability === false ? {} : { [SKILLS_EXTENSION_ID]: {} } },
		async request<T>(method: string, params?: Record<string, unknown>): Promise<T> {
			requests.push(method);
			if (method === "skills/list") {
				const pages = opts?.pages ?? [{ skills: [] }];
				const index = params?.cursor ? Number(params.cursor) : 0;
				return pages[index] as T;
			}
			if (method === "skills/get") {
				const entry = entries.find((s) => s.uri === params?.uri);
				if (!entry) throw new Error(`-32602 Invalid params: unknown skill ${params?.uri}`);
				return { skill: entry } as T;
			}
			throw new Error(`unknown method ${method}`);
		},
		async readResource(uri: string) {
			if (!(uri in files)) throw new Error(`unknown resource ${uri}`);
			return { contents: [{ uri, text: files[uri] }] };
		},
	};
}

describe("capability detection", () => {
	it("detects the skills extension declaration", () => {
		expect(declaresSkillsExtension(fakeClient({}))).toBe(true);
		expect(declaresSkillsExtension(fakeClient({}, { skillsCapability: false }))).toBe(false);
	});
});

describe("listSkillEntries", () => {
	it("follows pagination cursors", async () => {
		const entry = skillEntry("skill://a/SKILL.md", "a", [{ uri: "skill://a/SKILL.md", text: "---\nname: a\n---\n" }]);
		const client = fakeClient({}, {
			pages: [{ skills: [entry], nextCursor: "1" }, { skills: [] }],
		});
		const entries = await listSkillEntries(client);
		expect(entries).toHaveLength(1);
		expect(client.requests).toEqual(["skills/list", "skills/list"]);
	});
});

describe("getSkillEntry", () => {
	it("returns the entry for a URI", async () => {
		const entry = skillEntry("skill://a/SKILL.md", "a", [{ uri: "skill://a/SKILL.md", text: "x" }]);
		const client = fakeClient({}, { entries: [entry] });
		expect((await getSkillEntry(client, "skill://a/SKILL.md")).uri).toBe("skill://a/SKILL.md");
	});
});

describe("syncSkillEntries", () => {
	it("materializes a prefixed skill under its final-segment name with verified files", async () => {
		const entry = skillEntry("skill://acme/billing/refunds/SKILL.md", "refunds", [
			{ uri: "skill://acme/billing/refunds/SKILL.md", text: "---\nname: refunds\ndescription: d\n---\n\n# Refunds" },
			{ uri: "skill://acme/billing/refunds/examples/email.md", text: "# Email template" },
		]);
		const client = fakeClient({
			"skill://acme/billing/refunds/SKILL.md": "---\nname: refunds\ndescription: d\n---\n\n# Refunds",
			"skill://acme/billing/refunds/examples/email.md": "# Email template",
		});
		const result = await syncSkillEntries(client, "billing-server", cacheDir, [entry]);
		expect(result.skills).toEqual(["refunds"]);
		expect(result.errors).toEqual([]);
		expect(await readFile(join(cacheDir, "billing-server", "refunds", "SKILL.md"), "utf8")).toContain("# Refunds");
		expect(await readFile(join(cacheDir, "billing-server", "refunds", "examples", "email.md"), "utf8")).toBe("# Email template");
		expect(JSON.parse(await readFile(join(cacheDir, "billing-server", "refunds", "manifest.json"), "utf8")).skill).toBe(
			"skill://acme/billing/refunds/SKILL.md",
		);
	});

	it("rejects a file whose digest does not match the manifest and drops the skill", async () => {
		const entry = skillEntry("skill://a/SKILL.md", "a", [{ uri: "skill://a/SKILL.md", text: "tampered" }]);
		const client = fakeClient({ "skill://a/SKILL.md": "tamper3d" });
		const result = await syncSkillEntries(client, "s", cacheDir, [entry]);
		expect(result.skills).toEqual([]);
		expect(result.errors.join("\n")).toContain("digest mismatch");
		await expect(readdir(join(cacheDir, "s"))).rejects.toThrow();
	});

	it("rejects entries where frontmatter.name does not match the URI name", async () => {
		const entry = skillEntry("skill://a/SKILL.md", "wrong-name", [{ uri: "skill://a/SKILL.md", text: "x" }]);
		const result = await syncSkillEntries(fakeClient({ "skill://a/SKILL.md": "x" }), "s", cacheDir, [entry]);
		expect(result.skills).toEqual([]);
		expect(result.errors.join("\n")).toContain("frontmatter.name");
	});

	it("skips dynamic skills (no stable digests)", async () => {
		const entry: SkillEntry = { uri: "skill://live/SKILL.md", frontmatter: { name: "live", description: "d" }, resources: "dynamic" };
		const result = await syncSkillEntries(fakeClient({}), "s", cacheDir, [entry]);
		expect(result.skills).toEqual([]);
		expect(result.skipped.join("\n")).toContain("dynamic");
	});

	it("enforces the 512-file limit", async () => {
		const files = Array.from({ length: MAX_FILES_PER_SKILL + 1 }, (_, i) => ({ uri: `skill://big/f${i}.md`, text: "x" }));
		const entry = skillEntry("skill://big/SKILL.md", "big", files);
		const result = await syncSkillEntries(fakeClient({}), "s", cacheDir, [entry]);
		expect(result.errors.join("\n")).toContain("exceeds");
	});

	it("enforces the 16 MiB per-skill limit", async () => {
		const big = "x".repeat(MAX_BYTES_PER_SKILL + 1);
		const entry = skillEntry("skill://big/SKILL.md", "big", [{ uri: "skill://big/SKILL.md", text: big }]);
		const client = fakeClient({ "skill://big/SKILL.md": big });
		const result = await syncSkillEntries(client, "s", cacheDir, [entry]);
		expect(result.errors.join("\n")).toContain("bytes per skill");
	});

	it("prunes skills of the server that are no longer listed", async () => {
		const entry = skillEntry("skill://a/SKILL.md", "a", [{ uri: "skill://a/SKILL.md", text: "x" }]);
		await syncSkillEntries(fakeClient({ "skill://a/SKILL.md": "x" }), "s", cacheDir, [
			entry,
			skillEntry("skill://old/SKILL.md", "old", [{ uri: "skill://old/SKILL.md", text: "y" }]),
		]);
		// second sync without "old"
		const result = await syncSkillEntries(fakeClient({ "skill://a/SKILL.md": "x" }), "s", cacheDir, [entry]);
		expect(result.skills).toEqual(["a"]);
		expect(await readdir(join(cacheDir, "s"))).toEqual(["a"]);
	});
});

describe("syncOneServer", () => {
	it("lists and materializes skills using the passed client", async () => {
		const entry = skillEntry("skill://acme/SKILL.md", "acme", [{ uri: "skill://acme/SKILL.md", text: "---\nname: acme\n---\n" }]);
		const client = fakeClient({ "skill://acme/SKILL.md": "---\nname: acme\n---\n" }, { pages: [{ skills: [entry] }] });
		const results = await syncOneServer(client, "acme-server", cacheDir, undefined);
		expect(results).toHaveLength(1);
		expect(results[0].server).toBe("acme-server");
		expect(results[0].skills).toEqual(["acme"]);
		expect(results[0].errors).toEqual([]);
		expect(client.requests).toEqual(["skills/list"]);
		expect(await readFile(join(cacheDir, "acme-server", "acme", "SKILL.md"), "utf8")).toContain("name: acme");
	});

	it("syncs a single skill by URI via skills/get", async () => {
		const entry = skillEntry("skill://acme/extra/SKILL.md", "extra", [{ uri: "skill://acme/extra/SKILL.md", text: "x" }]);
		const client = fakeClient({ "skill://acme/extra/SKILL.md": "x" }, { entries: [entry] });
		const results = await syncOneServer(client, "acme-server", cacheDir, "skill://acme/extra/SKILL.md");
		expect(results[0].skills).toEqual(["extra"]);
		expect(client.requests).toEqual(["skills/get"]);
	});

	it("skips servers that do not declare the skills extension", async () => {
		const client = fakeClient({}, { skillsCapability: false });
		const results = await syncOneServer(client, "plain-server", cacheDir, undefined);
		expect(results).toHaveLength(1);
		expect(results[0].skills).toEqual([]);
		expect(results[0].skipped.join("\n")).toContain("does not declare");
		expect(client.requests).toEqual([]);
	});
});

describe("verifyCachedSkills", () => {
	it("keeps verified skills and removes tampered ones", async () => {
		const good = skillEntry("skill://good/SKILL.md", "good", [{ uri: "skill://good/SKILL.md", text: "good bytes" }]);
		const bad = skillEntry("skill://bad/SKILL.md", "bad", [{ uri: "skill://bad/SKILL.md", text: "original" }]);
		const files = { "skill://good/SKILL.md": "good bytes", "skill://bad/SKILL.md": "original" };
		await syncSkillEntries(fakeClient(files), "s", cacheDir, [good, bad]);
		// tamper with the cached bad skill after sync
		await rm(join(cacheDir, "s", "bad", "SKILL.md"), { force: true });
		const { writeFile } = await import("node:fs/promises");
		await writeFile(join(cacheDir, "s", "bad", "SKILL.md"), "tampered");
		const removed = await verifyCachedSkills(cacheDir);
		expect(removed).toEqual(["s/bad"]);
		expect(await readdir(join(cacheDir, "s"))).toEqual(["good"]);
	});
});

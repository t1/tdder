import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { runServerSyncs, type ConnectFn } from "../sync-runner.ts";
import { SKILLS_EXTENSION_ID, type SkillEntry, type SkillsClient } from "../sync.ts";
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

function fakeClient(files: Record<string, string>, entries: SkillEntry[]): SkillsClient {
	return {
		serverCapabilities: { extensions: { [SKILLS_EXTENSION_ID]: {} } },
		async request<T>(method: string): Promise<T> {
			if (method === "skills/list") return { skills: entries } as T;
			throw new Error(`unknown method ${method}`);
		},
		async readResource(uri: string) {
			if (!(uri in files)) throw new Error(`unknown resource ${uri}`);
			return { contents: [{ uri, text: files[uri] }] };
		},
	};
}

function entryFor(name: string): { entry: SkillEntry; files: Record<string, string> } {
	const text = `---\nname: ${name}\ndescription: d\n---\n\n# ${name}`;
	const uri = `skill://${name}/SKILL.md`;
	return { entry: skillEntry(uri, name, [{ uri, text }]), files: { [uri]: text } };
}

const server = (name: string) => ({ name, config: { command: "fake" } });

describe("runServerSyncs", () => {
	it("syncs every entry through the injected connector and closes each connection", async () => {
		const a = entryFor("a");
		const b = entryFor("b");
		const clients = new Map<string, SkillsClient>([
			["server-a", fakeClient(a.files, [a.entry])],
			["server-b", fakeClient(b.files, [b.entry])],
		]);
		const closed: string[] = [];
		const connect: ConnectFn = async (e) => ({
			ok: true,
			server: {
				client: clients.get(e.name)!,
				close: async () => {
					closed.push(e.name);
				},
			},
		});
		const results = await runServerSyncs([server("server-a"), server("server-b")], connect, cacheDir);
		expect(results.map((r) => [r.server, r.skills])).toEqual([
			["server-a", ["a"]],
			["server-b", ["b"]],
		]);
		expect(closed.sort()).toEqual(["server-a", "server-b"]);
		expect(await readFile(join(cacheDir, "server-a", "a", "SKILL.md"), "utf8")).toContain("# a");
		expect(await readFile(join(cacheDir, "server-b", "b", "SKILL.md"), "utf8")).toContain("# b");
	});

	it("records connect failures as error results and continues with the rest", async () => {
		const b = entryFor("b");
		const connect: ConnectFn = async (e) =>
			e.name === "broken"
				? { ok: false, error: "connect failed: boom" }
				: {
						ok: true,
						server: {
							client: fakeClient(b.files, [b.entry]),
							close: async () => {},
						},
					};
		const results = await runServerSyncs([server("broken"), server("server-b")], connect, cacheDir);
		expect(results[0]).toEqual({ server: "broken", skills: [], skipped: [], errors: ["connect failed: boom"] });
		expect(results[1].skills).toEqual(["b"]);
	});

	it("syncs servers in parallel (one server's connect overlaps another's)", async () => {
		const events: string[] = [];
		const connect: ConnectFn = async (e) => {
			events.push(`start:${e.name}`);
			await new Promise((resolve) => setTimeout(resolve, 25));
			events.push(`end:${e.name}`);
			const { entry, files } = entryFor(e.name);
			return { ok: true, server: { client: fakeClient(files, [entry]), close: async () => {} } };
		};
		await runServerSyncs([server("s1"), server("s2")], connect, cacheDir);
		// parallel: s2 starts before s1 finishes; sequential: start:s2 comes after end:s1
		expect(events.indexOf("start:s2")).toBeLessThan(events.indexOf("end:s1"));
		expect(events.indexOf("start:s1")).toBeLessThan(events.indexOf("end:s2"));
	});

	it("stops early when the abort signal is already aborted", async () => {
		const controller = new AbortController();
		controller.abort();
		let connects = 0;
		const connect: ConnectFn = async () => {
			connects++;
			return { ok: false, error: "unreachable" };
		};
		const results = await runServerSyncs([server("s1"), server("s2")], connect, cacheDir, undefined, controller.signal);
		expect(results).toEqual([]);
		expect(connects).toBe(0);
	});
});

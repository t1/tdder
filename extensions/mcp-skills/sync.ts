/**
 * Spec-compliant sync of MCP-served skills (io.modelcontextprotocol/skills extension)
 * into pi's skill cache. Written against a minimal client interface so it can be
 * unit-tested with a fake; index.ts plugs in @earendil-works/pi-mcp's McpClient.
 *
 * Protocol flow per the spec: the server declares the extension in
 * capabilities.extensions["io.modelcontextprotocol/skills"]; skills/list (paged)
 * returns Skill entries whose `resources` are a complete manifest of
 * { uri, digest: "sha256:<hex>", size }; file bytes come from resources/read.
 * Every file is verified against the manifest before it is written, the skill name
 * must equal the final segment of the skill path and frontmatter.name, and the
 * materialized path encodes the server identity.
 */

import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { parseSkillMdUri, relPathInSkill, resolveInside, sanitizeSkillName } from "./skill-uri.ts";
import { checkManifestFile, type ManifestFile } from "./verify.ts";

export const SKILLS_EXTENSION_ID = "io.modelcontextprotocol/skills";

/** Spec limits: servers SHOULD NOT exceed 512 files or 16 MiB per skill; hosts MUST support up to them. */
export const MAX_FILES_PER_SKILL = 512;
export const MAX_BYTES_PER_SKILL = 16 * 1024 * 1024;

export interface SkillEntry {
	uri: string;
	frontmatter: { name: string; description: string; [key: string]: unknown };
	resources: ManifestFile[] | "dynamic";
	_meta?: Record<string, unknown>;
}

/** The subset of an MCP client this module needs. McpClient from pi-mcp satisfies it. */
export interface SkillsClient {
	readonly serverCapabilities: { extensions?: Record<string, Record<string, unknown>> } | undefined;
	request<T = unknown>(method: string, params?: Record<string, unknown>): Promise<T>;
	readResource(uri: string): Promise<{ contents: Array<{ uri: string; text?: string; blob?: string }> }>;
}

export interface ServerSyncResult {
	server: string;
	/** Skill names materialized. */
	skills: string[];
	/** Skills skipped, with reasons (e.g. dynamic resources). */
	skipped: string[];
	/** Non-fatal problems (individual files, malformed entries). */
	errors: string[];
}

export function declaresSkillsExtension(client: SkillsClient): boolean {
	return client.serverCapabilities?.extensions?.[SKILLS_EXTENSION_ID] !== undefined;
}

/** All skills/list pages. Entries are atomic and never split across pages. */
export async function listSkillEntries(client: SkillsClient): Promise<SkillEntry[]> {
	const entries: SkillEntry[] = [];
	let cursor: string | undefined;
	do {
		const page = await client.request<{ skills?: SkillEntry[]; nextCursor?: string }>(
			"skills/list",
			cursor ? { cursor } : {},
		);
		entries.push(...(page.skills ?? []));
		cursor = page.nextCursor;
	} while (cursor);
	return entries;
}

/** skills/get for one skill by SKILL.md URI; servers answer even for unlisted skills. */
export async function getSkillEntry(client: SkillsClient, uri: string): Promise<SkillEntry> {
	const result = await client.request<{ skill?: SkillEntry }>("skills/get", { uri });
	if (!result.skill) throw new Error(`skills/get returned no entry for ${uri}`);
	return result.skill;
}

/**
 * Sync one server: either a single skill by URI (skills/get) or everything it lists
 * (skills/list). Servers that do not declare the skills extension are skipped.
 */
export async function syncOneServer(
	client: SkillsClient,
	serverName: string,
	cacheDir: string,
	uri: string | undefined,
): Promise<ServerSyncResult[]> {
	if (uri) {
		const entry = await getSkillEntry(client, uri);
		return [await syncSkillEntries(client, serverName, cacheDir, [entry])];
	}
	if (!declaresSkillsExtension(client)) {
		return [{ server: serverName, skills: [], skipped: ["does not declare io.modelcontextprotocol/skills"], errors: [] }];
	}
	const entries = await listSkillEntries(client);
	return [await syncSkillEntries(client, serverName, cacheDir, entries)];
}

/**
 * Verify and materialize skill entries into `<cacheDir>/<server>/<skill>/…`, then prune
 * skills of this server that are no longer listed. Returns what happened.
 */
export async function syncSkillEntries(
	client: SkillsClient,
	serverName: string,
	cacheDir: string,
	entries: SkillEntry[],
): Promise<ServerSyncResult> {
	const result: ServerSyncResult = { server: serverName, skills: [], skipped: [], errors: [] };
	const serverDir = join(cacheDir, sanitizeSkillName(serverName));

	for (const entry of entries) {
		const parsed = parseSkillMdUri(entry.uri);
		if (!parsed) {
			result.errors.push(`entry ${entry.uri}: not a skill:// SKILL.md URI`);
			continue;
		}
		if (entry.frontmatter?.name !== parsed.name) {
			result.errors.push(`entry ${entry.uri}: frontmatter.name ${JSON.stringify(entry.frontmatter?.name)} != URI name ${parsed.name}`);
			continue;
		}
		if (entry.resources === "dynamic") {
			result.skipped.push(`${parsed.name}: dynamic resources (no stable digests to verify)`);
			continue;
		}
		if (!Array.isArray(entry.resources)) {
			result.errors.push(`entry ${entry.uri}: resources is neither a manifest nor "dynamic"`);
			continue;
		}
		if (entry.resources.length > MAX_FILES_PER_SKILL) {
			result.errors.push(`entry ${entry.uri}: ${entry.resources.length} files exceeds the ${MAX_FILES_PER_SKILL} limit`);
			continue;
		}

		const skillDir = join(serverDir, sanitizeSkillName(parsed.name));
		let totalBytes = 0;
		let failed = false;
		for (const file of entry.resources) {
			const rel = relPathInSkill(parsed.rootUri, file.uri);
			const target = rel ? resolveInside(skillDir, rel) : null;
			if (!rel || !target) {
				result.errors.push(`${file.uri}: outside its skill root or unsafe path`);
				failed = true;
				continue;
			}
			let bytes: Uint8Array;
			try {
				const read = await client.readResource(file.uri);
				const content = read.contents?.[0];
				if (!content) throw new Error("empty contents");
				bytes = content.blob !== undefined ? Buffer.from(content.blob, "base64") : Buffer.from(content.text ?? "", "utf8");
			} catch (error) {
				result.errors.push(`${file.uri}: resources/read failed: ${errorMessage(error)}`);
				failed = true;
				continue;
			}
			const problem = checkManifestFile(bytes, file);
			if (problem) {
				result.errors.push(problem);
				failed = true;
				continue;
			}
			totalBytes += bytes.length;
			if (totalBytes > MAX_BYTES_PER_SKILL) {
				result.errors.push(`entry ${entry.uri}: exceeds ${MAX_BYTES_PER_SKILL} bytes per skill`);
				failed = true;
				break;
			}
			await mkdir(dirname(target), { recursive: true });
			await writeFile(target, bytes);
		}
		if (failed) {
			await rm(skillDir, { recursive: true, force: true });
			continue;
		}
		// Persist the manifest so the cache can be re-verified on later startups.
		await writeFile(
			join(skillDir, "manifest.json"),
			JSON.stringify({ skill: entry.uri, frontmatter: entry.frontmatter, files: entry.resources }, null, 2),
		);
		result.skills.push(sanitizeSkillName(parsed.name));
	}

	// Prune skills of this server that are no longer in the listing.
	const synced = new Set(result.skills);
	for (const dirEntry of await readdir(serverDir, { withFileTypes: true }).catch(() => [])) {
		if (dirEntry.isDirectory() && !synced.has(dirEntry.name)) {
			await rm(join(serverDir, dirEntry.name), { recursive: true, force: true });
		}
	}
	return result;
}

/**
 * Re-verify every cached skill against its stored manifest (the spec requires disk caches
 * to be immutable or re-verified on every access). Removes skills whose files are missing or
 * fail verification. Returns labels of removed skills.
 */
export async function verifyCachedSkills(cacheDir: string): Promise<string[]> {
	const removed: string[] = [];
	const serverDirs = await readdir(cacheDir, { withFileTypes: true }).catch(() => []);
	for (const serverDir of serverDirs) {
		if (!serverDir.isDirectory()) continue;
		const base = join(cacheDir, serverDir.name);
		for (const skillDir of await readdir(base, { withFileTypes: true }).catch(() => [])) {
			if (!skillDir.isDirectory()) continue;
			const dir = join(base, skillDir.name);
			try {
				const manifest = JSON.parse(await readFile(join(dir, "manifest.json"), "utf8")) as {
					skill?: string;
					files?: ManifestFile[];
				};
				let ok = Array.isArray(manifest.files);
				if (ok) {
					for (const file of manifest.files!) {
						const rel = manifest.skill ? relPathInSkill(skillRootOf(manifest.skill), file.uri) : null;
						if (!rel) {
							ok = false;
							break;
						}
						const target = resolveInside(dir, rel);
						if (!target) {
							ok = false;
							break;
						}
						const bytes = await readFile(target);
						if (checkManifestFile(new Uint8Array(bytes), file) !== null) {
							ok = false;
							break;
						}
					}
				}
				if (!ok) {
					await rm(dir, { recursive: true, force: true });
					removed.push(`${serverDir.name}/${skillDir.name}`);
				}
			} catch {
				// No readable manifest: not a synced skill (or corrupted); leave it to pi's discovery diagnostics.
			}
		}
	}
	return removed;
}

function skillRootOf(skillMdUri: string): string {
	return skillMdUri.slice(0, -"/SKILL.md".length);
}

function errorMessage(error: unknown): string {
	return error instanceof Error ? error.message : String(error);
}

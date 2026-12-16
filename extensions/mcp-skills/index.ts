/**
 * mcp-skills — sync skills served by MCP servers (the io.modelcontextprotocol/skills
 * extension) into pi's skill cache, so they load as native pi skills.
 *
 * Pi's built-in MCP client only speaks tools/resources, so this extension opens its own
 * connections with @earendil-works/pi-mcp and speaks the skills extension directly:
 * it probes every enabled mcp.json server for the skills capability, reads skills/list
 * (or skills/get for a single URI), downloads each manifest file via resources/read,
 * verifies its SHA-256 digest and size, and materializes it into
 * `<agentDir>/mcp-skills/<server>/<skill>/…`. That directory is contributed as a skill
 * path via resources_discover and re-verified against the stored manifests on startup,
 * so synced skills behave like native pi skills after /reload.
 *
 * Usage: call the `mcp_skills_sync` tool (optionally with `server` or `uri`), then
 * `/reload` to pick up new or changed skills.
 */

import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { getAgentDir, type ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";
import { connectToServer, loadSkillsServerConfigs } from "./server-config.ts";
import { declaresSkillsExtension, getSkillEntry, listSkillEntries, syncSkillEntries, verifyCachedSkills, type ServerSyncResult, type SkillsClient } from "./sync.ts";

function cacheDir(): string {
	return join(getAgentDir(), "mcp-skills");
}

export default function (pi: ExtensionAPI) {
	pi.on("resources_discover", async () => {
		const dir = cacheDir();
		mkdirSync(dir, { recursive: true });
		// The spec requires disk caches to be re-verified; drop skills whose files changed.
		await verifyCachedSkills(dir).catch(() => {});
		return { skillPaths: [dir] };
	});

	pi.registerTool({
		name: "mcp_skills_sync",
		label: "Sync MCP Skills",
		description:
			"Sync skills served by MCP servers that declare the io.modelcontextprotocol/skills extension into pi's skill cache " +
			"(<agentDir>/mcp-skills), verifying every file's SHA-256 manifest digest. Skills become available as " +
			"/skill:<name> after /reload. Probes all enabled mcp.json servers; pass `server` to limit to one, " +
			"or `uri` (a skill://…/SKILL.md URI) to sync a single possibly unlisted skill via skills/get.",
		promptGuidelines: [
			"Use mcp_skills_sync when the user wants to load or refresh skills served by an MCP server; afterwards tell the user to run /reload.",
		],
		parameters: Type.Object({
			server: Type.Optional(Type.String({ description: "Only probe/sync this one MCP server from mcp.json." })),
			uri: Type.Optional(Type.String({ description: "Sync a single skill by its SKILL.md URI (skill://…/SKILL.md) via skills/get." })),
		}),
		async execute(_toolCallId, params, signal, _onUpdate, ctx) {
			const entries = loadSkillsServerConfigs(ctx.cwd, ctx.isProjectTrusted(), pi.getMcpServers());
			const selected = params.server ? entries.filter((entry) => entry.name === params.server) : entries;
			if (params.server && selected.length === 0) {
				return textResult(`mcp_skills_sync: no enabled MCP server named ${JSON.stringify(params.server)} in mcp.json.`, true);
			}

			const results: ServerSyncResult[] = [];
			for (const entry of selected) {
				if (signal?.aborted) break;
				const connected = await connectToServer(entry, ctx.cwd);
				if (!connected.ok) {
					results.push({ server: entry.name, skills: [], skipped: [], errors: [connected.error] });
					continue;
				}
				try {
					results.push(...(await syncOneServer(connected.server.client, entry.name, params.uri)));
				} catch (error) {
					results.push({ server: entry.name, skills: [], skipped: [], errors: [errorMessage(error)] });
				} finally {
					await connected.server.close();
				}
			}
			return summarize(results);
		},
	});
}

async function syncOneServer(
	client: SkillsClient,
	serverName: string,
	uri: string | undefined,
): Promise<ServerSyncResult[]> {
	if (uri) {
		const entry = await getSkillEntry(skillsClient, uri);
		return [await syncSkillEntries(skillsClient, serverName, cacheDir(), [entry])];
	}
	if (!declaresSkillsExtension(skillsClient)) {
		return [{ server: serverName, skills: [], skipped: ["does not declare io.modelcontextprotocol/skills"], errors: [] }];
	}
	const entries = await listSkillEntries(skillsClient);
	return [await syncSkillEntries(skillsClient, serverName, cacheDir(), entries)];
}

function summarize(results: ServerSyncResult[]) {
	const lines: string[] = [];
	let total = 0;
	for (const result of results) {
		total += result.skills.length;
		if (result.skills.length > 0) lines.push(`${result.server}: synced ${result.skills.sort().join(", ")}`);
		for (const skipped of result.skipped) lines.push(`${result.server}: skipped ${skipped}`);
		for (const error of result.errors) lines.push(`${result.server}: ERROR ${error}`);
	}
	const body = lines.length > 0 ? lines.join("\n") : "No skills servers found (no enabled MCP server declares io.modelcontextprotocol/skills).";
	return textResult(`${body}\n\n${total} skill(s) in ${cacheDir()}. Run /reload to load them as pi skills (/skill:<name>).`, false);
}

function textResult(text: string, isError: boolean) {
	return { content: [{ type: "text" as const, text }], details: undefined, ...(isError ? { isError: true } : {}) };
}

function errorMessage(error: unknown): string {
	return error instanceof Error ? error.message : String(error);
}

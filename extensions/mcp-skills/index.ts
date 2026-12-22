/**
 * mcp-skills — sync skills served by MCP servers (the io.modelcontextprotocol/skills
 * extension) so they load as native pi skills.
 *
 * Pi's built-in MCP client only speaks tools/resources, so this extension opens its own
 * connections with @earendil-works/pi-mcp and speaks the skills extension directly:
 * it probes every enabled mcp.json server for the skills capability, reads skills/list
 * (or skills/get for a single URI), downloads each manifest file via resources/read,
 * verifies its SHA-256 digest and size, and materializes it into a per-session tmp dir
 * (<os tmp>/pi-mcp-skills-XXXX/<server>/<skill>/…). That directory is contributed as a
 * skill path via resources_discover — synced once automatically at startup, so MCP
 * skills are available directly at startup; the mcp_skills_sync tool refreshes them
 * mid-session (then /reload). The tmp dir is removed on session shutdown; nothing is
 * persisted in the agent dir.
 *
 * Usage: at startup all skills-capable servers are synced automatically. Call the
 * mcp_skills_sync tool to refresh (optionally with `server` or `uri`), then `/reload`.
 */

import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";
import { disposeSessionCacheDir, sessionCacheDir } from "./session-cache.ts";
import { connectToServer, loadSkillsServerConfigs } from "./server-config.ts";
import { runServerSyncs } from "./sync-runner.ts";
import type { ServerSyncResult } from "./sync.ts";

export default function (pi: ExtensionAPI) {
	pi.on("resources_discover", async (event, ctx) => {
		const dir = sessionCacheDir();
		if (event.reason === "startup") {
			// Auto-sync all skills-capable servers, so their skills load with this startup.
			// Never let a sync failure break startup.
			const entries = loadSkillsServerConfigs(event.cwd, ctx.isProjectTrusted(), pi.getMcpServers());
			await runServerSyncs(entries, (entry) => connectToServer(entry, event.cwd), dir, undefined, ctx.signal).catch(() => {});
		}
		return { skillPaths: [dir] };
	});

	pi.on("session_shutdown", async () => {
		await disposeSessionCacheDir();
	});

	pi.registerTool({
		name: "mcp_skills_sync",
		label: "Sync MCP Skills",
		description:
			"Sync skills served by MCP servers that declare the io.modelcontextprotocol/skills extension into the per-session skill cache " +
			"(a tmp dir contributed as a pi skill path), verifying every file's SHA-256 manifest digest. Skills become available as " +
			"/skill:<name> after /reload. At startup all skills-capable servers are synced automatically; this tool refreshes them. " +
			"Probes all enabled mcp.json servers; pass `server` to limit to one, or `uri` (a skill://…/SKILL.md URI) to sync a single " +
			"possibly unlisted skill via skills/get.",
		promptGuidelines: [
			"MCP-served skills are synced automatically at startup; use mcp_skills_sync only to refresh them mid-session, then tell the user to run /reload.",
		],
		parameters: Type.Object({
			server: Type.Optional(Type.String({ description: "Only probe/sync this one MCP server from mcp.json." })),
			uri: Type.Optional(Type.String({ description: "Sync a single skill by its SKILL.md URI (skill://…/SKILL.md) via skills/get." })),
		}),
		async execute(_toolCallId, params, signal, _onUpdate, ctx) {
			const dir = sessionCacheDir();
			const entries = loadSkillsServerConfigs(ctx.cwd, ctx.isProjectTrusted(), pi.getMcpServers());
			const selected = params.server ? entries.filter((entry) => entry.name === params.server) : entries;
			if (params.server && selected.length === 0) {
				return textResult(`mcp_skills_sync: no enabled MCP server named ${JSON.stringify(params.server)} in mcp.json.`, true);
			}

			const results = await runServerSyncs(
				selected,
				(entry) => connectToServer(entry, ctx.cwd),
				dir,
				params.uri,
				signal ?? ctx.signal,
			);
			return summarize(results, dir);
		},
	});
}

function summarize(results: ServerSyncResult[], dir: string) {
	const lines: string[] = [];
	let total = 0;
	for (const result of results) {
		total += result.skills.length;
		if (result.skills.length > 0) lines.push(`${result.server}: synced ${result.skills.sort().join(", ")}`);
		for (const skipped of result.skipped) lines.push(`${result.server}: skipped ${skipped}`);
		for (const error of result.errors) lines.push(`${result.server}: ERROR ${error}`);
	}
	const body = lines.length > 0 ? lines.join("\n") : "No skills servers found (no enabled MCP server declares io.modelcontextprotocol/skills).";
	return textResult(`${body}\n\n${total} skill(s) in ${dir}. Run /reload to load them as pi skills (/skill:<name>).`, false);
}

function textResult(text: string, isError: boolean) {
	return { content: [{ type: "text" as const, text }], details: undefined, ...(isError ? { isError: true } : {}) };
}

/**
 * Which MCP servers to treat as skills servers, and how to connect to them.
 *
 * Auto-detection: every enabled server from the agent-level and (when the project is
 * trusted) project-level mcp.json, plus servers registered by extensions, is probed for
 * the io.modelcontextprotocol/skills capability; only servers that declare it are synced
 * (unless the caller names a server or URI explicitly).
 */

import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { CONFIG_DIR_NAME, getAgentDir } from "@earendil-works/pi-coding-agent";
import { McpClient, StdioTransport, StreamableHttpTransport, type McpTransport } from "@earendil-works/pi-mcp";
import { SKILLS_EXTENSION_ID } from "./sync.ts";

export interface SkillsServerEntry {
	name: string;
	config: Record<string, unknown>;
}

interface RawMcpJson {
	mcpServers?: Record<string, Record<string, unknown>>;
}

/** Load enabled servers from the agent mcp.json and, when trusted, the project .pi/mcp.json. */
export function loadSkillsServerConfigs(
	cwd: string,
	projectTrusted: boolean,
	extensionServers: SkillsServerEntry[],
): SkillsServerEntry[] {
	const merged = new Map<string, Record<string, unknown>>();

	const globalConfig = readMcpJson(join(getAgentDir(), "mcp.json"));
	for (const [name, config] of Object.entries(globalConfig)) merged.set(name, { ...config });

	if (projectTrusted) {
		const projectConfig = readMcpJson(join(cwd, CONFIG_DIR_NAME, "mcp.json"));
		for (const [name, config] of Object.entries(projectConfig)) {
			// A project entry with its own transport replaces the global one; a bare override
			// only changes enabled/exposure/toolExposure.
			if ("command" in config || "url" in config || "type" in config) {
				merged.set(name, { ...config });
			} else {
				merged.set(name, { ...merged.get(name), ...config });
			}
		}
	}

	for (const server of extensionServers) {
		if (!merged.has(server.name)) merged.set(server.name, { ...server.config });
	}

	return [...merged.entries()]
		.filter(([, config]) => config.enabled !== false)
		.map(([name, config]) => ({ name, config }));
}

/** Expand a leading `~` to the home directory, like pi's builtin MCP manager does for command/args/cwd. */
export function expandHomePath(value: string): string {
	if (value === "~") return homedir();
	if (value.startsWith("~/") || (process.platform === "win32" && value.startsWith("~\\"))) return join(homedir(), value.slice(2));
	return value;
}

/** `${VAR}` interpolation as in mcp.json. `!command` values are not executed here. */
export function interpolateEnv(value: string): string | undefined {
	if (value.startsWith("!")) return undefined;
	return value.replace(/\$\{([A-Za-z_][A-Za-z0-9_]*)\}/g, (_match, varName: string) => process.env[varName] ?? "");
}

export interface ConnectedSkillsServer {
	client: McpClient;
	close(): Promise<void>;
}

/**
 * Open a dedicated MCP connection to one server and complete the handshake.
 * OAuth/provider-auth servers are not supported here (pi's own connection holds those
 * tokens); callers get an error string.
 */
export async function connectToServer(
	entry: SkillsServerEntry,
	sessionCwd: string,
): Promise<{ ok: true; server: ConnectedSkillsServer } | { ok: false; error: string }> {
	const config = entry.config;
	const timeoutMs = typeof config.timeout === "number" ? config.timeout * 1000 : 60_000;

	let transport: McpTransport;
	if (typeof config.command === "string") {
		const env: Record<string, string> = {};
		for (const [key, value] of Object.entries((config.env as Record<string, string>) ?? {})) {
			const interpolated = interpolateEnv(value);
			if (interpolated === undefined) return { ok: false, error: `${entry.name}: env ${key} uses !command, not supported by direct sync` };
			env[key] = interpolated;
		}
		let cwd = sessionCwd;
		if (typeof config.cwd === "string") {
			cwd = resolve(sessionCwd, expandHomePath(config.cwd));
		}
		transport = new StdioTransport({
			command: expandHomePath(config.command),
			args: ((config.args as string[] | undefined) ?? []).map(expandHomePath),
			cwd,
			env,
		});
	} else if (typeof config.url === "string") {
		if (config.oauth !== undefined || config.auth !== undefined) {
			return { ok: false, error: `${entry.name}: OAuth/provider-auth servers cannot be synced over a direct connection` };
		}
		const headers: Record<string, string> = {};
		for (const [key, value] of Object.entries((config.headers as Record<string, string>) ?? {})) {
			const interpolated = interpolateEnv(value);
			if (interpolated === undefined) return { ok: false, error: `${entry.name}: header ${key} uses !command, not supported by direct sync` };
			headers[key] = interpolated;
		}
		transport = new StreamableHttpTransport({ url: config.url, headers });
	} else {
		return { ok: false, error: `${entry.name}: no command or url in config` };
	}

	const client = new McpClient({
		name: "tdder-mcp-skills",
		version: "0.1.0",
		// Declare the skills extension on the client side too: servers reject skills/list
		// with -32021 unless the client advertises io.modelcontextprotocol/skills.
		capabilities: { extensions: { [SKILLS_EXTENSION_ID]: {} } },
		requestTimeoutMs: timeoutMs,
		protocol: config.protocol === "2026-07-28" ? "2026-07-28" : "auto",
	});
	try {
		await client.connect(transport);
	} catch (error) {
		await client.close().catch(() => {});
		return { ok: false, error: `${entry.name}: connect failed: ${error instanceof Error ? error.message : String(error)}` };
	}
	return {
		ok: true,
		server: {
			client,
			close: async () => {
				await client.close().catch(() => {});
			},
		},
	};
}

function readMcpJson(path: string): Record<string, Record<string, unknown>> {
	if (!existsSync(path)) return {};
	try {
		const parsed = JSON.parse(readFileSync(path, "utf8")) as RawMcpJson;
		return parsed.mcpServers ?? {};
	} catch {
		return {};
	}
}

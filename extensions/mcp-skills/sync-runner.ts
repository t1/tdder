/**
 * The connect → sync → close loop over skills servers, shared by the mcp_skills_sync
 * tool and the automatic startup sync. The connector is injected so this module stays
 * free of pi/pi-mcp imports and unit-testable with fakes.
 */

import type { SkillsServerEntry } from "./server-config.ts";
import { syncOneServer, type SkillsClient, type ServerSyncResult } from "./sync.ts";

export interface ConnectedSkillsServer {
	client: SkillsClient;
	close(): Promise<void>;
}

export type ConnectResult = { ok: true; server: ConnectedSkillsServer } | { ok: false; error: string };

export type ConnectFn = (entry: SkillsServerEntry) => Promise<ConnectResult>;

/**
 * Sync every given server entry into cacheDir (all listed skills, or a single skill when
 * uri is given), connecting to the servers in parallel. Connect failures and per-server
 * sync errors are recorded as error results without affecting the other servers; entries
 * are skipped when signal is already aborted. Results keep the order of `entries`.
 */
export async function runServerSyncs(
	entries: SkillsServerEntry[],
	connect: ConnectFn,
	cacheDir: string,
	uri?: string,
	signal?: AbortSignal,
): Promise<ServerSyncResult[]> {
	const tasks = entries.map((entry) => syncOneEntry(entry, connect, cacheDir, uri, signal));
	const settled = await Promise.all(tasks);
	return settled.filter((result) => result !== undefined);
}

async function syncOneEntry(
	entry: SkillsServerEntry,
	connect: ConnectFn,
	cacheDir: string,
	uri: string | undefined,
	signal: AbortSignal | undefined,
): Promise<ServerSyncResult | undefined> {
	if (signal?.aborted) return undefined;
	const empty: ServerSyncResult = { server: entry.name, skills: [], skipped: [], errors: [] };
	let connected: ConnectResult;
	try {
		connected = await connect(entry);
	} catch (error) {
		empty.errors.push(errorMessage(error));
		return empty;
	}
	if (!connected.ok) {
		empty.errors.push(connected.error);
		return empty;
	}
	try {
		const results = await syncOneServer(connected.server.client, entry.name, cacheDir, uri);
		return results[0] ?? empty;
	} catch (error) {
		empty.errors.push(errorMessage(error));
		return empty;
	} finally {
		await connected.server.close();
	}
}

function errorMessage(error: unknown): string {
	return error instanceof Error ? error.message : String(error);
}

/**
 * Manifest verification helpers for the MCP skills extension.
 * Pure (node:crypto only) so they can be unit-tested without the pi runtime.
 */

import { createHash } from "node:crypto";

export interface ManifestFile {
	uri: string;
	digest: string;
	size: number;
}

const DIGEST_PATTERN = /^sha256:[0-9a-f]{64}$/;

export function sha256Hex(bytes: Uint8Array): string {
	return createHash("sha256").update(bytes).digest("hex");
}

/**
 * Check downloaded bytes against a manifest entry. Returns null when they match,
 * otherwise a human-readable reason. The digest covers the file's raw bytes.
 */
export function checkManifestFile(bytes: Uint8Array, expected: ManifestFile): string | null {
	if (typeof expected.size === "number" && expected.size !== bytes.length) {
		return `${expected.uri}: size mismatch (manifest ${expected.size}, got ${bytes.length})`;
	}
	if (typeof expected.digest !== "string" || !DIGEST_PATTERN.test(expected.digest)) {
		return `${expected.uri}: malformed digest ${JSON.stringify(expected.digest)}`;
	}
	const actual = `sha256:${sha256Hex(bytes)}`;
	if (actual !== expected.digest) {
		return `${expected.uri}: digest mismatch (manifest ${expected.digest}, got ${actual})`;
	}
	return null;
}

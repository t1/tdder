/**
 * Pure helpers for mapping MCP skill URIs to on-disk pi skills.
 * No pi imports here, so this module can be unit-tested without the pi runtime.
 *
 * URI shape per the MCP skills extension: `skill://<skill-path>/<file-path>` where
 * `<skill-path>` may contain an organizational prefix (`skill://acme/billing/refunds/SKILL.md`
 * is the skill `refunds`). The skill root is the SKILL.md URI without the `/SKILL.md`
 * suffix, and the skill name is the final segment of `<skill-path>`.
 */

import { resolve, sep } from "node:path";

export interface ParsedSkillMdUri {
	/** Skill root URI, e.g. "skill://acme/billing/refunds". No trailing slash. */
	rootUri: string;
	/** Full skill path below the scheme, e.g. "acme/billing/refunds". */
	skillPath: string;
	/** Skill name: final segment of the skill path. Must equal frontmatter.name. */
	name: string;
}

/** Sanitize a name to the Agent Skills spec: lowercase letters, digits, hyphens; at most 64 chars. */
export function sanitizeSkillName(name: string): string {
	const sanitized = name
		.toLowerCase()
		.replace(/[^a-z0-9-]+/g, "-")
		.replace(/-{2,}/g, "-")
		.replace(/^-+|-+$/g, "")
		.slice(0, 64)
		.replace(/-+$/g, "");
	return sanitized.length > 0 ? sanitized : "skill";
}

/**
 * Parse a SKILL.md resource URI into its skill root. Returns null for non-skill URIs,
 * URIs not ending in /SKILL.md, and URIs with unsafe segments (traversal, absolute
 * paths, backslashes, empty segments, percent-escapes that decode to separators).
 */
export function parseSkillMdUri(uri: string): ParsedSkillMdUri | null {
	if (!uri.startsWith("skill://")) return null;
	const decoded = decodeURIComponentSafe(uri.slice("skill://".length));
	if (!decoded.endsWith("/SKILL.md")) return null;
	const skillPath = decoded.slice(0, -"/SKILL.md".length);
	const segments = skillPath.split("/");
	if (segments.some((s) => s === "" || s === "." || s === ".." || s.includes("\\") || s.includes("\0"))) {
		return null;
	}
	const name = segments[segments.length - 1];
	return { rootUri: `skill://${segments.join("/")}`, skillPath: segments.join("/"), name };
}

/**
 * Path of a manifest file relative to its skill root, or null when the file URI is not
 * under the root. Both URIs are decoded and segment-validated first.
 */
export function relPathInSkill(rootUri: string, fileUri: string): string | null {
	if (!rootUri.startsWith("skill://") || !fileUri.startsWith("skill://")) return null;
	const root = decodeURIComponentSafe(rootUri.slice("skill://".length));
	const file = decodeURIComponentSafe(fileUri.slice("skill://".length));
	if (!file.startsWith(root + "/")) return null;
	const rel = file.slice(root.length + 1);
	const segments = rel.split("/");
	if (segments.some((s) => s === "" || s === "." || s === ".." || s.includes("\\") || s.includes("\0"))) {
		return null;
	}
	return segments.join("/");
}

/**
 * Resolve relPath under baseDir. Returns null when the result would escape baseDir.
 * Defense in depth on top of the URI segment checks.
 */
export function resolveInside(baseDir: string, relPath: string): string | null {
	const base = resolve(baseDir);
	const resolved = resolve(base, relPath);
	if (resolved !== base && !resolved.startsWith(base + sep)) return null;
	return resolved;
}

export interface FrontmatterInput {
	name: string;
	description: string;
}

/**
 * Ensure content starts with Agent Skills frontmatter. Spec-compliant servers send a
 * complete SKILL.md (and skills/list entries carry the frontmatter); for a raw resource
 * without frontmatter we synthesize it from the entry metadata so pi accepts the skill.
 */
export function ensureSkillFrontmatter(content: string, input: FrontmatterInput): string {
	if (content.startsWith("---")) return content;
	const description =
		input.description.replace(/\s+/g, " ").trim().slice(0, 1024) || `Skill ${input.name} synced from an MCP server`;
	return `---\nname: ${input.name}\ndescription: ${escapeYamlDoubleQuoted(description)}\n---\n\n${content}`;
}

function decodeURIComponentSafe(value: string): string {
	try {
		return decodeURIComponent(value);
	} catch {
		return value;
	}
}

function escapeYamlDoubleQuoted(value: string): string {
	return `"${value.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\r?\n/g, " ")}"`;
}

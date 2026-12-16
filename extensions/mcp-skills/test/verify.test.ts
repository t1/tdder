import { describe, expect, it } from "vitest";
import { checkManifestFile, sha256Hex } from "../verify.ts";

const bytes = new TextEncoder().encode("hello skill");
const digest = `sha256:${sha256Hex(bytes)}`;

describe("sha256Hex", () => {
	it("computes the lowercase hex SHA-256 of the bytes", () => {
		expect(sha256Hex(new TextEncoder().encode("hello skill"))).toMatch(/^[0-9a-f]{64}$/);
		expect(sha256Hex(new TextEncoder().encode(""))).toBe("e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855");
	});
});

describe("checkManifestFile", () => {
	it("accepts matching size and digest", () => {
		expect(checkManifestFile(bytes, { uri: "skill://a/SKILL.md", digest, size: bytes.length })).toBeNull();
	});

	it("rejects a size mismatch", () => {
		expect(checkManifestFile(bytes, { uri: "skill://a/SKILL.md", digest, size: bytes.length + 1 })).toContain("size mismatch");
	});

	it("rejects a digest mismatch", () => {
		const wrong = `sha256:${"0".repeat(64)}`;
		expect(checkManifestFile(bytes, { uri: "skill://a/SKILL.md", digest: wrong, size: bytes.length })).toContain("digest mismatch");
	});

	it("rejects malformed digests", () => {
		expect(checkManifestFile(bytes, { uri: "skill://a/SKILL.md", digest: "md5:abc", size: bytes.length })).toContain("malformed digest");
		expect(checkManifestFile(bytes, { uri: "skill://a/SKILL.md", digest: `sha256:${"A".repeat(64)}`, size: bytes.length })).toContain("malformed digest");
	});
});

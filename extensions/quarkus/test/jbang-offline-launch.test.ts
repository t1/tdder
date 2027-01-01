/**
 * The normal MCP launch must pass --offline to jbang so the alias resolves
 * from the local cache only: in sandboxed environments the catalog host
 * (raw.githubusercontent.com) is blocked, and a failed revalidation makes jbang
 * exit before the MCP handshake completes. --fresh (mcp-restart) conflicts
 * with offline mode, so the two flags must stay in exclusive branches.
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const src = readFileSync(resolve(import.meta.dirname, "../index.ts"), "utf8");

describe("startClient launches jbang --offline by default", () => {
  it("non-fresh launch passes --offline to jbang", () => {
    const idx = src.indexOf("function startClient(");
    assert.ok(idx >= 0, "startClient not found");
    const block = src.slice(idx, idx + 600);
    assert.ok(
      block.includes('"--offline"'),
      `startClient must pass "--offline" to jbang on a normal launch, got:\n${block}`,
    );
  });

  it("--offline is only in the non-fresh branch (--fresh conflicts with offline mode)", () => {
    const m = src.match(/const args = fresh \? (\[[^\]]*\]) : (\[[^\]]*\]);/);
    assert.ok(m, "startClient args ternary not found");
    assert.ok(!m[1].includes("--offline"), `--fresh branch must not use --offline, got: ${m[1]}`);
    assert.ok(m[2].includes('"--offline"'), `non-fresh branch must use --offline, got: ${m[2]}`);
  });
});

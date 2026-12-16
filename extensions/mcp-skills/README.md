# mcp-skills (pi only)

Syncs skills served by MCP servers over the
[MCP skills extension](https://modelcontextprotocol.io/extensions/skills/overview)
(`io.modelcontextprotocol/skills`) into pi's skill cache, so they load as native pi skills.

Pi's built-in MCP client only speaks tools and resources, so it cannot call `skills/list` /
`skills/get`. This extension therefore opens its **own** connections with
`@earendil-works/pi-mcp` and speaks the skills extension directly.

## How it works

1. **Auto-detection:** every enabled server from `~/.pi/agent/mcp.json` and (in trusted
   projects) `.pi/mcp.json`, plus extension-registered servers, is probed for the
   `io.modelcontextprotocol/skills` capability in `capabilities.extensions`. Only servers
   that declare it are treated as skills servers.
2. **Discovery:** `skills/list` (all pages) returns `Skill` entries — `uri`, the full
   `frontmatter`, and a `resources` manifest of `{ uri, digest: "sha256:…", size }` for
   SKILL.md plus every supporting file. A single possibly-unlisted skill can be synced
   by URI via `skills/get`.
3. **Verified materialization:** each manifest file is fetched with `resources/read` and
   its SHA-256 digest and byte size are checked before anything is written to
   `~/.pi/agent/mcp-skills/<server>/<skill>/…` (the path encodes the server identity, as the
   spec requires). The skill name is the final segment of the skill path and must equal
   `frontmatter.name`. Skills with `"dynamic"` resources are skipped (no stable digests),
   and the 512-file / 16 MiB per-skill limits are enforced.
4. **Loading:** the cache directory is contributed as a skill path via `resources_discover`
   and re-verified against the stored `manifest.json` digests on every startup (tampered
   cache entries are removed). After `/reload`, synced skills behave like local skills:
   routing descriptions in the system prompt and `/skill:<name>` commands.

## Usage

Call the `mcp_skills_sync` tool — optionally with `server` to probe only one server, or
`uri` (`skill://…/SKILL.md`) for a single skill — then run `/reload`.

Limitations: OAuth/provider-auth servers can't be synced over a direct connection (pi's own
connection holds those tokens), and `!command` env/header values are not executed.

## Tests

```bash
npm --prefix extensions/mcp-skills test
```

`skill-uri.ts`, `verify.ts`, and `sync.ts` are free of pi imports and unit-tested in
`test/` with a fake MCP client (no pi runtime needed).

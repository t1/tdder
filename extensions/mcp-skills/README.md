# mcp-skills (pi only)

Syncs skills served by MCP servers over the
[MCP skills extension](https://modelcontextprotocol.io/extensions/skills/overview)
(`io.modelcontextprotocol/skills`) into a per-session tmp dir, so they load as native pi
skills — automatically at startup, nothing persisted in the agent dir.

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
   `<os tmp>/pi-mcp-skills-XXXX/<server>/<skill>/…` (the path encodes the server identity,
   as the spec requires). The skill name is the final segment of the skill path and must
   equal `frontmatter.name`. Skills with `"dynamic"` resources are skipped (no stable
   digests), and the 512-file / 16 MiB per-skill limits are enforced.
4. **Loading:** at startup (`resources_discover` with reason `"startup"`) all
   skills-capable servers are synced automatically into the session tmp dir, which is
   then contributed as a skill path — so MCP skills are available directly at startup,
   with routing descriptions in the system prompt and `/skill:<name>` commands. The tmp
   dir is removed on `session_shutdown`. Since the cache is per-session and every file is
   digest-verified before it is written, nothing is persisted and no re-verification of a
   disk cache is needed.

## Usage

No action needed at startup — skills-capable servers are synced automatically. To refresh
mid-session, call the `mcp_skills_sync` tool — optionally with `server` to probe only one
server, or `uri` (`skill://…/SKILL.md`) for a single skill — then run `/reload`.

Limitations: OAuth/provider-auth servers can't be synced over a direct connection (pi's own
connection holds those tokens), and `!command` env/header values are not executed. Auto-sync
connects to every skills-capable server in parallel on each pi start (per-server connect
timeouts apply), so startup latency is bounded by the slowest server, not the sum.

## Tests

```bash
npm --prefix extensions/mcp-skills test
```

`skill-uri.ts`, `verify.ts`, `sync.ts`, `sync-runner.ts`, and `session-cache.ts` are free of
pi runtime imports and unit-tested in `test/` with a fake MCP client (no pi runtime needed).

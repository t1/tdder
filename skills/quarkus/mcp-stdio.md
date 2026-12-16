# Quarkus MCP Server over stdio

Patterns for Quarkus apps using `io.quarkiverse.mcp:quarkus-mcp-server-stdio`.
Load this when the project exposes an MCP server over stdio.

## Startup probing

A stdio MCP server never opens an HTTP port, so `quarkus_start` always ends with a
probe timeout ("MCP request timed out"). That is expected — verify startup via
`quarkus_logs` instead: `Installed features: [..., mcp-server-stdio, ...]`.

## Smoke-testing over stdio

Speak JSON-RPC on stdin/stdout of `java -jar target/quarkus-app/quarkus-run.jar`:

1. Send `initialize`, then the `notifications/initialized` notification.
2. Send requests with incrementing ids (`tools/call`, `resources/list`,
   `resources/read`, `resources/subscribe`, ...); match responses by id.
3. Read async server->client messages (`notifications/*`) separately from responses.
4. Keep the driver script **in the project** (e.g. `scripts/`), not in `/tmp` —
   temp files do not survive across agent sessions.

Minimal Python shape: spawn the process, a reader thread pushing parsed lines into a
queue, `call()` writes a request and drains the queue until the id matches (collecting
notifications on the way), `tool()` wraps `tools/call` and unwraps `result.content[0].text`.

## Live scenario testing

Unit tests do not cover protocol-level behavior — a semantics bug (e.g. a Turtle
keyword not mapped in a bridge) only surfaced in a live run. For MCP features, drive
realistic end-to-end scenarios against the running server:

- curate a graph (createSet, addTriple, SPARQL, format, validate),
- external file edit mid-session: mutation must CONFLICT, re-read self-heals,
  subscribed clients get `notifications/resources/updated`,
- two server processes sharing a file: cross-process visibility and session isolation.

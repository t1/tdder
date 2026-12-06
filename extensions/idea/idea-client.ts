// Vendored: pi's extension loader does not alias @earendil-works/pi-mcp, so the
// package is vendored into vendor/node_modules (see scripts/vendor-mcp-deps.mjs).
import http from "node:http";
import { Readable } from "node:stream";
import { McpClient, StreamableHttpTransport, type InitializeResult } from "./vendor/node_modules/@earendil-works/pi-mcp/dist/index.js";

/**
 * Proxy-aware fetch for sandboxed environments (e.g. sbx) where direct egress
 * to host-local services is blocked and traffic must go through the sandbox
 * gateway's HTTP proxy. Plain-HTTP requests are sent to the proxy in
 * absolute-form (like curl does); HTTPS and everything else falls through to
 * the global fetch. Node's fetch ignores HTTP_PROXY env vars, so the proxy
 * hop has to be explicit.
 */
export function createProxyFetch(proxyUrl: string, onlyHttpHosts?: string[]): typeof fetch {
  const proxy = new URL(proxyUrl);
  const baseFetch = globalThis.fetch.bind(globalThis);
  return (async (input: unknown, init: RequestInit = {}) => {
    const raw = typeof input === "string" ? input : input instanceof URL ? input.href : (input as Request).url;
    const url = new URL(raw);
    const hostMatch = !onlyHttpHosts || onlyHttpHosts.includes(url.host);
    if (url.protocol !== "http:" || !hostMatch) return baseFetch(input as Parameters<typeof fetch>[0], init);

    let body: Buffer | undefined;
    if (init.body != null) {
      const b = init.body;
      body = typeof b === "string" ? Buffer.from(b)
        : Buffer.isBuffer(b) ? b
        : Buffer.from(await new Response(b as BodyInit).arrayBuffer());
    }
    const headers: Record<string, string> = { host: url.host };
    for (const [k, v] of new Headers(init.headers)) headers[k] = v;
    if (body && !headers["content-length"]) headers["content-length"] = String(body.length);

    return new Promise<Response>((resolve, reject) => {
      const req = http.request(
        {
          host: proxy.hostname,
          port: proxy.port || 80,
          method: init.method ?? "GET",
          path: url.toString(), // absolute-form: tells the proxy where to connect
          headers,
        },
        (res) => {
          resolve(new Response(Readable.toWeb(res) as unknown as ReadableStream, {
            status: res.statusCode ?? 500,
            statusText: res.statusMessage ?? "",
            headers: res.headers as Record<string, string>,
          }));
        },
      );
      req.on("error", reject);
      if (init.signal) {
        if (init.signal.aborted) req.destroy(new Error("aborted"));
        else init.signal.addEventListener("abort", () => req.destroy(new Error("aborted")), { once: true });
      }
      if (body) req.write(body);
      req.end();
    });
  }) as typeof fetch;
}

export type ToolCallResult =
  | { kind: "ok"; content: unknown }
  | { kind: "project-not-open"; openProjects: string[] };

/**
 * A thin wrapper around pi-mcp's McpClient that injects projectPath and classifies
 * responses as ToolCallResult. Usable in both production (index.ts) and
 * e2e tests without going through the full extension.
 */
export class IdeaClient {
  private readonly raw: McpClient;

  constructor(
    private readonly baseUrl: string,
    private readonly projectPath: string,
    private readonly fetchFn?: typeof fetch,
  ) {
    this.raw = new McpClient({ name: "pi-idea", version: "0.1.0" });
  }

  get rawClient(): McpClient {
    return this.raw;
  }

  connect(): Promise<InitializeResult> {
    // The IDE's streamable-HTTP endpoint; the project is pinned server-side via header.
    return this.raw.connect(
      new StreamableHttpTransport({
        url: `${this.baseUrl}/stream`,
        headers: { IJ_MCP_SERVER_PROJECT_PATH: this.projectPath },
        ...(this.fetchFn ? { fetch: this.fetchFn } : {}),
      }),
    );
  }

  callTool(name: string, args: object = {}, timeoutMs?: number): Promise<ToolCallResult> {
    return callIdeaTool(this.raw, name, args, this.projectPath, timeoutMs);
  }

  close(): Promise<void> {
    return this.raw.close();
  }
}

export function createIdeaClient(baseUrl: string, projectPath: string, fetchFn?: typeof fetch): IdeaClient {
  return new IdeaClient(baseUrl, projectPath, fetchFn);
}

export function callIdeaTool(
  client: Pick<McpClient, "callTool">,
  name: string,
  args: object,
  projectPath: string,
  timeoutMs = 5000,
): Promise<ToolCallResult> {
  return client.callTool(name, { ...args, projectPath }, { timeoutMs }).then((result) => {
    if (result.isError) {
      const notOpen = classifyProjectNotOpen(result.content);
      if (notOpen) return notOpen;
    }
    return { kind: "ok" as const, content: result.content };
  });
}

function classifyProjectNotOpen(
  content: unknown,
): { kind: "project-not-open"; openProjects: string[] } | null {
  if (!Array.isArray(content)) return null;
  for (const item of content) {
    const text = (item as { text?: string }).text;
    if (typeof text !== "string") continue;
    const marker = '{"projects":';
    const idx = text.indexOf(marker);
    if (idx < 0) continue;
    try {
      const parsed = JSON.parse(text.slice(idx)) as {
        projects: Array<{ path: string }>;
      };
      return {
        kind: "project-not-open",
        openProjects: parsed.projects.map((p) => p.path),
      };
    } catch {
      // fall through to next item
    }
  }
  return null;
}

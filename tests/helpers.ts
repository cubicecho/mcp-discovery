import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { DiscoveredServer } from '../src/client/discover-server.ts';
import { type McpEndpoint, toMcpEndpoint } from '../src/mdns/browse.ts';

/** A Node HTTP server on a free loopback port; `close` stops it. */
export interface TestServer {
  origin: string;
  close: () => Promise<void>;
}

/**
 * An endpoint as `watchEndpoints` would report it.
 *
 * @param name - The instance name; the mDNS name is this plus `.local`.
 * @param [address] - The one address it announces.
 * @param [port] - The port it announces.
 * @param [txt] - Its TXT record; none, so every value is the default.
 * @returns The endpoint.
 */
export function mcpEndpoint(
  name: string,
  address = '192.168.1.20',
  port = 3000,
  txt: Record<string, string> = {},
): McpEndpoint {
  return toMcpEndpoint({ name, host: `${name}.local`, port, addresses: [address], txt });
}

/**
 * What a server said it is, for tests to start from.
 *
 * @param url - The endpoint asked.
 * @param [name] - The server's name.
 * @returns The description, as `server/discover` would give it.
 */
export function discovered(url: string, name = 'weather'): DiscoveredServer {
  return {
    url,
    method: 'server/discover',
    protocolVersions: ['2026-07-28'],
    serverInfo: { name, version: '1.2.0' },
    capabilities: { tools: {} },
    instructions: null,
    ttlMs: 60_000,
  };
}

/**
 * Starts a server whose handler errors become 500s.
 *
 * @param handler - Answers every request.
 * @param [host] - The address to listen on; `0.0.0.0` reaches it on the LAN.
 * @returns The server's origin, and how to close it.
 */
export async function startServer(
  handler: (request: IncomingMessage, response: ServerResponse) => void | Promise<void>,
  host = '127.0.0.1',
): Promise<TestServer> {
  const server = createServer((request, response) => {
    Promise.resolve(handler(request, response)).catch((error: unknown) => {
      response.writeHead(500);
      response.end(String(error));
    });
  });
  await new Promise<void>((resolve) => server.listen(0, host, resolve));
  const address: AddressInfo | string | null = server.address();
  if (address === null || typeof address === 'string') {
    throw new Error('A TCP listener reports an AddressInfo');
  }
  return {
    origin: `http://127.0.0.1:${address.port}`,
    close: () =>
      new Promise((resolve, reject) => {
        // A handler that never answers would otherwise hold close() open.
        server.closeAllConnections();
        server.close((error) => (error ? reject(error) : resolve()));
      }),
  };
}

/** A request the fake MCP server saw. */
export interface SeenRequest {
  method: string;
  headers: IncomingMessage['headers'];
  /** The JSON-RPC body, or null for a request without one. */
  body: { method?: string; params?: Record<string, unknown> } | null;
}

/** How the fake MCP server answers a JSON-RPC method: a status and body, or a result. */
export type FakeAnswer =
  | { result: unknown; sse?: boolean; headers?: Record<string, string> }
  | { error: { code: number; message: string } }
  | { status: number }
  | { raw: string };

/**
 * Starts a fake streamable-HTTP MCP endpoint that answers each JSON-RPC method as told and records requests.
 *
 * @param answers - The answer to each method; a method not listed gets a "method not found" error.
 * @param [host] - The address to listen on; `0.0.0.0` reaches it on the LAN.
 * @returns The server, its endpoint URL, and every request it saw.
 */
export async function startMcpServer(answers: Readonly<Record<string, FakeAnswer>>, host = '127.0.0.1') {
  const seen: SeenRequest[] = [];
  const server = await startServer(async (request, response) => {
    let text = '';
    for await (const chunk of request) {
      text += chunk;
    }
    const body = text === '' ? null : (JSON.parse(text) as SeenRequest['body']);
    seen.push({ method: request.method ?? '', headers: request.headers, body });
    if (body === null) {
      response.writeHead(200);
      response.end();
      return;
    }
    const answer = answers[body.method ?? ''] ?? { error: { code: -32601, message: 'Method not found' } };
    if ('raw' in answer) {
      response.writeHead(200, { 'Content-Type': 'text/event-stream' });
      response.end(answer.raw);
      return;
    }
    if ('status' in answer) {
      response.writeHead(answer.status);
      response.end();
      return;
    }
    const message = JSON.stringify({ jsonrpc: '2.0', id: 1, ...answer });
    const isStream = 'result' in answer && answer.sse === true;
    const extraHeaders = 'result' in answer ? answer.headers : undefined;
    response.writeHead(200, {
      'Content-Type': isStream ? 'text/event-stream' : 'application/json',
      ...extraHeaders,
    });
    response.end(isStream ? `event: message\ndata: ${message}\n\n` : message);
  }, host);
  return { ...server, url: `${server.origin}/mcp`, seen };
}

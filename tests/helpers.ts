import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { createServerCard, type ServerCard, TRANSPORT_STREAMABLE_HTTP } from '../src/card/server-card.ts';
import { type McpHost, toMcpHost } from '../src/mdns/browse.ts';

/**
 * A small valid card for tests to start from.
 *
 * @param [name] - The card's reverse-DNS name.
 * @returns The card, with one streamable-HTTP remote.
 */
export function sampleCard(name = 'io.github.cubicecho/weather'): ServerCard {
  return createServerCard({
    name,
    version: '1.2.0',
    description: 'Weather forecasts.',
    remotes: [{ type: TRANSPORT_STREAMABLE_HTTP, url: 'https://example.com/mcp' }],
  });
}

/** A Node HTTP server on a free loopback port; `close` stops it. */
export interface TestServer {
  origin: string;
  close: () => Promise<void>;
}

/**
 * A host as `watchHosts` would report it, with no TXT record, so every path is the default.
 *
 * @param name - The instance name; the mDNS name is this plus `.local`.
 * @param [address] - The one address it announces.
 * @param [port] - The port it announces.
 * @returns The host.
 */
export function mcpHost(name: string, address = '192.168.1.20', port = 3000): McpHost {
  return toMcpHost({ name, host: `${name}.local`, port, addresses: [address], txt: {} });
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

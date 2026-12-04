import { describe, expect, it } from 'vitest';
import { advertise } from '../../src/mdns/advertise.ts';
import { findEndpoints, type McpEndpoint, watchEndpoints } from '../../src/mdns/browse.ts';
import type { LanServer } from '../../src/mdns/server-tracker.ts';
import { watchServers } from '../../src/mdns/watch-servers.ts';
import { startMcpServer } from '../helpers.ts';

// Real multicast on this machine's network. Hosted CI runners don't reliably route it, so it runs locally only.
const isCi = process.env.CI === 'true';

/**
 * A promise and the function that settles it.
 *
 * @typeParam T - What the promise resolves to.
 * @returns The promise and its `resolve`.
 */
function deferred<T>() {
  let resolve: (value: T) => void = () => undefined;
  const promise = new Promise<T>((settle) => {
    resolve = settle;
  });
  return { promise, resolve };
}

describe.skipIf(isCi)('advertise and browse over real mDNS', () => {
  const name = `mcp-discovery-test-${process.pid}`;

  it('finds an advertised endpoint in a timed browse', async () => {
    const advertisement = await advertise({ name, port: 45_123, path: '/mcp/w/test', requiredHeaders: ['X-Api-Key'] });
    try {
      const found = (await findEndpoints({ browseMs: 1500 })).find((endpoint) => endpoint.name === name);
      expect(found).toMatchObject({ port: 45_123, txt: { path: '/mcp/w/test', requiredHeaders: ['X-Api-Key'] } });
      expect(found?.url).toMatch(/:45123\/mcp\/w\/test$/);
    } finally {
      await advertisement.stop();
    }
  }, 15_000);

  it('reports a watched endpoint coming up and saying goodbye', async () => {
    const up = deferred<McpEndpoint>();
    const down = deferred<McpEndpoint>();
    const watch = await watchEndpoints({
      onUp: (endpoint) => endpoint.name === name && up.resolve(endpoint),
      onDown: (endpoint) => endpoint.name === name && down.resolve(endpoint),
    });
    try {
      const advertisement = await advertise({ name, port: 45_124 });
      await expect(up.promise).resolves.toMatchObject({ port: 45_124 });
      await advertisement.stop();
      await expect(down.promise).resolves.toMatchObject({ name });
    } finally {
      await watch.stop();
    }
  }, 15_000);

  it('finds a server end to end: advertised over mDNS, described by server/discover', async () => {
    // The advertising side: an MCP endpoint that answers server/discover, announced under its own name.
    const mcp = await startMcpServer(
      {
        'server/discover': {
          result: {
            supportedVersions: ['2026-07-28'],
            capabilities: { tools: {} },
            _meta: { 'io.modelcontextprotocol/serverInfo': { name: 'skills', version: '1.0.0' } },
            ttlMs: 60_000,
          },
        },
      },
      '0.0.0.0',
    );
    const port = Number(new URL(mcp.origin).port);
    const advertisement = await advertise({ name: `${name}-skills`, port });

    // The discovering side, as the router would run it.
    const up = deferred<LanServer>();
    const watch = await watchServers({
      onUp: (server) => server.key === `${name}-skills` && up.resolve(server),
    });
    try {
      const server = await up.promise;
      expect(server.discovered?.serverInfo.name).toBe('skills');
      expect(server.connection.url).toMatch(new RegExp(`:${port}/mcp$`));
      expect(server.connection.requiredHeaders).toEqual([]);
    } finally {
      await watch.stop();
      await advertisement.stop();
      await mcp.close();
    }
  }, 15_000);
});

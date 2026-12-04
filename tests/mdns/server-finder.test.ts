import { describe, expect, it, vi } from 'vitest';
import { createServerFinder, type ServerFinderDeps } from '../../src/mdns/server-finder.ts';
import type { LanServer, ServerWatchHandlers } from '../../src/mdns/server-tracker.ts';
import { discovered, mcpEndpoint } from '../helpers.ts';

const OWN_NAME = 'MCP Router on nas';
const OWN_DOOR = 'MCP Router on nas (team)';

/**
 * A found server advertised under the given name.
 *
 * @param name - Its instance name.
 * @param [endpoint] - Its announcement; one on 192.168.1.5 by default.
 * @returns The server.
 */
function lanServer(name: string, endpoint = mcpEndpoint(name, '192.168.1.5')): LanServer {
  return {
    key: name,
    endpoint,
    discovered: discovered(endpoint.url),
    connection: { url: endpoint.url, requiredHeaders: [] },
  };
}

/**
 * A finder over a fake watcher, with the setting and the network under the test's control.
 *
 * @param [overrides] - Dependencies to replace.
 * @returns The finder, the setting, the handlers each watch was given, and the fakes.
 */
function setup(overrides: Partial<ServerFinderDeps> = {}) {
  const setting = { on: true };
  const stop = vi.fn(async () => undefined);
  const network: ServerWatchHandlers[] = [];
  const watch = vi.fn(async (handlers: ServerWatchHandlers) => {
    network.push(handlers);
    return { stop };
  });
  const log = vi.fn();
  const finder = createServerFinder({
    isWanted: () => setting.on,
    ownInstanceNames: () => [OWN_NAME, OWN_DOOR],
    log,
    watch,
    ...overrides,
  });
  return { finder, setting, network, stop, watch, log };
}

describe('createServerFinder', () => {
  it('watches only while wanted, and starts one watch', async () => {
    const { finder, setting, watch, stop } = setup();
    setting.on = false;
    await finder.sync();
    expect(watch).not.toHaveBeenCalled();
    setting.on = true;
    await finder.sync();
    await finder.sync();
    expect(watch).toHaveBeenCalledTimes(1);
    expect(finder.isWatching()).toBe(true);
    setting.on = false;
    await finder.sync();
    expect(stop).toHaveBeenCalledTimes(1);
    expect(finder.isWatching()).toBe(false);
  });

  it('holds what is found until it goes', async () => {
    const { finder, network } = setup();
    await finder.sync();
    const server = lanServer('Skills on nas');
    network[0]?.onUp?.(server);
    expect(finder.servers()).toEqual([server]);
    network[0]?.onDown?.(server);
    expect(finder.servers()).toEqual([]);
  });

  it('leaves out each of its own endpoints, and what the host declines', async () => {
    const onUp = vi.fn();
    const { finder, network } = setup({
      isOffered: (server) => server.discovered?.serverInfo.name !== 'router',
      onUp,
    });
    await finder.sync();
    network[0]?.onUp?.(lanServer(OWN_NAME));
    network[0]?.onUp?.(lanServer(OWN_DOOR));
    const otherRouter = lanServer('Other Router');
    network[0]?.onUp?.({ ...otherRouter, discovered: discovered(otherRouter.connection.url, 'router') });
    expect(finder.servers()).toEqual([]);
    expect(onUp).not.toHaveBeenCalled();
  });

  it('skips an endpoint this machine announces on its own port, whatever its name', async () => {
    const { finder, network } = setup({ ownPort: () => 3000 });
    await finder.sync();
    const loopback = '127.0.0.1';
    network[0]?.onUp?.(lanServer('Renamed Router', mcpEndpoint('Renamed Router', loopback, 3000)));
    network[0]?.onUp?.(lanServer('Skills on this machine', mcpEndpoint('Skills on this machine', loopback, 8080)));
    expect(finder.servers().map(({ key }) => key)).toEqual(['Skills on this machine']);
  });

  it('drops a known server that stops being one to offer', async () => {
    const { finder, network } = setup({ isOffered: (server) => server.discovered !== null });
    await finder.sync();
    network[0]?.onUp?.(lanServer('Skills on nas'));
    network[0]?.onUp?.({ ...lanServer('Skills on nas'), discovered: null });
    expect(finder.servers()).toEqual([]);
  });

  it('reports each offered server, again when it changes', async () => {
    const onUp = vi.fn();
    const { finder, network } = setup({ onUp });
    await finder.sync();
    const server = lanServer('Skills on nas');
    network[0]?.onUp?.(server);
    network[0]?.onUp?.(server);
    expect(onUp).toHaveBeenCalledTimes(2);
  });

  it('forgets everything when it stops, and ignores the stopped watch', async () => {
    const { finder, setting, network } = setup();
    await finder.sync();
    network[0]?.onUp?.(lanServer('Skills on nas'));
    setting.on = false;
    await finder.sync();
    expect(finder.servers()).toEqual([]);
    setting.on = true;
    await finder.sync();
    network[0]?.onUp?.(lanServer('Late on nas'));
    expect(finder.servers()).toEqual([]);
    network[1]?.onUp?.(lanServer('Skills on nas'));
    network[0]?.onDown?.(lanServer('Skills on nas'));
    expect(finder.servers()).toHaveLength(1);
  });

  it('acts on the setting as it is when a queued sync runs', async () => {
    const { finder, setting, watch } = setup();
    const first = finder.sync();
    setting.on = false;
    await Promise.all([first, finder.sync()]);
    expect(watch).not.toHaveBeenCalled();
  });

  it('stops a watch that was still starting when it was closed', async () => {
    const { finder, watch, stop } = setup();
    let finishStart: () => void = () => undefined;
    watch.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finishStart = () => resolve({ stop });
        }),
    );
    const starting = finder.sync();
    const closing = finder.close();
    await vi.waitFor(() => expect(watch).toHaveBeenCalledTimes(1));
    finishStart();
    await Promise.all([starting, closing]);
    expect(stop).toHaveBeenCalledTimes(1);
    expect(finder.isWatching()).toBe(false);
  });

  it('logs a watch that fails, carries on, and tries again on the next sync', async () => {
    const { finder, watch, log } = setup();
    watch.mockRejectedValueOnce(new Error('multicast is blocked'));
    await finder.sync();
    expect(log).toHaveBeenCalledWith('LAN discovery: could not watch: multicast is blocked');
    await finder.sync();
    expect(finder.isWatching()).toBe(true);
  });

  it('logs what the watch could not read', async () => {
    const { finder, network, log } = setup();
    await finder.sync();
    network[0]?.onError?.(new Error('server/discover timed out'));
    expect(log).toHaveBeenCalledWith('LAN discovery: server/discover timed out');
  });
});

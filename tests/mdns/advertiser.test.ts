import type { Advertisement } from '@cubicecho/discovery-core/mdns';
import { describe, expect, it, vi } from 'vitest';
import type { AdvertiseOptions } from '../../src/mdns/advertise.ts';
import { createAdvertiser } from '../../src/mdns/advertiser.ts';

/**
 * An advertiser over a fake announcer, with the setting and the endpoints under the test's control.
 *
 * @returns The advertiser, the setting, the endpoints, the fakes, and which names were stopped.
 */
function setup() {
  const setting = { on: false };
  const endpoints: AdvertiseOptions[] = [
    { name: 'Router on nas', port: 3000, path: '/mcp' },
    { name: 'Router on nas: w/team', port: 3000, path: '/mcp/w/team', requiredHeaders: ['Authorization'] },
  ];
  const stopped: string[] = [];
  const start = vi.fn(
    async (options: AdvertiseOptions): Promise<Advertisement> => ({
      stop: async () => {
        stopped.push(options.name);
      },
    }),
  );
  const log = vi.fn();
  const advertiser = createAdvertiser({ isWanted: () => setting.on, endpoints: () => endpoints, log, start });
  return { advertiser, setting, endpoints, start, stopped, log };
}

/**
 * The names a fake announcer was asked to start, in order.
 *
 * @param start - The fake.
 * @returns The names.
 */
function startedNames(start: ReturnType<typeof setup>['start']): string[] {
  return start.mock.calls.map(([options]) => options.name);
}

describe('createAdvertiser', () => {
  it('announces nothing while the setting is off', async () => {
    const { advertiser, start } = setup();
    await advertiser.sync();
    expect(start).not.toHaveBeenCalled();
  });

  it('announces each endpoint once, and stops them all when the setting turns off', async () => {
    const { advertiser, setting, start, stopped } = setup();
    setting.on = true;
    await advertiser.sync();
    await advertiser.sync();
    expect(startedNames(start)).toEqual(['Router on nas', 'Router on nas: w/team']);
    expect(start).toHaveBeenCalledWith(expect.objectContaining({ requiredHeaders: ['Authorization'] }));
    setting.on = false;
    await advertiser.sync();
    expect(stopped.sort()).toEqual(['Router on nas', 'Router on nas: w/team']);
  });

  it('follows an endpoint added, removed or changed, and leaves the others alone', async () => {
    const { advertiser, setting, endpoints, start, stopped } = setup();
    setting.on = true;
    await advertiser.sync();
    endpoints.splice(1, 1, { name: 'Router on nas: w/ops', port: 3000, path: '/mcp/w/ops' });
    endpoints[0] = { name: 'Router on nas', port: 4000, path: '/mcp' };
    await advertiser.sync();
    expect(stopped.sort()).toEqual(['Router on nas', 'Router on nas: w/team']);
    expect(startedNames(start).slice(2).sort()).toEqual(['Router on nas', 'Router on nas: w/ops']);
  });

  it('never announces an endpoint twice, even when a sync arrives mid-start', async () => {
    const { advertiser, setting, endpoints, start } = setup();
    endpoints.splice(1);
    let finishStart: () => void = () => undefined;
    start.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finishStart = () => resolve({ stop: async () => undefined });
        }),
    );
    setting.on = true;
    const first = advertiser.sync();
    const second = advertiser.sync();
    await vi.waitFor(() => expect(start).toHaveBeenCalledTimes(1));
    finishStart();
    await Promise.all([first, second]);
    expect(start).toHaveBeenCalledTimes(1);
  });

  it('acts on the setting as it is when a queued sync runs', async () => {
    const { advertiser, setting, start } = setup();
    setting.on = true;
    const first = advertiser.sync();
    setting.on = false;
    await Promise.all([first, advertiser.sync()]);
    expect(start).not.toHaveBeenCalled();
  });

  it('logs an endpoint that could not be announced, keeps the others, and tries it again next sync', async () => {
    const { advertiser, setting, start, log } = setup();
    start.mockRejectedValueOnce(new Error('the name may already be in use'));
    setting.on = true;
    await advertiser.sync();
    expect(log).toHaveBeenCalledWith(
      'LAN discovery: could not advertise "Router on nas": the name may already be in use',
    );
    await advertiser.sync();
    expect(startedNames(start)).toEqual(['Router on nas', 'Router on nas: w/team', 'Router on nas']);
  });

  it('stops everything on close, whatever the setting says', async () => {
    const { advertiser, setting, stopped } = setup();
    setting.on = true;
    await advertiser.sync();
    await advertiser.close();
    expect(stopped).toHaveLength(2);
  });
});

describe('createAdvertiser, when the host gets things wrong', () => {
  it('announces a repeated name once, and stops it on close', async () => {
    const stopped: number[] = [];
    const start = vi.fn(
      async (options: AdvertiseOptions): Promise<Advertisement> => ({
        stop: async () => {
          stopped.push(options.port);
        },
      }),
    );
    const log = vi.fn();
    const advertiser = createAdvertiser({
      isWanted: () => true,
      endpoints: () => [
        { name: 'A', port: 1 },
        { name: 'A', port: 2 },
      ],
      log,
      start,
    });
    await advertiser.sync();
    await advertiser.sync();
    await advertiser.close();
    expect(start).toHaveBeenCalledTimes(1);
    expect(stopped).toEqual([1]);
    expect(log).toHaveBeenCalledWith('LAN discovery: "A" is listed twice; advertising the first');
  });

  it('logs a stop that fails, and still starts what changed', async () => {
    const endpoints: AdvertiseOptions[] = [{ name: 'A', port: 1 }];
    const start = vi.fn(
      async (): Promise<Advertisement> => ({
        stop: async () => {
          throw new Error('socket closed');
        },
      }),
    );
    const log = vi.fn();
    const advertiser = createAdvertiser({ isWanted: () => true, endpoints: () => endpoints, log, start });
    await advertiser.sync();
    endpoints[0] = { name: 'A', port: 2 };
    await expect(advertiser.sync()).resolves.toBeUndefined();
    expect(log).toHaveBeenCalledWith('LAN discovery: could not stop advertising "A": socket closed');
    expect(start).toHaveBeenLastCalledWith(expect.objectContaining({ port: 2 }));
  });

  it('does not restart an endpoint whose options only changed order', async () => {
    let endpoint: AdvertiseOptions = { name: 'A', port: 1, requiredHeaders: ['X-A', 'X-B'] };
    const start = vi.fn(async (): Promise<Advertisement> => ({ stop: async () => undefined }));
    const advertiser = createAdvertiser({ isWanted: () => true, endpoints: () => [endpoint], log: vi.fn(), start });
    await advertiser.sync();
    endpoint = { requiredHeaders: ['X-B', 'X-A'], port: 1, name: 'A', path: '/mcp' };
    await advertiser.sync();
    expect(start).toHaveBeenCalledTimes(1);
  });
});

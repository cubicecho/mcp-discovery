import type { Advertisement } from '@cubicecho/discovery-core/mdns';
import { describe, expect, it, vi } from 'vitest';
import type { AdvertiseOptions } from '../../src/mdns/advertise.ts';
import { createAdvertiser } from '../../src/mdns/advertiser.ts';

// How the advertiser queues, retries and logs is discovery-core's (createEndpointsAdvertiser), tested there. These
// cover what this package adds: which option changes restart an endpoint.

/**
 * An advertiser over a fake announcer, announcing one endpoint the test can change.
 *
 * @param first - The endpoint's options at the start.
 * @returns The advertiser, a setter for the endpoint, and the fake announcer.
 */
function setup(first: AdvertiseOptions) {
  let endpoint = first;
  const start = vi.fn(async (_options: AdvertiseOptions): Promise<Advertisement> => ({ stop: async () => undefined }));
  const advertiser = createAdvertiser({ isWanted: () => true, endpoints: () => [endpoint], log: vi.fn(), start });
  const change = (next: AdvertiseOptions) => {
    endpoint = next;
  };
  return { advertiser, change, start };
}

describe('createAdvertiser', () => {
  it('announces with the endpoint’s options, required headers included', async () => {
    const { advertiser, start } = setup({ name: 'A', port: 1, requiredHeaders: ['Authorization'] });
    await advertiser.sync();
    expect(start).toHaveBeenCalledWith(expect.objectContaining({ name: 'A', requiredHeaders: ['Authorization'] }));
  });

  it('does not restart an endpoint whose options only changed order or spelled out a default', async () => {
    const { advertiser, change, start } = setup({ name: 'A', port: 1, requiredHeaders: ['X-A', 'X-B'] });
    await advertiser.sync();
    change({ requiredHeaders: ['X-B', 'X-A'], port: 1, name: 'A', path: '/mcp', tls: false });
    await advertiser.sync();
    expect(start).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['port', { port: 2 }],
    ['path', { path: '/mcp/w/team' }],
    ['tls', { tls: true }],
    ['required headers', { requiredHeaders: ['X-C'] }],
    ['host', { host: 'other.local' }],
  ])('restarts an endpoint whose %s changed', async (_what, difference) => {
    const { advertiser, change, start } = setup({ name: 'A', port: 1 });
    await advertiser.sync();
    change({ name: 'A', port: 1, ...difference });
    await advertiser.sync();
    expect(start).toHaveBeenCalledTimes(2);
  });
});

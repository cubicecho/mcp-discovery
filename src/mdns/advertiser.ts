/**
 * Keeping one mDNS announcement per MCP endpoint in step with settings that can change while the process runs.
 */

import {
  type Advertisement,
  type Advertiser,
  createEndpointsAdvertiser,
  type EndpointsAdvertiserDeps,
} from '@cubicecho/discovery-core/mdns';
import { type AdvertiseOptions, advertise } from './advertise.ts';
import { DEFAULT_ENDPOINT_PATH } from './txt-record.ts';

export type { Advertiser };

/** What the advertiser needs from its host. */
export interface AdvertiserDeps extends Omit<EndpointsAdvertiserDeps<AdvertiseOptions>, 'fingerprint' | 'start'> {
  /**
   * Starts one announcement; replaced in tests.
   *
   * @defaultValue `advertise`
   */
  start?: (options: AdvertiseOptions) => Promise<Advertisement>;
}

/**
 * What an endpoint announces, the same however its options were written, to tell when it changed.
 *
 * @param endpoint - Its options.
 * @returns The fields that go into the announcement, defaults filled in, as JSON.
 */
function fingerprintOf(endpoint: AdvertiseOptions): string {
  const { port, path = DEFAULT_ENDPOINT_PATH, tls = false, requiredHeaders = [], host = null } = endpoint;
  return JSON.stringify([port, path, tls, [...requiredHeaders].sort(), host]);
}

/**
 * An advertiser that announces nothing until the first `sync`.
 *
 * @param deps - The setting, the endpoints, the log and optionally the announcer of one endpoint.
 * @returns The advertiser.
 *
 * @remarks
 * discovery-core's `createEndpointsAdvertiser`, announcing with `advertise`. Calls run one after another, so a quick
 * on-off-on never announces an endpoint twice. An endpoint whose options changed (its port, path, TLS, required
 * headers or host) is stopped and announced again. One that could not be announced (its name is taken, multicast is
 * blocked) is logged, and the next `sync` tries it again; the others are unaffected.
 */
export function createAdvertiser(deps: AdvertiserDeps): Advertiser {
  return createEndpointsAdvertiser({
    ...deps,
    fingerprint: fingerprintOf,
    start: deps.start ?? ((options) => advertise(options)),
  });
}

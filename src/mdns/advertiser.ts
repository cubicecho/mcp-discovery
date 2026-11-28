/**
 * Keeping an mDNS announcement in step with a setting that can change while the process runs.
 */

import {
  type Advertisement,
  type Advertiser,
  type AdvertiserDeps as CoreAdvertiserDeps,
  createAdvertiser as createCoreAdvertiser,
} from '@cubicecho/discovery-core/mdns';
import { type AdvertiseOptions, advertise } from './advertise.ts';

/** What the advertiser needs from its host. */
export interface AdvertiserDeps extends Omit<CoreAdvertiserDeps<AdvertiseOptions>, 'start'> {
  /**
   * Starts an announcement; replaced in tests.
   *
   * @defaultValue `advertise`
   */
  start?: (options: AdvertiseOptions) => Promise<Advertisement>;
}

/**
 * An advertiser that announces nothing until the first `sync`.
 *
 * @param deps - The setting, what to announce, the log and optionally the announcer.
 * @returns The advertiser.
 *
 * @remarks
 * Calls run one after another, so a quick on-off-on never runs two announcements. One that fails (the name is
 * taken, multicast is blocked) is logged and the host carries on; the next `sync` tries again.
 */
export function createAdvertiser(deps: AdvertiserDeps): Advertiser {
  return createCoreAdvertiser({ ...deps, start: deps.start ?? ((options) => advertise(options)) });
}

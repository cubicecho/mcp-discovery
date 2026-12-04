/**
 * Keeping one mDNS announcement per MCP endpoint in step with settings that can change while the process runs.
 */

import type { Advertisement } from '@cubicecho/discovery-core/mdns';
import { type AdvertiseOptions, advertise } from './advertise.ts';

/** What every line the advertiser logs starts with. */
const LOG_PREFIX = 'LAN discovery: ';

/** What the advertiser needs from its host. */
export interface AdvertiserDeps {
  /** Whether to announce at all; read on every `sync`, so it can follow a live setting. */
  isWanted: () => boolean;
  /**
   * Every endpoint to announce, each under its own name; read on every `sync`, so an endpoint added, removed or
   * changed (its port, path or required headers) follows.
   */
  endpoints: () => readonly AdvertiseOptions[];
  /** Told when an announcement starts or stops, and why one could not start. */
  log: (message: string) => void;
  /**
   * Starts one announcement; replaced in tests.
   *
   * @defaultValue `advertise`
   */
  start?: (options: AdvertiseOptions) => Promise<Advertisement>;
}

/** Keeps the announcements in step with `isWanted()` and `endpoints()`. */
export interface Advertiser {
  /** Starts, stops or restarts announcements to match `isWanted()` and `endpoints()` as they are when this call runs. */
  sync: () => Promise<void>;
  /** Stops every announcement; call on shutdown, so browsers drop the endpoints at once. */
  close: () => Promise<void>;
}

/** An announcement that is out, and what it announced. */
interface Running {
  /** Its options as JSON, to tell when the endpoint changed. */
  fingerprint: string;
  advertisement: Advertisement;
}

/**
 * What a failed start says, for the log.
 *
 * @param error - What starting threw.
 * @returns Its message.
 */
function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/**
 * An advertiser that announces nothing until the first `sync`.
 *
 * @param deps - The setting, the endpoints, the log and optionally the announcer of one endpoint.
 * @returns The advertiser.
 *
 * @remarks
 * Calls run one after another, so a quick on-off-on never announces an endpoint twice. An endpoint whose options
 * changed is stopped and announced again. One that could not be announced (its name is taken, multicast is
 * blocked) is logged, and the next `sync` tries it again; the others are unaffected.
 */
export function createAdvertiser(deps: AdvertiserDeps): Advertiser {
  const start = deps.start ?? ((options) => advertise(options));
  const running = new Map<string, Running>();
  let queue: Promise<void> = Promise.resolve();

  const stopOne = async (name: string): Promise<void> => {
    const current = running.get(name);
    if (current === undefined) {
      return;
    }
    running.delete(name);
    await current.advertisement.stop();
    deps.log(`${LOG_PREFIX}stopped advertising "${name}"`);
  };

  const startOne = async (options: AdvertiseOptions, fingerprint: string): Promise<void> => {
    try {
      const advertisement = await start({
        onError: (error) => deps.log(`${LOG_PREFIX}${error.message}`),
        ...options,
      });
      running.set(options.name, { fingerprint, advertisement });
      deps.log(`${LOG_PREFIX}advertising "${options.name}" on port ${options.port}`);
    } catch (error) {
      deps.log(`${LOG_PREFIX}could not advertise "${options.name}": ${messageOf(error)}`);
    }
  };

  const apply = async (): Promise<void> => {
    const wanted = deps.isWanted() ? deps.endpoints() : [];
    const fingerprints = new Map(wanted.map((endpoint) => [endpoint.name, JSON.stringify(endpoint)]));
    const stale = [...running].filter(([name, { fingerprint }]) => fingerprints.get(name) !== fingerprint);
    await Promise.all(stale.map(([name]) => stopOne(name)));
    const missing = wanted.filter((endpoint) => running.has(endpoint.name) === false);
    await Promise.all(missing.map((endpoint) => startOne(endpoint, fingerprints.get(endpoint.name) ?? '')));
  };

  const stopAll = async (): Promise<void> => {
    await Promise.all([...running.keys()].map(stopOne));
  };

  const enqueue = (step: () => Promise<void>): Promise<void> => {
    queue = queue.then(step, step);
    return queue;
  };

  return { sync: () => enqueue(apply), close: () => enqueue(stopAll) };
}

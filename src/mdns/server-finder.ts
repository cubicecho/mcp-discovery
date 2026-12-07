/**
 * Keeping a watch for MCP servers in step with a setting that can change while the process runs.
 */

import { toError } from '@cubicecho/discovery-core';
import { isOwnService } from '@cubicecho/discovery-core/mdns';
import type { LanServer, ServerWatchHandlers } from './server-tracker.ts';
import { type ServerWatch, watchServers } from './watch-servers.ts';

/** What every line this finder logs starts with. */
const LOG_PREFIX = 'LAN discovery: ';

/** What the finder needs from its host. */
export interface ServerFinderDeps {
  /** Whether to watch; read on every `sync`, so it can follow a live setting. */
  isWanted: () => boolean;
  /** The mDNS instance names this process advertises under, so it never finds itself; empty when it has none. */
  ownInstanceNames: () => readonly string[];
  /**
   * The port this process advertises, so it never finds itself under another name either: an endpoint announced
   * from this machine on this port is skipped. Null when it advertises none.
   *
   * @defaultValue `() => null`
   */
  ownPort?: () => number | null;
  /**
   * Whether a server may be offered, such as a router leaving out other routers.
   *
   * @defaultValue `() => true`
   */
  isOffered?: (server: LanServer) => boolean;
  /** Told about each offered server as it appears, changes or moves to another address. */
  onUp?: (server: LanServer) => void;
  /** Told when the watch starts or stops, why one could not start, and what could not be read. */
  log: (message: string) => void;
  /**
   * Starts a watch; replaced in tests.
   *
   * @defaultValue `watchServers`
   */
  watch?: (handlers: ServerWatchHandlers) => Promise<Pick<ServerWatch, 'stop'>>;
}

/** Keeps the watch in step with `isWanted()`, and holds what it finds. */
export interface ServerFinder {
  /** Whether a watch is running now. */
  isWatching: () => boolean;
  /** The servers found and offered; empty while not watching. */
  servers: () => LanServer[];
  /** Starts or stops the watch to match `isWanted()` as it is when this call runs. */
  sync: () => Promise<void>;
  /** Stops the watch, if any; call on shutdown. */
  close: () => Promise<void>;
}

/** A watch that is running, and its own switch for dropping what it reports after it is stopped. */
interface RunningWatch {
  watch: Pick<ServerWatch, 'stop'>;
  reports: AbortController;
}

/**
 * A finder that watches nothing until the first `sync`.
 *
 * @param deps - The setting, this process's own name and port, what to offer, the log and optionally the watcher.
 * @returns The finder.
 *
 * @remarks
 * Only ever offers: what a server says of itself is unauthenticated and anything on the LAN can advertise, so
 * adding a server is a person's decision. Calls run one after another, so a quick on-off-on never runs two watches. One that fails
 * (multicast is blocked) is logged and the host carries on; the next `sync` tries again.
 */
export function createServerFinder(deps: ServerFinderDeps): ServerFinder {
  const startWatch = deps.watch ?? ((handlers) => watchServers(handlers));
  const isOffered = deps.isOffered ?? (() => true);
  const found = new Map<string, LanServer>();
  let running: RunningWatch | null = null;
  let queue: Promise<void> = Promise.resolve();

  const serverUp = (server: LanServer): void => {
    const ownPort = deps.ownPort?.() ?? null;
    const hasOwnName = deps.ownInstanceNames().includes(server.endpoint.name);
    const isOnOwnPort = ownPort !== null && isOwnService(server.endpoint, ownPort);
    const isSelf = hasOwnName || isOnOwnPort;
    const shouldDrop = isSelf || isOffered(server) === false;
    if (shouldDrop) {
      // A known server that changed may have stopped being one to offer.
      found.delete(server.key);
      return;
    }
    found.set(server.key, server);
    deps.onUp?.(server);
  };

  const handlersFor = ({ signal }: AbortController): ServerWatchHandlers => ({
    onUp: (server) => {
      const isCurrent = signal.aborted === false;
      if (isCurrent) {
        serverUp(server);
      }
    },
    onDown: (server) => {
      const isCurrent = signal.aborted === false;
      if (isCurrent) {
        found.delete(server.key);
      }
    },
    onError: (error) => deps.log(`${LOG_PREFIX}${error.message}`),
  });

  const stop = async (): Promise<void> => {
    if (running === null) {
      return;
    }
    const { watch, reports } = running;
    running = null;
    reports.abort();
    found.clear();
    await watch.stop();
    deps.log(`${LOG_PREFIX}stopped watching for MCP servers`);
  };

  const start = async (): Promise<void> => {
    const reports = new AbortController();
    try {
      const watch = await startWatch(handlersFor(reports));
      running = { watch, reports };
      deps.log(`${LOG_PREFIX}watching for MCP servers`);
    } catch (error) {
      reports.abort();
      found.clear();
      deps.log(`${LOG_PREFIX}could not watch: ${toError(error).message}`);
    }
  };

  const apply = async (): Promise<void> => {
    const isUnwanted = deps.isWanted() === false;
    if (isUnwanted) {
      await stop();
      return;
    }
    if (running === null) {
      await start();
    }
  };

  const enqueue = (step: () => Promise<void>): Promise<void> => {
    queue = queue.then(step, step);
    return queue;
  };

  return {
    isWatching: () => running !== null,
    servers: () => [...found.values()],
    sync: () => enqueue(apply),
    close: () => enqueue(stop),
  };
}

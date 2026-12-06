/**
 * Turning endpoints that come and go into MCP servers that come and go, by asking each endpoint what it is.
 *
 * Kept apart from mDNS so it can be driven, and tested, by anything that reports endpoints.
 */

import type { MdnsSettings } from '@cubicecho/discovery-core';
import {
  createEntryTracker,
  type EntrySource,
  type EntryWatchHandlers,
  type HostRead,
} from '@cubicecho/discovery-core/mdns';
import { type DiscoveredServer, isCredentialsRefusal } from '../client/discover-server.ts';
import type { McpEndpoint } from './browse.ts';

/** How to connect to a server. */
export interface ServerConnection {
  /** The streamable-HTTP endpoint. */
  url: string;
  /** Names of headers the endpoint needs, such as `X-Api-Key`, from its announcement. Empty when none. */
  requiredHeaders: string[];
}

/** An MCP server found on the network. */
export interface LanServer {
  /** Unique on the network: the instance name it is advertised under. */
  key: string;
  /** Its announcement. */
  endpoint: McpEndpoint;
  /** What it said it is, or null when it wants credentials before saying (it answered 401 or 403). */
  discovered: DiscoveredServer | null;
  /** How to connect. */
  connection: ServerConnection;
}

/** What a server watch tells its caller. */
export type ServerWatchHandlers = EntryWatchHandlers<LanServer>;

/** Asks an endpoint what it is; `discoverServer` with the caller's fetch settings. */
export type ServerReader = (endpoint: McpEndpoint) => Promise<DiscoveredServer>;

/** Tracks the servers behind a set of endpoints. */
export interface ServerTracker {
  /** An endpoint appeared or changed; it is asked what it is, and the differences reported. */
  hostUp: (endpoint: McpEndpoint) => Promise<void>;
  /** An endpoint left; its server is reported down. */
  hostDown: (endpoint: McpEndpoint) => void;
  /** Asks every known endpoint again. */
  refresh: () => Promise<void>;
  /** The servers currently known. */
  servers: () => LanServer[];
  /** Stops reporting; reads still in flight are dropped. */
  close: () => void;
}

/**
 * The server behind an endpoint, as a watch reports it.
 *
 * @param endpoint - Its announcement.
 * @param discovered - What it said it is, or null.
 * @returns The server.
 */
function lanServer(endpoint: McpEndpoint, discovered: DiscoveredServer | null): LanServer {
  return {
    key: endpoint.name,
    endpoint,
    discovered,
    connection: { url: endpoint.url, requiredHeaders: endpoint.txt.requiredHeaders },
  };
}

/** An answer that may still be reused, and the announcement it was given for. */
interface CachedAnswer {
  /** The announcement it was read for, as `announcementOf` writes it. */
  announcement: string;
  /** What the server said. */
  discovered: DiscoveredServer;
  /** When its `ttlMs` runs out, in ms since the epoch. */
  expiresAt: number;
}

/**
 * What an announcement says, to tell a changed record from a refresh of the same one.
 *
 * @param endpoint - The announcement.
 * @returns Its URL, origin and TXT record, as JSON.
 */
function announcementOf(endpoint: McpEndpoint): string {
  return JSON.stringify([endpoint.url, endpoint.origin, endpoint.txt]);
}

/**
 * How the entry tracker reads an MCP endpoint: one server, keyed by its instance name.
 *
 * @param readServer - Asks an endpoint what it is.
 * @param [now] - The clock, in ms since the epoch; replaced in tests.
 * @returns The source.
 *
 * @remarks
 * An endpoint that can't be asked keeps its server known until it fails `entryFailureLimit` reads in a row. One
 * that wants credentials is reported with `discovered: null`, since it is there and only a person can supply them.
 *
 * An answer with a `ttlMs` is reused until that runs out, as long as the endpoint's announcement is unchanged, so a
 * refresh within it asks nothing. A changed record, or a new address, is always asked again. Neither an answer
 * without a `ttlMs` (as after `initialize`) nor a refusal is kept.
 */
export function serverSource(
  readServer: ServerReader,
  now: () => number = Date.now,
): EntrySource<McpEndpoint, LanServer> {
  /** The last answer from each endpoint that gave a lifetime, by instance name. */
  const cache = new Map<string, CachedAnswer>();

  const discover = async (endpoint: McpEndpoint): Promise<DiscoveredServer> => {
    const announcement = announcementOf(endpoint);
    const cached = cache.get(endpoint.name);
    const isReusable = cached !== undefined && cached.announcement === announcement && cached.expiresAt > now();
    if (isReusable) {
      return cached.discovered;
    }
    cache.delete(endpoint.name);
    const discovered = await readServer(endpoint);
    const { ttlMs } = discovered;
    if (ttlMs !== null && ttlMs > 0) {
      cache.set(endpoint.name, { announcement, discovered, expiresAt: now() + ttlMs });
    }
    return discovered;
  };

  return {
    readHost: async (endpoint): Promise<HostRead<LanServer>> => {
      try {
        return { entries: [lanServer(endpoint, await discover(endpoint))], failures: [] };
      } catch (error) {
        if (isCredentialsRefusal(error)) {
          return { entries: [lanServer(endpoint, null)], failures: [] };
        }
        const failure = error instanceof Error ? error : new Error(String(error));
        return { entries: [], failures: [failure], isFailed: () => true };
      }
    },
    keyOf: (server) => server.key,
    fingerprint: ({ discovered, endpoint, connection }) => {
      const { ttlMs: _ttlMs, ...description } = discovered ?? { ttlMs: null };
      return JSON.stringify([description, endpoint.origin, connection]);
    },
  };
}

/**
 * A tracker that reports servers through `handlers`.
 *
 * @param handlers - Told about servers coming, changing and going, and about errors.
 * @param readServer - Asks an endpoint what it is.
 * @param [overrides] - mDNS settings to change; `entryFailureLimit` is how many failed reads in a row a server survives.
 * @param [now] - The clock, in ms since the epoch, for when a cached answer's `ttlMs` runs out; replaced in tests.
 * @returns The tracker.
 */
export function createServerTracker(
  handlers: ServerWatchHandlers,
  readServer: ServerReader,
  overrides: Partial<MdnsSettings> = {},
  now: () => number = Date.now,
): ServerTracker {
  const { entries, ...tracker } = createEntryTracker(handlers, serverSource(readServer, now), overrides);
  return { ...tracker, servers: entries };
}

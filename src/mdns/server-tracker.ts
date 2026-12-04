/**
 * Turning endpoints that come and go into MCP servers that come and go, by asking each endpoint what it is.
 *
 * Kept apart from mDNS so it can be driven, and tested, by anything that reports endpoints.
 */

import { DocumentFetchError, type MdnsSettings } from '@cubicecho/discovery-core';
import {
  createEntryTracker,
  type EntrySource,
  type EntryWatchHandlers,
  type HostRead,
} from '@cubicecho/discovery-core/mdns';
import type { DiscoveredServer } from '../client/discover-server.ts';
import { HTTP_FORBIDDEN, HTTP_UNAUTHORIZED } from '../core/consts.ts';
import type { McpEndpoint } from './browse.ts';

/** HTTP statuses with which an endpoint says it wants credentials before it says what it is. */
const CREDENTIALS_STATUSES: ReadonlySet<number> = new Set([HTTP_UNAUTHORIZED, HTTP_FORBIDDEN]);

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

/**
 * Whether an error is an endpoint asking for credentials.
 *
 * @param error - What asking it threw.
 * @returns True for a 401 or 403.
 */
function isCredentialsRefusal(error: unknown): boolean {
  return error instanceof DocumentFetchError && CREDENTIALS_STATUSES.has(error.status ?? 0);
}

/**
 * How the entry tracker reads an MCP endpoint: one server, keyed by its instance name.
 *
 * @param readServer - Asks an endpoint what it is.
 * @returns The source.
 *
 * @remarks
 * An endpoint that can't be asked keeps its server known until it fails `entryFailureLimit` reads in a row. One
 * that wants credentials is reported with `discovered: null`, since it is there and only a person can supply them.
 */
export function serverSource(readServer: ServerReader): EntrySource<McpEndpoint, LanServer> {
  return {
    readHost: async (endpoint): Promise<HostRead<LanServer>> => {
      try {
        return { entries: [lanServer(endpoint, await readServer(endpoint))], failures: [] };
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
 * @returns The tracker.
 */
export function createServerTracker(
  handlers: ServerWatchHandlers,
  readServer: ServerReader,
  overrides: Partial<MdnsSettings> = {},
): ServerTracker {
  const { entries, ...tracker } = createEntryTracker(handlers, serverSource(readServer), overrides);
  return { ...tracker, servers: entries };
}

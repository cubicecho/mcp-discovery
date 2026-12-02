/**
 * Turning hosts that come and go into MCP servers that come and go, by reading each host's AI Catalog.
 *
 * Kept apart from mDNS so it can be driven, and tested, by anything that reports hosts.
 */

import type { MdnsSettings } from '@cubicecho/discovery-core';
import { createEntryTracker, type EntrySource, type EntryWatchHandlers } from '@cubicecho/discovery-core/mdns';
import { type CardConnection, cardConnection, type ServerCard } from '../card/server-card.ts';
import { resolveEntryUrl } from '../catalog/ai-catalog.ts';
import type { Discovery } from '../client/discover.ts';
import type { McpHost } from './browse.ts';

/** An MCP server found on the network. */
export interface LanServer {
  /** Unique on the network: the host's instance name and the card's name, `<instance>/<card name>`. */
  key: string;
  host: McpHost;
  card: ServerCard;
  /** Where the card was read from, or null when the catalog carried it inline. */
  cardUrl: string | null;
  /** How to connect, or null when the card offers no usable streamable-HTTP remote. */
  connection: CardConnection | null;
}

/** What a server watch tells its caller. */
export type ServerWatchHandlers = EntryWatchHandlers<LanServer>;

/** Reads the catalog at a URL; `discoverCatalog` with the caller's fetch settings. */
export type CatalogReader = (catalogUrl: string) => Promise<Discovery>;

/** Tracks the servers on a set of hosts. */
export interface ServerTracker {
  /** A host appeared or changed; its catalog is read, and the differences reported. */
  hostUp: (host: McpHost) => Promise<void>;
  /** A host left; every server it had is reported down. */
  hostDown: (host: McpHost) => void;
  /** Re-reads every known host's catalog. */
  refresh: () => Promise<void>;
  /** The servers currently known. */
  servers: () => LanServer[];
  /** Stops reporting; reads still in flight are dropped. */
  close: () => void;
}

/**
 * The URLs of the cards a read could not load, as a known server's `cardUrl` has them.
 *
 * @param discovery - The read.
 * @returns Absolute URLs; an inline card has none, and neither does one whose URL can't be parsed.
 */
function failedCardUrls(discovery: Discovery): Set<string> {
  const urls = discovery.failures.flatMap(({ entry }) => {
    const cardUrl = resolveEntryUrl(entry, discovery.catalogUrl);
    return cardUrl === null ? [] : [cardUrl];
  });
  return new Set(urls);
}

/**
 * How the entry tracker reads an MCP host: its catalog's cards, keyed `<instance>/<card name>`.
 *
 * @param readCatalog - Reads a host's catalog.
 * @returns The source.
 */
export function serverSource(readCatalog: CatalogReader): EntrySource<McpHost, LanServer> {
  return {
    readHost: async (host) => {
      const discovery = await readCatalog(host.catalogUrl);
      const failedUrls = failedCardUrls(discovery);
      return {
        entries: discovery.servers.map(({ card, cardUrl }) => ({
          key: `${host.name}/${card.name}`,
          host,
          card,
          cardUrl,
          connection: cardConnection(card),
        })),
        failures: discovery.failures.map((failure) => failure.error),
        isFailed: ({ cardUrl }) => cardUrl !== null && failedUrls.has(cardUrl),
      };
    },
    keyOf: (server) => server.key,
    fingerprint: (server) => JSON.stringify([server.card, server.cardUrl, server.host.origin]),
  };
}

/**
 * A tracker that reports servers through `handlers`.
 *
 * @param handlers - Told about servers coming, changing and going, and about errors.
 * @param readCatalog - Reads a host's catalog.
 * @param [overrides] - mDNS settings to change; `entryFailureLimit` is how many failed reads in a row a server survives.
 * @returns The tracker.
 */
export function createServerTracker(
  handlers: ServerWatchHandlers,
  readCatalog: CatalogReader,
  overrides: Partial<MdnsSettings> = {},
): ServerTracker {
  const { entries, ...tracker } = createEntryTracker(handlers, serverSource(readCatalog), overrides);
  return { ...tracker, servers: entries };
}

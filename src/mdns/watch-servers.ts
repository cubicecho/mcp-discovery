/**
 * Watching the local network for MCP servers: mDNS finds the hosts, and their AI Catalogs say what they serve.
 */

import type { FetchSettings, MdnsSettings } from '@cubicecho/discovery-core';
import { watchEntries } from '@cubicecho/discovery-core/mdns';
import { discoverCatalog } from '../client/discover.ts';
import { MCP_BROWSE } from './browse.ts';
import { type LanServer, type ServerWatchHandlers, serverSource } from './server-tracker.ts';

/** A running server watch. */
export interface ServerWatch {
  /** The servers currently known. */
  servers: () => LanServer[];
  /** Re-reads every known host's catalog now, instead of waiting for the next refresh. */
  refresh: () => Promise<void>;
  /** Stops browsing and refreshing. */
  stop: () => Promise<void>;
}

/**
 * Watches the network for MCP servers, reporting each as it appears, changes and goes.
 *
 * @param handlers - Told about servers and errors.
 * @param [overrides] - mDNS settings to change; `refreshMs` is how often catalogs are re-read.
 * @param [fetchOverrides] - Fetch settings for the catalogs and cards.
 * @returns The watch, to stop when done.
 * @throws If bonjour-service is not installed.
 *
 * @remarks
 * Anything on the LAN can advertise, and a card is unauthenticated: decide what to connect to by policy,
 * not by a card's name alone. A process that also advertises sees itself; skip its own instance name.
 */
export async function watchServers(
  handlers: ServerWatchHandlers,
  overrides: Partial<MdnsSettings> = {},
  fetchOverrides: Partial<FetchSettings> = {},
): Promise<ServerWatch> {
  const source = serverSource((catalogUrl) => discoverCatalog(catalogUrl, fetchOverrides));
  const { entries, ...watch } = await watchEntries(MCP_BROWSE, source, handlers, overrides);
  return { ...watch, servers: entries };
}

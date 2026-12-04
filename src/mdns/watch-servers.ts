/**
 * Watching the local network for MCP servers: mDNS finds the endpoints, and each one says what it is.
 */

import type { FetchSettings, MdnsSettings } from '@cubicecho/discovery-core';
import { watchEntries } from '@cubicecho/discovery-core/mdns';
import { discoverServer } from '../client/discover-server.ts';
import { MCP_BROWSE } from './browse.ts';
import { type LanServer, type ServerWatchHandlers, serverSource } from './server-tracker.ts';

/** A running server watch. */
export interface ServerWatch {
  /** The servers currently known. */
  servers: () => LanServer[];
  /** Asks every known endpoint again now, instead of waiting for the next refresh. */
  refresh: () => Promise<void>;
  /** Stops browsing and refreshing. */
  stop: () => Promise<void>;
}

/**
 * Watches the network for MCP servers, reporting each as it appears, changes and goes.
 *
 * @param handlers - Told about servers and errors.
 * @param [overrides] - mDNS settings to change; `refreshMs` is how often every endpoint is asked again.
 * @param [fetchOverrides] - Fetch settings for asking the endpoints.
 * @returns The watch, to stop when done.
 * @throws If bonjour-service is not installed.
 *
 * @remarks
 * Anything on the LAN can advertise, and what a server says of itself is unauthenticated: decide what to connect
 * to by policy, not by a server's name alone. A process that also advertises sees itself; skip its own instance
 * names.
 */
export async function watchServers(
  handlers: ServerWatchHandlers,
  overrides: Partial<MdnsSettings> = {},
  fetchOverrides: Partial<FetchSettings> = {},
): Promise<ServerWatch> {
  const source = serverSource((endpoint) => discoverServer(endpoint.url, fetchOverrides));
  const { entries, ...watch } = await watchEntries(MCP_BROWSE, source, handlers, overrides);
  return { ...watch, servers: entries };
}

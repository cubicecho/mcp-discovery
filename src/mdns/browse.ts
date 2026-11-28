/**
 * Finding MCP hosts on the local network, by browsing for `_mcp._tcp` services.
 */

import type { MdnsSettings } from '@cubicecho/discovery-core';
import {
  type FoundHost,
  type FoundService,
  findServices,
  type ServiceBrowse,
  type ServiceWatch,
  type ServiceWatchHandlers,
  toFoundHost,
  watchServices,
} from '@cubicecho/discovery-core/mdns';
import { MCP_SERVICE_TYPE, type McpTxtRecord, parseTxtRecord } from './txt-record.ts';

/** An MCP host found on the network, with the URLs to reach it. */
export interface McpHost extends FoundHost<McpTxtRecord> {
  /** The main MCP endpoint. */
  endpointUrl: string;
  /** The AI Catalog, for `discoverCatalog`. */
  catalogUrl: string;
}

/** What `watchHosts` tells its caller. */
export type HostWatchHandlers = ServiceWatchHandlers<McpHost>;

/** A running watch. */
export type HostWatch = ServiceWatch<McpHost>;

/**
 * Turns a found `_mcp._tcp` service into the URLs a client needs.
 *
 * @param service - A service from a bonjour-service browser.
 * @returns The host.
 */
export function toMcpHost(service: FoundService): McpHost {
  const found = toFoundHost(service, parseTxtRecord);
  return {
    ...found,
    endpointUrl: new URL(found.txt.path, found.origin).href,
    catalogUrl: new URL(found.txt.catalogPath, found.origin).href,
  };
}

/** What to browse for: `_mcp._tcp`, read as MCP hosts. */
export const MCP_BROWSE: Readonly<ServiceBrowse<McpHost>> = Object.freeze({
  type: MCP_SERVICE_TYPE,
  toHost: toMcpHost,
});

/**
 * Browses for MCP hosts until stopped, reporting each as it comes and goes.
 *
 * @param handlers - Called as hosts appear and disappear.
 * @returns The watch, to stop when done.
 * @throws If bonjour-service is not installed.
 */
export function watchHosts(handlers: HostWatchHandlers): Promise<HostWatch> {
  return watchServices(MCP_BROWSE, handlers);
}

/**
 * Listens for MCP hosts for a while, then lists what answered.
 *
 * @param [overrides] - mDNS settings to change; `browseMs` is how long to listen.
 * @returns The hosts, one per advertised instance.
 * @throws If bonjour-service is not installed.
 */
export function findHosts(overrides: Partial<MdnsSettings> = {}): Promise<McpHost[]> {
  return findServices(MCP_BROWSE, overrides);
}

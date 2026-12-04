/**
 * Finding MCP endpoints on the local network, by browsing for `_mcp._tcp` services.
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

/** An MCP endpoint found on the network: one advertised instance. */
export interface McpEndpoint extends FoundHost<McpTxtRecord> {
  /** The streamable-HTTP endpoint, for `discoverServer` and for connecting. */
  url: string;
}

/** What `watchEndpoints` tells its caller. */
export type EndpointWatchHandlers = ServiceWatchHandlers<McpEndpoint>;

/** A running watch. */
export type EndpointWatch = ServiceWatch<McpEndpoint>;

/**
 * Turns a found `_mcp._tcp` service into the endpoint a client connects to.
 *
 * @param service - A service from a bonjour-service browser.
 * @returns The endpoint.
 */
export function toMcpEndpoint(service: FoundService): McpEndpoint {
  const found = toFoundHost(service, parseTxtRecord);
  return { ...found, url: new URL(found.txt.path, found.origin).href };
}

/** What to browse for: `_mcp._tcp`, read as MCP endpoints. */
export const MCP_BROWSE: Readonly<ServiceBrowse<McpEndpoint>> = Object.freeze({
  type: MCP_SERVICE_TYPE,
  toHost: toMcpEndpoint,
});

/**
 * Browses for MCP endpoints until stopped, reporting each as it comes and goes.
 *
 * @param handlers - Called as endpoints appear and disappear.
 * @returns The watch, to stop when done.
 * @throws If bonjour-service is not installed.
 */
export function watchEndpoints(handlers: EndpointWatchHandlers): Promise<EndpointWatch> {
  return watchServices(MCP_BROWSE, handlers);
}

/**
 * Listens for MCP endpoints for a while, then lists what answered.
 *
 * @param [overrides] - mDNS settings to change; `browseMs` is how long to listen.
 * @returns The endpoints, one per advertised instance.
 * @throws If bonjour-service is not installed.
 */
export function findEndpoints(overrides: Partial<MdnsSettings> = {}): Promise<McpEndpoint[]> {
  return findServices(MCP_BROWSE, overrides);
}

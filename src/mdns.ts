/**
 * LAN advertising and browsing for MCP endpoints over mDNS / DNS-SD, as `_mcp._tcp` services.
 *
 * A separate entry point, `@cubicecho/mcp-discovery/mdns`, because it needs the optional peer dependency
 * bonjour-service. mDNS only says where an endpoint is; `discoverServer` asks the endpoint what it is. Every
 * advertisement and browse shares the process's one responder with any other package built on
 * `@cubicecho/discovery-core`.
 */

export { MDNS_DEFAULTS, type MdnsSettings } from '@cubicecho/discovery-core';
export { AdvertiseError, type Advertisement, type FoundService } from '@cubicecho/discovery-core/mdns';
export { type AdvertiseOptions, advertise } from './mdns/advertise.ts';
export { type Advertiser, type AdvertiserDeps, createAdvertiser } from './mdns/advertiser.ts';
export {
  type EndpointWatch,
  type EndpointWatchHandlers,
  findEndpoints,
  MCP_BROWSE,
  type McpEndpoint,
  toMcpEndpoint,
  watchEndpoints,
} from './mdns/browse.ts';
export { assertInstanceName, fitInstanceName } from './mdns/instance-name.ts';
export { createServerFinder, type ServerFinder, type ServerFinderDeps } from './mdns/server-finder.ts';
export {
  createServerTracker,
  type LanServer,
  type ServerConnection,
  type ServerReader,
  type ServerTracker,
  type ServerWatchHandlers,
} from './mdns/server-tracker.ts';
export {
  buildTxtRecord,
  DEFAULT_ENDPOINT_PATH,
  MCP_SERVICE_TYPE,
  type McpTxtRecord,
  parseTxtRecord,
} from './mdns/txt-record.ts';
export { type ServerWatch, watchServers } from './mdns/watch-servers.ts';

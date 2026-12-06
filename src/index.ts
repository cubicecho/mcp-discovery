/**
 * Advertise and discover MCP servers.
 *
 * mDNS says an MCP endpoint is there (the separate `@cubicecho/mcp-discovery/mdns` export), and the endpoint says
 * what it is: `discoverServer` sends it `server/discover` (MCP 2026-07-28), or `initialize` when it is older,
 * bounded in time and size. The errors and fetch settings come from `@cubicecho/discovery-core` and are re-exported,
 * so an app that also uses graphql-mdns-discovery sees the same classes.
 */

export {
  DiscoveryError,
  DocumentFetchError,
  FETCH_DEFAULTS,
  type FetchSettings,
  hostSlug,
  InvalidDocumentError,
  isCredentialsRefusal,
} from '@cubicecho/discovery-core';

export {
  type DiscoveredServer,
  type DiscoverOptions,
  DiscoveryMethod,
  discoverServer,
  type Implementation,
  implementationSchema,
  type ServerCapabilities,
  serverCapabilitiesSchema,
  serverExtensions,
} from './client/discover-server.ts';
export { isSameEndpoint } from './client/same-endpoint.ts';
export { DISCOVER_PROTOCOL_VERSION, INITIALIZE_PROTOCOL_VERSION } from './core/consts.ts';

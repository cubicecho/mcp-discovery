/**
 * Advertise and discover MCP servers.
 *
 * A server describes itself with an MCP Server Card (SEP-2127) and a host lists its cards in an AI
 * Catalog at `/.well-known/ai-catalog.json`. This package builds and validates both, serves them with
 * the CORS and caching headers the spec asks for, and on the client side fetches a host's catalog and
 * every card in it, bounded in time and size. LAN advertising and browsing over mDNS is the separate
 * `@cubicecho/mcp-discovery/mdns` export.
 *
 * Serving, fetching and the errors come from `@cubicecho/discovery-core`, which graphql-mdns-discovery also
 * builds on; they are re-exported here, so an app that uses both packages sees the same classes.
 */

export {
  DiscoveryError,
  DocumentFetchError,
  type DocumentHandler,
  type DocumentRequest,
  type DocumentResponse,
  type DocumentSource,
  documentHandler,
  documentResponse,
  FETCH_DEFAULTS,
  type FetchOptions,
  type FetchSettings,
  hostSlug,
  InvalidDocumentError,
  requestOrigin,
  SERVE_DEFAULTS,
  type ServeSettings,
  writeDocument,
} from '@cubicecho/discovery-core';

export { isSameEndpoint } from './card/same-endpoint.ts';
export {
  type CardConnection,
  cardConnection,
  createServerCard,
  type Icon,
  type Input,
  iconSchema,
  inputSchema,
  type KeyValueInput,
  keyValueInputSchema,
  parseServerCard,
  type Remote,
  type Repository,
  remoteSchema,
  repositorySchema,
  SERVER_CARD_PATH,
  SERVER_CARD_SCHEMA_URL,
  type ServerCard,
  type ServerCardFields,
  serverCardSchema,
  serverCardUrl,
  TRANSPORT_SSE,
  TRANSPORT_STREAMABLE_HTTP,
} from './card/server-card.ts';
export {
  AI_CATALOG_SPEC_VERSION,
  type AiCatalog,
  type AiCatalogFields,
  aiCatalogLinkHeader,
  aiCatalogSchema,
  airIdentifier,
  type CatalogEntry,
  catalogEntrySchema,
  createAiCatalog,
  type HostInfo,
  hostInfoSchema,
  inlineServerCardEntry,
  parseAiCatalog,
  parseInlineServerCard,
  type ServerCardEntry,
  serverCardEntries,
  serverCardEntry,
} from './catalog/ai-catalog.ts';
export {
  type DiscoveredServer,
  type Discovery,
  type DiscoveryFailure,
  discover,
  discoverCatalog,
} from './client/discover.ts';
export { fetchAiCatalog, fetchServerCard } from './client/fetch-document.ts';
export { AI_CATALOG_MEDIA_TYPE, AI_CATALOG_WELL_KNOWN_PATH, SERVER_CARD_MEDIA_TYPE } from './core/consts.ts';
export {
  type AdvertisedEndpoint,
  type CardContext,
  type DiscoveryMiddleware,
  discoveryMiddleware,
  type EndpointSource,
} from './serve/discovery-middleware.ts';
export { aiCatalogHandler, serverCardHandler } from './serve/node-handler.ts';

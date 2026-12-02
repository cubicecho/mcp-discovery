/**
 * Advertise and discover MCP servers.
 *
 * A server describes itself with an MCP Server Card (SEP-2127), and a host lists its cards in an AI Catalog
 * at `/.well-known/ai-catalog.json`. This package builds, validates and serves both, and fetches them from a
 * client, bounded in time and size. Serving, fetching and the errors come from `@cubicecho/discovery-core` and
 * are re-exported, so an app that also uses graphql-mdns-discovery sees the same classes; mDNS is the separate
 * `@cubicecho/mcp-discovery/mdns` export.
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

/**
 * Request handlers for Node's `http` server, which Express 5 and most other Node frameworks also accept.
 */

import {
  type DocumentHandler,
  type DocumentSource,
  documentHandler,
  type ServeSettings,
} from '@cubicecho/discovery-core';
import type { ServerCard } from '../card/server-card.ts';
import type { AiCatalog } from '../catalog/ai-catalog.ts';
import { AI_CATALOG_MEDIA_TYPE, SERVER_CARD_MEDIA_TYPE } from '../core/consts.ts';

/**
 * A handler that serves a Server Card, for `<streamable-http-url>/server-card`.
 *
 * @param source - Returns the card for a request.
 * @param [overrides] - Serving settings to change.
 * @returns The handler.
 */
export function serverCardHandler(
  source: DocumentSource<ServerCard>,
  overrides: Partial<ServeSettings> = {},
): DocumentHandler {
  return documentHandler(SERVER_CARD_MEDIA_TYPE, source, overrides);
}

/**
 * A handler that serves an AI Catalog, for `/.well-known/ai-catalog.json`.
 *
 * @param source - Returns the catalog for a request.
 * @param [overrides] - Serving settings to change.
 * @returns The handler.
 */
export function aiCatalogHandler(
  source: DocumentSource<AiCatalog>,
  overrides: Partial<ServeSettings> = {},
): DocumentHandler {
  return documentHandler(AI_CATALOG_MEDIA_TYPE, source, overrides);
}

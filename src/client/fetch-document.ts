/**
 * Fetching a discovery document from a host nobody has vetted: bounded in time and size, and validated.
 */

import { type FetchOptions, type FetchSettings, fetchJson } from '@cubicecho/discovery-core';
import { parseServerCard, type ServerCard } from '../card/server-card.ts';
import { type AiCatalog, parseAiCatalog } from '../catalog/ai-catalog.ts';
import { AI_CATALOG_MEDIA_TYPE, SERVER_CARD_MEDIA_TYPE } from '../core/consts.ts';

/**
 * Fetches and validates a Server Card.
 *
 * @param url - The card's URL, e.g. from {@link serverCardUrl} or a catalog entry.
 * @param [overrides] - Fetch settings to change.
 * @param [options] - Abort signal and fetch implementation.
 * @returns The card.
 * @throws {@link DocumentFetchError} If it could not be fetched.
 * @throws {@link InvalidDocumentError} If it is not a valid card.
 */
export async function fetchServerCard(
  url: string,
  overrides: Partial<FetchSettings> = {},
  options: FetchOptions = {},
): Promise<ServerCard> {
  return parseServerCard(await fetchJson(url, SERVER_CARD_MEDIA_TYPE, overrides, options), url);
}

/**
 * Fetches and validates an AI Catalog.
 *
 * @param url - The catalog's URL.
 * @param [overrides] - Fetch settings to change.
 * @param [options] - Abort signal and fetch implementation.
 * @returns The catalog.
 * @throws {@link DocumentFetchError} If it could not be fetched.
 * @throws {@link InvalidDocumentError} If it is not a valid 1.x catalog.
 */
export async function fetchAiCatalog(
  url: string,
  overrides: Partial<FetchSettings> = {},
  options: FetchOptions = {},
): Promise<AiCatalog> {
  return parseAiCatalog(await fetchJson(url, AI_CATALOG_MEDIA_TYPE, overrides, options), url);
}

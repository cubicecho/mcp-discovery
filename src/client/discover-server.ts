/**
 * Asking an MCP endpoint what it is: `server/discover` (protocol 2026-07-28), or `initialize` on a server older
 * than that.
 */

import {
  DocumentFetchError,
  type FetchOptions,
  type FetchSettings,
  fetchText,
  InvalidDocumentError,
  parseDocument,
} from '@cubicecho/discovery-core';
import { z } from 'zod';
import {
  CLIENT_NAME,
  DISCOVER_PROTOCOL_VERSION,
  HTTP_BAD_REQUEST,
  HTTP_FORBIDDEN,
  HTTP_METHOD_NOT_ALLOWED,
  HTTP_NOT_FOUND,
  HTTP_UNAUTHORIZED,
  INITIALIZE_PROTOCOL_VERSION,
  MCP_ACCEPT,
  META_CLIENT_CAPABILITIES,
  META_CLIENT_INFO,
  META_PROTOCOL_VERSION,
  META_SERVER_INFO,
  PROTOCOL_VERSION_HEADER,
  SESSION_ID_HEADER,
} from '../core/consts.ts';
import { callMethod } from './json-rpc.ts';

/** How a server was asked what it is. */
export const DiscoveryMethod = { Discover: 'server/discover', Initialize: 'initialize' } as const;
export type DiscoveryMethod = (typeof DiscoveryMethod)[keyof typeof DiscoveryMethod];

/** The version this package gives as its own in `clientInfo`; servers only log it. */
const CLIENT_VERSION = '1';

/**
 * HTTP statuses that mean the endpoint doesn't take `server/discover` as sent, so `initialize` is tried: a
 * stateful older server answers 400 to a request without a session, and some answer 404 or 405.
 */
const FALLBACK_STATUSES: ReadonlySet<number> = new Set([HTTP_BAD_REQUEST, HTTP_NOT_FOUND, HTTP_METHOD_NOT_ALLOWED]);

/** HTTP statuses with which an endpoint says it wants credentials before it says what it is. */
const CREDENTIALS_STATUSES: ReadonlySet<number> = new Set([HTTP_UNAUTHORIZED, HTTP_FORBIDDEN]);

/** How a server names itself. */
export const implementationSchema = z.looseObject({
  name: z.string().min(1),
  version: z.string(),
  title: z.string().optional(),
});

/** The capabilities a server declares; only `extensions` is read here, and every other field is kept. */
export const serverCapabilitiesSchema = z.looseObject({
  extensions: z.record(z.string(), z.looseObject({})).optional(),
});

/** A `server/discover` result. */
const discoverResultSchema = z.looseObject({
  supportedVersions: z.array(z.string()).min(1),
  capabilities: serverCapabilitiesSchema,
  instructions: z.string().optional(),
  ttlMs: z.number().nonnegative().optional(),
  _meta: z.looseObject({ [META_SERVER_INFO]: implementationSchema }),
});

/** An `initialize` result. */
const initializeResultSchema = z.looseObject({
  protocolVersion: z.string(),
  capabilities: serverCapabilitiesSchema,
  serverInfo: implementationSchema,
  instructions: z.string().optional(),
});

/** How a server names itself: its name, version and optional title, with any other field it sent. */
export type Implementation = z.infer<typeof implementationSchema>;

/** The capabilities a server declares, as it sent them. */
export type ServerCapabilities = z.infer<typeof serverCapabilitiesSchema>;

/** What an MCP endpoint said it is. */
export interface DiscoveredServer {
  /** The endpoint that was asked. */
  url: string;
  /** Whether it answered `server/discover`, or only `initialize`. */
  method: DiscoveryMethod;
  /** The protocol versions it supports; the one it negotiated when it answered `initialize`. */
  protocolVersions: string[];
  /** Its name and version. */
  serverInfo: Implementation;
  /** What it supports: tools, resources, prompts, and `extensions`. */
  capabilities: ServerCapabilities;
  /** Guidance for a model on using it, or null when it gave none. */
  instructions: string | null;
  /** How long the answer may be reused, in ms; null when the server didn't say, as after `initialize`. */
  ttlMs: number | null;
}

/** What `discoverServer` accepts besides its fetch settings. */
export type DiscoverOptions = Pick<FetchOptions, 'headers' | 'signal' | 'fetch'>;

/**
 * Asks a server what it is with `server/discover`.
 *
 * @param url - The endpoint.
 * @param overrides - Fetch settings.
 * @param options - Headers, signal and fetch.
 * @returns What it is, or null when it doesn't take `server/discover`.
 * @throws {@link DocumentFetchError} On any other failure to reach it.
 * @throws {@link InvalidDocumentError} When its answer is not a discover result.
 */
async function askDiscover(
  url: string,
  overrides: Partial<FetchSettings>,
  options: DiscoverOptions,
): Promise<DiscoveredServer | null> {
  const params = {
    _meta: {
      [META_PROTOCOL_VERSION]: DISCOVER_PROTOCOL_VERSION,
      [META_CLIENT_INFO]: { name: CLIENT_NAME, version: CLIENT_VERSION },
      [META_CLIENT_CAPABILITIES]: {},
    },
  };
  const headers = { ...options.headers, [PROTOCOL_VERSION_HEADER]: DISCOVER_PROTOCOL_VERSION };
  let answer: Awaited<ReturnType<typeof callMethod>>;
  try {
    answer = await callMethod(url, DiscoveryMethod.Discover, params, overrides, { ...options, headers });
  } catch (error) {
    const isUnsupported = error instanceof DocumentFetchError && FALLBACK_STATUSES.has(error.status ?? 0);
    if (isUnsupported) {
      return null;
    }
    throw error;
  }
  if (answer.error !== null) {
    return null;
  }
  const result = parseDocument(discoverResultSchema, answer.result, 'server/discover result', url);
  return {
    url,
    method: DiscoveryMethod.Discover,
    protocolVersions: result.supportedVersions,
    serverInfo: result._meta[META_SERVER_INFO],
    capabilities: result.capabilities,
    instructions: result.instructions ?? null,
    ttlMs: result.ttlMs ?? null,
  };
}

/**
 * The protocol version an `initialize` answer agreed, for the requests that follow it.
 *
 * @param result - The answer's result, not yet validated.
 * @returns Its `protocolVersion`, or the version offered when it has none.
 */
function agreedVersion(result: unknown): string {
  const isObject = typeof result === 'object' && result !== null;
  const version = isObject && 'protocolVersion' in result ? result.protocolVersion : undefined;
  return typeof version === 'string' ? version : INITIALIZE_PROTOCOL_VERSION;
}

/**
 * Ends the session an `initialize` opened, so a stateful server can free it. A failure is ignored: the server
 * drops idle sessions on its own.
 *
 * @param url - The endpoint.
 * @param sessionId - The session to end.
 * @param protocolVersion - The version the session agreed, which a server checks on every later request.
 * @param overrides - Fetch settings.
 * @param options - Headers, signal and fetch.
 * @returns When the request has finished, whatever its outcome.
 */
async function endSession(
  url: string,
  sessionId: string,
  protocolVersion: string,
  overrides: Partial<FetchSettings>,
  options: DiscoverOptions,
): Promise<void> {
  const headers = {
    ...options.headers,
    [SESSION_ID_HEADER]: sessionId,
    [PROTOCOL_VERSION_HEADER]: protocolVersion,
  };
  try {
    await fetchText(url, MCP_ACCEPT, overrides, { ...options, method: 'DELETE', headers });
  } catch {
    // Ending the session is a courtesy; the discovery already succeeded.
  }
}

/**
 * Asks a server what it is with `initialize`, the way a server older than 2026-07-28 says so, then ends the
 * session that opened.
 *
 * @param url - The endpoint.
 * @param overrides - Fetch settings.
 * @param options - Headers, signal and fetch.
 * @returns What it is.
 * @throws {@link DocumentFetchError} When it can't be reached.
 * @throws {@link InvalidDocumentError} When it answers with an error, or not with an initialize result.
 */
async function askInitialize(
  url: string,
  overrides: Partial<FetchSettings>,
  options: DiscoverOptions,
): Promise<DiscoveredServer> {
  const params = {
    protocolVersion: INITIALIZE_PROTOCOL_VERSION,
    capabilities: {},
    clientInfo: { name: CLIENT_NAME, version: CLIENT_VERSION },
  };
  const answer = await callMethod(url, DiscoveryMethod.Initialize, params, overrides, options);
  const sessionId = answer.headers.get(SESSION_ID_HEADER);
  if (sessionId !== null) {
    await endSession(url, sessionId, agreedVersion(answer.result), overrides, options);
  }
  if (answer.error !== null) {
    throw new InvalidDocumentError(`${url} refused initialize: ${answer.error.message}`, url);
  }
  const result = parseDocument(initializeResultSchema, answer.result, 'initialize result', url);
  return {
    url,
    method: DiscoveryMethod.Initialize,
    protocolVersions: [result.protocolVersion],
    serverInfo: result.serverInfo,
    capabilities: result.capabilities,
    instructions: result.instructions ?? null,
    ttlMs: null,
  };
}

/**
 * Asks an MCP endpoint what it is: its name, version, protocol versions, capabilities and instructions.
 *
 * @param url - The streamable-HTTP endpoint.
 * @param [overrides] - Fetch settings to change; each request is bounded by them.
 * @param [options] - Headers to send (a key, when the endpoint needs one to answer), an abort signal and a fetch.
 * @returns What the server said it is.
 * @throws {@link DocumentFetchError} When the endpoint can't be reached, or refuses (`status` 401 or 403 when it
 * wants credentials).
 * @throws {@link InvalidDocumentError} When its answer is not an MCP discover or initialize result.
 *
 * @remarks
 * Sends `server/discover` (protocol 2026-07-28). A server that doesn't take it, answering with a JSON-RPC error
 * or with 400, 404 or 405, is asked with `initialize` instead, and the session that opens is ended at once.
 * What a server says of itself is unauthenticated: decide what to connect to by your own policy.
 */
export async function discoverServer(
  url: string,
  overrides: Partial<FetchSettings> = {},
  options: DiscoverOptions = {},
): Promise<DiscoveredServer> {
  const discovered = await askDiscover(url, overrides, options);
  return discovered ?? askInitialize(url, overrides, options);
}

/**
 * The extensions a discovered server declares, by identifier, each with its settings.
 *
 * @param server - A discovered server.
 * @returns The extensions; empty when it declares none.
 */
export function serverExtensions(
  server: DiscoveredServer,
): Readonly<Record<string, Readonly<Record<string, unknown>>>> {
  return server.capabilities.extensions ?? {};
}

/**
 * Whether `discoverServer` failed because the endpoint wants credentials before it says what it is.
 *
 * @param error - What `discoverServer` threw.
 * @returns True for a `DocumentFetchError` with status 401 or 403.
 */
export function isCredentialsRefusal(error: unknown): boolean {
  return error instanceof DocumentFetchError && CREDENTIALS_STATUSES.has(error.status ?? 0);
}

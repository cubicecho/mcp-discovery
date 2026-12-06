/**
 * The TXT record an `_mcp._tcp` service carries: where on the host its MCP endpoint is, and which headers it needs.
 *
 * There is no MCP standard for this; the layout is this package's, versioned by `txtvers`. Everything else about
 * the server comes from asking the endpoint (`discoverServer`). A record from an older version of this package, or
 * from someone else's `_mcp._tcp` service, still parses, with defaults for whatever it leaves out.
 */

import {
  assertHeaderNames,
  assertLocalPaths,
  FLAG_ON,
  HEADER_NAME_PATTERN,
  readTxtFlag,
  readTxtList,
  readTxtPath,
  TXT_LIST_SEPARATOR,
  TXT_TLS_KEY,
  TXT_VERSION_KEY,
} from '@cubicecho/discovery-core/mdns';

/** The DNS-SD service type, which bonjour-service turns into `_mcp._tcp`. */
export const MCP_SERVICE_TYPE = 'mcp';

/** The TXT layout version this package writes. */
const TXT_VERSION = '2';

/** The endpoint path assumed when a record names none, and advertised when none is given. */
export const DEFAULT_ENDPOINT_PATH = '/mcp';

/** The keys of the TXT record. */
const TxtKey = { Version: TXT_VERSION_KEY, Path: 'path', Tls: TXT_TLS_KEY, Headers: 'headers' } as const;

/** Where on an advertised host its MCP endpoint is, and what it needs. */
export interface McpTxtRecord {
  /** Path of the streamable-HTTP endpoint. */
  path: string;
  /** The host speaks HTTPS. */
  tls: boolean;
  /** Names of headers a client must send, such as `X-Api-Key`; never their values. Empty when none. */
  requiredHeaders: string[];
}

/**
 * The TXT record for an advertised endpoint.
 *
 * @param record - Where the endpoint is, and what it needs.
 * @returns Key-value pairs for bonjour-service's `txt`.
 * @throws If the path is not absolute, since a client would resolve it against the wrong place, or a header
 * name is not a valid HTTP header name.
 */
export function buildTxtRecord(record: McpTxtRecord): Record<string, string> {
  assertLocalPaths([record.path]);
  assertHeaderNames(record.requiredHeaders);
  const txt: Record<string, string> = { [TxtKey.Version]: TXT_VERSION, [TxtKey.Path]: record.path };
  if (record.tls) {
    txt[TxtKey.Tls] = FLAG_ON;
  }
  if (record.requiredHeaders.length > 0) {
    txt[TxtKey.Headers] = record.requiredHeaders.join(TXT_LIST_SEPARATOR);
  }
  return txt;
}

/**
 * Reads a TXT record from the network, falling back to defaults for missing or unsafe values.
 *
 * @param txt - The decoded record, or undefined when the service had none.
 * @returns Where the endpoint is and what it needs; `DEFAULT_ENDPOINT_PATH` and no headers when unstated.
 *
 * @remarks
 * A version 1 record also names an AI Catalog (`catalog`), which is ignored: its `path` is the host's main
 * endpoint, and is read as this endpoint.
 */
export function parseTxtRecord(txt: Readonly<Record<string, unknown>> | undefined): McpTxtRecord {
  return {
    path: readTxtPath(txt, TxtKey.Path, DEFAULT_ENDPOINT_PATH),
    tls: readTxtFlag(txt, TxtKey.Tls),
    requiredHeaders: readTxtList(txt, TxtKey.Headers, HEADER_NAME_PATTERN),
  };
}

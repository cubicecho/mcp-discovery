/**
 * Advertising an MCP endpoint on the local network as an `_mcp._tcp` service.
 */

import type { MdnsSettings } from '@cubicecho/discovery-core';
import { type Advertisement, advertiseService, assertInstanceName } from '@cubicecho/discovery-core/mdns';
import { buildTxtRecord, DEFAULT_ENDPOINT_PATH, MCP_SERVICE_TYPE, type McpTxtRecord } from './txt-record.ts';

/** What to advertise. */
export interface AdvertiseOptions {
  /**
   * The instance name people see when browsing, e.g. `Skills on nas`. Unique on the network, and at most 63 bytes
   * in UTF-8; `fitInstanceName` shortens a longer one.
   */
  name: string;
  /** The HTTP port the host listens on. */
  port: number;
  /**
   * Path of the streamable-HTTP endpoint.
   *
   * @defaultValue `DEFAULT_ENDPOINT_PATH`
   */
  path?: string;
  /**
   * The host speaks HTTPS.
   *
   * @defaultValue `false`
   */
  tls?: boolean;
  /**
   * Names of headers a client must send to use the endpoint, such as `X-Api-Key`. Never their values: the
   * announcement is public.
   *
   * @defaultValue `[]`
   */
  requiredHeaders?: string[];
  /** The mDNS hostname to advertise; the machine's own name plus `.local` when unset. */
  host?: string;
  /** Told about socket errors after the announcement; they are emitted as process warnings when unset. */
  onError?: (error: Error) => void;
}

/**
 * What an endpoint's TXT record holds, with defaults filled in for whatever its options leave out.
 *
 * @param options - The endpoint's options.
 * @returns Its path, TLS flag and required header names.
 */
export function announcedRecord(options: AdvertiseOptions): McpTxtRecord {
  const { path = DEFAULT_ENDPOINT_PATH, tls = false, requiredHeaders = [] } = options;
  return { path, tls, requiredHeaders };
}

/**
 * Advertises an MCP endpoint as `_mcp._tcp`, resolving once the announcement has gone out.
 *
 * @param options - The instance name, port, path and required headers.
 * @param [overrides] - mDNS settings to change.
 * @returns The advertisement, to stop on shutdown.
 * @throws {@link AdvertiseError} If the announcement does not go out in time or the socket fails first.
 * @throws If the name is empty or over 63 bytes, the path is not absolute, a header name is invalid, or
 * bonjour-service is not installed.
 *
 * @remarks
 * Advertise each endpoint a host serves under its own name. It shares the process's one mDNS responder with any
 * other discovery package (graphql-mdns-discovery, say), so stopping one advertisement leaves the others resolvable.
 */
export async function advertise(
  options: AdvertiseOptions,
  overrides: Partial<MdnsSettings> = {},
): Promise<Advertisement> {
  const { name, port, host, onError } = options;
  assertInstanceName(name);
  const txt = buildTxtRecord(announcedRecord(options));
  return advertiseService({ type: MCP_SERVICE_TYPE, name, port, txt, host, onError }, overrides);
}

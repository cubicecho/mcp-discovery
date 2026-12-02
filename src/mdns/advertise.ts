/**
 * Advertising an MCP host on the local network as an `_mcp._tcp` service.
 */

import type { MdnsSettings } from '@cubicecho/discovery-core';
import { type Advertisement, advertiseService } from '@cubicecho/discovery-core/mdns';
import { AI_CATALOG_WELL_KNOWN_PATH } from '../core/consts.ts';
import { buildTxtRecord, DEFAULT_ENDPOINT_PATH, MCP_SERVICE_TYPE } from './txt-record.ts';

/** What to advertise. */
export interface AdvertiseOptions {
  /** The instance name people see when browsing, e.g. `MCP Router on nas`. Unique on the network. */
  name: string;
  /** The HTTP port the host listens on. */
  port: number;
  /**
   * Path of the main streamable-HTTP endpoint.
   *
   * @defaultValue `DEFAULT_ENDPOINT_PATH`
   */
  path?: string;
  /**
   * Path of the host's AI Catalog.
   *
   * @defaultValue `AI_CATALOG_WELL_KNOWN_PATH`
   */
  catalogPath?: string;
  /**
   * The host speaks HTTPS.
   *
   * @defaultValue `false`
   */
  tls?: boolean;
  /** The mDNS hostname to advertise; the machine's own name plus `.local` when unset. */
  host?: string;
  /** Told about socket errors after the announcement; they are emitted as process warnings when unset. */
  onError?: (error: Error) => void;
}

/**
 * Advertises an MCP host as `_mcp._tcp`, resolving once the announcement has gone out.
 *
 * @param options - The instance name, port and paths.
 * @param [overrides] - mDNS settings to change.
 * @returns The advertisement, to stop on shutdown.
 * @throws {@link AdvertiseError} If the announcement does not go out in time or the socket fails first.
 * @throws If a path is not absolute, or bonjour-service is not installed.
 *
 * @remarks
 * It shares the process's one mDNS responder with any other discovery package (graphql-mdns-discovery, say),
 * so stopping one advertisement leaves the others resolvable.
 */
export async function advertise(
  options: AdvertiseOptions,
  overrides: Partial<MdnsSettings> = {},
): Promise<Advertisement> {
  const { name, port, path = DEFAULT_ENDPOINT_PATH, catalogPath = AI_CATALOG_WELL_KNOWN_PATH, tls = false } = options;
  const txt = buildTxtRecord({ path, catalogPath, tls });
  return advertiseService(
    { type: MCP_SERVICE_TYPE, name, port, txt, host: options.host, onError: options.onError },
    overrides,
  );
}

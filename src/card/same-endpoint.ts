/**
 * Telling whether two URLs are the same MCP endpoint.
 */

/**
 * One spelling of an endpoint URL.
 *
 * @param url - A URL.
 * @returns It without a trailing slash or fragment, or as given when it does not parse.
 */
function normalized(url: string): string {
  const isUnparsable = URL.canParse(url) === false;
  if (isUnparsable) {
    return url;
  }
  const { origin, pathname, search } = new URL(url);
  return `${origin}${pathname.replace(/\/+$/, '')}${search}`;
}

/**
 * Whether two URLs are the same endpoint however they were written, so one typed by hand matches one found.
 *
 * @param left - A URL.
 * @param right - Another.
 * @returns True when they differ only in a trailing slash, a fragment, a default port, or the host's case.
 */
export function isSameEndpoint(left: string, right: string): boolean {
  return normalized(left) === normalized(right);
}

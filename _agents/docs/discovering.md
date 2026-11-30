# Discover the servers on a known host

Reads a host's AI Catalog and every Server Card in it, with a typed error for each card that couldn't be read.

```ts
import { cardConnection, discover } from '@cubicecho/mcp-discovery';

const { servers, failures } = await discover('https://mcp.example.com');

for (const { card, cardUrl } of servers) {
  const connection = cardConnection(card);
  console.log(card.name, connection?.url ?? 'no usable endpoint', cardUrl ?? 'inline');
}
for (const { entry, error } of failures) {
  console.warn(entry.identifier, error.message);
}
```

`discover` takes an origin and ignores any path on it. When the catalog is somewhere else, such as an mDNS host's `catalogUrl`, use `discoverCatalog(catalogUrl)`, which returns the same thing.

Only Server Card entries are read, and nested catalogs are not followed. Entries of other types are in the returned `catalog.entries`.

## Errors

`discover` and `discoverCatalog` reject when the catalog itself can't be read. A card that can't be read goes in `failures`, and the rest still come back. Both use the same classes:

```ts
import { DocumentFetchError, discover, InvalidDocumentError } from '@cubicecho/mcp-discovery';

try {
  await discover('http://nas.local:3000');
} catch (error) {
  if (error instanceof DocumentFetchError) {
    console.error('unreachable, or an error status:', error.source, error.status); // null when no response arrived
  } else if (error instanceof InvalidDocumentError) {
    console.error('not JSON, or not a valid 1.x catalog:', error.message);
  } else {
    throw error;
  }
}
```

## Limits, cancelling and headers

Every fetch, the catalog's and each card's, is bounded in time and size by `FETCH_DEFAULTS`. The second argument changes the limits; the third takes an abort signal and a `fetch`:

```ts
import { discover } from '@cubicecho/mcp-discovery';

const controller = new AbortController();
const discovery = await discover(
  'https://mcp.example.com',
  { timeoutMs: 2000, maxDocumentBytes: 64 * 1024 },
  {
    signal: controller.signal,
    fetch: (url, init) => {
      const headers = new Headers(init?.headers);
      headers.set('User-Agent', 'my-client');
      return fetch(url, { ...init, headers });
    },
  },
);
console.log(discovery.servers.length);
```

A replacement `fetch` passes `init` on, as above: it carries the abort signal that enforces the timeout.

A card is unauthenticated and advisory. Don't base a security decision on what it says.

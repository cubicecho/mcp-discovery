# Serve cards and a catalog over HTTP

Makes a server discoverable: one middleware that serves the AI Catalog and every endpoint's card, or single handlers when the public URL is fixed.

- [The middleware](#the-middleware)
- [Fixed public URLs](#fixed-public-urls)
- [Without Node's request and response](#without-nodes-request-and-response)
- [What every response carries](#what-every-response-carries)
- [Point a web page at the catalog](#point-a-web-page-at-the-catalog)

## The middleware

`discoveryMiddleware` answers `/.well-known/ai-catalog.json` and `<path>/server-card` for each endpoint, and hands every other request to `next`. With plain `node:http`:

```ts
import { createServer } from 'node:http';
import { airIdentifier, createServerCard, discoveryMiddleware } from '@cubicecho/mcp-discovery';

const discovery = discoveryMiddleware(() => [
  {
    path: '/mcp',
    identifier: airIdentifier('example.com', 'weather'),
    card: ({ endpointUrl }) =>
      createServerCard({
        name: 'com.example/weather',
        version: '1.2.0',
        description: 'Weather forecasts.',
        remotes: [{ type: 'streamable-http', url: endpointUrl }],
      }),
  },
]);

createServer((request, response) => {
  discovery(request, response, (error) => {
    response.writeHead(error ? 500 : 404);
    response.end();
  });
}).listen(3000, '0.0.0.0');
```

In Express 5, mount it at the root, before any auth guard:

```ts
import { createServerCard, discoveryMiddleware } from '@cubicecho/mcp-discovery';
import express from 'express';

const app = express();
app.use(
  discoveryMiddleware(() => [
    {
      path: '/mcp',
      identifier: 'urn:air:example.com:mcp:weather',
      card: ({ endpointUrl }) =>
        createServerCard({
          name: 'com.example/weather',
          version: '1.2.0',
          description: 'Weather forecasts.',
          remotes: [{ type: 'streamable-http', url: endpointUrl }],
        }),
    },
  ]),
);
// The auth guard and the /mcp route follow.
app.listen(3000, '0.0.0.0');
```

The endpoint list and the cards are built per request, so both follow live config, and both may be async. Every URL comes from the request's `Host` header, and is `https` only when the request arrived over a TLS socket. An error from the list or a card goes to `next`.

## Fixed public URLs

Behind a TLS-terminating proxy the middleware would write `http://` URLs. Serve documents built from the public URL instead:

```ts
import {
  AI_CATALOG_WELL_KNOWN_PATH,
  aiCatalogHandler,
  airIdentifier,
  createAiCatalog,
  createServerCard,
  SERVER_CARD_PATH,
  serverCardEntry,
  serverCardHandler,
  serverCardUrl,
} from '@cubicecho/mcp-discovery';
import express from 'express';

const endpoint = 'https://mcp.example.com/mcp';

const card = createServerCard({
  name: 'com.example/weather',
  version: '1.2.0',
  description: 'Weather forecasts.',
  remotes: [{ type: 'streamable-http', url: endpoint }],
});
const catalog = createAiCatalog({
  entries: [serverCardEntry(airIdentifier('example.com', 'weather'), serverCardUrl(endpoint))],
});

const app = express();
app.all(`/mcp${SERVER_CARD_PATH}`, serverCardHandler(() => card));
app.all(AI_CATALOG_WELL_KNOWN_PATH, aiCatalogHandler(() => catalog));
app.listen(3000);
```

Each handler takes a function from the request to the document, sync or async. Route every method to it (`app.all`), because it also answers `HEAD`, CORS preflights and `405`. It is async and rejects when the function throws: Express 5 forwards that to its error handler, and in plain `node:http` you catch it yourself.

## Without Node's request and response

`documentResponse` returns the status, headers and body to send, for a fetch-style handler:

```ts
import { createServerCard, documentResponse, SERVER_CARD_MEDIA_TYPE } from '@cubicecho/mcp-discovery';

const card = createServerCard({ name: 'com.example/weather', version: '1.2.0', description: 'Weather forecasts.' });

export function serveCard(request: Request): Response {
  const { status, headers, body } = documentResponse(card, SERVER_CARD_MEDIA_TYPE, {
    method: request.method,
    ifNoneMatch: request.headers.get('if-none-match') ?? undefined,
  });
  return new Response(body === '' ? null : body, { status, headers });
}
```

The `null` matters: `Response` throws when a `204` or `304` has even an empty string as its body.

## What every response carries

Open CORS, `Cache-Control: public, max-age=3600`, an `ETag`, and a `304` for a matching `If-None-Match`. Pass `{ maxAgeSeconds }` as the last argument of the middleware or a handler to change the lifetime.

These documents are public by design. Nothing here filters what you pass in, so leave out tokens, private hosts and per-user data.

## Point a web page at the catalog

```ts
import { AI_CATALOG_WELL_KNOWN_PATH, aiCatalogLinkHeader } from '@cubicecho/mcp-discovery';

const headers = { Link: aiCatalogLinkHeader(AI_CATALOG_WELL_KNOWN_PATH) };
// </.well-known/ai-catalog.json>; rel="ai-catalog"
```

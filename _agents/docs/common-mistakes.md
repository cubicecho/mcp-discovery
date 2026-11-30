# Common mistakes

Mistakes that type-check and mostly fail silently, each with what happens and the fix.

- [Ignoring failures](#ignoring-failures)
- [Connecting to the first remote](#connecting-to-the-first-remote)
- [Hard-coding the endpoint URL in a card](#hard-coding-the-endpoint-url-in-a-card)
- [Using the middleware behind a TLS-terminating proxy](#using-the-middleware-behind-a-tls-terminating-proxy)
- [Mounting the middleware under a path or behind auth](#mounting-the-middleware-under-a-path-or-behind-auth)
- [Expecting a bad card to fail at startup](#expecting-a-bad-card-to-fail-at-startup)
- [Advertising HTTPS without tls](#advertising-https-without-tls)
- [Advertising a server bound to localhost, or before listen](#advertising-a-server-bound-to-localhost-or-before-listen)
- [Letting one host end a loop over findHosts](#letting-one-host-end-a-loop-over-findhosts)
- [Giving two endpoints on a host the same card name](#giving-two-endpoints-on-a-host-the-same-card-name)
- [Deleting a server's settings on onDown](#deleting-a-servers-settings-on-ondown)
- [Throwing from a watch handler](#throwing-from-a-watch-handler)

## Ignoring failures

A card that can't be fetched or doesn't validate is left out of `servers` and nothing throws, so a host looks like it has fewer servers than it lists.

```ts
import { discover } from '@cubicecho/mcp-discovery';

const { servers, failures } = await discover('https://mcp.example.com');
for (const { entry, error } of failures) {
  console.warn(`${entry.identifier}: ${error.message}`);
}
console.log(servers.length);
```

## Connecting to the first remote

`card.remotes[0].url` may be SSE-only, or a template such as `https://{region}.example.com/mcp`. `cardConnection` skips those, returns `null` when nothing is left, and names the headers the user must supply.

```ts
import { cardConnection, fetchServerCard } from '@cubicecho/mcp-discovery';

const connection = cardConnection(await fetchServerCard('https://mcp.example.com/mcp/server-card'));
if (connection !== null) {
  console.log(connection.url, connection.requiredHeaders);
}
```

## Hard-coding the endpoint URL in a card

With `url: 'http://localhost:3000/mcp'` in the `card` builder, every client on the LAN is told to connect to itself. Use the `endpointUrl` the builder is given, which is the URL this client reached.

```ts
import { createServerCard, discoveryMiddleware } from '@cubicecho/mcp-discovery';

export const discovery = discoveryMiddleware(() => [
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
]);
```

## Using the middleware behind a TLS-terminating proxy

The scheme comes from the socket, and `X-Forwarded-Proto` is not read, so every URL in the documents says `http://`. Serve fixed documents built from the public URL: [Fixed public URLs](serving.md#fixed-public-urls).

## Mounting the middleware under a path or behind auth

`app.use('/api', discoveryMiddleware(...))` answers at `/api/.well-known/ai-catalog.json`, where `discover` doesn't look, and its URLs lack `/api`. Behind an auth guard, clients get the guard's 401. Mount it at the root before any guard, and put the prefix in the endpoint's `path`: `path: '/api/mcp'`.

## Expecting a bad card to fail at startup

The middleware runs `card` per request, so an over-long description or a bad name throws only when someone asks for the card. The catalog still lists the server, and clients see it in `failures`. Build the card once at startup, or in a test, to fail early.

```ts
import { createServerCard } from '@cubicecho/mcp-discovery';

export const weatherCard = (url: string) =>
  createServerCard({
    name: 'com.example/weather',
    version: '1.2.0',
    description: 'Weather forecasts.',
    remotes: [{ type: 'streamable-http', url }],
  });

weatherCard('http://localhost/mcp'); // throws here when a field is invalid
```

## Advertising HTTPS without tls

`tls` defaults to `false`, so finders build `http://` URLs for the HTTPS port and can't read the catalog.

```ts
import { advertise } from '@cubicecho/mcp-discovery/mdns';

await advertise({ name: 'Skills on nas', port: 3443, tls: true });
```

## Advertising a server bound to localhost, or before listen

mDNS announces the machine's LAN address, so a server bound to `127.0.0.1` is found and can't be reached. A watcher that reads the catalog before the server listens tries again only at its next refresh. Listen on `0.0.0.0` and advertise in the `listen` callback, as in [Advertise](mdns.md#advertise).

## Letting one host end a loop over findHosts

`discoverCatalog` rejects when a host's catalog can't be read, and any software can advertise `_mcp._tcp`, so without a `try` one such host hides the ones after it.

```ts
import { type Discovery, discoverCatalog } from '@cubicecho/mcp-discovery';
import { findHosts } from '@cubicecho/mcp-discovery/mdns';

const hosts = await findHosts();
const results = await Promise.allSettled(hosts.map((host) => discoverCatalog(host.catalogUrl)));
const discoveries: Discovery[] = results.flatMap((result) => (result.status === 'fulfilled' ? [result.value] : []));
console.log(discoveries.length);
```

## Giving two endpoints on a host the same card name

`watchServers` keys servers `<instance name>/<card name>`, so of two cards with one name on a host only the last in the catalog is reported. Give each endpoint its own name: `com.example.notes/team`, `com.example.notes/personal`.

## Deleting a server's settings on onDown

`onDown` also fires when a reboot drops the host, and when one card fails to load on a refresh. Mark the server offline and keep its settings; `onUp` reports it again under the same `key`.

## Throwing from a watch handler

An error thrown by `watchServers`' `onUp` or `onDown` does not reach `onError`. It is an unhandled rejection, and if the process survives it, that host's catalog is never read again. A rejected promise from an `async` handler is unhandled too. Catch inside the handler.

```ts
import { type LanServer, watchServers } from '@cubicecho/mcp-discovery/mdns';

async function link(server: LanServer): Promise<void> {
  console.log('linking', server.key);
}

await watchServers({
  onUp: (server) => {
    link(server).catch((error) => console.warn(server.key, error));
  },
});
```

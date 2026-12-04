# Common mistakes

Mistakes that type-check and mostly fail silently, each with what happens and the fix.

- [Putting a key behind server/discover](#putting-a-key-behind-serverdiscover)
- [Treating discovered: null as down](#treating-discovered-null-as-down)
- [Advertising several endpoints under one name](#advertising-several-endpoints-under-one-name)
- [Skipping only one of your own names](#skipping-only-one-of-your-own-names)
- [Keying state on the server's name](#keying-state-on-the-servers-name)
- [Advertising HTTPS without tls](#advertising-https-without-tls)
- [Advertising a server bound to localhost, or before listen](#advertising-a-server-bound-to-localhost-or-before-listen)
- [Letting one endpoint end a loop over findEndpoints](#letting-one-endpoint-end-a-loop-over-findendpoints)
- [Deleting a server's settings on onDown](#deleting-a-servers-settings-on-ondown)
- [Rejecting from an async watch handler](#rejecting-from-an-async-watch-handler)

## Putting a key behind server/discover

An auth guard in front of the whole endpoint answers `server/discover` with 401, so every watcher reports the server with `discovered: null` and nobody learns what it is before they have a key. Let `server/discover` through without one, and keep what it says free of anything private.

## Treating discovered: null as down

A server whose `discovered` is `null` is there: it answered 401 or 403. Show it as "needs a key", with `connection.requiredHeaders` when its record names them, rather than dropping it. A version 1 record names none, so the list can be empty.

## Advertising several endpoints under one name

Each endpoint is its own `_mcp._tcp` service, and the instance name is its identity on the network. A second `advertise` with a name already announced finds it taken and rejects with `AdvertiseError` once `announceTimeoutMs` runs out, and a watcher could only key both on that one name. Give each endpoint its own name: `Skills on nas`, `Skills admin on nas`.

## Skipping only one of your own names

A process that advertises several endpoints sees every one of them. Pass all of them to `createServerFinder`'s `ownInstanceNames`, and set `ownPort`, or the finder offers this process back to itself.

```ts
import { createServerFinder } from '@cubicecho/mcp-discovery/mdns';

const advertised = ['My Router on nas', 'My Router admin on nas'];

export const finder = createServerFinder({
  isWanted: () => true,
  ownInstanceNames: () => advertised,
  ownPort: () => 3000,
  log: (message) => console.log(message),
});
```

## Keying state on the server's name

Two machines running the same server both say `serverInfo.name: 'skills'`, so state keyed on it merges them. Key on `LanServer.key`, the instance name, which is unique on the network.

## Advertising HTTPS without tls

`tls` defaults to `false`, so finders build `http://` URLs for the HTTPS port and can't ask it anything.

```ts
import { advertise } from '@cubicecho/mcp-discovery/mdns';

await advertise({ name: 'Skills on nas', port: 3443, tls: true });
```

## Advertising a server bound to localhost, or before listen

mDNS announces the machine's LAN address, so a server bound to `127.0.0.1` is found and can't be reached. A watcher that asks the endpoint before the server listens tries again only at its next refresh. Listen on `0.0.0.0` and advertise in the `listen` callback, as in [Advertise](mdns.md#advertise).

## Letting one endpoint end a loop over findEndpoints

`discoverServer` rejects when an endpoint doesn't answer, and any software can advertise `_mcp._tcp`, so without a `try` one such endpoint hides the ones after it.

```ts
import { type DiscoveredServer, discoverServer } from '@cubicecho/mcp-discovery';
import { findEndpoints } from '@cubicecho/mcp-discovery/mdns';

const endpoints = await findEndpoints();
const results = await Promise.allSettled(endpoints.map((endpoint) => discoverServer(endpoint.url)));
const servers: DiscoveredServer[] = results.flatMap((result) => (result.status === 'fulfilled' ? [result.value] : []));
console.log(servers.length);
```

## Deleting a server's settings on onDown

`onDown` also fires when a reboot drops the endpoint, and when it fails to answer several reads in a row. Mark the server offline and keep its settings; `onUp` reports it again under the same `key`.

## Rejecting from an async watch handler

`watchServers` sends an error its `onUp` or `onDown` throws to `onError`, but it doesn't await a promise they return, so a rejected one is unhandled and ends the process. Catch inside the handler.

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

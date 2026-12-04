# Ask a server what it is

`discoverServer` asks an MCP endpoint whose URL you know what it is: its name, version, protocol versions, capabilities and instructions. It works without mDNS; [`watchServers`](watching-servers.md) calls it for every endpoint it finds.

- [Discover a server](#discover-a-server)
- [Older servers](#older-servers)
- [Servers that want credentials](#servers-that-want-credentials)
- [Is it one you already have?](#is-it-one-you-already-have)
- [Extensions](#extensions)
- [Errors, limits and cancelling](#errors-limits-and-cancelling)

## Discover a server

```ts
import { discoverServer } from '@cubicecho/mcp-discovery';

const server = await discoverServer('http://nas.local:3000/mcp');
console.log(server.serverInfo.name, server.serverInfo.version);
console.log(server.protocolVersions, server.capabilities, server.instructions);
```

It POSTs `server/discover` (MCP 2026-07-28), with the `MCP-Protocol-Version` and `Mcp-Method` headers and the protocol version, `clientInfo` and client capabilities in `_meta`. The answer may come as JSON or as a server-sent event stream. A server on `@modelcontextprotocol/server` 2.x answers it on its own: nothing in this package serves anything.

`ttlMs` is how long the server says its answer may be reused, or `null` when it didn't say. Tools, resources and prompts are not in the answer; list them over a connection.

## Older servers

A server that doesn't take `server/discover`, answering with a JSON-RPC error or with HTTP 400, 404 or 405, is asked with `initialize` instead. The session that opens is ended at once with a `DELETE`. Then:

- `method` is `'initialize'` rather than `'server/discover'`;
- `protocolVersions` holds the one version it negotiated;
- `ttlMs` is `null`.

`DiscoveryMethod` names both values. Nothing else differs, so most callers never look.

## Servers that want credentials

An endpoint that wants a key before it answers says 401 or 403. That rejects with a `DocumentFetchError` whose `status` is that code, which `isCredentialsRefusal` tells apart from any other failure. Pass the header in the third argument once a person has supplied it:

```ts
import { discoverServer, isCredentialsRefusal } from '@cubicecho/mcp-discovery';

const url = 'http://nas.local:3000/mcp';
try {
  await discoverServer(url);
} catch (error) {
  if (isCredentialsRefusal(error)) {
    const server = await discoverServer(url, {}, { headers: { 'X-Api-Key': process.env.SKILLS_KEY ?? '' } });
    console.log(server.serverInfo.name);
  }
}
```

The header names an endpoint needs come from its mDNS record ([`requiredHeaders`](mdns.md#the-txt-record)). A server should let `server/discover` through without a key, since a client must learn what it is before it has one.

## Is it one you already have?

`isSameEndpoint(left, right)` says whether two URLs are the same endpoint however they were written: a trailing slash, a fragment, a default port or the host's case. Use it to match a found server against one a person added by hand.

```ts
import { isSameEndpoint } from '@cubicecho/mcp-discovery';

isSameEndpoint('http://NAS:80/mcp/', 'http://nas/mcp'); // true
```

## Extensions

`serverExtensions` reads `capabilities.extensions`: each extension a server declares, by identifier, with its settings.

```ts
import { discoverServer, serverExtensions } from '@cubicecho/mcp-discovery';

const server = await discoverServer('http://nas.local:3000/mcp');
for (const [id, settings] of Object.entries(serverExtensions(server))) {
  console.log(id, settings);
}
```

It is empty when the server declares none, as every server answering only `initialize` on an SDK before 2.x does.

## Errors, limits and cancelling

| Rejects with | When |
| --- | --- |
| `DocumentFetchError` | The endpoint can't be reached, times out, sends too much, or answers an error status (a 400, 404 or 405 only when `initialize` gets one too). `status` is `null` when no response arrived |
| `InvalidDocumentError` | The body holds no JSON-RPC answer, the answer isn't a discover or initialize result, or `initialize` is refused |

Both extend `DiscoveryError`. Each request is bounded by `FETCH_DEFAULTS`; the second argument changes `timeoutMs` and `maxDocumentBytes`, and the third takes headers, an abort signal and a `fetch`:

```ts
import { discoverServer } from '@cubicecho/mcp-discovery';

const controller = new AbortController();
const server = await discoverServer(
  'http://nas.local:3000/mcp',
  { timeoutMs: 2000, maxDocumentBytes: 64 * 1024 },
  {
    signal: controller.signal,
    fetch: (input, init) => {
      const headers = new Headers(init?.headers);
      headers.set('User-Agent', 'my-client');
      return fetch(input, { ...init, headers });
    },
  },
);
console.log(server.serverInfo.name);
```

A replacement `fetch` passes `init` on, as above: it carries the body, the method and the abort signal that enforces the timeout.

What a server says of itself is unauthenticated. Decide what to connect to by your own policy, not by its name.

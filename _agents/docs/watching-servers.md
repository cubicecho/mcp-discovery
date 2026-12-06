# Watch the LAN for servers

`watchServers` browses for MCP endpoints, asks each one what it is with [`discoverServer`](discovering.md), and reports servers as they appear, change and go. Which of them to connect to is the caller's policy.

- [What a server carries](#what-a-server-carries)
- [When endpoints are asked](#when-endpoints-are-asked)
- [Following a setting](#following-a-setting)
- [Choosing what to link](#choosing-what-to-link)
- [Without mDNS](#without-mdns)

```ts
import { type LanServer, watchServers } from '@cubicecho/mcp-discovery/mdns';

const ownInstanceNames = ['My Router on nas']; // the names this process advertises under, if any
const linked = new Map<string, string>();

function isAllowed(server: LanServer): boolean {
  return ownInstanceNames.includes(server.key) === false;
}

const watch = await watchServers({
  onUp: (server) => {
    linked.delete(server.key); // also called when a known server changed
    if (isAllowed(server) === false) {
      return;
    }
    if (server.discovered === null || server.connection.requiredHeaders.length > 0) {
      console.log(`${server.key} needs ${server.connection.requiredHeaders.join(', ') || 'credentials'}`);
      return;
    }
    linked.set(server.key, server.connection.url);
  },
  onDown: (server) => {
    linked.delete(server.key);
  },
  onError: (error) => console.warn(error.message),
});

process.once('SIGTERM', async () => {
  await watch.stop();
  process.exit(0);
});
```

## What a server carries

| Field | Is |
| --- | --- |
| `key` | The instance name the endpoint is advertised under, unique on the network. Key your own state on it |
| `endpoint` | The `McpEndpoint` mDNS found: its name, URL, addresses and TXT record |
| `discovered` | What it said it is (`DiscoveredServer`), or `null` when it answered 401 or 403 and wants credentials first |
| `connection` | `url`, the streamable-HTTP endpoint, and `requiredHeaders`, the header names from its TXT record |

- `onUp` fires for a new server, a changed answer (a new version, other capabilities), a changed record, and an endpoint that moved to another address. A changed `ttlMs` alone is not a change.
- `onDown` fires when the endpoint leaves, and when it fails `entryFailureLimit` reads in a row (`MDNS_DEFAULTS`). Until then a failing endpoint keeps its server known. `stop()` reports nothing.
- `onError` gets each read that failed, an error a handler threw, and socket errors. Without it they become process warnings.

## When endpoints are asked

An endpoint is asked when it appears or changes its mDNS record, and again every `refreshMs`. An answer with a `ttlMs` is reused until that runs out: a refresh before then, `watch.refresh()` included, asks nothing, unless the endpoint's record or address changed. An answer without one (after `initialize`) and a 401 or 403 are never reused. The second argument sets `refreshMs`, and the third sets the fetch limits:

```ts
import { watchServers } from '@cubicecho/mcp-discovery/mdns';

const watch = await watchServers({ onUp: ({ key }) => console.log(key) }, { refreshMs: 60_000 }, { timeoutMs: 2000 });
await watch.refresh();
console.log(watch.servers().length);
await watch.stop();
```

The watch sends no credentials, so an endpoint that wants a key is reported with `discovered: null`. Once a person supplies the header, call `discoverServer` yourself with it.

## Following a setting

`createServerFinder` is the watch behind an on/off setting: it starts and stops to match, holds what it found, and leaves out this process. A service makes its own list of suggestions from `servers()`.

```ts
import { createServerFinder } from '@cubicecho/mcp-discovery/mdns';

const settings = { lanDiscovery: true };
const added = new Set(['http://192.168.1.20:3000/mcp']);

const finder = createServerFinder({
  isWanted: () => settings.lanDiscovery,
  ownInstanceNames: () => ['My Router on nas', 'My Router admin on nas'],
  ownPort: () => 3000,
  isOffered: ({ discovered }) => discovered?.serverInfo.name !== 'mcp-router',
  onUp: ({ key, connection }) => console.log(key, connection.url),
  log: (message) => console.log(`[discovery] ${message}`),
});

await finder.sync(); // after listen, and again whenever the setting changes

for (const { key, connection } of finder.servers()) {
  console.log(key, added.has(connection.url));
}

await finder.close(); // on shutdown
```

- `sync` and `close` run one after another. A watch that can't start is logged, and the next `sync` tries again.
- `servers()` is empty while not watching, so read `isWatching()` to tell "off" from "nothing found".
- `ownInstanceNames` lists every name this process advertises, one per endpoint. `ownPort` also skips an endpoint announced from this machine (its mDNS name or an interface address) on that port, whatever its name. Other services on the machine listen on other ports and are still offered.
- `isOffered` defaults to every server, and sees servers whose `discovered` is `null`. `onUp` is also called for a changed answer or a new address, so it is where a service moves a saved URL.
- The finder only offers. Add a server when a person asks for it.

## Choosing what to link

mDNS and `server/discover` are unauthenticated: anything on the LAN can advertise any name and say anything of itself. Linking automatically means trusting the LAN with the tools your agents see. A name allowlist limits accidents but stops no attacker.

- Skip your own instance names, because a process that also advertises sees itself.
- A proxy that advertises the servers it links marks itself (its `serverInfo` name, or an extension it declares) and skips servers with the mark. Otherwise two proxies link each other in a loop.
- A server with `requiredHeaders`, or with `discovered: null`, waits for a person to supply them.
- Keep a server's settings on `onDown`, since a reboot looks the same as a removal.

## Without mDNS

`createServerTracker(handlers, readServer)` is the same diffing with the endpoints supplied by you, for tests or another source of endpoints. Pass `(endpoint) => discoverServer(endpoint.url)` as `readServer`, and call `hostUp` and `hostDown` with each `McpEndpoint` (`toMcpEndpoint` builds one from a found service).

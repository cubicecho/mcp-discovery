# Watch the LAN for servers

`watchServers` browses for hosts, reads each one's AI Catalog, and reports MCP servers as they appear, change and go. Which of them to connect to is the caller's policy.

```ts
import { type LanServer, watchServers } from '@cubicecho/mcp-discovery/mdns';

const ownInstance = 'My Router on nas'; // the name this process advertises under, if it does
const linked = new Map<string, string>();

function isAllowed(server: LanServer): boolean {
  return server.host.name !== ownInstance && server.card.name.startsWith('io.github.cubicecho.');
}

const watch = await watchServers({
  onUp: (server) => {
    linked.delete(server.key); // also called when a known server changed
    if (isAllowed(server) === false || server.connection === null) {
      return;
    }
    if (server.connection.requiredHeaders.length > 0) {
      console.log(`${server.key} needs ${server.connection.requiredHeaders.join(', ')}`);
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

- `key` is `<instance name>/<card name>`. Key your own state on it.
- `connection` is the result of `cardConnection`, and is `null` when the card has no usable streamable-HTTP remote.
- `onUp` fires for a new server, a changed card, and a host that moved to another address.
- `onDown` fires when the host leaves, when its catalog stops listing the server, and when the server's card fails to load `entryFailureLimit` reads in a row (`MDNS_DEFAULTS`). Until then a failing card keeps its server known. An inline card that stops validating is reported down at once. `stop()` reports nothing.
- `onError` gets each catalog and card that couldn't be read, and socket errors. Without it they become process warnings.

## When catalogs are read

A catalog is read when its host appears or changes its mDNS record, and again every `refreshMs`. A server added to or removed from a running host shows up at the next refresh. `watch.refresh()` re-reads every host now. The second argument sets `refreshMs`, and the third sets the fetch limits:

```ts
import { watchServers } from '@cubicecho/mcp-discovery/mdns';

const watch = await watchServers({ onUp: ({ key }) => console.log(key) }, { refreshMs: 60_000 }, { timeoutMs: 2000 });
await watch.refresh();
console.log(watch.servers().length);
await watch.stop();
```

When a whole catalog can't be read, what was known about the host stays. When one card in a readable catalog fails, that server is reported down until a later read succeeds.

## Choosing what to link

mDNS and cards are unauthenticated: anything on the LAN can advertise any name. Linking automatically means trusting the LAN with the tools your agents see. A name allowlist limits accidents but stops no attacker.

- Skip your own instance name, because a process that also advertises sees itself.
- A proxy that advertises the servers it links marks its cards (a `_meta` key) and skips cards with the mark. Otherwise two proxies link each other in a loop.
- A server with `requiredHeaders` waits for the user to supply them.
- Keep a server's settings on `onDown`, since a reboot looks the same as a removal.

## Without mDNS

`createServerTracker(handlers, readCatalog)` is the same diffing with the hosts supplied by you, for tests or another source of hosts. Pass `discoverCatalog` as `readCatalog`, and call `hostUp` and `hostDown`.

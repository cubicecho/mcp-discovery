<!-- AI agents: read llms.txt and _agents/docs/ for the full, version-matched API. -->

# @cubicecho/mcp-discovery

Advertise and discover MCP servers.

On a LAN, each MCP endpoint announces itself over mDNS as an `_mcp._tcp` service, with its path and the names of
any headers it needs. A client finds it there, then asks the endpoint what it is with
[`server/discover`][discover] (MCP 2026-07-28), or `initialize` on an older server: its name, version,
capabilities and instructions. The server is the one source of what it is, so nothing can drift from it.

This package does both halves: it advertises endpoints and finds them, and it asks a known URL what it is with or
without mDNS. It serves nothing: a server on `@modelcontextprotocol/server` 2.x answers `server/discover` itself.
mDNS and what a server says are unauthenticated, so what to connect to stays your decision.

[discover]: https://modelcontextprotocol.io/specification/2026-07-28

## Install

```bash
npm install @cubicecho/mcp-discovery zod
npm install bonjour-service   # only for mDNS
```

Node 22 or later, ESM only.

## Quick start: find the MCP servers on your LAN

On each server, once its MCP endpoint at `/mcp` is listening on `0.0.0.0`, announce it:

```js
import { advertise } from '@cubicecho/mcp-discovery/mdns';

const advertisement = await advertise({ name: 'Skills on nas', port: 3000 });
process.once('SIGINT', async () => {
  await advertisement.stop();
  process.exit(0);
});
```

On a client, save this as `watch.mjs` and run `node watch.mjs`. It reports each server as it comes and goes:

```js
import { watchServers } from '@cubicecho/mcp-discovery/mdns';

const watch = await watchServers({
  onUp: ({ key, discovered, connection }) =>
    console.log('found', key, connection.url, discovered?.serverInfo.name ?? 'needs a key'),
  onDown: ({ key }) => console.log('gone', key),
});

process.once('SIGINT', async () => {
  await watch.stop();
  process.exit(0);
});
```

## Documentation

- [Install and entry points](https://github.com/cubicecho/mcp-discovery/blob/main/_agents/docs/01-install.md)
- [Discovering](https://github.com/cubicecho/mcp-discovery/blob/main/_agents/docs/discovering.md) what a server is, from its URL
- [mDNS](https://github.com/cubicecho/mcp-discovery/blob/main/_agents/docs/mdns.md): advertising and finding endpoints
- [Watching servers](https://github.com/cubicecho/mcp-discovery/blob/main/_agents/docs/watching-servers.md) on the LAN
- [Beside graphql-mdns-discovery](https://github.com/cubicecho/mcp-discovery/blob/main/_agents/docs/beside-graphql-mdns-discovery.md)
- [Common mistakes](https://github.com/cubicecho/mcp-discovery/blob/main/_agents/docs/common-mistakes.md)
- [Every export](https://cdn.jsdelivr.net/npm/@cubicecho/mcp-discovery/llms.txt), as `llms.txt`
- [Design decisions](https://github.com/cubicecho/mcp-discovery/blob/main/_agents/specs.md)
- [Changelog](https://github.com/cubicecho/mcp-discovery/blob/main/CHANGELOG.md)

## License

[MIT](https://github.com/cubicecho/mcp-discovery/blob/main/LICENSE)

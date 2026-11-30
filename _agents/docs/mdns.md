# Advertise and find hosts on the LAN

Announces an MCP host over mDNS as an `_mcp._tcp` service, and finds the hosts others announce. mDNS says where a host is, and the host's AI Catalog says what it serves.

This needs `bonjour-service`, and a container needs the host's network: see [Install](01-install.md#docker).

- [Advertise](#advertise)
- [Follow a setting](#follow-a-setting)
- [Find hosts once](#find-hosts-once)
- [Watch hosts](#watch-hosts)
- [The TXT record](#the-txt-record)

## Advertise

Serve the catalog first (see [Serving](serving.md)), listen on the LAN, then advertise:

```ts
import { createServer } from 'node:http';
import { hostname } from 'node:os';
import { airIdentifier, createServerCard, discoveryMiddleware, hostSlug } from '@cubicecho/mcp-discovery';
import { advertise } from '@cubicecho/mcp-discovery/mdns';

const port = 3000;
const instance = hostSlug(hostname());
const discovery = discoveryMiddleware(() => [
  {
    path: '/mcp',
    identifier: airIdentifier(`${instance}.skills`, 'skills'),
    card: ({ endpointUrl }) =>
      createServerCard({
        name: `com.example.skills.${instance}/skills`,
        version: '1.0.0',
        description: 'Skills for agents.',
        remotes: [{ type: 'streamable-http', url: endpointUrl }],
      }),
  },
]);
const server = createServer((request, response) => {
  discovery(request, response, () => response.writeHead(404).end());
});

server.listen(port, '0.0.0.0', async () => {
  const advertisement = await advertise({ name: `Skills on ${instance}`, port });
  process.once('SIGTERM', async () => {
    await advertisement.stop();
    process.exit(0);
  });
});
```

`name` is the instance name, unique on the network. Await `stop()` before exiting, because it sends the goodbye that makes watchers drop the host at once.

`advertise` rejects with `AdvertiseError` when the announcement doesn't go out in time, most often because the name is taken. Socket errors after that go to `onError`, or to process warnings when it is unset. Set `path` when the main endpoint isn't `/mcp`, and `catalogPath` when the catalog isn't at the well-known path; each starts with a single `/`. Set `tls: true` on an HTTPS server.

## Follow a setting

`createAdvertiser` starts and stops the announcement as a setting changes. A failure is logged rather than thrown, and the next `sync()` tries again.

```ts
import { createAdvertiser } from '@cubicecho/mcp-discovery/mdns';

const settings = { mdns: true, port: 3000 };

const advertiser = createAdvertiser({
  isWanted: () => settings.mdns,
  options: () => ({ name: 'Skills on nas', port: settings.port }),
  log: (message) => console.log(message),
});

await advertiser.sync(); // after listen, and after every change to the setting
await advertiser.close(); // on shutdown
```

`options` is read only when an announcement starts. After changing the port or name of a running one, call `close()` and then `sync()`.

## Find hosts once

```ts
import { discoverCatalog } from '@cubicecho/mcp-discovery';
import { findHosts } from '@cubicecho/mcp-discovery/mdns';

for (const host of await findHosts({ browseMs: 2000 })) {
  try {
    const { servers } = await discoverCatalog(host.catalogUrl);
    console.log(host.name, servers.map(({ card }) => card.name));
  } catch (error) {
    console.warn(host.name, error);
  }
}
```

`findHosts` always listens for the whole `browseMs`. Any software can advertise `_mcp._tcp`, so catch per host: one without a readable catalog must not end the loop.

## Watch hosts

```ts
import { watchHosts } from '@cubicecho/mcp-discovery/mdns';

const watch = await watchHosts({
  onUp: (host) => console.log('up or changed', host.name, host.endpointUrl, host.catalogUrl),
  onDown: (host) => console.log('down', host.name),
  onError: (error) => console.warn(error),
});

console.log(watch.hosts());
await watch.stop();
```

To get servers rather than hosts, use [`watchServers`](watching-servers.md).

## The TXT record

| Key | Value | When it is missing |
| --- | --- | --- |
| `txtvers` | `1` | Ignored |
| `path` | Path of the main endpoint | `/mcp` |
| `catalog` | Path of the AI Catalog | `/.well-known/ai-catalog.json` |
| `tls` | `1` for HTTPS | HTTP |

There is no MCP standard for this layout. When reading, a path that isn't a plain absolute path (`//other-host/x`) is replaced by the default. A host's URLs use its first IPv4 address, or its mDNS name when it announced none, so an HTTPS host's certificate usually has to cover its IP address.

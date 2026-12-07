# Advertise and find endpoints on the LAN

Announces each MCP endpoint over mDNS as an `_mcp._tcp` service, and finds the endpoints others announce. mDNS says where an endpoint is, and the endpoint says what it is: [`discoverServer`](discovering.md).

This needs `bonjour-service`, and a container needs the host's network: see [Install](01-install.md#docker).

- [Advertise](#advertise)
- [Follow a setting](#follow-a-setting)
- [Find endpoints once](#find-endpoints-once)
- [Watch endpoints](#watch-endpoints)
- [The TXT record](#the-txt-record)

## Advertise

Serve your MCP endpoints, listen on the LAN, then advertise each endpoint under its own instance name:

```ts
import { createServer } from 'node:http';
import { hostname } from 'node:os';
import { hostSlug } from '@cubicecho/mcp-discovery';
import { advertise } from '@cubicecho/mcp-discovery/mdns';

const port = 3000;
const instance = hostSlug(hostname());

// Your MCP endpoints, at /mcp and /mcp/admin, go in this handler.
const server = createServer((_request, response) => response.writeHead(404).end());

server.listen(port, '0.0.0.0', async () => {
  const advertisements = await Promise.all([
    advertise({ name: `Skills on ${instance}`, port }),
    advertise({ name: `Skills admin on ${instance}`, port, path: '/mcp/admin', requiredHeaders: ['X-Api-Key'] }),
  ]);
  process.once('SIGTERM', async () => {
    await Promise.all(advertisements.map((advertisement) => advertisement.stop()));
    process.exit(0);
  });
});
```

- `name` is the instance name, unique on the network. A watcher keys each server on it. It must fit in one DNS label, 63 bytes of UTF-8, with no `.` (bonjour-service would announce it as `-`), or `advertise` throws. `fitInstanceName(name)`, from discovery-core, turns dots into `-` and shortens a longer name to its start, `~` and a short hash; compare what a watch finds with the fitted name.
- `path` defaults to `/mcp` and must start with a single `/`. Set `tls: true` on an HTTPS server.
- `requiredHeaders` names the headers a client must send, never their values: the announcement is public. A name that isn't a valid HTTP header name throws.
- `advertise` rejects with `AdvertiseError` when the announcement doesn't go out in time, most often because the name is taken. Socket errors after that go to `onError`, or to process warnings when it is unset.
- Await `stop()` before exiting: it sends the goodbye that makes watchers drop the endpoint at once. Every advertisement shares the process's one responder, so stopping one leaves the others resolvable.

## Follow a setting

`createAdvertiser` keeps one announcement per endpoint in step with settings that change while the process runs. Each `sync()` reads `isWanted()` and `endpoints()`: it announces an endpoint that is new, stops one that is gone, and announces again one whose port, path or headers changed, leaving the rest alone. A failure is logged rather than thrown, and the next `sync()` tries that endpoint again.

```ts
import { createAdvertiser, fitInstanceName } from '@cubicecho/mcp-discovery/mdns';

const settings = { mdns: true, port: 3000, workspaces: ['team', 'ops'] };

const advertiser = createAdvertiser({
  isWanted: () => settings.mdns,
  endpoints: () => [
    { name: 'Skills on nas', port: settings.port },
    ...settings.workspaces.map((slug) => ({
      name: fitInstanceName(`Skills on nas: w/${slug}`),
      port: settings.port,
      path: `/mcp/w/${slug}`,
      requiredHeaders: ['X-Api-Key'],
    })),
  ],
  log: (message) => console.log(message),
});

await advertiser.sync(); // after listen, and after every change to a setting
await advertiser.close(); // on shutdown
```

## Find endpoints once

```ts
import { discoverServer } from '@cubicecho/mcp-discovery';
import { findEndpoints } from '@cubicecho/mcp-discovery/mdns';

for (const endpoint of await findEndpoints({ browseMs: 2000 })) {
  try {
    const server = await discoverServer(endpoint.url);
    console.log(endpoint.name, server.serverInfo.name, endpoint.txt.requiredHeaders);
  } catch (error) {
    console.warn(endpoint.name, error);
  }
}
```

`findEndpoints` always listens for the whole `browseMs`, and gives one `McpEndpoint` per advertised instance: its `name`, `url`, `origin`, `host`, `port`, `addresses` and parsed `txt`. Any software can advertise `_mcp._tcp`, so catch per endpoint: one that doesn't answer must not end the loop.

## Watch endpoints

```ts
import { watchEndpoints } from '@cubicecho/mcp-discovery/mdns';

const watch = await watchEndpoints({
  onUp: (endpoint) => console.log('up or changed', endpoint.name, endpoint.url),
  onDown: (endpoint) => console.log('down', endpoint.name),
  onError: (error) => console.warn(error),
});

console.log(watch.hosts());
await watch.stop();
```

`hosts()` lists the endpoints known now. To get servers, each asked what it is, use [`watchServers`](watching-servers.md).

## The TXT record

| Key | Value | When it is missing |
| --- | --- | --- |
| `txtvers` | `2` | Ignored |
| `path` | Path of the streamable-HTTP endpoint | `/mcp` |
| `tls` | `1` for HTTPS | HTTP |
| `headers` | Names of the headers the endpoint needs, comma-separated (`X-Api-Key,X-Workspace`) | None needed |

There is no MCP standard for this layout. When reading, a path that isn't a plain absolute path (`//other-host/x`) is replaced by the default, and a header name that isn't one is dropped. An endpoint's URL uses its first IPv4 address, or its mDNS name when it announced none, so an HTTPS endpoint's certificate usually has to cover its IP address.

A version 1 record, from an older release of this package, also has a `catalog` key. It is ignored, and its `path`, the host's main endpoint, is read as one endpoint with no required headers.

`buildTxtRecord` and `parseTxtRecord` write and read the record, for a host that announces through another responder. `parseTxtRecord` takes a `DecodedTxt`, the record as bonjour-service decodes it, with every value unchecked.

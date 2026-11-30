# Install and choose an entry point

Which packages to install, which of the two entry points to import from, and what a container needs before mDNS works.

```sh
npm install @cubicecho/mcp-discovery zod
npm install bonjour-service   # only for @cubicecho/mcp-discovery/mdns
```

`zod` is a required peer dependency: the exported schemas are zod 4 schemas, so the app and this package must use the same zod. `bonjour-service` is an optional peer dependency. The package is ESM only, and TypeScript needs `moduleResolution` set to `bundler`, `node16` or `nodenext` to see the `./mdns` types.

## Entry points

| Import from | For | Needs bonjour-service |
| --- | --- | --- |
| `@cubicecho/mcp-discovery` | Building, serving, fetching and discovering cards and catalogs over HTTP | No |
| `@cubicecho/mcp-discovery/mdns` | Advertising and finding hosts and servers on the LAN | Yes, when a function is called |

bonjour-service loads on the first call, so importing `/mdns` without it succeeds and the call then rejects with an error that says to install it. No mDNS function is exported from the root.

## Pick a page

| The app | Reads |
| --- | --- |
| Is an MCP server that wants to be found | [Server cards](server-cards.md), [Serving](serving.md), then [mDNS](mdns.md) for the LAN |
| Connects to the servers of a host it knows | [Discovering](discovering.md) |
| Links servers on the LAN as they come and go | [Watching servers](watching-servers.md) |
| Already uses graphql-mdns-discovery | [Beside graphql-mdns-discovery](beside-graphql-mdns-discovery.md) |

Read [common mistakes](common-mistakes.md) in every case: most of them fail silently.

## Docker

mDNS needs multicast, which Docker's default bridge network drops. A container that advertises or browses runs on the host's network. HTTP serving and discovery need nothing special.

```yaml
services:
  skills:
    image: example/skills
    network_mode: host
```

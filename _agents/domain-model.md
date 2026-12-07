# Domain model

What `@cubicecho/mcp-discovery` is made of: its concepts, who may change them, and what always
holds. This file describes the code **as it is on this branch**. Proposed changes are `M`
items in `_agents/coding-standards-todos.md` and in the pull request that makes them. Use
these terms, and only these, in code, tests, docs and reviews. The standards and the locked
decisions behind them are in [`specs.md`](specs.md).

## Purpose

Lets an MCP server say on the local network that it has an endpoint, and lets a client find
such endpoints and learn what each server is, by asking the server itself.

## Flow

```
Advertisement (_mcp._tcp, one per Endpoint) ──→ Endpoint (watchEndpoints) ──→ LAN Server
                                                      │                          ↑
                                                      └──→ discoverServer ──→ Discovered Server
```

- **Advertise:** a host announces each endpoint it serves on the LAN as `_mcp._tcp`, with a
  TXT record that says its path, whether it uses HTTPS, and the names of the headers it needs
  (`advertise`, `createAdvertiser`).
- **Discover:** a client asks an endpoint what it is with `server/discover`, or `initialize`
  on an older server (`discoverServer`). This works for any known URL, with or without mDNS.
- **Watch:** a client browses for endpoints, asks each one what it is, and is told as servers
  come, change and go (`watchServers`). A finder keeps that watch behind a setting and holds
  the servers that can be offered (`createServerFinder`).

`core/` knows nothing of the others. `client/` builds on `core/`. `mdns/` builds on both, and
nothing outside `mdns/` imports it (linted in `biome.json`).

## Actors

| Actor | Is | Reaches the system through | May change |
|---|---|---|---|
| Host | A process that serves MCP endpoints, such as mcp-router or a skills server | `advertise`, `createAdvertiser`; its MCP SDK answers `server/discover` | Its own advertisements |
| Client | A process that looks for MCP servers, such as a router linking what it finds | `discoverServer`, `watchServers`, `createServerFinder` | Nothing on the host. Only what it keeps for itself |
| The LAN | Anything else on the network | mDNS announcements and HTTP answers | Whatever it announces. Nothing it says is trusted: every answer is validated and every fetch is bounded |

## Lifecycles

### LAN Server (as a watch reports it)

```
(unknown) --endpoint answers, or answers 401/403--> up --answer, record or address changes--> up (reported again)
up --endpoint leaves--> down
up --a read fails--> failing --read succeeds--> up
failing --fails entryFailureLimit reads in a row--> down
```

A periodic refresh (`refreshMs`) asks every known endpoint again. A changed `ttlMs` alone is
not a change. The diffing is discovery-core's `createEntryTracker`; `serverSource` says how an
endpoint is read.

### Server Finder

```
idle --sync, while wanted--> watching --sync, while not wanted / close--> idle
idle --sync, the watch cannot start--> idle (logged; the next sync tries again)
```

### Advertiser

```
off --sync, while wanted--> announced --sync, while not wanted / close--> off
off --sync, the announcement fails--> off (logged; the next sync tries again)
```

The options are read once, when the announcement starts. A change to them takes effect after
a sync turns it off and another turns it back on.

## Invariants

| Invariant | Enforced by |
|---|---|
| Unknown fields in a server's answer are kept | Every object schema is a `z.looseObject` |
| Every fetch is bounded in time and size | discovery-core's `fetchText`, which every request here goes through |
| A session `initialize` opened is ended | `endSession` in `discoverServer`'s fallback |
| A 401 or 403 never triggers the fallback | `FALLBACK_STATUSES` holds only 400, 404 and 405 |
| A LAN Server's key is unique on the network: its instance name | `serverSource` |
| A TXT record advertises only absolute local paths and valid header names, and never a header's value | `buildTxtRecord` (`assertLocalPaths`, the header-name check); values have no field |
| An unsafe path or header name read from the network is dropped for the default | `parseTxtRecord` (`readTxtPath`, `readHeaderNames`) |
| A finder never offers this process's own endpoints | The self checks in `createServerFinder` (`ownInstanceNames`, and `isOwnService` by port) |
| A finder runs at most one watch, and nothing a stopped watch reports is kept | discovery-core's `serialQueue` and the per-watch `AbortController` in `createServerFinder` |

## Glossary

### Discovering

- **Discovered Server:** what an endpoint said it is: its name and version, the protocol
  versions it supports, its capabilities, its instructions, and how long that holds. It is
  the server's own word, not proof. Owner: `src/client/discover-server.ts`,
  `DiscoveredServer`, `discoverServer()`.
- **Discovery Method:** how the server was asked: `server/discover`, or `initialize` on a
  server older than MCP 2026-07-28. Owner: `DiscoveryMethod`.
- **Extension:** an optional feature a server declares in its capabilities, by identifier,
  with its settings. Owner: `serverExtensions()`.

### The local network

- **Endpoint:** one MCP address on the network, as one advertisement announces it: a URL,
  and the headers a client must send. Owner: `src/mdns/browse.ts`, `McpEndpoint`.
- **Advertisement:** a host's announcement of one endpoint on the LAN. Owner: `advertise()`;
  the announcement type is discovery-core's `Advertisement`.
- **TXT Record:** the few values an advertisement carries: the endpoint's path, whether it
  uses HTTPS, and the names of the headers it needs. Owner: `src/mdns/txt-record.ts`,
  `McpTxtRecord`.
- **LAN Server:** the server behind an advertised endpoint, with what it said it is (or
  nothing, when it wants credentials first) and how to connect. Owner:
  `src/mdns/server-tracker.ts`, `LanServer`.
- **Connection:** the URL to connect to, and the header names only a person can supply.
  Owner: `ServerConnection`.
- **Watch:** browsing the LAN and reporting servers as they come, change and go, until
  stopped. Owner: `watchServers()`, `ServerWatch`.
- **Finder:** a watch kept on or off by a setting, which holds the servers it may offer: not
  this process, and allowed by the client's policy. Owner: `createServerFinder()`,
  `ServerFinder`.
- **Advertiser:** one advertisement per endpoint, kept in step with a setting and the host's list of
  endpoints. Owner: `createAdvertiser()`.

### Internals

- **Server Tracker:** turns endpoints coming and going into LAN Servers coming and going,
  with no network of its own, so tests can drive it. Owner: `createServerTracker()`,
  `serverSource()`.
- **Announced Record:** an endpoint's TXT Record with defaults filled in for what its options
  leave out; the advertiser compares it to tell when an endpoint changed. Owner: `announcedRecord()`
  in `src/mdns/advertise.ts`.
- **HTTP vocabulary:** the methods a discovery sends and the statuses that make it fall back to
  `initialize`. Owner: `HttpMethod`, `HttpStatus` in `src/core/vocabulary.ts`.
- **discovery-core:** the shared package that holds everything here that is not about MCP:
  errors, bounded fetching, the mDNS responder, the entry tracker, the serial queue and the log prefix. Owner:
  `@cubicecho/discovery-core`.

## Explain test

A host makes an Advertisement for each Endpoint it serves, whose TXT Record says the
endpoint's path and the names of the headers it needs. A client asks an Endpoint what it is
and gets a Discovered Server, by `server/discover` or, on an older server, `initialize`. A
Watch browses for Endpoints, asks each one through the Server Tracker, and reports LAN
Servers as they come, change and go; one that wants credentials is reported with nothing
discovered. A Finder keeps that Watch on while a setting asks for it, and holds the LAN
Servers that are not this process and that the client's policy offers.

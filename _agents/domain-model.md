# Domain model

What `@cubicecho/mcp-discovery` is made of: its concepts, who may change them, and what always
holds. This file describes the code **as it is on this branch**. Proposed changes are `M`
items in `_agents/coding-standards-todos.md` and in the pull request that makes them. Use
these terms, and only these, in code, tests, docs and reviews. The standards and the locked
decisions behind them are in [`specs.md`](specs.md).

## Purpose

Lets an MCP server say that it exists and how to reach it, and lets a client find such
servers, over HTTP on a known host or by mDNS on the local network.

## Flow

```
Server Card ─┐
Server Card ─┴→ AI Catalog → served over HTTP ──→ discover / discoverCatalog → Discovery
                                  ↑                          ↑
Advertisement (_mcp._tcp) ──→ MCP Host (watchHosts) ─────────┘ → LAN Server → Found Server
```

- **Serve:** a host builds one Server Card per endpoint and an AI Catalog that lists them,
  and serves both (`discoveryMiddleware`, or the two handlers).
- **Discover by host:** a client reads a host's catalog, then every card in it
  (`discover(origin)`, `discoverCatalog(url)`).
- **Advertise:** a host announces itself on the LAN as `_mcp._tcp`, with a TXT record that
  says where its endpoint and catalog are (`advertise`, `createAdvertiser`).
- **Watch:** a client browses for MCP hosts, reads each one's catalog, and is told as
  servers come, change and go (`watchServers`). A finder keeps that watch behind a setting
  and holds the servers that can be offered (`createServerFinder`).

`card/` knows nothing of the others. `catalog/` builds on `card/`. `client/` and `serve/`
build on both. `mdns/` builds on all of them, and nothing outside `mdns/` imports it.

## Actors

| Actor | Is | Reaches the system through | May change |
|---|---|---|---|
| Host | A process that serves MCP endpoints, such as mcp-router or a skills server | The builders, `discoveryMiddleware`, `advertise` | Its own cards, catalog and advertisement. It decides what is public |
| Client | A process that looks for MCP servers, such as a router linking what it finds | `discover`, `watchServers`, `createServerFinder` | Nothing on the host. Only what it keeps for itself |
| The LAN | Anything else on the network | mDNS announcements and HTTP answers | Whatever it announces. Nothing it says is trusted: every document is validated and every fetch is bounded |

## Lifecycles

### LAN Server (as a watch reports it)

```
(unknown) --card read, by the watch--> up --card, URL or address changes--> up (reported again)
up --host leaves, or the catalog stops listing it--> down
up --a card read fails--> failing --read succeeds--> up
failing --fails entryFailureLimit reads in a row--> down
```

A periodic refresh (`refreshMs`) re-reads every known host's catalog, so a server that was
added or removed with no mDNS change is still noticed. The diffing is discovery-core's
`createEntryTracker`; `serverSource` says how an MCP host is read.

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
| Every card and catalog this package builds is valid by its spec | `createServerCard`, `createAiCatalog` validate what they return |
| Unknown fields in a card or catalog are kept | Every object schema is a `z.looseObject` |
| A catalog with another major `specVersion` is rejected | `hasSupportedMajor` in `aiCatalogSchema` |
| A catalog entry carries exactly one of `url` or `data` | The refine on `catalogEntrySchema` |
| Every fetch is bounded in time and size | discovery-core's `fetchJson`, which every fetch here goes through |
| One unreadable card never fails a discovery | `readEntry` turns a `DiscoveryError` into a `DiscoveryFailure` |
| A LAN Server's key is unique on the network: `<instance>/<card name>` | `serverSource` |
| A TXT record advertises only absolute local paths, and an unsafe one read from the network falls back to the default | `buildTxtRecord` (`assertLocalPaths`), `parseTxtRecord` (`readTxtPath`) |
| A finder never offers this process's own server | The self checks in `createServerFinder` (instance name, and `isOwnService` by port) |
| A finder runs at most one watch, and nothing a stopped watch reports is kept | The queue and the per-watch `AbortController` in `createServerFinder` |

## Glossary

### Documents

- **Server Card (card):** a small public document that names one MCP server and says where
  and how to connect to it. It never lists tools, and it is advice, not proof. Owner:
  `src/card/server-card.ts`, `ServerCard`, `serverCardSchema`.
- **Remote:** one HTTP address a card says the server can be reached at, with its
  transport and any headers the client must send. Owner: `Remote`, `remoteSchema`.
- **Input:** a value a remote's URL or header needs, given by the user or fixed by the
  card. Owner: `Input`, `KeyValueInput`.
- **Connection:** the address a client can connect to as it stands, and the headers only
  the user can supply (a token). Owner: `CardConnection`, `cardConnection()`.
- **AI Catalog (catalog):** a host's list of what it offers, each item named by its media
  type. A client finds a host's Server Cards through it. Owner: `src/catalog/ai-catalog.ts`,
  `AiCatalog`.
- **Catalog Entry (entry):** one item in a catalog, pointing at its document by URL or
  carrying it inline. Owner: `CatalogEntry`; a card's entry is a `ServerCardEntry`.
- **Identifier:** an entry's stable id, of the form `urn:air:<publisher>:mcp:<name>`.
  Owner: `airIdentifier()`.

### Serving and discovering

- **Endpoint:** one MCP address a host serves, such as `/mcp`. Its card is at the same path
  plus `/server-card`. Owner: `AdvertisedEndpoint`, `serverCardUrl()`; `isSameEndpoint()`
  compares two.
- **Discovery:** what reading one catalog found: the servers whose cards were read, and
  the entries that failed. Owner: `src/client/discover.ts`, `Discovery`,
  `DiscoveredServer`, `DiscoveryFailure`.

### The local network

- **Advertisement:** a host's announcement on the LAN that it serves MCP, and where.
  Owner: `advertise()`; the announcement type is discovery-core's `Advertisement`.
- **TXT Record:** the few values an advertisement carries: the endpoint's path, the
  catalog's path, and whether it uses HTTPS. Owner: `src/mdns/txt-record.ts`,
  `McpTxtRecord`.
- **MCP Host (host):** an advertised machine and port, with the URLs of its endpoint and
  its catalog. Owner: `src/mdns/browse.ts`, `McpHost`.
- **LAN Server:** one server found by reading a host's catalog. Owner:
  `src/mdns/server-tracker.ts`, `LanServer`.
- **Found Server:** a LAN Server that has a connection, is not this process, and the
  client's policy offers. Owner: `src/mdns/server-finder.ts`, `FoundServer`.
- **Watch:** browsing the LAN and reporting servers as they come, change and go, until
  stopped. Owner: `watchServers()`, `ServerWatch`.
- **Finder:** a watch kept on or off by a setting, which holds the found servers. Owner:
  `createServerFinder()`, `ServerFinder`.
- **Advertiser:** an advertisement kept on or off by a setting. Owner:
  `createAdvertiser()`.

### Internals

- **Server Tracker:** turns hosts coming and going into LAN Servers coming and going, with
  no network of its own, so tests can drive it. Owner: `createServerTracker()`,
  `serverSource()`.
- **discovery-core:** the shared package that holds everything here that is not about MCP:
  errors, fetching, serving, the mDNS responder and the entry tracker. Owner:
  `@cubicecho/discovery-core`.

## Explain test

A host builds a Server Card for each Endpoint, lists them as Catalog Entries in its AI
Catalog, and serves both. A client that knows the host reads the catalog and every card in
it, and gets a Discovery: the servers it could read and the entries it could not. On a LAN, the
host also makes an Advertisement whose TXT Record says where its endpoint and catalog are.
A Watch browses for MCP Hosts, reads each one's catalog through the Server Tracker, and
reports LAN Servers as they come, change and go. A Finder keeps that Watch on while a
setting asks for it, and holds the Found Servers: those with a Connection that are not this
process and that the client's policy offers.

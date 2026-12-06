# Plan: mDNS says an endpoint exists; the server describes itself

Status (2026-12-05): phase 1 released in 0.9.0. Phase 2 done: mcp-router and ai-router watch by endpoint. Phase 3
is under way: the routers announce each endpoint, and six servers still announce version 1. Phases 4 and 5 not
started.

## Why

Today, finding an MCP server on the LAN takes three hops before a connection:

1. mDNS finds a **host** (`_mcp._tcp`, TXT `path`, `catalog`, `tls`);
2. the client reads the host's **AI Catalog** (`/.well-known/ai-catalog.json`);
3. the client reads each server's **Server Card** (`<path>/server-card`, SEP-2127) for its name, version, remotes and
   required headers.

The 2026-07-28 MCP spec makes the last two redundant. Every server **must** answer `server/discover`, which returns
before any other request:

- `supportedVersions`;
- `capabilities`, including `extensions` (for example an artifact store, see agent-core's
  `_agents/plan-artifact-stores.md`);
- `_meta["io.modelcontextprotocol/serverInfo"]` (name, version);
- `instructions`;
- `ttlMs` and `cacheScope`, so the answer can be cached.

The server is then the single source of what it is, over MCP itself, and a card can't drift from the live server.
Tools still come from `tools/list` once connected, as they do now.

## Decisions

- **mDNS only says an endpoint exists.** Discovery is `server/discover` on that endpoint.
- **The AI Catalog and the Server Card are removed,** serving and reading alike.
- **API-key headers:** keep naming them, in the TXT record, for now. Plan to move those servers to OAuth (below).

## What mDNS announces

One `_mcp._tcp` service **per endpoint**, not per host. A host with several endpoints (mcp-router's aggregate, server
and workspace doors; ai-router) announces each one, with its own instance name.

| Key | Value | When missing |
| --- | --- | --- |
| `txtvers` | `2` | read as version 1, and ignored (see Migration) |
| `path` | the endpoint's path | `/mcp` |
| `tls` | `1` for HTTPS | HTTP |
| `headers` | header names the endpoint needs, comma-separated (`x-api-key`) | none needed |

`catalog` goes. `headers` carries names only, never values, as the card's `requiredHeaders` did. It is the stopgap
until OAuth.

## What a client does

1. Browse `_mcp._tcp`. Each instance gives an endpoint URL and its required header names.
2. POST `server/discover` to the URL.
   - On a server older than 2026-07-28 (method not found), fall back to `initialize`, which returns `serverInfo` and
     `capabilities` too, then close that session.
   - `server/discover` must stay open, without a key, on every server here: `cacheScope: "public"` says it holds
     nothing user-specific, and a LAN client must learn what a server is before it has a key.
3. Cache the answer for `ttlMs`, and refresh it when that runs out, or when the mDNS record changes.

## The API

**Kept, changed:**

- `advertise` / `createAdvertiser` (`/mdns`): take `{ name, port, path?, tls?, headers? }`. `catalogPath` goes. A host
  calls them once per endpoint.
- `findHosts` → `findEndpoints`: returns `{ instance, url, requiredHeaders, address }`, and no catalog URL.
- `watchServers`:
  - `LanServer` becomes `{ key, instance, url, requiredHeaders, discovered }`, where `discovered` is the
    `server/discover` (or `initialize`) answer.
  - `key` is `<instance name>` alone, since an instance is now one endpoint.
  - `onUp` fires for a new endpoint, a changed `discovered` answer (version, capabilities) and a moved address.
  - `onDown` fires when the instance leaves, or when `server/discover` fails `entryFailureLimit` times in a row (kept
    from today's card rule).
- New: `discoverServer(url, { headers?, timeoutMs? })`, which does step 2 above. It is also usable without mDNS, for a
  server whose URL is known.
- New: `serverExtensions(discovered)`, a typed read of `capabilities.extensions`.

**Removed:** `createServerCard`, `fetchServerCard`, `cardConnection`, `isSameEndpoint`, `serverCardEntry`,
`inlineServerCardEntry`, `airIdentifier`, `discoverCatalog`, `fetchAiCatalog`, `discoveryMiddleware`,
`aiCatalogHandler`, `serverCardHandler`, and the media types and well-known paths. The package's main entry then holds
only `discoverServer` and its types; most of the package is `/mdns`.

The SDK answers `server/discover` for a server on `@modelcontextprotocol/server` 2.x, so this package serves nothing
over HTTP any more.

## Who it affects

| Repo | MCP SDK now | Today | Change |
| --- | --- | --- | --- |
| mcp-router | `sdk` ^1.0 | serves cards and a catalog; the main `watchServers` user | announce each door; watch by endpoint; links keyed by instance |
| mcp-skills-manager | `sdk` ^1.0 | serves a card | announce only |
| mcp-ragdown | `sdk` ^1.30 | serves a card | announce only |
| mcp-zeromem | `sdk` ^1.30 | serves a card | announce only |
| claude-server | `sdk` ^1.32 | serves a card | announce only |
| ai-router | `sdk` ^1.30 | serves cards and watches | announce each endpoint; watch by endpoint |
| server-kit | `server` ^2.4 | `advertiser.ts` loads `/mdns` lazily | follow the new `advertise` options |

**Every server needs SDK 2.x** to answer `server/discover` itself. Until it moves, the client's `initialize` fallback
covers it, so the SDK move isn't a blocker for this package's release. It is for using `extensions`.

graphql-mdns-discovery shares `@cubicecho/discovery-core` and is untouched.

## Migration

This is a breaking release of mcp-discovery.

- `txtvers=2` marks the new record. A new watcher ignores a version-1 host (one with a `catalog` key), and an old
  watcher keeps reading catalogs it can no longer find, and sees nothing. So **move watchers first** (mcp-router,
  ai-router), each reading both versions for one release, then move the servers, then drop version 1.
- Each repo's docs that show a card (`createServerCard` examples) or the catalog path change with it.

## Later: OAuth in place of header names

The spec's way for a server to say "you need credentials" is a 401 with `WWW-Authenticate`, pointing at its OAuth
protected-resource metadata (RFC 9728), which names its authorization server. A client then runs the OAuth flow, and
Client ID Metadata Documents, or dynamic registration, mean no pre-shared client.

- Servers that take an API key today move to OAuth, through `better-auth-oidc-pairing` or the org's OIDC provider, or
  accept both for a while.
- Once a server is on OAuth, it drops `headers` from its TXT record. Once none use it, the key goes from the spec of the
  record.
- `discoverServer` then reports `auth: { resourceMetadata }` from a 401 instead of `requiredHeaders`.

## Later: discovering agents

The AI Catalog spec (Agent-Card group) is broader than MCP: an entry can be an A2A Agent Card, which describes an
agent, its skills and its endpoint. This package only ever read Server Card entries, so removing the catalog loses
nothing for MCP. If agents (agent-router's, ai-router's) should be discoverable later, publishing them as Agent Cards
in an AI Catalog would be the way. That belongs in agent-router, or in an agent-discovery package of its own, not here.

## Phases

1. **mcp-discovery (done):** `discoverServer` with the `initialize` fallback, the new TXT record, per-endpoint
   `advertise`, `watchServers` on `server/discover`, reading version 1 for one release; remove the card and catalog
   code and docs. How it landed, where it differs from the sketch above:
   - `discoverServer(url, overrides?, options?)` takes fetch settings and `{ headers, signal, fetch }`. It falls back
     to `initialize` on a JSON-RPC error and on HTTP 400, 404 or 405, and ends the session with a `DELETE`. A 401 or
     403 rejects with `DocumentFetchError` carrying that status.
   - `advertise` takes `requiredHeaders`, not `headers`. `findEndpoints` returns `McpEndpoint` (discovery-core's
     found host plus `url`), with the header names in `txt.requiredHeaders`.
   - `LanServer` is `{ key, endpoint, discovered, connection: { url, requiredHeaders } }`; `discovered` is null
     when the endpoint answered 401 or 403. `createServerFinder` takes `ownInstanceNames`.
   - Version 1 reading needed no catalog code: a version 1 record's `path` is the host's main endpoint, so it is
     read as one endpoint and `catalog` is ignored. A new watcher therefore sees a version 1 server (asked with
     `server/discover`, then `initialize`) instead of ignoring it. Watchers still move first, since an old watcher
     can't read a version 2 server.
   - The watch asks every endpoint again each `refreshMs`. Since 2026-12-05 it reuses an answer until its `ttlMs` runs
     out, unless the endpoint's record changed; the expiry is checked on each refresh, not on a timer of its own.
2. **Watchers:** mcp-router and ai-router.
3. **Servers:** each announces per endpoint and drops its card. Move each to SDK 2.x, in its own change, so
   `server/discover` and `extensions` are answered natively.
4. **mcp-discovery:** drop version-1 reading.
5. **Later:** OAuth for servers that take keys, then drop `headers`.

## Open questions

- **`server/discover` behind a key:** check that each server's auth middleware lets `server/discover` through
  unauthenticated, and that it says nothing private.
- **mcp-router's merged endpoint:** what its `server/discover` answers for `extensions`, since it merges servers that
  may each declare some (an artifact store among them).

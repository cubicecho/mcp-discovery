# AGENTS.md

`@cubicecho/mcp-discovery`: advertise and discover MCP servers. mDNS announces each MCP endpoint as an
`_mcp._tcp` service, and a client asks the endpoint what it is with `server/discover` (MCP 2026-07-28), or
`initialize` on an older server. It serves nothing over HTTP.

## Commands

| | |
| --- | --- |
| `npm ci` | installs exactly what the lockfile says |
| `npm run check` | `check:biome`, then `check:types` |
| `npm run check:biome` | biome, writing its fixes; CI runs `npx biome ci .`, which writes none |
| `npm run check:types` | `tsc --noEmit` over src and tests |
| `npm test` | vitest, one pass |
| `npm run build` | emits `dist/` |
| `npm run llms` | writes `llms.txt` from `_agents/docs/` and the exports; gitignored |
| `npm run docs:check` | page sizes, links, the README pointer, and what ships; run `llms` first |

`prepack` runs `build` and `llms`, so the published `llms.txt` always matches. `tsconfig.json` checks
everything and emits nothing; `tsconfig.build.json` is the only config that emits.

`tests/mdns/network.test.ts` uses real multicast. It runs locally and is skipped when `CI=true`.

## Stack

Node >= 22, ESM only, strict TypeScript, Biome, Vitest. `zod` is a peer dependency, and `bonjour-service` is
an optional one.

## Layout

`src/` has one folder per concept; `tests/` mirrors it (`src/client/discover-server.ts` is tested in
`tests/client/discover-server.test.ts`).

| Folder | The concept |
| --- | --- |
| `src/core` | facts and words every other folder shares: protocol versions, headers, `_meta` keys, HTTP methods and statuses |
| `src/client` | asking an endpoint what it is: one JSON-RPC call, `server/discover` and the `initialize` fallback |
| `src/mdns` | advertising endpoints, and finding endpoints and servers on a LAN |
| `_agents/docs` | pages for agents using the package; they ship with it |

What isn't about MCP lives in [`@cubicecho/discovery-core`](https://github.com/cubicecho/discovery-core),
which graphql-mdns-discovery also builds on. That covers defaults, errors, `parseDocument`, `hostSlug`,
bounded fetching (`fetchText`), and all the mDNS plumbing (the shared responder, browsing, the entry
tracker). This package keeps the MCP parts: the discover and initialize schemas, the JSON-RPC call, the
`_mcp._tcp` TXT layout, and thin wrappers that pass `type: 'mcp'` to core.

There are two entry points, and they are the only files that re-export: `src/index.ts` (`.`) and
`src/mdns.ts` (`./mdns`). They also re-export core's errors and defaults.

## Always

- Run `npm run check` and `npm test` before a commit, and `npm run llms` and `npm run docs:check` after a
  docs change.
- Update `_agents/docs/` with an API change. The README keeps only the pitch, the install and one quick
  start, with absolute links.
- Make the first sentence of a doc comment stand alone, because `agent-docs llms` takes it verbatim as the
  index entry for that export.
- Keep every object schema loose. Readers keep unknown fields, as both specs require.
- Bound every fetch by `FETCH_DEFAULTS` (time and size), by going through core's `fetchText`.
- Import another module by its full path (`../core/consts.ts`).
- Change shared behaviour in discovery-core, not here.

## Ask first

- Changing a schema for any reason other than tracking its spec. The schemas in
  `client/discover-server.ts` mirror the MCP 2026-07-28 `DiscoverResult` and `InitializeResult`, reading
  only the fields used here and keeping the rest. There are no vendored fixtures.
- A new dependency, a public API change, or a change to a locked decision in `_agents/specs.md`.

## Never

- Import `mdns/` or `@cubicecho/discovery-core/mdns` from anything reachable from `src/index.ts`, because
  bonjour-service is an optional peer dependency. Only `load-bonjour.ts`, inside discovery-core, imports it
  at runtime.
- Put a header's value in a TXT record. An announcement is public: it names headers, never their values.
- Add a fetch that skips `fetchText`.
- Commit `llms.txt` or `_agents/docs/exports/`, or edit the version or `CHANGELOG.md`; releases write those.

## Pointers

**Read [`_agents/specs.md`](_agents/specs.md) before changing behaviour.** It has the relevant standards, the
locked decisions, the open questions and the work list. The concepts and their names are in
[`_agents/domain-model.md`](_agents/domain-model.md); keep it current with any change to them.

The generic rules (TypeScript, Biome, doc comments, commits and releases) are in the `cubicecho_typescript`
skill, the code rules are in the `coding-standards` skill, and the docs rules are in the
`agent-docs-standards` skill. This file holds only what is true of this repo.

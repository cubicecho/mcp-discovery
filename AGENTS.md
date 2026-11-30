# AGENTS.md

`@cubicecho/mcp-discovery`: advertise and discover MCP servers. It builds, validates and serves MCP Server
Cards and AI Catalogs, and fetches them from a client.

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

`src/` has one folder per concept; `tests/` mirrors it (`src/card/server-card.ts` is tested in
`tests/card/server-card.test.ts`).

| Folder | The concept |
| --- | --- |
| `src/core` | MCP facts every other folder shares |
| `src/card` | one server's MCP Server Card |
| `src/catalog` | a host's AI Catalog of cards |
| `src/serve` | answering HTTP requests for a card or catalog |
| `src/client` | fetching documents and discovering a host |
| `src/mdns` | advertising and finding hosts and servers on a LAN |
| `_agents/docs` | pages for agents using the package; they ship with it |

What isn't about MCP lives in [`@cubicecho/discovery-core`](https://github.com/cubicecho/discovery-core),
which graphql-mdns-discovery also builds on. That covers defaults, errors, `parseDocument`, `hostSlug`,
document serving and fetching, and all the mDNS plumbing (the shared responder, browsing, the entry
tracker). This package keeps the MCP parts: the schemas, the `_mcp._tcp` TXT layout, the middleware's paths,
and thin wrappers that pass `type: 'mcp'` to core.

There are two entry points, and they are the only files that re-export: `src/index.ts` (`.`) and
`src/mdns.ts` (`./mdns`). They also re-export core's errors, defaults and serving helpers.

## Always

- Run `npm run check` and `npm test` before a commit, and `npm run llms` and `npm run docs:check` after a
  docs change.
- Update `_agents/docs/` with an API change. The README keeps only the pitch, the install and one quick
  start, with absolute links.
- Make the first sentence of a doc comment stand alone, because `agent-docs llms` takes it verbatim as the
  index entry for that export.
- Keep every object schema loose. Readers keep unknown fields, as both specs require.
- Bound every fetch by `FETCH_DEFAULTS` (time and size), by going through core's `fetchJson`.
- Import another module by its full path (`../core/consts.ts`).
- Change shared behaviour in discovery-core, not here.

## Ask first

- Changing a schema for any reason other than tracking its spec. The schemas mirror the specs:
  `card/server-card.ts` follows `schema.ts` in modelcontextprotocol/ext-server-card, and
  `catalog/ai-catalog.ts` follows the Agent-Card AI Catalog spec. When the spec moves, also update the
  vendored fixtures in `tests/fixtures/server-card/` and the commit noted in their test.
- A new dependency, a public API change, or a change to a locked decision in `_agents/specs.md`.

## Never

- Import `mdns/` or `@cubicecho/discovery-core/mdns` from anything reachable from `src/index.ts`, because
  bonjour-service is an optional peer dependency. Only `load-bonjour.ts`, inside discovery-core, imports it
  at runtime.
- Decide what is public. Serving hands out whatever the host passes in.
- Add a fetch that skips `fetchJson`.
- Commit `llms.txt` or `_agents/docs/exports/`, or edit the version or `CHANGELOG.md`; releases write those.

## Pointers

**Read [`_agents/specs.md`](_agents/specs.md) before changing behaviour.** It has the relevant standards, the
locked decisions, the open questions and the work list.

The generic rules (TypeScript, Biome, doc comments, commits and releases) are in the `cubicecho_typescript`
skill, the code rules are in the `coding-standards` skill, and the docs rules are in the
`agent-docs-standards` skill. This file holds only what is true of this repo.

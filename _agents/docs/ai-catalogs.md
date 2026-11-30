# Build and read AI catalogs

An AI Catalog is a host's list of artifacts, read at `/.well-known/ai-catalog.json`, and it is how a client finds the host's Server Cards. Build one by hand only when `discoveryMiddleware` doesn't fit, since the middleware builds it for you.

## Build a catalog

```ts
import {
  airIdentifier,
  createAiCatalog,
  createServerCard,
  inlineServerCardEntry,
  serverCardEntry,
  serverCardUrl,
} from '@cubicecho/mcp-discovery';

const notes = createServerCard({
  name: 'com.example/notes',
  version: '2.0.0',
  description: 'Shared notes.',
  remotes: [{ type: 'streamable-http', url: 'https://notes.example.com/mcp' }],
});

const catalog = createAiCatalog({
  host: { displayName: 'Example' },
  entries: [
    serverCardEntry(airIdentifier('example.com', 'weather'), serverCardUrl('https://mcp.example.com/mcp')),
    inlineServerCardEntry(airIdentifier('example.com', 'notes'), notes),
  ],
});
```

Use `serverCardEntry` by default. Use `inlineServerCardEntry` when the card isn't served at a URL of its own. A relative card URL resolves against the catalog's URL.

`createAiCatalog` adds `specVersion` and throws `InvalidDocumentError` when an entry doesn't have exactly one of `url` and `data`. `airIdentifier(publisher, name)` builds `urn:air:<publisher>:mcp:<name>`, and throws when either part is empty or contains a colon, so don't pass it a `host:port`. Keep identifiers unique within the catalog; nothing checks that.

## Read a catalog

Use [`discover`](discovering.md) to get the cards as well. For the catalog alone:

```ts
import { fetchAiCatalog, serverCardEntries } from '@cubicecho/mcp-discovery';

const catalog = await fetchAiCatalog('https://mcp.example.com/.well-known/ai-catalog.json');
for (const entry of serverCardEntries(catalog)) {
  console.log(entry.identifier, entry.url ?? 'inline');
}
```

`serverCardEntries` keeps only Server Card entries. A nested catalog is an entry of another type, so it is left out and never followed. Any 1.x `specVersion` is accepted, unknown fields survive, and another major version throws `InvalidDocumentError`.

# Build and read server cards

A Server Card describes one MCP server: its name, its version, and the URLs and headers to connect with. This page builds one, names it, reads one, and turns one into a connection.

## Build a card

```ts
import { hostname } from 'node:os';
import { createServerCard, hostSlug } from '@cubicecho/mcp-discovery';

const card = createServerCard({
  name: `com.example.weather.${hostSlug(hostname())}/weather`,
  version: '1.2.0',
  title: 'Weather',
  description: 'Weather forecasts.',
  remotes: [
    {
      type: 'streamable-http',
      url: 'https://mcp.example.com/mcp',
      headers: [{ name: 'Authorization', description: 'Bearer token', isRequired: true, isSecret: true }],
    },
  ],
});
```

`createServerCard` adds `$schema` and throws `InvalidDocumentError`, listing every bad field, when the card breaks the spec:

- `name` is reverse-DNS with exactly one slash.
- `description` and `title` are at most 100 characters.
- `version` is a version, not a range such as `^1.2.0` or `1.x`.
- A remote's `url` starts with `http://`, `https://` or a `{variable}`.

A card has no tools, resources or prompts; those come from the live connection. Vendor data goes in `_meta` under reverse-DNS keys. A card is public: declare a header the user must supply without its `value`, as above, and never put a token in one.

## Name it

When the same server can run on several machines, put an instance id in the namespace, as `hostSlug(hostname())` does above, so their cards have different names. `hostSlug` keeps the hostname's first label as lowercase letters, digits and dashes. A container's hostname is often a random id, so use a stable setting there instead.

## Where a card is served

`serverCardUrl` gives the reserved location, the endpoint plus `/server-card`:

```ts
import { serverCardUrl } from '@cubicecho/mcp-discovery';

serverCardUrl('https://mcp.example.com/mcp'); // https://mcp.example.com/mcp/server-card
```

A query string or fragment on the endpoint is dropped. To serve the card there, see [Serving](serving.md).

## Read a card and connect

```ts
import { cardConnection, fetchServerCard } from '@cubicecho/mcp-discovery';

const card = await fetchServerCard('https://mcp.example.com/mcp/server-card');
const connection = cardConnection(card);
if (connection === null) {
  throw new Error(`${card.name} has no streamable-HTTP URL that can be used as it stands`);
}
console.log(connection.url, connection.requiredHeaders); // e.g. ['Authorization']
```

`cardConnection` picks the first streamable-HTTP remote whose URL has no `{variables}`. `requiredHeaders` names the required headers the card gives neither a `value` nor a `default`. To offer an SSE or templated remote, read `card.remotes` yourself.

For JSON that is already in hand, `parseServerCard(value, source)` validates it, and `source` names where it came from in the error. Unknown fields survive parsing. A card is advisory: check what it claims against the live connection.

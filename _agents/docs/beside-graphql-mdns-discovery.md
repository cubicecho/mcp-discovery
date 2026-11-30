# Use it beside graphql-mdns-discovery

One app can advertise MCP servers with this package and a GraphQL API with `@cubicecho/graphql-mdns-discovery`. Mount both middlewares, in either order, and run both advertisements.

```ts
import { createServer } from 'node:http';
import { graphqlDiscoveryMiddleware } from '@cubicecho/graphql-mdns-discovery';
import { advertiseGraphql } from '@cubicecho/graphql-mdns-discovery/mdns';
import { createServerCard, discoveryMiddleware } from '@cubicecho/mcp-discovery';
import { advertise } from '@cubicecho/mcp-discovery/mdns';

const name = 'com.example.notes/notes';
const version = '1.0.0';

const mcp = discoveryMiddleware(() => [
  {
    path: '/mcp',
    identifier: 'urn:air:example.com:mcp:notes',
    card: ({ endpointUrl }) =>
      createServerCard({
        name,
        version,
        description: 'Shared notes.',
        remotes: [{ type: 'streamable-http', url: endpointUrl }],
      }),
  },
]);
const graphql = graphqlDiscoveryMiddleware(() => [{ path: '/graphql', service: () => ({ name, version }) }]);

const server = createServer((request, response) => {
  mcp(request, response, (mcpError) => {
    if (mcpError) {
      response.writeHead(500).end();
      return;
    }
    graphql(request, response, (error) => response.writeHead(error ? 500 : 404).end());
  });
});

server.listen(3000, '0.0.0.0', async () => {
  const advertisements = await Promise.all([
    advertise({ name: 'Notes on nas', port: 3000 }),
    advertiseGraphql({ name: 'Notes on nas', port: 3000 }),
  ]);
  process.once('SIGTERM', async () => {
    await Promise.all(advertisements.map((advertisement) => advertisement.stop()));
    process.exit(0);
  });
});
```

- The service types differ (`_mcp._tcp` and `_graphql._tcp`), so both advertisements may use one instance name.
- The paths differ: `/.well-known/ai-catalog.json` and `<path>/server-card` here, `/.well-known/graphql-services.json` there.
- Both share one mDNS responder per process, so stopping one advertisement leaves the other resolvable. Always stop through the returned `stop()`.
- The packages' own exports have different names. What both re-export from `@cubicecho/discovery-core`, such as the error classes, is the same object when npm installs one copy of it. Check with `npm ls @cubicecho/discovery-core`: with two copies, `instanceof` fails across the packages.

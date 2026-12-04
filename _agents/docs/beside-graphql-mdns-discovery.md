# Use it beside graphql-mdns-discovery

One app can advertise its MCP endpoint with this package and a GraphQL API with `@cubicecho/graphql-mdns-discovery`. This package serves nothing, so only graphql-mdns-discovery's middleware is mounted; run both advertisements.

```ts
import { createServer } from 'node:http';
import { graphqlDiscoveryMiddleware } from '@cubicecho/graphql-mdns-discovery';
import { advertiseGraphql } from '@cubicecho/graphql-mdns-discovery/mdns';
import { advertise } from '@cubicecho/mcp-discovery/mdns';

const graphql = graphqlDiscoveryMiddleware(() => [
  { path: '/graphql', service: () => ({ name: 'com.example.notes/notes', version: '1.0.0' }) },
]);

// Your MCP endpoint at /mcp answers server/discover itself (@modelcontextprotocol/server 2.x).
const server = createServer((request, response) => {
  graphql(request, response, (error) => response.writeHead(error ? 500 : 404).end());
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
- No paths collide: an MCP client asks the endpoint itself, and only graphql-mdns-discovery serves a document (`/.well-known/graphql-services.json`).
- Both share one mDNS responder per process, so stopping one advertisement leaves the other resolvable. Always stop through the returned `stop()`.
- The packages' own exports have different names. What both re-export from `@cubicecho/discovery-core`, such as the error classes, is the same object when npm installs one copy of it. Check with `npm ls @cubicecho/discovery-core`: with two copies, `instanceof` fails across the packages.

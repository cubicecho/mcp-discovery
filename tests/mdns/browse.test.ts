import { describe, expect, it } from 'vitest';
import { toMcpEndpoint } from '../../src/mdns/browse.ts';

describe('toMcpEndpoint', () => {
  const service = {
    name: 'Skills on nas',
    host: 'nas.local',
    port: 3000,
    addresses: ['fe80::1', '192.168.1.20'],
    txt: { txtvers: '2', path: '/mcp', headers: 'X-Api-Key' },
  };

  it('builds the URL from the IPv4 address and the TXT path, and keeps the header names', () => {
    expect(toMcpEndpoint(service)).toMatchObject({
      origin: 'http://192.168.1.20:3000',
      url: 'http://192.168.1.20:3000/mcp',
      txt: { requiredHeaders: ['X-Api-Key'] },
    });
  });

  it('falls back to the mDNS name, and uses https when tls is on', () => {
    const endpoint = toMcpEndpoint({ ...service, addresses: ['fe80::1'], txt: { ...service.txt, tls: '1' } });
    expect(endpoint.url).toBe('https://nas.local:3000/mcp');
  });

  it('copes with a service that announced no addresses or TXT', () => {
    const endpoint = toMcpEndpoint({ name: 'bare', host: 'bare.local', port: 80 });
    expect(endpoint).toMatchObject({ addresses: [], url: 'http://bare.local/mcp' });
  });
});

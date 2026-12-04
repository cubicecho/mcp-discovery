import { describe, expect, it } from 'vitest';
import { buildTxtRecord, DEFAULT_ENDPOINT_PATH, parseTxtRecord } from '../../src/mdns/txt-record.ts';

describe('buildTxtRecord', () => {
  it('writes the version and path, and tls and headers only when there are some', () => {
    expect(buildTxtRecord({ path: '/mcp', tls: false, requiredHeaders: [] })).toEqual({ txtvers: '2', path: '/mcp' });
    expect(buildTxtRecord({ path: '/mcp', tls: true, requiredHeaders: ['X-Api-Key', 'X-Team'] })).toEqual({
      txtvers: '2',
      path: '/mcp',
      tls: '1',
      headers: 'X-Api-Key,X-Team',
    });
  });

  it.each(['mcp', '//evil.example/mcp', 'https://evil.example/mcp'])('rejects the path %s', (path) => {
    expect(() => buildTxtRecord({ path, tls: false, requiredHeaders: [] })).toThrow(/single "\/"/);
  });

  it.each(['X Key', 'a,b', ''])('rejects the header name "%s"', (name) => {
    expect(() => buildTxtRecord({ path: '/mcp', tls: false, requiredHeaders: [name] })).toThrow(
      /not an HTTP header name/,
    );
  });
});

describe('parseTxtRecord', () => {
  it('round-trips what buildTxtRecord writes', () => {
    const record = { path: '/mcp/w/team', tls: true, requiredHeaders: ['X-Api-Key'] };
    expect(parseTxtRecord(buildTxtRecord(record))).toEqual(record);
  });

  it('fills in defaults for a record that is missing or from someone else', () => {
    const defaults = { path: DEFAULT_ENDPOINT_PATH, tls: false, requiredHeaders: [] };
    expect(parseTxtRecord(undefined)).toEqual(defaults);
    expect(parseTxtRecord({ version: '0.0.1', endpoint: 'x' })).toEqual(defaults);
  });

  it('reads a version 1 record as its main endpoint, ignoring the catalog', () => {
    const record = parseTxtRecord({ txtvers: '1', path: '/mcp/a', catalog: '/.well-known/ai-catalog.json' });
    expect(record).toEqual({ path: '/mcp/a', tls: false, requiredHeaders: [] });
  });

  it('ignores a path that would point at another host, and anything in headers that is not a name', () => {
    const record = parseTxtRecord({ path: '//evil.example/mcp', headers: ' X-Api-Key , bad name,,' });
    expect(record).toEqual({ path: DEFAULT_ENDPOINT_PATH, tls: false, requiredHeaders: ['X-Api-Key'] });
  });
});

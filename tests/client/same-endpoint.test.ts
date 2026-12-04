import { describe, expect, it } from 'vitest';
import { isSameEndpoint } from '../../src/client/same-endpoint.ts';

describe('isSameEndpoint', () => {
  it.each([
    ['http://nas:3000/mcp', 'http://nas:3000/mcp/'],
    ['http://NAS:80/mcp', 'http://nas/mcp'],
    ['http://nas/mcp#tools', 'http://nas/mcp'],
    ['http://nas', 'http://nas/'],
    ['not a url', 'not a url'],
  ])('%s is %s', (left, right) => {
    expect(isSameEndpoint(left, right)).toBe(true);
  });

  it.each([
    ['http://nas:3000/mcp', 'http://nas:3001/mcp'],
    ['http://nas/mcp', 'https://nas/mcp'],
    ['http://nas/mcp', 'http://nas/mcp/team'],
    ['http://nas/mcp?workspace=a', 'http://nas/mcp?workspace=b'],
    ['not a url', 'http://nas/mcp'],
  ])('%s is not %s', (left, right) => {
    expect(isSameEndpoint(left, right)).toBe(false);
  });
});

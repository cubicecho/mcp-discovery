import { DocumentFetchError } from '@cubicecho/discovery-core';
import { describe, expect, it } from 'vitest';
import type { DiscoveredServer } from '../../src/client/discover-server.ts';
import { createServerTracker, type LanServer } from '../../src/mdns/server-tracker.ts';
import { discovered, mcpEndpoint } from '../helpers.ts';

/**
 * A tracker over a fake network whose answers the test sets by URL, recording every report, on a clock the test moves.
 *
 * @returns The tracker, the answers by endpoint URL, the events and errors it reported, the URLs it asked, and a
 * function that moves the clock on.
 */
function setup() {
  const answers = new Map<string, DiscoveredServer | Error>();
  const events: string[] = [];
  const errors: Error[] = [];
  const asked: string[] = [];
  let time = 0;
  const pass = (ms: number) => {
    time += ms;
  };
  const tracker = createServerTracker(
    {
      onUp: (server: LanServer) => events.push(`up ${server.key} ${server.discovered?.serverInfo.version ?? '-'}`),
      onDown: (server: LanServer) => events.push(`down ${server.key}`),
      onError: (error) => errors.push(error),
    },
    async (endpoint) => {
      asked.push(endpoint.url);
      const answer = answers.get(endpoint.url) ?? new Error(`nothing at ${endpoint.url}`);
      if (answer instanceof Error) {
        throw answer;
      }
      return answer;
    },
    {},
    () => time,
  );
  return { tracker, answers, events, errors, asked, pass };
}

/** Longer than the `ttlMs` the `discovered` helper gives, so the next read asks again. */
const PAST_TTL_MS = 60_001;

describe('createServerTracker', () => {
  const nas = mcpEndpoint('Skills on nas', '192.168.1.20', 3000, { path: '/mcp', headers: 'X-Api-Key' });

  it('reports an endpoint’s server up, keyed by instance name, with what it said and how to connect', async () => {
    const { tracker, answers, events } = setup();
    answers.set(nas.url, discovered(nas.url));
    await tracker.hostUp(nas);
    expect(events).toEqual(['up Skills on nas 1.2.0']);
    expect(tracker.servers()[0]).toMatchObject({
      discovered: { serverInfo: { name: 'weather' } },
      connection: { url: 'http://192.168.1.20:3000/mcp', requiredHeaders: ['X-Api-Key'] },
    });
  });

  it('reports a server again only when what it said changed, not its cache lifetime', async () => {
    const { tracker, answers, events, pass } = setup();
    answers.set(nas.url, discovered(nas.url));
    await tracker.hostUp(nas);
    answers.set(nas.url, { ...discovered(nas.url), ttlMs: 5 });
    pass(PAST_TTL_MS);
    await tracker.refresh();
    answers.set(nas.url, { ...discovered(nas.url), serverInfo: { name: 'weather', version: '2.0.0' } });
    pass(PAST_TTL_MS);
    await tracker.refresh();
    expect(events).toEqual(['up Skills on nas 1.2.0', 'up Skills on nas 2.0.0']);
  });

  it('reports a server again when its endpoint moves to a new address, and down when it leaves', async () => {
    const { tracker, answers, events } = setup();
    const moved = mcpEndpoint('Skills on nas', '192.168.1.99', 3000, { path: '/mcp' });
    answers.set(nas.url, discovered(nas.url));
    answers.set(moved.url, discovered(moved.url));
    await tracker.hostUp(nas);
    await tracker.hostUp(moved);
    expect(tracker.servers()[0]?.endpoint.origin).toBe('http://192.168.1.99:3000');
    tracker.hostDown(moved);
    expect(events).toEqual(['up Skills on nas 1.2.0', 'up Skills on nas 1.2.0', 'down Skills on nas']);
    expect(tracker.servers()).toEqual([]);
  });

  it('reports a server that wants credentials, with nothing said about it', async () => {
    const { tracker, answers, events, errors } = setup();
    answers.set(nas.url, new DocumentFetchError('unauthorized', nas.url, 401));
    await tracker.hostUp(nas);
    expect(events).toEqual(['up Skills on nas -']);
    expect(errors).toEqual([]);
    expect(tracker.servers()[0]?.connection.requiredHeaders).toEqual(['X-Api-Key']);
  });

  it('keeps a server that cannot be asked, until it fails three reads in a row', async () => {
    const { tracker, answers, events, errors, pass } = setup();
    answers.set(nas.url, discovered(nas.url));
    await tracker.hostUp(nas);
    answers.set(nas.url, new DocumentFetchError('down for a moment', nas.url, 503));
    pass(PAST_TTL_MS);
    await tracker.refresh();
    await tracker.refresh();
    expect(tracker.servers()).toHaveLength(1);
    await tracker.refresh();
    expect(events).toEqual(['up Skills on nas 1.2.0', 'down Skills on nas']);
    expect(errors.map((error) => error.message)).toEqual(Array(3).fill('down for a moment'));
  });

  it('never reports an endpoint that has not answered yet', async () => {
    const { tracker, events, errors } = setup();
    await tracker.hostUp(nas);
    expect(events).toEqual([]);
    expect(errors).toHaveLength(1);
  });

  it('drops a read that finishes after its endpoint left, or after close', async () => {
    const { tracker, answers, events } = setup();
    answers.set(nas.url, discovered(nas.url));
    const pending = tracker.hostUp(nas);
    tracker.hostDown(nas);
    await pending;
    const other = mcpEndpoint('other', '192.168.1.30');
    answers.set(other.url, discovered(other.url));
    const late = tracker.hostUp(other);
    tracker.close();
    await late;
    expect(events).toEqual([]);
  });

  it('reuses an answer until its ttlMs runs out, asking nothing on a refresh before then', async () => {
    const { tracker, answers, events, asked, pass } = setup();
    answers.set(nas.url, discovered(nas.url));
    await tracker.hostUp(nas);
    answers.set(nas.url, { ...discovered(nas.url), serverInfo: { name: 'weather', version: '2.0.0' } });
    pass(PAST_TTL_MS - 2);
    await tracker.refresh();
    expect(asked).toHaveLength(1);
    pass(2);
    await tracker.refresh();
    expect(asked).toHaveLength(2);
    expect(events).toEqual(['up Skills on nas 1.2.0', 'up Skills on nas 2.0.0']);
  });

  it('asks again at once when the mDNS record changes, whatever the ttlMs', async () => {
    const { tracker, answers, events, asked } = setup();
    answers.set(nas.url, discovered(nas.url));
    await tracker.hostUp(nas);
    answers.set(nas.url, { ...discovered(nas.url), serverInfo: { name: 'weather', version: '2.0.0' } });
    await tracker.hostUp(mcpEndpoint('Skills on nas', '192.168.1.20', 3000, { path: '/mcp' }));
    expect(asked).toHaveLength(2);
    expect(events).toEqual(['up Skills on nas 1.2.0', 'up Skills on nas 2.0.0']);
  });

  it('keeps no answer without a ttlMs, as after initialize', async () => {
    const { tracker, answers, asked } = setup();
    answers.set(nas.url, { ...discovered(nas.url), method: 'initialize', ttlMs: null });
    await tracker.hostUp(nas);
    await tracker.refresh();
    await tracker.refresh();
    expect(asked).toHaveLength(3);
  });
});

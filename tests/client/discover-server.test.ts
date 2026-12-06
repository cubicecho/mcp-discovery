import { DocumentFetchError, InvalidDocumentError, isCredentialsRefusal } from '@cubicecho/discovery-core';
import { afterEach, describe, expect, it } from 'vitest';
import { DiscoveryMethod, discoverServer, serverExtensions } from '../../src/client/discover-server.ts';
import { startMcpServer } from '../helpers.ts';

const DISCOVER_RESULT = {
  resultType: 'complete',
  supportedVersions: ['2026-07-28'],
  capabilities: { tools: {}, extensions: { 'io.github.cubicecho/artifacts': { store: { urls: ['https'] } } } },
  _meta: { 'io.modelcontextprotocol/serverInfo': { name: 'skills', version: '3.1.0' } },
  instructions: 'Load a skill before using it.',
  ttlMs: 3_600_000,
  cacheScope: 'public',
};

const INITIALIZE_RESULT = {
  protocolVersion: '2025-11-25',
  capabilities: { tools: { listChanged: true } },
  serverInfo: { name: 'notes', version: '0.4.0' },
};

let server: Awaited<ReturnType<typeof startMcpServer>> | undefined;

afterEach(async () => {
  await server?.close();
  server = undefined;
});

describe('discoverServer', () => {
  it('asks with server/discover, naming the protocol version, and reads the answer', async () => {
    server = await startMcpServer({ 'server/discover': { result: DISCOVER_RESULT } });
    const found = await discoverServer(server.url);
    expect(found).toEqual({
      url: server.url,
      method: DiscoveryMethod.Discover,
      protocolVersions: ['2026-07-28'],
      serverInfo: { name: 'skills', version: '3.1.0' },
      capabilities: DISCOVER_RESULT.capabilities,
      instructions: 'Load a skill before using it.',
      ttlMs: 3_600_000,
    });
    const [request] = server.seen;
    expect(request?.headers['mcp-protocol-version']).toBe('2026-07-28');
    expect(request?.headers['mcp-method']).toBe('server/discover');
    expect(request?.headers.accept).toBe('application/json, text/event-stream');
    expect(request?.body?.params?._meta).toMatchObject({
      'io.modelcontextprotocol/protocolVersion': '2026-07-28',
      'io.modelcontextprotocol/clientInfo': { name: '@cubicecho/mcp-discovery' },
    });
  });

  it('reads an answer sent as an event stream', async () => {
    server = await startMcpServer({ 'server/discover': { result: DISCOVER_RESULT, sse: true } });
    await expect(discoverServer(server.url)).resolves.toMatchObject({ serverInfo: { name: 'skills' } });
  });

  it('sends the headers it is given', async () => {
    server = await startMcpServer({ 'server/discover': { result: DISCOVER_RESULT } });
    await discoverServer(server.url, {}, { headers: { 'X-Api-Key': 'k' } });
    expect(server.seen[0]?.headers['x-api-key']).toBe('k');
  });

  it('falls back to initialize when server/discover is not a method there', async () => {
    server = await startMcpServer({ initialize: { result: INITIALIZE_RESULT } });
    await expect(discoverServer(server.url)).resolves.toEqual({
      url: server.url,
      method: DiscoveryMethod.Initialize,
      protocolVersions: ['2025-11-25'],
      serverInfo: { name: 'notes', version: '0.4.0' },
      capabilities: { tools: { listChanged: true } },
      instructions: null,
      ttlMs: null,
    });
    expect(server.seen.map(({ body }) => body?.method)).toEqual(['server/discover', 'initialize']);
  });

  it.each([400, 404, 405])('falls back to initialize on a %i, and ends the session it opens', async (status) => {
    server = await startMcpServer({
      'server/discover': { status },
      initialize: { result: INITIALIZE_RESULT, sse: true, headers: { 'Mcp-Session-Id': 's-1' } },
    });
    await expect(discoverServer(server.url)).resolves.toMatchObject({ method: DiscoveryMethod.Initialize });
    const ending = server.seen[2];
    expect(ending?.method).toBe('DELETE');
    expect(ending?.headers['mcp-session-id']).toBe('s-1');
  });

  it('ends the session with the version the server agreed', async () => {
    server = await startMcpServer({
      initialize: {
        result: { ...INITIALIZE_RESULT, protocolVersion: '2025-06-18' },
        headers: { 'Mcp-Session-Id': 's' },
      },
    });
    await discoverServer(server.url);
    expect(server.seen[2]?.headers['mcp-protocol-version']).toBe('2025-06-18');
  });

  it('skips a request from the server that carries the same id as the call', async () => {
    const ping = JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'ping' });
    const answer = JSON.stringify({ jsonrpc: '2.0', id: 1, result: DISCOVER_RESULT });
    server = await startMcpServer({ 'server/discover': { raw: `data: ${ping}\n\ndata: ${answer}\n\n` } });
    await expect(discoverServer(server.url)).resolves.toMatchObject({ serverInfo: { name: 'skills' } });
  });

  it('says when the endpoint wants credentials', async () => {
    server = await startMcpServer({ 'server/discover': { status: 401 } });
    await expect(discoverServer(server.url)).rejects.toMatchObject({ name: DocumentFetchError.name, status: 401 });
    expect(server.seen).toHaveLength(1);
  });

  it('rejects an answer that is not a discover result, and an initialize that fails', async () => {
    server = await startMcpServer({ 'server/discover': { result: { supportedVersions: [] } } });
    await expect(discoverServer(server.url)).rejects.toThrow(InvalidDocumentError);
    await server.close();
    server = await startMcpServer({ initialize: { error: { code: -32602, message: 'Unsupported version' } } });
    await expect(discoverServer(server.url)).rejects.toThrow(/refused initialize: Unsupported version/);
  });
});

describe('serverExtensions', () => {
  it('gives the declared extensions, or none', async () => {
    server = await startMcpServer({ 'server/discover': { result: DISCOVER_RESULT } });
    const found = await discoverServer(server.url);
    expect(serverExtensions(found)).toEqual({ 'io.github.cubicecho/artifacts': { store: { urls: ['https'] } } });
    expect(serverExtensions({ ...found, capabilities: {} })).toEqual({});
  });
});

describe('a refusal from discoverServer', () => {
  it('is a credentials refusal for a 401 or 403, and not for anything else', async () => {
    server = await startMcpServer({ 'server/discover': { status: 403 } });
    const refusal = await discoverServer(server.url).catch((error: unknown) => error);
    expect(isCredentialsRefusal(refusal)).toBe(true);
    expect(isCredentialsRefusal(new DocumentFetchError('down', server.url, 503))).toBe(false);
    expect(isCredentialsRefusal(new Error('x'))).toBe(false);
  });
});

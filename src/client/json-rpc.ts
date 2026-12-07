/**
 * One JSON-RPC call to a streamable-HTTP MCP endpoint, and reading its answer, which may come as JSON or as a
 * stream of server-sent events.
 */

import { type FetchOptions, type FetchSettings, fetchText, InvalidDocumentError } from '@cubicecho/discovery-core';
import { z } from 'zod';
import { MCP_ACCEPT, METHOD_HEADER } from '../core/consts.ts';
import { HttpMethod } from '../core/vocabulary.ts';

/** The id every call here uses: one call per request, so it never has to tell answers apart. */
const CALL_ID = 1;

/** The JSON-RPC version every message names. */
const JSONRPC_VERSION = '2.0';

/** The media type a call's body is sent as. */
const JSON_MEDIA_TYPE = 'application/json';

/** What starts a data line in a server-sent event. */
const SSE_DATA_FIELD = 'data:';

/** The media type of a server-sent event stream. */
const EVENT_STREAM_MEDIA_TYPE = 'text/event-stream';

/** What a JSON-RPC answer carries: a result, or an error. */
const responseSchema = z.looseObject({
  jsonrpc: z.literal(JSONRPC_VERSION),
  id: z.union([z.string(), z.number(), z.null()]),
  result: z.unknown().optional(),
  error: z.looseObject({ code: z.number(), message: z.string() }).optional(),
});

/** A JSON-RPC answer. */
type Response = z.infer<typeof responseSchema>;

/** How a call went. */
export interface CallAnswer {
  /** The result, or undefined when the server answered with an error. */
  result: unknown;
  /** The error the server answered with, or null. */
  error: { code: number; message: string } | null;
  /** The response's headers, such as a session id. */
  headers: Headers;
}

/**
 * The messages in a server-sent event stream, each event's `data` lines joined.
 *
 * @param text - The whole stream.
 * @returns Each event's data; an event with none is left out.
 */
function eventData(text: string): string[] {
  const events = text.replaceAll('\r\n', '\n').split('\n\n');
  return events.flatMap((event) => {
    const dataLines = event
      .split('\n')
      .filter((line) => line.startsWith(SSE_DATA_FIELD))
      .map((line) => line.slice(SSE_DATA_FIELD.length).trimStart());
    return dataLines.length > 0 ? [dataLines.join('\n')] : [];
  });
}

/**
 * Parses a message as JSON, or gives undefined.
 *
 * @param data - One message.
 * @returns The value, or undefined when it isn't JSON.
 */
function parseOrUndefined(data: string): unknown {
  try {
    return JSON.parse(data);
  } catch {
    return undefined;
  }
}

/**
 * Finds the answer to this call among the messages of a body.
 *
 * @param url - The endpoint, for the error.
 * @param text - The body.
 * @param isStream - The body is a server-sent event stream.
 * @returns The answer.
 * @throws {@link InvalidDocumentError} When the body holds no JSON-RPC answer to the call.
 */
function readAnswer(url: string, text: string, isStream: boolean): Response {
  const messages = isStream ? eventData(text).map(parseOrUndefined) : [parseOrUndefined(text)];
  for (const message of messages) {
    const parsed = responseSchema.safeParse(message);
    if (!parsed.success) {
      continue;
    }
    const { data } = parsed;
    // A server's own request (a ping, say) can carry the same id; an answer has a result or an error, and no method.
    const isRequest = 'method' in data;
    const hasOutcome = 'result' in data || 'error' in data;
    const isForThisCall = data.id === CALL_ID || data.id === null;
    const isAnswer = !isRequest && hasOutcome && isForThisCall;
    if (isAnswer) {
      return data;
    }
  }
  throw new InvalidDocumentError(`${url} did not answer the JSON-RPC call`, url);
}

/**
 * Calls a method on a streamable-HTTP MCP endpoint, bounded in time and size.
 *
 * @param url - The endpoint.
 * @param method - The JSON-RPC method.
 * @param params - Its params.
 * @param [overrides] - Fetch settings to change.
 * @param [options] - Headers to send (a protocol version, a key), an abort signal and a fetch.
 * @returns The result or error, and the response's headers.
 * @throws {@link DocumentFetchError} On a network failure, timeout, error status or oversized body.
 * @throws {@link InvalidDocumentError} When the body holds no JSON-RPC answer.
 */
export async function callMethod(
  url: string,
  method: string,
  params: Readonly<Record<string, unknown>>,
  overrides: Partial<FetchSettings> = {},
  options: Pick<FetchOptions, 'headers' | 'signal' | 'fetch'> = {},
): Promise<CallAnswer> {
  const fetched = await fetchText(url, MCP_ACCEPT, overrides, {
    ...options,
    method: HttpMethod.Post,
    headers: { ...options.headers, 'Content-Type': JSON_MEDIA_TYPE, [METHOD_HEADER]: method },
    body: JSON.stringify({ jsonrpc: JSONRPC_VERSION, id: CALL_ID, method, params }),
  });
  const answer = readAnswer(url, fetched.text, fetched.mediaType === EVENT_STREAM_MEDIA_TYPE);
  return { result: answer.result, error: answer.error ?? null, headers: fetched.headers };
}

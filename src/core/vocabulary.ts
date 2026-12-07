/**
 * The HTTP words an MCP endpoint is asked with, and answers with.
 */

/** The methods a discovery sends: the JSON-RPC call, and ending the session `initialize` opened. */
export const HttpMethod = { Post: 'POST', Delete: 'DELETE' } as const;
/** One of the methods a discovery sends. */
export type HttpMethod = (typeof HttpMethod)[keyof typeof HttpMethod];

/** The statuses with which an endpoint says it doesn't take `server/discover` as sent. */
export const HttpStatus = {
  /** What a stateful older server answers a request that has no session. */
  BadRequest: 400,
  NotFound: 404,
  MethodNotAllowed: 405,
} as const;
/** One of the statuses an endpoint refuses `server/discover` with. */
export type HttpStatus = (typeof HttpStatus)[keyof typeof HttpStatus];

/** The MCP protocol version that answers `server/discover`, sent on the discover request. */
export const DISCOVER_PROTOCOL_VERSION = '2026-07-28';

/** The newest protocol version without `server/discover`, offered when falling back to `initialize`. */
export const INITIALIZE_PROTOCOL_VERSION = '2025-11-25';

/** How this package names itself to a server it discovers. */
export const CLIENT_NAME = '@cubicecho/mcp-discovery';

/** The `Accept` a streamable-HTTP client sends: a server may answer with either. */
export const MCP_ACCEPT = 'application/json, text/event-stream';

/** The header that carries the protocol version on every request after negotiation. */
export const PROTOCOL_VERSION_HEADER = 'MCP-Protocol-Version';

/** The header that names a request's JSON-RPC method, so a server can route it before reading the body. */
export const METHOD_HEADER = 'Mcp-Method';

/** The header a stateful server sets on its `initialize` answer, and that ends the session on `DELETE`. */
export const SESSION_ID_HEADER = 'Mcp-Session-Id';

/** The `_meta` key a discover request names its protocol version under. */
export const META_PROTOCOL_VERSION = 'io.modelcontextprotocol/protocolVersion';

/** The `_meta` key a discover request names its client under. */
export const META_CLIENT_INFO = 'io.modelcontextprotocol/clientInfo';

/** The `_meta` key a discover request carries its client capabilities under. */
export const META_CLIENT_CAPABILITIES = 'io.modelcontextprotocol/clientCapabilities';

/** The `_meta` key a discover answer names its server under. */
export const META_SERVER_INFO = 'io.modelcontextprotocol/serverInfo';

/** HTTP 400 Bad Request: what a stateful older server answers a request that has no session. */
export const HTTP_BAD_REQUEST = 400;

/** HTTP 401 Unauthorized. */
export const HTTP_UNAUTHORIZED = 401;

/** HTTP 403 Forbidden. */
export const HTTP_FORBIDDEN = 403;

/** HTTP 404 Not Found. */
export const HTTP_NOT_FOUND = 404;

/** HTTP 405 Method Not Allowed. */
export const HTTP_METHOD_NOT_ALLOWED = 405;

/** The longest DNS-SD instance name, in UTF-8 bytes: one DNS label (RFC 6763, section 4.1.1). */
export const INSTANCE_NAME_MAX_BYTES = 63;

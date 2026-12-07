# [0.11.0](https://github.com/cubicecho/mcp-discovery/compare/v0.10.1...v0.11.0) (2026-12-07)


### Features

* **mdns:** export DecodedTxt, the record parseTxtRecord takes ([c5bcdd0](https://github.com/cubicecho/mcp-discovery/commit/c5bcdd0f930f32e8557d0792067dd079dc1a3347))

## [0.10.1](https://github.com/cubicecho/mcp-discovery/compare/v0.10.0...v0.10.1) (2026-12-07)


### Bug Fixes

* **deps:** take @cubicecho/discovery-core 1.6.0 ([09eed57](https://github.com/cubicecho/mcp-discovery/commit/09eed570b17189cddfe160257768caf8c7a0342f))

# [0.10.0](https://github.com/cubicecho/mcp-discovery/compare/v0.9.0...v0.10.0) (2026-12-06)


### Features

* **mdns:** reuse a server's answer until its ttlMs runs out ([21739ec](https://github.com/cubicecho/mcp-discovery/commit/21739ec57f9e436d6384e410bb87a9d1e3b1690b))

# [0.9.0](https://github.com/cubicecho/mcp-discovery/compare/v0.8.0...v0.9.0) (2026-12-04)


### Bug Fixes

* take only answers as answers, end sessions on their own version, and harden the advertiser ([8f77901](https://github.com/cubicecho/mcp-discovery/commit/8f7790113b3ebe8f0da437af89a4ba821d735d55))


### Features

* export isSameEndpoint and isCredentialsRefusal, and build into a clean dist ([cfe9c6b](https://github.com/cubicecho/mcp-discovery/commit/cfe9c6be576e6faaf4e6ef8a8449718635c02012))
* mDNS announces endpoints, and servers describe themselves ([eb698bd](https://github.com/cubicecho/mcp-discovery/commit/eb698bdb4759288c18525954a6c34c7d933c3bc0))
* **mdns:** announce every endpoint from one advertiser, and keep names within a DNS label ([cac77ff](https://github.com/cubicecho/mcp-discovery/commit/cac77ff68d49c817e40689695f05583e56d979e9))


### BREAKING CHANGES

* **mdns:** createAdvertiser takes endpoints: () => AdvertiseOptions[]
instead of options: () => AdvertiseOptions, and Advertiser is this
package's own type.
* the AI Catalog and Server Card are gone: createServerCard,
fetchServerCard, cardConnection, isSameEndpoint, createAiCatalog,
airIdentifier, the catalog entries, discover, discoverCatalog,
fetchAiCatalog, discoveryMiddleware, the card and catalog handlers and
their media types and paths. advertise drops catalogPath and takes
requiredHeaders. findHosts and watchHosts are findEndpoints and
watchEndpoints, reporting McpEndpoint with url. LanServer is
{ key, endpoint, discovered, connection } and keyed by instance name;
FoundServer is gone. createServerFinder takes ownInstanceNames. A version 1
record is read as one endpoint at its path.

# [0.8.0](https://github.com/cubicecho/mcp-discovery/compare/v0.7.0...v0.8.0) (2026-12-02)


### Features

* **mdns:** skip this process's own announcement by its port too ([6e7c455](https://github.com/cubicecho/mcp-discovery/commit/6e7c455d619c18683f693cd4318da37297c7b000))

# [0.7.0](https://github.com/cubicecho/mcp-discovery/compare/v0.6.0...v0.7.0) (2026-12-01)


### Features

* a server watch that follows a setting ([5c595cc](https://github.com/cubicecho/mcp-discovery/commit/5c595cc928f37b3727a5be96cb65a8969a7f00da))

# [0.6.0](https://github.com/cubicecho/mcp-discovery/compare/v0.5.1...v0.6.0) (2026-11-30)


### Features

* keep a server known while its card fails to load ([0896d81](https://github.com/cubicecho/mcp-discovery/commit/0896d81c5840c83174e8d1edb2825da194c8deaf))

## [0.5.1](https://github.com/cubicecho/mcp-discovery/compare/v0.5.0...v0.5.1) (2026-11-30)


### Bug Fixes

* reject instead of throwing from advertise and discover ([85be265](https://github.com/cubicecho/mcp-discovery/commit/85be26520215d2cb8170b7a0c82d2dde36c41d53)), closes [#13](https://github.com/cubicecho/mcp-discovery/issues/13)
* report a catalog entry with a malformed URL as a failure ([17ca091](https://github.com/cubicecho/mcp-discovery/commit/17ca091334b176faff1bd16bbeeffe0f3f8f9669)), closes [#12](https://github.com/cubicecho/mcp-discovery/issues/12)

# [0.4.0](https://github.com/cubicecho/mcp-discovery/compare/v0.3.0...v0.4.0) (2026-11-28)


### Features

* build on @cubicecho/discovery-core ([bb814a0](https://github.com/cubicecho/mcp-discovery/commit/bb814a0468cab250e779a16334e5ae0e7159ec0e))

# [0.3.0](https://github.com/cubicecho/mcp-discovery/compare/v0.2.0...v0.3.0) (2026-11-06)


### Features

* hostSlug turns a hostname into a card namespace segment ([1723c1e](https://github.com/cubicecho/mcp-discovery/commit/1723c1e301e7491532b43bb4c2aaaaec835f036f))

# [0.2.0](https://github.com/cubicecho/mcp-discovery/compare/v0.1.0...v0.2.0) (2026-11-06)


### Features

* **mdns:** createAdvertiser keeps an announcement in step with a setting ([4c1cd89](https://github.com/cubicecho/mcp-discovery/commit/4c1cd895755484fb10a22af2890eb91086a690e5))

# Changelog

All notable changes to PrivSearch Router are documented here.
The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/)
and the project uses [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.0.0] — 2026-12-13

### Added

- Manifest V3 search-provider override with a locally intercepted
  `https://privsearch.invalid/` sentinel.
- Rotation across a configurable SearXNG pool: per search, interval or manual
  pin.
- Health-aware candidate ordering using `/healthz` probes with a `HEAD`
  fallback and a 3-second timeout.
- Zero-flicker local redirect page with 1.5-second preflight requests, up to
  four candidates, and a 9-second hard fallback.
- Alternative-engine mode and automatic fallback for DuckDuckGo, DuckDuckGo
  No-AI, Brave, Startpage, Mojeek, Qwant and MetaGer.
- Popup with routing-mode switch, SearXNG pool summary, rotation state, health
  summary, engine selector and auto-save.
- Options page with instance validation, rotation controls, manual pinning,
  extra URL parameters, live URL previews, permission management and
  “Test instances now”.
- Optional host permissions requested only for configured instance origins.
- First-run data-transmission consent for Firefox versions without the built-in
  data collection prompt; `searchTerms` declared as required data.
- Dark neutral icon set (16–256 px PNG) and SVG source.
- Node test suite, `web-ext` lint/build configuration, GitHub Actions workflow
  and AMO packaging documentation.

[1.0.0]: https://github.com/your-account/privsearch-router/releases/tag/v1.0.0

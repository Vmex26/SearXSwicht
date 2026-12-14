# Contributing to PrivSearch Router

Thanks for helping improve the extension. This project is intentionally small:
vanilla HTML/CSS/JavaScript, no build step, no framework, no remote code.

## Before you start

- Open an issue for larger changes so the approach can be discussed first.
- Do not include trackers, analytics, remote scripts, minified bundles or new
  dependencies unless they are strictly necessary and reviewable.
- Privacy regressions are treated as bugs. A change that sends more data than
  described in `PRIVACY.md` needs an explicit design discussion.

## Development setup

```bash
git clone https://github.com/your-account/privsearch-router.git
cd privsearch-router
npm ci
npm test
npm run lint
```

Load the extension temporarily:

1. Open `about:debugging#/runtime/this-firefox`.
2. Click **Load Temporary Add-on…**.
3. Select `manifest.json`.

For live reload in Firefox:

```bash
npm run start
```

For Zen, adjust the binary path in `package.json` (`start:zen`) or run:

```bash
npx web-ext run --config web-ext-config.mjs --firefox /path/to/zen
```

## Project conventions

- Classic scripts loaded with `<script src>`; no ES modules in extension pages.
- Shared logic belongs in `shared/common.js` and must not have top-level side
  effects. It is also loaded by the Node test runner.
- All user-visible pages must work with the dark theme and respect
  `prefers-reduced-motion`.
- Keep the popup to exactly two main cards: SearXNG and the alternative engine.
- Escape or build DOM nodes with `textContent`/`createElement`; do not inject
  interpolated HTML.
- Instance URLs must remain HTTPS-only except for loopback HTTP.
- Never send a user query during health checks.

## Tests

```bash
npm test
```

Add tests for parsing, URL building, routing plans, health classification,
permission gates and consent state whenever you change those areas. Tests must
not require a browser or network access.

## Lint and package

```bash
npm run lint
npm run build
```

The build output is written to `dist/privsearch_router-<version>.zip`. Confirm
that no tests, docs, `node_modules`, or packaging files are inside the archive.

## Commit messages

Use short imperative subjects, for example:

```
Fix interval rotation when the pinned instance is stale
Add consent gate to the redirect page
```

Reference an issue when one exists.

## Pull requests

Include:

- what changed and why;
- manual test steps (Firefox and/or Zen version);
- confirmation that `npm test`, `npm run lint` and `npm run build` pass;
- screenshots for UI changes.

## Reporting security issues

Do not open a public issue for a vulnerability. Follow [SECURITY.md](SECURITY.md).

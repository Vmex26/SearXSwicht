# SearXSwicht

**Private search routing for Firefox-based browsers.**

SearXSwicht turns the address bar into a lightweight local privacy router. It
distributes each query across a pool of health-checked SearXNG instances, passes
your SearXNG options as URL parameters instead of cookies, and gives you a
one-click escape hatch to DuckDuckGo, Brave, Startpage, or another independent
engine.

No account, no telemetry, no analytics, no remote code.

## Why SearXSwicht?

**The problem:** relying on a single public SearXNG instance centralizes your
searches on one server. When that instance returns 502/429 errors, rate-limits
you, or goes offline, your daily search experience breaks. Manually switching
instances is tedious, and cookie-based preferences add unnecessary state.

**The solution:** SearXSwicht is a lightweight local router for Firefox-based
browsers. It distributes queries across multiple health-checked instances,
applies options such as language and safe search through URL parameters, and
lets you jump to a private alternative engine in one click when SearXNG is
unavailable. Your searches still go directly to the service you choose — there
is no backend and no developer-side collection.

## Features

- **SearXNG rotation** — per search, on a timer, or pinned to a favourite instance.
- **Health-aware routing** — dead or rate-limited instances are skipped.
- **Fallback engine** — DuckDuckGo, DuckDuckGo No-AI, Brave, Startpage, Mojeek,
  Qwant or MetaGer.
- **Alternative mode** — send every search straight to the fallback engine.
- **Zero-flicker redirect** — a local dark page routes the request before the
  browser paints a white screen.
- **Local-only settings** — the instance pool, health results and preferences
  stay in `browser.storage.local`.
- **Optional host access** — health checks and preflight requests are enabled
  only for instance origins you grant.

## How it works

Firefox does not allow `chrome_settings_overrides.search_provider.search_url` to
point at a `moz-extension://` page. The search provider therefore points at
`https://searxswicht.invalid/?q={searchTerms}`. This reserved `.invalid` host
never resolves and is never contacted. A blocking `webRequest` listener in
`background.js` intercepts only that origin and redirects the main frame to the
bundled `redirect/redirect.html` page.

The redirect page:

1. Checks the local data-transmission consent (Firefox 140+ uses the built-in
   install prompt; older versions get a focused first-run page).
2. Builds a health-aware candidate list from the instance pool.
3. Sends a short `HEAD` preflight to up to four candidates when host access was
   granted (1.5 s timeout each).
4. Navigates with `window.location.replace()` to the first healthy instance, or
   to the fallback engine after a 9 s hard limit.

The sentinel host is listed in `host_permissions`, so the request is handled
locally and no DNS lookup or network connection is made for it.

## Install

### Temporary install (development)

1. Open your Firefox-based browser (Firefox, Zen, LibreWolf, etc.).
2. Go to `about:debugging#/runtime/this-firefox`.
3. Click **Load Temporary Add-on…**.
4. Select `manifest.json` in this repository.
5. The browser will ask whether to use SearXSwicht as the default search engine.
   Accept it to route address-bar searches through the extension.

Temporary add-ons are removed when the browser closes.

### Permanent install from AMO

1. Open the extension listing on
   [addons.mozilla.org](https://addons.mozilla.org/) (link added after review).
2. Click **Add to Firefox** and confirm the search-provider prompt.

### Zen / other Firefox-based browsers

The same steps work in Zen, LibreWolf, Waterfox, and other Firefox-based browsers:

1. Open `about:debugging#/runtime/this-firefox`.
2. Load `manifest.json` temporarily, or install the signed build from AMO.
3. In **Settings → Search**, make sure **SearXSwicht** is the default
   search engine. Most browsers will ask automatically after installation.

### Build a signed `.xpi` yourself

Unsigned builds can be installed permanently only after signing by Mozilla:

```bash
npm ci
npm run package
npx web-ext sign --api-key "$AMO_JWT_ISSUER" --api-secret "$AMO_JWT_SECRET"
```

See [docs/AMO-SUBMISSION.md](docs/AMO-SUBMISSION.md) for the full checklist.

## Permissions

| Permission | Why it is needed |
| --- | --- |
| `storage` | Save settings, consent and health results locally. |
| `alarms` | Run periodic health checks and interval rotation. |
| `webRequest` + `webRequestBlocking` | Intercept the local `searxswicht.invalid` sentinel and load the redirect page. |
| `https://searxswicht.invalid/*` | Restrict the blocking listener to the sentinel only. |
| `optional_permissions` (`https://*/*`, localhost) | Request access to the exact instance origins you configure, only when you click a button. |

The extension never requests `<all_urls>` at install time. Host access for
health checks is optional and can be revoked at any time in `about:addons`.

## Privacy

The search text you type is transmitted to the SearXNG instance or alternative
engine you select — that is the core function of a search provider. The
developer operates no server and receives nothing. Settings and health data are
stored locally.

Read [PRIVACY.md](PRIVACY.md) for the full policy, including what the
destination can see and how to withdraw consent.

## Development

Requirements:

- Node.js 18 or newer (only for tests, linting and packaging).
- `web-ext` (installed through `npm ci`).
- Firefox 109+ or any other Firefox-based browser (Zen, LibreWolf, Waterfox,
  etc.).

```bash
npm ci
npm test          # 19 unit tests, no browser needed
npm run lint      # web-ext lint
npm run build     # dist/searxswicht-<version>.zip
npm run start     # temporary install in Firefox
npm run start:zen # temporary install in Zen (adjust the binary path if needed)
```

### Project structure

```
manifest.json          MV3 manifest, sentinel search provider, Gecko settings
background.js          Sentinel interception, alarms, health cache, rotation
shared/common.js       Storage, URL builders, health probes, permission helpers
shared/theme.css       Shared dark theme tokens
popup/                 Two-card toolbar popup + options gear
options/               Full settings, instance health, permissions, previews
redirect/              Zero-flicker routing page
onboarding/            First-run data-transmission consent (Firefox < 140)
icons/                 SVG source and PNG sizes
tests/                 Node test runner suite
docs/                  AMO submission and store-listing notes
```

## Troubleshooting

- **Address-bar searches open a blank page or a network error.**
  Make sure the extension is enabled and that `searxswicht.invalid` was not added
  to a blocklist. The host is intercepted locally; it should never resolve.
- **Health checks say “Access needed”.**
  Open the options page and click **Grant access**. Firefox only grants host
  access after a user gesture.
- **Every instance is down or rate-limited.**
  Public instances may block datacenter or VPN IPs. Add an instance you trust or
  run your own SearXNG.
- **The search provider prompt did not appear.**
  Open **Settings → Search** and select **SearXSwicht** manually.
- **You want to remove the add-on.**
  Use `about:addons` → SearXSwicht → Remove, then choose another default
  search engine.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). Security issues should follow
[SECURITY.md](SECURITY.md), not the public issue tracker.

## License

SearXSwicht is free software licensed under the
[GNU General Public License v3.0](LICENSE). You can use, study, share and modify
it under the terms of that license.

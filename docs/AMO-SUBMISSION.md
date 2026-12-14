# AMO submission guide

This checklist is for publishing PrivSearch Router on
[addons.mozilla.org](https://addons.mozilla.org/developers/).

## 1. Preflight

Run from the repository root:

```bash
npm ci
npm test
npm run lint
npm run build
```

Expected:

- all unit tests pass;
- `web-ext lint` reports **0 errors** and **0 notices**;
- `dist/privsearch_router-<version>.zip` contains only extension files
  (`manifest.json`, `background.js`, `shared/`, `popup/`, `options/`,
  `redirect/`, `onboarding/`, `icons/`).

`web-ext` may report two warnings for `data_collection_permissions` because the
extension supports Firefox 109 but the key is only understood by Firefox 140+
(desktop) and 142+ (Android). The key is valid and required for new AMO
submissions; the warnings are expected.

Update the version in **all** of these places before a release:

- `manifest.json` → `version`
- `package.json` → `version`
- `shared/common.js` → `VERSION`
- `CHANGELOG.md`
- visible version labels in the popup/options/consent pages

Then rebuild.

## 2. Prepare the listing

Use the copy in [STORE-LISTING.md](STORE-LISTING.md). You will need:

- extension name: **PrivSearch Router**
- summary (max 250 characters)
- full description (Markdown supported)
- category: **Search Tools**
- tags: `searxng`, `privacy`, `search`, `metasearch`, `zen`
- privacy policy URL: the public URL of `PRIVACY.md`
- support URL / homepage: the repository URL
- screenshots (1280×800 or 640×400 recommended): popup, options, consent page,
  redirect page
- icon: `icons/icon-128.png` (AMO also accepts the 256 px source)

Replace the `your-account` placeholder in `package.json`, `PRIVACY.md`,
`SECURITY.md`, `CHANGELOG.md`, `CONTRIBUTING.md`, `README.md` and this file with
the real GitHub account before publishing.

## 3. Data collection declaration

The manifest declares:

```json
"browser_specific_settings": {
  "gecko": {
    "id": "privsearch-router@local.dev",
    "strict_min_version": "109.0",
    "data_collection_permissions": {
      "required": ["searchTerms"]
    }
  }
}
```

Why `searchTerms`:

- the extension's primary function is to send address-bar queries to a SearXNG
  instance or alternative search engine;
- that is data handled outside the add-on and outside the local browser;
- Firefox's taxonomy defines `searchTerms` as “search terms entered into search
  engines or the browser”.

Why it is `required` and not `optional`: routing cannot work without sending the
query. The user chooses the destination and can withdraw consent, but cannot
keep the routing feature while blocking transmission.

Firefox 140+ shows the built-in consent prompt at install. For Firefox 109–139,
`background.js` opens `onboarding/consent.html` on first install, and
`redirect/redirect.js` refuses to transmit until consent is recorded. The consent
page also allows withdrawing consent and uninstalling the add-on.

Do not change the declaration to `"none"`: that would be inaccurate and can
cause review rejection.

## 4. Reviewer notes

Paste these notes into the “Notes to reviewer” field:

> PrivSearch Router is a search-provider replacement. It does not intercept or
> read searches going to another provider.
>
> Firefox does not allow `search_url` to use a `moz-extension://` URL, so the
> manifest points the search provider at `https://privsearch.invalid/?q={searchTerms}`.
> `.invalid` is reserved by RFC 2606 and never resolves. A blocking `webRequest`
> listener with a `host_permissions` entry for `https://privsearch.invalid/*`
> intercepts only that origin and redirects the main frame to the bundled
> `redirect/redirect.html`. The sentinel is never contacted over the network.
>
> The redirect page reads the locally stored instance pool, applies health
> ordering, optionally performs a `HEAD` preflight to up to four configured
> instances (only when optional host access was granted), and navigates to the
> selected instance or fallback engine. No query is sent to the developer.
>
> Data collection: search terms are transmitted to the user-selected search
> service by design. `searchTerms` is declared as required. Firefox 140+ uses
> the built-in install prompt. Older versions receive a first-run consent page
> and routing is blocked until consent is accepted.
>
> Permissions:
> - `storage`, `alarms`: local settings and periodic health checks.
> - `webRequest` + `webRequestBlocking`: intercept the local sentinel only.
> - `https://privsearch.invalid/*`: scope the listener to the sentinel.
> - optional `https://*/*`, `http://localhost/*`, `http://127.0.0.1/*`: request
>   only the exact instance origins the user configures, on a button click.
>
> There is no remote code, analytics, telemetry, advertising or third-party
> library. The package is unminified source; no build step is required.
>
> Test:
> 1. Load the extension temporarily from `manifest.json`.
> 2. Accept the search-provider prompt.
> 3. Search from the address bar; the redirect page should open a SearXNG
>    instance.
> 4. Open the popup; switch to **Alternative**; search again; the selected
>    engine should open.
> 5. Open **All settings** → **Test instances now**; grant host access; health
>    rows should update.
> 6. Open **Data & privacy**; withdraw consent; search again; routing should
>    stop at the consent notice without transmitting.

## 5. Submit

1. Sign in at <https://addons.mozilla.org/developers/>.
2. Choose **Submit a New Add-on**.
3. Upload `dist/privsearch_router-<version>.zip`.
4. Choose **On this site** (listed) or **On your own** (self-distribution).
5. Fill in the listing, privacy policy URL, data declaration and reviewer notes.
6. Submit for review. New listings can take from hours to several days.

If AMO requests source code, upload the repository archive. The extension is
already unminified and has no build step; include a note that the ZIP is the
source.

## 6. After approval

- Add the public AMO URL to `README.md` and `package.json`.
- Create a GitHub release tagged `v<version>` and attach the signed `.xpi`.
- Keep `CHANGELOG.md` current.
- For updates, bump the version everywhere, rebuild, and upload the new ZIP to
  the existing AMO listing. Updates preserve the extension ID and consent
  history.

## 7. Common rejection causes to avoid

- Declaring `none` while sending search terms.
- Requesting `<all_urls>` at install instead of optional per-origin access.
- Missing or misleading consent for Firefox < 140.
- Loading remote code or adding analytics.
- A search provider that silently intercepts searches intended for another
  provider. This extension only handles its own sentinel host after the user
  selects it as the default provider.

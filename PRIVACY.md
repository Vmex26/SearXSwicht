# Privacy Policy — PrivSearch Router

Last updated: 2026-12-13

PrivSearch Router is a browser extension that replaces the address-bar search
provider with a router for SearXNG instances and independent search engines.
This policy explains exactly what leaves your browser and what stays on your
device.

**Short version:** the text you search for is sent to the search service you
selected. The developer operates no server, receives no queries, and collects no
telemetry. Everything else stays in local extension storage.

## 1. Who is responsible

PrivSearch Router is an open-source project published by its contributors. The
extension has no backend service. The entity that receives a query is the
SearXNG instance or alternative search engine configured in the extension, not
the extension developer.

## 2. Data transmitted outside the browser

### Search terms

When you press Enter in the address bar, the extension sends your search text to
the destination selected in its settings:

- the SearXNG instance chosen by the rotation logic, or
- the alternative engine selected in the popup/options (for example,
  DuckDuckGo, Brave, Startpage, Mojeek, Qwant or MetaGer).

The query is transmitted only as the direct result of your search action. It is
encoded into the destination's normal search URL. The request is made over
HTTPS, except for explicitly configured `localhost`/`127.0.0.1` instances where
HTTP may be used.

The destination can see the query, your IP address, your browser's user agent
and the request time, as with any web request. Public SearXNG instances may log
requests or forward the query to their upstream search engines according to
their own policies. The extension cannot control those practices; use an
instance you trust or self-host SearXNG.

### Health checks

Once consent is recorded, the extension periodically requests `/healthz` from
the instances in your pool (every 15 minutes while the browser is running) to
avoid routing to a dead instance. If `/healthz` is unavailable, it may send a
`HEAD` request to the search endpoint with the fixed probe text
`privsearch health` — never one of your queries. These probes reveal your IP
address to the instance.

When you grant optional host access, the redirect page may also send a short
`HEAD` preflight request for the final search URL to up to four candidate
instances before choosing one. That preflight includes your query and reveals
your IP address to those candidates, even if they are not selected. If you never
grant access, no health or preflight requests are made and routing goes directly
to the chosen instance.

### What is not transmitted

The extension does **not** transmit:

- your browsing history or the URLs of pages you visit;
- form data, passwords, bookmarks or cookies;
- analytics, telemetry, crash reports, advertising identifiers or device IDs;
- the instance list, health results or settings to the developer.

The extension does not load or execute remote code.

## 3. Data stored on your device

The following is stored in `browser.storage.local` and never synced by the
extension:

- the SearXNG instance list and rotation preferences;
- the selected routing mode and fallback engine;
- extra URL parameters;
- the current rotation state;
- health results (status, latency, HTTP status, error text, timestamp);
- the local data-transmission consent record.

You can clear all of it by removing the extension or by resetting settings in
the options page. Health entries older than one hour are ignored for routing
freshness but may remain in storage until the next check.

## 4. Consent and control

- **Firefox 140 and later:** Firefox shows its built-in data collection prompt
  at install time. The manifest declares `searchTerms` as required data.
- **Firefox 109–139 (and Zen versions without the built-in prompt):** the
  extension opens a focused consent page immediately after installation. It
  explains what is sent and where. Routing is blocked until you accept.
- **Withdrawing consent:** open the options page → **Data & privacy** →
  **Withdraw consent**. Address-bar searches will then stop at a local page that
  does not transmit your query until you accept again. You can also remove the
  extension at any time.
- **Host access:** optional instance-origin permissions can be revoked in
  `about:addons` → PrivSearch Router → Permissions.

Declining or withdrawing consent disables the extension's primary function.
Search routing cannot work without sending the query to a search service.

## 5. Permissions

| Permission | Purpose |
| --- | --- |
| `storage` | Save settings, consent and health results locally. |
| `alarms` | Schedule health checks and interval rotation. |
| `webRequest`, `webRequestBlocking` | Intercept the local `privsearch.invalid` sentinel and open the bundled redirect page. |
| `https://privsearch.invalid/*` | Limit the blocking listener to the sentinel host. |
| Optional `https://*/*`, `http://localhost/*`, `http://127.0.0.1/*` | Request access only to the instance origins you configure, on a user gesture. |

The sentinel host is reserved by RFC 2606 and is never contacted.

## 6. Third-party services

SearXNG instances and alternative search engines are independent third parties.
Their privacy policies apply to the queries they receive. The extension does not
embed trackers, advertisements or third-party scripts.

## 7. Data retention

The developer retains no data. Local data remains on your device until you
remove the extension or clear it. Destination services retain requests according
to their own policies.

## 8. Children

The extension is a general-purpose search tool and is not directed at children.
It does not knowingly collect personal data from anyone.

## 9. Changes

Material changes to this policy will be published in this repository and in the
extension's changelog. If a future version transmits a new category of data, the
manifest declaration and consent flow will be updated before release.

## 10. Contact

- Privacy questions: open an issue at
  `https://github.com/your-account/privsearch-router/issues`
- Security reports: follow [SECURITY.md](SECURITY.md)

Replace the placeholder repository URL with the final project URL before
publishing to AMO.

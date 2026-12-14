# Store listing copy

Ready-to-paste text for the AMO listing. Keep it in sync with `README.md` and
`PRIVACY.md`.

## Name

SearXSwicht

## Summary (max 250 characters)

Route every address-bar search through rotating SearXNG instances, with an
independent engine as a safety net. No account, no telemetry, no analytics.

## Category

Search Tools

## Tags

`searxng`, `privacy`, `search`, `metasearch`, `search engine`, `zen`

## Description

**Your address bar, routed privately.**

SearXSwicht turns searches in Firefox-based browsers (Firefox, Zen, LibreWolf
and others) into a private meta-search flow. Each query goes to a healthy
SearXNG instance from your own pool, then falls back to an independent engine
only when every instance fails.

**Why SearXSwicht?**

Relying on a single public SearXNG instance centralizes your searches on one
server, and a 502 or 429 error ruins your daily browsing. SearXSwicht is a
lightweight local router that distributes queries across multiple instances,
keeps SearXNG options in URL parameters instead of cookies, and lets you jump
to DuckDuckGo, Brave, Startpage or another independent engine in one click.

SearXNG is open-source metasearch: it queries other engines without building a
profile around you. Spreading searches across several instances avoids relying
on a single operator and keeps working when one instance is down, slow or
rate-limited.

**Features**

- Rotate SearXNG instances per search, on a timer, or pin one manually.
- Skip dead and rate-limited instances with health-aware routing.
- Fall back to DuckDuckGo, DuckDuckGo No-AI, Brave, Startpage, Mojeek, Qwant or
  MetaGer.
- Switch between SearXNG mode and direct alternative mode from the popup.
- Add your own instances, including self-hosted servers and localhost.
- Add extra SearXNG URL parameters such as language or safe search.
- Dark, compact popup and settings pages.
- No account, no telemetry, no ads, no remote code.

**Private by design**

- Settings and health results stay in local extension storage.
- Host access is optional and requested only for the instances you configure.
- The add-on has no backend and receives no queries.
- Queries go directly from your browser to the search service you choose.

**Good to know**

Public SearXNG instances can be slow, rate-limited or unavailable. Add an
instance you trust, or run your own. The fallback engine keeps search working
when the pool is exhausted.

**Data transmission**

Search terms are sent to the SearXNG instance or alternative engine you select —
that is how a search provider works. As with any web request, the destination
can see your IP address and browser version. The developer operates no server
and collects nothing.

Read the full privacy policy: `<PRIVACY POLICY URL>`

## Privacy policy summary (for the AMO form)

SearXSwicht transmits the text you search for to the search service you
configure. It stores settings, consent and health results locally. It does not
collect analytics, telemetry, browsing history, bookmarks, cookies or
advertising identifiers, and it has no backend service. Optional host
permissions are used only for the instance origins you add.

## Permission explanations (for the listing)

- **Access your data for all websites (optional):** requested at runtime only
  after you click **Grant access**, and only for the SearXNG origins in your
  pool. Used for health checks and redirect preflight.
- **Access browser tabs / search settings:** the extension registers itself as a
  search provider so address-bar queries can be routed.
- **Store unlimited amount of client-side data:** not requested; settings use
  the normal local storage quota.

## Screenshot plan

1. **Popup** — routing switch, instance count, health summary, engine selector.
2. **Options** — instance pool, rotation controls and URL preview.
3. **Health** — test results with online, rate-limited and access-needed states.
4. **Consent** — first-run data transmission page.
5. **Redirect** — dark routing screen (optional).

Use 1280×800 or 640×400 PNGs with the dark UI. Avoid showing real queries or
personal data.

## Support text

- Homepage: `https://github.com/Vmex26/SearXSwicht`
- Support: `https://github.com/Vmex26/SearXSwicht/issues`
- Privacy: `https://github.com/Vmex26/SearXSwicht/blob/main/PRIVACY.md`
- Source: `https://github.com/Vmex26/SearXSwicht`

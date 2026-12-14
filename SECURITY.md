# Security Policy

## Supported versions

| Version | Supported |
| --- | --- |
| 1.0.x | Yes |

## Reporting a vulnerability

Please do **not** open a public issue for a security problem.

Send a private report through GitHub Security Advisories:

`https://github.com/your-account/privsearch-router/security/advisories/new`

If advisories are unavailable, contact the maintainers listed in the repository
profile. Include:

- affected version and browser;
- a description of the impact;
- reproduction steps or a proof of concept;
- any suggested fix.

You should receive an acknowledgement within a few days. Please allow time for a
fix and coordinated disclosure before publishing details.

## Scope

Examples of in-scope issues:

- a query being sent somewhere other than the selected instance or engine;
- bypassing the consent gate;
- a crafted instance URL or extra parameter causing script execution,
  credential leakage or an unintended origin request;
- the sentinel host being contacted over the network;
- permission escalation beyond the documented optional origins;
- remote code execution or loading of remote scripts;
- exposure of stored settings or health data to web pages.

## Threat model and non-goals

- The extension cannot protect a query after it reaches the destination search
  service. IP addresses, user agents and server-side logs are visible to that
  service.
- Public SearXNG instances are third parties; a malicious instance can return
  arbitrary results, ads or scripts inside its own page. The extension does not
  inject content scripts into search result pages.
- Availability of third-party instances is not guaranteed. The fallback engine
  exists to keep searches working.
- Host access is optional. Without it, health checks and preflight are skipped,
  which may make routing less reliable but does not weaken data isolation.

## Hardening notes

- Only `https://privsearch.invalid/*` is intercepted; no other browsing traffic
  is read or modified.
- Search terms are encoded with `encodeURIComponent`; extra parameters are
  parsed with `URLSearchParams` and re-encoded.
- Instance URLs reject credentials, non-HTTPS schemes (except loopback) and
  malformed input.
- No remote code, `eval`, inline scripts or third-party libraries.

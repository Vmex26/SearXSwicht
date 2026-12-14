/*
 * SearXSwicht - shared constants and helpers.
 *
 * This file is loaded as a classic script by the background page, popup,
 * options page and redirect page. It has no top-level side effects so it can
 * also be required from Node's test runner.
 */
(function (root) {
  "use strict";

  const VERSION = "1.0.0";

  const STORAGE_KEYS = Object.freeze({
    settings: "searxswicht.settings",
    runtime: "searxswicht.runtime",
    consent: "searxswicht.consent"
  });

  const CONSENT_VERSION = 1;
  const ROUTING_MODES = Object.freeze(["searxng", "alternative"]);
  const ROTATION_MODES = Object.freeze(["per-search", "interval", "manual"]);

  const HEALTH_MAX_AGE_MS = 60 * 60 * 1000;
  const HEALTH_TIMEOUT_MS = 3000;
  const PREFLIGHT_TIMEOUT_MS = 1500;

  const DEFAULT_INSTANCES = Object.freeze([
    "https://searx.be",
    "https://www.isci.si",
    "https://search.inetol.net",
    "https://searx.tiekoetter.com"
  ]);

  const ENGINES = Object.freeze({
    duckduckgo: Object.freeze({
      label: "DuckDuckGo",
      searchBase: "https://duckduckgo.com/?q="
    }),
    "duckduckgo-noai": Object.freeze({
      label: "DuckDuckGo No-AI",
      searchBase: "https://html.duckduckgo.com/html/?q="
    }),
    brave: Object.freeze({
      label: "Brave Search",
      searchBase: "https://search.brave.com/search?q="
    }),
    startpage: Object.freeze({
      label: "Startpage",
      searchBase: "https://www.startpage.com/sp/search?query="
    }),
    mojeek: Object.freeze({
      label: "Mojeek",
      searchBase: "https://www.mojeek.com/search?q="
    }),
    qwant: Object.freeze({
      label: "Qwant",
      searchBase: "https://www.qwant.com/?q="
    }),
    metager: Object.freeze({
      label: "MetaGer",
      searchBase: "https://metager.org/meta/meta.ger3?eingabe="
    })
  });

  const ENGINE_ORDER = Object.freeze([
    "duckduckgo",
    "duckduckgo-noai",
    "brave",
    "startpage",
    "mojeek",
    "qwant",
    "metager"
  ]);

  const DEFAULT_SETTINGS = Object.freeze({
    schema: 1,
    routingMode: "searxng",
    instances: DEFAULT_INSTANCES,
    rotationMode: "per-search",
    rotationIntervalMinutes: 10,
    extraParams: "",
    fallbackEngine: "duckduckgo",
    activeInstance: ""
  });

  function defaultSettings() {
    return {
      schema: 1,
      routingMode: DEFAULT_SETTINGS.routingMode,
      instances: DEFAULT_INSTANCES.slice(),
      rotationMode: DEFAULT_SETTINGS.rotationMode,
      rotationIntervalMinutes: DEFAULT_SETTINGS.rotationIntervalMinutes,
      extraParams: "",
      fallbackEngine: DEFAULT_SETTINGS.fallbackEngine,
      activeInstance: ""
    };
  }

  function defaultRuntime() {
    return {
      health: {},
      activeInstance: "",
      lastSearchInstance: "",
      lastRotationAt: 0
    };
  }

  function defaultConsent() {
    return { version: CONSENT_VERSION, accepted: false, acceptedAt: 0 };
  }

  function normalizeConsent(raw) {
    const source = raw && typeof raw === "object" ? raw : {};
    const accepted = source.accepted === true && source.version === CONSENT_VERSION;
    return {
      version: CONSENT_VERSION,
      accepted,
      acceptedAt: accepted && Number.isFinite(source.acceptedAt)
        ? Math.max(0, source.acceptedAt)
        : 0
    };
  }

  function getBrowserApi() {
    return root.browser || root.chrome || null;
  }

  /*
   * Firefox 140+ ships the built-in data collection consent prompt and
   * exposes a `data_collection` array from permissions.getAll(). On older
   * Firefox versions (the extension supports 109+) the add-on must collect
   * consent itself before transmitting search terms.
   */
  async function hasBuiltInConsent() {
    const api = getBrowserApi();
    if (!api || !api.permissions || typeof api.permissions.getAll !== "function") return false;
    try {
      const all = await api.permissions.getAll();
      return Boolean(all && Object.prototype.hasOwnProperty.call(all, "data_collection"));
    } catch (_error) {
      return false;
    }
  }

  async function loadConsent() {
    const api = getBrowserApi();
    if (!api || !api.storage || !api.storage.local) return defaultConsent();
    try {
      const data = await api.storage.local.get(STORAGE_KEYS.consent);
      return normalizeConsent(data[STORAGE_KEYS.consent]);
    } catch (_error) {
      return defaultConsent();
    }
  }

  async function saveConsent(accepted) {
    const api = getBrowserApi();
    const next = accepted
      ? { version: CONSENT_VERSION, accepted: true, acceptedAt: nowMs() }
      : defaultConsent();
    if (!api || !api.storage || !api.storage.local) return next;

    await api.storage.local.set({ [STORAGE_KEYS.consent]: next });
    return next;
  }

  async function consentSatisfied() {
    if (await hasBuiltInConsent()) return true;
    const consent = await loadConsent();
    return consent.accepted;
  }

  function nowMs() {
    return Date.now();
  }

  function clampInteger(value, min, max, fallback) {
    const number = Number(value);
    if (!Number.isFinite(number)) return fallback;
    return Math.min(max, Math.max(min, Math.round(number)));
  }

  function isLoopbackHost(hostname) {
    const host = String(hostname || "").toLowerCase().replace(/^\[|\]$/g, "");
    return host === "localhost" || host === "127.0.0.1" || host === "::1";
  }

  function normalizeInstance(input) {
    if (typeof input !== "string") {
      return { ok: false, error: "The instance must be a URL string." };
    }

    let value = input.trim();
    if (!value) return { ok: false, error: "The instance URL is empty." };
    if (value.length > 2048) return { ok: false, error: "The instance URL is too long." };

    if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(value)) {
      value = "https://" + value;
    }

    let url;
    try {
      url = new URL(value);
    } catch (_error) {
      return { ok: false, error: "This is not a valid URL." };
    }

    if (url.protocol !== "https:" && !(url.protocol === "http:" && isLoopbackHost(url.hostname))) {
      return { ok: false, error: "Use HTTPS. HTTP is only allowed for localhost." };
    }

    if (!url.hostname) return { ok: false, error: "The instance URL has no hostname." };
    if (url.username || url.password) {
      return { ok: false, error: "Do not include credentials in the instance URL." };
    }

    let path = url.pathname.replace(/\/+$/, "");
    if (path.toLowerCase().endsWith("/search")) {
      path = path.slice(0, -7).replace(/\/+$/, "");
    } else if (path.toLowerCase().endsWith("/healthz")) {
      path = path.slice(0, -8).replace(/\/+$/, "");
    }

    const base = url.origin + (path && path !== "/" ? path : "");
    return { ok: true, value: base };
  }

  function normalizeSettings(raw) {
    const source = raw && typeof raw === "object" ? raw : {};
    const instances = [];

    if (Array.isArray(source.instances)) {
      for (const item of source.instances) {
        const result = normalizeInstance(item);
        if (!result.ok) continue;
        if (instances.some((entry) => entry.toLowerCase() === result.value.toLowerCase())) continue;
        instances.push(result.value);
      }
    }

    if (!instances.length) instances.push(...DEFAULT_INSTANCES);

    let activeInstance = "";
    if (typeof source.activeInstance === "string" && source.activeInstance) {
      const pinned = normalizeInstance(source.activeInstance);
      if (pinned.ok && instances.includes(pinned.value)) activeInstance = pinned.value;
    }

    return {
      schema: 1,
      routingMode: ROUTING_MODES.includes(source.routingMode) ? source.routingMode : "searxng",
      instances,
      rotationMode: ROTATION_MODES.includes(source.rotationMode) ? source.rotationMode : "per-search",
      rotationIntervalMinutes: clampInteger(source.rotationIntervalMinutes, 1, 1440, 10),
      extraParams: typeof source.extraParams === "string" ? source.extraParams.slice(0, 2000) : "",
      fallbackEngine: Object.prototype.hasOwnProperty.call(ENGINES, source.fallbackEngine)
        ? source.fallbackEngine
        : "duckduckgo",
      activeInstance
    };
  }

  function normalizeHealthEntry(entry) {
    const source = entry && typeof entry === "object" ? entry : {};
    const statuses = ["online", "blocked", "down", "timeout", "error", "permission", "unknown"];
    return {
      status: statuses.includes(source.status) ? source.status : "unknown",
      latency: Number.isFinite(source.latency) ? Math.max(0, Math.round(source.latency)) : null,
      httpStatus: Number.isFinite(source.httpStatus) ? Math.round(source.httpStatus) : null,
      checkedAt: Number.isFinite(source.checkedAt) ? Math.max(0, source.checkedAt) : 0,
      error: typeof source.error === "string" ? source.error.slice(0, 300) : "",
      via: typeof source.via === "string" ? source.via.slice(0, 40) : ""
    };
  }

  function normalizeRuntime(raw, settings) {
    const safeSettings = settings ? normalizeSettings(settings) : null;
    const source = raw && typeof raw === "object" ? raw : {};
    const health = {};

    if (source.health && typeof source.health === "object") {
      for (const [key, value] of Object.entries(source.health)) {
        const normalized = normalizeInstance(key);
        if (!normalized.ok) continue;
        if (safeSettings && !safeSettings.instances.includes(normalized.value)) continue;
        health[normalized.value] = normalizeHealthEntry(value);
      }
    }

    const instances = safeSettings ? safeSettings.instances : [];
    const active = typeof source.activeInstance === "string" ? normalizeInstance(source.activeInstance) : null;
    const last = typeof source.lastSearchInstance === "string"
      ? normalizeInstance(source.lastSearchInstance)
      : null;

    return {
      health,
      activeInstance: active && active.ok && (!instances.length || instances.includes(active.value))
        ? active.value
        : "",
      lastSearchInstance: last && last.ok && (!instances.length || instances.includes(last.value))
        ? last.value
        : "",
      lastRotationAt: Number.isFinite(source.lastRotationAt) ? Math.max(0, source.lastRotationAt) : 0
    };
  }

  function parseInstancesText(text) {
    const instances = [];
    const errors = [];
    const seen = new Set();
    const lines = String(text || "").split(/\r?\n/);

    lines.forEach((line, index) => {
      const value = line.trim();
      if (!value || value.startsWith("#")) return;

      const result = normalizeInstance(value);
      if (!result.ok) {
        errors.push({ line: index + 1, value, message: result.error });
        return;
      }

      const key = result.value.toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);
      instances.push(result.value);
    });

    return { instances, errors };
  }

  function parseExtraParams(raw) {
    const source = String(raw || "").trim().replace(/^[?&]+/, "");
    if (!source) return { pairs: [], error: "" };
    if (source.length > 2000) return { pairs: [], error: "The extra parameters are too long." };

    try {
      const parsed = new URLSearchParams(source);
      const pairs = [];
      for (const [key, value] of parsed.entries()) {
        if (!key || key.toLowerCase() === "q") continue;
        pairs.push([key, value]);
      }
      return { pairs, error: "" };
    } catch (_error) {
      return { pairs: [], error: "The extra parameters are not valid." };
    }
  }

  function buildSearxUrl(instance, query, extraParams) {
    const normalized = normalizeInstance(instance);
    if (!normalized.ok) throw new Error(normalized.error);

    const parsed = parseExtraParams(extraParams);
    const parts = ["q=" + encodeURIComponent(String(query == null ? "" : query))];

    for (const [key, value] of parsed.pairs) {
      parts.push(encodeURIComponent(key) + "=" + encodeURIComponent(value));
    }

    return normalized.value + "/search?" + parts.join("&");
  }

  function buildEngineUrl(engineKey, query) {
    const engine = Object.prototype.hasOwnProperty.call(ENGINES, engineKey)
      ? ENGINES[engineKey]
      : ENGINES.duckduckgo;
    return engine.searchBase + encodeURIComponent(String(query == null ? "" : query));
  }

  function engineLabel(engineKey) {
    return Object.prototype.hasOwnProperty.call(ENGINES, engineKey)
      ? ENGINES[engineKey].label
      : ENGINES.duckduckgo.label;
  }

  function displayHost(instance) {
    try {
      return new URL(instance).host;
    } catch (_error) {
      return String(instance || "");
    }
  }

  function permissionPatternForInstance(instance) {
    const normalized = normalizeInstance(instance);
    if (!normalized.ok) return "";
    const url = new URL(normalized.value);
    return url.protocol + "//" + url.hostname + "/*";
  }

  function healthState(entry, now = nowMs()) {
    if (!entry || !entry.status || !entry.checkedAt) {
      return { status: "unknown", rank: 1, stale: true, entry: null, age: null };
    }

    const age = Math.max(0, now - entry.checkedAt);
    if (entry.status === "online" && age > HEALTH_MAX_AGE_MS) {
      return { status: "unknown", rank: 1, stale: true, entry, age };
    }

    let rank = 1;
    if (entry.status === "online") rank = 0;
    else if (entry.status === "blocked") rank = 2;
    else if (["down", "timeout", "error"].includes(entry.status)) rank = 3;

    return { status: entry.status, rank, stale: false, entry, age };
  }

  function healthLabel(entry) {
    if (!entry || entry.status === "unknown") return "Unchecked";
    switch (entry.status) {
      case "online": return "Online";
      case "blocked": return "Rate-limited";
      case "permission": return "Access needed";
      case "timeout": return "Timed out";
      case "error": return "Error";
      case "down": return "Down";
      default: return "Unchecked";
    }
  }

  function healthTone(entry) {
    if (!entry || entry.status === "unknown") return "muted";
    if (entry.status === "online") return "ok";
    if (entry.status === "blocked" || entry.status === "permission") return "warn";
    return "bad";
  }

  function healthDetail(entry) {
    if (!entry) return "";
    if (entry.status === "online") {
      return entry.latency == null ? "Reachable" : entry.latency + " ms";
    }
    if (entry.status === "permission") return "Grant host access to check this instance.";
    if (entry.status === "blocked") {
      return entry.httpStatus ? "HTTP " + entry.httpStatus : "Rate limit or access block";
    }
    if (entry.status === "timeout") return entry.error || "No response within 3 s";
    if (entry.status === "down") {
      return entry.httpStatus ? "HTTP " + entry.httpStatus : (entry.error || "Unreachable");
    }
    if (entry.status === "error") return entry.error || "Request failed";
    return "";
  }

  function healthAge(entry, now = nowMs()) {
    if (!entry || !entry.checkedAt) return "";
    const age = Math.max(0, now - entry.checkedAt);
    if (age < 60000) return "just now";
    if (age < 3600000) return Math.floor(age / 60000) + " min ago";
    if (age < 86400000) return Math.floor(age / 3600000) + " h ago";
    return new Date(entry.checkedAt).toLocaleDateString();
  }

  function makeHealth(status, latency, extra) {
    return Object.assign({
      status,
      latency: Number.isFinite(latency) ? Math.max(0, Math.round(latency)) : null,
      httpStatus: null,
      checkedAt: nowMs(),
      error: "",
      via: ""
    }, extra || {});
  }

  function classifyStatus(status, latency, via) {
    if (status >= 200 && status < 400) {
      return makeHealth("online", latency, { httpStatus: status, via });
    }
    if (status === 405) {
      return makeHealth("online", latency, { httpStatus: status, via });
    }
    if (status === 429) {
      return makeHealth("blocked", latency, { httpStatus: status, via });
    }
    if (status === 401 || status === 403) {
      return makeHealth("blocked", latency, { httpStatus: status, via });
    }
    return makeHealth("down", latency, { httpStatus: status, via });
  }

  function errorHealth(error, latency) {
    const isAbort = Boolean(error) && (
      error.name === "AbortError" || /abort/i.test(String(error.message || ""))
    );
    return makeHealth(isAbort ? "timeout" : "error", latency, {
      error: isAbort ? "Request timed out" : String((error && error.message) || error || "Request failed").slice(0, 300)
    });
  }

  async function probeInstance(instance, options) {
    const opts = options || {};
    const timeoutMs = Number.isFinite(opts.timeoutMs) && opts.timeoutMs > 0
      ? opts.timeoutMs
      : HEALTH_TIMEOUT_MS;
    const doFetch = opts.fetchImpl || (typeof fetch === "function" ? fetch : null);
    const normalized = normalizeInstance(instance);

    if (!normalized.ok) return makeHealth("error", null, { error: normalized.error });
    if (!doFetch) return makeHealth("error", null, { error: "Fetch API is unavailable." });

    const started = nowMs();
    const controller = typeof AbortController === "function" ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
    const signal = controller ? controller.signal : undefined;

    try {
      const response = await doFetch(normalized.value + "/healthz", {
        method: "GET",
        cache: "no-store",
        credentials: "omit",
        redirect: "follow",
        signal,
        headers: { Accept: "text/plain, */*" }
      });

      if (response.status === 404 || response.status === 405) {
        const head = await doFetch(
          normalized.value + "/search?q=" + encodeURIComponent("searxswicht health"),
          {
            method: "HEAD",
            cache: "no-store",
            credentials: "omit",
            redirect: "follow",
            signal,
            headers: { Accept: "text/html, */*" }
          }
        );
        return classifyStatus(head.status, nowMs() - started, "search-head");
      }

      return classifyStatus(response.status, nowMs() - started, "healthz");
    } catch (error) {
      return errorHealth(error, nowMs() - started);
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  async function hasOriginPermission(instance) {
    const pattern = permissionPatternForInstance(instance);
    if (!pattern) return false;
    const api = getBrowserApi();
    if (!api || !api.permissions || typeof api.permissions.contains !== "function") return false;
    try {
      return Boolean(await api.permissions.contains({ origins: [pattern] }));
    } catch (_error) {
      return false;
    }
  }

  async function checkInstance(instance, options) {
    const opts = options || {};
    const normalized = normalizeInstance(instance);
    if (!normalized.ok) return makeHealth("error", null, { error: normalized.error });

    if (opts.requirePermission !== false) {
      const granted = await hasOriginPermission(normalized.value);
      if (!granted) {
        return makeHealth("permission", null, { error: "Host access has not been granted." });
      }
    }

    return probeInstance(normalized.value, opts);
  }

  async function missingPermissions(instances) {
    const missing = [];
    for (const instance of instances || []) {
      if (!(await hasOriginPermission(instance))) {
        const pattern = permissionPatternForInstance(instance);
        if (pattern && !missing.includes(pattern)) missing.push(pattern);
      }
    }
    return missing;
  }

  async function requestOriginPermissions(instances) {
    const origins = [];
    for (const instance of instances || []) {
      const pattern = permissionPatternForInstance(instance);
      if (pattern && !origins.includes(pattern)) origins.push(pattern);
    }

    if (!origins.length) return { granted: true, origins, error: "" };

    const api = getBrowserApi();
    if (!api || !api.permissions || typeof api.permissions.request !== "function") {
      return { granted: false, origins, error: "The permissions API is unavailable." };
    }

    try {
      const granted = await api.permissions.request({ origins });
      return { granted: Boolean(granted), origins, error: "" };
    } catch (error) {
      return {
        granted: false,
        origins,
        error: String((error && error.message) || error || "Permission request failed.").slice(0, 300)
      };
    }
  }

  async function preflightInstance(instance, query, extraParams, timeoutMs) {
    const normalized = normalizeInstance(instance);
    if (!normalized.ok) {
      return { ok: false, skipped: false, status: 0, latency: 0, error: normalized.error };
    }

    const granted = await hasOriginPermission(normalized.value);
    if (!granted) {
      return { ok: true, skipped: true, status: 0, latency: 0, error: "" };
    }

    const doFetch = typeof fetch === "function" ? fetch : null;
    if (!doFetch) {
      return { ok: true, skipped: true, status: 0, latency: 0, error: "" };
    }

    const ms = Number.isFinite(timeoutMs) && timeoutMs > 0 ? timeoutMs : PREFLIGHT_TIMEOUT_MS;
    const controller = typeof AbortController === "function" ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), ms) : null;
    const started = nowMs();

    try {
      const response = await doFetch(buildSearxUrl(normalized.value, query, extraParams), {
        method: "HEAD",
        cache: "no-store",
        credentials: "omit",
        redirect: "follow",
        signal: controller ? controller.signal : undefined,
        headers: { Accept: "text/html, */*" }
      });
      const latency = nowMs() - started;
      const ok = (response.status >= 200 && response.status < 400) || response.status === 405;
      return {
        ok,
        skipped: false,
        status: response.status,
        latency,
        error: ok ? "" : "HTTP " + response.status
      };
    } catch (error) {
      const aborted = Boolean(error) && (
        error.name === "AbortError" || /abort/i.test(String(error.message || ""))
      );
      return {
        ok: false,
        skipped: false,
        status: 0,
        latency: nowMs() - started,
        error: aborted ? "Timed out" : String((error && error.message) || error || "Request failed").slice(0, 300)
      };
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  function rotateFrom(instances, current) {
    if (!instances.length) return [];
    const index = current ? instances.indexOf(current) : -1;
    if (index < 0) return instances.slice();
    return instances.slice(index + 1).concat(instances.slice(0, index + 1));
  }

  function chooseSearchPlan(settings, runtime, now = nowMs(), random = Math.random) {
    const safeSettings = normalizeSettings(settings);
    const safeRuntime = normalizeRuntime(runtime, safeSettings);
    const instances = safeSettings.instances;

    if (!instances.length) {
      return { candidates: [], chosen: "", mode: safeSettings.rotationMode, runtimePatch: {} };
    }

    const annotated = instances.map((instance, index) => {
      const state = healthState(safeRuntime.health[instance], now);
      return { instance, index, rank: state.rank, state };
    });
    const sorted = annotated.slice().sort((a, b) => a.rank - b.rank || a.index - b.index);
    const bestRank = sorted[0].rank;
    const best = sorted.filter((item) => item.rank === bestRank).map((item) => item.instance);
    const fallbackPool = sorted.filter((item) => item.rank <= 2).map((item) => item.instance);
    const pool = best.length ? best : (fallbackPool.length ? fallbackPool : instances);
    const mode = safeSettings.rotationMode;
    const patch = {};
    let chosen = pool[0];

    if (mode === "per-search") {
      const withoutLast = pool.filter((instance) => instance !== safeRuntime.lastSearchInstance);
      const pickFrom = withoutLast.length ? withoutLast : pool;
      const index = Math.min(
        pickFrom.length - 1,
        Math.floor(Math.max(0, Math.min(0.999999, random())) * pickFrom.length)
      );
      chosen = pickFrom[index];
      patch.lastSearchInstance = chosen;
    } else if (mode === "manual") {
      const pinned = safeSettings.activeInstance;
      const pinnedState = pinned ? healthState(safeRuntime.health[pinned], now) : null;
      if (pinned && instances.includes(pinned) && pinnedState && pinnedState.rank <= 1) {
        chosen = pinned;
      } else {
        chosen = best[0] || pool[0];
      }
      patch.activeInstance = chosen;
    } else {
      const intervalMs = safeSettings.rotationIntervalMinutes * 60000;
      const current = safeRuntime.activeInstance;
      const currentState = current ? healthState(safeRuntime.health[current], now) : { rank: 3 };
      const due = !current ||
        !instances.includes(current) ||
        !Number.isFinite(safeRuntime.lastRotationAt) ||
        safeRuntime.lastRotationAt <= 0 ||
        now - safeRuntime.lastRotationAt >= intervalMs ||
        currentState.rank > bestRank;

      if (due) {
        const ring = rotateFrom(instances, current);
        const ringBest = ring.filter((instance) => best.includes(instance));
        chosen = ringBest[0] || best[0] || pool[0];
        patch.activeInstance = chosen;
        patch.lastRotationAt = now;
      } else {
        chosen = current;
        patch.activeInstance = current;
      }
    }

    const ordered = [chosen].concat(
      sorted.map((item) => item.instance).filter((instance) => instance !== chosen)
    );

    return {
      candidates: ordered,
      chosen,
      mode,
      runtimePatch: patch
    };
  }

  function displayInstance(settings, runtime, now = nowMs()) {
    const safeSettings = normalizeSettings(settings);
    const safeRuntime = normalizeRuntime(runtime, safeSettings);
    const instances = safeSettings.instances;
    if (!instances.length) return "";

    if (safeSettings.rotationMode === "manual" && safeSettings.activeInstance) {
      return safeSettings.activeInstance;
    }
    if (safeSettings.rotationMode === "interval" && safeRuntime.activeInstance) {
      return safeRuntime.activeInstance;
    }
    if (safeSettings.rotationMode === "per-search" && safeRuntime.lastSearchInstance) {
      return safeRuntime.lastSearchInstance;
    }

    const sorted = instances.map((instance, index) => ({
      instance,
      index,
      rank: healthState(safeRuntime.health[instance], now).rank
    })).sort((a, b) => a.rank - b.rank || a.index - b.index);

    return sorted[0].instance;
  }

  function getHealthSummary(settings, runtime, now = nowMs()) {
    const safeSettings = normalizeSettings(settings);
    const safeRuntime = normalizeRuntime(runtime, safeSettings);
    let online = 0;
    let checked = 0;
    let blocked = 0;
    let down = 0;
    let permission = 0;

    for (const instance of safeSettings.instances) {
      const entry = safeRuntime.health[instance];
      if (entry && entry.checkedAt) checked += 1;
      const state = healthState(entry, now);
      if (state.status === "online") online += 1;
      else if (state.status === "blocked") blocked += 1;
      else if (state.rank === 3) down += 1;
      else if (state.status === "permission") permission += 1;
    }

    return { online, checked, blocked, down, permission, total: safeSettings.instances.length };
  }

  function rotationShortLabel(settings) {
    const safe = normalizeSettings(settings);
    if (safe.rotationMode === "interval") return "Every " + safe.rotationIntervalMinutes + " min";
    if (safe.rotationMode === "manual") return "Manual pin";
    return "Per search";
  }

  function rotationDescription(settings) {
    const safe = normalizeSettings(settings);
    if (safe.rotationMode === "interval") {
      return "The active instance rotates every " + safe.rotationIntervalMinutes + " minutes.";
    }
    if (safe.rotationMode === "manual") {
      return "The pinned instance is preferred. If it is down, the next healthy instance is used.";
    }
    return "A random healthy instance is chosen for every search.";
  }

  async function loadSettings() {
    const api = getBrowserApi();
    if (!api || !api.storage || !api.storage.local) return defaultSettings();
    try {
      const data = await api.storage.local.get(STORAGE_KEYS.settings);
      return normalizeSettings(data[STORAGE_KEYS.settings]);
    } catch (_error) {
      return defaultSettings();
    }
  }

  async function saveSettings(settings) {
    const api = getBrowserApi();
    const normalized = normalizeSettings(settings);
    if (!api || !api.storage || !api.storage.local) return normalized;
    await api.storage.local.set({ [STORAGE_KEYS.settings]: normalized });
    return normalized;
  }

  async function loadRuntime(settings) {
    const safeSettings = settings ? normalizeSettings(settings) : await loadSettings();
    const api = getBrowserApi();
    if (!api || !api.storage || !api.storage.local) return defaultRuntime();
    try {
      const data = await api.storage.local.get(STORAGE_KEYS.runtime);
      return normalizeRuntime(data[STORAGE_KEYS.runtime], safeSettings);
    } catch (_error) {
      return defaultRuntime();
    }
  }

  async function saveRuntime(runtime, settings) {
    const safeSettings = settings ? normalizeSettings(settings) : await loadSettings();
    const normalized = normalizeRuntime(runtime, safeSettings);
    const api = getBrowserApi();
    if (!api || !api.storage || !api.storage.local) return normalized;
    await api.storage.local.set({ [STORAGE_KEYS.runtime]: normalized });
    return normalized;
  }

  async function loadState() {
    const settings = await loadSettings();
    const runtime = await loadRuntime(settings);
    return { settings, runtime };
  }

  async function patchRuntime(patch, settings) {
    const safeSettings = settings ? normalizeSettings(settings) : await loadSettings();
    const runtime = await loadRuntime(safeSettings);
    const next = normalizeRuntime(Object.assign({}, runtime, patch, {
      health: patch && patch.health
        ? Object.assign({}, runtime.health, patch.health)
        : runtime.health
    }), safeSettings);
    return saveRuntime(next, safeSettings);
  }

  async function persistHealth(results) {
    const settings = await loadSettings();
    const runtime = await loadRuntime(settings);
    const health = Object.assign({}, runtime.health);

    for (const [instance, result] of Object.entries(results || {})) {
      const normalized = normalizeInstance(instance);
      if (!normalized.ok || !settings.instances.includes(normalized.value)) continue;
      health[normalized.value] = normalizeHealthEntry(result);
    }

    return saveRuntime(Object.assign({}, runtime, { health }), settings);
  }

  const api = {
    VERSION,
    CONSENT_VERSION,
    STORAGE_KEYS,
    ROUTING_MODES,
    ROTATION_MODES,
    HEALTH_MAX_AGE_MS,
    HEALTH_TIMEOUT_MS,
    PREFLIGHT_TIMEOUT_MS,
    DEFAULT_INSTANCES,
    ENGINES,
    ENGINE_ORDER,
    DEFAULT_SETTINGS,
    defaultSettings,
    defaultRuntime,
    defaultConsent,
    normalizeConsent,
    getBrowserApi,
    hasBuiltInConsent,
    loadConsent,
    saveConsent,
    consentSatisfied,
    clampInteger,
    normalizeInstance,
    normalizeSettings,
    normalizeRuntime,
    normalizeHealthEntry,
    parseInstancesText,
    parseExtraParams,
    buildSearxUrl,
    buildEngineUrl,
    engineLabel,
    displayHost,
    permissionPatternForInstance,
    healthState,
    healthLabel,
    healthTone,
    healthDetail,
    healthAge,
    makeHealth,
    classifyStatus,
    probeInstance,
    hasOriginPermission,
    checkInstance,
    missingPermissions,
    requestOriginPermissions,
    preflightInstance,
    rotateFrom,
    chooseSearchPlan,
    displayInstance,
    getHealthSummary,
    rotationShortLabel,
    rotationDescription,
    loadSettings,
    saveSettings,
    loadRuntime,
    saveRuntime,
    loadState,
    patchRuntime,
    persistHealth
  };

  root.SearXSwicht = api;
  if (typeof module === "object" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);

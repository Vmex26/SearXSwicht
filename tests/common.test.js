"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const PS = require("../shared/common.js");

test("normalizeInstance accepts bare hosts, paths and loopback HTTP", () => {
  assert.deepEqual(PS.normalizeInstance("searx.be"), { ok: true, value: "https://searx.be" });
  assert.deepEqual(
    PS.normalizeInstance("https://searx.be/search?q=test#results"),
    { ok: true, value: "https://searx.be" }
  );
  assert.deepEqual(
    PS.normalizeInstance("https://example.com/searxng/"),
    { ok: true, value: "https://example.com/searxng" }
  );
  assert.deepEqual(
    PS.normalizeInstance("https://example.com/searxng/search"),
    { ok: true, value: "https://example.com/searxng" }
  );
  assert.deepEqual(
    PS.normalizeInstance("http://localhost:8080/"),
    { ok: true, value: "http://localhost:8080" }
  );
  assert.deepEqual(
    PS.normalizeInstance("http://127.0.0.1:8888/searxng"),
    { ok: true, value: "http://127.0.0.1:8888/searxng" }
  );
});

test("normalizeInstance rejects unsafe or malformed URLs", () => {
  assert.equal(PS.normalizeInstance("http://example.com").ok, false);
  assert.equal(PS.normalizeInstance("ftp://example.com").ok, false);
  assert.equal(PS.normalizeInstance("https://user:pass@example.com").ok, false);
  assert.equal(PS.normalizeInstance("https://").ok, false);
  assert.equal(PS.normalizeInstance("").ok, false);
  assert.equal(PS.normalizeInstance("not a url with spaces").ok, false);
  assert.equal(PS.normalizeInstance(42).ok, false);
});

test("parseInstancesText trims comments, deduplicates and reports bad lines", () => {
  const parsed = PS.parseInstancesText([
    "# primary pool",
    "searx.be",
    "https://searx.be/",
    "http://localhost:8080/searxng",
    "http://example.com",
    "https://user:pass@example.com"
  ].join("\n"));

  assert.deepEqual(parsed.instances, [
    "https://searx.be",
    "http://localhost:8080/searxng"
  ]);
  assert.equal(parsed.errors.length, 2);
  assert.equal(parsed.errors[0].line, 5);
  assert.equal(parsed.errors[1].line, 6);
});

test("buildSearxUrl encodes q and merges extra parameters", () => {
  assert.equal(
    PS.buildSearxUrl("https://searx.be", "hello world & more", "?language=auto&safesearch=1"),
    "https://searx.be/search?q=hello%20world%20%26%20more&language=auto&safesearch=1"
  );
  assert.equal(
    PS.buildSearxUrl("https://searx.be/", "a+b", "&x=1&x=2"),
    "https://searx.be/search?q=a%2Bb&x=1&x=2"
  );
  assert.equal(
    PS.buildSearxUrl("https://searx.be", "safe", "?q=override&category=general"),
    "https://searx.be/search?q=safe&category=general"
  );
  assert.equal(
    PS.buildSearxUrl("https://searx.be", "üñî", ""),
    "https://searx.be/search?q=%C3%BC%C3%B1%C3%AE"
  );
});

test("parseExtraParams strips one or more leading separators", () => {
  assert.deepEqual(PS.parseExtraParams("?language=auto&safesearch=1").pairs, [
    ["language", "auto"],
    ["safesearch", "1"]
  ]);
  assert.deepEqual(PS.parseExtraParams("&&x=1").pairs, [["x", "1"]]);
  assert.deepEqual(PS.parseExtraParams("?q=ignored").pairs, []);
  assert.equal(PS.parseExtraParams("").error, "");
});

test("all alternative engines build HTTPS URLs with encoded queries", () => {
  assert.equal(PS.ENGINE_ORDER.length, 7);
  for (const key of PS.ENGINE_ORDER) {
    assert.ok(PS.ENGINES[key].label);
    const url = PS.buildEngineUrl(key, "a b&c");
    assert.match(url, /^https:\/\//);
    assert.ok(url.endsWith("a%20b%26c"), url);
  }
  assert.equal(PS.buildEngineUrl("unknown", "query"), PS.buildEngineUrl("duckduckgo", "query"));
  assert.equal(PS.engineLabel("metager"), "MetaGer");
});

test("normalizeSettings repairs values and keeps a usable pool", () => {
  const settings = PS.normalizeSettings({
    routingMode: "alternative",
    instances: ["searx.be", "http://example.com", "https://searx.be"],
    rotationMode: "interval",
    rotationIntervalMinutes: 99999,
    fallbackEngine: "not-real",
    activeInstance: "https://searx.be/",
    extraParams: "x=1"
  });

  assert.equal(settings.routingMode, "alternative");
  assert.deepEqual(settings.instances, ["https://searx.be"]);
  assert.equal(settings.rotationMode, "interval");
  assert.equal(settings.rotationIntervalMinutes, 1440);
  assert.equal(settings.fallbackEngine, "duckduckgo");
  assert.equal(settings.activeInstance, "https://searx.be");
  assert.equal(settings.extraParams, "x=1");

  const fallback = PS.normalizeSettings({ instances: [] });
  assert.equal(fallback.instances.length, PS.DEFAULT_INSTANCES.length);
  assert.equal(fallback.rotationMode, "per-search");
  assert.equal(fallback.rotationIntervalMinutes, 10);
});

test("health classification and stale entries", () => {
  const now = Date.now();
  assert.equal(PS.classifyStatus(200, 20, "healthz").status, "online");
  assert.equal(PS.classifyStatus(405, 20, "search-head").status, "online");
  assert.equal(PS.classifyStatus(429, 20, "healthz").status, "blocked");
  assert.equal(PS.classifyStatus(403, 20, "healthz").status, "blocked");
  assert.equal(PS.classifyStatus(503, 20, "healthz").status, "down");

  const online = PS.healthState({ status: "online", checkedAt: now }, now);
  assert.equal(online.rank, 0);
  const stale = PS.healthState({ status: "online", checkedAt: now - PS.HEALTH_MAX_AGE_MS - 1 }, now);
  assert.equal(stale.status, "unknown");
  assert.equal(stale.rank, 1);
  assert.equal(PS.healthState({ status: "down", checkedAt: now }, now).rank, 3);
  assert.equal(PS.healthState(null, now).rank, 1);

  assert.equal(PS.healthLabel({ status: "permission" }), "Access needed");
  assert.equal(PS.healthTone({ status: "online" }), "ok");
  assert.equal(PS.healthTone({ status: "down" }), "bad");
  assert.equal(PS.healthTone(null), "muted");
});

test("permission patterns use protocol, hostname and wildcard path", () => {
  assert.equal(PS.permissionPatternForInstance("https://searx.be/searxng"), "https://searx.be/*");
  assert.equal(PS.permissionPatternForInstance("http://localhost:8080"), "http://localhost/*");
  assert.equal(PS.permissionPatternForInstance("http://example.com"), "");
});

test("getHealthSummary counts current instances", () => {
  const settings = PS.normalizeSettings({ instances: ["https://a.example", "https://b.example"] });
  const now = Date.now();
  const runtime = PS.normalizeRuntime({
    health: {
      "https://a.example": { status: "online", latency: 12, checkedAt: now },
      "https://b.example": { status: "down", httpStatus: 503, checkedAt: now }
    }
  }, settings);

  const summary = PS.getHealthSummary(settings, runtime, now);
  assert.deepEqual(summary, {
    online: 1,
    checked: 2,
    blocked: 0,
    down: 1,
    permission: 0,
    total: 2
  });
});

test("per-search rotation prefers healthy instances and avoids immediate repeats", () => {
  const settings = PS.normalizeSettings({
    instances: ["https://a.example", "https://b.example"],
    rotationMode: "per-search"
  });
  const now = Date.now();

  const allUnknown = PS.chooseSearchPlan(settings, PS.defaultRuntime(), now, () => 0);
  assert.equal(allUnknown.chosen, "https://a.example");
  assert.equal(allUnknown.runtimePatch.lastSearchInstance, "https://a.example");

  const runtime = PS.normalizeRuntime({
    health: {
      "https://a.example": { status: "online", checkedAt: now },
      "https://b.example": { status: "down", checkedAt: now }
    },
    lastSearchInstance: "https://b.example"
  }, settings);
  assert.equal(PS.chooseSearchPlan(settings, runtime, now, () => 0).chosen, "https://a.example");

  const bothOnline = PS.normalizeRuntime({
    health: {
      "https://a.example": { status: "online", checkedAt: now },
      "https://b.example": { status: "online", checkedAt: now }
    },
    lastSearchInstance: "https://a.example"
  }, settings);
  assert.equal(PS.chooseSearchPlan(settings, bothOnline, now, () => 0).chosen, "https://b.example");
});

test("interval rotation respects the timer and healthy pool", () => {
  const settings = PS.normalizeSettings({
    instances: ["https://a.example", "https://b.example"],
    rotationMode: "interval",
    rotationIntervalMinutes: 10
  });
  const now = Date.now();
  const health = {
    "https://a.example": { status: "online", checkedAt: now },
    "https://b.example": { status: "online", checkedAt: now }
  };

  const fresh = PS.normalizeRuntime({
    health,
    activeInstance: "https://a.example",
    lastRotationAt: now
  }, settings);
  assert.equal(PS.chooseSearchPlan(settings, fresh, now, () => 0).chosen, "https://a.example");

  const due = PS.normalizeRuntime({
    health,
    activeInstance: "https://a.example",
    lastRotationAt: now - 11 * 60000
  }, settings);
  const plan = PS.chooseSearchPlan(settings, due, now, () => 0);
  assert.equal(plan.chosen, "https://b.example");
  assert.equal(plan.runtimePatch.activeInstance, "https://b.example");
  assert.equal(plan.runtimePatch.lastRotationAt, now);
});

test("manual rotation pins a healthy instance and falls back when it is down", () => {
  const settings = PS.normalizeSettings({
    instances: ["https://a.example", "https://b.example"],
    rotationMode: "manual",
    activeInstance: "https://b.example"
  });
  const now = Date.now();

  const healthy = PS.normalizeRuntime({
    health: {
      "https://a.example": { status: "online", checkedAt: now },
      "https://b.example": { status: "online", checkedAt: now }
    }
  }, settings);
  assert.equal(PS.chooseSearchPlan(settings, healthy, now, () => 0).chosen, "https://b.example");

  const pinnedDown = PS.normalizeRuntime({
    health: {
      "https://a.example": { status: "online", checkedAt: now },
      "https://b.example": { status: "down", checkedAt: now }
    }
  }, settings);
  assert.equal(PS.chooseSearchPlan(settings, pinnedDown, now, () => 0).chosen, "https://a.example");
});

test("chooseSearchPlan returns every instance once with the chosen first", () => {
  const settings = PS.normalizeSettings({
    instances: ["https://a.example", "https://b.example", "https://c.example"],
    rotationMode: "per-search"
  });
  const plan = PS.chooseSearchPlan(settings, PS.defaultRuntime(), Date.now(), () => 0.5);
  assert.equal(plan.candidates[0], plan.chosen);
  assert.deepEqual(
    plan.candidates.slice().sort(),
    ["https://a.example", "https://b.example", "https://c.example"]
  );
  assert.equal(new Set(plan.candidates).size, 3);
});

test("probeInstance reports online, blocked, down, fallback HEAD and errors", async () => {
  const online = await PS.probeInstance("https://searx.be", {
    fetchImpl: async () => ({ status: 200 }),
    timeoutMs: 100
  });
  assert.equal(online.status, "online");
  assert.equal(online.httpStatus, 200);

  const blocked = await PS.probeInstance("https://searx.be", {
    fetchImpl: async () => ({ status: 429 }),
    timeoutMs: 100
  });
  assert.equal(blocked.status, "blocked");
  assert.equal(blocked.httpStatus, 429);

  const down = await PS.probeInstance("https://searx.be", {
    fetchImpl: async () => ({ status: 503 }),
    timeoutMs: 100
  });
  assert.equal(down.status, "down");

  const fallback = await PS.probeInstance("https://searx.be", {
    fetchImpl: async (_url, options) => ({ status: options.method === "HEAD" ? 200 : 404 }),
    timeoutMs: 100
  });
  assert.equal(fallback.status, "online");
  assert.equal(fallback.via, "search-head");

  const error = await PS.probeInstance("https://searx.be", {
    fetchImpl: async () => { throw new Error("network down"); },
    timeoutMs: 100
  });
  assert.equal(error.status, "error");
  assert.match(error.error, /network down/);

  const timeout = await PS.probeInstance("https://searx.be", {
    fetchImpl: async () => { throw Object.assign(new Error("aborted"), { name: "AbortError" }); },
    timeoutMs: 100
  });
  assert.equal(timeout.status, "timeout");
});

test("permissions gate health checks and preflight", async () => {
  const originalBrowser = globalThis.browser;
  const originalFetch = globalThis.fetch;
  let requested = [];

  globalThis.browser = {
    permissions: {
      contains: async ({ origins }) => origins[0] === "https://searx.be/*",
      request: async ({ origins }) => {
        requested = origins;
        return true;
      }
    }
  };
  globalThis.fetch = async () => ({ status: 200 });

  try {
    assert.equal(await PS.hasOriginPermission("https://searx.be/searxng"), true);
    assert.equal(await PS.hasOriginPermission("https://example.com"), false);

    const permitted = await PS.checkInstance("https://searx.be", { timeoutMs: 100 });
    assert.equal(permitted.status, "online");

    const blockedByPermission = await PS.checkInstance("https://example.com", { timeoutMs: 100 });
    assert.equal(blockedByPermission.status, "permission");

    const skipped = await PS.preflightInstance("https://example.com", "query", "", 100);
    assert.deepEqual(skipped, { ok: true, skipped: true, status: 0, latency: 0, error: "" });

    const preflight = await PS.preflightInstance("https://searx.be", "query", "", 100);
    assert.equal(preflight.ok, true);
    assert.equal(preflight.skipped, false);

    const result = await PS.requestOriginPermissions(["https://searx.be", "https://example.com"]);
    assert.equal(result.granted, true);
    assert.deepEqual(requested, ["https://searx.be/*", "https://example.com/*"]);
  } finally {
    globalThis.browser = originalBrowser;
    globalThis.fetch = originalFetch;
  }
});

test("preflight rejects rate limits and server errors", async () => {
  const originalBrowser = globalThis.browser;
  const originalFetch = globalThis.fetch;

  globalThis.browser = {
    permissions: {
      contains: async () => true,
      request: async () => true
    }
  };

  try {
    globalThis.fetch = async () => ({ status: 429 });
    const blocked = await PS.preflightInstance("https://searx.be", "query", "", 100);
    assert.equal(blocked.ok, false);
    assert.equal(blocked.status, 429);

    globalThis.fetch = async () => ({ status: 501 });
    const failed = await PS.preflightInstance("https://searx.be", "query", "", 100);
    assert.equal(failed.ok, false);
    assert.equal(failed.status, 501);

    globalThis.fetch = async () => { throw new Error("refused"); };
    const error = await PS.preflightInstance("https://searx.be", "query", "", 100);
    assert.equal(error.ok, false);
    assert.match(error.error, /refused/);
  } finally {
    globalThis.browser = originalBrowser;
    globalThis.fetch = originalFetch;
  }
});

test("rotateFrom wraps around the pool", () => {
  const list = ["a", "b", "c"];
  assert.deepEqual(PS.rotateFrom(list, "b"), ["c", "a", "b"]);
  assert.deepEqual(PS.rotateFrom(list, "c"), ["a", "b", "c"]);
  assert.deepEqual(PS.rotateFrom(list, ""), ["a", "b", "c"]);
});

test("consent is versioned and required until accepted on older Firefox", async () => {
  const originalBrowser = globalThis.browser;
  const store = {};
  let builtIn = false;

  globalThis.browser = {
    storage: {
      local: {
        get: async (key) => ({ [key]: store[key] }),
        set: async (values) => { Object.assign(store, values); }
      }
    },
    permissions: {
      getAll: async () => (
        builtIn
          ? { permissions: [], origins: [], data_collection: [] }
          : { permissions: [], origins: [] }
      )
    }
  };

  try {
    assert.equal((await PS.loadConsent()).accepted, false);
    assert.equal(await PS.consentSatisfied(), false);
    assert.equal(PS.normalizeConsent({ accepted: true, version: 999 }).accepted, false);

    const saved = await PS.saveConsent(true);
    assert.equal(saved.accepted, true);
    assert.ok(saved.acceptedAt > 0);
    assert.equal(await PS.consentSatisfied(), true);

    const withdrawn = await PS.saveConsent(false);
    assert.equal(withdrawn.accepted, false);
    assert.equal(await PS.consentSatisfied(), false);

    builtIn = true;
    assert.equal(await PS.hasBuiltInConsent(), true);
    assert.equal(await PS.consentSatisfied(), true);
  } finally {
    globalThis.browser = originalBrowser;
  }
});

/*
 * PrivSearch Router - background service script.
 *
 * Firefox does not allow chrome_settings_overrides.search_provider.search_url
 * to point at a moz-extension:// page. The search provider therefore points at
 * https://privsearch.invalid/ (a reserved, never-resolving TLD). The blocking
 * webRequest listener below intercepts only that host and forwards the query
 * to the bundled redirect page. The sentinel host is never contacted.
 */
"use strict";

const PS = globalThis.PrivSearch;
const api = globalThis.browser || globalThis.chrome;

if (typeof self !== "undefined" && typeof self.addEventListener === "function") {
  self.addEventListener("unhandledrejection", (event) => {
    console.error("[PrivSearch Router] Unhandled rejection.", event.reason);
  });
  self.addEventListener("error", (event) => {
    console.error("[PrivSearch Router] Uncaught error.", event.error || event.message);
  });
}

const SENTINEL_ORIGIN = "https://privsearch.invalid";
const HEALTH_ALARM = "privsearch-health";
const ROTATION_ALARM = "privsearch-rotation";
const HEALTH_PERIOD_MINUTES = 15;

let healthRun = null;
let healthWriteQueue = Promise.resolve();
let bootstrapPromise = null;

if (api && api.webRequest && api.webRequest.onBeforeRequest) {
  api.webRequest.onBeforeRequest.addListener(
    (details) => {
      if (details.type !== "main_frame") return {};

      let url;
      try {
        url = new URL(details.url);
      } catch (_error) {
        return {};
      }

      if (url.origin !== SENTINEL_ORIGIN) return {};

      const query = url.searchParams.get("q") || "";
      const redirectUrl = api.runtime.getURL("redirect/redirect.html") +
        "?q=" + encodeURIComponent(query);
      return { redirectUrl };
    },
    {
      urls: [SENTINEL_ORIGIN + "/*"],
      types: ["main_frame"]
    },
    ["blocking"]
  );
}

function logError(context, error) {
  console.error("[PrivSearch Router] " + context, error);
}

function sendToExtensionPages(message) {
  if (!api || !api.runtime || typeof api.runtime.sendMessage !== "function") return;
  try {
    const result = api.runtime.sendMessage(message);
    if (result && typeof result.catch === "function") result.catch(() => {});
  } catch (_error) {
    // No extension page is open; this is expected.
  }
}

async function scheduleAlarms(settings) {
  if (!api || !api.alarms) return;
  const safeSettings = PS.normalizeSettings(settings);

  await api.alarms.create(HEALTH_ALARM, {
    periodInMinutes: HEALTH_PERIOD_MINUTES,
    delayInMinutes: HEALTH_PERIOD_MINUTES
  });

  if (safeSettings.rotationMode === "interval") {
    const period = Math.max(1, safeSettings.rotationIntervalMinutes);
    await api.alarms.create(ROTATION_ALARM, {
      periodInMinutes: period,
      delayInMinutes: period
    });
  } else {
    await api.alarms.clear(ROTATION_ALARM);
  }
}

function recordHealthResults(results) {
  const task = healthWriteQueue.then(async () => {
    const settings = await PS.loadSettings();
    const runtime = await PS.loadRuntime(settings);
    const health = Object.assign({}, runtime.health);

    for (const [instance, result] of Object.entries(results || {})) {
      const normalized = PS.normalizeInstance(instance);
      if (!normalized.ok || !settings.instances.includes(normalized.value)) continue;
      health[normalized.value] = PS.normalizeHealthEntry(result);
    }

    const next = PS.normalizeRuntime(Object.assign({}, runtime, { health }), settings);
    return PS.saveRuntime(next, settings);
  });

  healthWriteQueue = task.catch(() => {});
  return task;
}

function runHealthChecks(settingsOverride) {
  if (healthRun) return healthRun;

  healthRun = (async () => {
    const settings = settingsOverride
      ? PS.normalizeSettings(settingsOverride)
      : await PS.loadSettings();
    const results = {};

    await Promise.all(settings.instances.map(async (instance) => {
      try {
        results[instance] = await PS.checkInstance(instance, {
          timeoutMs: PS.HEALTH_TIMEOUT_MS
        });
      } catch (error) {
        results[instance] = PS.makeHealth("error", null, {
          error: String((error && error.message) || error || "Health check failed.").slice(0, 300)
        });
      }
    }));

    const runtime = await recordHealthResults(results);
    sendToExtensionPages({ type: "health:updated", results, runtime });
    return results;
  })().finally(() => {
    healthRun = null;
  });

  return healthRun;
}

async function advanceRotation() {
  const settings = await PS.loadSettings();
  const runtime = await PS.loadRuntime(settings);

  if (settings.rotationMode !== "interval") {
    return { advanced: false, chosen: "", runtime };
  }

  const plan = PS.chooseSearchPlan(
    settings,
    Object.assign({}, runtime, { lastRotationAt: 0 }),
    Date.now(),
    Math.random
  );
  const next = await PS.saveRuntime(
    Object.assign({}, runtime, plan.runtimePatch),
    settings
  );

  sendToExtensionPages({ type: "rotation:updated", runtime: next, chosen: plan.chosen });
  return { advanced: true, chosen: plan.chosen, runtime: next };
}

async function openConsentIfNeeded() {
  try {
    if (await PS.hasBuiltInConsent()) return;
    const consent = await PS.loadConsent();
    if (consent.accepted) return;
    if (!api || !api.tabs || typeof api.tabs.create !== "function") return;

    await api.tabs.create({
      url: api.runtime.getURL("onboarding/consent.html?from=install")
    });
  } catch (error) {
    logError("Could not open the consent page.", error);
  }
}

async function bootstrap() {
  if (!PS) {
    console.error("[PrivSearch Router] shared/common.js failed to load.");
    return;
  }
  if (bootstrapPromise) return bootstrapPromise;

  bootstrapPromise = (async () => {
    const state = await PS.loadState();
    await PS.saveSettings(state.settings);
    await PS.saveRuntime(state.runtime, state.settings);
    await scheduleAlarms(state.settings);

    // Do not contact any instance before data-transmission consent exists.
    if (await PS.consentSatisfied()) {
      await runHealthChecks(state.settings);
    }
  })().catch((error) => {
    logError("Initialisation failed.", error);
  }).finally(() => {
    bootstrapPromise = null;
  });

  return bootstrapPromise;
}

if (api) {
  api.runtime.onInstalled.addListener((details) => {
    void bootstrap();
    if (!details || details.reason === "install") {
      void openConsentIfNeeded();
    }
  });

  api.runtime.onStartup.addListener(() => {
    void bootstrap();
  });

  api.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name === HEALTH_ALARM) {
      void (async () => {
        if (await PS.consentSatisfied()) await runHealthChecks();
      })().catch((error) => logError("Health alarm failed.", error));
    } else if (alarm.name === ROTATION_ALARM) {
      void advanceRotation().catch((error) => logError("Rotation alarm failed.", error));
    }
  });

  api.storage.onChanged.addListener((changes, areaName) => {
    if (areaName !== "local") return;
    const change = changes[PS.STORAGE_KEYS.settings];
    if (!change) return;

    const settings = PS.normalizeSettings(change.newValue);
    void scheduleAlarms(settings).catch((error) => logError("Could not schedule alarms.", error));

    const previous = change.oldValue && Array.isArray(change.oldValue.instances)
      ? change.oldValue.instances.join("\n")
      : "";
    const current = settings.instances.join("\n");
    if (previous !== current) {
      void (async () => {
        if (await PS.consentSatisfied()) await runHealthChecks(settings);
      })().catch((error) => logError("Instance health refresh failed.", error));
    }
  });

  if (api.permissions && api.permissions.onAdded) {
    api.permissions.onAdded.addListener(() => {
      void (async () => {
        if (await PS.consentSatisfied()) await runHealthChecks();
      })().catch((error) => logError("Health refresh after permission grant failed.", error));
    });
  }

  if (api.permissions && api.permissions.onRemoved) {
    api.permissions.onRemoved.addListener(() => {
      void (async () => {
        if (await PS.consentSatisfied()) await runHealthChecks();
      })().catch((error) => logError("Health refresh after permission removal failed.", error));
    });
  }

  api.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (!message || typeof message !== "object") return false;

    if (message.type === "health:check") {
      runHealthChecks()
        .then((results) => sendResponse({ ok: true, results }))
        .catch((error) => sendResponse({ ok: false, error: String(error) }));
      return true;
    }

    if (message.type === "health:record") {
      recordHealthResults(message.results)
        .then((runtime) => sendResponse({ ok: true, runtime }))
        .catch((error) => sendResponse({ ok: false, error: String(error) }));
      return true;
    }

    if (message.type === "rotation:advance") {
      advanceRotation()
        .then((result) => sendResponse(Object.assign({ ok: true }, result)))
        .catch((error) => sendResponse({ ok: false, error: String(error) }));
      return true;
    }

    if (message.type === "state:get") {
      PS.loadState()
        .then((state) => sendResponse({ ok: true, state }))
        .catch((error) => sendResponse({ ok: false, error: String(error) }));
      return true;
    }

    return false;
  });
}

void bootstrap();

"use strict";

const PS = globalThis.PrivSearch;
const api = globalThis.browser || globalThis.chrome;

const els = {
  saveDot: document.getElementById("saveDot"),
  modeSearxng: document.getElementById("modeSearxng"),
  modeAlternative: document.getElementById("modeAlternative"),
  searxCard: document.getElementById("searxCard"),
  altCard: document.getElementById("altCard"),
  instanceCount: document.getElementById("instanceCount"),
  rotationMode: document.getElementById("rotationMode"),
  healthSummary: document.getElementById("healthSummary"),
  activeDot: document.getElementById("activeDot"),
  activeInstance: document.getElementById("activeInstance"),
  routeHint: document.getElementById("routeHint"),
  engineSelect: document.getElementById("engineSelect"),
  altTitle: document.getElementById("altTitle"),
  altBadge: document.getElementById("altBadge"),
  engineHint: document.getElementById("engineHint"),
  openOptions: document.getElementById("openOptions"),
  openOptionsLink: document.getElementById("openOptionsLink"),
  version: document.getElementById("version")
};

let settings = PS.defaultSettings();
let runtime = PS.defaultRuntime();
let refreshToken = 0;
let saveFlashTimer = null;

function populateEngines() {
  const fragment = document.createDocumentFragment();
  for (const key of PS.ENGINE_ORDER) {
    const option = document.createElement("option");
    option.value = key;
    option.textContent = PS.ENGINES[key].label;
    fragment.appendChild(option);
  }
  els.engineSelect.replaceChildren(fragment);
}

function flashSaved() {
  clearTimeout(saveFlashTimer);
  els.saveDot.classList.remove("is-error");
  els.saveDot.classList.add("is-visible");
  els.saveDot.title = "Settings saved";
  els.saveDot.setAttribute("aria-label", "Settings saved");
  saveFlashTimer = setTimeout(() => {
    els.saveDot.classList.remove("is-visible");
  }, 1500);
}

function flashError() {
  clearTimeout(saveFlashTimer);
  els.saveDot.classList.add("is-visible", "is-error");
  els.saveDot.title = "Could not save settings";
  els.saveDot.setAttribute("aria-label", "Could not save settings");
  saveFlashTimer = setTimeout(() => {
    els.saveDot.classList.remove("is-visible", "is-error");
  }, 3200);
}

function render() {
  const isSearx = settings.routingMode === "searxng";

  els.modeSearxng.setAttribute("aria-pressed", String(isSearx));
  els.modeAlternative.setAttribute("aria-pressed", String(!isSearx));
  els.searxCard.classList.toggle("is-active", isSearx);
  els.searxCard.classList.toggle("is-inactive", !isSearx);
  els.altCard.classList.toggle("is-active", !isSearx);
  els.altCard.classList.toggle("is-inactive", isSearx);

  els.instanceCount.textContent = String(settings.instances.length);
  els.rotationMode.textContent = PS.rotationShortLabel(settings);
  els.rotationMode.title = PS.rotationDescription(settings);
  els.routeHint.textContent = PS.rotationDescription(settings);

  const summary = PS.getHealthSummary(settings, runtime);
  let healthText = "Unchecked";
  if (!summary.total) healthText = "No instances";
  else if (!summary.checked) healthText = "Not checked";
  else healthText = summary.online + "/" + summary.total + " online";
  els.healthSummary.textContent = healthText;
  els.healthSummary.title = summary.checked
    ? [
        summary.online + " online",
        summary.blocked ? summary.blocked + " rate-limited" : "",
        summary.down ? summary.down + " down" : "",
        summary.permission ? summary.permission + " need access" : ""
      ].filter(Boolean).join(" · ")
    : "Run a health check in settings.";

  const active = PS.displayInstance(settings, runtime);
  if (active) {
    els.activeInstance.textContent = PS.displayHost(active);
    els.activeInstance.title = active;
    const entry = runtime.health[active];
    els.activeDot.className = "status-dot " + PS.healthTone(entry);
    els.activeDot.title = PS.healthLabel(entry);
  } else {
    els.activeInstance.textContent = "No instance selected";
    els.activeInstance.title = "";
    els.activeDot.className = "status-dot muted";
    els.activeDot.title = "Unchecked";
  }

  if (PS.ENGINES[settings.fallbackEngine]) {
    els.engineSelect.value = settings.fallbackEngine;
  }

  els.altTitle.textContent = isSearx ? "Fallback" : "Primary";
  els.altBadge.textContent = isSearx ? "On failure" : "Direct";
  els.altBadge.classList.toggle("is-active", !isSearx);
  els.engineHint.textContent = isSearx
    ? "Used only when every SearXNG instance fails."
    : "Address-bar searches go directly to this engine.";

  els.version.textContent = "v" + PS.VERSION;
}

async function refresh() {
  const token = ++refreshToken;
  try {
    const state = await PS.loadState();
    if (token !== refreshToken) return;
    settings = state.settings;
    runtime = state.runtime;
    render();
  } catch (_error) {
    // Keep the last known state if storage is temporarily unavailable.
  }
}

async function savePatch(patch) {
  try {
    settings = await PS.saveSettings(Object.assign({}, settings, patch));
    render();
    flashSaved();
  } catch (_error) {
    flashError();
  }
}

function openOptions() {
  try {
    const result = api.runtime.openOptionsPage();
    if (result && typeof result.catch === "function") {
      result.catch(() => {});
    }
  } catch (_error) {
    // The browser may not expose openOptionsPage; the settings gear is harmless.
  }
}

function bind() {
  els.modeSearxng.addEventListener("click", () => {
    if (settings.routingMode !== "searxng") void savePatch({ routingMode: "searxng" });
  });

  els.modeAlternative.addEventListener("click", () => {
    if (settings.routingMode !== "alternative") void savePatch({ routingMode: "alternative" });
  });

  els.engineSelect.addEventListener("change", () => {
    const value = els.engineSelect.value;
    if (PS.ENGINES[value]) void savePatch({ fallbackEngine: value });
  });

  els.openOptions.addEventListener("click", openOptions);
  els.openOptionsLink.addEventListener("click", openOptions);

  if (api && api.storage && api.storage.onChanged) {
    api.storage.onChanged.addListener((changes, areaName) => {
      if (areaName !== "local") return;
      if (changes[PS.STORAGE_KEYS.settings] || changes[PS.STORAGE_KEYS.runtime]) {
        void refresh();
      }
    });
  }
}

async function init() {
  populateEngines();
  bind();
  await refresh();
}

if (!PS) {
  console.error("[PrivSearch Router] shared/common.js did not load.");
} else {
  void init();
}

"use strict";

const PS = globalThis.PrivSearch;
const api = globalThis.browser || globalThis.chrome;

const els = {
  settingsForm: document.getElementById("settingsForm"),
  instances: document.getElementById("instances"),
  instanceCount: document.getElementById("instanceCount"),
  instanceCounter: document.getElementById("instanceCounter"),
  instanceErrors: document.getElementById("instanceErrors"),
  rotationInterval: document.getElementById("rotationInterval"),
  intervalRow: document.getElementById("intervalRow"),
  manualRow: document.getElementById("manualRow"),
  manualInstance: document.getElementById("manualInstance"),
  extraParams: document.getElementById("extraParams"),
  extraError: document.getElementById("extraError"),
  urlPreview: document.getElementById("urlPreview"),
  fallbackEngine: document.getElementById("fallbackEngine"),
  enginePreview: document.getElementById("enginePreview"),
  testButton: document.getElementById("testButton"),
  healthList: document.getElementById("healthList"),
  saveButton: document.getElementById("saveButton"),
  resetButton: document.getElementById("resetButton"),
  saveStatus: document.getElementById("saveStatus"),
  permissionNotice: document.getElementById("permissionNotice"),
  permissionText: document.getElementById("permissionText"),
  grantAccess: document.getElementById("grantAccess"),
  version: document.getElementById("version")
};

let settings = PS.defaultSettings();
let runtime = PS.defaultRuntime();
let dirty = false;
let testing = false;
let statusTimer = null;
let permissionToken = 0;
let healthRowEls = new Map();

function populateEngines() {
  const fragment = document.createDocumentFragment();
  for (const key of PS.ENGINE_ORDER) {
    const option = document.createElement("option");
    option.value = key;
    option.textContent = PS.ENGINES[key].label;
    fragment.appendChild(option);
  }
  els.fallbackEngine.replaceChildren(fragment);
}

function getRotationMode() {
  const checked = document.querySelector('input[name="rotationMode"]:checked');
  return checked && PS.ROTATION_MODES.includes(checked.value) ? checked.value : "per-search";
}

function setRotationMode(mode) {
  const value = PS.ROTATION_MODES.includes(mode) ? mode : "per-search";
  for (const radio of document.querySelectorAll('input[name="rotationMode"]')) {
    radio.checked = radio.value === value;
  }
}

function syncManualOptions(preferred) {
  const parsed = PS.parseInstancesText(els.instances.value);
  const previous = preferred || els.manualInstance.value;
  const fragment = document.createDocumentFragment();

  if (!parsed.instances.length) {
    const option = document.createElement("option");
    option.value = "";
    option.textContent = "No valid instances";
    option.disabled = true;
    fragment.appendChild(option);
  } else {
    for (const instance of parsed.instances) {
      const option = document.createElement("option");
      option.value = instance;
      option.textContent = PS.displayHost(instance);
      option.title = instance;
      fragment.appendChild(option);
    }
  }

  els.manualInstance.replaceChildren(fragment);
  els.manualInstance.value = parsed.instances.includes(previous)
    ? previous
    : (parsed.instances[0] || "");
}

function setExtraError(message) {
  if (!message) {
    els.extraError.hidden = true;
    els.extraError.textContent = "";
    els.extraParams.removeAttribute("aria-invalid");
    return;
  }
  els.extraError.hidden = false;
  els.extraError.textContent = message;
  els.extraParams.setAttribute("aria-invalid", "true");
}

function updatePreview(parsed) {
  const extra = els.extraParams.value;
  const parsedExtra = PS.parseExtraParams(extra);
  setExtraError(parsedExtra.error);

  const first = parsed.instances[0];
  if (!first) {
    els.urlPreview.textContent = "Add a valid instance to preview the URL.";
  } else {
    try {
      els.urlPreview.textContent = PS.buildSearxUrl(first, "privsearch example", extra);
    } catch (error) {
      els.urlPreview.textContent = String(error.message || error);
    }
  }

  els.enginePreview.textContent = PS.buildEngineUrl(els.fallbackEngine.value, "privsearch example");
}

function updateDerived() {
  const mode = getRotationMode();
  els.intervalRow.hidden = mode !== "interval";
  els.manualRow.hidden = mode !== "manual";

  if (mode === "manual") {
    syncManualOptions(els.manualInstance.value || settings.activeInstance);
  }

  const parsed = PS.parseInstancesText(els.instances.value);
  const count = parsed.instances.length;
  els.instanceCount.textContent = count + (count === 1 ? " instance" : " instances");
  els.instanceCounter.textContent = count + " valid";
  updatePreview(parsed);
}

function fillForm(nextSettings) {
  settings = nextSettings;
  els.instances.value = settings.instances.join("\n");
  setRotationMode(settings.rotationMode);
  els.rotationInterval.value = String(settings.rotationIntervalMinutes);
  els.extraParams.value = settings.extraParams;
  els.fallbackEngine.value = settings.fallbackEngine;
  syncManualOptions(settings.activeInstance);
  updateDerived();
  dirty = false;
}

function clearInstanceErrors() {
  els.instanceErrors.hidden = true;
  els.instanceErrors.textContent = "";
  els.instances.removeAttribute("aria-invalid");
}

function showInstanceErrors(errors) {
  els.instanceErrors.hidden = false;
  els.instanceErrors.textContent = errors
    .map((error) => "Line " + error.line + ": " + error.message)
    .join("\n");
  els.instances.setAttribute("aria-invalid", "true");
}

function setStatus(text, tone, autoClear) {
  clearTimeout(statusTimer);
  els.saveStatus.textContent = text;
  els.saveStatus.className = "save-status" + (tone ? " " + tone : "");
  if (autoClear) {
    statusTimer = setTimeout(() => {
      els.saveStatus.textContent = "";
      els.saveStatus.className = "save-status";
    }, 3200);
  }
}

function markDirty() {
  dirty = true;
  setStatus("Unsaved changes", "");
}

function validateForm() {
  const parsed = PS.parseInstancesText(els.instances.value);
  if (parsed.errors.length) {
    showInstanceErrors(parsed.errors);
    setStatus("Fix the instance list before saving.", "error");
    return { ok: false };
  }

  if (!parsed.instances.length) {
    showInstanceErrors([{ line: 1, message: "Add at least one valid SearXNG instance." }]);
    setStatus("At least one instance is required.", "error");
    return { ok: false };
  }

  const extra = PS.parseExtraParams(els.extraParams.value);
  if (extra.error) {
    setExtraError(extra.error);
    setStatus("Fix the extra URL parameters.", "error");
    return { ok: false };
  }

  clearInstanceErrors();
  setExtraError("");

  const rotationMode = getRotationMode();
  const interval = PS.clampInteger(els.rotationInterval.value, 1, 1440, 10);
  let activeInstance = "";

  if (rotationMode === "manual") {
    activeInstance = parsed.instances.includes(els.manualInstance.value)
      ? els.manualInstance.value
      : parsed.instances[0];
  }

  const next = PS.normalizeSettings(Object.assign({}, settings, {
    instances: parsed.instances,
    rotationMode,
    rotationIntervalMinutes: interval,
    extraParams: els.extraParams.value,
    fallbackEngine: els.fallbackEngine.value,
    activeInstance
  }));

  return { ok: true, settings: next, instances: parsed.instances };
}

function setHealthRow(instance, entry) {
  const row = healthRowEls.get(instance);
  if (!row) return;

  if (entry && entry.status === "checking") {
    row.dot.className = "health-dot checking";
    row.status.className = "health-status muted";
    row.status.textContent = "Testing…";
    row.detail.textContent = "Waiting for response…";
    return;
  }

  const tone = PS.healthTone(entry);
  row.dot.className = "health-dot " + tone;
  row.status.className = "health-status " + tone;
  row.status.textContent = PS.healthLabel(entry);

  const detail = PS.healthDetail(entry);
  const age = entry && entry.checkedAt ? PS.healthAge(entry) : "";
  row.detail.textContent = [detail, age].filter(Boolean).join(" · ");
  row.host.title = instance;
}

function renderHealthList(instancesArg, checking) {
  const instances = instancesArg || PS.parseInstancesText(els.instances.value).instances;
  healthRowEls = new Map();
  els.healthList.replaceChildren();

  if (!instances.length) {
    const empty = document.createElement("li");
    empty.className = "health-empty";
    empty.textContent = "No valid instances to check.";
    els.healthList.appendChild(empty);
    return;
  }

  const fragment = document.createDocumentFragment();
  for (const instance of instances) {
    const row = document.createElement("li");
    row.className = "health-row";
    row.dataset.instance = instance;

    const dot = document.createElement("span");
    dot.className = "health-dot";
    dot.setAttribute("aria-hidden", "true");

    const main = document.createElement("div");
    main.className = "health-main";

    const host = document.createElement("span");
    host.className = "health-instance";
    host.textContent = PS.displayHost(instance);
    host.title = instance;

    const detail = document.createElement("span");
    detail.className = "health-detail";
    detail.textContent = "Unchecked";

    const status = document.createElement("span");
    status.className = "health-status muted";
    status.textContent = "Unchecked";

    main.append(host, detail);
    row.append(dot, main, status);
    fragment.appendChild(row);

    healthRowEls.set(instance, { row, dot, host, detail, status });
  }

  els.healthList.appendChild(fragment);

  for (const instance of instances) {
    setHealthRow(instance, checking ? { status: "checking" } : runtime.health[instance]);
  }
}

async function updatePermissionNotice() {
  const token = ++permissionToken;
  const parsed = PS.parseInstancesText(els.instances.value);

  if (!parsed.instances.length) {
    els.permissionNotice.hidden = true;
    return;
  }

  const missing = await PS.missingPermissions(parsed.instances);
  if (token !== permissionToken) return;

  if (!missing.length) {
    els.permissionNotice.hidden = true;
    return;
  }

  els.permissionNotice.hidden = false;
  els.permissionText.textContent = missing.length + " of " + parsed.instances.length +
    " instance origins still need host access. Grant it to enable health checks and redirect preflight.";
}

function setTesting(value) {
  testing = value;
  els.testButton.disabled = value;
  els.saveButton.disabled = value;
  els.resetButton.disabled = value;
  els.grantAccess.disabled = value;
  els.testButton.textContent = value ? "Testing…" : "Test instances now";
}

async function handleSave(event) {
  event.preventDefault();
  if (testing) return;

  const validation = validateForm();
  if (!validation.ok) return;

  try {
    settings = await PS.saveSettings(validation.settings);
    runtime = await PS.loadRuntime(settings);
    fillForm(settings);
    renderHealthList(validation.instances);
    await updatePermissionNotice();
    setStatus("Settings saved.", "ok", true);
  } catch (error) {
    setStatus("Could not save settings: " + String((error && error.message) || error), "error");
  }
}

async function handleTest() {
  if (testing) return;

  const validation = validateForm();
  if (!validation.ok) return;

  const instances = validation.instances;
  setTesting(true);
  renderHealthList(instances, true);
  setStatus("Testing instances…", "");

  // Call permissions.request before the first await so Firefox keeps the user gesture.
  const permissionPromise = PS.requestOriginPermissions(instances);

  try {
    settings = await PS.saveSettings(validation.settings);
    runtime = await PS.loadRuntime(settings);
    fillForm(settings);

    const permissionResult = await permissionPromise;
    if (permissionResult.error) {
      setStatus(permissionResult.error, "error");
    }
    await updatePermissionNotice();

    const results = {};
    await Promise.all(instances.map(async (instance) => {
      let result;
      try {
        result = await PS.checkInstance(instance, { timeoutMs: PS.HEALTH_TIMEOUT_MS });
      } catch (error) {
        result = PS.makeHealth("error", null, {
          error: String((error && error.message) || error || "Health check failed.").slice(0, 300)
        });
      }
      results[instance] = result;
      setHealthRow(instance, result);
    }));

    let recorded = false;
    try {
      const response = await api.runtime.sendMessage({ type: "health:record", results });
      recorded = Boolean(response && response.ok);
    } catch (_error) {
      recorded = false;
    }

    if (!recorded) {
      runtime = await PS.persistHealth(results);
    } else {
      runtime = await PS.loadRuntime(settings);
    }

    renderHealthList(instances);
    const summary = PS.getHealthSummary(settings, runtime);

    if (summary.permission === summary.total) {
      setStatus("Host access is required for health checks.", "error");
    } else if (summary.online > 0) {
      setStatus("Health check complete: " + summary.online + "/" + summary.total + " online.", "ok", true);
    } else {
      setStatus("Health check complete: no instance responded online.", "error");
    }
  } catch (error) {
    setStatus("Health check failed: " + String((error && error.message) || error), "error");
  } finally {
    setTesting(false);
  }
}

async function handleGrant() {
  if (testing) return;

  const parsed = PS.parseInstancesText(els.instances.value);
  if (!parsed.instances.length) {
    setStatus("Add a valid instance first.", "error");
    return;
  }

  // Keep this call in the click handler, before any await.
  const permissionPromise = PS.requestOriginPermissions(parsed.instances);
  const result = await permissionPromise;

  if (result.error) setStatus(result.error, "error");
  await updatePermissionNotice();

  if (result.granted) {
    setStatus("Access granted. Running health checks…", "ok");
    await handleTest();
  } else if (!result.error) {
    setStatus("Host access was not granted.", "error");
  }
}

async function handleReset() {
  if (testing) return;
  if (!window.confirm("Reset all PrivSearch Router settings to their defaults?")) return;

  try {
    settings = await PS.saveSettings(PS.defaultSettings());
    runtime = PS.defaultRuntime();
    runtime = await PS.saveRuntime(runtime, settings);
    fillForm(settings);
    renderHealthList();
    await updatePermissionNotice();
    setStatus("Defaults restored.", "ok", true);
  } catch (error) {
    setStatus("Could not reset settings: " + String((error && error.message) || error), "error");
  }
}

async function refreshRuntime() {
  try {
    const next = await PS.loadRuntime(settings);
    runtime = next;
    if (!testing) renderHealthList();
  } catch (_error) {
    // Keep the current diagnostics if storage is temporarily unavailable.
  }
}

function bind() {
  els.settingsForm.addEventListener("submit", (event) => {
    void handleSave(event);
  });

  els.settingsForm.addEventListener("input", (event) => {
    if (event.target === els.instances) clearInstanceErrors();
    markDirty();
    updateDerived();
  });

  els.settingsForm.addEventListener("change", () => {
    markDirty();
    updateDerived();
  });

  els.testButton.addEventListener("click", () => {
    void handleTest();
  });

  els.grantAccess.addEventListener("click", () => {
    void handleGrant();
  });

  els.resetButton.addEventListener("click", () => {
    void handleReset();
  });

  if (api && api.storage && api.storage.onChanged) {
    api.storage.onChanged.addListener((changes, areaName) => {
      if (areaName !== "local") return;

      if (changes[PS.STORAGE_KEYS.runtime]) {
        void refreshRuntime();
      }

      if (changes[PS.STORAGE_KEYS.settings] && !dirty && !testing) {
        const incoming = PS.normalizeSettings(changes[PS.STORAGE_KEYS.settings].newValue);
        if (JSON.stringify(incoming) === JSON.stringify(settings)) return;
        settings = incoming;
        fillForm(settings);
        renderHealthList();
        void updatePermissionNotice();
      }
    });
  }

  if (api && api.permissions && api.permissions.onAdded) {
    api.permissions.onAdded.addListener(() => {
      void updatePermissionNotice();
    });
  }

  if (api && api.permissions && api.permissions.onRemoved) {
    api.permissions.onRemoved.addListener(() => {
      void updatePermissionNotice();
    });
  }
}

async function init() {
  populateEngines();
  bind();

  const state = await PS.loadState();
  settings = state.settings;
  runtime = state.runtime;

  fillForm(settings);
  renderHealthList();
  await updatePermissionNotice();
  els.version.textContent = "v" + PS.VERSION;
}

if (!PS) {
  console.error("[PrivSearch Router] shared/common.js did not load.");
} else {
  void init();
}


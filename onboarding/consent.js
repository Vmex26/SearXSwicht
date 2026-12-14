"use strict";

const PS = globalThis.PrivSearch;
const api = globalThis.browser || globalThis.chrome;

const els = {
  builtInNote: document.getElementById("builtInNote"),
  impact: document.getElementById("impact"),
  acceptButton: document.getElementById("acceptButton"),
  settingsButton: document.getElementById("settingsButton"),
  withdrawButton: document.getElementById("withdrawButton"),
  removeButton: document.getElementById("removeButton"),
  consentStatus: document.getElementById("consentStatus"),
  consentVersion: document.getElementById("consentVersion")
};

let builtIn = false;
let consent = PS.defaultConsent();

function setStatus(text, tone) {
  els.consentStatus.textContent = text || "";
  els.consentStatus.className = "consent-status" + (tone ? " " + tone : "");
}

function render() {
  els.builtInNote.hidden = !builtIn;

  if (builtIn) {
    els.acceptButton.hidden = true;
    els.settingsButton.hidden = false;
    els.withdrawButton.hidden = true;
    els.removeButton.hidden = true;
    els.impact.hidden = true;
    return;
  }

  els.acceptButton.hidden = consent.accepted;
  els.settingsButton.hidden = !consent.accepted;
  els.withdrawButton.hidden = !consent.accepted;
  els.removeButton.hidden = false;
  els.impact.hidden = consent.accepted;

  if (consent.accepted) {
    setStatus("Consent recorded on this device. Searches can be routed.", "ok");
  }
}

async function refresh() {
  builtIn = await PS.hasBuiltInConsent();
  consent = await PS.loadConsent();
  els.consentVersion.textContent = String(PS.CONSENT_VERSION);
  render();
}

async function accept() {
  try {
    consent = await PS.saveConsent(true);
    render();
    setStatus("Consent recorded on this device. You can close this tab.", "ok");

    // Start health checks now that consent exists. Failures are non-fatal.
    try {
      await api.runtime.sendMessage({ type: "health:check" });
    } catch (_error) {
      // The background page may still be starting; the options page can test.
    }
  } catch (error) {
    setStatus("Could not save consent: " + String((error && error.message) || error), "error");
  }
}

async function withdraw() {
  try {
    consent = await PS.saveConsent(false);
    render();
    setStatus("Consent withdrawn. Searches will not be routed until you accept again.", "error");
  } catch (error) {
    setStatus("Could not withdraw consent: " + String((error && error.message) || error), "error");
  }
}

function openSettings() {
  try {
    const result = api.runtime.openOptionsPage();
    if (result && typeof result.catch === "function") result.catch(() => {});
  } catch (_error) {
    setStatus("Could not open settings. Use the extension menu instead.", "error");
  }
}

function removeExtension() {
  if (!api || !api.management || typeof api.management.uninstallSelf !== "function") {
    setStatus("Remove the extension from about:addons.", "error");
    return;
  }

  try {
    const result = api.management.uninstallSelf({
      showConfirmDialog: true,
      dialogMessage: "PrivSearch Router cannot route searches without sending your query to the selected search engine."
    });
    if (result && typeof result.catch === "function") {
      result.catch(() => {
        setStatus("Removal cancelled. The extension is still installed.", "");
      });
    }
  } catch (_error) {
    setStatus("Remove the extension from about:addons.", "error");
  }
}

function bind() {
  els.acceptButton.addEventListener("click", () => { void accept(); });
  els.withdrawButton.addEventListener("click", () => { void withdraw(); });
  els.settingsButton.addEventListener("click", openSettings);
  els.removeButton.addEventListener("click", removeExtension);
}

async function init() {
  if (!PS) {
    setStatus("The extension shared code did not load. Reload the extension.", "error");
    return;
  }
  bind();
  await refresh();
}

if (!PS) {
  document.getElementById("consentStatus").textContent =
    "The extension shared code did not load. Reload the extension.";
} else {
  void init();
}

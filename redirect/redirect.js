"use strict";

(function () {
  const PS = globalThis.SearXSwicht;
  const params = new URLSearchParams(window.location.search);
  const query = (params.get("q") || "").trim();

  let statusEl = null;
  let consentLink = null;
  let pendingStatus = "Choosing a private SearXNG instance…";
  let isError = false;
  let consentRequired = false;
  let navigated = false;
  let hardTimer = null;
  let fallbackEngine = "duckduckgo";

  function applyStatus() {
    if (statusEl) statusEl.textContent = pendingStatus;
    if (isError && document.body) document.body.classList.add("error");
  }

  function setStatus(text) {
    pendingStatus = text;
    applyStatus();
  }

  function setError(text) {
    isError = true;
    pendingStatus = text;
    applyStatus();
  }

  function onReady() {
    statusEl = document.getElementById("status");
    consentLink = document.getElementById("consentLink");
    if (consentRequired && consentLink) consentLink.hidden = false;
    applyStatus();
  }

  function requireConsent() {
    consentRequired = true;
    if (consentLink) consentLink.hidden = false;
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", onReady, { once: true });
  } else {
    onReady();
  }

  function go(url) {
    if (navigated) return;
    navigated = true;
    clearTimeout(hardTimer);
    setStatus("Opening…");
    window.location.replace(url);
  }

  function scheduleHardFallback() {
    clearTimeout(hardTimer);
    hardTimer = setTimeout(() => {
      if (navigated) return;
      if (PS) {
        go(PS.buildEngineUrl(fallbackEngine, query));
      } else {
        setError("The extension could not route this search.");
      }
    }, 9000);
  }

  async function main() {
    if (!query) {
      setError("No search query was provided. Return to the address bar and try again.");
      return;
    }

    if (!PS) {
      setError("The extension shared code did not load. Reload the extension and try again.");
      return;
    }

    try {
      const allowed = await PS.consentSatisfied();
      if (!allowed) {
        setError("Data transmission consent is required before a search can be routed.");
        requireConsent();
        return;
      }

      scheduleHardFallback();

      const state = await PS.loadState();
      const settings = state.settings;
      fallbackEngine = settings.fallbackEngine;
      scheduleHardFallback();

      if (settings.routingMode === "alternative") {
        setStatus("Opening " + PS.engineLabel(settings.fallbackEngine) + "…");
        go(PS.buildEngineUrl(settings.fallbackEngine, query));
        return;
      }

      const plan = PS.chooseSearchPlan(settings, state.runtime, Date.now(), Math.random);
      if (!plan.candidates.length) {
        setStatus("No SearXNG instances are configured. Opening " + PS.engineLabel(settings.fallbackEngine) + "…");
        go(PS.buildEngineUrl(settings.fallbackEngine, query));
        return;
      }

      if (Object.keys(plan.runtimePatch).length) {
        try {
          await PS.patchRuntime(plan.runtimePatch, settings);
        } catch (_error) {
          // Routing must continue even if the rotation state cannot be saved.
        }
      }

      const candidates = plan.candidates.slice(0, 4);

      for (let index = 0; index < candidates.length; index += 1) {
        const instance = candidates[index];
        const host = PS.displayHost(instance);
        const position = candidates.length > 1 ? " (" + (index + 1) + "/" + candidates.length + ")" : "";

        setStatus("Checking " + host + position + "…");
        const result = await PS.preflightInstance(
          instance,
          query,
          settings.extraParams,
          PS.PREFLIGHT_TIMEOUT_MS
        );

        if (result.ok) {
          setStatus("Opening " + host + "…");
          go(PS.buildSearxUrl(instance, query, settings.extraParams));
          return;
        }

        setStatus(
          host + " did not respond" +
          (result.error ? " (" + result.error + ")" : "") +
          ". Trying the next instance…"
        );
      }

      setStatus("SearXNG is unavailable. Opening " + PS.engineLabel(settings.fallbackEngine) + "…");
      go(PS.buildEngineUrl(settings.fallbackEngine, query));
    } catch (error) {
      fallbackEngine = fallbackEngine || "duckduckgo";
      setError("Routing failed (" + String((error && error.message) || error) + "). Opening the fallback engine…");
      go(PS.buildEngineUrl(fallbackEngine, query));
    }
  }

  void main();
})();

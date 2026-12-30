// ===== การตั้งค่าที่โหลดจาก chrome.storage (แหล่งเดียวสำหรับทุกโมดูล) =====
(function () {
  "use strict";

  const ODOL = window.__ODOL;
  const DEFAULTS = window.__ODOL_DEFAULT_CONFIG;

  let current = { ...DEFAULTS };
  const listeners = [];

  function hasStorage() {
    return !!(window.chrome && chrome.storage && chrome.storage.local);
  }

  function apply(stored) {
    current = stored ? { ...DEFAULTS, ...stored } : { ...DEFAULTS };
    if (!Array.isArray(current.buttons) || current.buttons.length === 0) {
      current.buttons = DEFAULTS.buttons;
    }
  }

  function load() {
    if (!hasStorage()) return;
    chrome.storage.local.get(["userLevelConfig"], (result) => {
      apply(result && result.userLevelConfig);
      listeners.forEach((fn) => fn(current));
    });
  }

  if (hasStorage() && chrome.storage.onChanged) {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === "local" && changes.userLevelConfig) load();
    });
  }

  ODOL.config = {
    get: () => current,
    buttons: () => current.buttons,
    findButton: (label) => current.buttons.find((b) => b.label === label) || null,
    onChange: (fn) => listeners.push(fn),
    load,
  };
})();

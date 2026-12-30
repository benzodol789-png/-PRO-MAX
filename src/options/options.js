// ===== หน้าตั้งค่า =====
// ค่าเริ่มต้นมาจาก src/core/defaults.js ที่ใช้ร่วมกับ content scripts — ไม่ก๊อป
// ค่าซ้ำไว้ที่นี่อีก
(function () {
  "use strict";

  const DEFAULT_CONFIG = window.__ODOL_DEFAULT_CONFIG;

  // ช่องข้อความทั่วไป: id ของ input ในหน้านี้ ↔ key ใน config
  const TEXT_FIELDS = [
    "levelDisplayInputId",
    "operationLabelInputId",
    "levelSelectInputId",
    "remarkInputId",
    "confirmButtonText",
    "searchInputId",
    "searchButtonText",
  ];

  const rowsContainer = document.getElementById("buttonRows");
  const addRowBtn = document.getElementById("addRowBtn");
  const saveBtn = document.getElementById("saveBtn");
  const resetBtn = document.getElementById("resetBtn");
  const savedMsg = document.getElementById("savedMsg");

  let currentButtons = [];

  const fieldEl = (key) => document.getElementById(key);

  function makeInput(value, placeholder, onInput) {
    const input = document.createElement("input");
    input.type = "text";
    input.value = value || "";
    input.placeholder = placeholder;
    input.addEventListener("input", () => onInput(input.value));
    return input;
  }

  function renderRows() {
    rowsContainer.innerHTML = "";

    currentButtons.forEach((btnDef, idx) => {
      const row = document.createElement("div");
      row.className = "btn-row";

      row.appendChild(
        makeInput(btnDef.label, "เริ่มต้น", (v) => (currentButtons[idx].label = v))
      );
      row.appendChild(
        makeInput(btnDef.optionMatch, "[LT] ค่าเริ่มต้น", (v) => (currentButtons[idx].optionMatch = v))
      );
      row.appendChild(
        makeInput(btnDef.operationLabelMatch, "(เว้นว่างได้)", (v) => {
          currentButtons[idx].operationLabelMatch = v;
        })
      );

      const removeBtn = document.createElement("button");
      removeBtn.type = "button";
      removeBtn.className = "remove-btn";
      removeBtn.textContent = "✕";
      removeBtn.title = "ลบปุ่มนี้";
      removeBtn.addEventListener("click", () => {
        currentButtons.splice(idx, 1);
        renderRows();
      });
      row.appendChild(removeBtn);

      rowsContainer.appendChild(row);
    });
  }

  function fillForm(cfg) {
    TEXT_FIELDS.forEach((key) => {
      fieldEl(key).value = cfg[key];
    });

    currentButtons = (Array.isArray(cfg.buttons) && cfg.buttons.length > 0
      ? cfg.buttons
      : DEFAULT_CONFIG.buttons
    ).map((b) => ({
      label: b.label || "",
      optionMatch: b.optionMatch || "",
      operationLabelMatch: b.operationLabelMatch || "",
    }));
    renderRows();
  }

  function loadSettings() {
    chrome.storage.local.get(["userLevelConfig"], (result) => {
      fillForm({ ...DEFAULT_CONFIG, ...(result.userLevelConfig || {}) });
    });
  }

  saveBtn.addEventListener("click", () => {
    const userLevelConfig = { buttons: [] };

    TEXT_FIELDS.forEach((key) => {
      userLevelConfig[key] = fieldEl(key).value.trim() || DEFAULT_CONFIG[key];
    });

    userLevelConfig.buttons = currentButtons
      .filter((b) => b.label.trim() !== "" || b.optionMatch.trim() !== "")
      .map((b) => ({
        label: b.label,
        optionMatch: b.optionMatch,
        operationLabelMatch: b.operationLabelMatch.trim(),
      }));

    chrome.storage.local.set({ userLevelConfig }, () => {
      savedMsg.classList.add("show");
      setTimeout(() => savedMsg.classList.remove("show"), 1800);
    });
  });

  resetBtn.addEventListener("click", () => {
    if (!confirm("คืนค่าเริ่มต้นทั้งหมด?")) return;
    fillForm(DEFAULT_CONFIG);
  });

  addRowBtn.addEventListener("click", () => {
    currentButtons.push({ label: "", optionMatch: "", operationLabelMatch: "" });
    renderRows();
  });

  loadSettings();
})();

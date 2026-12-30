// ===== Panel ใน sidebar ซ้าย: ช่องใส่ชื่อลูกค้า + "บัญชีที่เปิดอยู่" + flyout ปุ่มลัดตั้งระดับ =====
(function () {
  "use strict";

  const ODOL = window.__ODOL;

  const SIDEBAR_SELECTOR = ".admin-left-menu";
  const NAV_SELECTOR = ".admin-menu-nav";
  const PANEL_ID = "tp-persistent-panel";

  let panelEl = null;
  let caseForm = null;
  let flyoutEl = null;
  let openFlyoutMenuId = null;
  let lastSignature = "";

  const known = () => ODOL.accounts.known;

  // ชื่อบัญชีในเมนูมีรหัสต่อท้าย (เช่น "ชื่อ-abc123") — ตัดออกเพื่อให้แถวไม่ล้น
  function displayName(name) {
    return name.replace(/-[^-]+$/, "");
  }

  function ensurePanel() {
    if (panelEl && document.contains(panelEl)) return panelEl;

    const sidebar = document.querySelector(SIDEBAR_SELECTOR);
    const nav = sidebar && sidebar.querySelector(NAV_SELECTOR);
    if (!nav) return null;

    // แปะไว้ใน nav ที่ scroll ได้ ต่อท้าย <ul> ของเมนู เพื่อให้อยู่ใต้รายการเมนูที่มองเห็น
    // แทนที่จะถูกดันไปท้ายสุดของ sidebar — BO สร้าง sidebar ใหม่ก็ย้ายใบเดิมไปแปะ
    // ชื่อที่พิมพ์ค้างไว้จึงไม่หาย
    if (!panelEl) buildPanel();
    nav.appendChild(panelEl);
    return panelEl;
  }

  function buildPanel() {
    panelEl = document.createElement("div");
    panelEl.id = PANEL_ID;
    panelEl.className = "tp-panel";
    panelEl.innerHTML =
      '<div class="tp-panel-header">' +
      '<span class="tp-panel-title">บัญชีที่เปิดอยู่</span>' +
      '<span class="tp-panel-actions">' +
      '<span class="tp-scan-btn">🔍 สแกน</span>' +
      '<span class="tp-bulk-open-btn">⚙️ อัตโนมัติ</span>' +
      '<span class="tp-close-all">ปิดทั้งหมด</span>' +
      "</span>" +
      "</div>" +
      '<div class="tp-list"></div>';
    caseForm = ODOL.bulk.createCaseForm();
    panelEl.prepend(caseForm);

    panelEl.querySelector(".tp-panel-header").addEventListener("click", (e) => {
      const action = e.target.closest(".tp-scan-btn, .tp-bulk-open-btn, .tp-close-all");
      if (!action) return;
      e.stopPropagation();
      e.preventDefault();

      if (action.classList.contains("tp-scan-btn")) ODOL.accounts.scan();
      else if (action.classList.contains("tp-bulk-open-btn")) ODOL.bulk.toggle();
      else ODOL.accounts.closeAll();
    });

    // Event delegation บน container ที่ไม่ถูกสร้างใหม่ — คลิกจึงยังทำงานแม้แถว
    // ข้างในจะถูก rebuild กลางคัน
    panelEl.querySelector(".tp-list").addEventListener("click", (e) => {
      const row = e.target.closest(".tp-row");
      const menuId = row && row.dataset.menuId;
      if (!menuId) return;

      if (e.target.closest(".tp-row-close")) {
        e.stopPropagation();
        e.preventDefault();
        ODOL.accounts.handleClose(menuId);
        return;
      }

      // คลิกที่อื่นในแถว (รวมลูกศร ▸) ทั้งสลับไปบัญชีนั้นและเปิด flyout ในคลิกเดียว
      if (openFlyoutMenuId === menuId) closeFlyout();
      else openFlyoutFor(menuId, row);

      const data = known().get(menuId);
      if (data && !data.active) ODOL.accounts.handleSwitch(menuId);
      render();
    });

    // คลิกนอก flyout และนอก panel = ปิด flyout
    document.addEventListener("click", (e) => {
      if (!openFlyoutMenuId) return;
      if (flyoutEl && flyoutEl.contains(e.target)) return;
      if (panelEl && panelEl.contains(e.target)) return;
      closeFlyout();
      render();
    });
  }

  // ลายเซ็นของสิ่งที่มีผลต่อภาพที่วาด — ถ้าไม่เปลี่ยนก็ไม่ต้อง rebuild DOM
  // (scan() ถูกเรียกถี่มาก) ต้องรวม status/level/flyout ที่เปิดอยู่ด้วย ไม่งั้น
  // การอัปเดตเหล่านั้นจะไม่ขึ้นจอ
  function signatureOf() {
    return (
      Array.from(known().entries())
        .map(([id, d]) =>
          [
            id,
            d.active ? 1 : 0,
            d.deposit || "",
            d.withdrawal || "",
            d.bonus || "",
            d.level || "",
            d.status || "",
            d.confirmedLabel || "",
          ].join(":")
        )
        .join("|") + "||" + (openFlyoutMenuId || "")
    );
  }

  function buildRow(menuId, data) {
    const row = document.createElement("div");
    row.className = "tp-row" + (data.active ? " tp-active" : "");
    row.dataset.menuId = menuId;

    const cells = [
      { className: "tp-row-name", text: displayName(data.name), title: data.name },
      { className: "tp-row-deposit", text: data.deposit || "-", title: ODOL.snapshot.FIELD.deposit },
      { className: "tp-row-bonus", text: data.bonus || "-", title: ODOL.snapshot.FIELD.bonus },
      {
        className: "tp-row-toggle",
        text: openFlyoutMenuId === menuId ? "▾" : "▸",
        title: "ปุ่มลัดตั้งระดับ",
      },
      { className: "tp-row-close", text: "✕", title: "ปิดบัญชีนี้" },
    ];

    cells.forEach((cell) => {
      const el = document.createElement("span");
      el.className = cell.className;
      el.textContent = cell.text;
      el.title = cell.title;
      row.appendChild(el);
    });

    return row;
  }

  function render() {
    const panel = ensurePanel();
    const listEl = panel && panel.querySelector(".tp-list");
    if (!listEl) return;

    // flyout ชี้ไปบัญชีที่ถูกปิด/หายไปแล้ว → ปิดทิ้ง
    if (openFlyoutMenuId && !known().has(openFlyoutMenuId)) closeFlyout();

    const signature = signatureOf();
    if (signature === lastSignature) return;
    lastSignature = signature;

    listEl.innerHTML = "";

    if (known().size === 0) {
      const empty = document.createElement("div");
      empty.className = "tp-empty";
      empty.textContent = "ยังไม่มีบัญชีเปิดอยู่";
      listEl.appendChild(empty);
      return;
    }

    for (const [menuId, data] of known().entries()) {
      listEl.appendChild(buildRow(menuId, data));
    }

    if (openFlyoutMenuId) renderFlyoutContent(openFlyoutMenuId);
  }

  function ensureFlyout() {
    if (flyoutEl && document.body.contains(flyoutEl)) return flyoutEl;

    flyoutEl = document.createElement("div");
    flyoutEl.id = "tp-flyout";
    flyoutEl.className = "tp-flyout";
    flyoutEl.style.display = "none";
    document.body.appendChild(flyoutEl);

    flyoutEl.addEventListener("click", (e) => {
      const macroBtn = e.target.closest(".tp-accordion-btn");
      if (macroBtn) {
        const def = ODOL.config.findButton(macroBtn.dataset.label);
        if (def) runLevelMacroForAccount(macroBtn.dataset.menuId, def);
      }
      e.stopPropagation(); // กันไม่ให้ไปโดน listener "คลิกนอก = ปิด" ที่ document
    });

    return flyoutEl;
  }

  function renderFlyoutContent(menuId) {
    const data = known().get(menuId);
    const el = ensureFlyout();
    el.innerHTML = "";
    if (!data) return;

    const title = document.createElement("div");
    title.className = "tp-flyout-title";
    title.textContent = displayName(data.name);
    el.appendChild(title);

    const levelLine = document.createElement("div");
    levelLine.className = "tp-accordion-level";
    levelLine.textContent = "ระดับภายใน: " + (data.level || "-");
    el.appendChild(levelLine);

    ODOL.config.buttons().forEach((def) => {
      const macroBtn = document.createElement("button");
      macroBtn.type = "button";
      macroBtn.className = "tp-accordion-btn";
      macroBtn.textContent = def.label;
      macroBtn.dataset.menuId = menuId;
      macroBtn.dataset.label = def.label;
      el.appendChild(macroBtn);
    });

    if (data.confirmedLabel) {
      const confirmedLine = document.createElement("div");
      confirmedLine.className = "tp-accordion-confirmed";
      confirmedLine.textContent = data.confirmedLabel;
      el.appendChild(confirmedLine);
    }

    if (data.status) {
      const statusLine = document.createElement("div");
      statusLine.className =
        "tp-accordion-status" + (data.statusType === "error" ? " tp-accordion-status-error" : "");
      statusLine.textContent = data.status;
      el.appendChild(statusLine);
    }
  }

  function positionFlyout(anchorRow) {
    const el = ensureFlyout();
    const rect = anchorRow.getBoundingClientRect();
    const gap = 8;
    el.style.top = Math.max(8, rect.top) + "px";
    el.style.left = rect.right + gap + "px";

    // ถ้าล้นขอบขวาของ viewport ให้พลิกไปอยู่ทางซ้ายของแถวแทน
    requestAnimationFrame(() => {
      const elRect = el.getBoundingClientRect();
      if (elRect.right > window.innerWidth - 4) {
        el.style.left = Math.max(4, rect.left - elRect.width - gap) + "px";
      }
    });
  }

  function openFlyoutFor(menuId, anchorRow) {
    openFlyoutMenuId = menuId;
    renderFlyoutContent(menuId);
    const el = ensureFlyout();
    el.style.display = "flex";
    positionFlyout(anchorRow);
  }

  function closeFlyout() {
    openFlyoutMenuId = null;
    if (flyoutEl) flyoutEl.style.display = "none";
  }

  function runLevelMacroForAccount(menuId, def) {
    const data = known().get(menuId);
    if (!data) return;

    const proceed = () => {
      if (!ODOL.snapshot.isOnPlayerPage()) {
        ODOL.accounts.setStatus(
          menuId,
          "❌ ไม่พบระบบตั้งระดับ (หน้านี้อาจไม่ใช่หน้าข้อมูลผู้เล่น)",
          "error"
        );
        return;
      }

      ODOL.accounts.setStatus(menuId, `⏳ กำลังตั้งค่า "${def.label}"...`, "info");
      ODOL.macro
        .runMacro(def, (msg, type) => ODOL.accounts.setStatus(menuId, msg, type))
        .then((result) => {
          const d = known().get(menuId);
          if (d && result && result.ok) {
            d.confirmedLabel = `✓ ตั้งค่า "${def.label}" เรียบร้อย`;
            d.status = "";
          }
          ODOL.accounts.scan();
        });
    };

    if (data.active) {
      proceed();
      return;
    }

    ODOL.accounts.handleSwitch(menuId);
    // ให้เวลาเว็บสลับแท็บและ re-render ช่องข้อมูลของบัญชีใหม่ก่อนเริ่มมาโคร
    setTimeout(proceed, 1200);
  }

  // SPA ของหน้า BO render sidebar ช้ากว่าที่ content script เริ่มทำงาน (ถ้าเปิดแท็บไว้
  // ด้านหลังหรือยังไม่ล็อกอินอาจช้าเป็นนาที) และสร้างใหม่ทั้งก้อนระหว่างใช้งานได้ จึงเช็ค
  // ไปตลอดไม่มีกำหนดเลิก — รอบเดียวกันนี้ใช้ตามการเปลี่ยนหน้าของ SPA ด้วย เพราะ
  // content script ดัก pushState ของหน้าเว็บไม่ได้
  function watchSidebar() {
    const check = () => {
      ODOL.bulk.openOnListPage(); // ไม่พึ่งเมนูซ้ายของ BO — เมนูไม่มาก็ยังมีช่องใส่ชื่อให้ใช้
      const attached = panelEl && document.contains(panelEl);
      if (!ensurePanel()) return;
      if (!attached) ODOL.accounts.scan();

      // ระหว่างทำเคสหน้าเว็บจะสลับไปหน้าผู้เล่นเรื่อย ๆ สถานะต้องไม่กะพริบหายไปด้วย
      caseForm.hidden = !(ODOL.customerTable.isOnMainListPage() || ODOL.queue.isActive());
    };
    check();
    setInterval(check, 500);
  }

  ODOL.sidebar = { render, ensurePanel, watchSidebar, closeFlyout };
})();

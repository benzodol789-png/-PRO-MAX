// ===== คลังข้อมูล "บัญชีที่เปิดอยู่" (แท็บเสมือนในเมนู "ข้อมูลของผู้เล่น") =====
// เก็บ state อย่างเดียว ไม่วาด UI — ใครอยากรู้ว่ามีอะไรเปลี่ยนให้ subscribe เอา
// ผ่าน onChange()
(function () {
  "use strict";

  const ODOL = window.__ODOL;

  // menuId -> { name, liEl, closeEl, switchEl, active, popupId,
  //             deposit, withdrawal, bonus, level, status, statusType, confirmedLabel }
  const known = new Map();
  const listeners = [];

  function onChange(fn) {
    listeners.push(fn);
  }

  function notify() {
    listeners.forEach((fn) => fn());
  }

  function extractFromPopup(popup) {
    const listEl = popup.querySelector("ul[id]");
    const popupId = listEl ? listEl.id : null;

    popup.querySelectorAll("li[data-menu-id] .selectButton").forEach((btn) => {
      const li = btn.closest("li[data-menu-id]");
      const menuId = li && li.getAttribute("data-menu-id");
      if (!menuId) return;

      const nameSpan = btn.querySelector("span:first-child");
      const existing = known.get(menuId) || {};

      known.set(menuId, {
        ...existing, // เก็บยอด/ระดับ/สถานะที่อ่านไว้แล้วข้ามการ scan รอบถัดไป
        name: nameSpan ? nameSpan.textContent.trim() : "(ไม่ทราบชื่อ)",
        liEl: li,
        closeEl: btn.querySelector(".admin-tap-close"),
        switchEl: btn,
        active:
          li.classList.contains("ant-menu-item-selected") || btn.classList.contains("active"),
        popupId,
      });
    });
  }

  function pruneStale() {
    for (const [menuId, data] of known.entries()) {
      if (!document.contains(data.liEl)) known.delete(menuId);
    }
  }

  function getActive() {
    for (const data of known.values()) {
      if (data.active) return data;
    }
    return null;
  }

  // หน้าผู้เล่นที่เปิดอยู่ = บัญชีที่ active — คัดค่าที่อ่านได้ตอนนี้ไปแปะไว้กับ
  // แถวนั้น (ไม่เขียนทับด้วยค่าว่าง เพราะ API อาจยังโหลดไม่เสร็จ)
  function captureActiveAccountData() {
    const activeData = getActive();
    if (!activeData) return;

    const raw = ODOL.snapshot.readRaw();
    if (raw.deposit) activeData.deposit = raw.deposit;
    if (raw.withdrawal) activeData.withdrawal = raw.withdrawal;
    if (raw.bonus) activeData.bonus = raw.bonus;

    const levelText = ODOL.snapshot.getCurrentLevelText();
    if (levelText) activeData.level = levelText;
  }

  function scan() {
    document.querySelectorAll(".ant-menu-submenu-popup").forEach((popup) => {
      if (popup.querySelector(".selectButton")) extractFromPopup(popup);
    });

    pruneStale();
    captureActiveAccountData();
    notify();
  }

  let scanTimer = null;

  function scheduleScan() {
    if (scanTimer) clearTimeout(scanTimer);
    scanTimer = setTimeout(() => {
      scanTimer = null;
      scan();
    }, 80);
  }

  // ข้อมูลบัญชี (เช่นยอดฝาก) โหลดจาก API ช้ากว่าการสลับแท็บ — สแกนซ้ำเป็นระยะ
  // เพื่อให้ค่าที่แสดงตามมาทันโดยไม่ต้องรอผู้ใช้กดอะไรอีก
  const RESCAN_DELAYS = [60, 200, 500, 1000, 2000];

  function rescanAfterSwitch() {
    scan();
    RESCAN_DELAYS.forEach((ms) => setTimeout(scan, ms));
  }

  function setStatus(menuId, msg, type) {
    const data = known.get(menuId);
    if (!data) return;
    data.status = msg;
    data.statusType = type;
    notify();
  }

  function findTriggerForPopup(popupId) {
    return popupId ? document.querySelector(`[aria-controls="${popupId}"]`) : null;
  }

  // เลียนแบบผู้ใช้จริง: เปิด dropdown ก่อน (ให้ state ของเว็บเป็น "เปิด" จริง ๆ)
  // แล้วค่อยคลิกรายการ — บางเมนูไม่สนใจคลิกที่รายการถ้า popup ยังปิดอยู่ในสายตา
  // ของมัน แม้ DOM node จะยังอยู่ก็ตาม
  function handleSwitch(menuId) {
    const data = known.get(menuId);
    const li = data && document.contains(data.liEl) ? data.liEl : null;
    if (!li) return;

    const trigger = findTriggerForPopup(data.popupId);
    if (!trigger) {
      console.warn("[ODOL] ไม่พบ trigger ของ popupId:", data.popupId);
      li.click();
      rescanAfterSwitch();
      return;
    }

    trigger.click();
    setTimeout(() => {
      if (document.contains(li)) li.click();
      rescanAfterSwitch();
    }, 60);
  }

  // Ant Design เปิด popup ของเมนู "ข้อมูลของผู้เล่น" ตอน hover เท่านั้น — ถ้า
  // popup ไม่ได้เปิดอยู่ ณ ตอนนั้น DOM ของรายชื่อบัญชี/ปุ่มปิดจะไม่มีอยู่เลย
  // (Ant Design ทำลาย/สร้าง DOM ใหม่ทุกครั้งที่เปิด-ปิดเมนู) ทำให้ closeEl ที่เก็บ
  // ไว้ใช้ไม่ได้ จึงต้องบังคับเปิดเมนูนี้ก่อนเสมอก่อนจะปิดบัญชี
  function ensureAccountMenuOpen(timeout = 3000) {
    return new Promise((resolve) => {
      const trigger = document.querySelector('[data-menu-id$="-20106s"]');
      if (!trigger) return resolve(false);

      const popupId = trigger.getAttribute("aria-controls");
      const isOpen = () => !!(popupId && document.getElementById(popupId));
      if (isOpen()) return resolve(true);

      trigger.dispatchEvent(new MouseEvent("mouseenter", { bubbles: true }));
      trigger.dispatchEvent(new MouseEvent("mouseover", { bubbles: true }));

      const deadline = Date.now() + timeout;
      (function check() {
        if (isOpen()) return resolve(true);
        if (Date.now() > deadline) return resolve(false);
        ODOL.sleep(100).then(check);
      })();
    });
  }

  function handleClose(menuId) {
    const data = known.get(menuId);
    if (!data) return;

    // กดปุ่มปิดจริงของเว็บ เพื่อให้ logic ฝั่งเว็บได้ทำงานของมันเอง
    if (data.closeEl && document.contains(data.closeEl)) data.closeEl.click();

    // ลบออกจาก panel ทันทีแบบ optimistic — scan รอบถัดไปจะยืนยัน/เพิ่มกลับเองถ้าพลาด
    known.delete(menuId);
    notify();
  }

  // ปิดทุกบัญชีรวดเดียวผ่านปุ่มปิดของ "กลุ่ม" (เร็วกว่าและไม่ต้องเปิด popup)
  // ถ้าไม่มีปุ่มกลุ่ม/ไม่เจอ modal ยืนยัน ค่อย fallback ไปไล่ปิดทีละบัญชี
  async function closeAll() {
    const groupCloseBtn = document.querySelector(
      '.ant-menu-submenu-title[data-menu-id$="-20106s"] .admin-tap-close'
    );

    if (groupCloseBtn) {
      ["mousedown", "mouseup", "click"].forEach((type) =>
        groupCloseBtn.dispatchEvent(new MouseEvent(type, { bubbles: true }))
      );

      for (let i = 0; i < 20; i++) {
        const confirmBtn = Array.from(document.querySelectorAll(".ant-modal button")).find(
          (btn) => btn.textContent.trim() === "ยืนยัน"
        );
        if (confirmBtn) {
          confirmBtn.click();
          known.clear();
          notify();
          return;
        }
        await ODOL.sleep(100);
      }
    }

    const menuOpened = await ensureAccountMenuOpen();
    if (menuOpened) {
      scan();
      await ODOL.sleep(150);
    }

    Array.from(known.keys()).forEach((menuId, i) => {
      setTimeout(() => handleClose(menuId), i * 60);
    });
  }

  ODOL.accounts = {
    known,
    onChange,
    scan,
    scheduleScan,
    getActive,
    setStatus,
    handleSwitch,
    handleClose,
    closeAll,
  };
})();

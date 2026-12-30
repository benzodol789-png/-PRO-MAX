// ===== การเดินหน้าเว็บ: เปิดบัญชี → กลับตาราง → ข้ามหน้า =====
// เว็บ BO เปิดบัญชีเป็น client-side route ไป /20106/{username} ใน "แท็บเสมือน"
// ภายในแท็บเบราว์เซอร์เดิม (โผล่ในเมนู "ข้อมูลของผู้เล่น") ไม่ใช่แท็บใหม่จริง —
// เราจึงคลิก รอ รันมาโคร แล้วย้อนกลับได้ครบใน content script ตัวเดียว ไม่ต้องใช้
// chrome.tabs หรือ background service worker เลย
(function () {
  "use strict";

  const ODOL = window.__ODOL;

  // การทำเคสต้องเริ่มบนหน้าที่มีตารางรายชื่อ ถ้าผู้ใช้กดจาก
  // หน้าอื่น ต้องพาไปหน้าตารางก่อนแล้วค่อยทำงานต่อ — content script เกิดใหม่หมด
  // หลัง page load จริง จึงต้องฝากงานไว้ที่ sessionStorage เพื่อให้รอบหน้าอ่านต่อ
  const PENDING_ACTION_KEY = "tp_pending_bulk_action";
  const PENDING_STATE_KEY = "tp_pending_bulk_state";

  function goToMainListPage(pendingAction, state) {
    try {
      sessionStorage.setItem(PENDING_ACTION_KEY, pendingAction);
      if (state) sessionStorage.setItem(PENDING_STATE_KEY, JSON.stringify(state));
    } catch (e) {
      console.warn("[ODOL] sessionStorage ใช้ไม่ได้", e);
    }
    location.href = location.origin + ODOL.customerTable.MAIN_LIST_PATH;
  }

  // อ่านงานที่ฝากไว้แล้วล้างทิ้งทันที (กันงานเดิมเด้งซ้ำถ้าผู้ใช้รีเฟรชหน้า)
  function takePendingAction() {
    let action = null;
    let state = null;
    try {
      action = sessionStorage.getItem(PENDING_ACTION_KEY);
      const rawState = sessionStorage.getItem(PENDING_STATE_KEY);
      state = rawState ? JSON.parse(rawState) : null;
    } catch (e) {}

    try {
      sessionStorage.removeItem(PENDING_ACTION_KEY);
      sessionStorage.removeItem(PENDING_STATE_KEY);
    } catch (e) {}

    return action ? { action, state } : null;
  }

  // รอจนเงื่อนไขเป็นจริงติดกัน 2 ครั้ง — กันจังหวะที่ SPA render ค้างครึ่งทางแล้ว
  // เราอ่านไปเจอสถานะชั่วคราว
  function waitUntilStable(isReady, { timeout, errorMessage, interval = 250 }) {
    return new Promise((resolve, reject) => {
      const deadline = ODOL.now() + timeout;
      let stableCount = 0;

      (function check() {
        stableCount = isReady() ? stableCount + 1 : 0;
        if (stableCount >= 2) return resolve();
        if (ODOL.now() > deadline) return reject(new Error(errorMessage));
        ODOL.sleep(interval).then(check);
      })();
    });
  }

  function waitForPlayerInfoReady(timeout = 15000) {
    return waitUntilStable(() => ODOL.snapshot.isOnPlayerPage(), {
      timeout,
      errorMessage: "เปิดหน้าข้อมูลผู้เล่นไม่สำเร็จ (timeout)",
    });
  }

  async function openCustomerByName(name, timeout = 15000) {
    const findDeadline = ODOL.now() + 5000;
    let target = ODOL.customerTable.findLinkByName(name);
    while (!target && ODOL.now() < findDeadline) {
      await ODOL.sleep(200);
      target = ODOL.customerTable.findLinkByName(name);
    }
    if (!target) {
      throw new Error('ไม่พบชื่อ "' + name + '" ในตาราง (อาจเลื่อนหน้า/รายชื่อเปลี่ยน)');
    }

    target.click();
    await waitForPlayerInfoReady(timeout);
    return ODOL.snapshot.usernameFromUrl();
  }

  // กลับตารางด้วย history.back() ของ SPA แทน hard reload เพื่อให้ search/filter
  // ที่ผู้ใช้ตั้งไว้ในตารางไม่หาย
  async function goBackToList(timeout = 12000) {
    history.back();

    let lastCount = -1;
    await waitUntilStable(
      () => {
        const n = ODOL.customerTable.isOnMainListPage()
          ? ODOL.customerTable.getLinks().length
          : 0;
        const stable = n > 0 && n === lastCount;
        lastCount = n;
        return stable;
      },
      { timeout, errorMessage: "ย้อนกลับไปตารางรายชื่อไม่สำเร็จ (timeout)" }
    );

    await ODOL.sleep(600); // เผื่อ SPA re-render แถวสุดท้ายหลังจำนวนแถวนิ่งแล้ว
  }

  ODOL.nav = {
    goToMainListPage,
    takePendingAction,
    openCustomerByName,
    waitForPlayerInfoReady,
    goBackToList,
    waitUntilStable,
  };
})();

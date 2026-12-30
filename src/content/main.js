// ===== จุดเริ่มต้น: ต่อสายโมดูลเข้าด้วยกันแล้วสตาร์ท =====
// ต้องเป็นไฟล์สุดท้ายใน manifest.content_scripts[].js เพราะพึ่งทุกโมดูลข้างบน
(function () {
  "use strict";

  const ODOL = window.__ODOL;

  function init() {
    console.log("[ODOL] content script loaded on", location.hostname);

    // accounts เก็บ state อย่างเดียว ไม่รู้จัก UI — ต่อสายให้ที่นี่แทน
    ODOL.accounts.onChange(() => ODOL.sidebar.render());

    // queue ก็เก็บ state อย่างเดียวเช่นกัน — ผลของเคสวาดอยู่ใน panel ตั้งระดับอัตโนมัติ
    ODOL.queue.onChange(() => ODOL.bulk.render());

    // ปุ่มลัดใน flyout มาจาก config → config เปลี่ยนเมื่อไหร่ต้องวาดใหม่
    ODOL.config.onChange(() => ODOL.sidebar.render());
    ODOL.config.load();

    ODOL.sidebar.watchSidebar();

    // สแกนครั้งแรกตอนโหลดหน้า เพื่อให้ panel ไม่ว่างเปล่าในทีแรก (ถ้า sidebar ยัง
    // ไม่พร้อม watchSidebar จะเป็นคนเรียก scan() เองเมื่อ panel ถูกสร้างสำเร็จ)
    ODOL.accounts.scheduleScan();

    ODOL.bulk.resumePendingAction();

    ODOL.updateNotice.start();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();

// ===== ตารางรายชื่อลูกค้าในหน้าหลัก (/311792) =====
(function () {
  "use strict";

  const ODOL = window.__ODOL;

  const MAIN_LIST_PATH = "/311792";

  function isOnMainListPage() {
    return location.pathname.indexOf(MAIN_LIST_PATH) !== -1;
  }

  // wrapper .ant-table ของตารางรายชื่อ — ใช้เป็นขอบเขตเวลาตรวจ spinner/placeholder
  // เพื่อไม่ให้ loading ของตารางอื่นในหน้าเดียวกันมากวน
  function getTableRoot() {
    const headerCell = Array.from(
      document.querySelectorAll('th[title="ชื่อลูกค้า"]')
    ).find(ODOL.dom.isVisible);
    return headerCell ? headerCell.closest(".ant-table") : null;
  }

  // อ่านลิงก์ชื่อลูกค้าใหม่ทุกครั้งที่เรียก — SPA สร้างแถวใหม่ทั้งชุดทุกครั้งที่
  // navigate กลับมา จึงเก็บ element ไว้ใช้ซ้ำข้ามหน้าไม่ได้
  function getLinks() {
    const wrapper = getTableRoot();
    const body = wrapper && wrapper.querySelector(".ant-table-body");
    if (!body) return [];

    return Array.from(
      body.querySelectorAll("tbody tr.ant-table-row td a.ant-typography")
    ).filter(ODOL.dom.isVisible);
  }

  function getNames() {
    return getLinks().map(
      (el, i) => (el.textContent || "").trim() || "(ไม่ทราบชื่อ #" + i + ")"
    );
  }

  function findLinkByName(name) {
    return getLinks().find((el) => (el.textContent || "").trim() === name) || null;
  }

  // ลายนิ้วมือของชุดแถวปัจจุบัน — ใช้เทียบว่าตารางเปลี่ยนหรือยังหลังกดค้นหา
  // คั่นด้วย NUL ซึ่งไม่มีทางอยู่ในชื่อ กันเคสชื่อต่อกันแล้วบังเอิญเท่ากัน
  function getFingerprint() {
    return getNames().join("\u0000");
  }

  // รอให้ตารางมีแถว แล้วค่อยเรียก cb (เรียก cb เสมอแม้ timeout เพื่อให้ผู้เรียก
  // ได้แสดง error ของตัวเองแทนที่จะเงียบหาย)
  function waitForTable(cb, timeout = 12000) {
    const deadline = ODOL.now() + timeout;
    (function check() {
      if (getLinks().length > 0 || ODOL.now() > deadline) {
        cb();
        return;
      }
      ODOL.sleep(200).then(check);
    })();
  }

  ODOL.customerTable = {
    MAIN_LIST_PATH,
    isOnMainListPage,
    getTableRoot,
    getLinks,
    getNames,
    getFingerprint,
    findLinkByName,
    waitForTable,
  };
})();

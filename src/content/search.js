// ===== ค้นหาชื่อลูกค้าในช่องค้นหาของหน้าตาราง =====
// port มาจาก extension "Auto Name Search" (plscombind): กรอกชื่อลงช่องค้นหา
// ด้วย native setter แล้วคลิกปุ่มค้นหา — ที่เพิ่มมาคือการ "รอผลค้นหา" แบบเชื่อถือได้
// เพราะการทำทีละเคสต้องรู้แน่ว่าตารางที่เห็นคือผลของชื่อที่เพิ่งค้น ไม่ใช่ของเก่า
(function () {
  "use strict";

  const ODOL = window.__ODOL;

  function findSearchInput() {
    return ODOL.dom.findVisibleById(ODOL.config.get().searchInputId);
  }

  // ท่าเดียวกับ donor: ปุ่ม submit ที่มีไอคอน search ของ antd ก่อน แล้วค่อย
  // fallback เทียบข้อความปุ่ม (ข้อความปรับได้จากหน้า options)
  function findSearchButton() {
    const wanted = ODOL.config.get().searchButtonText;
    const buttons = Array.from(document.querySelectorAll("button")).filter(ODOL.dom.isVisible);
    return (
      buttons.find((b) => b.type === "submit" && b.querySelector('[aria-label="search"]')) ||
      buttons.find((b) => (b.textContent || "").trim() === wanted) ||
      null
    );
  }

  // ตรวจ loading เฉพาะขอบเขตตารางรายชื่อ — AntD ครอบตารางด้วย ant-spin ระหว่างรอ API
  function isTableLoading() {
    const root = ODOL.customerTable.getTableRoot();
    if (!root) return true; // ตารางยังไม่มา = ยังโหลดอยู่ ห้ามตีความว่า "ไม่พบ"
    if (root.classList.contains("ant-table-loading")) return true;
    const spinWrap = root.closest(".ant-spin-nested-loading");
    const spin = spinWrap && spinWrap.querySelector(".ant-spin-spinning");
    return !!(spin && ODOL.dom.isVisible(spin));
  }

  // "ไม่พบ" จริงต้องมีตาราง + placeholder มองเห็น + ไม่มี spinner — แค่ 0 แถว
  // เฉย ๆ อาจเป็นจังหวะที่ยัง render ไม่เสร็จ
  function isEmptyResult() {
    const root = ODOL.customerTable.getTableRoot();
    const placeholder =
      root && root.querySelector(".ant-table-placeholder, .ant-empty");
    return !!(placeholder && ODOL.dom.isVisible(placeholder)) && !isTableLoading();
  }

  // หา input + ปุ่มค้นหา หรือโยน error — เรียกซ้ำได้เพราะ SPA อาจ render element
  // ใหม่ระหว่างรอ
  function ensureControls() {
    const input = findSearchInput();
    if (!input) {
      throw new Error('ไม่พบช่องค้นหา (id "' + ODOL.config.get().searchInputId + '")');
    }
    const button = findSearchButton();
    if (!button) {
      throw new Error('ไม่พบปุ่ม "' + ODOL.config.get().searchButtonText + '"');
    }
    return { input, button };
  }

  const NOBODY = "ODOL ล้างตาราง"; // ไม่มีลูกค้าชื่อนี้ — ค้นแล้วได้ตารางว่าง

  // กรอกชื่อแล้วคลิกค้นหา 1 ครั้ง — แยกออกมาเพื่อให้ searchFor retry ได้
  async function fillAndClick(name) {
    const { input, button } = ensureControls();

    input.focus();
    ODOL.dom.setInputValue(input, name);
    await ODOL.sleep(250); // ตาม donor: ให้ React commit ค่าก่อนค่อยกดปุ่ม
    button.click();
  }

  // รอ "หลักฐานว่าการค้นหาเริ่มทำงาน" — spinner โผล่ หรือชุดแถวเปลี่ยน
  // คืน "spinner" | "changed" | "player" | "none" (player = BO เด้งตรงไปหน้า
  // ผู้เล่น /20106 เลยเพราะลูกค้ามียูสเดียว, none = อาจโหลดเสร็จเร็วมาก หรือคลิกไม่ติด)
  async function waitForEvidence(beforeFingerprint, timeout) {
    const deadline = Date.now() + timeout;
    while (Date.now() < deadline) {
      if (ODOL.snapshot.isOnPlayerPage()) return "player";
      if (isTableLoading()) return "spinner";
      if (ODOL.customerTable.getFingerprint() !== beforeFingerprint) return "changed";
      await ODOL.sleep(100);
    }
    return "none";
  }

  // รอจน spinner ดับและจำนวนแถวนิ่ง โดยยอมรับ 0 แถวเมื่อ placeholder "ไม่พบ"
  // ขึ้นแล้ว (ต่างจาก goBackToList ที่บังคับต้องมีแถวเสมอ)
  async function waitForRowsSettled(timeout) {
    let last = null;
    await ODOL.nav.waitUntilStable(
      () => {
        // เด้งไปหน้าผู้เล่นระหว่างรอ = จบการรอ (ผู้เรียกตรวจ isOnPlayerPage ต่อเอง)
        if (ODOL.snapshot.isOnPlayerPage()) return true;
        if (isTableLoading()) {
          last = null;
          return false;
        }
        const n = ODOL.customerTable.getLinks().length;
        const settled = n > 0 || isEmptyResult();
        const stable = settled && n === last;
        last = n;
        return stable;
      },
      { timeout, errorMessage: "รอผลค้นหาไม่สำเร็จ (timeout)", interval: 250 }
    );
    await ODOL.sleep(600); // settle เท่ากับ goBackToList เผื่อ SPA re-render ท้าย ๆ
  }

  // ค้นหา 1 ชื่อแล้วคืน { rows } — rows ว่าง = ค้นแล้วไม่พบจริง
  // กรณีลูกค้ามียูสเดียว BO จะเด้งตรงไปหน้าผู้เล่น /20106 โดยไม่แสดงตาราง —
  // คืน { rows: [], directPlayer: true } ให้ผู้เรียกไปตั้งระดับบนหน้านั้นเอง
  // throw เมื่อหา input/ปุ่มไม่เจอ, ตารางหายทั้งอัน, timeout, หรือค้นหาไม่ตอบสนอง
  // (คลิกแล้วเงียบ)
  async function searchFor(name, { attempts = 2 } = {}) {
    for (let attempt = 1; attempt <= attempts; attempt++) {
      // เช็คว่ามีช่องค้นหา/ปุ่มก่อนเป็นอย่างแรก — ถ้าไม่มีให้พังทันที ไม่ต้องเสีย
      // เวลารอตารางนิ่งหลายวินาที
      ensureControls();

      // อย่าคลิกซ้อนตอนตารางกำลังโหลดของเดิมอยู่ — ผลที่ได้จะแยกไม่ออกว่าเป็นของใคร
      try {
        await ODOL.nav.waitUntilStable(() => !isTableLoading(), {
          timeout: 8000,
          errorMessage: "ตารางโหลดค้างก่อนเริ่มค้นหา",
          interval: 250,
        });
      } catch (e) {
        if (attempt === attempts) {
          // ตารางไม่มีอยู่เลย (ไม่ใช่แค่โหลดช้า) = โครงหน้าเปลี่ยน/หน้าไม่ถูก
          if (!ODOL.customerTable.getTableRoot()) {
            throw new Error("ไม่พบตารางรายชื่อลูกค้าในหน้านี้ (โครงหน้าอาจเปลี่ยน)");
          }
          throw e;
        }
        continue;
      }

      const before = ODOL.customerTable.getFingerprint();
      await fillAndClick(name);

      const evidence = await waitForEvidence(before, 3500);
      if (evidence === "player") return { rows: [], directPlayer: true };
      try {
        await waitForRowsSettled(evidence === "spinner" ? 25000 : 12000);
      } catch (e) {
        if (attempt === attempts) throw e; // ให้โอกาสคลิกรอบสองเหมือน path อื่น
        continue;
      }

      // เด้งมาหน้าผู้เล่นระหว่างรอผล = ยูสเดียว การเปลี่ยน route หลังคลิกค้นหา
      // คือหลักฐานว่าการค้นหาทำงานจริงในตัวเอง
      if (ODOL.snapshot.isOnPlayerPage()) return { rows: [], directPlayer: true };

      // ยืนยันว่า query ในช่องค้นหายังเป็นชื่อนี้อยู่ตอนผลนิ่ง — ผลบนตารางจะได้
      // ผูกกับชื่อนี้แน่ ๆ (ยอมให้ว่างได้ เผื่อ BO ล้างช่องเองหลังค้น) ถ้ามีข้อความ
      // อื่นแปลว่ามีคน/อะไรมาแก้ช่องระหว่างรอ — ผลที่เห็นเชื่อไม่ได้แล้ว
      const inputNow = findSearchInput();
      const queryNow = inputNow ? String(inputNow.value || "").trim() : "";
      if (queryNow !== "" && queryNow !== name) {
        if (attempt === attempts) {
          throw new Error('ช่องค้นหาถูกเปลี่ยนระหว่างรอผล (กลายเป็น "' + queryNow + '")');
        }
        continue;
      }

      const rows = ODOL.customerTable.getNames();
      const searchRan =
        ODOL.customerTable.getFingerprint() !== before ||
        (rows.length === 0 && evidence !== "none"); // มีแถวค้างอยู่ ตัวโหลดอย่างเดียวไม่พอ (ดูท้าย loop)

      if (rows.length === 0) {
        // ยอมรับ "ไม่พบ" เฉพาะเมื่อมีหลักฐานว่าการค้นหารอบนี้ทำงานจริง — กัน
        // placeholder ว่างที่ค้างจากชื่อก่อนหน้าถูกตีความเป็นผลของชื่อนี้
        if (isEmptyResult() && searchRan) return { rows: [] };
        if (attempt === attempts) {
          throw new Error(
            isEmptyResult()
              ? "ค้นหาไม่ตอบสนอง (ตารางว่างค้างจากรอบก่อน)"
              : "ตารางผลค้นหาไม่แสดงผล"
          );
        }
        continue;
      }

      // ยอมรับผลเมื่อมีหลักฐานว่าค้นหาทำงานจริงเท่านั้น — ห้ามเดาจากแค่ "ชื่อ
      // โผล่ในแถว" เพราะแถวค้างของชื่อก่อนหน้าที่บังเอิญมีชื่อนี้เป็น substring
      // จะกลายเป็นตั้งระดับผิดกลุ่ม
      if (searchRan) return { rows };

      // กำกวม: แถวเดิมเป๊ะ — ลองกรอก+คลิกใหม่อีกรอบก่อนยอมแพ้
      if (attempt === attempts) {
        throw new Error("ค้นหาไม่ตอบสนอง (ตารางไม่เปลี่ยนหลังกดค้นหา)");
      }
      // แถวไม่เปลี่ยน อาจเป็นลูกค้าคนเดิม (ค้นซ้ำหรือค้นด้วยอีกชื่อ) หรือค้นไม่สำเร็จแล้ว BO คงแถวของ
      // คนก่อนไว้ ชื่อที่ค้างในช่องก็บอกไม่ได้ (ผู้ใช้อาจพิมพ์ไว้แต่ยังไม่ได้กดค้น) — ล้างตารางก่อนค้น
      // รอบสอง ถ้าค้นติดจริงแถวจะกลับมาให้เห็น
      await fillAndClick(NOBODY);
      await waitForEvidence(before, 3500);
      await waitForRowsSettled(25000);
    }
    throw new Error("ค้นหาไม่ตอบสนอง"); // ไม่ควรมาถึง — กัน loop หลุดเงียบ
  }

  ODOL.search = {
    findSearchInput,
    findSearchButton,
    isTableLoading,
    isEmptyResult,
    searchFor,
  };
})();

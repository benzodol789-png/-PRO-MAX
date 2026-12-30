// ===== Namespace ร่วมของ content scripts ทั้งหมด =====
// MV3 ไม่รองรับ ES module ใน content_scripts แต่ทุกไฟล์ใน
// manifest.content_scripts[].js รันใน isolated world เดียวกัน — global object
// ตัวเดียวจึงทำหน้าที่เป็นสะพานระหว่างโมดูลได้ โดยลำดับการโหลด = ลำดับใน manifest
//
// กติกา: แต่ละโมดูลผูกตัวเองไว้ที่ window.__ODOL.<ชื่อโมดูล> ตอนโหลด และเรียก
// โมดูลอื่นผ่าน __ODOL ตอน "รันไทม์" เท่านั้น (ไม่ destructure ข้ามโมดูลที่โหลด
// ทีหลัง) เพื่อไม่ต้องกังวลลำดับสำหรับ dependency สองทาง
(function () {
  "use strict";

  const ODOL = (window.__ODOL = window.__ODOL || {});

  // ===== รอเวลาโดยงานไม่หยุดแม้แท็บถูกซ่อน =====
  // แท็บที่ถูกซ่อน (สลับไปแท็บอื่น ย่อหน้าต่าง) Chrome หยุดวาดหน้าและหน่วง timer ฟอร์มของ BO จะเปิดไม่จบ
  // ระหว่างนั้นจึงเดินเป็นจังหวะแทน: background.js นับเวลาให้ แล้ว page/hidden-clock.js พาหน้า BO เดินตาม
  async function beat() {
    const late = new Promise((r) => setTimeout(r, 1000)); // เผื่ออีกฝั่งไม่ตอบ เช่นส่วนขยายเพิ่งถูกโหลดใหม่
    const tick = (async () => chrome.runtime.sendMessage({ type: "beat" }))().catch(() => late);
    await Promise.race([tick, late]);
    if (document.dispatchEvent(new Event("odol-beat", { cancelable: true }))) return; // ไม่มี hidden-clock.js
    const done = new Promise((r) => document.addEventListener("odol-beat-done", r, { once: true }));
    await Promise.race([done, late]);
  }

  // งานที่รออยู่พร้อมกันใช้จังหวะเดียวกัน
  let beating = null;
  const nextBeat = () => (beating = beating || beat().finally(() => { beating = null; }));

  // แท็บแสดงอยู่: รอตามปกติ แต่ตื่นทันทีที่ถูกซ่อน เพราะ timer โดนหน่วงตั้งแต่ตอนนั้น
  const waitShown = (ms) => new Promise((resolve) => {
    const wake = () => {
      clearTimeout(id);
      document.removeEventListener("visibilitychange", wake);
      resolve();
    };
    const id = setTimeout(wake, ms);
    document.addEventListener("visibilitychange", wake);
  });

  ODOL.sleep = async (ms) => {
    const until = Date.now() + ms;
    do {
      await (document.hidden ? nextBeat() : waitShown(until - Date.now()));
    } while (Date.now() < until);
  };
})();

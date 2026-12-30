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

  // ===== เวลาที่นับเฉพาะตอนแท็บแสดงอยู่บนจอ =====
  // เปิดหลายแท็บทำงานพร้อมกันได้ แต่แท็บที่ถูกซ่อน Chrome จะหยุดวาดหน้าและหน่วง timer
  // ฟอร์มของ BO จึงเปิดไม่จบและตั้งระดับไม่ติด — งานจึงต้องพักรอแล้วทำต่อเองเมื่อแท็บ
  // กลับมาแสดง (วางสองแท็บคู่กันบนจอ = แสดงทั้งคู่ ไม่มีใครพัก)
  let hiddenSince = document.hidden ? Date.now() : 0; // 0 = แสดงอยู่
  let hiddenTotal = 0;

  document.addEventListener("visibilitychange", () => {
    if (hiddenSince) hiddenTotal += Date.now() - hiddenSince;
    hiddenSince = document.hidden ? Date.now() : 0;
  });

  // deadline ทุกตัวต้องใช้นาฬิกานี้แทน Date.now() ไม่งั้นพอกลับมาที่แท็บ ขั้นที่ค้าง
  // อยู่จะ timeout ทันที
  ODOL.now = () => (hiddenSince || Date.now()) - hiddenTotal;

  ODOL.sleep = async (ms) => {
    const until = ODOL.now() + ms;
    do {
      await new Promise((r) => setTimeout(r, until - ODOL.now()));
      while (document.hidden) {
        await new Promise((r) => document.addEventListener("visibilitychange", r, { once: true }));
      }
    } while (ODOL.now() < until);
  };
})();

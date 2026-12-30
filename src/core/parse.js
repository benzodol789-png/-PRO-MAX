// ===== ตัวแปลงค่าจากข้อความในหน้า BO เป็นตัวเลข (pure) =====
(function () {
  "use strict";

  const ODOL = window.__ODOL;

  // ช่องยอดฝาก/ถอนมีรูปแบบ "ยอดเงินรวม (จำนวนครั้ง)" เช่น "10 (1)" หรือ "1,234 (5)"
  //   ตัวเลขนำหน้า   = ยอดเงินรวม (บาท)
  //   ตัวเลขในวงเล็บ = จำนวนครั้ง  ← เกณฑ์ที่สเปกใช้จัดอันดับและตัดสิน <2 / ≥2
  function count(value) {
    if (!value) return 0;
    const s = String(value);
    const paren = s.match(/\(\s*([\d,]+)\s*\)/);
    if (paren) {
      const n = parseFloat(paren[1].replace(/,/g, ""));
      return isNaN(n) ? 0 : n;
    }
    // บางหน้าไม่มีวงเล็บ (ค่าเป็นตัวเลขล้วน) → ถือว่าทั้งก้อนคือจำนวนครั้ง
    const n = parseFloat(s.replace(/,/g, "").trim());
    return isNaN(n) ? 0 : n;
  }

  // ยอดเงินรวม = ตัวเลขนำหน้าวงเล็บ ใช้แสดงผลใน panel เท่านั้น ไม่ใช่เกณฑ์จัดอันดับ
  function amount(value) {
    if (!value) return 0;
    const m = String(value).replace(/,/g, "").match(/-?\d+(?:\.\d+)?/);
    return m ? parseFloat(m[0]) || 0 : 0;
  }

  function money(value) {
    if (!value) return 0;
    return parseFloat(String(value).replace(/,/g, "")) || 0;
  }

  // "2026-02-05 15:09:33" → epoch ms  อ่านไม่ได้/ไม่มีค่า → Infinity เพื่อให้ไป
  // อยู่ท้ายสุดตอนเรียง "เก่าสุดก่อน" (ไม่รู้เวลาสมัคร = ไม่ควรได้เปรียบ)
  function regTime(str) {
    if (!str) return Infinity;
    const t = Date.parse(String(str).replace(" ", "T"));
    return isNaN(t) ? Infinity : t;
  }

  ODOL.parse = { count, amount, money, regTime };
})();

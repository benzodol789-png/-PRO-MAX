// ===== แปลง plan item → ข้อความที่โชว์ใน log ของหน้าต่างอัตโนมัติ =====
// pure ล้วน ไม่แตะ DOM — ui-bulk.js เอาผลไปแปะเป็น element เท่านั้น
(function () {
  "use strict";

  const ODOL = window.__ODOL;

  const NO_LEVEL = "(ไม่มีระดับ)";

  // "#3 (SFP) → เก็งกำไร" หรือเหตุผลที่ข้าม
  function target(item) {
    if (item.skip) return item.reason || "ไม่แก้ไข";
    if (item.targetLabel) return (item.rankLabel || "") + " → " + item.targetLabel;
    return item.rankLabel || "-";
  }

  // จำนวนครั้งฝาก — เกณฑ์หลักของทั้งอันดับและกฎเก็งกำไร
  // คืนค่าว่างถ้ายังไม่ได้สแกน (ยังไม่รู้ตัวเลข)
  function facts(item) {
    if (item.depositCount === undefined) return "";
    return "ฝาก " + item.depositCount + " ครั้ง";
  }

  // บรรทัด "ก่อน / หลัง" ของระดับภายใน
  //   ก่อน  โผล่ทันทีที่สแกนบัญชีนั้นเสร็จ
  //   หลัง  โผล่หลังรันมาโครเสร็จเท่านั้น
  // คืน [{ kind: "before" | "after", text, title, unchanged }]
  function levels(item) {
    if (item.beforeLevel === undefined) return [];

    const out = [
      {
        kind: "before",
        text: "ก่อน: " + (item.beforeLevel || NO_LEVEL),
        title: item.beforeLevel || NO_LEVEL,
        unchanged: false,
      },
    ];

    if (item.afterLevel === undefined) return out;

    // ระดับไม่ขยับหลังรันมาโคร = สัญญาณว่าการตั้งค่าไม่ติด ต้องเห็นได้ทันทีใน log
    // (บัญชีที่ข้ามอยู่แล้วไม่นับ เพราะตั้งใจไม่แตะตั้งแต่แรก)
    const unchanged = !item.skip && item.afterLevel === item.beforeLevel;
    const after = item.afterLevel || NO_LEVEL;

    out.push({
      kind: "after",
      text: "หลัง: " + after + (unchanged ? "  ⚠️ ไม่เปลี่ยน" : ""),
      title: after,
      unchanged,
    });

    return out;
  }

  ODOL.planFormat = { target, facts, levels, NO_LEVEL };
})();

// ===== กติกาการจัดระดับทั้งหมดอยู่ในไฟล์นี้ =====
// pure logic ล้วน — ไม่แตะ DOM ไม่แตะ chrome.* รับ snapshot เข้า คืน plan ออก
// ถ้าเงื่อนไขทางธุรกิจเปลี่ยน ให้แก้ที่นี่ที่เดียว
//
// ── ขั้นที่ 1: จัดอันดับ "รวมทุกบัญชี" (บัญชี SFP นับรวมอยู่ในลำดับเดียวกัน) ──
//   1. จำนวนครั้งฝากมากกว่ามาก่อน (ไม่ใช่ยอดเงิน)
//   2. ฝากเท่ากัน → ลงทะเบียนเก่ากว่ามาก่อน
//   3. ยังเท่ากันอีก → แถวล่างกว่าในตารางผลค้นหามาก่อน
//   ไม่เทียบยอดถอนและโบนัส
//
// ── ขั้นที่ 2: ใส่ระดับตามอันดับ ──
//   กฎแรกสุด: บัญชีที่ระดับปัจจุบัน "อยู่นอกกลุ่มที่แก้ไขได้" (ดู MODIFIABLE_TAGS)
//   นับรวมในอันดับตามปกติ (กินตำแหน่ง) แต่ห้ามแตะทั้งระดับและป้ายกำกับ
//
//   กฎเก็งกำไรมาก่อนกฎอื่น: อันดับ 3 ขึ้นไป + ฝาก < 2 ครั้ง → [KGI] ชั้นเก็งกำไร
//   ใช้กับทุกบัญชี รวมบัญชีกลุ่ม SFP ด้วย (ยกเว้นตัวแรกของกลุ่ม SFP ที่ไม่แก้ไข)
//   และ [KGI] ต้องตั้ง "ป้ายกำกับการทำงาน" เป็นเก็งกำไรควบคู่กันเสมอ
//
//   ที่เหลือ — บัญชีกลุ่ม SFP (ระดับปัจจุบันเป็น [SFP] หรือ [LUS-SFP]):
//     ตัวแรกตามอันดับรวม  → ไม่แก้ไข (ถือว่าเทียบเท่า [LT])
//     ตัวที่ 2 เป็นต้นไป   → [LUS-SFP]
//   ที่เหลือ — บัญชีทั่วไป:
//     อันดับ 1        → [LT] ค่าเริ่มต้น
//     อันดับ 2        → [LUS] หลายยูสเซอร์  (เสมอ ไม่ดูจำนวนครั้งฝาก)
//     อันดับ 3 ขึ้นไป → [LUS] หลายยูสเซอร์  (ที่ไม่เข้ากฎเก็งกำไร คือฝาก ≥ 2 ครั้ง)
(function () {
  "use strict";

  const ODOL = window.__ODOL;

  // "กลุ่ม SFP" = บัญชีที่ระดับปัจจุบันอยู่ในตระกูลสล็อต/ปลา/ไพ่ ไม่ว่าจะเป็น
  // "[SFP] ... ทั่วไป" หรือ "[LUS-SFP] ... หลายยูส" — บัญชีที่เคยถูกจัดเป็น
  // [LUS-SFP] ไว้แล้วยังนับเป็นสมาชิกกลุ่มเดิม ไม่หลุดไปเป็นบัญชีทั่วไป
  //
  // จับแค่แท็กในวงเล็บเพื่อกันพลาดเรื่องช่องว่าง/ตัวสะกดในส่วนภาษาไทยและจีน
  // ("[SFP]" ไม่ใช่สตริงย่อยของ "[LUS-SFP]" เพราะตัวอักษรก่อน "SFP]" เป็น "-"
  // ไม่ใช่ "[" จึงต้องเช็คสองแท็กแยกกัน)
  const SFP_GENERAL_TAG = "[SFP]";
  const SFP_MULTI_TAG = "[LUS-SFP]";

  // ── ระดับที่ระบบแก้ไขได้ (whitelist) ──
  // ระบบจะแตะ (ตั้งระดับ/จัดการป้ายกำกับ) เฉพาะบัญชีที่ระดับปัจจุบันเป็น Default
  // (ไม่มีแท็ก) หรือมีแท็กใดแท็กหนึ่งในรายการนี้เท่านั้น — ระดับอื่นทั้งหมด เช่น
  // [CNT], [HDP], [LTR], [LUS-CSN2], [LUS-CSN], [LUS-SFPVIP], [MLPC], [MPM],
  // [PN], [SC], [TL], [TS], [VIP-1], [ZP], [CSN], [SCT], [SFP-PM] รวมถึงระดับใหม่ที่
  // ไม่รู้จัก จะถูก "นับรวมในอันดับแต่ไม่แก้" โดยอัตโนมัติ (whitelist ปลอดภัยกว่า
  // blacklist: BO เพิ่มระดับใหม่เมื่อไหร่ ระบบจะไม่เผลอไปแตะ)
  //
  // การเทียบใช้แท็กเต็มรวมวงเล็บปิด จึงไม่มีเคสชนกัน เช่น "[SFP]" ไม่ match
  // "[SFP-PM]" และ "[LUS-SFP]" ไม่ match "[LUS-SFPVIP]"
  const MODIFIABLE_TAGS = ["[LT]", "[LUS]", "[SFP]", "[LUS-SFP]", "[KGI]"];

  function isModifiable(account) {
    const level = String(account.levelText || "").trim();
    if (level.indexOf("[") === -1) return true; // ไม่มีแท็ก = Default/ยังไม่ตั้งระดับ
    return MODIFIABLE_TAGS.some((tag) => level.indexOf(tag) !== -1);
  }

  // ป้ายปุ่ม ต้องตรงกับ label ใน core/defaults.js และในหน้า options เป๊ะ ๆ
  // เพราะ buildPlan จับคู่ปุ่มด้วย label
  const LABEL = {
    lt: "เริ่มต้น", // [LT] ค่าเริ่มต้น
    lus: "หลายยูส", // [LUS] หลายยูสเซอร์
    kgi: "เก็งกำไร", // [KGI] ชั้นเก็งกำไร
    lusSfp: "สล็อต/ปลา/ไพ่หลายยูส", // [LUS-SFP] สล็อต/ปลา/ไพ่หลายยูส
  };

  // กฎเก็งกำไร: ตั้งแต่อันดับนี้เป็นต้นไป ถ้าฝากน้อยกว่า KGI_DEPOSIT_THRESHOLD ครั้ง
  // → [KGI]  (อันดับ 1 กับ 2 ไม่เข้ากฎนี้ไม่ว่าฝากกี่ครั้ง)
  const KGI_FROM_RANK = 3;
  const KGI_DEPOSIT_THRESHOLD = 2;

  // [KGI] ต้องตั้ง "ป้ายกำกับการทำงาน" เป็นเก็งกำไรควบคู่กับระดับเสมอ — เป็นกฎ
  // ธุรกิจ ไม่ใช่ตัวเลือก ถ้า config ของผู้ใช้ลบค่านี้ทิ้ง เราเติมกลับให้ที่นี่
  const KGI_OPERATION_LABEL = "เก็ง";

  function isSFP(account) {
    const level = account.levelText || "";
    return level.includes(SFP_GENERAL_TAG) || level.includes(SFP_MULTI_TAG);
  }

  function isArbitrage(pos, depositCount) {
    return pos >= KGI_FROM_RANK && depositCount < KGI_DEPOSIT_THRESHOLD;
  }

  // snapshot ของบัญชีที่อ่านไม่สำเร็จจะมีแต่ { error } — เติมค่าให้ครบทุกช่อง
  function normalize(name, snapshot) {
    const s = snapshot || {};
    return {
      name,
      levelText: s.levelText || "",
      depositCount: s.depositCount || 0,
      withdrawalCount: s.withdrawalCount || 0,
      bonusAmount: s.bonusAmount || 0,
      registeredAt: s.registeredAt || "",
      error: s.error,
    };
  }

  function labelForGeneralRank(pos, depositCount) {
    if (isArbitrage(pos, depositCount)) return LABEL.kgi;
    if (pos === 1) return LABEL.lt;
    return LABEL.lus; // อันดับ 2 เสมอ และอันดับ 3+ ที่ฝาก ≥ 2 ครั้ง
  }

  function compareRank(a, b) {
    return (
      b.depositCount - a.depositCount ||
      ODOL.parse.regTime(a.registeredAt) - ODOL.parse.regTime(b.registeredAt)
    );
  }

  // results: { [name]: snapshot }, names: ชื่อจากตาราง เรียงตามที่แสดง (บน → ล่าง),
  // buttons: ปุ่มจาก config
  // คืน plan ที่เรียงตามอันดับแล้ว: { name, rankLabel, targetLabel, def, skip, reason }
  //   skip = true → ไม่ต้องรันมาโครกับบัญชีนี้
  //   def         → นิยามปุ่มที่จะส่งให้ macro.runMacro (null = หาปุ่มไม่เจอใน config)
  function buildPlan(results, names, buttons) {
    const defs = buttons || [];

    function findDef(label) {
      const def = defs.find((b) => b.label === label) || null;
      if (def && label === LABEL.kgi && !def.operationLabelMatch) {
        return { ...def, operationLabelMatch: KGI_OPERATION_LABEL };
      }
      return def;
    }

    // กลับด้านก่อนเรียง: sort คงลำดับเดิมของตัวที่เท่ากัน แถวล่างกว่าจึงมาก่อน
    const ranked = names
      .map((name) => normalize(name, results[name]))
      .reverse()
      .sort(compareRank);

    const sfpTotal = ranked.filter(isSFP).length;
    let sfpSeen = 0;

    return ranked.map((account, i) => {
      const pos = i + 1; // อันดับรวม (1 = รายการแรก)

      // ข้อมูลที่ใช้ตัดสินอันดับ/ระดับ — ติดไปกับ plan เพื่อให้ log ตรวจย้อนได้ว่า
      // ทำไมบัญชีนี้ถึงได้ระดับนี้ โดยไม่ต้องเปิดหน้าบัญชีดูซ้ำ
      const facts = {
        beforeLevel: account.levelText,
        depositCount: account.depositCount,
        withdrawalCount: account.withdrawalCount,
        bonusAmount: account.bonusAmount,
        registeredAt: account.registeredAt,
      };

      // ระดับปัจจุบันอยู่นอกกลุ่มที่แก้ไขได้ — นับรวมในอันดับ (กินตำแหน่ง pos
      // ตามปกติ เหมือนบัญชีอื่น) แต่ห้ามแตะทั้งระดับและป้ายกำกับ — locked ให้
      // ฝั่งรันมาโครรู้ว่าห้ามแม้แต่ถอดป้ายที่ค้าง
      if (!isModifiable(account)) {
        return {
          ...facts,
          name: account.name,
          rankLabel: "#" + pos,
          skip: true,
          locked: true,
          reason: "ระดับนี้ไม่ต้องแก้ไข",
        };
      }

      if (isSFP(account)) {
        sfpSeen++;
        // SFP ตัวแรกตามอันดับรวม
        if (sfpSeen === 1) {
          return {
            ...facts,
            name: account.name,
            rankLabel: "#" + pos,
            skip: true,
            reason: sfpTotal <= 1 ? "SFP เดี่ยว - ไม่แก้ไข" : "SFP ตัวแรก - ไม่แก้ไข",
          };
        }
        // สมาชิกกลุ่ม SFP ที่เหลือโดนกฎเก็งกำไรเหมือนบัญชีทั่วไป — หลุดออกจาก
        // ตระกูล SFP ไปเป็น [KGI] ได้ถ้าอันดับ 3 ขึ้นไปและฝาก < 2 ครั้ง
        const targetLabel = isArbitrage(pos, account.depositCount) ? LABEL.kgi : LABEL.lusSfp;
        const def = findDef(targetLabel);
        return {
          ...facts,
          name: account.name,
          rankLabel: "#" + pos + " (SFP)",
          targetLabel,
          def,
          skip: !def,
        };
      }

      const targetLabel = labelForGeneralRank(pos, account.depositCount);
      const def = findDef(targetLabel);
      return { ...facts, name: account.name, rankLabel: "#" + pos, targetLabel, def, skip: !def };
    });
  }

  ODOL.ranking = {
    buildPlan,
    isSFP,
    isArbitrage,
    isModifiable,
    normalize,
    LABEL,
    MODIFIABLE_TAGS,
    SFP_GENERAL_TAG,
    SFP_MULTI_TAG,
    KGI_FROM_RANK,
    KGI_DEPOSIT_THRESHOLD,
    KGI_OPERATION_LABEL,
  };
})();

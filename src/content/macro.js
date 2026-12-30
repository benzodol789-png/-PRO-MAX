// ===== มาโครตั้งระดับในหน้าข้อมูลผู้เล่น =====
// runMacro(def, onStatus, user, isCancelled):
//   1) เปิดฟอร์มแก้ "ระดับภายใน" → พิมพ์ระดับลงช่อง "เลือกป้าย" → Enter →
//      กรอก "หมายเหตุ" → กด "ตกลง" → กด "ตกลง" ในหน้าต่างยืนยันที่ตามมา → รอจน
//      เห็นระดับบนหน้าเปลี่ยนเป็นเป้าหมายจริง ไม่เปลี่ยน = ลองใหม่ 1 รอบแล้วล้มเหลว
//   2) จัดการ "ป้ายกำกับการทำงาน" ให้ตรงเป้า: ปุ่มเก็งกำไรต้องมีป้าย ปุ่มอื่นต้อง
//      ไม่มีป้ายที่ระบบจัดการค้างอยู่ — ฟอร์มป้ายเป็น multi-select แบบ "สลับ"
//      (เลือกป้ายที่ติดอยู่แล้ว = ถอดออก) จึงต้องอ่านสถานะปัจจุบันก่อนเสมอ:
//      ใส่ซ้ำทั้งที่มีอยู่แล้วจะกลายเป็นการลบป้ายทิ้งโดยไม่ตั้งใจ
(function () {
  "use strict";

  const ODOL = window.__ODOL;

  function cfg() {
    return ODOL.config.get();
  }

  // ยูสที่มาโครกำลังแก้อยู่ (null = ว่าง) — ผู้ใช้คลิกไปบัญชีอื่นกลางทางได้ จากนั้นทุกช่องและฟอร์ม
  // บนหน้าเป็นของคนอื่น
  let account = null;

  function isOnAccount() {
    return ODOL.snapshot.usernameFromUrl() === account;
  }

  // ปุ่มดินสอของแต่ละช่องอยู่ใน .ant-input-suffix ของ wrapper เดียวกับ input
  function getEditButtonForField(fieldInputId) {
    const input = ODOL.dom.findVisibleById(fieldInputId);
    if (!input) return null;
    const wrapper = input.closest(".ant-input-affix-wrapper") || input.parentElement;
    return wrapper ? wrapper.querySelector(".ant-input-suffix button") : null;
  }

  function getVisibleModal() {
    return Array.from(document.querySelectorAll(".ant-modal")).find(ODOL.dom.isVisible) || null;
  }

  async function openFieldModal(fieldInputId) {
    const btn = await ODOL.dom.waitFor(() => getEditButtonForField(fieldInputId), {
      timeout: 8000,
      errorMessage: `ไม่พบปุ่มแก้ไข (id=${fieldInputId})`,
    });
    if (!isOnAccount()) throw new Error("หน้าเปลี่ยนไปเป็นบัญชีอื่นระหว่างทำ");
    btn.click();
    return ODOL.dom.waitFor(getVisibleModal, {
      timeout: 9000,
      errorMessage: "เปิดหน้าต่างแก้ไขไม่สำเร็จ (timeout)",
    });
  }

  async function waitForNoModal(timeout = 8000) {
    const deadline = Date.now() + timeout;
    while (Date.now() < deadline) {
      const anyModal = getVisibleModal();
      const anyConfirm = Array.from(document.querySelectorAll(".ant-modal-confirm")).some(
        ODOL.dom.isVisible
      );
      if (!anyModal && !anyConfirm) return;
      await ODOL.sleep(120);
    }
  }

  async function selectDropdownTag(modal, optionMatch) {
    const id = cfg().levelSelectInputId;
    const input =
      modal.querySelector(`#${CSS.escape(id)}`) || ODOL.dom.findVisibleById(id);
    if (!input) throw new Error(`ไม่พบช่อง "เลือกป้าย" (id=${id})`);

    // Enter ได้ตัวที่ไฮไลต์อยู่ — เห็นว่าเป็นตัวอื่น (BO ยังกรองรายการไม่เสร็จ หรือเมาส์ชี้ตัวอื่นอยู่) ให้รอ
    // ไม่กด ไม่งั้นลูกค้าได้ระดับผิด · มองไม่เห็นตัวไฮไลต์เลย = ไม่มีอะไรให้เทียบ กดตามเดิม
    const [want] = optionMatch.match(/\[[^\]]+\]/) || [optionMatch];
    const wrongOption = () => {
      const active = [...document.querySelectorAll(".ant-select-item-option-active")].filter(ODOL.dom.isVisible);
      return active.length > 0 && !active.some((o) => o.textContent.toLowerCase().includes(want.toLowerCase()));
    };
    const deadline = Date.now() + 5000;

    // ผู้ใช้คลิกไปแท็บ/หน้าต่างอื่นระหว่างรอ = ช่องเสีย focus แล้ว antd ปิดรายการและล้างคำที่
    // พิมพ์ กด Enter ตอนนั้นจะไม่ได้เลือกอะไรเลย — ให้พิมพ์ใหม่ (ดู blur ด้วยเพราะ antd ล้างคำช้ากว่า)
    // สลับแท็บถี่ ๆ โดนหลายครั้งติดกันได้ — ไม่ติดเลยก็ไม่กด Enter เพราะจะได้ตัวแรกของรายการแทน
    // ฟอร์มถูกส่งโดยไม่เปลี่ยนอะไร แล้วขั้นตรวจผลจะรายงานเองว่าไม่สำเร็จ
    for (let attempt = 1; attempt <= 10; attempt++) {
      let lostFocus = false;
      input.addEventListener("blur", () => { lostFocus = true; }, { once: true });
      input.click();
      input.focus();
      await ODOL.sleep(100);
      ODOL.dom.setInputValue(input, optionMatch);
      await ODOL.sleep(500); // รอ dropdown กรองรายการตามคำที่พิมพ์ก่อนกด Enter
      while (wrongOption() && !lostFocus && Date.now() < deadline) await ODOL.sleep(100);
      if (!lostFocus && input.value === optionMatch && !wrongOption()) return ODOL.dom.pressEnter(input);
    }
  }

  // หมายเหตุ = ระดับที่ตั้ง — คำค้นในหน้าตั้งค่าไม่มีชื่อภาษาจีน จึงต้องเขียนชื่อเต็มไว้ที่นี่
  const REMARKS = {
    "[LT]": "[LT] ค่าเริ่มต้น - 默认层",
    "[LUS]": "[LUS] หลายยูสเซอร์ - 多账号层",
    "[LUS-SFP]": "[LUS-SFP] สล็อต/ปลา/ไพ่หลายยูส - 电子捕鱼棋牌多账号",
    "[KGI]": "เก็งกำไร",
  };

  function remarkFor(def) {
    const optionMatch = String(def.optionMatch || "").trim();
    const [tag] = optionMatch.match(/\[[^\]]+\]/) || [""];
    // ถอดป้ายอย่างเดียว (ไม่ได้ตั้งระดับ) = ใช้ระดับที่บัญชีเป็นอยู่
    return (
      REMARKS[tag.toUpperCase()] || optionMatch || currentFieldText(cfg().levelDisplayInputId) || "ถอดป้ายกำกับ"
    );
  }

  function fillRemark(modal, remark) {
    const id = cfg().remarkInputId;
    const field = modal.querySelector(`#${CSS.escape(id)}`) || ODOL.dom.findVisibleById(id);
    if (!field) throw new Error(`ไม่พบช่อง "หมายเหตุ" (id=${id})`);
    field.focus();
    ODOL.dom.setInputValue(field, remark);
  }

  function findConfirmButton(root) {
    const text = cfg().confirmButtonText;
    return (
      Array.from(root.querySelectorAll("button")).find(
        (b) => ODOL.dom.isVisible(b) && (b.innerText || b.textContent || "").trim().includes(text)
      ) || null
    );
  }

  function clickConfirm(modal) {
    const target = findConfirmButton(modal);
    if (!target) {
      throw new Error(
        `ไม่พบปุ่ม "${cfg().confirmButtonText}" ในหน้าต่าง (ปรับข้อความปุ่มในหน้าตั้งค่า)`
      );
    }
    target.click();
  }

  // หน้าต่างยืนยันชั้นที่สองเป็น modal คนละตัวกับฟอร์ม — ต้องข้ามตัวฟอร์มเดิมไป
  async function clickFollowupConfirm(excludeModal, timeout = 5000) {
    const deadline = Date.now() + timeout;
    while (Date.now() < deadline) {
      const roots = Array.from(document.querySelectorAll(".ant-modal-confirm, .ant-modal"));
      for (const root of roots) {
        if (root === excludeModal || !ODOL.dom.isVisible(root)) continue;
        const btn = findConfirmButton(root);
        if (btn) {
          btn.click();
          return true;
        }
      }
      await ODOL.sleep(150);
    }
    return false;
  }

  // คลิกพื้นหลังมืดรอบฟอร์ม = BO ปิดฟอร์มทิ้ง ซึ่งโดนง่ายมากตอนวางแท็บคู่กันแล้วคลิกกลับมาที่
  // หน้าต่างนี้ — ระหว่างที่มาโครใช้ฟอร์มอยู่จึงไม่ให้คลิกนั้นไปถึง BO
  function ignoreClickOutside(e) {
    if (e.target.matches(".ant-modal-wrap")) e.stopPropagation();
  }

  async function runFieldEditFlow(fieldInputId, optionMatch, statusPrefix, remark, onStatus) {
    const status = (icon, msg) => onStatus && onStatus(`${icon} ${statusPrefix}: ${msg}`, "info");

    document.addEventListener("click", ignoreClickOutside, true);
    try {
      status("🖱️", "เปิดฟอร์ม...");
      const modal = await openFieldModal(fieldInputId);
      await ODOL.sleep(250);

      status("🏷️", `เลือก "${optionMatch}"...`);
      await selectDropdownTag(modal, optionMatch);
      await ODOL.sleep(250);

      status("📝", "กรอกหมายเหตุ...");
      fillRemark(modal, remark);
      await ODOL.sleep(250);

      status("✅", "ยืนยัน...");
      clickConfirm(modal);

      await ODOL.sleep(500);
      await clickFollowupConfirm(modal);
      await waitForNoModal();
    } finally {
      document.removeEventListener("click", ignoreClickOutside, true);
    }
  }

  // ค่าปัจจุบันของช่องบนหน้าผู้เล่น — คืน null เมื่อช่องยังไม่อยู่ใน DOM หรือหน้าที่เปิดอยู่เป็นของ
  // บัญชีอื่น (ต่างจาก "" ที่แปลว่าช่องมาแล้วแต่ไม่มีค่า)
  function currentFieldText(fieldInputId) {
    const input = isOnAccount() && ODOL.dom.findVisibleById(fieldInputId);
    return input ? String(input.value || "").trim() : null;
  }

  // รอให้ค่าบนหน้าเป็นไปตามที่คาดหลังกดยืนยัน — คืน false เมื่อครบเวลาแล้วยังไม่
  // เป็น (แปลว่าการแก้ไม่เกิดผลจริง ต้องรายงานตรง ๆ) — ไม่สนตัวพิมพ์เล็ก/ใหญ่ เพราะ
  // ช่องค้นของ antd ก็ไม่สน
  async function waitFieldState(fieldInputId, match, shouldHave, timeout) {
    const deadline = Date.now() + timeout;
    while (Date.now() < deadline) {
      const text = currentFieldText(fieldInputId);
      const has = text !== null && text.toLowerCase().includes(match.toLowerCase());
      if (text !== null && has === shouldHave) return true;
      await ODOL.sleep(250);
    }
    return false;
  }

  // BO รับฟอร์มที่เลือกระดับไม่ติดไปเฉย ๆ โดยไม่บอกอะไร จึงนับว่าสำเร็จเมื่อเห็นระดับบนหน้า
  // เป็นเป้าหมายจริงเท่านั้น — เทียบแค่แท็กในวงเล็บแบบเดียวกับ ranking.js
  async function setLevel(def, onStatus, isCancelled) {
    const fieldId = cfg().levelDisplayInputId;
    const optionMatch = String(def.optionMatch || "").trim();
    if (!optionMatch) throw new Error(`ปุ่ม "${def.label}" ยังไม่ได้ใส่คำค้นระดับในหน้าตั้งค่า`);
    const [tag] = optionMatch.match(/\[[^\]]+\]/) || [optionMatch];

    // สลับแท็บถี่หรือกด Esc กลางคัน ฟอร์มอาจถูกส่งเปล่าหรือถูกปิด — เปิดใหม่ได้อีกรอบ เพราะตั้ง
    // ระดับเดิมซ้ำไม่มีผลเสีย (ต่างจากฟอร์มป้ายที่เป็นแบบสลับ)
    for (let attempt = 1; ; attempt++) {
      let failure = new Error(`ระดับภายในไม่เปลี่ยนเป็น ${tag} (ค่าบนหน้าไม่เปลี่ยน)`);
      try {
        await runFieldEditFlow(fieldId, optionMatch, "ระดับภายใน", remarkFor(def), onStatus);
        if (await waitFieldState(fieldId, tag, true, 8000)) return;
      } catch (e) {
        failure = e;
      }
      if (attempt === 2 || isCancelled()) throw failure;
      await waitForNoModal(); // ฟอร์มเดิมอาจกำลังปิดอยู่
    }
  }

  // ===== ป้ายกำกับการทำงาน =====

  // หลังปิดฟอร์มระดับ หน้าอาจ re-render ช่องป้ายอยู่ — รอจนอ่านค่าเดิมได้ติดกัน
  // 2 ครั้งค่อยเชื่อ ไม่งั้นอาจอ่านเจอจังหวะช่องว่างชั่วคราวแล้วตัดสินใจผิดทาง
  async function readStableOperationLabelText(timeout = 5000) {
    const deadline = Date.now() + timeout;
    let last = null;
    let value = currentFieldText(cfg().operationLabelInputId);
    while (Date.now() < deadline) {
      if (value !== null && value === last) return value;
      last = value;
      await ODOL.sleep(250);
      value = currentFieldText(cfg().operationLabelInputId);
    }
    return value !== null ? value : "";
  }

  // ป้ายที่ปุ่มนี้ "ต้องมี" — ปุ่มเก็งกำไรต้องมีป้ายเสมอแม้ config จะลบค่าทิ้ง
  // (กฎธุรกิจเดียวกับที่ ranking.buildPlan เติมกลับให้ def)
  function effectiveWantedLabel(def) {
    const m = String(def.operationLabelMatch || "").trim();
    if (m) return m;
    if (ODOL.ranking && def.label === ODOL.ranking.LABEL.kgi) {
      return ODOL.ranking.KGI_OPERATION_LABEL;
    }
    return "";
  }

  // ป้ายทั้งหมดที่ระบบนี้เป็นคนจัดการ — ใช้ตัดสินว่าป้ายไหนถือว่า "ค้าง" แล้ว
  // ต้องถอดออกเมื่อบัญชีถูกตั้งเป็นระดับที่ไม่ใช้ป้ายนั้น (ป้ายอื่นของ BO ไม่แตะ)
  function managedOperationLabels() {
    const labels = [];
    (ODOL.config.buttons() || []).forEach((b) => {
      const m = String(b.operationLabelMatch || "").trim();
      if (m && labels.indexOf(m) === -1) labels.push(m);
    });
    const kgi = ODOL.ranking && ODOL.ranking.KGI_OPERATION_LABEL;
    if (kgi && labels.indexOf(kgi) === -1) labels.push(kgi);
    return labels;
  }

  // ตัดสินว่าต้องเปิดฟอร์มสลับป้ายอะไรบ้าง — pure เพื่อให้เทสต์ได้ตรง ๆ
  // คืน [{ match, action: "ใส่"|"ถอด" }] เรียงตามลำดับที่ควรทำ
  function planOperationLabelToggles(currentText, wantedLabel, managedLabels) {
    const text = String(currentText || "");
    const has = (label) => text.indexOf(label) !== -1;
    const toggles = [];
    if (wantedLabel && !has(wantedLabel)) toggles.push({ match: wantedLabel, action: "ใส่" });
    (managedLabels || []).forEach((label) => {
      if (label && label !== wantedLabel && has(label)) {
        toggles.push({ match: label, action: "ถอด" });
      }
    });
    return toggles;
  }

  // ปรับป้ายกำกับการทำงานให้ตรงเป้าของปุ่ม: อ่านสถานะจริงก่อน แล้วเปิดฟอร์ม
  // เฉพาะเมื่อต้องเปลี่ยนจริง (มีอยู่แล้ว/ไม่มีอยู่แล้ว = ไม่แตะ กันการสลับพลาด)
  async function syncOperationLabel(def, onStatus) {
    const wanted = effectiveWantedLabel(def);
    const current = await readStableOperationLabelText();
    // เปิดบัญชีอื่นค้างอยู่ = อ่านไม่ได้ ไม่ใช่ "ไม่มีป้าย" — ใส่ซ้ำจะกลายเป็นถอดออก
    if (!isOnAccount()) throw new Error("หน้าเปลี่ยนไปเป็นบัญชีอื่นระหว่างทำ");
    const toggles = planOperationLabelToggles(current, wanted, managedOperationLabels());

    if (toggles.length === 0) {
      if (wanted && onStatus) {
        onStatus(`🏷️ ป้ายกำกับ "${wanted}" มีอยู่แล้ว — ไม่แตะ`, "info");
      }
      return;
    }

    for (const t of toggles) {
      await ODOL.sleep(700);
      await runFieldEditFlow(
        cfg().operationLabelInputId,
        t.match,
        `ป้ายกำกับ (${t.action})`,
        remarkFor(def),
        onStatus
      );

      const shouldHave = t.action === "ใส่";
      if (!(await waitFieldState(cfg().operationLabelInputId, t.match, shouldHave, 6000))) {
        throw new Error(
          `ป้ายกำกับ "${t.match}" ${shouldHave ? "ใส่ไม่สำเร็จ" : "ถอดไม่สำเร็จ"} (ค่าบนหน้าไม่เปลี่ยน)`
        );
      }
    }
  }

  // onStatus(msg, type) — type คือ 'info' | 'success' | 'error'
  // คืน { ok: true } เมื่อสำเร็จ หรือ { ok: false, error } เมื่อล้มเหลว
  async function runOnAccount(user, onStatus, job) {
    let owned = false;
    try {
      if (account !== null) throw new Error("แท็บนี้กำลังตั้งระดับอีกบัญชีอยู่");
      account = user;
      owned = true;
      await job();
      return { ok: true };
    } catch (err) {
      if (onStatus) onStatus(`❌ ${err.message}`, "error");
      console.error("[ODOL] macro failed", err);
      return { ok: false, error: err.message };
    } finally {
      if (owned) account = null;
    }
  }

  // ถอดป้ายที่ระบบจัดการซึ่งค้างอยู่ออก โดยไม่แตะระดับ — ใช้กับบัญชีที่กติกา
  // สั่ง "ข้าม" การตั้งระดับ แต่ดันมีป้ายเก็งกำไรติดอยู่ (ป้ายนี้ต้องมีเฉพาะ
  // ระดับเก็งกำไรเท่านั้น) ต้องเรียกตอนอยู่บนหน้าข้อมูลผู้เล่นของบัญชีนั้น
  function removeManagedOperationLabels(onStatus, user = ODOL.snapshot.usernameFromUrl()) {
    return runOnAccount(user, onStatus, () =>
      syncOperationLabel({ label: "", operationLabelMatch: "" }, onStatus)
    );
  }

  // user = ยูสที่ผู้เรียกเปิดไว้ให้แก้ (ไม่ส่งมา = บัญชีที่เปิดอยู่ตอนนี้)
  // isCancelled = ผู้ใช้กดหยุดแล้วหรือยัง — หยุดแล้วไม่เปิดฟอร์มระดับรอบสอง
  function runMacro(def, onStatus, user = ODOL.snapshot.usernameFromUrl(), isCancelled = () => false) {
    return runOnAccount(user, onStatus, async () => {
      await setLevel(def, onStatus, isCancelled);
      await syncOperationLabel(def, onStatus);
      if (onStatus) onStatus(`✓ ตั้งค่า "${def.label}" เรียบร้อย`, "success");
    });
  }

  ODOL.macro = {
    runMacro,
    removeManagedOperationLabels,
    managedOperationLabels,
    planOperationLabelToggles,
  };
})();

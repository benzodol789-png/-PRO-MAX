// ===== หน้าต่าง "ตั้งระดับอัตโนมัติ": สแกนตาราง → จัดอันดับ → ไล่ตั้งระดับ =====
// โมดูลนี้คุมแค่ลำดับงานกับการแสดงผล ส่วนกติกาว่าใครได้ระดับอะไรอยู่ใน
// core/ranking.js ทั้งหมด
(function () {
  "use strict";

  const ODOL = window.__ODOL;

  let names = []; // ชื่อลูกค้าตามลำดับที่อ่านจากตาราง
  let results = {}; // name -> snapshot ที่เก็บระหว่างสแกน
  let plan = []; // ผลลัพธ์การจัดอันดับ พร้อมระดับเป้าหมายของแต่ละบัญชี
  let statusMap = {}; // name -> { status, statusType } — อยู่รอดข้ามการ rebuild plan
  let runToken = 0; // เพิ่มค่าทุกครั้งที่เริ่มสแกน/รัน เพื่อให้ loop เก่ารู้ตัวว่าถูกแทนที่แล้ว
  let caseName = ""; // เคสที่เป็นเจ้าของรายการด้านล่าง
  let panelEl = null;

  function reset() {
    names = [];
    results = {};
    plan = [];
    statusMap = {};
    caseName = "";
  }

  function ensurePanel() {
    if (panelEl && document.body.contains(panelEl)) return panelEl;

    panelEl = document.createElement("div");
    panelEl.id = "tp-bulk-panel";
    panelEl.className = "tp-bulk-panel";
    panelEl.style.display = "none";
    panelEl.innerHTML =
      '<div class="tp-bulk-header"><span>⚙️ ตั้งระดับอัตโนมัติ</span><span class="tp-bulk-close-btn">✕</span></div>';
    panelEl.appendChild(createCaseForm());
    document.body.appendChild(panelEl);

    panelEl.addEventListener("click", (e) => {
      e.stopPropagation();
      if (e.target.closest(".tp-bulk-close-btn")) toggle(false);
    });

    return panelEl;
  }

  // เหนือช่องใส่ชื่อ — render() วาดใหม่เฉพาะส่วนใต้ช่องนั้น แถบนี้จึงไม่ถูกลบ
  function addNotice(el) {
    ensurePanel().querySelector(".tp-bulk-header").after(el);
  }

  let closedByUser = false;

  function toggle(force) {
    const el = ensurePanel();
    const show = force !== undefined ? force : el.style.display === "none";
    closedByUser = !show;
    el.style.display = show ? "flex" : "none";
    if (show) render();
  }

  // เข้าหน้าตารางแล้วเปิดเอง — ปิดด้วย ✕ แล้วไม่เด้งกลับมาจนกว่าจะเปิดเอง เริ่มเคส หรือโหลดหน้าใหม่
  function openOnListPage() {
    if (closedByUser || !ODOL.customerTable.isOnMainListPage()) return;
    if (ensurePanel().style.display === "none") toggle(true);
  }

  function addCell(row, className, text, title) {
    if (!text) return;
    const el = document.createElement("span");
    el.className = className;
    el.textContent = text;
    if (title) el.title = title;
    row.appendChild(el);
  }

  function buildRow(item) {
    const row = document.createElement("div");
    row.className = "tp-bulk-row";
    row.dataset.bulkName = item.name;

    const meta = statusMap[item.name] || {};
    const statusType = item.statusType || meta.statusType;

    addCell(row, "tp-bulk-name", item.name);
    addCell(row, "tp-bulk-target", ODOL.planFormat.target(item));
    addCell(row, "tp-bulk-facts", ODOL.planFormat.facts(item));

    ODOL.planFormat.levels(item).forEach((line) => {
      const cls =
        "tp-bulk-level tp-bulk-level-" + line.kind + (line.unchanged ? " tp-bulk-level-unchanged" : "");
      addCell(row, cls, line.text, line.title);
    });

    addCell(
      row,
      "tp-bulk-status" + (statusType === "error" ? " tp-bulk-status-error" : ""),
      item.status || meta.status || ""
    );

    return row;
  }

  // ===== ฟอร์ม "ทำทีละเคส" =====
  // มีได้หลายใบ (ในหน้าต่างนี้ และใน sidebar ซ้าย) — ทุกใบสั่งงานเดียวกันและโชว์สถานะเดียวกัน
  // จำทุกใบไว้แทนการค้นจากหน้าเว็บ: BO ถอด sidebar ออกชั่วคราวได้ ใบที่หลุดอยู่ก็ต้องอัปเดตด้วย
  const caseForms = [];
  let nameEdited = false; // ผู้ใช้แก้ช่องชื่อเอง หลังจากที่เราเติมชื่อที่ฝากข้ามหน้ามาให้

  function createCaseForm() {
    const form = document.createElement("form");
    form.className = "tp-bulk-case";
    form.innerHTML =
      '<div class="tp-bulk-case-head">🔎 ทำทีละเคส</div>' +
      '<div class="tp-bulk-case-row">' +
      '<input class="tp-bulk-case-input" type="text" required autocomplete="off" aria-label="ชื่อลูกค้า" placeholder="ชื่อลูกค้า 1 ชื่อ">' +
      '<button class="tp-bulk-btn tp-bulk-case-start-btn" type="submit"></button>' +
      '<button class="tp-bulk-btn tp-bulk-case-stop-btn" type="button">⏹ หยุด</button>' +
      "</div>" +
      '<div class="tp-bulk-case-status" role="status"></div>';

    // submit ครอบทั้งกดปุ่ม ▶️ และกด Enter ในช่องชื่อ
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      e.stopPropagation();
      startCase(form.querySelector(".tp-bulk-case-input").value.trim());
    });
    form.querySelector(".tp-bulk-case-stop-btn").addEventListener("click", () => ODOL.queue.stop());
    form.addEventListener("input", () => { nameEdited = true; });

    caseForms.push(form);
    renderCase(form);
    return form;
  }

  function fillCaseInputs(value) {
    caseForms.forEach((form) => { form.querySelector(".tp-bulk-case-input").value = value; });
  }

  function renderCase(form) {
    const { name, status, note } = ODOL.queue.getState();
    const active = ODOL.queue.isActive();
    const input = form.querySelector(".tp-bulk-case-input");
    const startBtn = form.querySelector(".tp-bulk-case-start-btn");

    // ล็อกช่องระหว่างมีงานวิ่ง — มาโครแย่ง focus ไปช่องของ BO ถ้าผู้ใช้พิมพ์ค้างอยู่
    // ตัวอักษรจะหลุดไปลงฟอร์มตั้งระดับ
    input.disabled = active;
    if (active) input.value = name;
    startBtn.disabled = active;
    startBtn.textContent = active ? "⏳ กำลังทำ..." : "▶️ ทำเคสนี้";
    form.querySelector(".tp-bulk-case-stop-btn").disabled = !active;

    const line = form.querySelector(".tp-bulk-case-status");
    line.className = "tp-bulk-case-status tp-bulk-case-status-" + status;
    line.textContent = name ? name + " · " + note : "";
  }

  function render() {
    const el = ensurePanel();
    const form = el.querySelector(".tp-bulk-case");

    caseForms.forEach(renderCase);

    // หัว panel กับช่องใส่ชื่อไม่ถูกสร้างใหม่ ผู้ใช้จึงพิมพ์ค้างไว้ได้ — วาดใหม่เฉพาะส่วนใต้นั้น
    while (form.nextSibling) form.nextSibling.remove();

    const list = document.createElement("div");
    list.className = "tp-bulk-list";

    if (plan.length > 0 || names.length > 0) {
      // ผลของเคสค้างอยู่หลังจบเพื่อให้ตรวจ — ติดป้ายบอกว่าเป็นของเคสไหน
      if (caseName) {
        const label = document.createElement("div");
        label.className = "tp-bulk-group-label";
        label.textContent = "เคส: " + caseName;
        el.appendChild(label);
      }

      // ระหว่างสแกน (ยังไม่มี plan) โชว์ระดับเดิมของบัญชีที่อ่านไปแล้วไปก่อน
      const rows =
        plan.length > 0
          ? plan
          : names.map((n) => ({ name: n, beforeLevel: (results[n] || {}).levelText }));
      rows.forEach((item) => list.appendChild(buildRow(item)));
    }

    el.appendChild(list);
  }

  function setRowStatus(name, text, statusType) {
    statusMap[name] = { status: text, statusType };
    const item = plan.find((p) => p.name === name);
    if (item) {
      item.status = text;
      item.statusType = statusType;
    }
    render();
  }

  function setRowAfterLevel(name, afterLevel) {
    const item = plan.find((p) => p.name === name);
    if (item) item.afterLevel = afterLevel;
    render();
  }

  // ===== ทำทีละเคส =====

  // ทางเข้าเดียวของทั้งปุ่ม ▶️/Enter และงานที่ฝากข้ามหน้ามา (again = ดู queue.js)
  async function startCase(name, again) {
    if (!name || ODOL.queue.isActive()) return;
    if (!ODOL.customerTable.isOnMainListPage()) {
      ODOL.nav.goToMainListPage("case", { name });
      return;
    }

    runToken++; // เคสที่ฝากข้ามหน้ามาอาจยังรอตารางอยู่ — ห้ามโผล่มาทำทีหลังเคสนี้
    reset();
    caseName = name;
    toggle(true); // สั่งจาก sidebar ก็ต้องเห็นผลรายยูส ซึ่งอยู่ในหน้าต่างนี้ที่เดียว

    const { status } = await ODOL.queue.run(name, again);
    // สำเร็จ = เคลียร์ช่องรอชื่อถัดไป / ไม่สำเร็จ = คงชื่อไว้ให้แก้คำผิดหรือกดซ้ำได้เลย
    if (status === "done") fillCaseInputs("");
  }

  // ===== สแกน =====

  // ไม่ alert/navigate เอง ผู้เรียก (queue.js) ตัดสินใจ
  async function scanOnce() {
    if (!ODOL.customerTable.isOnMainListPage()) return { ok: false, reason: "not-on-list" };

    names = ODOL.customerTable.getNames();
    if (names.length === 0) return { ok: false, reason: "empty-table" };

    results = {};
    plan = [];
    statusMap = {};
    render();

    const myToken = ++runToken;
    const outcome = await runScan(myToken);
    const failedNames = names.filter((n) => results[n] && results[n].error);
    return { ok: outcome === "done", reason: outcome, names: names.slice(), failedNames };
  }

  async function runScan(myToken) {
    for (const name of names) {
      if (runToken !== myToken) return "superseded"; // ถูกแทนที่ด้วยการสแกน/รันรอบใหม่

      setRowStatus(name, "🖱️ กำลังเปิด...", "info");
      let opened = false;
      try {
        await ODOL.nav.openCustomerByName(name);
        opened = true;
        ODOL.accounts.scan(); // ให้ panel ซ้ายรับรู้แท็บเสมือนที่เพิ่งเปิด

        results[name] = await ODOL.snapshot.getWhenLoaded();
        setRowStatus(name, "✅ อ่านข้อมูลแล้ว", "success");
      } catch (e) {
        results[name] = { error: e.message };
        setRowStatus(name, "❌ " + e.message, "error");
      }

      if (opened && !(await backToList(name, "หยุดสแกน"))) return "stuck";
    }

    if (runToken !== myToken) return "superseded";
    plan = ODOL.ranking.buildPlan(results, names, ODOL.config.buttons());

    // แนบป้ายกำกับการทำงานที่เห็นตอนสแกนไว้กับ plan — ขั้นตั้งระดับใช้ตัดสินว่า
    // บัญชีที่ "ข้าม" มีป้ายเก็งกำไรค้างที่ต้องเปิดเข้าไปถอดไหม
    plan.forEach((p) => {
      const snap = results[p.name];
      p.opLabelText = (snap && snap.operationLabelText) || "";
    });

    render();
    return "done";
  }

  // มีป้ายที่ระบบนี้จัดการ (เช่นเก็งกำไร) ติดอยู่ในข้อความป้ายที่เห็นตอนสแกนไหม
  function hasManagedOperationLabel(text) {
    const value = String(text || "");
    if (!value) return false;
    return ODOL.macro.managedOperationLabels().some((label) => value.indexOf(label) !== -1);
  }

  // ===== รันจริง =====

  // ตั้งระดับตาม plan แบบ await ได้ — คู่กับ scanOnce (ดูคอมเมนต์ด้านบน)
  // failedNames = บัญชีที่มาโครตั้งระดับไม่สำเร็จ ให้ผู้เรียกตัดสินใจว่ากลุ่มนี้
  // "เรียบร้อยจริง" หรือไม่ (loop ทำครบ ≠ ทุกบัญชีสำเร็จ)
  async function runOnce() {
    if (plan.length === 0) return { ok: false, reason: "no-plan" };

    render();

    const myToken = ++runToken;
    const outcome = await runPlan(myToken);
    const failedNames = plan.filter((p) => p.macroFailed).map((p) => p.name);
    return { ok: outcome === "done", reason: outcome, failedNames };
  }

  async function runPlan(myToken) {
    for (const item of plan) {
      if (runToken !== myToken) return "superseded";

      if (item.skip || !item.def) {
        // ระดับของบัญชีนี้ไม่ถูกแตะตามกติกา — แต่ป้ายเก็งกำไรต้องมีเฉพาะระดับ
        // เก็งกำไรเท่านั้น ถ้าตอนสแกนเห็นป้ายที่ระบบจัดการค้างอยู่ ต้องเปิดเข้า
        // ไปถอดออกด้วย — ยกเว้นบัญชี locked (ระดับอยู่นอกกลุ่มที่แก้ไขได้)
        // ที่ห้ามแตะทุกอย่างรวมถึงป้ายด้วย
        if (item.locked || !hasManagedOperationLabel(item.opLabelText)) {
          item.afterLevel = item.beforeLevel; // ไม่ได้แตะ ระดับหลังจึงเท่าเดิม
          setRowStatus(item.name, item.reason ? "⏭️ " + item.reason : "⏭️ ข้าม", "info");
          continue;
        }

        setRowStatus(item.name, "🖱️ กำลังเปิด (ถอดป้ายกำกับที่ค้าง)...", "info");
        let openedForLabel = false;
        try {
          const user = await ODOL.nav.openCustomerByName(item.name);
          openedForLabel = true;
          ODOL.accounts.scan();
          await ODOL.sleep(1500); // รอฟอร์มข้อมูลผู้เล่น render ครบก่อนเริ่มมาโคร (เผื่อเครื่องช้า)

          item.beforeLevel = ODOL.snapshot.getCurrentLevelText();
          item.afterLevel = item.beforeLevel; // ระดับไม่ถูกแตะ มีแต่ป้ายที่เปลี่ยน

          const result = await ODOL.macro.removeManagedOperationLabels(
            (msg, type) => setRowStatus(item.name, msg, type),
            user
          );
          if (result && result.ok) {
            setRowStatus(
              item.name,
              (item.reason ? "⏭️ " + item.reason + " · " : "") + "✓ ถอดป้ายกำกับที่ค้างแล้ว",
              "success"
            );
          } else {
            item.macroFailed = true;
            setRowStatus(item.name, "❌ " + (result && result.error), "error");
          }
        } catch (e) {
          item.macroFailed = true;
          setRowStatus(item.name, "❌ " + e.message, "error");
        }

        if (openedForLabel && !(await backToList(item.name, "หยุดทำงาน"))) return "stuck";
        continue;
      }

      setRowStatus(item.name, "🖱️ กำลังเปิด...", "info");
      let opened = false;
      try {
        const user = await ODOL.nav.openCustomerByName(item.name);
        opened = true;
        ODOL.accounts.scan();
        await ODOL.sleep(1500); // รอฟอร์มข้อมูลผู้เล่น render ครบก่อนเริ่มมาโคร (เผื่อเครื่องช้า)

        // อ่านระดับสดจากหน้าอีกครั้งแทนที่จะเชื่อค่าตอนสแกน — บัญชีอาจถูกแก้จากที่
        // อื่นระหว่างที่ยังไม่ถึงคิว
        item.beforeLevel = ODOL.snapshot.getCurrentLevelText();
        if (!ODOL.ranking.isModifiable({ levelText: item.beforeLevel })) {
          throw new Error("ระดับตอนนี้เป็นระดับที่ล็อกไว้ — ไม่ตั้งทับ");
        }

        setRowStatus(item.name, `⏳ กำลังตั้งค่า "${item.def.label}"...`, "info");
        const result = await ODOL.macro.runMacro(
          item.def,
          (msg, type) => setRowStatus(item.name, msg, type),
          user,
          () => runToken !== myToken
        );

        if (result && result.ok) {
          setRowAfterLevel(item.name, ODOL.snapshot.getCurrentLevelText());
          setRowStatus(item.name, `✓ ตั้งค่า "${item.def.label}" เรียบร้อย`, "success");
        } else {
          item.macroFailed = true;
          setRowAfterLevel(item.name, ODOL.snapshot.getCurrentLevelText());
          setRowStatus(item.name, "❌ " + (result && result.error), "error");
        }
      } catch (e) {
        item.macroFailed = true;
        setRowStatus(item.name, "❌ " + e.message, "error");
      }

      if (opened && !(await backToList(item.name, "หยุดทำงาน"))) return "stuck";
    }

    if (runToken !== myToken) return "superseded";
    render();
    return "done";
  }

  // ตั้งระดับ "ยูสเดียว" บนหน้าผู้เล่นที่เปิดอยู่แล้ว — เคสค้นชื่อแล้ว BO เด้งตรง
  // ไป /20106 โดยไม่แวะตาราง /311792 (ลูกค้ามียูสเดียว จึงไม่มีผลค้นหาให้สแกน
  // เป็นกลุ่ม) ทำครบวงจรบนหน้านี้: อ่านข้อมูล → จัดอันดับบัญชีเดียว → ตั้งระดับ
  // หรือถอดป้ายค้างตามกติกาเดียวกับ runPlan ทุกอย่าง
  // ไม่ navigate เอง — ผู้เรียก (queue.js) เป็นคนพากลับตารางแล้วเรียก finishGroup ต่อ
  async function runSingleHere(name) {
    if (!ODOL.snapshot.isOnPlayerPage()) return { ok: false, reason: "not-on-player" };
    const user = ODOL.snapshot.usernameFromUrl();

    names = [name];
    results = {};
    plan = [];
    statusMap = {};
    render();

    const myToken = ++runToken;
    ODOL.accounts.scan(); // ให้ panel ซ้ายรับรู้แท็บเสมือนที่ BO เปิดให้เอง
    await ODOL.sleep(1500); // รอฟอร์มข้อมูลผู้เล่น render ครบ เท่าจังหวะเปิดจากตาราง
    if (runToken !== myToken) return { ok: false, reason: "superseded" };

    try {
      results[name] = await ODOL.snapshot.getWhenLoaded();
    } catch (e) {
      results[name] = { error: e.message };
    }
    if (runToken !== myToken) return { ok: false, reason: "superseded" };

    if (results[name].error) {
      render();
      return { ok: false, reason: "scan-failed", error: results[name].error };
    }

    plan = ODOL.ranking.buildPlan(results, names, ODOL.config.buttons());
    if (plan.length === 0) {
      render();
      return { ok: false, reason: "no-plan" };
    }
    plan.forEach((p) => {
      const snap = results[p.name];
      p.opLabelText = (snap && snap.operationLabelText) || "";
    });

    render();

    const item = plan[0];

    if (item.skip || !item.def) {
      // ยูสเดียวปกติได้อันดับ 1 → ตั้ง [LT] เสมอ — เข้าทางนี้เฉพาะระดับที่กติกา
      // สั่งไม่แตะ (SFP เดี่ยว/ระดับล็อก) เหลือแค่ถอดป้ายที่ระบบจัดการซึ่งค้างอยู่
      item.afterLevel = item.beforeLevel;
      if (item.locked || !hasManagedOperationLabel(item.opLabelText)) {
        setRowStatus(item.name, item.reason ? "⏭️ " + item.reason : "⏭️ ข้าม", "info");
        render();
        return { ok: true, reason: "done", skipped: true, skipReason: item.reason || "" };
      }

      const removed = await ODOL.macro.removeManagedOperationLabels(
        (msg, type) => setRowStatus(item.name, msg, type),
        user
      );
      if (runToken !== myToken) return { ok: false, reason: "superseded" };
      if (!(removed && removed.ok)) {
        item.macroFailed = true;
        setRowStatus(item.name, "❌ " + (removed && removed.error), "error");
        render();
        return { ok: false, reason: "macro-failed", error: removed && removed.error };
      }
      setRowStatus(
        item.name,
        (item.reason ? "⏭️ " + item.reason + " · " : "") + "✓ ถอดป้ายกำกับที่ค้างแล้ว",
        "success"
      );
      render();
      return { ok: true, reason: "done", skipped: true, skipReason: item.reason || "" };
    }

    // อ่านระดับสดจากหน้าแทนค่าตอนสแกน — ท่าเดียวกับ runPlan
    item.beforeLevel = ODOL.snapshot.getCurrentLevelText();
    setRowStatus(item.name, `⏳ กำลังตั้งค่า "${item.def.label}"...`, "info");

    const result = await ODOL.macro.runMacro(
      item.def,
      (msg, type) => setRowStatus(item.name, msg, type),
      user,
      () => runToken !== myToken
    );
    if (runToken !== myToken) return { ok: false, reason: "superseded" };

    if (!(result && result.ok)) {
      item.macroFailed = true;
      setRowAfterLevel(item.name, ODOL.snapshot.getCurrentLevelText());
      setRowStatus(item.name, "❌ " + (result && result.error), "error");
      render();
      return { ok: false, reason: "macro-failed", error: result && result.error };
    }

    setRowAfterLevel(item.name, ODOL.snapshot.getCurrentLevelText());
    setRowStatus(item.name, `✓ ตั้งค่า "${item.def.label}" เรียบร้อย`, "success");
    render();
    return { ok: true, reason: "done", skipped: false, label: item.def.label };
  }

  // ทำครบทุกบัญชีแล้ว: ปิดบัญชีที่เปิดค้างทั้งหมด
  // แยกจาก runPlan เป็นขั้นที่ await ได้ เพื่อให้การทำทีละเคสปิดกลุ่มให้เสร็จก่อนบอกว่า
  // จบเคส (เดิมเป็น setTimeout fire-and-forget ซึ่งแข่งกับงานถัดไปได้)
  // ผลรายยูสค้างไว้ให้ตรวจ · ถ้ามีงานใหม่เริ่มระหว่างรอ ห้ามปิดแท็บของเจ้าของใหม่เด็ดขาด
  async function finishGroup() {
    const myToken = runToken;
    await ODOL.sleep(800);
    if (runToken !== myToken) return;
    try {
      await ODOL.accounts.closeAll();
    } catch (e) {
      // ปิดแท็บพลาดไม่ใช่เหตุให้ panel ค้าง — เคลียร์ต่อตามปกติ
    }
    if (runToken !== myToken) return;
    render();
  }

  // มีบัญชีที่ตั้งไม่สำเร็จ ทั้งที่ระดับบนหน้าไม่ใช่ตัวเดิมแล้วไหม (เช่นได้ระดับผิดตัว)
  function failedAfterChange() {
    return plan.some((p) => p.macroFailed && p.afterLevel !== undefined && p.afterLevel !== p.beforeLevel);
  }

  // สั่งให้ loop สแกน/รันที่ค้างอยู่หลุดเองที่ checkpoint ถัดไป (ใช้ตอนกดหยุดเคส)
  function stopCurrent() {
    runToken++;
  }

  // กลับไปหน้าตาราง — คืน false ถ้าไปต่อไม่ได้ (ผู้เรียกต้องหยุด loop)
  async function backToList(name, stopReason) {
    try {
      await ODOL.nav.goBackToList();
      return true;
    } catch (e) {
      setRowStatus(name, "❌ กลับตารางไม่สำเร็จ " + stopReason, "error");
      return false;
    }
  }

  // ===== งานที่ฝากไว้ก่อนข้ามหน้า =====

  function resumePendingAction() {
    const pending = ODOL.nav.takePendingAction();
    if (!pending || !ODOL.customerTable.isOnMainListPage()) return;

    toggle(true);
    if (pending.action !== "case" || !pending.state) return;

    const { name, again } = pending.state;
    // ไม่รอตาราง: ช่องใส่ชื่อต้องล็อกทันที ถ้าผู้ใช้สั่งเคสอื่นก่อน เคสที่พลาดจะหายไปเงียบ ๆ
    if (again) return startCase(name, again);
    fillCaseInputs(name);
    nameEdited = false;

    // ระหว่างรอ ผู้ใช้อาจสั่งเคสอื่นไปแล้ว หรือ BO เด้งไปหน้าล็อกอิน (ถ้าไม่เลิกจะพากลับมาวนไม่จบ)
    const myToken = runToken;
    ODOL.customerTable.waitForTable(() => {
      if (runToken === myToken && ODOL.customerTable.isOnMainListPage() && !nameEdited) startCase(name, again);
    });
  }

  ODOL.bulk = {
    addNotice,
    toggle,
    openOnListPage,
    createCaseForm,
    scanOnce,
    runOnce,
    runSingleHere,
    finishGroup,
    failedAfterChange,
    stopCurrent,
    resumePendingAction,
    render,
  };
})();

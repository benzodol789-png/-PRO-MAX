// ===== ทำทีละเคส: 1 ชื่อลูกค้า → ค้นหา → สแกน → ตั้งระดับ แล้วหยุดรอชื่อถัดไป =====
// (ชื่อไฟล์มาจากตอนที่ยังเป็นคิวหลายชื่อ)
// โมดูลนี้เก็บ state ของเคสล่าสุดและคุมลำดับงานเท่านั้น ไม่มี DOM — การวาดผลอยู่ใน
// ui-bulk.js (สมัครฟังผ่าน onChange เหมือน accounts.js) ส่วนการค้นหา/สแกน/ตั้งระดับ
// เรียกผ่าน ODOL.search และ ODOL.bulk ตอน runtime
(function () {
  "use strict";

  const ODOL = window.__ODOL;

  // status: idle | running | done | notfound | error | stopped
  let state = { name: "", status: "idle", note: "" };
  let stopping = false; // ผู้ใช้กดหยุด — work() เห็นแล้วต้องเลิกที่จุดตรวจถัดไป
  let wasHidden = false; // แท็บถูกซ่อนระหว่างทำเคสนี้
  document.addEventListener("visibilitychange", () => { wasHidden = wasHidden || document.hidden; });
  const listeners = [];

  function setState(changes) {
    state = { ...state, ...changes };
    listeners.forEach((fn) => fn());
  }

  function isActive() {
    return state.status === "running";
  }

  // ทำ 1 เคสจนจบแล้วคืน state สุดท้าย — ผู้เรียก (startCase ใน ui-bulk.js) ต้องเช็ค
  // มาก่อนแล้วว่าอยู่หน้าตาราง และไม่มีงานสแกน/ตั้งระดับอื่นวิ่งอยู่
  // again = รอบที่ทำใหม่ให้เอง (ดูข้างล่าง)
  async function run(name, again) {
    stopping = false;
    wasHidden = document.hidden;
    setState({ name, status: "running", note: again ? "🔁 รอบก่อนไม่สำเร็จ กำลังทำใหม่..." : "🔎 กำลังค้นหา..." });

    let result; // ว่าง = ผู้ใช้สั่งหยุดก่อนได้ผล
    try {
      if (again) { // หน้าเพิ่งโหลดใหม่ ช่องค้นหายังไม่มา
        await ODOL.dom.waitFor(ODOL.search.findSearchInput, { timeout: 12000, errorMessage: "ไม่พบช่องค้นหา" });
      }
      result = await work(name);
    } catch (e) {
      if (!stopping) result = error("❌ " + e.message);
    }

    // BO บางส่วนอาจไม่ยอมทำงานตอนแท็บถูกซ่อน — รอผู้ใช้กลับมาแล้วทำใหม่ทั้งเคสให้เอง 1 รอบ (ทำซ้ำได้
    // เพราะทุกขั้นอ่านค่าสดก่อนแก้) บนหน้าที่โหลดใหม่ ฟอร์มที่เปิดค้างจะได้ไม่ปนกับรอบใหม่
    // ยกเว้นระดับเปลี่ยนไปแล้วแต่ไม่สำเร็จ: รอบใหม่จะนึกว่านั่นคือระดับเดิมแล้วบอกว่าเรียบร้อย
    const redo = wasHidden && !again && !stopping && result.status === "error" && result !== BUSY;
    if (redo && !ODOL.bulk.failedAfterChange()) {
      setState({ note: "⏸ ทำตอนแท็บนี้ถูกซ่อนไม่สำเร็จ — กลับมาที่หน้านี้แล้วจะทำใหม่ให้เอง" });
      while (document.hidden) {
        await new Promise((r) => document.addEventListener("visibilitychange", r, { once: true }));
      }
      ODOL.nav.goToMainListPage("case", { name, again: true });
      return state; // ยังนับว่าทำอยู่จนหน้าโหลดใหม่ ช่องใส่ชื่อจึงยังล็อก
    }

    if (stopping) {
      try {
        await recoverToList(); // หยุดตอนยูสเดียวยังอยู่หน้าผู้เล่น ปิดแท็บเสมือนเลย BO จะพาไปหน้าอื่น
        await ODOL.accounts.closeAll();
      } catch (e) {}
    }
    setState(result || { status: "stopped", note: "⏹ หยุดแล้ว — กด ▶️ เพื่อทำเคสนี้ใหม่ตั้งแต่ต้น" });
    return state;
  }

  function stop() {
    if (!isActive()) return;
    stopping = true;
    ODOL.bulk.stopCurrent(); // ให้ loop สแกน/ตั้งระดับที่ค้างอยู่หลุดที่ checkpoint ถัดไป
    setState({ note: "⏳ กำลังหยุด... (รอจบขั้นตอนปัจจุบัน)" });
  }

  const done = (note) => ({ status: "done", note: note + " — ใส่ชื่อถัดไปได้เลย" });
  const error = (note) => ({ status: "error", note });
  const BUSY = error("⚠️ ลูกค้านี้กำลังทำอยู่ในอีกแท็บ — ไม่ทำซ้ำ");

  // พากลับหน้าตารางถ้ายังค้างหน้าผู้เล่น — กลับไม่สำเร็จไม่กระทบผลของเคสนี้ และเคส
  // ถัดไปที่เริ่มจากหน้าอื่นจะถูกพาไปหน้าตารางเองอยู่แล้ว
  async function recoverToList() {
    if (ODOL.customerTable.isOnMainListPage()) return;
    try {
      await ODOL.nav.goBackToList();
    } catch (e) {}
  }

  // จองทุกยูสไว้กับแท็บนี้ตลอดงาน (เบราว์เซอร์ปล่อยให้เองถ้าแท็บถูกปิดกลางคัน) — สองแท็บ
  // แตะยูสเดียวกันพร้อมกันไม่ได้ เพราะฟอร์มป้ายเป็นแบบสลับ ใส่ซ้ำ = ถอดออก
  // จองรายยูส ไม่ใช่ชื่อที่พิมพ์ เพราะคนเดียวกันค้นได้หลายชื่อ
  function withAccounts([first, ...rest], job, onBusy) {
    if (!first || !navigator.locks) return job(); // หน้า http ไม่มี Web Locks
    return navigator.locks.request("odol:" + first, { ifAvailable: true }, (lock) =>
      lock ? withAccounts(rest, job, onBusy) : onBusy()
    );
  }

  // คืนผลของเคส หรือไม่คืนอะไรเมื่อผู้ใช้สั่งหยุดระหว่างค้นหา/สแกน/ตั้งระดับ
  //
  // หมายเหตุ: จงใจไม่เทียบ "ข้อความชื่อที่ค้น" กับ "ข้อความในคอลัมน์ชื่อลูกค้า" —
  // ใน BO จริงสองอย่างนี้เป็นคนละข้อความกัน (ค้นด้วยชื่อหนึ่ง ตารางโชว์อีกชื่อ)
  // ความถูกต้องของกลุ่มยืนยันจาก search.searchFor แทน: ต้องมีหลักฐานว่าการค้นหา
  // ทำงานจริง และ query ในช่องค้นหายังเป็นชื่อนี้อยู่ตอนผลนิ่ง
  async function work(name) {
    const { rows, directPlayer } = await ODOL.search.searchFor(name);
    if (stopping) return;

    if (directPlayer) {
      return withAccounts([ODOL.snapshot.usernameFromUrl()], () => workSingle(name), async () => {
        await closeSingle();
        return BUSY;
      });
    }
    if (rows.length === 0) return { status: "notfound", note: "⚠️ ไม่พบลูกค้า" };
    return withAccounts([...new Set(rows)], () => workGroup(rows), () => BUSY);
  }

  // ยูสเดียว: BO เด้งตรงไปหน้าผู้เล่น /20106 โดยไม่แสดงตาราง — ตั้งระดับบนหน้าที่
  // เปิดอยู่เลย
  async function workSingle(name) {
    setState({ note: "⚙️ ยูสเดียว — กำลังตั้งระดับบนหน้าผู้เล่น..." });
    const ran = await ODOL.bulk.runSingleHere(name);
    if (stopping) return;

    await closeSingle();
    if (!ran.ok) return error("❌ ตั้งระดับไม่สำเร็จ (" + (ran.error || ran.reason) + ")");
    return done(ran.skipped ? "⏭️ " + (ran.skipReason || "ข้าม") + " (ยูสเดียว)" : "✓ เรียบร้อย (ยูสเดียว)");
  }

  // กลับตารางก่อน แล้วค่อยปิดแท็บเสมือน
  async function closeSingle() {
    await recoverToList();
    await ODOL.bulk.finishGroup();
  }

  async function workGroup(rows) {
    // --- สแกนทุกบัญชีในผลค้นหา (= กลุ่มเดียวกัน) ---
    setState({ note: "📋 กำลังสแกน " + rows.length + " บัญชี..." });
    const scanned = await ODOL.bulk.scanOnce();
    if (stopping) return;

    if (!scanned.ok) {
      // สแกนค้างกลางทาง — มีแท็บเสมือนเปิดค้างอยู่ ปิดให้เรียบร้อยก่อน
      if (scanned.reason === "stuck") await ODOL.bulk.finishGroup();
      await recoverToList();
      return error("❌ สแกนไม่สำเร็จ (" + scanned.reason + ")");
    }

    const total = scanned.names.length;
    if (scanned.failedNames.length > 0) {
      // บัญชีที่อ่านพลาดจะไม่รู้ระดับเดิมและฝากกลายเป็น 0 — ไม่ตั้งทั้งกลุ่ม ดีกว่าตั้งผิดเงียบ ๆ
      await ODOL.bulk.finishGroup();
      return error(
        "⚠️ อ่านข้อมูลได้ " + (total - scanned.failedNames.length) + "/" + total +
          " บัญชี — ไม่ตั้งระดับกลุ่มนี้ (ตรวจเอง)"
      );
    }

    // --- ตั้งระดับตาม plan ---
    setState({ note: "⚙️ กำลังตั้งระดับ " + total + " บัญชี..." });
    const ran = await ODOL.bulk.runOnce();
    if (stopping) return;

    await ODOL.bulk.finishGroup();
    if (!ran.ok) {
      await recoverToList();
      return error("❌ ตั้งระดับไม่สำเร็จ (" + ran.reason + ")");
    }
    if (ran.failedNames.length > 0) {
      return error(
        "⚠️ ตั้งระดับสำเร็จ " + (total - ran.failedNames.length) + "/" + total + " บัญชี — ต้องตรวจเอง"
      );
    }
    return done("✓ เรียบร้อย (" + total + " บัญชี)");
  }

  ODOL.queue = {
    run,
    stop,
    isActive,
    getState: () => state,
    onChange: (fn) => listeners.push(fn),
  };
})();

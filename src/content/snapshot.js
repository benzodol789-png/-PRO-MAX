// ===== อ่านข้อมูลบัญชีจากหน้าข้อมูลผู้เล่น (/20106/{username}) =====
// เป็นด่านเดียวที่แปลงหน้าเว็บ → ออบเจกต์ที่ core/ranking.js กินได้
(function () {
  "use strict";

  const ODOL = window.__ODOL;

  const PLAYER_PATH = "/20106/";

  // title ของ <label> ในหน้าผู้เล่น — ถ้า BO เปลี่ยนข้อความ แก้ที่นี่ที่เดียว
  const FIELD = {
    deposit: "ยอดเงินฝากรวม (ครั้ง)",
    withdrawal: "ยอดเงินถอนรวม (ครั้ง)",
    bonus: "ยอดโบนัสรวม",
    registeredAt: "เวลาการลงทะเบียน",
  };

  function isOnPlayerPage() {
    return location.pathname.indexOf(PLAYER_PATH) !== -1;
  }

  function usernameFromUrl() {
    const m = location.pathname.match(/\/20106\/([^/]+)/);
    return m ? m[1] : "";
  }

  // ข้อความดิบของแต่ละช่อง ใช้แสดงใน panel ตามที่เห็นในหน้าเว็บจริง
  function readRaw() {
    const { valueOfInputByLabelTitle } = ODOL.dom;
    return {
      deposit: valueOfInputByLabelTitle(FIELD.deposit),
      withdrawal: valueOfInputByLabelTitle(FIELD.withdrawal),
      bonus: valueOfInputByLabelTitle(FIELD.bonus),
      registeredAt: valueOfInputByLabelTitle(FIELD.registeredAt),
    };
  }

  function getCurrentLevelText() {
    const input = ODOL.dom.findVisibleById(ODOL.config.get().levelDisplayInputId);
    return input && input.value ? input.value : "";
  }

  // ป้ายกำกับการทำงานปัจจุบัน — เก็บตอนสแกนเพื่อให้ขั้นตั้งระดับรู้ว่าบัญชีที่
  // "ข้าม" มีป้ายเก็งกำไรค้างที่ต้องเปิดเข้าไปถอดไหม (ป้ายนี้ต้องมีเฉพาะระดับ
  // เก็งกำไรเท่านั้น)
  function getCurrentOperationLabelText() {
    const input = ODOL.dom.findVisibleById(ODOL.config.get().operationLabelInputId);
    return input && input.value ? input.value : "";
  }

  function get() {
    const { count, amount, money } = ODOL.parse;
    const raw = readRaw();
    return {
      depositCount: count(raw.deposit),
      depositAmount: amount(raw.deposit),
      withdrawalCount: count(raw.withdrawal),
      withdrawalAmount: amount(raw.withdrawal),
      bonusAmount: money(raw.bonus),
      registeredAt: raw.registeredAt,
      levelText: getCurrentLevelText(),
      operationLabelText: getCurrentOperationLabelText(),
      usernameFromUrl: usernameFromUrl(),
      raw,
    };
  }

  function hasRegTime(snap) {
    return ODOL.parse.regTime(snap.registeredAt) !== Infinity;
  }

  // ค่าในหน้าผู้เล่นทยอยโหลดจาก API หลังหน้าเปลี่ยน route แล้ว — ถ้าอ่านเร็วเกินไป
  // levelText จะว่าง ทำให้บัญชี SFP ถูกจัดเป็นบัญชีทั่วไปและจำนวนครั้งฝากอ่านพลาด
  // จึงต้องรอเวลาลงทะเบียน (ทุกบัญชีมี และใช้จัดอันดับ) แล้วให้ช่องที่ว่างได้จริง คือ
  // ระดับกับยอดฝาก มีเวลาตามมาอีกช่วงสั้น ๆ
  async function getWhenLoaded({ timeout = 8000, levelGrace = 1200, settle = 500 } = {}) {
    const user = usernameFromUrl();
    const deadline = ODOL.now() + timeout;
    let snap = get();

    while (!hasRegTime(snap) && ODOL.now() < deadline) {
      await ODOL.sleep(200);
      snap = get();
    }

    if ((!snap.levelText || !snap.raw.deposit) && ODOL.now() < deadline) {
      await ODOL.sleep(levelGrace);
      snap = get();
    }

    await ODOL.sleep(settle); // เผื่อช่องยอดฝาก re-render ตามหลังเล็กน้อย
    snap = get();

    if (snap.usernameFromUrl !== user) throw new Error("หน้าเปลี่ยนไปเป็นบัญชีอื่นระหว่างอ่าน");

    // ไม่มีเวลาลงทะเบียน = ข้อมูลไม่มา ถ้าปล่อยผ่านจะกลายเป็นบัญชีไม่มีระดับฝาก 0 ครั้ง
    // แล้วไปทับระดับที่ล็อกไว้ และอันดับของทั้งกลุ่มจะเพี้ยน
    if (!hasRegTime(snap)) throw new Error("อ่านเวลาการลงทะเบียนไม่ได้ (ข้อมูลบัญชีไม่โหลด)");
    return snap;
  }

  ODOL.snapshot = {
    FIELD,
    PLAYER_PATH,
    isOnPlayerPage,
    usernameFromUrl,
    readRaw,
    getCurrentLevelText,
    getCurrentOperationLabelText,
    get,
    getWhenLoaded,
  };
})();

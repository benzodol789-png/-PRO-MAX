// ===== แถบ "มีเวอร์ชันใหม่" ในกล่องตั้งระดับอัตโนมัติ (คู่กับ background.js) =====
(function () {
  "use strict";

  const ODOL = window.__ODOL;
  const CHECK_EVERY = 60 * 60 * 1000; // แท็บ BO มักเปิดค้างทั้งวัน

  // ส่วนขยายถูกโหลดใหม่จากอีกแท็บ → chrome.runtime ของหน้านี้ใช้ไม่ได้แล้ว
  const ask = async (type) => {
    try {
      return await chrome.runtime.sendMessage({ type });
    } catch (e) {
      return null;
    }
  };

  const el = document.createElement("div");
  el.className = "tp-bulk-update";
  el.innerHTML = '<span role="status"></span><button class="tp-bulk-btn" type="button">อัปเดตแล้ว โหลดใหม่</button>';
  const text = el.querySelector("span");

  el.querySelector("button").addEventListener("click", async () => {
    if (ODOL.queue.isActive()) {
      text.textContent = "รอเคสนี้จบก่อน แล้วกดอีกครั้ง";
    } else if (await ask("apply-update")) {
      setTimeout(() => location.reload(), 1500);
    } else {
      text.textContent = "ยังไม่พบไฟล์ใหม่ — ดับเบิลคลิก update.bat ในโฟลเดอร์ส่วนขยายก่อน";
    }
  });

  async function check() {
    const version = await ask("check-update");
    if (!version) return;
    text.textContent = "🆕 มีเวอร์ชัน " + version + " — ดับเบิลคลิก update.bat ในโฟลเดอร์ส่วนขยาย แล้วกดปุ่มนี้";
    ODOL.bulk.addNotice(el);
  }

  function start() {
    check();
    setInterval(check, CHECK_EVERY);
  }

  ODOL.updateNotice = { start };
})();

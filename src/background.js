// ===== งานเบื้องหลัง: เช็คเวอร์ชันใหม่ + นับเวลาให้แท็บที่ถูกซ่อน =====
// Chrome ไม่อัปเดตส่วนขยายที่ติดตั้งจาก zip ให้เอง: ไฟล์นี้แค่บอกว่ามีของใหม่ไหม ส่วนการ
// วางไฟล์ใหม่ทับเป็นงานของ update.bat (แจก/update.ps1) — ที่อยู่ repo ต้องตรงกันทั้งสองไฟล์
const LATEST = "https://raw.githubusercontent.com/benzodol789-png/-PRO-MAX/main/manifest.json";

const running = () => chrome.runtime.getManifest().version;

function isNewer(a, b) {
  return a.localeCompare(b, "en", { numeric: true }) > 0;
}

async function versionAt(url) {
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) throw new Error("HTTP " + res.status);
  return String((await res.json()).version || "");
}

const HANDLERS = {
  // จังหวะของแท็บที่ถูกซ่อน (core/namespace.js) — timer ที่นี่ Chrome ไม่หน่วง
  beat: () => new Promise((r) => setTimeout(r, 30)),
  // เวอร์ชันใหม่กว่าที่มีบน GitHub หรือ "" ถ้าใช้ตัวล่าสุดอยู่
  "check-update": async () => {
    const latest = await versionAt(LATEST);
    return isNewer(latest, running()) ? latest : "";
  },
  // getURL อ่านไฟล์จากดิสก์สด ๆ จึงรู้ว่าไฟล์ใหม่ถูกวางทับแล้วหรือยัง
  "apply-update": async () => {
    if ((await versionAt(chrome.runtime.getURL("manifest.json"))) === running()) return false;
    setTimeout(() => chrome.runtime.reload(), 300); // ให้คำตอบถึงหน้าเว็บก่อน
    return true;
  },
};

chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
  const handler = HANDLERS[msg && msg.type];
  if (!handler) return;
  handler().then(reply, () => reply(null)); // null = เช็คไม่ได้
  return true;
});

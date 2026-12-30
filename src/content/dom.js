// ===== ตัวช่วย DOM ระดับล่าง (ไม่ผูกกับ business logic) =====
(function () {
  "use strict";

  const ODOL = window.__ODOL;

  // ใช้ getComputedStyle + rect แทน offsetParent เพราะ element ใน modal ของ
  // Ant Design เป็น position:fixed ซึ่งมี offsetParent เป็น null ตลอด
  function isVisible(el) {
    if (!el || !document.body.contains(el)) return false;
    const r = el.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return false;
    const s = getComputedStyle(el);
    return s.display !== "none" && s.visibility !== "hidden" && s.opacity !== "0";
  }

  // หน้า BO มี element id ซ้ำกันได้ (ฟอร์มเก่าที่ยังค้างใน DOM) จึงต้องเลือกตัว
  // ที่มองเห็นจริง ไม่ใช่ getElementById ที่คืนตัวแรกที่เจอเสมอ
  function findVisibleById(id) {
    const els = document.querySelectorAll(`[id="${CSS.escape(id)}"]`);
    for (const el of els) {
      if (isVisible(el)) return el;
    }
    return els[0] || null;
  }

  // ช่องข้อมูลในหน้าผู้เล่นไม่มี id — ต้องไต่จาก <label title="..."> ขึ้นไปหาแถว
  // ของฟอร์มแล้วค่อยหยิบ input ในแถวนั้น
  function findInputByLabelTitle(title) {
    const labels = document.querySelectorAll(`label[title="${CSS.escape(title)}"]`);
    for (const label of labels) {
      if (!isVisible(label)) continue;
      const row = label.closest(".ant-form-item-row");
      const candidate = row ? row.querySelector("input") : null;
      if (candidate && isVisible(candidate)) return candidate;
    }
    return null;
  }

  function valueOfInputByLabelTitle(title) {
    const input = findInputByLabelTitle(title);
    return input ? String(input.value || "").trim() : "";
  }

  // React คุมค่าของ input ผ่าน state ตัวเอง — การ set el.value ตรง ๆ จะถูกเขียน
  // ทับตอน re-render ต้องเรียก native setter แล้วยิง event ให้ React รับรู้
  function setInputValue(el, value) {
    const proto =
      el.tagName === "TEXTAREA" ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, "value").set.call(el, value);
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
  }

  function pressEnter(el) {
    const init = { key: "Enter", keyCode: 13, which: 13, bubbles: true };
    el.dispatchEvent(new KeyboardEvent("keydown", init));
    el.dispatchEvent(new KeyboardEvent("keyup", init));
  }

  // รอจนกว่า pick() จะคืนค่า truthy — เฝ้าด้วย MutationObserver และมี timeout กัน
  // ค้าง ใช้แทนการเขียน observer+timeout ซ้ำ ๆ หลายที่
  function waitFor(pick, { timeout = 8000, errorMessage = "timeout" } = {}) {
    return new Promise((resolve, reject) => {
      const found = pick();
      if (found) return resolve(found);

      const observer = new MutationObserver(() => {
        const hit = pick();
        if (hit) {
          observer.disconnect();
          resolve(hit);
        }
      });
      observer.observe(document.body, { childList: true, subtree: true, attributes: true });

      ODOL.sleep(timeout).then(() => {
        observer.disconnect();
        reject(new Error(errorMessage)); // เจอไปก่อนแล้ว = ไม่มีผล
      });
    });
  }

  ODOL.dom = {
    isVisible,
    findVisibleById,
    findInputByLabelTitle,
    valueOfInputByLabelTitle,
    setInputValue,
    pressEnter,
    waitFor,
  };
})();

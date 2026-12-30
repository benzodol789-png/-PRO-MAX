// ===== นาฬิกาสำรองของหน้า BO ตอนแท็บถูกซ่อน =====
// รันในโลกเดียวกับโค้ดของ BO (world: MAIN) และก่อนโค้ดของ BO เสมอ (document_start)
//
// แท็บที่ถูกซ่อน Chrome ไม่เรียก requestAnimationFrame ไม่แจ้งว่าแอนิเมชันจบ และหน่วง setTimeout
// ฟอร์มของ BO จึงเปิดไม่จบ — ไฟล์นี้จำงานที่ BO ฝากไว้กับสามอย่างนี้ แล้วทำแทนให้ทุกครั้งที่ได้รับ
// "odol-beat" จาก core/namespace.js ซึ่งส่งมาเฉพาะตอนแท็บถูกซ่อนและส่วนขยายกำลังรอหน้าเว็บอยู่
// นอกนั้นทุกอย่างเดินตาม Chrome เหมือนไม่มีไฟล์นี้
(function () {
  "use strict";

  const nativeSet = window.setTimeout.bind(window);
  const nativeClear = window.clearTimeout.bind(window);
  const nativeRequest = window.requestAnimationFrame.bind(window);
  const nativeCancel = window.cancelAnimationFrame.bind(window);
  const timers = new Map(); // id → { due, run }
  const frames = new Map(); // id → run

  // ใครถึงก่อนได้ทำ (Chrome หรือจังหวะของเรา) อีกฝ่ายจะไม่ทำซ้ำ เพราะ id ถูกลบไปแล้ว
  window.setTimeout = (callback, ms, ...args) => {
    if (typeof callback !== "function") return nativeSet(callback, ms, ...args);
    const run = () => { if (timers.delete(id)) callback.apply(window, args); };
    const id = nativeSet(run, ms);
    timers.set(id, { due: performance.now() + (Number(ms) || 0), run });
    return id;
  };
  const clear = (id) => { timers.delete(Number(id)); nativeClear(id); };
  window.clearTimeout = clear;
  window.clearInterval = clear; // สองตัวนี้ใช้ id ชุดเดียวกัน สลับกันเรียกได้

  window.requestAnimationFrame = (callback) => {
    const run = (time) => { if (frames.delete(id)) callback(time); };
    const id = nativeRequest(run);
    frames.set(id, run);
    return id;
  };
  window.cancelAnimationFrame = (id) => { frames.delete(Number(id)); nativeCancel(id); };

  // ทำทีละงานคนละ task เหมือนที่เบราว์เซอร์ทำ — งานหนึ่งพังไม่พาตัวอื่นล้ม
  const jobs = [];
  const { port1, port2 } = new MessageChannel();
  port1.onmessage = () => jobs.shift()();
  const later = (job) => { jobs.push(job); port2.postMessage(0); };

  // เวลาของแอนิเมชันในแท็บที่ถูกซ่อนอาจหยุดนิ่ง หรือเดินจนจบเองโดย BO ไม่ได้รับแจ้ง จึงต้องพาไปให้จบ
  // แล้วแจ้งแทน — told = ตัวที่ BO รู้แล้วว่าจบ (ตัวที่จบแล้วยังค้างอยู่ในรายการจน BO ถอด class ออก)
  const told = new WeakSet();
  document.addEventListener("animationend", (e) => {
    for (const a of e.target.getAnimations()) if (a.animationName === e.animationName) told.add(a);
  }, true);

  function finishAnimation(animation) {
    if (told.has(animation) || animation.playState === "paused") return;
    try { animation.finish(); } catch (e) { return; } // วนไม่มีวันจบ เช่นไอคอนหมุนตอนโหลด
    const { target, pseudoElement } = animation.effect;
    if (!target || pseudoElement) return;
    const init = { bubbles: true, animationName: animation.animationName, propertyName: animation.transitionProperty };
    if (animation instanceof CSSAnimation) later(() => target.dispatchEvent(new AnimationEvent("animationend", init)));
    if (animation instanceof CSSTransition) later(() => target.dispatchEvent(new TransitionEvent("transitionend", init)));
  }

  document.addEventListener("odol-beat", (e) => {
    e.preventDefault(); // บอกฝั่งส่วนขยายว่ามีไฟล์นี้อยู่ ให้รอ odol-beat-done
    if (document.hidden) {
      const now = performance.now();
      [...timers.values()].filter((t) => t.due <= now).sort((a, b) => a.due - b.due).forEach((t) => later(t.run));
      frames.forEach((run) => later(() => run(performance.now())));
      document.getAnimations().forEach(finishAnimation);
    }
    later(() => document.dispatchEvent(new Event("odol-beat-done")));
  });
})();

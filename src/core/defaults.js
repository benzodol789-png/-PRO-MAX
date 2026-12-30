// ===== ค่าเริ่มต้นของการตั้งค่า =====
// ไฟล์นี้ถูกโหลดทั้งจาก manifest.content_scripts และจาก <script> ในหน้า options
// จึงต้องไม่พึ่ง namespace หรือโมดูลอื่นใดเลย
(function () {
  "use strict";

  window.__ODOL_DEFAULT_CONFIG = {
    levelDisplayInputId: "paymentLabel",
    operationLabelInputId: "operationLabels",
    levelSelectInputId: "selectedLabels",
    remarkInputId: "remark",
    confirmButtonText: "ตกลง",
    searchInputId: "inputCustomer",
    searchButtonText: "ค้นหา",
    buttons: [
      { label: "เริ่มต้น", optionMatch: "[LT] ค่าเริ่มต้น", operationLabelMatch: "" },
      { label: "หลายยูส", optionMatch: "[LUS] หลายยูสเซอร์", operationLabelMatch: "" },
      { label: "เก็งกำไร", optionMatch: "[KGI] ชั้นเก็งกำไร", operationLabelMatch: "เก็ง" },
      {
        label: "สล็อต/ปลา/ไพ่หลายยูส",
        optionMatch: "[LUS-SFP] สล็อต/ปลา/ไพ่หลายยูส",
        operationLabelMatch: "",
      },
    ],
  };
})();

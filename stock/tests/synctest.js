/*! Free CMMS for poor engineers — https://github.com/twnote05/Free-CMMS-For-poor-Engineer
 *  Required Notice: Copyright 2026 IE จอมขี้เกียจ
 *  PolyForm Noncommercial 1.0.0 — ห้ามใช้เชิงพาณิชย์ · ดู LICENSE.md
 */
// ซิงก์อะไหล่จากชีตเดิม (อะไหล่สต็อก / อะไหล่สินเปลือง) → Parts + Batches_FIFO
// พิสูจน์: ดูตัวอย่างก่อนไม่เขียนอะไร · เติมเฉพาะช่องว่าง · ยอดเพิ่มเฉพาะเมื่อชีตมากกว่าระบบ · ติ๊กเลือกได้ · กดซ้ำไม่ซ้ำ
const fs = require('fs'), vm = require('vm');
const dir = require('path').join(require('path').dirname(__dirname), 'src');

class Sheet {
  constructor(name, rows) { this.name = name; this.rows = rows.map(r => r.slice()); this.writes = 0; this.checkboxes = []; }
  getName() { return this.name; }
  getLastRow() { let n = this.rows.length; while (n > 0 && this.rows[n - 1].every(v => v === '' || v == null)) n--; return n; }
  getMaxColumns() { return 40; }
  insertColumnsAfter() {}
  getDataRange() { const s = this; return { getValues: () => s.rows.map(r => r.slice()) }; }
  getRange(r, c, nr, nc) {
    const s = this; nr = nr || 1; nc = nc || 1;
    const rg = {
      getValues: () => { const o = []; for (let i = 0; i < nr; i++) { const row = []; for (let j = 0; j < nc; j++) row.push((s.rows[r - 1 + i] || [])[c - 1 + j] === undefined ? '' : s.rows[r - 1 + i][c - 1 + j]); o.push(row); } return o; },
      setValues: v => { s.writes++; v.forEach((row, i) => { while (s.rows.length < r + i) s.rows.push([]); row.forEach((x, j) => { s.rows[r - 1 + i][c - 1 + j] = x; }); }); return rg; },
      setValue: x => { s.writes++; for (let i = 0; i < nr; i++) { while (s.rows.length < r + i) s.rows.push([]); for (let j = 0; j < nc; j++) s.rows[r - 1 + i][c - 1 + j] = x; } return rg; },
      insertCheckboxes: () => { s.checkboxes.push([r, c, nr, nc]); return rg; }
    };
    return rg;
  }
}

let SHEETS = {}, LOG = [], DONE = {};
global.Logger = { log() {} };
global.Utilities = { formatDate: () => '261202100000', base64Decode: () => [] };
global.SpreadsheetApp = { getActive: () => ({ getSpreadsheetTimeZone: () => 'Asia/Bangkok', getName: () => 'T', getId: () => 'X', getSheetByName: n => SHEETS[n] || null, getSheets: () => Object.values(SHEETS) }), flush() {} };
global.Session = { getEffectiveUser: () => ({ getEmail: () => 'me@x.com' }), getActiveUser: () => ({ getEmail: () => 'me@x.com' }) };
global.PropertiesService = { getScriptProperties: () => ({ getProperty: () => null, setProperty() {} }) };
global.CacheService = { getScriptCache: () => ({ get: () => null, put() {}, remove() {} }) };
global.LockService = { getScriptLock: () => ({ tryLock: () => true, releaseLock() {} }) };
global.MailApp = { sendEmail() {} };
global.DriveApp = {};
vm.runInThisContext(fs.readFileSync(dir + '/Code.gs', 'utf8'), { filename: 'code.js' });
vm.runInThisContext(fs.readFileSync(dir + '/Auth.gs', 'utf8'), { filename: 'auth.js' });
vm.runInThisContext('logAudit_ = function (a, t, c) { globalThis.__LOG.push([a, t, c]); };');
vm.runInThisContext('doneBefore_ = function (r) { return globalThis.__DONE[r] || null; }; rememberDone_ = function (r, d) { if (r) globalThis.__DONE[r] = d; };');
vm.runInThisContext('getSettings = function () { return {}; };');
global.__LOG = LOG; global.__DONE = DONE;

const PH = vm.runInThisContext('PT_LABELS').slice();
const prow = (part, name, o) => { o = o || {}; const r = new Array(15).fill(''); r[0] = part; r[1] = name; r[2] = 'อะไหล่'; r[3] = 'ชิ้น'; r[4] = o.loc || ''; r[5] = 0; r[6] = 0; r[7] = 0; r[9] = o.machine || ''; r[10] = o.active === undefined ? true : o.active; r[12] = o.moq || ''; r[13] = o.level || ''; r[14] = o.pos || ''; return r; };
const brow = (id, part, left) => [id, part, new Date(), '', left, left, 0, 'ยอดยกมา', 'GRN-OPENING'];
const HDR = ['รหัสสินค้า', '', 'รูปอะไหล่', 'รูปอะไหล่', 'รูปอะไหล่', 'ตำแหน่งใช้งาน', 'เครื่องจักร', 'Level', 'คงเหลือ', 'นับจริง', 'MOQ', 'Status', 'PR', 'Location'];
const src = (code, name, o) => { o = o || {}; const r = new Array(14).fill(''); r[0] = code; r[1] = name; r[5] = o.pos || ''; r[6] = o.machine || ''; r[7] = o.level || ''; r[8] = o.book === undefined ? '' : o.book; r[9] = o.counted === undefined ? '' : o.counted; r[10] = o.moq === undefined ? '' : o.moq; r[13] = o.loc || ''; return r; };

function reset() {
  LOG.length = 0; Object.keys(DONE).forEach(k => delete DONE[k]);
  SHEETS = {
    Parts: new Sheet('Parts', [PH,
      prow('P1', 'อะไหล่หนึ่ง'),
      prow('P2', 'ซ่อนอยู่', { active: false }),
      prow('P3', 'ครบแล้ว', { machine: 'EXT1', level: 'A', moq: 5, pos: 'หัวฉีด', loc: 'A1' })]),
    Batches_FIFO: new Sheet('Batches_FIFO', [['Batch_ID', 'Part_No', 'Received', 'Expiry', 'Qty_In', 'Qty_Left', 'Cost', 'Supplier', 'Ref'],
      brow('B1', 'P1', 5), brow('B3', 'P3', 10), brow('B2', 'P2', 2)]),
    Stock_Moves: new Sheet('Stock_Moves', [['Timestamp', 'Move_ID', 'Type', 'Part_No', 'Qty', 'Batch', 'Value', 'Reason', 'User', 'Doc']]),
    Machines: new Sheet('Machines', [['Machine_Code', 'Name', 'Area', 'Active'], ['EXT1', 'Extrusion 1', 'Extrusion', true], ['MIX1', 'Mixer 1', 'Mixing', true]]),
    'อะไหล่สต็อก': new Sheet('อะไหล่สต็อก', [HDR,
      src('NEW-001', 'ใหม่หนึ่ง', { machine: 'Mixer 1  106 KW', level: 'c', book: 4, moq: 2, pos: 'ถัง', loc: 'shelf A' }),
      src('P1', 'อะไหล่หนึ่ง', { machine: 'Extrusion 1 ฝั่งซ้าย', level: 'b', book: 2, counted: 8, moq: 3 }),
      src('P3', 'ครบแล้ว', { machine: 'Mixer 1', level: 'C', counted: 4, moq: 9 }),
      src('P2', 'ซ่อนอยู่', { counted: 50 }),
      src('หมายเหตุ: ของเข้าใหม่', '', {}),
      new Array(14).fill(''),
      src('NEW-001', 'ซ้ำในชีต', { counted: 99 }),
      src('NEW-002', '', { counted: 3 }),
      src('NEW-003', 'ติดลบ', { counted: -1 }),
      src('NEW-004', 'ไม่มียอด', { machine: 'Mixer 1' })]),
    'อะไหล่สินเปลือง': new Sheet('อะไหล่สินเปลือง', [HDR.slice(), new Array(14).fill(''),
      src('CON-1', 'สิ้นเปลืองหนึ่ง', { machine: 'เครื่องลึกลับ X', counted: '1,200' })])
  };
  global.__sheets = SHEETS;
  vm.runInThisContext('SESSION_USER = { email: "lead@x.com", role: "LEAD", name: "L" };');
}

let fails = 0;
const ok = (c, m) => { console.log((c ? '✓ ' : '✗ ') + m); if (!c) fails++; };
const find = (a, p) => a.filter(x => x.part === p)[0];
const snapshot = () => JSON.stringify(Object.keys(SHEETS).sort().map(k => SHEETS[k].rows));

// ---- 1) ดูตัวอย่าง: อ่านอย่างเดียว ----
reset();
const before = snapshot();
let p = syncPreview();
ok(snapshot() === before, 'ดูตัวอย่างไม่เขียนอะไรลงชีตเลย');
ok(p.sheets.length === 2 && p.sheets.every(s => s.found), 'เจอทั้งสองชีต (รวมชื่อ "สินเปลือง" ที่สะกดต่างจากที่พิมพ์ในแชต)');
ok(p.newParts.length === 3 && !!find(p.newParts, 'NEW-001') && !!find(p.newParts, 'NEW-004') && !!find(p.newParts, 'CON-1'), 'อะไหล่ใหม่ 3 ตัว (NEW-001, NEW-004, CON-1): ' + p.newParts.map(x => x.part));
const n1 = find(p.newParts, 'NEW-001');
ok(n1.qty === 4 && n1.qtySrc === 'คงเหลือ', 'ไม่มี "นับจริง" ใช้ "คงเหลือ" = 4');
ok(n1.machine === 'MIX1' && n1.level === 'C' && n1.moq === 2 && n1.category === 'อะไหล่', 'จับคู่เครื่อง "Mixer 1  106 KW" → MIX1 · Level ตัวพิมพ์ใหญ่ · MOQ');
const c1 = find(p.newParts, 'CON-1');
ok(c1.category === 'สิ้นเปลือง' && c1.qty === 1200, 'ชีตสินเปลือง → หมวด "สิ้นเปลือง" · อ่าน "1,200" เป็นตัวเลข');
ok(c1.machine === '' && p.unmapped['เครื่องลึกลับ X'] === 1, 'เครื่องที่จับคู่ไม่ได้ → เว้นว่างและรายงาน');
ok(p.adds.length === 1 && p.adds[0].part === 'P1' && p.adds[0].sys === 5 && p.adds[0].src === 8 && p.adds[0].diff === 3 && p.adds[0].qtySrc === 'นับจริง',
   'P1: ระบบ 5 ชีต(นับจริง) 8 → เติม 3 (นับจริงชนะคงเหลือ)');
ok(p.less.length === 1 && p.less[0].part === 'P3' && p.less[0].sys === 10 && p.less[0].src === 4, 'P3: ชีตน้อยกว่าระบบ → แค่เตือน');
ok(p.inactive.length === 1 && p.inactive[0].part === 'P2', 'P2 ที่ Active=FALSE → รายงานว่าถูกซ่อน ไม่ยุ่ง');
const f1 = find(p.fills, 'P1');
ok(f1 && f1.fields.machine === 'EXT1' && f1.fields.level === 'B' && f1.fields.moq === 3 && Object.keys(f1.fields).length === 3, 'P1 เติมเฉพาะช่องว่าง: machine/level/moq');
ok(!find(p.fills, 'P3'), 'P3 มีค่าครบแล้ว → ไม่เขียนทับ (แม้ชีตเดิม MOQ ต่างกัน)');
ok(p.dupes.length === 1 && /NEW-001/.test(p.dupes[0]), 'รหัสซ้ำในชีตถูกรายงาน ใช้แถวแรก');
const why = p.skipped.map(s => s.reason).join(' | ');
ok(/ไม่ใช่รูปแบบรหัส/.test(why) && /ไม่มีชื่อ/.test(why) && /ติดลบ/.test(why), 'แถวที่ข้ามบอกเหตุผล: ' + why);
ok(p.noQty === 1, 'แถวที่ไม่มียอดทั้งสองช่อง นับไว้ (NEW-004)');
ok(find(p.newParts, 'NEW-004') && find(p.newParts, 'NEW-004').qty === 0, 'NEW-004 เป็นอะไหล่ใหม่ ยอด 0 (ไม่สร้าง batch)');

// ---- 2) ยืนยันบางรายการ ----
const partsBefore = SHEETS.Parts.rows.length, batchesBefore = SHEETS.Batches_FIFO.rows.length;
let r = syncApply({ ref: 'R1', newParts: ['NEW-001'], fills: ['P1'], adds: ['P1'] });
ok(r.newParts === 1 && r.fills === 1 && r.adds === 1 && r.qty === 3 + 4, 'ผลสรุป: ใหม่ 1 · เติม 1 · ปรับยอด 1 · รวม 7 ชิ้น: ' + JSON.stringify(r));
const pr = SHEETS.Parts.rows;
ok(pr.length === partsBefore + 1 && pr[pr.length - 1][0] === 'NEW-001' && pr[pr.length - 1][10] === true, 'เพิ่ม NEW-001 ใน Parts และ Active = TRUE');
ok(SHEETS.Parts.checkboxes.length === 1, 'ช่อง Active ของแถวใหม่เป็นช่องติ๊ก');
const nr = pr[pr.length - 1];
ok(nr[2] === 'อะไหล่' && nr[3] === 'ชิ้น' && nr[9] === 'MIX1' && nr[12] === 2 && nr[13] === 'C' && nr[14] === 'ถัง' && nr[4] === 'shelf A', 'ฟิลด์ของอะไหล่ใหม่ลงถูกคอลัมน์ (ตำแหน่งใช้งาน→Position, Location)');
ok(pr[1][9] === 'EXT1' && pr[1][13] === 'B' && pr[1][12] === 3, 'P1 ถูกเติม machine/level/moq');
ok(pr[3][9] === 'EXT1' && pr[3][12] === 5 && pr[3][13] === 'A', 'P3 ไม่ถูกแตะ');
ok(pr[2][10] === false, 'P2 ยัง Active = FALSE');
ok(!pr.some(x => x[0] === 'CON-1'), 'CON-1 ไม่ได้ติ๊ก → ไม่ถูกเพิ่ม');
const br = SHEETS.Batches_FIFO.rows;
ok(br.length === batchesBefore + 2, 'batch เพิ่ม 2 แถว (ยอดยกมา NEW-001 + ปรับเพิ่ม P1)');
const nb = br.filter(x => x[1] === 'NEW-001')[0], pb = br.filter(x => x[1] === 'P1' && x[0] !== 'B1')[0];
ok(nb && nb[4] === 4 && nb[5] === 4, 'NEW-001 ยอดยกมา 4');
ok(pb && pb[4] === 3 && pb[5] === 3, 'P1 ปรับเพิ่ม 3');
const mv = SHEETS.Stock_Moves.rows.slice(1);
ok(mv.length === 2 && mv.some(m => m[2] === 'RECEIVE' && m[3] === 'NEW-001' && m[4] === 4) && mv.some(m => m[2] === 'ADJUST' && m[3] === 'P1' && m[4] === 3), 'Stock_Moves: RECEIVE (ยอดยกมา) + ADJUST (ปรับยอด)');
ok(new Set(mv.map(m => m[1])).size === mv.length, 'Move_ID ไม่ซ้ำกัน');
ok(LOG.some(l => l[0] === 'SYNC_SHEET'), 'บันทึก Audit SYNC_SHEET');

// ---- 3) กดซ้ำด้วย ref เดิม / ดูตัวอย่างใหม่หลังซิงก์ ----
const afterFirst = snapshot();
r = syncApply({ ref: 'R1', newParts: ['NEW-001'], fills: ['P1'], adds: ['P1'] });
ok(r.duplicate === true && snapshot() === afterFirst, 'กดซ้ำด้วย ref เดิม → ไม่เขียนซ้ำ');
p = syncPreview();
ok(!find(p.newParts, 'NEW-001') && !find(p.adds, 'P1') && !find(p.fills, 'P1'), 'ดูตัวอย่างใหม่: NEW-001 / P1 ไม่เหลือค้าง (ซิงก์ซ้ำไม่บวกซ้ำ)');
ok(!!find(p.newParts, 'CON-1') && p.less.length === 1, 'ที่ไม่ได้ติ๊กยังรออยู่ · P3 ยังเตือน');

// ---- 4) ยอดระบบเปลี่ยนระหว่างดูตัวอย่างกับกดยืนยัน ----
reset();
syncPreview();
SHEETS.Batches_FIFO.rows.push(brow('B9', 'P1', 3));                 // ระหว่างนั้นมีคนรับเข้าเพิ่ม 3 → ระบบ 8 = ชีต
r = syncApply({ ref: 'R2', adds: ['P1'] });
ok(r.adds === 0 && r.qty === 0, 'คำนวณใหม่ใน lock: ยอดเท่ากันแล้ว ไม่เติมเบิ้ล');

// ---- 5) ไม่ติ๊กอะไรเลย / เลือกรหัสที่ไม่มีในแผน ----
reset();
const b0 = snapshot();
r = syncApply({ ref: 'R3', newParts: [], fills: [], adds: ['ไม่มีรหัสนี้'] });
ok(snapshot() === b0 && r.newParts === 0 && r.adds === 0, 'ไม่ติ๊ก/ติ๊กรหัสที่ไม่มีในแผน → ไม่เขียนอะไร');

// ---- 6) ชีตต้นทาง ----
reset();
delete SHEETS['อะไหล่สินเปลือง'];
p = syncPreview();
ok(p.sheets.filter(s => !s.found).length === 1 && p.newParts.length === 2 && !find(p.newParts, 'CON-1'), 'ขาดชีตหนึ่ง → บอกว่าไม่พบ แต่อีกชีตยังซิงก์ได้');
delete SHEETS['อะไหล่สต็อก'];
try { syncPreview(); ok(false, 'ไม่มีชีตต้นทางเลยต้อง error'); } catch (e) { ok(/ไม่พบชีต/.test(e.message), 'ไม่มีทั้งสองชีต → ' + e.message); }
reset();
SHEETS['อะไหล่สต็อก'].rows[0][6] = 'ชื่ออื่น';
try { syncPreview(); ok(false, 'หัวตารางเพี้ยนต้อง error'); } catch (e) { ok(/หัวตาราง/.test(e.message), 'หัวคอลัมน์เครื่องจักรเพี้ยน → หยุด: ' + e.message); }

// ---- 6.5) ลดยอดตามชีต (ชีตน้อยกว่าระบบ) ----
reset();
SHEETS.Batches_FIFO.rows.push(['B4', 'P3', new Date(2030, 0, 1), '', 6, 6, 0, 'x', 'y']);      // P3 มี 2 batch: B3=10 (เก่า) + B4=6 → ระบบ 16
p = syncPreview();
ok(p.less.length === 1 && p.less[0].sys === 16 && p.less[0].src === 4 && p.less[0].diff === -12, 'P3 ระบบ 16 ชีต 4 → ต้องลด 12');
const bBefore = snapshot();
r = syncApply({ ref: 'C0', cuts: [] });
ok(snapshot() === bBefore && r.cuts === 0, 'ไม่ติ๊กกลุ่มลดยอด → ไม่ลดอะไรเลย');
r = syncApply({ ref: 'C1', cuts: ['P3'] });
const bb = SHEETS.Batches_FIFO.rows;
const b3 = bb.filter(x => x[0] === 'B3')[0], b4 = bb.filter(x => x[0] === 'B4')[0];
ok(r.cuts === 1 && r.cutQty === 12, 'ลด 1 รายการ รวม 12 ชิ้น: ' + JSON.stringify(r));
ok(b3[5] === 0 && b4[5] === 4, 'ตัด FIFO: B3 (เก่า) หมดก่อน 10 แล้วตัด B4 อีก 2 → เหลือ 0 / 4');
ok(bb.length === 4 + 1 && !bb.some(x => String(x[0]).indexOf('-A') > 0), 'ลดยอดไม่สร้าง batch ใหม่');
const mvc = SHEETS.Stock_Moves.rows.slice(1);
ok(mvc.length === 1 && mvc[0][2] === 'ADJUST' && mvc[0][3] === 'P3' && mvc[0][4] === -12 && /B3 x10/.test(mvc[0][5]) && /B4 x2/.test(mvc[0][5]), 'Stock_Moves: ADJUST -12 ระบุ batch ที่ตัด: ' + mvc[0][5]);
p = syncPreview();
ok(p.less.length === 0, 'ดูตัวอย่างใหม่: P3 ตรงชีตแล้ว ไม่ค้างในกลุ่มลดยอด');
r = syncApply({ ref: 'C1', cuts: ['P3'] });
ok(r.duplicate === true, 'กดซ้ำ ref เดิม → ไม่ลดซ้ำ');
// ลดแล้วยอดไม่ติดลบ + กลุ่มเพิ่มยอดไม่ถูกลดเอง
reset();
r = syncApply({ ref: 'C2', adds: ['P3'], cuts: ['P1'] });
ok(r.adds === 0 && r.cuts === 0, 'รหัสที่ไม่อยู่ในกลุ่มนั้น ๆ ของแผน (P3 ไม่ใช่ add / P1 ไม่ใช่ cut) ถูกเมิน');

// ---- 7) สิทธิ์ ----
reset();
vm.runInThisContext('SESSION_USER = { email: "t@x.com", role: "TECH", name: "T" };');
try { syncPreview(); ok(false, 'ช่างดูตัวอย่างได้'); } catch (e) { ok(true, 'ช่าง (TECH) ดูตัวอย่างไม่ได้'); }
try { syncApply({ ref: 'x', newParts: ['NEW-001'] }); ok(false, 'ช่างยืนยันได้'); } catch (e) { ok(true, 'ช่าง (TECH) ยืนยันไม่ได้'); }
const API = vm.runInThisContext('API');
ok(typeof API.syncPreview === 'function' && typeof API.syncApply === 'function', 'อยู่ใน API allowlist ของหน้าเว็บ');

console.log(fails ? `\n*** ไม่ผ่าน ${fails} ข้อ ***` : '\nผ่านทุกข้อ');
process.exit(fails ? 1 : 0);

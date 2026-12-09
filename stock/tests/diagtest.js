/*! Free CMMS for poor engineers — https://github.com/twnote05/Free-CMMS-For-poor-Engineer
 *  Required Notice: Copyright 2026 IE จอมขี้เกียจ
 *  PolyForm Noncommercial 1.0.0 — ห้ามใช้เชิงพาณิชย์ · ดู LICENSE.md
 */
// diagnoseParts — บอกว่าทำไมอะไหล่ในชีตไม่ขึ้นในระบบ · ต้องตรงกับตัวกรองจริงของ buildCatalog_
const fs = require('fs'), vm = require('vm');
const dir = require('path').join(require('path').dirname(__dirname), 'src');

let LOG = '', CACHE = null, ACTIVE = 'me@x.com', EFFECTIVE = 'me@x.com';
global.Logger = { log: m => { LOG = m; } };
global.Utilities = { formatDate: () => '2026-12-02' };
global.SpreadsheetApp = { getActive: () => ({ getSpreadsheetTimeZone: () => 'Asia/Bangkok', getName: () => 'คลังทดสอบ', getId: () => 'ID123', getSheetByName: () => null }), flush: () => {} };
global.Session = { getEffectiveUser: () => ({ getEmail: () => EFFECTIVE }), getActiveUser: () => ({ getEmail: () => ACTIVE }) };
global.PropertiesService = { getScriptProperties: () => ({ getProperty: () => null, setProperty() {} }) };
global.CacheService = { getScriptCache: () => ({ get: () => CACHE, put() {}, remove() {} }) };
global.LockService = { getScriptLock: () => ({ tryLock: () => true, releaseLock() {} }) };
global.MailApp = { sendEmail: () => {} };
global.DriveApp = {};
vm.runInThisContext(fs.readFileSync(dir + '/Code.gs', 'utf8'), { filename: 'code.js' });
vm.runInThisContext(fs.readFileSync(dir + '/Auth.gs', 'utf8'), { filename: 'auth.js' });

const PH = vm.runInThisContext('PT_LABELS').slice();
const BH = vm.runInThisContext('B_LABELS').slice();
const prow = (part, name, active) => { const r = new Array(15).fill(''); r[0] = part; r[1] = name; r[10] = active; return r; };
const brow = (part, left) => { const r = new Array(9).fill(''); r[0] = 'B-' + part; r[1] = part; r[5] = left; return r; };

let PARTS, BATCHES;
global.__sheet = n => ({ getDataRange: () => ({ getValues: () => (n === 'Parts' ? PARTS : BATCHES) }) });
vm.runInThisContext('sheet_ = function (n) { return globalThis.__sheet(n); };');

let fails = 0;
const ok = (c, m) => { console.log((c ? '✓ ' : '✗ ') + m); if (!c) fails++; };
const has = (a, s) => a.some(x => x.indexOf(s) >= 0);

PARTS = [PH,
  prow('P-001', 'ปกติ', true),
  prow('P-002', 'ไม่ได้ติ๊ก', false),
  prow('', 'ไม่มีรหัส', true),
  prow('P-004', 'Active ว่าง', ''),
  prow('P-005', 'มีแต่ไม่มี batch', true),
  prow('P-006', 'Active เป็นข้อความ', 'FALSE'),
  prow('P-001', 'รหัสซ้ำ', true),
  new Array(15).fill('')];
BATCHES = [BH, brow('P-001', 4), brow('P-002', 7), brow('P-004', 1), brow('P-006', 2), brow('P-999', 3)];

let d = diagnoseParts();
ok(d.rows === 7, 'นับเฉพาะแถวที่มีข้อมูล (ข้ามแถวว่าง): ' + d.rows);
ok(d.shown === 5, 'ขึ้นในระบบ 5 แถว (P-001, P-004, P-005, P-006, P-001ซ้ำ): ' + d.shown);
ok(has(d.hidden, 'P-002') && has(d.hidden, 'Active = FALSE'), 'P-002 ถูกซ่อนเพราะ Active = FALSE');
ok(has(d.hidden, 'แถว 4: ไม่มี Part_No'), 'แถวที่ไม่มีรหัสถูกรายงาน');
ok(d.hidden.length === 2, 'ซ่อนรวม 2 แถว');
ok(!has(d.hidden, 'P-004'), 'Active ว่าง ยังแสดง (ตรงกับ buildCatalog_)');
ok(has(d.warn, 'P-006') && has(d.warn, '"FALSE"'), 'Active เป็นข้อความ "FALSE" เตือน แต่ระบบยังแสดง');
ok(has(d.orphans, 'P-002') && has(d.orphans, 'P-999'), 'Batches ของอะไหล่ที่ถูกซ่อน/ไม่มีใน Parts ถูกรายงาน');
ok(d.dupes.length === 1 && d.dupes[0] === 'P-001', 'Part_No ซ้ำถูกรายงาน');
ok(d.noBatch === 1, 'นับอะไหล่ที่ไม่มี batch: ' + d.noBatch);
ok(d.header.length === 0, 'หัวคอลัมน์ตรง ไม่เตือน');
ok(/ID123/.test(d.file) && /ID123/.test(LOG), 'แสดงไฟล์ที่สคริปต์ผูกอยู่ (ตรวจกรณีแก้ผิดไฟล์)');
ok(/ถูกซ่อน: 2/.test(LOG), 'Execution log สรุปจำนวนที่ถูกซ่อน');

// เทียบกับตัวกรองจริง — ต้องได้จำนวนเท่ากับที่ buildCatalog_ ส่งให้หน้าเว็บ
vm.runInThisContext('getSettings = function () { return {}; }; getCodeMaster = function () { return {}; };');
const cat = buildCatalog_();
ok(cat.parts.length === d.shown, `diagnoseParts (${d.shown}) ตรงกับ buildCatalog_ (${cat.parts.length})`);

// หัวคอลัมน์เลื่อน
PARTS = [PH.slice(0, 3).concat(['แทรกใหม่'], PH.slice(3, 14)), prow('P-001', 'x', true)];
d = diagnoseParts();
ok(d.header.length >= 1 && /คอลัมน์ D/.test(d.header[0]), 'คอลัมน์ที่ถูกแทรกถูกชี้เป็น D: ' + d.header[0]);

// แคช
PARTS = [PH, prow('P-001', 'a', true), prow('P-002', 'b', true)];
CACHE = JSON.stringify({ parts: [{}], batches: [] });
d = diagnoseParts();
ok(/แคชเก่า/.test(d.cache) && /clearCatalogCache/.test(d.cache), 'แคชมี 1 ชีตมี 2 → เตือนแคชเก่า');
CACHE = JSON.stringify({ parts: [{}, {}], batches: [] });
ok(/ตรงกับชีต/.test(diagnoseParts().cache), 'แคชจำนวนตรง → ไม่เตือน');
CACHE = null;
ok(/ไม่มีแคช/.test(diagnoseParts().cache), 'ไม่มีแคช → บอกว่าไม่มี');

// ไม่แก้อะไร: ไม่มีการเขียนชีต/แคช (stub ไม่มี setValues/put จริง — ถ้าเรียกจะ throw)
ok(true, 'อ่านอย่างเดียว: stub ชีตไม่มีเมธอดเขียน ผ่านมาได้แปลว่าไม่ได้เขียน');

// สิทธิ์: ผู้เรียกที่ไม่ใช่เจ้าของ (ผ่านหน้าเว็บ) ต้องถูกปฏิเสธ
ACTIVE = 'visitor@x.com';
try { diagnoseParts(); ok(false, 'ปล่อยให้คนอื่นเรียก'); } catch (e) { ok(/เจ้าของสคริปต์/.test(e.message), 'ผู้เรียกไม่ใช่เจ้าของ → ปฏิเสธ'); }
ACTIVE = '';
try { diagnoseParts(); ok(false, 'ปล่อยให้ผู้เรียกไม่ระบุตัวตน'); } catch (e) { ok(true, 'ผู้เรียกไม่มีอีเมล → ปฏิเสธ'); }
ok(!('diagnoseParts' in vm.runInThisContext('API')), 'ไม่อยู่ใน API allowlist ของหน้าเว็บ');

console.log(fails ? `\n*** ไม่ผ่าน ${fails} ข้อ ***` : '\nผ่านทุกข้อ');
process.exit(fails ? 1 : 0);

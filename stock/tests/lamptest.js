/*! Free CMMS for poor engineers — https://github.com/twnote05/Free-CMMS-For-poor-Engineer
 *  Required Notice: Copyright 2026 IE จอมขี้เกียจ
 *  PolyForm Noncommercial 1.0.0 — ห้ามใช้เชิงพาณิชย์ · ดู LICENSE.md
 */
// หลอด UV เครื่อง UV 2 — ลงทะเบียน (ออกรหัสแท็ก UV-L-yymmdd-NN) · ติดตั้ง/ถอด/หมดอายุ · อายุสะสมข้ามการติดตั้ง
//   1) รหัสแท็ก = วันที่ซื้อ + ลำดับของวันนั้น ต่อเลขจากที่เคยออกไว้ ไม่ซ้ำ
//   2) หนึ่งตำแหน่งมีหลอดได้ดวงเดียว · ติดตั้งได้เฉพาะ "สำรอง" · หมดอายุแล้วไม่ย้อนกลับ
//   3) อายุหลอดสะสม: ถอดไปพักแล้วติดกลับ วันที่ใช้ไปแล้วไม่หาย (ต่างจากใบมีดที่นับใหม่)
//   4) กดซ้ำด้วย ref เดิม = ไม่ลงทะเบียนซ้ำ · ช่างลงทะเบียนเองไม่ได้
const fs = require('fs'), vm = require('vm');
const dir = require('path').join(require('path').dirname(__dirname), 'src');

const BOOK = {};
function sheetFrom(name, rows) {
  const sh = {
    _rows: rows,
    getName: () => name,
    getLastRow: () => sh._rows.length,
    getLastColumn: () => Math.max(0, ...sh._rows.map(r => r.length)),
    getMaxColumns: () => Math.max(0, ...sh._rows.map(r => r.length)),
    setFrozenRows() { return sh; },
    insertColumnsAfter() {},
    getDataRange: () => ({ getValues: () => { const w = sh.getMaxColumns(); return sh._rows.map(r => { const c = r.slice(); while (c.length < w) c.push(''); return c; }); } }),
    getRange: (r, c, nr, nc) => ({
      getValues: () => sh._rows.slice(r - 1, r - 1 + nr).map(x => x.slice(c - 1, c - 1 + nc)),
      setValues(v) {
        v.forEach((row, i) => {
          const at = r - 1 + i, cur = sh._rows[at] || [];
          row.forEach((x, j) => { if (x === undefined) throw new Error('setValues ได้ undefined'); cur[c - 1 + j] = x; });
          sh._rows[at] = cur;
        });
        return this;
      },
      setFontWeight() { return this; }, setBackground() { return this; }
    })
  };
  return (BOOK[name] = sh);
}

global.Logger = { log() {} };
global.Utilities = {
  formatDate(d, _tz, p) {
    const z = n => String(n).padStart(2, '0');
    return p.replace('yyyy', d.getFullYear()).replace('MM', z(d.getMonth() + 1)).replace('dd', z(d.getDate()))
            .replace('HH', z(d.getHours())).replace('mm', z(d.getMinutes()));
  },
  base64Decode: () => []
};
global.SpreadsheetApp = {
  getActive: () => ({
    getSpreadsheetTimeZone: () => 'Asia/Bangkok',
    getSheetByName: n => BOOK[n] || null,
    insertSheet: n => sheetFrom(n, [])
  }),
  flush() {}
};
global.Session = { getEffectiveUser: () => ({ getEmail: () => 'script@test' }) };
global.PropertiesService = { getScriptProperties: () => ({ getProperty: () => null, setProperty() {} }) };
global.CacheService = { getScriptCache: () => ({ get: () => null, put() {}, remove() {} }) };   // กันซ้ำต้องพึ่ง Ref_Log จริง ๆ
global.LockService = { getScriptLock: () => ({ tryLock: () => true, releaseLock() {} }) };

vm.runInThisContext(fs.readFileSync(dir + '/Code.gs', 'utf8'), { filename: 'code.js' });
vm.runInThisContext(fs.readFileSync(dir + '/Auth.gs', 'utf8'), { filename: 'auth.js' });
const run = code => vm.runInThisContext(code);

let fails = 0;
const ok = (c, m) => { console.log((c ? '✓ ' : '✗ ') + m); if (!c) fails++; };
const throws = (fn, re, m) => {
  try { fn(); ok(false, m + ' — ไม่โยน error'); }
  catch (e) { ok(re.test(e.message), m + (re.test(e.message) ? '' : ' — ข้อความ: ' + e.message)); }
};
const as = (role, name) => run(`SESSION_USER = ${JSON.stringify({ email: name + '@x', role, name })};`);
const todayYmd = () => run('ymd_(new Date())');
const lamps = () => run('getLamps()').lamps;
const lamp = id => lamps().find(l => l.id === id);
const J = o => JSON.stringify(o);
const ago = n => run(`new Date(Date.now() - ${n} * 864e5)`);

function reset() { Object.keys(BOOK).forEach(k => delete BOOK[k]); as('LEAD', 'หัวหน้า'); }

// ---- 1) รหัสแท็ก ----
ok(run("lampCode_('2026-11-26', 1)") === 'UV-L-261126-01', 'รหัส = UV-L-yymmdd-NN (ตัวอย่างของผู้ใช้)');
ok(run("lampCode_('2027-01-05', 12)") === 'UV-L-270105-12', 'ปี/เดือน/วันเลขตัวเดียวเติม 0');
ok(run("lampCode_('2026-11-26', 100)") === 'UV-L-261126-100', 'เกิน 99 ยาวขึ้นเองเป็น 3 หลัก ไม่ตัด');

// ---- 2) ลงทะเบียน ----
reset();
ok(run('getLamps()').lamps.length === 0, 'ยังไม่มีชีต Lamps → รายการว่าง ไม่พัง');
let r = run(`registerLamps(${J({ buyDate: '2026-11-26', qty: 3, note: 'ซื้อจาก ABC', ref: 'r1' })})`);
ok(J(r.created) === J(['UV-L-261126-01', 'UV-L-261126-02', 'UV-L-261126-03']), 'ลงทะเบียน 3 ดวง → 01 02 03');
ok(BOOK.Lamps && BOOK.Lamp_Log, 'สร้างชีต Lamps + Lamp_Log เองครั้งแรก (ไม่ต้องรัน setup)');
ok(lamps().length === 3 && lamps().every(l => l.status === 'สำรอง' && l.buy === '2026-11-26' && l.note === 'ซื้อจาก ABC'), 'ทุกดวงเข้าเป็นสำรอง พร้อมวันที่ซื้อและหมายเหตุ');
ok(BOOK.Lamp_Log._rows.length === 4, 'ลง Lamp_Log ดวงละหนึ่งแถว (หัว + 3)');

r = run(`registerLamps(${J({ buyDate: '2026-11-26', qty: 2, ref: 'r2' })})`);
ok(J(r.created) === J(['UV-L-261126-04', 'UV-L-261126-05']), 'ซื้อวันเดียวกันอีกล็อต → เลขต่อจากเดิม (04 05) ไม่ซ้ำ');
r = run(`registerLamps(${J({ buyDate: '2026-10-05', qty: 1, ref: 'r3' })})`);
ok(J(r.created) === J(['UV-L-261005-01']), 'วันซื้อใหม่ → เริ่ม 01 ใหม่');
r = run(`registerLamps(${J({ qty: 1, ref: 'r4' })})`);
const tY = todayYmd(), stemToday = 'UV-L-' + tY.slice(2, 4) + tY.slice(5, 7) + tY.slice(8, 10) + '-';
ok(r.created[0].indexOf(stemToday) === 0, 'ไม่ใส่วันที่ซื้อ = วันนี้ (เลขต่อจากที่เคยออกให้วันนี้แล้ว)');

const before = BOOK.Lamps._rows.length;
r = run(`registerLamps(${J({ buyDate: '2026-11-26', qty: 3, ref: 'r1' })})`);
ok(r.duplicate === true && BOOK.Lamps._rows.length === before, 'กดซ้ำด้วย ref เดิม (เน็ตหลุดตอนตอบกลับ) → ไม่ลงทะเบียนซ้ำ');
ok(J(r.created) === J(['UV-L-261126-01', 'UV-L-261126-02', 'UV-L-261126-03']), '… และคืนรหัสชุดเดิมให้พิมพ์แท็กต่อได้');

const D = n => run(`ymd_(new Date(Date.now() + ${n} * 864e5))`);
throws(() => run(`registerLamps(${J({ buyDate: D(3), qty: 1 })})`), /อนาคต/, 'วันที่ซื้อในอนาคตไม่ได้');
throws(() => run(`registerLamps(${J({ buyDate: '2026-02-31', qty: 1 })})`), /ไม่ถูกต้อง/, 'วันที่ไม่มีจริง (31 ก.พ.)');
throws(() => run(`registerLamps(${J({ buyDate: '26/11/2026', qty: 1 })})`), /ไม่ถูกต้อง/, 'รูปแบบวันที่เพี้ยน');
throws(() => run(`registerLamps(${J({ qty: 0 })})`) && run(`registerLamps(${J({ qty: -2 })})`), /1–50/, 'จำนวนต้องมากกว่า 0');
throws(() => run(`registerLamps(${J({ qty: 51 })})`), /1–50/, 'ครั้งละไม่เกิน 50 ดวง');
as('TECH', 'ช่าง');
throws(() => run(`registerLamps(${J({ qty: 1 })})`), /สิทธิ์ไม่พอ/, 'ช่างลงทะเบียนหลอดเองไม่ได้ (หัวหน้าช่างขึ้นไป)');

// ---- 3) ติดตั้ง / ถอด / หมดอายุ ----
as('TECH', 'ช่าง');
throws(() => run("lampAction('UV-L-261126-01', 'INSTALL', {})"), /เครื่องและตำแหน่ง/, 'ติดตั้งต้องระบุเครื่อง+ตำแหน่ง');
run(`lampAction('UV-L-261126-01', 'INSTALL', ${J({ machine: 'UV02', position: 'L1', ref: 'a1' })})`);
ok(lamp('UV-L-261126-01').status === 'ติดตั้งอยู่' && lamp('UV-L-261126-01').machine === 'UV02' && lamp('UV-L-261126-01').position === 'L1', 'ติดตั้งแล้วสถานะ/เครื่อง/ตำแหน่งถูก');
throws(() => run(`lampAction('UV-L-261126-02', 'INSTALL', ${J({ machine: 'UV02', position: 'L1' })})`), /ติดตั้งอยู่ — ถอดดวงนั้นออกก่อน/, 'ตำแหน่งเดียวกันมีหลอดอยู่ → ไม่ทับ');
throws(() => run("lampAction('UV-L-261126-01', 'INSTALL', { machine: 'UV02', position: 'L2' })"), /เฉพาะหลอดที่สถานะ "สำรอง"/, 'ติดตั้งซ้ำดวงที่ติดอยู่แล้ว');
run(`lampAction('UV-L-261126-02', 'INSTALL', ${J({ machine: 'UV02', position: 'L2' })})`);
throws(() => run("lampAction('UV-L-261126-03', 'REMOVE', {})"), /ถอดได้เฉพาะหลอดที่ติดตั้งอยู่/, 'ถอดดวงที่เป็นสำรอง');
throws(() => run("lampAction('UV-L-999999-01', 'REMOVE', {})"), /ไม่พบหลอด/, 'รหัสที่ไม่มี');
throws(() => run("lampAction('UV-L-261126-03', 'STEAL', {})"), /ไม่รู้จัก/, 'คำสั่งแปลก ๆ');

// ---- 4) อายุสะสมข้ามการติดตั้ง ----
{
  const row = BOOK.Lamps._rows.find(x => x[0] === 'UV-L-261126-01');
  row[5] = ago(10);                                              // ติดตั้งมา 10 วัน
  let l = lamp('UV-L-261126-01');
  ok(l.runningDays === 10 && l.days === 10 && l.hours === 240 && l.maxHours === 1000 && l.hoursPerDay === 24 && l.pct === 24,
     'ติดมา 10 วัน = 240 ชม. จากรอบ 1,000 → 24%');
  ok(l.kind === 'lamp', 'ทำเครื่องหมาย kind=lamp ให้หน้ามอนิเตอร์แยกแถวหลอดออกจากใบมีด');

  as('TECH', 'ช่าง');
  const rm = run("lampAction('UV-L-261126-01', 'REMOVE', { note: 'พักเครื่อง' })");
  ok(rm.days === 10 && rm.status === 'สำรอง', 'ถอดออก → สำรอง บวก 10 วันเข้าอายุสะสม');
  l = lamp('UV-L-261126-01');
  ok(l.status === 'สำรอง' && l.machine === '' && l.position === '' && l.days === 10 && l.hours === null, 'ถอดแล้วเครื่อง/ตำแหน่งว่าง แต่อายุสะสม 10 วันยังอยู่');
  run(`lampAction('UV-L-261126-01', 'INSTALL', ${J({ machine: 'UV02', position: 'L1' })})`);
  l = lamp('UV-L-261126-01');
  ok(l.days === 10 && l.runningDays === 0 && l.hours === 240 && l.pct === 24, 'ติดกลับ → วันที่ใช้ไปแล้วไม่หาย: รวม 10 วัน = 240 ชม. (ใบมีดจะนับใหม่ แต่หลอดไม่)');
  BOOK.Lamps._rows.find(x => x[0] === 'UV-L-261126-01')[5] = ago(5);
  l = lamp('UV-L-261126-01');
  ok(l.days === 15 && l.runningDays === 5 && l.hours === 360 && l.pct === 36, 'ติดอยู่อีก 5 วัน → สะสม 15 วัน = 360 ชม. → 36%');
}

run("lampAction('UV-L-261126-01', 'RETIRE', { note: 'หมดอายุ' })");
ok(lamp('UV-L-261126-01').status === 'หมดอายุ' && lamp('UV-L-261126-01').days === 15 && lamp('UV-L-261126-01').position === '', 'หมดอายุ: ตำแหน่งว่าง เก็บอายุที่ใช้ไปทั้งหมด (15 วัน)');
throws(() => run("lampAction('UV-L-261126-01', 'RETIRE', {})"), /หมดอายุไปแล้ว/, 'หมดอายุแล้วปลดซ้ำไม่ได้');
throws(() => run(`lampAction('UV-L-261126-01', 'INSTALL', ${J({ machine: 'UV02', position: 'L1' })})`), /เฉพาะหลอดที่สถานะ "สำรอง"/, 'หมดอายุแล้วติดตั้งกลับไม่ได้');
run(`lampAction('UV-L-261126-03', 'RETIRE', ${J({ note: 'แตกตอนเปิดกล่อง' })})`);
ok(lamp('UV-L-261126-03').status === 'หมดอายุ', 'หลอดสำรองที่แตก ปลดได้โดยไม่ต้องติดตั้ง');

// ซ้ำด้วย ref เดิม
{
  const n = BOOK.Lamp_Log._rows.length;
  run(`lampAction('UV-L-261126-04', 'INSTALL', ${J({ machine: 'UV02', position: 'L3', ref: 'dup1' })})`);
  const r2 = run(`lampAction('UV-L-261126-04', 'INSTALL', ${J({ machine: 'UV02', position: 'L3', ref: 'dup1' })})`);
  ok(r2.duplicate === true && BOOK.Lamp_Log._rows.length === n + 1, 'กดติดตั้งซ้ำด้วย ref เดิม → ไม่เขียนประวัติซ้ำ');
}

// ---- 5) ประวัติ ----
{
  const log = run("getLampLog('UV-L-261126-01')");
  ok(log.length >= 5 && log[0].action === 'หมดอายุ / เลิกใช้', 'ประวัติใหม่สุดก่อน');
  const rem = log.find(x => x.action === 'ถอดออก');
  ok(rem && rem.machine === 'UV02' && rem.position === 'L1' && rem.days === 10 && rem.note === 'พักเครื่อง', 'ประวัติถอดออกบอกว่าถอดจากเครื่อง/ตำแหน่งไหน กี่วัน');
  ok(log.some(x => /^รับเข้า \(ซื้อ 2026-11-26\)/.test(x.action)), 'ประวัติมีบรรทัดรับเข้า + วันที่ซื้อ');
  ok(run("getLampLog('')").length > log.length, 'ไม่ระบุรหัส = ทั้งหมด');
}

// ---- 6) เกณฑ์ชั่วโมงในค่าตั้ง ----
{
  run("getSettings = (function (orig) { return function () { return Object.assign(orig(), { LAMP_MAX_HOURS: '0', LAMP_HOURS_PER_DAY: '12' }); }; })(getSettings);");
  const l = lamp('UV-L-261126-02') || lamps().find(x => x.status === 'ติดตั้งอยู่');
  ok(l && l.maxHours === 0 && l.pct === null && l.hoursPerDay === 12, 'LAMP_MAX_HOURS = 0 → ไม่คิด % · LAMP_HOURS_PER_DAY ใช้ค่าที่ตั้ง');
}

// ---- 7) โครงระบบ ----
ok(run("['getLamps','registerLamps','lampAction','getLampLog'].every(n => typeof API[n] === 'function')"), 'ทั้ง 4 ฟังก์ชันอยู่ใน allowlist ของ API');
ok(run("LOCKED_SHEETS.some(x => x[0] === 'Lamp_Log')") && !run("LOCKED_SHEETS.some(x => x[0] === 'Lamps')"), 'Lamp_Log ถูกล็อกเป็นหลักฐาน (Lamps แก้ผ่านระบบเท่านั้น แต่ไม่ล็อกเหมือน Blades/Tools)');
ok(run("LP_LABELS.length === 8 && LP.NOTE === 7"), 'โครงคอลัมน์ Lamps ตรงกับหัวตาราง');

console.log(fails ? '\n✗ ไม่ผ่าน ' + fails + ' ข้อ' : '\nหลอด UV ผ่านทุกข้อ');
process.exit(fails ? 1 : 0);

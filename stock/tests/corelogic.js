/*! Free CMMS for poor engineers — https://github.com/twnote05/Free-CMMS-For-poor-Engineer
 *  Required Notice: Copyright 2026 IE จอมขี้เกียจ
 *  PolyForm Noncommercial 1.0.0 — ห้ามใช้เชิงพาณิชย์ · ดู LICENSE.md
 */
/**
 * ตรรกะแกนกลางใน Code.gs / Auth.gs — FIFO, คืนของ, นับสต๊อก, รหัสอะไหล่, ใบมีด, สิทธิ์
 *
 * ชุดทดสอบพวกนี้เขียนไว้ในไฟล์อยู่แล้ว (`runAllTests()` ท้าย Code.gs) แต่เดิมต้องเปิด
 * ตัวแก้ไข Apps Script กด Run เอง ซึ่งแปลว่าในทางปฏิบัติแทบไม่มีใครรัน
 * ไฟล์นี้ดึงมารันด้วย node ให้ติดไปกับ `node tests/run.js` เหมือนชุดอื่น
 *
 * สตับเฉพาะของที่เป็น API ของ Apps Script ล้วน ๆ — ตรรกะที่ทดสอบเป็นของจริงทั้งหมด
 */
const fs = require('fs'), vm = require('vm'), crypto = require('crypto');
const dir = require('path').join(require('path').dirname(__dirname), 'src');   // ไฟล์ที่เอาไปวางใน Apps Script อยู่ใน src/

global.Logger = { log() {} };

global.Utilities = {
  DigestAlgorithm: { SHA_256: 'SHA_256' },
  Charset: { UTF_8: 'UTF_8' },
  // Apps Script คืนเป็น array ของ byte — Buffer.map() คืน Buffer จึงต้องแปลงเป็น array ก่อน
  computeDigest(_alg, text) {
    return Array.from(crypto.createHash('sha256').update(String(text), 'utf8').digest());
  },
  getUuid() { return crypto.randomUUID(); },
  // รองรับเฉพาะรูปแบบที่โค้ดนี้ใช้จริง — ไม่ได้เขียน formatDate ขึ้นใหม่ทั้งตัว
  formatDate(d, _tz, pattern) {
    const p = n => String(n).padStart(2, '0');
    return pattern
      .replace('yyyy', d.getFullYear())
      .replace('MM', p(d.getMonth() + 1))
      .replace('dd', p(d.getDate()))
      .replace('HH', p(d.getHours()))
      .replace('mm', p(d.getMinutes()))
      .replace('ss', p(d.getSeconds()));
  }
};

// ตรรกะที่ทดสอบไม่แตะชีต — ขอแค่ timezone สำหรับจัดรูปแบบวันที่
global.SpreadsheetApp = {
  getActive: () => ({ getSpreadsheetTimeZone: () => 'Asia/Bangkok' })
};

// session เก็บใน Script Properties — เทสนี้ไม่มี session จริง คืนว่างเสมอ
global.PropertiesService = {
  getScriptProperties: () => ({
    getProperty: () => null,
    setProperty() {},
    deleteProperty() {}
  })
};
global.Session = { getEffectiveUser: () => ({ getEmail: () => 'script@test' }) };

vm.runInThisContext(fs.readFileSync(dir + '/Code.gs', 'utf8'), { filename: 'code.js' });
vm.runInThisContext(fs.readFileSync(dir + '/Auth.gs', 'utf8'), { filename: 'auth.js' });

// รันทีละชุด ไม่ใช้ runAllTests() ตรง ๆ เพราะมันหยุดที่ชุดแรกที่พัง
// อยากเห็นว่าพังกี่ชุดในรอบเดียว
const SUITES = [
  ['testFifo_',     'FIFO — ของเก่าออกก่อน ใกล้หมดอายุมาก่อน ต้นทุนตาม batch ที่หยิบจริง'],
  ['testReturn_',   'คืนของกลับเข้า batch เดิมที่มันออกไป'],
  ['testAudit_',    'บันทึกการแก้ไข — "45" กับ 45 ไม่นับเป็นการเปลี่ยน'],
  ['testArchive_',  'ย้าย batch ที่หมดและเก่าเท่านั้น ที่ยังมีของหรือยังใหม่ต้องอยู่'],
  ['testDupes_',    'จับรหัสซ้ำข้ามตัวพิมพ์เล็กใหญ่และช่องว่าง'],
  ['testReorder_',  'จำนวนที่ควรสั่ง — เติมถึง Max แล้วปัดขึ้นตาม MOQ'],
  ['testPartCode_', 'รหัส Code SP V1 — running นับต่อ code4 ไม่ถมรูที่ว่าง'],
  ['testBlade_',    'อายุใบมีดนับเป็นวัน ไม่ติดลบ ข้ามปีได้'],
  ['testAuth_',     'PIN ต้อง salt · token ไม่ซ้ำ · ประตู API ปฏิเสธ helper ส่วนตัวและ token ปลอม']
];

let bad = 0;
for (const [fn, what] of SUITES) {
  try {
    vm.runInThisContext(fn + '()');
    console.log('✓ ' + what);
  } catch (e) {
    bad++;
    console.log('✗ ' + what + ' — ' + e.message);
  }
}

/* ---- เกณฑ์ชั่วโมงใบมีด ---------------------------------------------------
   ข้อตกลงที่ต้องไม่ถูกแก้ทีหลังโดยไม่ตั้งใจ: ชั่วโมงนับจาก "ติดตั้งครั้งล่าสุด"
   เท่านั้น ไม่ใช่ Days_Used_Total — ของจริงมีใบที่สะสมมา 1,798 วัน ถ้านับอายุรวม
   ทุกใบจะเกินเกณฑ์หมดตั้งแต่วันแรก แล้วไม่มีใครอ่านการเตือน                      */
const ago = d => new Date(Date.now() - d * 864e5);
const BLADE_ROWS = [
  ['Blade_ID', 'Spec', 'Machine', 'Position', 'Status', 'Install_Date',
   'Days_Used_Total', 'Sharpen_Count', 'Last_Sharpen', 'Note'],
  // ติดมา 100 วัน × 24 = 2,400 ชม. → เกิน 2,000
  ['B-OVER',  '', 'CM1', 'L', 'ติดตั้งอยู่', ago(100), 0,    0, '', ''],
  // อายุรวมเยอะมาก แต่เพิ่งติดได้ 10 วัน → 240 ชม. ยังไม่ถึงกำหนด
  ['B-FRESH', '', 'CM2', 'L', 'ติดตั้งอยู่', ago(10),  1798, 5, '', ''],
  // สำรองอยู่ในคลัง ไม่ได้เดินเครื่อง → ไม่ต้องคิดชั่วโมง
  ['B-SPARE', '', '',    '',  'สำรอง',      '',       420,  2, '', ''],
  // ติดตั้งอยู่แต่ไม่รู้ว่าตั้งแต่เมื่อไหร่ → ต้องฟ้อง ไม่ใช่เงียบ
  ['B-NODATE','', 'CM3', 'R', 'ติดตั้งอยู่', '',       0,    0, '', '']
];

globalThis.__BLADES = {
  getLastRow() { return BLADE_ROWS.length; },
  getDataRange() { return { getValues: () => BLADE_ROWS }; }
};
vm.runInThisContext('requireRole_ = function () {};');
vm.runInThisContext('ss_ = function () { return {' +
  ' getSheetByName: function () { return globalThis.__BLADES; },' +
  ' getSpreadsheetTimeZone: function () { return "Asia/Bangkok"; } }; };');
vm.runInThisContext("getSettings = function () { return { BLADE_HOURS_PER_DAY: '24', BLADE_MAX_HOURS: '2000' }; };");

const byId = {};
vm.runInThisContext('getBlades()').blades.forEach(b => byId[b.id] = b);

function want(id, field, expected, what) {
  const got = byId[id] ? byId[id][field] : '(ไม่มีใบนี้)';
  const ok = got === expected;
  console.log((ok ? '✓ ' : '✗ ') + what + (ok ? '' : ` — ได้ ${got} คาด ${expected}`));
  if (!ok) bad++;
}

want('B-OVER',   'hours', 2400, 'ติด 100 วัน = 2,400 ชม.');
want('B-OVER',   'pct',    120, 'เกินเกณฑ์ 2,000 → 120%');
want('B-FRESH',  'hours',  240, 'อายุรวม 1,798 วัน ไม่ถูกนับ — เพิ่งติด 10 วัน = 240 ชม.');
want('B-FRESH',  'pct',     12, 'ใบที่เพิ่งติดยังไม่ถึงกำหนด แม้อายุรวมจะสูง');
want('B-OVER',   'hoursPerDay', 24, 'ส่ง hoursPerDay ให้หน้ามอนิเตอร์แปลงชั่วโมงเป็นวัน');
want('B-SPARE',  'hours', null, 'ใบสำรองไม่คิดชั่วโมง');
want('B-NODATE', 'hours', null, 'ไม่มีวันติดตั้ง = คำนวณไม่ได้');
want('B-NODATE', 'noInstallDate', true, 'ติดตั้งอยู่แต่ไม่มีวันติดตั้ง → ฟ้องให้ไปเติม');

// ---- บทบาทที่ใช้ร่วมกับระบบแจ้งซ่อม (ชีต Users ชุดเดียวกัน) ----
// ผู้จัดการโรงงาน/รอง/ผู้จัดการแผนก/ผู้ดูแลระบบ ต้องได้ระดับสูงสุดเท่า ENG ไม่งั้นล็อกอินได้แต่ทำอะไรไม่ได้ (RANK 0)
{
  const ranks = JSON.parse(vm.runInThisContext('JSON.stringify(RANK)'));
  const app = require('fs').readFileSync(require('path').join(__dirname, '..', 'src', 'App.js.html'), 'utf8');
  const appRank = JSON.parse(app.match(/const RANK = (\{[^}]*\});/)[1].replace(/(\w+):/g, '"$1":'));
  const ok = (cond, msg) => { if (!cond) { bad++; console.log('✗ ' + msg); } else console.log('✓ ' + msg); };
  ['GM', 'DGM', 'DM', 'ADMIN'].forEach(r => ok(ranks[r] === ranks.ENG, r + ' ระดับเท่า ENG (เห็นตั้งค่า อนุมัติ/ปลดระวางได้)'));
  ok(ranks.MT === ranks.TECH, 'MT (ช่างซ่อมบำรุง) เท่าช่าง');
  ok(JSON.stringify(ranks) === JSON.stringify(appRank), 'ตารางระดับฝั่งหน้าเว็บตรงกับฝั่ง server');
  const th = app.match(/const ROLE_TH = (\{[^;]*\});/)[1];
  Object.keys(ranks).forEach(r => ok(th.includes(r + ':'), 'ROLE_TH มีป้ายของ ' + r));
}

console.log(bad ? `\n*** ไม่ผ่าน ${bad} ชุด ***` : '');
process.exit(bad ? 1 : 0);

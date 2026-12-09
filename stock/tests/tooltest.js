/*! Free CMMS for poor engineers — https://github.com/twnote05/Free-CMMS-For-poor-Engineer
 *  Required Notice: Copyright 2026 IE จอมขี้เกียจ
 *  PolyForm Noncommercial 1.0.0 — ห้ามใช้เชิงพาณิชย์ · ดู LICENSE.md
 */
// เครื่องมือวัด + ยืม/คืน + สอบเทียบ — กติกาที่ออดิทถามถึง
//   1) เครื่องมือวัดที่เลยกำหนดสอบเทียบ / ไม่มีข้อมูลสอบเทียบ ต้องยืมไม่ได้
//   2) ผลสอบเทียบ "ไม่ผ่าน" ต้องดึงเครื่องมือออกจากการใช้งานเอง
//   3) ใครถืออยู่ตอนนี้ได้จากประวัติ ไม่ใช่ช่องที่ใครแก้ทับได้
//   4) แก้ข้อมูลเครื่องมือผ่านฟอร์มห้ามเขียนทับผลสอบเทียบ
const fs = require('fs'), vm = require('vm');
const dir = require('path').join(require('path').dirname(__dirname), 'src');

// ---- ชีตในหน่วยความจำ ----
const BOOK = {};
function sheetFrom(name, rows) {
  const sh = {
    _rows: rows,
    getName: () => name,
    getLastRow: () => sh._rows.length,
    getLastColumn: () => Math.max(...sh._rows.map(r => r.length)),
    getMaxColumns: () => Math.max(...sh._rows.map(r => r.length)),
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
global.CacheService = { getScriptCache: () => ({ get: () => null, put() {}, remove() {} }) };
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

const D = n => { const d = new Date(Date.now() + n * 864e5); return run(`ymd_(new Date(${d.getTime()}))`); };
const HEAD = run('TL_LABELS');
const TLOG_HEAD = ['Timestamp', 'Tool_ID', 'Action', 'Who', 'Result', 'Cert', 'Due', 'User', 'Note'];
// [id, name, qty, unit, team, holder, date, price, status, image, note, kind, spec, serial, calLast, calDays, cert]
const T = (id, o) => [id, o.name || id, 1, 'ชิ้น', 'ช่าง', '', '', 0, o.status || 'ใช้งาน', '', '',
                      o.kind || 'ทั่วไป', '', '', o.last || '', o.days || '', o.cert || ''];
function reset() {
  Object.keys(BOOK).forEach(k => delete BOOK[k]);
  sheetFrom('Tools', [HEAD,
    T('TL0001', { name: 'ประแจ' }),
    T('TL0002', { name: 'เวอร์เนียร์ OK', kind: 'เครื่องมือวัด', last: D(-100), days: 365 }),
    T('TL0003', { name: 'ตลับเมตร เลยกำหนด', kind: 'เครื่องมือวัด', last: D(-400), days: 365 }),
    T('TL0004', { name: 'ไมโครมิเตอร์ ไม่มีข้อมูล', kind: 'เครื่องมือวัด' }),
    T('TL0005', { name: 'สว่านชำรุด', status: 'ชำรุด' })]);
  sheetFrom('Tool_Log', [TLOG_HEAD]);
  as('TECH', 'ต้น');
}
const tool = id => run('getTools()').find(t => t.id === id);

// ---- 1) toolCal_ — คำนวณล้วน ----
const cal = (k, l, d, t) => run(`toolCal_(${JSON.stringify(k)}, ${JSON.stringify(l)}, ${JSON.stringify(d)}, ${JSON.stringify(t)})`);
ok(cal('ทั่วไป', '2026-01-01', 365, '2026-06-01').state === 'na', 'ของทั่วไปไม่มีสถานะสอบเทียบ');
ok(cal('เครื่องมือวัด', '', 365, '2026-06-01').state === 'unset', 'เครื่องมือวัดไม่มีวันสอบเทียบ → unset');
ok(cal('เครื่องมือวัด', '2026-01-01', 0, '2026-06-01').state === 'unset', 'เครื่องมือวัดไม่มีรอบ → unset');
ok(cal('เครื่องมือวัด', '2026-01-01', 365, '2026-06-01').state === 'ok', 'เหลือ 214 วัน → ok');
const c30 = cal('เครื่องมือวัด', '2026-01-01', 365, '2026-12-02');
ok(c30.state === 'soon' && c30.left === 30, 'เหลือ 30 วันพอดี → soon');
ok(cal('เครื่องมือวัด', '2026-01-01', 365, '2026-11-30').state === 'ok', 'เหลือ 32 วัน → ok');
const c0 = cal('เครื่องมือวัด', '2026-01-01', 365, '2027-01-01');
ok(c0.state === 'soon' && c0.left === 0 && c0.due === '2027-01-01', 'วันครบกำหนดวันนี้ยังใช้ได้ → soon (left 0)');
ok(cal('เครื่องมือวัด', '2026-01-01', 365, '2027-01-02').state === 'overdue', 'เลยมา 1 วัน → overdue');
ok(cal('เครื่องมือวัด', '2026-12-20', 30, '2026-12-21').due === '2027-01-19', 'ครบกำหนดข้ามปีถูก');
ok(cal('เครื่องมือวัด', '2028-01-31', 29, '2028-02-01').due === '2028-02-29', 'ปีอธิกสุรทินถูก');

// ---- 2) getTools ----
reset();
ok(tool('TL0001').kind === 'ทั่วไป' && tool('TL0001').calState === 'na', 'ของทั่วไปอ่านได้');
ok(tool('TL0002').calState === 'ok' && tool('TL0002').calDays === 365, 'เวอร์เนียร์ในรอบ → ok');
ok(tool('TL0003').calState === 'overdue', 'ตลับเมตรเกินรอบ → overdue');
ok(tool('TL0004').calState === 'unset', 'ไม่มีข้อมูล → unset');
// ชีตจากเวอร์ชันก่อน: แถวมี 11 คอลัมน์
BOOK.Tools._rows = [HEAD.slice(0, 11), ['TL9', 'เก่า', 1, 'ชิ้น', 'ช่าง', '', '', 0, 'ใช้งาน', '', '']];
ok(run('getTools()')[0].kind === 'ทั่วไป', 'ชีต 11 คอลัมน์เดิมยังอ่านได้ (ไม่ต้องรัน setup ก่อน)');

// ---- 3) ยืม / คืน ----
reset();
run("toolAction('TL0001', 'CHECKOUT', {})");
ok(tool('TL0001').borrower === 'ต้น', 'ยืมแล้วผู้ถือคือชื่อคนล็อกอิน');
ok(BOOK.Tool_Log._rows[1][2] === 'ยืม' && BOOK.Tool_Log._rows[1][7] === 'ต้น@x', 'ลง Tool_Log: ยืม + user');
as('TECH', 'ปุ๊');
throws(() => run("toolAction('TL0001', 'CHECKOUT', {})"), /ยืมอยู่กับ ต้น/, 'ยืมซ้ำถูกปฏิเสธ บอกชื่อคนถือ');
run("toolAction('TL0001', 'RETURN', {})");
ok(tool('TL0001').borrower === '', 'คืนแล้วไม่มีผู้ถือ');
ok(BOOK.Tool_Log._rows[2][3] === 'ต้น' && BOOK.Tool_Log._rows[2][7] === 'ปุ๊@x',
   'คนอื่นกดคืนแทน → who = คนยืมเดิม · user = คนกด');
throws(() => run("toolAction('TL0001', 'RETURN', {})"), /ไม่ได้ถูกยืม/, 'คืนของที่ไม่ได้ยืมถูกปฏิเสธ');
throws(() => run("toolAction('TL0005', 'CHECKOUT', {})"), /ชำรุด/, 'ของชำรุดยืมไม่ได้');
throws(() => run("toolAction('TL9999', 'CHECKOUT', {})"), /ไม่พบ/, 'รหัสที่ไม่มี');
throws(() => run("toolAction('TL0001', 'STEAL', {})"), /ไม่รู้จัก/, 'action แปลกถูกปฏิเสธ');

run("toolAction('TL0002', 'CHECKOUT', {})");
ok(tool('TL0002').borrower === 'ปุ๊', 'เครื่องมือวัดที่สอบเทียบอยู่ในรอบ ยืมได้');
throws(() => run("toolAction('TL0003', 'CHECKOUT', {})"), /เลยกำหนดสอบเทียบ/, '← เครื่องมือวัดเลยกำหนด ยืมไม่ได้');
throws(() => run("toolAction('TL0004', 'CHECKOUT', {})"), /ยังไม่มีข้อมูลสอบเทียบ/, '← ไม่มีข้อมูลสอบเทียบ ยืมไม่ได้');
ok(tool('TL0003').borrower === '' && BOOK.Tool_Log._rows.length === 4, 'ที่ปฏิเสธไม่ทิ้งแถวใน log');

// ---- 4) สอบเทียบ ----
reset();
throws(() => run("toolAction('TL0003', 'CALIBRATE', { result: 'ผ่าน', days: 365 })"), /สิทธิ์ไม่พอ/, 'ช่างสอบเทียบเองไม่ได้');
as('LEAD', 'หน.');
throws(() => run("toolAction('TL0001', 'CALIBRATE', { result: 'ผ่าน', days: 365 })"), /ไม่ใช่เครื่องมือวัด/, 'ของทั่วไปสอบเทียบไม่ได้');
throws(() => run("toolAction('TL0003', 'CALIBRATE', { result: 'ดี', days: 365 })"), /ผลสอบเทียบ/, 'ผลต้องอยู่ในรายการ');
throws(() => run(`toolAction('TL0003', 'CALIBRATE', { result: 'ผ่าน', days: 365, date: '${D(5)}' })`), /อนาคต/, 'วันสอบเทียบในอนาคตไม่ได้');
throws(() => run("toolAction('TL0003', 'CALIBRATE', { result: 'ผ่าน', days: 365, date: '31/12/2026' })"), /ไม่ถูกต้อง/, 'รูปแบบวันที่เพี้ยน');
throws(() => run("toolAction('TL0003', 'CALIBRATE', { result: 'ผ่าน', days: 365, date: '2026-02-31' })"), /ไม่ถูกต้อง/, 'วันที่ที่ไม่มีจริง (31 ก.พ.) ห้ามถูกปัดเป็น 3 มี.ค. เงียบ ๆ');
throws(() => run("toolAction('TL0004', 'CALIBRATE', { result: 'ผ่าน' })"), /รอบสอบเทียบ/, 'ผ่านแต่ไม่มีรอบ → ต้องใส่');

const today = D(0);
run(`toolAction('TL0003', 'CALIBRATE', { result: 'ปรับแก้แล้วผ่าน', date: '${today}', cert: 'CAL-77' })`);   // รอบเดิม 365 ยังใช้ต่อ
ok(tool('TL0003').calState === 'ok' && tool('TL0003').calLast === today && tool('TL0003').calCert === 'CAL-77',
   'สอบเทียบผ่านแล้ว สถานะกลับเป็น ok พร้อมวัน+ใบรับรอง');
ok(tool('TL0003').calDays === 365, 'ไม่ใส่รอบใหม่ = ใช้รอบเดิม');
const lg = BOOK.Tool_Log._rows.slice(-1)[0];
ok(lg[2] === 'สอบเทียบ' && lg[4] === 'ปรับแก้แล้วผ่าน' && lg[5] === 'CAL-77' && lg[6] === D(365), 'log: ผล + ใบรับรอง + วันครบกำหนดถัดไป');
as('TECH', 'ต้น');
run("toolAction('TL0003', 'CHECKOUT', {})");
ok(tool('TL0003').borrower === 'ต้น', 'สอบเทียบแล้วยืมได้');

as('LEAD', 'หน.');
const before = tool('TL0002').calLast;
run(`toolAction('TL0002', 'CALIBRATE', { result: 'ไม่ผ่าน', date: '${today}', cert: 'X', note: 'เพี้ยน 0.1 มม.' })`);
ok(tool('TL0002').status === 'ชำรุด', '← ไม่ผ่าน → สถานะเป็นชำรุดเอง');
ok(tool('TL0002').calLast === before, 'ไม่ผ่าน → ไม่ขยับวันสอบเทียบล่าสุด (ไม่ทำให้ดูเหมือนผ่าน)');
as('TECH', 'ต้น');
throws(() => run("toolAction('TL0002', 'CHECKOUT', {})"), /ชำรุด/, 'ไม่ผ่านแล้วยืมไม่ได้');

// ---- 5) แก้ข้อมูลผ่านฟอร์มห้ามทับผลสอบเทียบ ----
reset();
as('LEAD', 'หน.');
const keep = tool('TL0002');
run(`saveTool(${JSON.stringify({ id: 'TL0002', name: 'เวอร์เนียร์ OK', kind: 'เครื่องมือวัด', calDays: 180, calLast: '2020-01-01', calCert: 'FORGED', spec: '0-150mm', serial: 'S1' })})`);
ok(tool('TL0002').calLast === keep.calLast && tool('TL0002').calCert === keep.calCert, '← แก้ผ่านฟอร์มไม่แตะวัน/ใบรับรองสอบเทียบ');
ok(tool('TL0002').calDays === 180 && tool('TL0002').spec === '0-150mm' && tool('TL0002').serial === 'S1', 'รอบ/สเปค/ซีเรียลแก้ได้');
run(`saveTool(${JSON.stringify({ name: 'ไดอัลเกจ', kind: 'เครื่องมือวัด', calDays: 365, calLast: D(-10), calCert: 'C-1' })})`);
const nw = run('getTools()').find(t => t.name === 'ไดอัลเกจ');
ok(nw && nw.id === 'TL0006' && nw.calLast === D(-10) && nw.calState === 'ok', 'ของใหม่ลงวันสอบเทียบตั้งต้นได้ (ลงข้อมูลเดิมเข้าระบบ)');
throws(() => run("saveTool({ name: 'x', kind: 'อื่น' })"), /ประเภท/, 'ประเภทแปลกถูกปฏิเสธ');
throws(() => run("saveTool({ name: 'x', calDays: -5 })"), /ติดลบ/, 'รอบติดลบถูกปฏิเสธ');
as('TECH', 'ต้น');
throws(() => run("saveTool({ name: 'x' })"), /สิทธิ์ไม่พอ/, 'ช่างแก้ทะเบียนไม่ได้');

// ---- 5b) ระบบที่ใช้อยู่แล้ว ยังไม่มีชีต Tool_Log (ไม่ได้รัน setup ใหม่) ----
reset();
delete BOOK.Tool_Log;
run("toolAction('TL0001', 'CHECKOUT', {})");
ok(BOOK.Tool_Log && BOOK.Tool_Log._rows[0][1] === 'Tool_ID' && BOOK.Tool_Log._rows[1][2] === 'ยืม',
   'ไม่มีชีต Tool_Log → สร้างเองพร้อมหัวตาราง แล้วบันทึกต่อได้ (ไม่ต้องรัน setup ก่อน)');
ok(tool('TL0001').borrower === 'ต้น', 'และผู้ยืมอ่านกลับได้');

// ---- 6) ประวัติ ----
reset();
run("toolAction('TL0001', 'CHECKOUT', {})");
run("toolAction('TL0002', 'CHECKOUT', {})");
run("toolAction('TL0001', 'RETURN', {})");
const log1 = run("getToolLog('TL0001')");
ok(log1.length === 2 && log1[0].action === 'คืน' && log1[1].action === 'ยืม', 'ประวัติเฉพาะชิ้น ใหม่สุดก่อน');
ok(run("getToolLog('')").length === 3, 'ไม่ระบุรหัส = ทั้งหมด');

// ---- 7) ประตู API + โครงชีต ----
ok(run("typeof API.toolAction === 'function' && typeof API.getToolLog === 'function'"), 'toolAction/getToolLog อยู่ใน allowlist');
ok(HEAD.length === 17 && run('TL.CAL_CERT') === 16 && HEAD[16] === 'Cal_Cert', 'หัวชีต Tools ตรงกับดัชนี');
ok(run('LOCKED_SHEETS').some(x => x[0] === 'Tool_Log'), 'Tool_Log อยู่ในชีตที่ล็อก (หลักฐานสอบเทียบ)');

console.log(fails ? `\n*** ไม่ผ่าน ${fails} ข้อ ***` : '');
process.exit(fails ? 1 : 0);

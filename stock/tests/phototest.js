/*! Free CMMS for poor engineers — https://github.com/twnote05/Free-CMMS-For-poor-Engineer
 *  Required Notice: Copyright 2026 IE จอมขี้เกียจ
 *  PolyForm Noncommercial 1.0.0 — ห้ามใช้เชิงพาณิชย์ · ดู LICENSE.md
 */
// รูปหลักฐานการเบิก — ถ่ายผู้เบิกทุกครั้ง เก็บ Drive ส่วนตัว ผูกกับใบเบิกด้วย ref
//   1) ISSUE_PHOTO=1 แล้วไม่มีรูป = เบิกไม่ได้ และไม่ตัดสต๊อก/ไม่เขียนอะไรเลย
//   2) รูปผูกด้วย ref + ผู้อัป + อายุ 30 นาที — ส่งรหัสไฟล์เองหรือเอารูปคนอื่น/รูปเก่ามาแนบไม่ได้
//   3) ข้ามรูปได้เฉพาะ LEAD ขึ้นไป พร้อมเหตุผล และถูกบันทึกว่า "เบิกไม่มีรูป"
//   4) ถ่ายใหม่ได้ก่อนเบิก (ไฟล์เก่าเข้าถังขยะ) · ผูกใบเบิกแล้วแก้ไม่ได้ · ไฟล์ต้องเป็น JPEG จริงและไม่ใหญ่ผิดปกติ
//   5) เปิดดูรูปได้เฉพาะ LEAD ขึ้นไป · โฟลเดอร์ไม่ถูกแชร์ · ปิด ISSUE_PHOTO = ไม่บังคับ (ระบบเดิมไม่กระทบ)
const fs = require('fs'), vm = require('vm');
const dir = require('path').join(require('path').dirname(__dirname), 'src');

const BOOK = {};
function sheetFrom(name, rows) {
  const sh = {
    _rows: rows,
    getName: () => name,
    getLastRow: () => sh._rows.length,
    getLastColumn: () => Math.max(0, ...sh._rows.map(r => r.length)),
    getMaxColumns: () => Math.max(0, ...sh._rows.map(r => r.length)) + 5,
    setFrozenRows() { return sh; },
    insertColumnsAfter() {},
    getDataRange: () => ({ getValues: () => { const w = Math.max(0, ...sh._rows.map(r => r.length)); return sh._rows.map(r => { const c = r.slice(); while (c.length < w) c.push(''); return c; }); } }),
    getRange: (r, c, nr, nc) => ({
      getValues: () => sh._rows.slice(r - 1, r - 1 + nr).map(x => { const o = x.slice(c - 1, c - 1 + nc); while (o.length < nc) o.push(''); return o; }),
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

// ---- Drive จำลอง: โฟลเดอร์/ไฟล์ + ติดตามว่ามีการแชร์ไหม ----
const DRIVE = { folders: {}, files: {}, seq: 0, shared: 0, sharing: [] };
function mkFolder(name, parent) {
  const f = { id: 'F' + (++DRIVE.seq), name, parent, kids: [], files: [] };
  DRIVE.folders[f.id] = f;
  f.getId = () => f.id; f.getName = () => f.name;
  f.getFoldersByName = n => { const hit = f.kids.filter(k => k.name === n); let i = 0; return { hasNext: () => i < hit.length, next: () => hit[i++] }; };
  f.getFolders = () => { let i = 0; const all = f.kids.slice(); return { hasNext: () => i < all.length, next: () => all[i++] }; };
  f.createFolder = n => { const k = mkFolder(n, f); f.kids.push(k); return k; };
  f.createFile = blob => {
    const file = { id: 'FILE' + (++DRIVE.seq), name: blob.name, bytes: blob.bytes, trashed: false, parent: f };
    file.getId = () => file.id; file.setTrashed = v => { file.trashed = v; return file; }; file.getBlob = () => ({ getBytes: () => file.bytes });
    DRIVE.files[file.id] = file; f.files.push(file); return file;
  };
  f.moveTo = dest => { f.parent.kids = f.parent.kids.filter(k => k !== f); f.parent = dest; dest.kids.push(f); return f; };
  f.setSharing = () => { DRIVE.shared++; return f; };
  return f;
}
const ROOTS = [];
global.DriveApp = {
  getFolderById: id => { if (!DRIVE.folders[id]) throw new Error('ไม่พบโฟลเดอร์'); return DRIVE.folders[id]; },
  getFoldersByName: n => { const hit = ROOTS.filter(r => r.name === n); let i = 0; return { hasNext: () => i < hit.length, next: () => hit[i++] }; },
  createFolder: n => { const f = mkFolder(n, null); ROOTS.push(f); return f; },
  getFileById: id => { if (!DRIVE.files[id]) throw new Error('ไม่พบไฟล์'); return DRIVE.files[id]; },
  Access: { ANYONE_WITH_LINK: 'ANYONE' }, Permission: { VIEW: 'VIEW' }
};

const PROPS = {};
global.Logger = { log() {} };
global.Utilities = {
  formatDate(d, _tz, p) {
    const z = n => String(n).padStart(2, '0');
    return p.replace('yyyy', d.getFullYear()).replace('MM', z(d.getMonth() + 1)).replace('dd', z(d.getDate()))
            .replace('HH', z(d.getHours())).replace('mm', z(d.getMinutes())).replace('ss', z(d.getSeconds()));
  },
  base64Decode: s => Array.from(Buffer.from(s, 'base64')).map(b => (b > 127 ? b - 256 : b)),   // Apps Script คืน byte แบบมีเครื่องหมาย
  base64Encode: b => Buffer.from(b.map(x => x & 255)).toString('base64'),
  newBlob: (bytes, type, name) => ({ bytes, type, name })
};
global.SpreadsheetApp = {
  getActive: () => ({
    getSpreadsheetTimeZone: () => 'Asia/Bangkok', getName: () => 'TEST',
    getSheetByName: n => BOOK[n] || null,
    insertSheet: n => sheetFrom(n, [])
  }),
  flush() {}
};
global.Session = { getEffectiveUser: () => ({ getEmail: () => 'script@test' }) };
global.PropertiesService = { getScriptProperties: () => ({ getProperty: k => PROPS[k] || null, setProperty: (k, v) => { PROPS[k] = v; } }) };
global.CacheService = { getScriptCache: () => ({ get: () => null, put() {}, remove() {} }) };
global.LockService = { getScriptLock: () => ({ tryLock: () => true, releaseLock() {} }) };
global.MailApp = { sendEmail() {} };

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
const J = o => JSON.stringify(o);

// JPEG จำลอง: หัว FFD8FF + เนื้อหา n ไบต์ (ผ่านตัวตรวจ magic/ขนาด)
const jpeg = (n, head = [0xFF, 0xD8, 0xFF, 0xE0]) => 'data:image/jpeg;base64,' + Buffer.from(head.concat(new Array(n).fill(7))).toString('base64');
const GOOD = jpeg(3000);

function reset(photoOn) {
  Object.keys(BOOK).forEach(k => delete BOOK[k]); ROOTS.length = 0; DRIVE.folders = {}; DRIVE.files = {}; DRIVE.shared = 0;
  Object.keys(PROPS).forEach(k => delete PROPS[k]);
  sheetFrom('Parts', [['Part', 'Name', 'Cat', 'Unit', 'Loc', 'Cost', 'Min', 'Max', 'Sup', 'Mach', 'Active'],
                      ['P1', 'ลูกปืน 6204', 'C', 'ชิ้น', 'A1', 50, 1, 10, '', '', true]]);
  sheetFrom('Batches_FIFO', [['ID', 'Part', 'Received', 'Expiry', 'In', 'Left', 'Cost', 'Sup', 'Ref'],
                             ['B1', 'P1', new Date(2026, 0, 1), '', 20, 20, 50, '', '']]);
  sheetFrom('Issues', [['Timestamp', 'Issue_ID', 'Type', 'Part', 'Name', 'Qty', 'Cost', 'Value', 'Batches', 'Machine', 'Job', 'Requester', 'Dept', 'Note', 'User', 'Ref']]);
  sheetFrom('Stock_Moves', [['Timestamp', 'ID', 'Type', 'Part', 'Qty', 'Batches', 'Value', 'Reason', 'User', 'Doc']]);
  sheetFrom('Settings', [['Key', 'Value'], ['ISSUE_PHOTO', photoOn ? '1' : '0']]);
  as('TECH', 'ช่างเอ');
}
const doc = (ref, extra) => Object.assign({ machine: 'UV 2', lines: [{ part: 'P1', qty: 2, note: '' }], ref }, extra || {});
const left = () => BOOK['Batches_FIFO']._rows[1][5];
const issuesN = () => BOOK['Issues']._rows.length - 1;
const photoRows = () => (BOOK['Issue_Photos'] ? BOOK['Issue_Photos']._rows.slice(1) : []);
const files = () => Object.values(DRIVE.files);

// ---- 1) บังคับรูป ----
reset(true);
throws(() => run(`issue(${J(doc('REF-AAAA-0001'))})`), /ต้องถ่ายรูปผู้เบิกก่อนเบิก/, 'เปิดบังคับ + ไม่มีรูป → เบิกไม่ได้');
ok(left() === 20 && issuesN() === 0, 'เบิกไม่ผ่านต้องไม่ตัดสต๊อก ไม่เขียนใบเบิก');
throws(() => run(`issue(${J(doc(''))})`), /ต้องถ่ายรูปผู้เบิกก่อนเบิก/, 'ไม่มี ref ก็ไม่มีรูปให้ผูก → เบิกไม่ได้');

const up = run(`uploadIssuePhoto(${J(GOOD)}, 'REF-AAAA-0001')`);
ok(up.ok && files().length === 1 && /^\d{8}-\d{6}_REF-AAAA-0001\.jpg$/.test(files()[0].name), 'อัปรูปได้ · ชื่อไฟล์ = วันเวลา_ref: ' + files()[0].name);
const month = run("Utilities.formatDate(new Date(), 'Asia/Bangkok', 'yyyy-MM')");
ok(files()[0].parent.name === month, 'อยู่ในโฟลเดอร์เดือน ' + month + ' ใต้โฟลเดอร์หลักฐาน');
ok(DRIVE.shared === 0 && ROOTS.length === 1 && /^หลักฐานการเบิก/.test(ROOTS[0].name), 'โฟลเดอร์หลักฐานไม่ถูกแชร์ (ต่างจากรูปอะไหล่)');
ok(photoRows().length === 1 && photoRows()[0][5] === 'UPLOADED' && photoRows()[0][4] === 'ช่างเอ@x', 'ชีต Issue_Photos: UPLOADED โดยผู้อัป');

const r1 = run(`issue(${J(doc('REF-AAAA-0001'))})`);
ok(r1.issueId && r1.photo === 'OK' && left() === 18, 'มีรูป → เบิกผ่านและตัดสต๊อก · ผลบอก photo=OK');
ok(photoRows()[0][5] === 'OK' && photoRows()[0][2] === r1.issueId, 'รูปถูกผูกกับเลขใบเบิก ' + r1.issueId);

// กดซ้ำ ref เดิมหลังเบิกสำเร็จ = ใบเดิม ไม่ตัดซ้ำ ไม่ต้องมีรูปอีก
const dup = run(`issue(${J(doc('REF-AAAA-0001'))})`);
ok(dup.duplicate && dup.issueId === r1.issueId && left() === 18, 'กดยืนยันซ้ำ (เน็ตหลุด) = ใบเดิม ไม่ตัดสต๊อกซ้ำ');
throws(() => run(`uploadIssuePhoto(${J(GOOD)}, 'REF-AAAA-0001')`), /บันทึกไปแล้ว/, 'ผูกใบเบิกแล้ว อัปทับ/ถ่ายใหม่ไม่ได้ (หลักฐาน)');

// ---- 2) ผูกด้วย ref + ผู้อัป + อายุ ----
reset(true);
run(`uploadIssuePhoto(${J(GOOD)}, 'REF-BBBB-0002')`);
as('TECH', 'ช่างบี');
throws(() => run(`issue(${J(doc('REF-BBBB-0002'))})`), /ต้องถ่ายรูปผู้เบิกก่อนเบิก/, 'รูปของคนอื่น (ref เดียวกัน) ผูกกับใบเบิกของฉันไม่ได้');
throws(() => run(`uploadIssuePhoto(${J(GOOD)}, 'REF-BBBB-0002')`), /บัญชีอื่น/, 'ไม่ให้บัญชีอื่นอัปทับรูปของ ref นี้');
throws(() => run(`issue(${J(doc('REF-CCCC-0003', { photoId: files()[0].id }))})`), /ต้องถ่ายรูปผู้เบิกก่อนเบิก/, 'ส่งรหัสไฟล์มาเองไม่มีผล (เซิร์ฟเวอร์ไม่อ่านรหัสไฟล์จากหน้าเว็บ)');
as('TECH', 'ช่างเอ');
BOOK['Issue_Photos']._rows[1][0] = new Date(Date.now() - 31 * 60000);
throws(() => run(`issue(${J(doc('REF-BBBB-0002'))})`), /เก่าเกิน 30 นาที/, 'รูปที่ถ่ายไว้เกิน 30 นาที ใช้ผูกใบเบิกไม่ได้');
ok(left() === 20 && issuesN() === 0, 'รูปเก่า = ไม่เขียนอะไรเลย');
BOOK['Issue_Photos']._rows[1][0] = new Date(Date.now() - 29 * 60000);
ok(!!run(`issue(${J(doc('REF-BBBB-0002'))})`).issueId, '29 นาที ยังผูกได้');

// ---- 3) ถ่ายใหม่ ----
reset(true);
run(`uploadIssuePhoto(${J(jpeg(2000))}, 'REF-DDDD-0004')`);
const first = files()[0];
run(`uploadIssuePhoto(${J(jpeg(2500))}, 'REF-DDDD-0004')`);
ok(files().length === 2 && first.trashed === true, 'ถ่ายใหม่ → ไฟล์เก่าเข้าถังขยะ ไม่ปล่อยค้างใน Drive');
ok(photoRows().map(r => r[5]).join() === 'DISCARDED,UPLOADED', 'ชีตบันทึกว่ารูปแรกถูกทิ้ง รูปที่สองรอผูก');
const r4 = run(`issue(${J(doc('REF-DDDD-0004'))})`);
ok(photoRows()[1][5] === 'OK' && photoRows()[1][3] === files()[1].id && r4.photo === 'OK', 'ผูกรูปล่าสุดเท่านั้น');

// ---- 4) ตรวจไฟล์ ----
reset(true);
throws(() => run(`uploadIssuePhoto('data:image/png;base64,AAAA', 'REF-EEEE-0005')`), /ไม่ใช่รูป JPEG/, 'PNG/ชนิดอื่นไม่รับ');
throws(() => run(`uploadIssuePhoto(${J(jpeg(3000, [0x89, 0x50, 0x4E, 0x47]))}, 'REF-EEEE-0005')`), /ไม่ใช่รูป JPEG/, 'ประกาศว่า JPEG แต่ไบต์ไม่ใช่ → ไม่รับ (ตรวจ magic)');
throws(() => run(`uploadIssuePhoto(${J(jpeg(450 * 1024))}, 'REF-EEEE-0005')`), /ใหญ่เกินไป/, 'ใหญ่เกิน 400 KB ไม่รับ');
throws(() => run(`uploadIssuePhoto(${J(jpeg(10))}, 'REF-EEEE-0005')`), /เล็กผิดปกติ/, 'เล็กผิดปกติ (ไม่ใช่รูปจากกล้อง) ไม่รับ');
throws(() => run(`uploadIssuePhoto(${J(GOOD)}, 'x')`), /รหัสอ้างอิง/, 'ref สั้น/ผิดรูปแบบไม่รับ');
throws(() => run(`uploadIssuePhoto(${J(GOOD)}, '../../etc')`), /รหัสอ้างอิง/, 'ref ที่มีอักขระแปลกไม่รับ (ไปอยู่ในชื่อไฟล์)');
ok(files().length === 0 && photoRows().length === 0, 'ที่ไม่รับ = ไม่แตะ Drive ไม่เขียนชีต');
run('PropertiesService.getScriptProperties().setProperty("x","y")');

// ---- 5) ข้ามรูป (หัวหน้าเท่านั้น) ----
reset(true);
throws(() => run(`issue(${J(doc('REF-FFFF-0006', { noPhoto: { reason: 'กล้องเสีย' } }))})`), /เฉพาะหัวหน้าช่างขึ้นไป/, 'ช่างข้ามรูปเองไม่ได้');
as('LEAD', 'หัวหน้าซี');
throws(() => run(`issue(${J(doc('REF-FFFF-0006', { noPhoto: { reason: ' ' } }))})`), /ใส่เหตุผล/, 'ข้ามรูปต้องมีเหตุผล');
const sk = run(`issue(${J(doc('REF-FFFF-0006', { noPhoto: { reason: 'กล้องทีวีไม่ติด' } }))})`);
ok(sk.photo === 'SKIPPED' && left() === 18, 'หัวหน้าข้ามรูป + เหตุผล → เบิกผ่าน ผลบอก SKIPPED');
ok(photoRows()[0][5] === 'SKIPPED' && photoRows()[0][6] === 'กล้องทีวีไม่ติด' && photoRows()[0][2] === sk.issueId, 'บันทึก "เบิกไม่มีรูป" + เหตุผล + ใบเบิก');
ok(BOOK['Audit_Logs'] && BOOK['Audit_Logs']._rows.some(r => r[2] === 'ISSUE_NO_PHOTO' && r[3] === sk.issueId), 'ลง Audit ว่าเบิกโดยไม่มีรูป');

// ---- 6) ดูรูป + ป้ายในรายการ ----
reset(true);
run(`uploadIssuePhoto(${J(GOOD)}, 'REF-GGGG-0007')`);
const ia = run(`issue(${J(doc('REF-GGGG-0007'))})`).issueId;
as('LEAD', 'หัวหน้าซี');
const ib = run(`issue(${J(doc('REF-HHHH-0008', { noPhoto: { reason: 'กล้องเสีย' } }))})`).issueId;
const list = run('getIssues(10)');
ok(list.find(x => x.issueId === ia).photo === 'OK' && list.find(x => x.issueId === ib).photo === 'SKIPPED', 'หัวหน้าเห็นป้ายรูป/ไม่มีรูป ในรายการใบเบิก');
ok(run(`findIssue(${J(ia)})`).photo === 'OK', 'findIssue บอกสถานะรูปด้วย');
const view = run(`getIssuePhoto(${J(ia)})`);
ok(/^data:image\/jpeg;base64,/.test(view.dataUrl) && view.by === 'ช่างเอ@x', 'หัวหน้าเปิดดูรูปได้ (data URL ไม่แชร์ไฟล์) พร้อมผู้ถ่าย');
ok(run(`getIssuePhoto(${J(ib)})`).skipped === true && run(`getIssuePhoto(${J(ib)})`).reason === 'กล้องเสีย', 'ใบที่ข้ามรูป: ดูแล้วเห็นเหตุผล');
ok(run("getIssuePhoto('IS-ไม่มี')").none === true, 'ไม่มีรูป = none ไม่ error');
files()[0].getBlob = () => { throw new Error('ถูกลบจาก Drive'); };
ok(run(`getIssuePhoto(${J(ia)})`).missing === true, 'ไฟล์ถูกลบจาก Drive = บอกว่าหาย ไม่ล้มทั้งหน้า');
as('TECH', 'ช่างเอ');
throws(() => run(`getIssuePhoto(${J(ia)})`), /ไม่มีสิทธิ์|สิทธิ์/, 'ช่างดูรูปหลักฐานไม่ได้');
ok(run('getIssues(10)').every(x => x.photo === ''), 'ช่างไม่เห็นป้ายรูปในรายการ (เห็นเฉพาะใบของตัวเอง ไม่มีสถานะรูป)');

// ---- 6.5) บังคับเสมอ: ชีตตั้ง 0 ก็ยังบังคับ ----
reset(false);
ok(run('getSettings().ISSUE_PHOTO') === '1', 'FORCE_ISSUE_PHOTO: ชีตตั้ง 0 ก็ยังเป็น 1');
throws(() => run(`issue(${J(doc('REF-FORC-0008'))})`), /รูป/, 'บังคับเสมอ: ชีตตั้ง 0 แต่ไม่มีรูป = เบิกไม่ได้');

// ---- 7) ปิดบังคับ: ระบบเดิมไม่กระทบ (สลับสวิตช์บังคับออกชั่วคราว) ----
run('FORCE_ISSUE_PHOTO = false');
reset(false);
const off = run(`issue(${J(doc('REF-IIII-0009'))})`);
ok(off.issueId && off.photo === '' && left() === 18 && photoRows().length === 0, 'ISSUE_PHOTO=0: เบิกได้ตามเดิมโดยไม่มีรูป · ไม่มีแถวรูป');
run(`uploadIssuePhoto(${J(GOOD)}, 'REF-JJJJ-0010')`);
const off2 = run(`issue(${J(doc('REF-JJJJ-0010'))})`);
ok(off2.photo === 'OK', 'ปิดบังคับแต่ถ่ายมาก็ผูกให้ (ไม่ทิ้งรูปค้าง)');
run('FORCE_ISSUE_PHOTO = true');
ok(run('DEFAULTS.ISSUE_PHOTO') === '0', 'ค่าเริ่มต้นปิด — ติดตั้งแล้วคลังเบิกได้ปกติจนกว่าจะทดสอบกล้องผ่านแล้วเปิดเอง');

// ---- 8) โครงสร้าง: allowlist / ชีตล็อก / archive ----
const api = run('Object.keys(API)');
ok(api.includes('uploadIssuePhoto') && api.includes('getIssuePhoto'), 'ฟังก์ชันรูปอยู่ใน allowlist ของ API');
ok(run('LOCKED_SHEETS.some(x => x[0] === SH.PHOTOS)'), 'Issue_Photos อยู่ในชีตหลักฐานที่ล็อก');
reset(true);
as('TECH', 'ช่างเอ');
run(`uploadIssuePhoto(${J(GOOD)}, 'REF-KKKK-0011')`);
const root = ROOTS[0];
['2024-01', '2025-05', month].forEach(n => root.createFolder(n));
as('LEAD', 'หัวหน้าซี');
BOOK['Settings']._rows.push(['ISSUE_PHOTO_KEEP_MONTHS', '12']);
const moved = run('archiveIssuePhotos()');
ok(JSON.stringify(moved.sort()) === JSON.stringify(['2024-01', '2025-05']), 'archive ย้ายเฉพาะเดือนที่เก่ากว่า 12 เดือน: ' + moved.join());
ok(root.kids.map(k => k.name).sort().join() === ['เก็บถาวร', month].sort().join() || root.kids.some(k => k.name === month), 'เดือนปัจจุบันยังอยู่ในโฟลเดอร์ใช้งาน');
ok(root.kids.find(k => k.name === 'เก็บถาวร').kids.length === 2, 'โฟลเดอร์เก่าไปอยู่ใต้ "เก็บถาวร" (ไม่ลบ)');

console.log(fails ? `\n*** ไม่ผ่าน ${fails} จุด ***` : '\nผ่านครบ');
process.exit(fails ? 1 : 0);

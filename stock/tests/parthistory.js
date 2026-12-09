/*! Free CMMS for poor engineers — https://github.com/twnote05/Free-CMMS-For-poor-Engineer
 *  Required Notice: Copyright 2026 IE จอมขี้เกียจ
 *  PolyForm Noncommercial 1.0.0 — ห้ามใช้เชิงพาณิชย์ · ดู LICENSE.md
 */
/**
 * ประวัติการเปลี่ยนชื่ออะไหล่ในบัตรสต๊อก — partHistory_ (เซิร์ฟเวอร์) + cardHistory (หน้าเว็บ)
 * ชื่อเก่าเห็นทุกคน · ประวัติเต็ม (ใคร/เมื่อไร) เฉพาะหัวหน้าช่างขึ้นไป · ไม่ปนอะไหล่ชิ้นอื่น · escape ข้อความ
 */
const fs = require('fs'), path = require('path'), vm = require('vm');
const SRC = path.join(__dirname, '..', 'src');
const code = fs.readFileSync(path.join(SRC, 'Code.gs'), 'utf8');
const admin = fs.readFileSync(path.join(SRC, 'Admin.js.html'), 'utf8');
let fails = 0;
const ok = (c, m) => { console.log((c ? '✓ ' : '✗ ') + m); if (!c) fails++; };
const grab = (src, re, what) => { const m = src.match(re); if (!m) { console.log('✗ หาโค้ดไม่เจอ: ' + what); process.exit(1); } return m[0]; };

/* ---- เซิร์ฟเวอร์ ---- */
const d = (s) => new Date(s);
const AUDIT = [
  ['Timestamp', 'User', 'Action', 'Target', 'Field', 'Old_Value', 'New_Value'],
  [d('2026-01-05T08:00:00'), 'a@x.com', 'CREATE_PART', 'P-1', 'Name', '', 'ซีลยางเก่า'],
  [d('2026-02-01T09:00:00'), 'b@x.com', 'UPDATE_PART', 'P-1', 'Name', 'ซีลยางเก่า', 'ซีลยาง 20mm'],
  [d('2026-02-01T09:00:00'), 'b@x.com', 'UPDATE_PART', 'P-1', 'Min_Qty', '2', '5'],
  [d('2026-02-02T09:00:00'), 'c@x.com', 'UPDATE_PART', 'P-2', 'Name', 'ลูกปืน', 'ลูกปืน 6204'],
  [d('2026-03-01T10:00:00'), 'b@x.com', 'UPDATE_PART', 'P-1', 'Name', 'ซีลยาง 20mm', 'ซีลยาง NBR 20mm'],
  [d('2026-03-02T10:00:00'), 'b@x.com', 'UPDATE_SETTINGS', 'P-1', 'Name', 'ไม่ใช่', 'ไม่นับ'],
  [d('2026-03-03T10:00:00'), 'b@x.com', 'UPDATE_PART', 'P-1', 'Name', 'ซีลยาง NBR 20mm', 'ซีลยาง NBR 20mm']   /* เทียบแล้วไม่เปลี่ยนจริงไม่ถูกบันทึก แต่กันไว้ */
];
const sheet = { getLastRow: () => AUDIT.length, getRange: (r, c, n) => ({ getValues: () => AUDIT.slice(r - 1, r - 1 + n) }) };
const ctx = vm.createContext({
  SH: { AUDIT: 'Audit_Logs' }, ss_: () => ({ getSheetByName: () => sheet }),
  cellText_: (v) => (v === null || v === undefined ? '' : String(v)),
  ymdhm_: (x) => x.toISOString().slice(0, 16).replace('T', ' ')
});
vm.runInContext(grab(code, /function partHistory_\([\s\S]*?\n\}/, 'partHistory_'), ctx);
const h = ctx.partHistory_('P-1', 'ซีลยาง NBR 20mm');
ok(h.prevNames.length === 2 && h.prevNames[0] === 'ซีลยาง 20mm' && h.prevNames[1] === 'ซีลยางเก่า', 'ชื่อเก่าเรียงใหม่สุดก่อน และไม่รวมชื่อปัจจุบัน: ' + JSON.stringify(h.prevNames));
ok(h.rows.length === 5 && h.rows.every((r) => ['UPDATE_PART', 'CREATE_PART', 'ARCHIVE_PART'].includes(r.action)), 'เก็บเฉพาะแถวของอะไหล่นี้และเฉพาะการสร้าง/แก้/เลิกใช้ (ไม่ปนชิ้นอื่น ไม่ปน UPDATE_SETTINGS)');
ok(h.rows[0].ts >= h.rows[h.rows.length - 1].ts, 'ประวัติเรียงใหม่สุดก่อน');
ok(ctx.partHistory_('P-2', 'ลูกปืน 6204').prevNames.join() === 'ลูกปืน', 'อะไหล่อีกชิ้นได้ชื่อเก่าของตัวเอง');
ok(ctx.partHistory_('P-9', 'x').rows.length === 0 && ctx.partHistory_('P-9', 'x').prevNames.length === 0, 'อะไหล่ที่ไม่เคยแก้ = ว่าง');
sheet.getLastRow = () => 1;
ok(ctx.partHistory_('P-1', 'x').rows.length === 0, 'ชีตประวัติว่าง/ไม่มี = ว่าง ไม่พัง');
ok(/history: hasRole_\('LEAD'\) \? hist\.rows : null/.test(code), 'getStockCard ส่งประวัติเต็มเฉพาะ LEAD ขึ้นไป (ช่างได้ null)');
ok(/prevNames: hist\.prevNames/.test(code), 'getStockCard ส่งชื่อเก่าให้ทุกคน');
ok(!/setValue|appendRow|appendRows_|clear|delete/i.test(grab(code, /function partHistory_\([\s\S]*?\n\}/, 'partHistory_')), 'partHistory_ อ่านอย่างเดียว');

/* ---- หน้าเว็บ ---- */
const cctx = vm.createContext({ esc: (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch])) });
vm.runInContext(grab(admin, /const PART_FIELD_TH = [\s\S]*?\};/, 'PART_FIELD_TH') + '\n' + grab(admin, /function cardHistory\(c\) \{[\s\S]*?\n\}/, 'cardHistory'), cctx);
ok(cctx.cardHistory({ history: null }) === '' && cctx.cardHistory({}) === '', 'ช่าง (history = null) ไม่เห็นส่วนประวัติเลย');
ok(cctx.cardHistory({ history: [] }).includes('ไม่พบประวัติ'), 'หัวหน้าช่างเห็นข้อความว่างเมื่อไม่พบประวัติ');
const html = cctx.cardHistory({ history: h.rows.concat([{ ts: 'x', user: 'e@x.com', action: 'UPDATE_PART', field: 'Name', from: '<b>เก่า</b>', to: 'ใหม่"' }]) });
ok(html.includes('id="cd-history"'), 'ส่วนประวัติมี #cd-history (ทัวร์ชี้)');
ok(html.includes('(เปลี่ยนชื่อ)') && html.includes('bg-amber-50'), 'แถวเปลี่ยนชื่อเน้นสีและติดป้าย');
ok(!html.includes('<b>เก่า</b>') && html.includes('&lt;b&gt;'), 'ค่าเดิม/ใหม่ถูก escape');
ok(html.includes('>Min<') && html.includes('ชื่อ'), 'ชื่อช่องแปลเป็นไทย (Min_Qty → Min, Name → ชื่อ)');
ok(/c\.prevNames && c\.prevNames\.length/.test(admin) && admin.includes('id="cd-prevnames"'), 'บัตรสต๊อกแสดง "เคยชื่อ" ใต้ชื่อ');
ok(admin.includes('${cardHistory(c)}'), 'renderCard ต่อส่วนประวัติท้ายบัตร');

console.log(fails ? '\n*** ประวัติชื่อ: ไม่ผ่าน ' + fails + ' ข้อ ***' : '\nประวัติการแก้ชื่ออะไหล่: ผ่านครบ');
process.exit(fails ? 1 : 0);

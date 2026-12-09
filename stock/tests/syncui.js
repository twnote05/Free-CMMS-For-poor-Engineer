/*! Free CMMS for poor engineers — https://github.com/twnote05/Free-CMMS-For-poor-Engineer
 *  Required Notice: Copyright 2026 IE จอมขี้เกียจ
 *  PolyForm Noncommercial 1.0.0 — ห้ามใช้เชิงพาณิชย์ · ดู LICENSE.md
 */
// หน้าตัวอย่างซิงก์ (renderSync) — escape ชื่อ · ช่องติ๊กครบสี่กลุ่ม (ลดยอดไม่ติ๊กไว้ให้) · ไม่มีรายการไม่มีปุ่มยืนยัน
const fs = require('fs'), vm = require('vm');
const html = fs.readFileSync(require('path').join(__dirname, '..', 'src', 'Admin.js.html'), 'utf8');
const js = [...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].map(x => x[1]).join('\n');
const els = {};
global.document = { querySelectorAll: () => [], getElementById: () => null };
global.$ = id => els[id] || (els[id] = { innerHTML: '', value: '', textContent: '' });
global.newRef = () => 'ref';
global.esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
global.toast = () => {}; global.run = async (b, f) => f(); global.api = async () => ({}); global.refresh = async () => {};
global.S = {};
const src = js.replace(/^[\s\S]*?(\/\* ---- ซิงก์จากชีต)/, '$1').replace(/\/\*\* ล็อก\/ปลดชีตหลักฐาน[\s\S]*$/, '');
vm.runInThisContext(src, { filename: 'sync-ui.js' });
const plan = { sheets: [{ name: 'อะไหล่สต็อก', found: true, rows: 970 }, { name: 'อะไหล่สินเปลือง', found: false, rows: 0 }],
  newParts: [{ part: 'N1', name: 'ใหม่ "x" <b>', category: 'อะไหล่', qty: 4, qtySrc: 'คงเหลือ', machine: 'MIX1' }, { part: 'N2', name: 'ไม่มียอด', category: 'สิ้นเปลือง', qty: 0, qtySrc: '', machine: '' }],
  adds: [{ part: 'P1', name: 'a', sys: 5, src: 8, diff: 3, qtySrc: 'นับจริง' }], fills: [{ part: 'P1', name: 'a', fields: { machine: 'EXT1', moq: 3 } }],
  less: [{ part: 'P3', name: 'c', sys: 10, src: 4, diff: -6, qtySrc: 'นับจริง' }], inactive: [{ part: 'P2', name: 'b', sheet: 'อะไหล่สต็อก', row: 5 }],
  noQty: 2, unmapped: { 'เครื่อง X': 2 }, machineMap: { 'Mixer 1 106KW': 'MIX1', 'เครื่อง X': '' }, dupes: ['D1 ซ้ำ'], skipped: [{ sheet: 'อะไหล่สต็อก', row: 9, reason: 'ไม่มีชื่อ' }], skippedTotal: 1 };
const out = vm.runInThisContext('renderSync')(plan);
const chk = (c, m) => { console.log((c ? '✓ ' : '✗ ') + m); if (!c) process.exitCode = 1; };
chk(!/undefined|\[object/.test(out), 'ไม่มี undefined / [object] หลุดในหน้า');
chk(out.includes('data-g="new"') && out.includes('data-g="add"') && out.includes('data-g="fill"'), 'มีช่องติ๊กสามกลุ่ม');
const lessBox = out.match(/<input[^>]*data-g="less"[^>]*>/);
chk(lessBox && !/checked/.test(lessBox[0]) && out.includes('-6'), 'กลุ่มลดยอด: มีช่องติ๊ก ไม่ติ๊กไว้ให้ และโชว์ส่วนต่าง');
chk(/data-g="new"[^>]*checked/.test(out) && /data-g="add"[^>]*checked/.test(out), 'กลุ่มอื่นยังติ๊กไว้ให้ตามเดิม');
chk(out.includes('&lt;b&gt;') && !out.includes('<b>"x"'), 'ชื่อที่มี < > " ถูก escape');
chk(out.includes('ไม่พบชีต อะไหล่สินเปลือง') && out.includes('id="sync-go"'), 'แสดงชีตที่ไม่พบ + ปุ่มยืนยัน');
chk(out.includes('machine') === false && out.includes('เครื่อง = EXT1') && out.includes('MOQ = 3'), 'ฟิลด์ที่เติมแสดงเป็นภาษาไทย');
const empty = vm.runInThisContext('renderSync')(Object.assign({}, plan, { newParts: [], adds: [], fills: [], less: [] }));
chk(empty.includes('ไม่มีอะไรต้องซิงก์') && !empty.includes('id="sync-go"'), 'ไม่มีรายการ → ไม่มีปุ่มยืนยัน');

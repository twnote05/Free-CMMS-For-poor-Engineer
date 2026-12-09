/*! Free CMMS for poor engineers — https://github.com/twnote05/Free-CMMS-For-poor-Engineer
 *  Required Notice: Copyright 2026 IE จอมขี้เกียจ
 *  PolyForm Noncommercial 1.0.0 — ห้ามใช้เชิงพาณิชย์ · ดู LICENSE.md
 */
// เรนเดอร์ทุกหน้าด้วยข้อมูลจริงทั้งชุด — จับ template ที่พัง/ตัวแปรหลุดก่อนถึงมือคนใช้
const fs = require('fs'), vm = require('vm');
const dir = require('path').join(require('path').dirname(__dirname), 'src');   // ไฟล์ที่เอาไปวางใน Apps Script อยู่ใน src/
vm.runInThisContext(fs.readFileSync(dir + '/Data.gs', 'utf8'));

const el = {};
function node(id) {
  return el[id] = el[id] || { innerHTML: '', value: '', checked: false, focus() {}, setSelectionRange() {} };
}
global.$ = node;
global.esc = s => String(s == null ? '' : s).replace(/[&<>"']/g,
  c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
global.can = () => true;
global.money = n => '฿' + Number(n || 0).toFixed(2);
global.newRef = () => 'R1';
global.todayStr = () => '2026-09-16';
global.daysAgoStr = () => '2026-06-19';
global.openModal = (body, foot) => { el.__modal = { innerHTML: body + (foot || '') }; };
// partThumb สร้าง element จริง — สตับ document ให้พอใช้
global.document = { createElement: () => ({
  className: '', textContent: '',
  get outerHTML() { return '<div class="' + this.className + '">' + this.textContent + '</div>'; }
}) };
global.S = { bladeFilter: 'ทั้งหมด', bladeMachine: '', costHidden: false, toolQ: '', invLoc: '', dupes: [] };

const strip = f => fs.readFileSync(dir + '/' + f, 'utf8').replace(/<\/?script[^>]*>/g, '');
vm.runInThisContext(strip('Admin.js.html'), { filename: 'admin.js' });
// เอาเฉพาะส่วนการ์ดอะไหล่จาก App.js.html — ที่เหลือพึ่ง google.script.run
const app = strip('App.js.html');
vm.runInThisContext(app.slice(app.indexOf('const THUMB_TINT'), app.indexOf('function readScan')),
                    { filename: 'app.js' });
// MENU_LINKS (ลิงก์ลัดเมนู) อยู่ต้น App.js คนละช่วงกับส่วนการ์ดข้างบน — โหลดตัวจริง ไม่ก๊อปมา
vm.runInThisContext(app.slice(app.indexOf('const MENU_LINKS'), app.indexOf('function resolveStart')), { filename: 'app-menu.js' });

const rows =b => b.split('\n').filter(l => l.trim()).map(l => l.split('|'));

S.parts = rows(SEED_PARTS).map(r => ({
  part: r[0], name: r[1], category: r[2], unit: r[3], location: r[4],
  cost: +r[5] || 0, min: +r[6] || 0, max: +r[7] || 0, supplier: r[8], machine: r[9],
  image: r[11] || '', moq: +r[12] || 0, level: r[13] || '', position: r[14] || '',
  stock: 0, value: 0, low: (+r[6] || 0) > 0
}));
S.batches = [];
S.blades = rows(SEED_BLADES).map(r => ({
  id: r[0], spec: r[1], machine: r[2], position: r[3], status: r[4],
  install: r[5], days: +r[6] || 0, sharpen: +r[7] || 0, last: r[8], note: r[9], runningDays: 10
}));
S.bladeCounts = {};
S.blades.forEach(b => S.bladeCounts[b.status] = (S.bladeCounts[b.status] || 0) + 1);
const mkTool = o => Object.assign({
  id: '', name: '', qty: 1, unit: 'ชิ้น', team: 'ช่างทดสอบ', holder: '', date: '', price: 0, status: 'ใช้งาน',
  image: '', note: '', kind: 'ทั่วไป', spec: '', serial: '', calLast: '', calDays: 0, calCert: '',
  calState: 'na', calDue: '', calLeft: null, borrower: '', borrowedAt: ''
}, o);
S.tools = rows(SEED_TOOLS).map(r => mkTool({
  id: r[0], name: r[1], qty: +r[2] || 0, unit: r[3], team: r[4], holder: r[5] || '',
  date: r[6], price: +r[7] || 0, status: r[8], image: r[9], note: r[10] || ''
}));
global.api = () => Promise.resolve([]);          // toolCard โหลดประวัติ — ไม่มี server จริง

let fails = 0;
function check(label, html, expect) {
  const bad = [];
  if (/undefined|\[object Object\]|NaN/.test(html)) bad.push('มีค่าหลุด (undefined/NaN/object)');
  const o = (html.match(/<div/g) || []).length, c = (html.match(/<\/div>/g) || []).length;
  if (o !== c) bad.push(`<div> ${o} ไม่เท่ากับ </div> ${c}`);
  const so = (html.match(/<summary/g) || []).length, sc = (html.match(/<\/summary>/g) || []).length;
  if (so !== sc) bad.push(`<summary> ${so} ไม่เท่ากับ </summary> ${sc}`);
  expect.forEach(([what, n]) => {
    const got = (html.match(what) || []).length;
    if (got !== n) bad.push(`${what} เจอ ${got} คาด ${n}`);
  });
  console.log((bad.length ? '✗ ' : '✓ ') + label + (bad.length ? ' — ' + bad.join(' · ') : ''));
  if (bad.length) fails++;
}

// ---- คลังอะไหล่ ----
node('view'); viewInventory();
const inv = el['inv-list'].innerHTML;
const locs = new Set(S.parts.map(p => p.location || 'ยังไม่กำหนดที่เก็บ'));
check('คลังอะไหล่ จัดกลุ่มตามที่เก็บ', inv, [[/📍|❓/g, locs.size * 1 + 0]]);
console.log('   กลุ่มที่เก็บ', (inv.match(/<details/g) || []).length - S.parts.length, '· รายการ', S.parts.length);
console.log('   ปุ่มหารูป', (inv.match(/🔎 หารูป/g) || []).length);
// กรองตามที่เก็บ
node('inv-loc').value = 'A4'; renderInv();
const a4 = el['inv-list'].innerHTML;
const nA4 = S.parts.filter(p => p.location === 'A4').length;
check('กรองที่เก็บ A4', a4, [[/📄 บัตรสต๊อก/g, nA4]]);
node('inv-loc').value = '';

// ---- มาร์กว่าอะไหล่ใส่รูปแล้วหรือยัง ----
// ลิงก์ค้นรูปของ Google ที่ติดตั้งไว้ทุกแถวไม่นับเป็นรูป · มีแค่ลิงก์รูปจริง (Drive ฯลฯ) ถึงจะติ๊ก
const savedImg = S.parts.slice(0, 3).map(p => p.image);
S.parts.slice(0, 3).forEach((p, i) => { p.image = 'https://drive.google.com/uc?id=PIC' + i; });
node('inv-nopic').checked = false; renderInv();
const mk = el['inv-list'].innerHTML;
check('มาร์ก 📷 ✓ ตรงกับจำนวนอะไหล่ที่มีรูปจริง', mk, [[/📷 ✓/g, 3], [/>ไม่มีรูป</g, S.parts.length - 3]]);
console.log((el['inv-picsum'].textContent === '📷 มีรูปแล้ว 3/' + S.parts.length ? '✓ ' : '✗ ') + 'สรุปบนแถบกรอง: ' + el['inv-picsum'].textContent);
if (el['inv-picsum'].textContent !== '📷 มีรูปแล้ว 3/' + S.parts.length) fails++;
node('inv-nopic').checked = true; renderInv();
check('ติ๊ก "ยังไม่มีรูป" = เหลือเฉพาะที่ไม่มีรูป', el['inv-list'].innerHTML, [[/📷 ✓/g, 0], [/📄 บัตรสต๊อก/g, S.parts.length - 3]]);
node('inv-nopic').checked = false;
S.parts.slice(0, 3).forEach((p, i) => { p.image = savedImg[i]; });
renderInv();

// ---- เรียงที่เก็บ ----
// A10 ต้องอยู่หลัง A2 ไม่ใช่ก่อน และกองที่ยังไม่กำหนดที่เก็บต้องอยู่ท้ายสุดเสมอ
const noLoc = vm.runInThisContext('NO_LOC');
const locWant = ['A1', 'A2', 'A10', 'B1', noLoc].join(' ');
const locGot = [noLoc, 'A10', 'B1', 'A1', 'A2'].sort(cmpLoc).join(' ');
console.log((locGot === locWant ? '✓ ' : '✗ ') +
            'เรียงที่เก็บ A1 < A2 < A10 · กองไม่ระบุอยู่ท้าย' +
            (locGot === locWant ? '' : ' — ได้ ' + locGot));
if (locGot !== locWant) fails++;

// ---- ใบมีด ----
node('asset-body'); renderBlades();
const bl = el['asset-body'].innerHTML;
check('ใบมีด ทุกเครื่อง', bl, [[/rounded-xl border border-slate-200 p-3/g, S.blades.length]]);
console.log('   ปุ่มเลือกเครื่อง:', [...bl.matchAll(/renderBlades\(\)"[\s\S]{0,180}?>([^<]*)</g)].slice(0, 6).map(m => m[1].trim()).join(' | '));
S.bladeMachine = 'Slot 2'; renderBlades();
const s2 = el['asset-body'].innerHTML;
const nS2 = S.blades.filter(b => b.machine === 'Slot 2').length;
check('ใบมีด เลือกเฉพาะ Slot 2', s2, [[/rounded-xl border border-slate-200 p-3/g, nS2]]);
S.bladeMachine = '';

// ค้นหาใบมีด — รหัส/สเปค/ตำแหน่ง ไม่สนตัวพิมพ์ ใช้ร่วมกับตัวกรองเครื่องได้ ล้างแล้วกลับมาครบ
const CARD = /rounded-xl border border-slate-200 p-3/g;
const bq = (q, mach) => { S.bladeQ = q; S.bladeMachine = mach || ''; renderBlades(); return el['asset-body'].innerHTML; };
const pick = S.blades[S.blades.length - 1];
const nId = S.blades.filter(b => b.id.toLowerCase().includes(pick.id.toLowerCase())).length;
check('ค้นใบมีด ด้วยรหัสเต็ม', bq(pick.id), [[CARD, nId], [new RegExp('เจอ <b>' + nId + '</b> จาก ' + S.blades.length, 'g'), 1]]);
check('ค้นใบมีด ตัวพิมพ์เล็ก-ใหญ่ไม่สำคัญ', bq(pick.id.toLowerCase()), [[CARD, nId]]);
check('ค้นใบมีด ใส่ช่องว่างหน้าหลัง', bq('  ' + pick.id + ' '), [[CARD, nId]]);
const specB = S.blades.find(b => b.spec);
if (specB) check('ค้นใบมีด ด้วยชื่อ/สเปค', bq(specB.spec), [[CARD, S.blades.filter(b => (b.spec || '').toLowerCase().includes(specB.spec.toLowerCase())).length]]);
const posB = S.blades.find(b => b.position);
if (posB) check('ค้นใบมีด ด้วยตำแหน่ง', bq(posB.position), [[CARD, S.blades.filter(b => (b.position || '').toLowerCase().includes(posB.position.toLowerCase())).length]]);
check('ค้นใบมีด ไม่เจอ', bq('zzz-ไม่มีแน่'), [[CARD, 0], [/ไม่มีใบมีดตามที่เลือก/g, 1]]);
const mB = S.blades.find(b => b.machine && b.machine !== pick.machine);
check('ค้นใบมีด ร่วมกับเลือกเครื่องอื่น = ไม่เจอ', bq(pick.id, mB && mB.machine), [[CARD, pick.machine === (mB && mB.machine) ? nId : 0]]);
check('ค้นใบมีด ช่องว่างล้วน = ไม่กรอง', bq('   '), [[CARD, S.blades.length]]);
check('ค้นใบมีด ช่องค้นหาค้างค่าไว้ + escape', bq('<b>"x'), [[/value="&lt;b&gt;&quot;x"/g, 1]]);
bq('');

// พิมพ์ค้นอยู่ → วาดใหม่แล้วต้องคืนเคอร์เซอร์ไว้ท้ายคำ · ไม่ได้พิมพ์อยู่ → ห้ามแย่งโฟกัส
const calls = [];
const qBox = node('bl-q'); qBox.focus = () => calls.push('focus'); qBox.setSelectionRange = (a, b) => calls.push('sel' + a + ',' + b);
document.activeElement = { id: 'bl-q' };
S.bladeQ = 'ab'; qBox.value = 'ab'; renderBlades(); qBox.value = 'ab';
const typed = calls.join(' ');
document.activeElement = { id: 'other' }; calls.length = 0; renderBlades();
const idle = calls.join(' ');
delete document.activeElement; S.bladeQ = '';
console.log((typed === 'focus sel2,2' && idle === '' ? '✓ ' : '✗ ') + 'ค้นใบมีด คืนโฟกัสเฉพาะตอนพิมพ์อยู่' + (typed === 'focus sel2,2' && idle === '' ? '' : ' — ' + typed + ' | ' + idle));
if (!(typed === 'focus sel2,2' && idle === '')) fails++;

// เซิร์ฟเวอร์เก่าไม่ส่ง hours/pct (undefined) ต้องไม่ขึ้น NaN / undefined% บนการ์ด
S.blades.forEach(b => { delete b.hours; delete b.pct; b.maxHours = 2000; });
renderBlades();
check('ใบมีด ไม่มี hours/pct จากเซิร์ฟเวอร์ — ไม่ขึ้น NaN', el['asset-body'].innerHTML, []);

// เกณฑ์ชั่วโมง — ป้ายต้องขึ้นเฉพาะใบที่ครบ และกรองดูเฉพาะใบพวกนั้นได้
S.blades.forEach(b => { b.hours = null; b.maxHours = 2000; b.pct = null; });
S.blades[0].hours = 2400; S.blades[0].pct = 120;   // เกินเกณฑ์
S.blades[1].hours = 1700; S.blades[1].pct = 85;    // ใกล้ แต่ยังไม่ถึง
renderBlades();
const dueHtml = el['asset-body'].innerHTML;
check('ใบมีด ป้ายถึงกำหนดเปลี่ยน ขึ้นเฉพาะใบที่ครบ', dueHtml, [
  [/ถึงกำหนดเปลี่ยน 1</g, 1],                      // ชิปกรอง นับได้ 1 ใบ
  [/text-red-700 ml-1">ถึงกำหนดเปลี่ยน/g, 1],      // ป้ายบนการ์ด ใบเดียว
  [/2,400 \/ 2,000 ชม\. · 120%/g, 1],
  [/1,700 \/ 2,000 ชม\. · 85%/g, 1]]);

S.bladeFilter = vm.runInThisContext('BLADE_DUE');
renderBlades();
check('ใบมีด กรองเฉพาะถึงกำหนดเปลี่ยน', el['asset-body'].innerHTML,
      [[/rounded-xl border border-slate-200 p-3/g, 1]]);
S.bladeFilter = 'ทั้งหมด';

// ---- มอนิเตอร์ใบมีด: แถบมาตราส่วนอายุใช้งานเทียบรอบเปลี่ยน ----
{
  const keep = S.blades;
  const mkB = (id, o) => Object.assign({ id, spec: '', machine: 'CS02', position: 'P' + id, status: 'ติดตั้งอยู่', install: '2026-11-01',
    runningDays: 10, days: 10, sharpen: 0, last: '', hours: 240, maxHours: 2000, hoursPerDay: 24, pct: 12, noInstallDate: false, note: '' }, o);
  const mkAll = () => [mkB('OK1'), mkB('SOON1', { runningDays: 70, hours: 1680, pct: 84 }), mkB('OVER1', { runningDays: 100, hours: 2400, pct: 120 }),
    mkB('NODATE', { install: '', noInstallDate: true, hours: null, pct: null, runningDays: 0 }),
    mkB('SPARE1', { status: 'สำรอง', machine: '', position: '', hours: null, pct: null }), mkB('M2', { machine: 'Slot 1', position: 'S1' })];
  const BAR = /role="progressbar"/g;

  S.blades = mkAll(); S.assetTab = 'monitor'; S.bladeMachine = ''; node('asset-body'); renderBladeMonitor();
  const mh = el['asset-body'].innerHTML;
  check('มอนิเตอร์ใบมีด แถบเฉพาะใบที่ติดตั้ง+คำนวณได้ (4) · ใบสำรอง/ไม่มีวันติดตั้งไม่มีแถบ', mh, [
    [BAR, 4], [/เกินกำหนด 16 วัน/g, 1], [/ใกล้ครบ — เหลือ 14 วัน/g, 1], [/เหลือ 74 วัน/g, 2],
    [/ครบ 2027-01-24/g, 4],                                   // 2026-11-01 + 84 วัน (2,000 ชม. ÷ 24 ปัดขึ้น)
    [/ยังวาดแถบไม่ได้/g, 1], [/⚠ ไม่มีวันติดตั้ง/g, 1],
    [/text-2xl font-bold leading-none">1<\/div><div class="text-xs mt-1">ถึงกำหนดเปลี่ยน/g, 1],
    [/text-2xl font-bold leading-none">1<\/div><div class="text-xs mt-1">ใกล้ครบ/g, 1],
    [/text-2xl font-bold leading-none">2<\/div><div class="text-xs mt-1">ปกติ/g, 1],
    [/ใบสำรอง|SPARE1/g, 0],
    [/askBlade\(/g, 4]]);                                     // ปุ่มถอดออก/ส่งลับคม เฉพาะ 2 แถวที่ ≥80% (OVER1, SOON1) แถวละ 2 ปุ่ม
  const at = id => mh.indexOf('>' + 'P' + id + '<') >= 0 ? mh.indexOf('P' + id) : mh.indexOf(id);
  console.log((at('OVER1') < at('SOON1') && at('SOON1') < at('OK1') ? '✓ ' : '✗ ') + 'มอนิเตอร์ใบมีด เรียงใบที่ใกล้ครบที่สุดขึ้นก่อน');
  if (!(at('OVER1') < at('SOON1') && at('SOON1') < at('OK1'))) fails++;

  S.bladeMachine = 'Slot 1'; renderBladeMonitor();
  check('มอนิเตอร์ใบมีด เลือกเครื่อง Slot 1', el['asset-body'].innerHTML, [[BAR, 1]]);
  S.bladeMachine = 'ไม่มีเครื่องนี้'; renderBladeMonitor();
  check('มอนิเตอร์ใบมีด เครื่องที่ไม่มีใบติดตั้งแล้ว → กลับไปทุกเครื่อง', el['asset-body'].innerHTML, [[BAR, 4]]);
  S.bladeMachine = '';

  S.blades = mkAll().map(b => Object.assign(b, { maxHours: 0, pct: null, hours: null }));
  renderBladeMonitor();
  check('มอนิเตอร์ใบมีด ไม่ได้ตั้งรอบเปลี่ยน = แจ้ง ไม่วาดแถบ', el['asset-body'].innerHTML, [[BAR, 0], [/ยังไม่ได้ตั้งรอบเปลี่ยน \(BLADE_MAX_HOURS = 0\)/g, 1]]);

  S.blades = mkAll().map(b => { delete b.hours; delete b.pct; delete b.hoursPerDay; return b; });
  renderBladeMonitor();
  check('มอนิเตอร์ใบมีด เซิร์ฟเวอร์เก่าไม่ส่งชั่วโมง — ไม่ขึ้น NaN/undefined', el['asset-body'].innerHTML, [[BAR, 0]]);

  S.blades = mkAll().filter(b => b.status !== 'ติดตั้งอยู่'); renderBladeMonitor();
  check('มอนิเตอร์ ไม่มีใบมีด/หลอดติดตั้งอยู่เลย', el['asset-body'].innerHTML, [[/ยังไม่มีใบมีดหรือหลอด UV ที่ติดตั้งอยู่/g, 1]]);

  S.blades = mkAll(); S.assetTab = 'blades'; renderBlades();
  check('ใบมีด การ์ดในรายการปกติมีแถบเล็ก (4 ใบ) และจำนวนการ์ดไม่เปลี่ยน', el['asset-body'].innerHTML,
        [[BAR, 4], [/rounded-xl border border-slate-200 p-3/g, S.blades.length]]);

  const sc = vm.runInThisContext('bladeScale');
  const z = sc(mkB('Z', { runningDays: 84, hours: 2016, pct: 100 }));
  const exactly = z && z.left === 0 && vm.runInThisContext('bladeLeftText')(z) === 'ครบกำหนดแล้ว';
  console.log((exactly ? '✓ ' : '✗ ') + 'ใบที่ครบ 84 วันพอดี = "ครบกำหนดแล้ว" (ไม่ใช่ เกิน 0 วัน)'); if (!exactly) fails++;
  const adm = require('fs').readFileSync(require('path').join(__dirname, '..', 'src', 'Admin.js.html'), 'utf8');
  const hasTabs = /tab\('monitor', 'มอนิเตอร์'/.test(adm) && /tab\('lamps', 'หลอด UV'/.test(adm);
  console.log((hasTabs ? '✓ ' : '✗ ') + 'มีแท็บ มอนิเตอร์ และ หลอด UV ในหน้าเครื่องมือ & ใบมีด'); if (!hasTabs) fails++;
  S.blades = keep; S.assetTab = 'blades';
}

// ---- หลอด UV: ทะเบียน + แถบอายุ + แท็ก ----
{
  const keepB = S.blades, keepL = S.lamps;
  const BAR = /role="progressbar"/g;
  const mkL = (id, o) => Object.assign({ id, kind: 'lamp', status: 'สำรอง', buy: '2026-11-26', machine: '', position: '', install: '',
    runningDays: 0, days: 0, hoursPerDay: 24, maxHours: 1000, hours: null, pct: null, noInstallDate: false, note: '' }, o);
  const lamps = [
    mkL('UV-L-261126-01', { status: 'ติดตั้งอยู่', machine: 'UV02', position: 'L1', install: '2026-11-01', runningDays: 10, days: 10, hours: 240, pct: 24 }),
    mkL('UV-L-261126-02', { status: 'ติดตั้งอยู่', machine: 'UV02', position: 'L2', install: '2026-10-01', runningDays: 35, days: 35, hours: 840, pct: 84 }),
    mkL('UV-L-261126-03'),
    mkL('UV-L-250101-01', { status: 'หมดอายุ', days: 50, buy: '2025-01-01' })
  ];
  S.lamps = lamps; S.lampCounts = { 'ติดตั้งอยู่': 2, 'สำรอง': 1, 'หมดอายุ': 1 };
  S.lampFilter = 'ทั้งหมด'; S.lampQ = ''; S.assetTab = 'lamps'; node('asset-body');

  renderLamps();
  const lh = el['asset-body'].innerHTML, CARDL = /rounded-xl border border-slate-200 p-3/g;
  check('หลอด UV รายการ — การ์ดครบ 4 ดวง · แถบเฉพาะที่ติดตั้งอยู่ (2) · ปุ่มลงทะเบียน/แท็กสำหรับหัวหน้า', lh, [
    [CARDL, 4], [BAR, 2], [/ลงทะเบียนหลอดใหม่/g, 1], [/tagLamps\(/g, 4],
    [/askLamp\('UV-L-261126-03','INSTALL'\)/g, 1],                    // สำรอง → ติดตั้งได้
    [/askLamp\('UV-L-261126-01','REMOVE'\)/g, 1],                     // ติดตั้งอยู่ → ถอดได้
    [/askLamp\('UV-L-250101-01'/g, 0],                                // หมดอายุแล้วไม่มีปุ่มสถานะ
    [/undefined|NaN/g, 0]]);

  S.lampFilter = 'สำรอง'; renderLamps();
  check('หลอด UV กรองเฉพาะสำรอง', el['asset-body'].innerHTML, [[CARDL, 1]]);
  S.lampFilter = 'ทั้งหมด'; S.lampQ = 'l2'; renderLamps();
  check('หลอด UV ค้นด้วยตำแหน่ง L2', el['asset-body'].innerHTML, [[CARDL, 1], [/เจอ <b>1<\/b> จาก 4 ดวง/g, 1]]);
  S.lampQ = '';

  S.lamps = []; S.lampCounts = {}; renderLamps();
  check('หลอด UV ทะเบียนว่าง — บอกวิธีลงทะเบียน ไม่ใช่หน้าเปล่า', el['asset-body'].innerHTML, [[CARDL, 0], [/ยังไม่มีหลอด UV ในระบบ/g, 1]]);

  // มอนิเตอร์รวมใบมีด + หลอด: แถบหลอดต้องขึ้นในหน้าเดียวกัน แยกหมวด
  S.lamps = lamps; S.blades = [];
  S.assetTab = 'monitor'; S.bladeMachine = ''; renderBladeMonitor();
  check('มอนิเตอร์ แสดงแถบหลอด UV ที่ติดตั้งอยู่ 2 แถบ (เหลือ 84% เดียว = ใกล้ครบ — เหลือ 7 วัน)', el['asset-body'].innerHTML,
        [[BAR, 2], [/ใกล้ครบ — เหลือ 7 วัน/g, 1], [/askLamp\('UV-L-261126-02'/g, 2], [/askLamp\('UV-L-261126-01'/g, 0]]);

  // แท็ก: รหัสเต็มบนป้ายเล็ก 25×10 ต้องไม่ถูกตัด (ใช้ขนาดตัวอักษรย่อแทน) และมีวันที่ซื้อ
  const LL = vm.runInThisContext('lampLabelHtml'), SH = vm.runInThisContext('LABEL_SHEETS');
  const item = { part: 'UV-L-261126-01', name: 'หลอด UV', lamp: lamps[0], isLamp: true };
  const LBo = vm.runInThisContext('LB'); LBo.mode = 'lamp'; LBo.showCode = true; LBo.showBuy = true; LBo.showName = true;
  const tinyH = LL(item, SH['ROLL-25x10'], 0, 0, 8, 6), fs = +/class="id" style="font-size:([\d.]+)px/.exec(tinyH)[1];
  check('แท็กหลอด 25×10 — โครงป้ายเล็ก · รหัสเต็ม · วันที่ซื้อ 26/11/2026 · ไม่แสดงชื่อ (ต่ำกว่า 15mm)', tinyH, [
    [/label tiny/g, 1], [/UV-L-261126-01/g, 2], [/ซื้อ 26\/11\/2026/g, 1], [/หลอด UV/g, 0], [/text-overflow:clip/g, 1]]);
  console.log((fs >= 5 && fs <= 10 ? '✓ ' : '✗ ') + 'แท็กหลอด 25×10 — ขนาดอักษรรหัส ' + fs.toFixed(2) + 'px อยู่ในช่วง 5–10'); if (!(fs >= 5 && fs <= 10)) fails++;
  const bigH = LL(item, SH['A4-24'], 0, 0, 12, 9);
  check('แท็กหลอด ป้ายใหญ่ — ชื่อ + QR/บาร์โค้ด + วันที่ซื้อ', bigH, [[/label tiny/g, 0], [/>หลอด UV</g, 1], [/ซื้อ 26\/11\/2026/g, 1]]);
  LBo.showBuy = false;
  check('แท็กหลอด ปิดวันที่ซื้อ', LL(item, SH['ROLL-25x10'], 0, 0, 8, 6), [[/ซื้อ /g, 0]]);
  LBo.showBuy = true;
  // ทะเบียนยังไม่โหลด (lamp = null) → ถอดวันที่ซื้อจากตัวรหัสได้เอง
  check('แท็กหลอด ไม่มีข้อมูลทะเบียน → วันที่ซื้อมาจากรหัส', LL({ part: 'UV-L-261126-07', name: 'หลอด UV', lamp: null, isLamp: true }, SH['ROLL-25x10'], 0, 0, 8, 6),
        [[/ซื้อ 26\/11\/2026/g, 1]]);
  LBo.mode = 'part';

  const nx = vm.runInThisContext('lampNextCodes');
  const same = JSON.stringify(nx('2026-11-26', 3, ['UV-L-261126-01', 'UV-L-250101-09'])) ===
               JSON.stringify(['UV-L-261126-02', 'UV-L-261126-03', 'UV-L-261126-04']);
  console.log((same ? '✓ ' : '✗ ') + 'ตัวอย่างรหัสถัดไป ต่อเลขจากที่ออกไว้ของวันเดียวกัน ไม่ปนวันอื่น'); if (!same) fails++;

  S.lamps = keepL || []; S.blades = keepB; S.assetTab = 'blades';
}

// ---- QR เมนู: ป้ายลิงก์ลัดเข้าหน้างาน ----
{
  const LBo = vm.runInThisContext('LB'), SH = vm.runInThisContext('LABEL_SHEETS');
  const keep = { mode: LBo.mode, sheet: LBo.sheet, queue: LBo.queue, appUrl: LBo.appUrl };
  LBo.mode = 'menu'; LBo.sheet = 'A4-8'; LBo.code = 'QR'; LBo.showName = true; LBo.showLogo = false;
  LBo.appUrl = 'https://script.google.com/macros/s/ABC123/exec?x=1#frag';
  const mu = vm.runInThisContext('menuUrl');
  check('QR เมนู ลิงก์ = ต้นทางก่อน ? + ?p=<หน้า> (ตัด query/hash เดิมทิ้ง)', mu('lamps'), [[/^https:\/\/script\.google\.com\/macros\/s\/ABC123\/exec\?p=lamps$/g, 1]]);
  LBo.queue = [{ key: 'lamps', count: 1 }, { key: 'blades', count: 2 }];
  const mh = vm.runInThisContext('labelSheetHtml')();
  check('QR เมนู แผ่นป้าย: 3 ดวง · ชื่อหน้า · คำบอกการสแกน · ลิงก์อยู่ใน data-code · ไม่พิมพ์ลิงก์ให้คนอ่าน', mh, [
    [/class="code" data-code="https:\/\/script\.google\.com\/macros\/s\/ABC123\/exec\?p=(lamps|blades)"/g, 3],
    [/>หลอด UV</g, 1], [/>ใบมีด</g, 2], [/สแกนเพื่อติดตั้ง \/ ถอด \/ เปลี่ยนหลอด UV/g, 1], [/label tiny/g, 0],
    [/undefined|NaN/g, 0]]);
  node('view'); vm.runInThisContext('viewLabels')();
  check('QR เมนู หน้าจัดการ: ช่อง URL · ปุ่มทุกหน้า · ไม่มีตัวเลือกบาร์โค้ด/ชื่ออื่นหลุดมา', el['view'].innerHTML, [
    [/id="lb-url"/g, 1], [/addMenuLabel\('/g, 6], [/\+ ทุกหน้า \(6\)/g, 1], [/QR เมนู/g, 2], [/ชนิดรหัส/g, 0], [/undefined|NaN/g, 0]]);
  LBo.appUrl = '';
  node('view'); vm.runInThisContext('viewLabels')();
  check('QR เมนู ไม่มีที่อยู่เว็บแอป → เตือนให้วางลิงก์', el['view'].innerHTML, [[/ยังไม่มีที่อยู่เว็บแอป/g, 1]]);
  LBo.sheet = 'A4-189'; node('view'); vm.runInThisContext('viewLabels')();
  check('QR เมนู เลือกป้ายเล็ก → เตือนว่าเล็กเกินไป', el['view'].innerHTML, [[/ป้ายเล็กเกินไปสำหรับ QR ลิงก์ยาว/g, 1]]);
  // A5 หนึ่งรูปต่อแผ่น: เห็นเฉพาะโหมด QR เมนู · สองหน้า = สองแผ่น · ตัวอักษรใหญ่กว่า A4-8
  LBo.appUrl = 'https://script.google.com/macros/s/ABC123/exec'; LBo.sheet = 'A5-1'; LBo.queue = [{ key: 'lamps', count: 1 }, { key: 'blades', count: 1 }];
  node('view'); vm.runInThisContext('viewLabels')();
  check('A5 ตัวเลือกขนาดโปสเตอร์ ขึ้นในโหมด QR เมนู (เลือกอยู่)', el['view'].innerHTML, [[/value="A5-1" selected/g, 1], [/ป้ายเล็กเกินไป/g, 0]]);
  const a5 = vm.runInThisContext('labelSheetHtml')();
  check('A5 แผ่นป้าย: 2 รายการ = 2 แผ่น กว้าง 148mm หนึ่งป้ายต่อแผ่น ขึ้นหน้าใหม่แผ่นที่สอง', a5, [
    [/class="sheet"/g, 2], [/width:148mm/g, 4], [/height:208mm/g, 2], [/break-before:page/g, 1], [/undefined|NaN/g, 0]]);
  const fsz = x => +/class="nm" style="font-size:([\d.]+)px/.exec(x)[1];
  LBo.queue = [{ key: 'lamps', count: 1 }]; LBo.sheet = 'A4-8';
  const a48 = vm.runInThisContext('labelSheetHtml')();
  LBo.sheet = 'A5-1';
  console.log((fsz(a5) > fsz(a48) ? '✓ ' : '✗ ') + 'A5 ชื่อหน้าตัวใหญ่กว่า A4-8 (' + fsz(a5) + 'px > ' + fsz(a48) + 'px)'); if (!(fsz(a5) > fsz(a48))) fails++;
  global.byPart = global.byPart || (p => S.parts.find(x => x.part === p));
  LBo.mode = 'part'; node('view'); vm.runInThisContext('viewLabels')();
  const left = vm.runInThisContext('LB.sheet');
  check('A5 ไม่ขึ้นเป็นตัวเลือกในโหมดอื่น และถ้าค้างอยู่จะถูกเปลี่ยนกลับเป็น A4 · 24 ดวง', el['view'].innerHTML, [[/value="A5-1"/g, 0]]);
  console.log((left === 'A4-24' ? '✓ ' : '✗ ') + 'ออกจากโหมด QR เมนูขณะเลือก A5 → ขนาดกลับเป็น A4-24 (ได้ ' + left + ')'); if (left !== 'A4-24') fails++;
  LBo.mode = keep.mode; LBo.sheet = keep.sheet; LBo.queue = keep.queue; LBo.appUrl = keep.appUrl;
}

// ---- เครื่องมือช่าง ----
renderTools();
const tl = el['asset-body'].innerHTML;
check('เครื่องมือช่าง แยกทีม', tl, [[/<tr class="border-t hover:bg-slate-50">/g, S.tools.length]]);
console.log('   ทีม:', [...tl.matchAll(/🧰 ([^<]*)</g)].map(m => m[1].trim()).join(' | '));

// ---- เครื่องมือวัด: สอบเทียบ / ยืม-คืน / ตัวกรอง / การ์ด / แท็กเล็ก ----
vm.runInThisContext(app.slice(app.indexOf('function field('), app.indexOf('let ME =')), { filename: 'app-field0.js' });
const baseTools = S.tools.length;
S.tools = S.tools.concat([
  mkTool({ id: 'TL9001', name: 'เวอร์เนียร์ ในรอบ', kind: 'เครื่องมือวัด', spec: '0-150 มม.', serial: 'SN-77', calState: 'ok',
           calLast: '2026-06-01', calDays: 365, calDue: '2027-06-01', calLeft: 258, calCert: 'CAL-1' }),
  mkTool({ id: 'TL9002', name: 'ตลับเมตร เลยกำหนด', kind: 'เครื่องมือวัด', calState: 'overdue', calLast: '2025-01-01', calDays: 365, calDue: '2026-01-01', calLeft: -258 }),
  mkTool({ id: 'TL9003', name: 'ไมโครมิเตอร์ ไม่มีข้อมูล', kind: 'เครื่องมือวัด', calState: 'unset' }),
  mkTool({ id: 'TL9004', name: 'ไดอัลเกจ ใกล้ครบ', kind: 'เครื่องมือวัด', calState: 'soon', calLast: '2025-10-01', calDays: 365, calDue: '2026-10-01', calLeft: 15,
           borrower: 'ต้น', borrowedAt: '2026-09-16 08:00' })
]);
S.toolFilter = 'all';
renderTools();
check('เครื่องมือ: ชิป สอบเทียบ + ผู้ยืม', el['asset-body'].innerHTML,
      [[/<tr class="border-t hover:bg-slate-50">/g, baseTools + 4], [/เลยกำหนด 2026-01-01/g, 1], [/ใกล้ครบ 2026-10-01/g, 1],
       [/ไม่มีข้อมูลสอบเทียบ<\/span>/g, 1], [/สอบเทียบถึง 2027-06-01/g, 1], [/ยืมอยู่ · ต้น/g, 1],
       [/↩ คืน/g, 1], [/>ยืม<\/button>/g, baseTools + 4 - 1 - S.tools.filter(t => t.status !== 'ใช้งาน').length]]);
S.toolFilter = 'due'; renderTools();
check('เครื่องมือ: กรอง ครบ/ใกล้ครบสอบเทียบ', el['asset-body'].innerHTML, [[/<tr class="border-t hover:bg-slate-50">/g, 3]]);
S.toolFilter = 'out'; renderTools();
check('เครื่องมือ: กรอง ถูกยืมอยู่', el['asset-body'].innerHTML, [[/<tr class="border-t hover:bg-slate-50">/g, 1]]);
S.toolFilter = 'gauge'; renderTools();
check('เครื่องมือ: กรอง เครื่องมือวัด', el['asset-body'].innerHTML, [[/<tr class="border-t hover:bg-slate-50">/g, 4]]);
S.toolFilter = 'all'; S.toolQ = 'sn-77'; renderTools();
check('เครื่องมือ: ค้นด้วยซีเรียล', el['asset-body'].innerHTML, [[/<tr class="border-t hover:bg-slate-50">/g, 1]]);
S.toolQ = '';

toolCard('TL9002');
check('การ์ดเครื่องมือ: เลยกำหนด ต้องเตือนและมีปุ่มสอบเทียบ', el.__modal.innerHTML,
      [[/⚠ เลยกำหนดสอบเทียบ/g, 1], [/สอบเทียบ<\/button>/g, 1], [/พิมพ์แท็ก/g, 1], [/tc-log/g, 1]]);
toolCard('TL9003');
check('การ์ดเครื่องมือ: ไม่มีข้อมูลสอบเทียบ', el.__modal.innerHTML, [[/⚠ ยังไม่มีข้อมูลสอบเทียบ/g, 1]]);
toolCard('TL9004');
check('การ์ดเครื่องมือ: ถูกยืม → ปุ่มคืน ไม่เตือนบล็อก', el.__modal.innerHTML,
      [[/↩ คืน/g, 1], [/⚠/g, 0], [/ตั้งแต่ 2026-09-16 08:00/g, 1]]);
toolCard('TL9001');
check('การ์ดเครื่องมือ: ในรอบ', el.__modal.innerHTML,
      [[/CAL-1/g, 1], [/0-150 มม\./g, 1], [/SN-77/g, 1], [/>ยืม<\/button>/g, 1], [/⚠/g, 0]]);
editTool('TL9001');
check('ฟอร์มแก้เครื่องมือวัด: ไม่ให้แก้วันสอบเทียบตรง ๆ', el.__modal.innerHTML,
      [[/id="tf-calDays"/g, 1], [/id="tf-calLast"/g, 0], [/id="tf-kind"/g, 1], [/id="tf-gauge" class=" rounded-xl/g, 1]]);
editTool();
check('ฟอร์มเพิ่มเครื่องมือใหม่: ใส่วันสอบเทียบตั้งต้นได้', el.__modal.innerHTML,
      [[/id="tf-calLast"/g, 1], [/id="tf-calCert"/g, 1], [/id="tf-gauge" class="hidden/g, 1]]);
openCalibrate('TL9001');
check('ฟอร์มสอบเทียบ', el.__modal.innerHTML,
      [[/id="cb-date"/g, 1], [/id="cb-result"/g, 1], [/<option>ไม่ผ่าน<\/option>/g, 1], [/value="365"/g, 1]]);
S.tools = S.tools.slice(0, baseTools);

// แท็กเครื่องมือ: ป้ายเล็ก (สูง ≤ 26mm) ใช้ผังแนวนอน · ป้ายใหญ่ใช้ผังเดิม
S.tools = S.tools.concat([
  mkTool({ id: 'TL9001', name: 'เวอร์เนียร์ ในรอบ', kind: 'เครื่องมือวัด', calState: 'ok', calDue: '2027-06-01' }),
  mkTool({ id: 'TL9005', name: 'ประแจ', kind: 'ทั่วไป' })
]);
const lab = (sheet, over) => {
  vm.runInThisContext(`Object.assign(LB, { mode: 'tool', code: 'QR', sheet: '${sheet}', showCode: true, showName: true,
    showDue: true, showLogo: false, queue: [{ key: 'TL9001', count: 2 }, { key: 'TL9005', count: 1 }] }, ${JSON.stringify(over || {})});`);
  return vm.runInThisContext('labelSheetHtml()');
};
let lh = lab('A4-189');
check('แท็กเครื่องมือ 25.4×10: ผังเล็ก ไม่มีชื่อ (ป้ายเตี้ยกว่า 15mm)', lh,
      [[/class="label tiny"/g, 3], [/data-code="TL9001"/g, 2], [/ถึง 01\/06\/2027/g, 2], [/class="nm2"/g, 0],
       [/class="id"/g, 3], [/data-code="TL9005"/g, 1]]);
lh = lab('ROLL-30x15');
check('แท็กเครื่องมือ 30×15: แสดงชื่อ', lh, [[/class="label tiny"/g, 3], [/class="nm2"/g, 3]]);
lh = lab('A4-189', { showDue: false, showCode: false });
check('แท็กเครื่องมือ: ปิดวันครบ/ตัวรหัส ได้', lh, [[/ถึง /g, 0], [/class="id"/g, 0], [/class="label tiny"/g, 3]]);
lh = lab('A4-24');
check('แท็กเครื่องมือ 70×37: ผังป้ายใหญ่เดิม มีบรรทัดสอบเทียบถึง', lh,
      [[/class="label tiny"/g, 0], [/สอบเทียบถึง 01\/06\/2027/g, 2], [/class="nm"/g, 3]]);
vm.runInThisContext("LB.mode = 'part'; LB.queue = [];");
S.tools = S.tools.slice(0, baseTools);

// ---- บัตรสต๊อก ----
// CARD เป็น let ในสโคปของ admin.js — ต้องเซ็ตในคอนเท็กซ์เดียวกัน
vm.runInThisContext('CARD = ' + JSON.stringify({
  part: S.parts[0].part, name: S.parts[0].name, unit: 'ชิ้น', location: 'A1', min: 2, max: 0, moq: 0,
  image: S.parts[0].image, from: '2026-06-19', to: '2026-09-16', costHidden: false,
  opening: 0, closing: 0, onHand: 0, ok: true, inTotal: 0, outTotal: 0, lines: []
}));
renderCard();
check('บัตรสต๊อก (ลิงก์ค้นรูป)', el.__modal.innerHTML, [[/🔎 หารูปจากชื่อ/g, 1], [/<img/g, 0]]);
vm.runInThisContext("CARD.image = 'https://drive.google.com/uc?id=XYZ'");
renderCard();
check('บัตรสต๊อก (รูปจริง)', el.__modal.innerHTML, [[/<img/g, 1], [/🖼️ เปิดรูปเต็ม/g, 1]]);

// ---- การ์ดอะไหล่หน้าเบิก ----
S.filter = ''; S.cat = 'ทั้งหมด'; S.cart = {};
S.parts.forEach(p => p.usable = 3);
node('part-grid'); renderParts();
const pg = el['part-grid'].innerHTML;
check('การ์ดอะไหล่ (ยังไม่มีรูปจริง)', pg, [[/<img/g, 0], [/h-24 rounded-lg grid place-items-center/g, S.parts.length]]);
S.parts[0].image = 'https://drive.google.com/thumbnail?id=ABC&sz=w800';
S.parts[1].image = 'https://drive.google.com/thumbnail?id=DEF&sz=w800';
renderParts();
const pg2 = el['part-grid'].innerHTML;
check('การ์ดอะไหล่ (มีรูปจริง 2 ตัว)', pg2, [[/<img/g, 2], [/h-24 rounded-lg grid place-items-center/g, S.parts.length - 2]]);

// ---- ฟอร์มในโมดัล ----
// ทุกฟอร์มสร้าง id จากสตริง แล้วตัวบันทึกอ่านกลับด้วย $('tf-' + k) ฯลฯ
// id หายหรือพิมพ์ผิดหนึ่งตัว = ช่องนั้นบันทึกไม่เข้าโดยไม่มีอะไรฟ้อง
global.ROLE_TH = { TECH: 'ช่าง', MT: 'ช่างซ่อมบำรุง', LEAD: 'หัวหน้าช่าง', ENG: 'วิศวกรปฏิบัติการ', ADMIN: 'ผู้ดูแลระบบ',
  GM: 'ผู้จัดการโรงงาน', DGM: 'รองผู้จัดการโรงงาน', DM: 'ผู้จัดการแผนก' };
global.run = () => {};
global.toast = () => {};
global.closeModal = () => {};
global.byPart = p => S.parts.find(x => x.part === p);
global.parseCode = () => null;
global.codeLabel = (list, key) => key;
S.codes = {
  GROUP:    [{ key: '6',   en: 'Spare',   th: 'อะไหล่' }],
  USAGE:    [{ key: '00',  en: 'General', th: 'ทั่วไป' }],
  TYPE:     [{ key: '01',  en: 'Mech',    th: 'กลไก' }],
  CATEGORY: [{ key: '001', en: 'Bearing', th: 'ตลับลูกปืน', code4: 'B001' }]
};
S.machines = [{ code: 'CS02', name: 'Cross-cut 2', area: 'Line A' }];
S.users = [{ email: 'a@b.c', name: 'สมชาย', role: 'LEAD', active: true, photo: '' }];
S.batches = [{ id: 'B0001', part: S.parts[0].part, expiry: '2027-01-01', cost: 12.5, status: 'OK' }];
// ตัวช่วย field()/saveFoot() อยู่ต้น App.js คนละช่วงกับที่โหลดไว้ข้างบน
vm.runInThisContext(app.slice(app.indexOf('function field('), app.indexOf('let ME =')),
                    { filename: 'app-field.js' });

const FORMS = [
  ['เพิ่มอะไหล่',   () => editPart(),                     ['pf-part', 'pf-name', 'pf-category', 'pf-unit',
                                                            'pf-location', 'pf-cost', 'pf-min', 'pf-max', 'pf-moq',
                                                            'pf-supplier', 'pf-machine', 'pf-level',
                                                            'pf-gGroup', 'pf-gUsage', 'pf-gType', 'pf-gCat']],
  ['แก้อะไหล่',     () => editPart(S.parts[0].part),      ['pf-part', 'pf-name', 'pf-cost', 'pf-min', 'pf-level']],
  ['เพิ่มหมวดชนิด', () => openNewCat(),                   ['nc-en', 'nc-th', 'nc-code4']],
  ['แก้ batch',     () => editBatch('B0001'),             ['bf-exp', 'bf-cost']],
  ['เครื่องมือช่าง', () => editTool(),                     ['tf-name', 'tf-qty', 'tf-unit', 'tf-team',
                                                            'tf-holder', 'tf-date', 'tf-price', 'tf-status', 'tf-note']],
  ['ใบมีด',         () => editBlade(),                    ['bf-id', 'bf-spec', 'bf-note']],
  ['ติดตั้งใบมีด',  () => askBlade(S.blades[0].id, 'INSTALL'), ['bl-machine', 'bl-pos', 'bl-note']],
  ['ลงทะเบียนหลอด UV', () => openRegisterLamps(),           ['lr-buy', 'lr-qty', 'lr-note']],
  ['ติดตั้งหลอด UV',  () => askLamp('UV-L-261126-03', 'INSTALL'), ['lm-machine', 'lm-pos', 'lm-note']],
  ['ถอดหลอด UV',      () => askLamp('UV-L-261126-01', 'REMOVE'),  ['lm-note']],
  ['ผู้ใช้',        () => editUser(),                    ['uf-email', 'uf-name', 'uf-role', 'uf-photo', 'uf-active']],
  ['เครื่องจักร',   () => editMachine(),                  ['mf-code', 'mf-name', 'mf-area', 'mf-active']],
  ['ตั้ง PIN',      () => askPin('a@b.c'),                ['pf-pin']],
  ['สำรอง & ตัด',   () => askTrim('Stock_Moves', 1234),   ['tr-days']]
];

FORMS.forEach(([label, open, ids]) => {
  el.__modal = { innerHTML: '' };
  open();
  const html = el.__modal.innerHTML;
  check('ฟอร์ม ' + label, html, ids.map(id => [new RegExp('id="' + id + '"', 'g'), 1]));
});

// ปุ่มท้ายฟอร์ม: ปุ่มถอยหนึ่ง ปุ่มลงมือหนึ่ง — ไม่มีฟอร์มไหนที่กดบันทึกไม่ได้
// (ปุ่มซ้ายของหน้าเพิ่มหมวดชนิดเขียนว่า "ย้อนกลับ" กลับไปฟอร์มอะไหล่ ไม่ใช่ closeModal)
let footBad = 0;
FORMS.forEach(([label, open]) => {
  el.__modal = { innerHTML: '' };
  open();
  const html = el.__modal.innerHTML;
  const cancels = (html.match(/class="btn btn-soft"/g) || []).length;
  const acts = (html.match(/class="btn btn-(ink|danger|primary) ml-auto px-5"/g) || []).length;
  if (cancels !== 1 || acts !== 1) {
    console.log(`✗ ท้ายฟอร์ม ${label} — ยกเลิก ${cancels} · ลงมือ ${acts} (คาดอย่างละ 1)`);
    footBad++;
  }
});
console.log((footBad ? '✗ ' : '✓ ') + 'ท้ายฟอร์มครบทุกอัน ยกเลิก + ลงมือ อย่างละหนึ่ง');
fails += footBad;

console.log(fails ? `\n*** ไม่ผ่าน ${fails} จุด ***` : '\nผ่านครบทุกหน้า');
process.exit(fails ? 1 : 0);

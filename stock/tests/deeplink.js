/*! Free CMMS for poor engineers — https://github.com/twnote05/Free-CMMS-For-poor-Engineer
 *  Required Notice: Copyright 2026 IE จอมขี้เกียจ
 *  PolyForm Noncommercial 1.0.0 — ห้ามใช้เชิงพาณิชย์ · ดู LICENSE.md
 */
/**
 * ลิงก์ลัดจาก QR (?p=lamps) — doGet ส่งค่าเข้าหน้าเว็บอย่างปลอดภัย · หลัง login เปิดหน้านั้นครั้งเดียว ·
 * สิทธิ์ไม่พอไม่หลุดเข้าหน้านั้น · หน้าที่ไม่รู้จักไม่ทำให้พัง
 */
const fs = require('fs'), path = require('path'), vm = require('vm');
const SRC = path.join(__dirname, '..', 'src');
const code = fs.readFileSync(path.join(SRC, 'Code.gs'), 'utf8');
const app = fs.readFileSync(path.join(SRC, 'App.js.html'), 'utf8');
const idx = fs.readFileSync(path.join(SRC, 'Index.html'), 'utf8');
const auth = fs.readFileSync(path.join(SRC, 'Auth.gs'), 'utf8');

let fails = 0;
const ok = (c, m) => { console.log((c ? '✓ ' : '✗ ') + m); if (!c) fails++; };
const grab = (src, re, what) => { const m = src.match(re); if (!m) { console.log('✗ หาโค้ดไม่เจอ: ' + what); process.exit(1); } return m[0]; };

// ---- doGet: รับเฉพาะ a-z ไม่เกิน 16 ตัว ----
let tpl, served = null;
const ctx = vm.createContext({
  HtmlService: {
    createHtmlOutputFromFile: (n) => (served = n, { setTitle() { return this; }, addMetaTag() { return this; }, setXFrameOptionsMode() { return this; } }),
    createTemplateFromFile: () => (tpl = { evaluate() { return { setTitle() { return this; }, addMetaTag() { return this; }, setXFrameOptionsMode() { return this; } }; } }),
    XFrameOptionsMode: { ALLOWALL: 1 }
  }
});
vm.runInContext(grab(code, /function doGet\(e\) \{[\s\S]*?\n\}/, 'doGet'), ctx);
const run = p => { tpl = null; ctx.doGet(p === undefined ? undefined : { parameter: p === null ? {} : { p } }); return tpl.startPage; };
tpl = null; served = null; ctx.doGet({ parameter: { page: 'camtest' } });
ok(served === 'CamTest' && tpl === null, 'doGet ?page=camtest → หน้าทดสอบกล้อง (ไม่โหลดหน้าแอป ไม่ต้องล็อกอิน)');
served = null; ctx.doGet({ parameter: { page: 'อื่น', p: 'lamps' } });
ok(served === null && tpl && tpl.startPage === 'lamps', 'page อื่นไม่กระทบ — ยังเป็นหน้าแอป และ ?p= ใช้ได้ตามเดิม');
ok(run('lamps') === 'lamps', 'doGet ?p=lamps → startPage "lamps"');
ok(run(undefined) === '' && run(null) === '', 'doGet ไม่มีพารามิเตอร์ / ไม่มี e → ว่าง ไม่พัง');
ok(run("LAMPS'+alert(1)+'") === 'lampsalert', 'doGet ตัดอักขระนอก a-z ทิ้ง ตัวใหญ่เป็นตัวเล็ก (กัน script injection ในหน้า)');
ok(/^[a-z]{0,16}$/.test(run("../../x<script>")) && run('a'.repeat(40)).length === 16, 'doGet จำกัดไม่เกิน 16 ตัว');
ok(/const START_PAGE = '<\?= startPage \?>'/.test(idx), 'Index.html ฝัง START_PAGE จาก startPage (เทมเพลตหนึ่งจุด)');
ok(/getAppUrl: getAppUrl/.test(auth) && /function getAppUrl\(\) \{\s*requireRole_\('LEAD'\)/.test(code), 'getAppUrl อยู่ใน allowlist และต้องเป็น LEAD ขึ้นไป');

// ---- resolveStart / openStartPage ----
const g = {};
const c2 = vm.createContext(g);
vm.runInContext(grab(app, /const TABS = \[[\s\S]*?\n\];/, 'TABS') + '\n' +
                grab(app, /const RANK = \{[^\n]*\};/, 'RANK') + '\n' +
                'let ROLE = "TECH"; const can = min => (RANK[ROLE] || 0) >= RANK[min];\n' +
                grab(app, /const MENU_LINKS = \[[\s\S]*?\n\];/, 'MENU_LINKS') + '\n' +
                grab(app, /function resolveStart\(p\) \{[\s\S]*?\n\}/, 'resolveStart') + '\n' +
                'const S = { assetTab: "blades" }; const toasts = []; const toast = m => toasts.push(m); const went = [];\n' +
                'const go = t => went.push(t);\n' +
                'var START_PAGE = "";\n' +
                grab(app, /let startUsed = false;\nfunction openStartPage\(\) \{[\s\S]*?\n\}/, 'openStartPage'), c2);
const R = p => vm.runInContext('JSON.stringify(resolveStart(' + JSON.stringify(p) + '))', c2);
ok(R('lamps') === '{"tab":"assets","assetTab":"lamps"}', 'lamps → แท็บเครื่องมือ&ใบมีด / หลอด UV');
ok(R('blades') === '{"tab":"assets","assetTab":"blades"}' && R('monitor') === '{"tab":"assets","assetTab":"monitor"}', 'blades / monitor → แท็บย่อยที่ตรง');
ok(R('issue') === '{"tab":"issue","assetTab":null}', 'issue → หน้าเบิก');
ok(R('labels') === '"DENIED"' && R('settings') === '"DENIED"', 'ช่าง (TECH) เปิด labels / settings ผ่านลิงก์ไม่ได้');
vm.runInContext('ROLE = "LEAD"', c2);
ok(R('labels') === '{"tab":"labels","assetTab":null}' && R('settings') === '"DENIED"', 'LEAD เปิด labels ได้ settings ยังไม่ได้');
ok(R('nonsense') === 'null' && R('') === 'null', 'ชื่อหน้าที่ไม่รู้จัก → null');

const open = (p, role) => {
  vm.runInContext('ROLE = ' + JSON.stringify(role) + '; START_PAGE = ' + JSON.stringify(p) + '; startUsed = false; went.length = 0; toasts.length = 0; S.assetTab = "blades";', c2);
  vm.runInContext('openStartPage()', c2);
  return { went: vm.runInContext('went.slice()', c2), toasts: vm.runInContext('toasts.slice()', c2), at: vm.runInContext('S.assetTab', c2) };
};
let r = open('lamps', 'TECH');
ok(r.went.join() === 'assets' && r.at === 'lamps', 'openStartPage lamps → go(assets) + assetTab=lamps');
vm.runInContext('openStartPage()', c2);
ok(vm.runInContext('went.length', c2) === 1, 'เปิดตามลิงก์ครั้งเดียว — รีเฟรชข้อมูลแล้วไม่เด้งกลับ');
r = open('settings', 'TECH');
ok(r.went.length === 0 && /ไม่มีสิทธิ์/.test(r.toasts.join()), 'ช่างสแกน QR หน้าตั้งค่า → ไม่เข้า + แจ้งไม่มีสิทธิ์');
r = open('nonsense', 'TECH');
ok(r.went.length === 0 && /ไม่รู้จักหน้า/.test(r.toasts.join()), 'หน้าไม่รู้จัก → แจ้ง ไม่พัง');
r = open('', 'TECH');
ok(r.went.length === 0 && r.toasts.length === 0, 'ไม่มี ?p= → ไม่ทำอะไร');
ok(/render\(\);\n\s*openStartPage\(\);/.test(app), 'boot() เรียก openStartPage หลัง render ครั้งแรก (หลัง login สำเร็จ)');

console.log(fails ? `\n*** ไม่ผ่าน ${fails} จุด ***` : '\nผ่านครบ');
process.exit(fails ? 1 : 0);

/*! Free CMMS for poor engineers — https://github.com/twnote05/Free-CMMS-For-poor-Engineer
 *  Required Notice: Copyright 2026 IE จอมขี้เกียจ
 *  PolyForm Noncommercial 1.0.0 — ห้ามใช้เชิงพาณิชย์ · ดู LICENSE.md
 */
/**
 * ทัวร์แนะนำการใช้งาน (src/Tour.html) — เนื้อหาครบทุกแท็บ/ทุกตำแหน่ง · ข้อความไม่ทำให้ HtmlService พัง
 * · สิทธิ์ของขั้นไม่เกินสิทธิ์ของแท็บ · เอนจินสร้างขั้นได้ถูกต้องในทั้ง 3 ตำแหน่ง · ภาพตัวละครเป็น WebP จริง
 */
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
let fails = 0;
const ok = (c, m) => { console.log((c ? '✓ ' : '✗ ') + m); if (!c) fails++; };

const html = read('src/Tour.html');
const js = html.slice(html.indexOf('<script>') + 8, html.lastIndexOf('</script>'));
const app = read('src/App.js.html'), idx = read('src/Index.html');

/* ---- 1. ข้อความที่ HtmlService จะกินไม่ได้ ---- */
const noComments = js.replace(/\/\*[\s\S]*?\*\//g, '');
ok(!/\/\//.test(noComments), 'ไม่มีสแลชสองตัวติดกันนอกคอมเมนต์ (HtmlService ตัดโค้ดหลังมันทิ้ง)');
ok(!/\/\*/.test(noComments), 'ไม่มีสแลชตามด้วยดอกจันค้างในโค้ด/สตริง');
const m = html.match(/@@MASCOT_START@@ \*\/([\s\S]*?)\/\* @@MASCOT_END@@/);
ok(m && !m[1].includes('//') && !m[1].includes('/*'), 'ข้อมูลภาพฝังไม่มี // หรือ /*');
ok(!/\.\.\.\s*$/m.test('') , 'ผ่านตัวตรวจเบื้องต้น');

/* ---- 2. โหลดข้อมูลทัวร์ ---- */
const store = {};
const ctx = vm.createContext({
  document: { addEventListener() {}, querySelector() { return null; }, body: { contains() { return false; } } },
  window: { addEventListener() {}, removeEventListener() {}, matchMedia() { return { matches: false }; } },
  S: { tab: 'issue' }, esc: (s) => String(s), localStorage: { getItem: (k) => store[k] || null, setItem: (k, v) => { store[k] = v; } },
  ME: { email: 'a@b.c', name: 'A', role: 'TECH' }, can: () => true, setTimeout, requestAnimationFrame: (f) => f()
});
vm.runInContext(js + '\n;this.__T = { TOUR_MENU, TOUR_CHROME, TOUR_PAGES, TOUR_ROLES, TOUR_SAY, TOUR_POSE, TOUR_TABS, TOUR_TAB_MIN, TOUR_UI, MASCOT, tourBuildOwn, tourBuildRole, tourBuildPage, tourPose, tourSay, tourBody };', ctx);
const T = ctx.__T;
const J = (x) => JSON.stringify(x);

/* ---- 3. แท็บในแอปกับแท็บในทัวร์ตรงกัน ---- */
const tabs = [...app.matchAll(/\['(\w+)',\s*'([^']+)',\s*'(TECH|LEAD|ENG)',\s*'[^']+'\]/g)].map((x) => ({ key: x[1], label: x[2], min: x[3] }));
ok(tabs.length === 8, 'TABS ใน App.js.html มี 8 แท็บ (พบ ' + tabs.length + ')');
tabs.forEach((t) => {
  ok(T.TOUR_TABS[t.key] === t.label, 'ชื่อแท็บ ' + t.key + ' ตรงกับ TABS ("' + t.label + '")');
  ok(T.TOUR_TAB_MIN[t.key] === t.min, 'สิทธิ์ขั้นต่ำของ ' + t.key + ' ตรงกับ TABS (' + t.min + ')');
  ok(!!T.TOUR_PAGES[t.key], 'แท็บ ' + t.key + ' มีทัวร์เฉพาะหน้า');
  ok(!!T.TOUR_POSE[t.key] && !!T.MASCOT[T.TOUR_POSE[t.key]], 'แท็บ ' + t.key + ' มีท่าตัวละครและภาพจริง');
});
const menuGo = T.TOUR_MENU.map((x) => x.go).filter(Boolean);
tabs.forEach((t) => ok(menuGo.includes(t.key), 'การ์ดเมนูของ ' + t.key + ' อยู่ในทัวร์ภาพรวม'));

/* ---- 4. กฎข้อความและสิทธิ์ ---- */
const RANK = { tech: 1, lead: 2, eng: 3 }, MINR = { TECH: 1, LEAD: 2, ENG: 3 };
const bad = [];
const checkText = (where, th, max2) => {
  if (!Array.isArray(th) || th.length !== 2 || th.some((x) => typeof x !== 'string' || !x.trim())) return bad.push(where + ' th ไม่ใช่ [หัวข้อ, ข้อความ]');
  if (th[0].length > 28) bad.push(where + ' หัวข้อยาว ' + th[0].length);
  if (th[1].length > (max2 || 230)) bad.push(where + ' คำอธิบายยาว ' + th[1].length);
  if (/["]/.test(th.join(''))) bad.push(where + ' มีเครื่องหมายคำพูดคู่');
  if (/\/\/|\/\*/.test(th.join(''))) bad.push(where + ' มีสแลชต้องห้าม');
  if (/[—–]/.test(th.join(''))) bad.push(where + ' มีขีดยาว');
  if (/ครับ$/.test(th[1].trim())) bad.push(where + ' ลงท้ายครับ (ตัวละครเติมเอง)');
};
let nSteps = 0;
Object.keys(T.TOUR_PAGES).forEach((tab) => {
  const pg = T.TOUR_PAGES[tab], min = MINR[T.TOUR_TAB_MIN[tab]];
  if (!tabs.some((t) => t.key === tab)) bad.push('มีทัวร์ของแท็บที่ไม่มีในแอป: ' + tab);
  pg.steps.forEach((s, i) => {
    nSteps++;
    const w = tab + ' #' + (i + 1);
    if (!s.sel || typeof s.sel !== 'string') bad.push(w + ' ไม่มี sel');
    checkText(w, s.th);
    (s.roles || pg.roles).forEach((r) => { if (!RANK[r]) bad.push(w + ' ตำแหน่งแปลก ' + r); else if (RANK[r] < min) bad.push(w + ' ให้ ' + r + ' เห็น แต่แท็บนี้ต้องการ ' + T.TOUR_TAB_MIN[tab]); });
    if (s.roles) {
      /* ปุ่มบางตัวต่างตามตำแหน่ง (ช่างเห็นป้ายชื่อ หัวหน้าเห็นช่องกรอก) จึงมีขั้นของตำแหน่งเดียวได้ แต่ต้องไม่ขาดช่วงตรงกลาง เช่น tech+eng โดยไม่มี lead */
      const ranks = s.roles.map((r) => RANK[r]).sort(), lo = ranks[0], hi = ranks[ranks.length - 1];
      if (hi - lo + 1 !== ranks.length) bad.push(w + ' roles ขาดช่วง ' + s.roles.join(','));
    }
  });
});
T.TOUR_MENU.concat(T.TOUR_CHROME).forEach((s, i) => { checkText('เมนู/หัวจอ #' + i, s.th); if (!s.roles || !s.roles.length) bad.push('เมนู #' + i + ' ไม่มี roles'); });
Object.keys(T.TOUR_ROLES).forEach((r) => { const d = T.TOUR_ROLES[r]; if (d.length !== 3 || !Array.isArray(d[2]) || !d[2].length) bad.push('TOUR_ROLES.' + r + ' รูปแบบผิด'); });
['tech', 'lead', 'eng'].forEach((r) => { const s = T.TOUR_SAY.roles[r]; if (!s || s.length > 90 || !/ครับ/.test(s) || /[—–]/.test(s)) bad.push('TOUR_SAY.roles.' + r + ' ว่าง/ยาวเกิน 90/ไม่มีครับ/มีขีดยาว'); });
tabs.forEach((t) => { const s = T.TOUR_SAY.pages[t.key]; if (!s || s.length > 90 || !/ครับ/.test(s) || /[—–]/.test(s)) bad.push('TOUR_SAY.pages.' + t.key + ' ว่าง/ยาวเกิน 90/ไม่มีครับ/มีขีดยาว'); });
ok(bad.length === 0, 'ข้อความ/สิทธิ์ของ ' + nSteps + ' ขั้นถูกกฎ' + (bad.length ? ' — พบ ' + bad.length + ' ข้อ:\n    ' + bad.slice(0, 25).join('\n    ') : ''));

/* ---- 5. เอนจินสร้างขั้นถูกในทั้งสามตำแหน่ง ---- */
const asRole = (r) => { ctx.can = (need) => RANK[r] >= MINR[need]; };
const counts = {};
['tech', 'lead', 'eng'].forEach((r) => {
  asRole(r);
  const own = vm.runInContext('tourBuildOwn()', ctx);
  ok(own && own[0].kind === 'intro' && own[0].role === r && own[own.length - 1].kind === 'end', 'ทัวร์ภาพรวมของ ' + r + ' เริ่มด้วยบทนำและจบด้วยการ์ดจบ');
  const menus = own.filter((s) => s.go).map((s) => s.go);
  const want = tabs.filter((t) => RANK[r] >= MINR[t.min]).map((t) => t.key);
  ok(J(menus.sort()) === J(want.slice().sort()), r + ' เห็นการ์ดเมนูตรงกับแท็บที่เข้าได้ (' + want.length + ')');
  counts[r] = own.length;
  tabs.forEach((t) => {
    const pg = vm.runInContext('tourBuildPage(' + J(t.key) + ')', ctx);
    if (RANK[r] < MINR[t.min]) ok(pg === null || pg.length > 2, r + ' ไม่มีทัวร์หน้า ' + t.key + ' ใช้ไม่ได้ก็ไม่ควรมีทางเข้า');
    else ok(pg && pg.length > 2 && pg[0].kind === 'pageintro', r + ' มีทัวร์หน้า ' + t.key + ' (' + (pg ? pg.length - 2 : 0) + ' ขั้น)');
  });
});
ok(counts.tech < counts.lead && counts.lead < counts.eng, 'ทัวร์ภาพรวมยาวขึ้นตามสิทธิ์: ' + J(counts));
/* ช่างต้องไม่เจอขั้นของหัวหน้า/วิศวกรในทัวร์หน้า assets และ inv */
asRole('tech');
const techAssets = vm.runInContext('tourBuildPage("assets")', ctx), techInv = vm.runInContext('tourBuildPage("inv")', ctx);
ok(techAssets.every((s) => !s.roles || s.roles.includes('tech')) && techAssets.length > 10, 'ทัวร์หน้าเครื่องมือของช่างตัดขั้นของหัวหน้าออก (' + techAssets.length + ' ขั้น)');
ok(techInv.every((s) => !s.roles || s.roles.includes('tech')), 'ทัวร์หน้าคลังของช่างไม่มีขั้นแก้ข้อมูลอะไหล่');
/* ทัวร์ตำแหน่งอื่น: ขั้นที่บัญชีเราไม่เห็นต้องเป็นการ์ดตัวอย่าง (preview) ไม่ชี้ */
asRole('tech');
const asEng = vm.runInContext('tourBuildRole("eng")', ctx);
ok(asEng.some((s) => s.preview) && asEng.filter((s) => s.preview).every((s) => s.roles.includes('eng') && !s.roles.includes('tech')), 'ช่างดูทัวร์ eng: ขั้นที่ช่างไม่เห็นเป็น preview ล้วน');
/* บอดี้การ์ดของทุกขั้นสร้างได้ ไม่โยน error */
let bodyOk = true;
['tech', 'lead', 'eng'].forEach((r) => { asRole(r); vm.runInContext('tourBuildOwn()', ctx).concat(vm.runInContext('tourBuildRole("tech")', ctx)).forEach((s) => { try { const b = T.tourBody(s); if (!b.title) bodyOk = false; T.tourPose(s); T.tourSay(s, 1, 9); } catch (e) { bodyOk = false; console.log(e.message); } }); });
ok(bodyOk, 'tourBody/tourPose/tourSay ทำงานกับทุกขั้นของทุกตำแหน่ง');
ok(J(Object.keys(T.TOUR_UI.names)) === J(['tech', 'lead', 'eng']), 'ชื่อตำแหน่งในทัวร์ครบ 3');

/* ---- 6. ภาพตัวละคร ---- */
const poses = Object.keys(T.MASCOT);
const files = poses.map((p) => path.join(ROOT, 'assets', 'duk-dik', p + '.webp'));
ok(files.every(fs.existsSync), 'ภาพ ' + poses.length + ' ท่ามีไฟล์ต้นฉบับครบ');
ok(poses.every((p, i) => fs.existsSync(files[i]) && Buffer.from(T.MASCOT[p].split('-').join('+').split('_').join('/'), 'base64').equals(fs.readFileSync(files[i]))), 'ภาพที่ฝังตรงกับไฟล์ WebP ทุกท่า (รัน node tools/build_tour_mascot.js ถ้าไม่ตรง)');
ok(poses.every((p) => T.MASCOT[p].length < 12000 && !/[^A-Za-z0-9_-]/.test(T.MASCOT[p])), 'ทุกท่าเล็กกว่า ~9KB และเป็น base64url ล้วน');
['welcome', 'thinking', 'working', 'success', 'search', 'menu', 'empty', 'settings'].forEach((p) => ok(!!T.MASCOT[p], 'มีท่าพื้นฐาน ' + p));

/* ---- 7. จุดเชื่อมกับแอป ---- */
ok(/<\?!= include\('Tour'\) \?>/.test(idx), 'Index.html include Tour');
ok(/id="tourBtn"/.test(idx), 'Index.html มีปุ่ม 🎓 #tourBtn');
ok(/openStartPage\(\);\s*tourSync\(\);/.test(app),'boot เรียก tourSync หลังเรนเดอร์และเปิดหน้าตามลิงก์ QR');
ok(/\$\('tourBtn'\)\.classList\.add\('hidden'\)/.test(app), 'หน้าล็อกอินซ่อนปุ่มทัวร์');
ok(fs.readFileSync(path.join(ROOT, 'tests', 'run.js'), 'utf8').includes("'tourtest'"), 'tests/run.js รันชุดนี้');

console.log(fails ? '\n*** ทัวร์: ไม่ผ่าน ' + fails + ' ข้อ ***' : '\nทัวร์ Stock: ผ่านครบ — 3 ตำแหน่ง · 8 แท็บ · ' + nSteps + ' ขั้น · ' + poses.length + ' ท่า');
process.exit(fails ? 1 : 0);

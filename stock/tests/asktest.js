/*! Free CMMS for poor engineers — https://github.com/twnote05/Free-CMMS-For-poor-Engineer
 *  Required Notice: Copyright 2026 IE จอมขี้เกียจ
 *  PolyForm Noncommercial 1.0.0 — ห้ามใช้เชิงพาณิชย์ · ดู LICENSE.md
 */
/**
 * ถามดุ๊กดิ๊ก (TOUR_ASK ใน src/Tour.html) — พิมพ์ว่าอยากทำอะไรแล้วต้องได้งานที่ถูก · ทุกขั้นที่อ้างต้องมีจริงและไม่กำกวม
 * · ตำแหน่งต่ำกว่าที่งานต้องการต้องถูกบอกว่าให้ใครทำ ไม่ถูกพาไปชี้ปุ่มที่ไม่เห็น · ค้นในเครื่องล้วน ไม่มีการเรียกออกเครือข่าย
 */
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '..');
let fails = 0;
const ok = (c, m) => { console.log((c ? '✓ ' : '✗ ') + m); if (!c) fails++; };

const html = fs.readFileSync(path.join(ROOT, 'src/Tour.html'), 'utf8');
const js = html.slice(html.indexOf('<script>') + 8, html.lastIndexOf('</script>'));
const RANK = { tech: 1, lead: 2, eng: 3 }, MIN = { TECH: 1, LEAD: 2, ENG: 3 };
let role = 'tech';
const net = [];
const ctx = vm.createContext({
  document: { addEventListener() {}, querySelector() { return null; } },
  window: { addEventListener() {}, matchMedia() { return { matches: false }; } },
  S: { tab: 'issue' }, esc: (s) => String(s), localStorage: { getItem() { return null; }, setItem() {} },
  ME: { email: 'a@b.c', name: 'A' }, can: (n) => RANK[role] >= MIN[n], setTimeout, requestAnimationFrame: (f) => f(), Intl,
  fetch() { net.push('fetch'); }, XMLHttpRequest: function () { net.push('xhr'); }
});
vm.runInContext(js + '\n;this.T = { TOUR_ASK, TOUR_ASK_HINT, TOUR_PAGES, TOUR_TABS, tourAskFind, tourAskResolve, tourAskPlan, tourAskUsable, tourBody, tourPose, tourSay, tourNorm };', ctx);
const T = ctx.T;
const asRole = (r) => { role = r; };

/* ---- 1. ข้อมูลงาน ---- */
ok(T.TOUR_ASK.length >= 40, 'มีงานที่เตรียมไว้ ' + T.TOUR_ASK.length + ' งาน');
const bad = [];
T.TOUR_ASK.forEach((g, i) => {
  const w = '#' + (i + 1) + ' ' + g.q;
  if (!RANK[g.min]) bad.push(w + ' min แปลก');
  if (!g.k.length || g.k.some((k) => typeof k !== 'string' || T.tourNorm(k).length < 2)) bad.push(w + ' คำค้นว่าง/สั้นเกิน');
  if (g.q.length > 48) bad.push(w + ' ชื่องานยาวเกิน 48');
  if (/["]|\/\/|\/\*|[—–]/.test(g.q + g.k.join(''))) bad.push(w + ' มีอักขระต้องห้าม');
  if (g.s.length < 1 || g.s.length > 8) bad.push(w + ' จำนวนขั้น ' + g.s.length);
  if (new Set(g.s).size !== g.s.length) bad.push(w + ' ขั้นซ้ำ');
  g.s.forEach((ref) => {
    const c = ref.indexOf(':'), tab = ref.slice(0, c), title = ref.slice(c + 1), pg = T.TOUR_PAGES[tab];
    const n = pg ? pg.steps.filter((x) => x.th[0] === title).length : 0;
    if (n !== 1) bad.push(w + ' อ้างขั้น "' + ref + '" พบ ' + n + ' (ต้องพบ 1 ขั้นพอดี)');
  });
});
ok(bad.length === 0, 'ทุกงานอ้างขั้นที่มีจริงและไม่กำกวม' + (bad.length ? ':\n    ' + bad.join('\n    ') : ''));
const qs = T.TOUR_ASK.map((g) => g.q);
ok(new Set(qs).size === qs.length, 'ชื่องานไม่ซ้ำกัน');

/* ---- 2. สิทธิ์: ตำแหน่งต่ำกว่า min ต้องถูกบอก ไม่ถูกพาไปชี้ ---- */
let roleBad = [];
T.TOUR_ASK.forEach((g) => {
  ['tech', 'lead', 'eng'].forEach((r) => {
    asRole(r);
    const steps = T.tourAskResolve(g);
    if (RANK[r] >= RANK[g.min]) {
      if (!steps.length) roleBad.push(g.q + ' (' + r + ') ไม่เหลือขั้นเลย');
      if (T.tourAskUsable(g) !== true) roleBad.push(g.q + ' (' + r + ') ควรใช้ได้');
    } else if (T.tourAskUsable(g) !== false) roleBad.push(g.q + ' (' + r + ') ควรถูกกัน');
  });
  /* ขั้นแรกที่ตำแหน่ง min เห็นต้องเป็นขั้นที่ min เห็นจริง (ไม่ขึ้นต้นด้วยขั้นของระดับสูงกว่า) */
  asRole(g.min);
  const rs = T.tourAskResolve(g);
  if (rs.length < 1) roleBad.push(g.q + ' ที่ระดับ ' + g.min + ' เหลือขั้นน้อยเกินไป (' + rs.length + ')');
});
ok(roleBad.length === 0, 'สิทธิ์ของทุกงานถูก: ระดับ min ใช้ได้ ต่ำกว่าถูกกัน' + (roleBad.length ? ':\n    ' + roleBad.slice(0, 15).join('\n    ') : ''));

/* ---- 3. พิมพ์แล้วได้งานที่ถูก ---- */
const cases = [
  ['tech', 'อยากเบิกอะไหล่', 'เบิกอะไหล่ออกจากคลัง'], ['tech', 'เบิกของ', 'เบิกอะไหล่ออกจากคลัง'], ['tech', 'ซ่อมเครื่อง ต้องเอาของ', 'เบิกอะไหล่ออกจากคลัง'],
  ['tech', 'ใบมีดใกล้หมดอายุ', 'ดูอายุใบมีดว่าใกล้ครบเปลี่ยนไหม'], ['tech', 'ลับมีด', 'ส่งใบมีดไปลับคม และรับคืน'],
  ['tech', 'ยืมไขควง', 'ยืมเครื่องมือ'], ['tech', 'ใครยืมค้อนอยู่', 'คืนเครื่องมือ หรือดูว่าใครยืมอยู่'],
  ['tech', 'ของจะหมดต้องสั่งอะไร', 'ดูของใกล้หมดหรือถึงจุดสั่งซื้อ'], ['tech', 'กล้องไม่ขึ้น', 'กล้องเปิดไม่ได้ตอนเบิก'],
  ['tech', 'เปลี่ยนหลอดยูวี', 'เปลี่ยนหรือดูหลอด UV'], ['tech', 'เบิกผิดทำไง', 'เบิกผิด ต้องแก้ยังไง'],
  ['lead', 'รับของเข้า', 'รับของเข้าคลัง'], ['lead', 'นับสต็อก', 'นับสต๊อก ปรับยอดให้ตรง'], ['lead', 'นับสต๊อก', 'นับสต๊อก ปรับยอดให้ตรง'],
  ['lead', 'ออกใบสั่งซื้อ', 'สร้างใบสั่งซื้อ (PO)'], ['lead', 'คืนอะไหล่', 'คืนอะไหล่เข้าคลัง'], ['lead', 'ปริ้นแท็ก', 'พิมพ์แท็กหรือสติกเกอร์ติดช่องเก็บ'],
  ['lead', 'เปลี่ยนชื่ออะไหล่', 'แก้ชื่อหรือข้อมูลอะไหล่ และดูประวัติการแก้'], ['lead', 'ตัดของเสีย', 'ตัดจำหน่ายของเสียหรือสูญหาย'],
  ['eng', 'ลืม pin', 'ลืม PIN หรือรีเซ็ต PIN'], ['eng', 'เพิ่มผู้ใช้ใหม่', 'เพิ่มผู้ใช้ใหม่ ให้สิทธิ์'], ['eng', 'ซิงก์ชีตเดิม', 'ซิงก์ข้อมูลจากชีตเดิม'],
  ['eng', 'ใครแก้อะไร', 'ดูประวัติว่าใครแก้อะไรในระบบ'], ['eng', 'ตั้งค่าอีเมล', 'ตั้งอีเมลแจ้งเตือนอัตโนมัติ']
];
const miss = [];
cases.forEach(([r, q, want]) => {
  asRole(r);
  const f = T.tourAskFind(q);
  if (!f.length || f[0].q !== want) miss.push(r + ' "' + q + '" → ' + (f[0] ? f[0].q : '(ไม่เจอ)') + ' แต่ควรเป็น ' + want);
});
ok(miss.length === 0, 'ตัวอย่างคำถาม ' + cases.length + ' ข้อ ได้งานอันดับแรกถูก' + (miss.length ? ':\n    ' + miss.join('\n    ') : ''));

/* พิมพ์ต่างวรรณยุกต์/เว้นวรรค/ตัวพิมพ์ก็ยังเจอ */
asRole('lead');
ok(['นับสต็อก', 'นับ สต๊อก', 'นับสตอก', 'นับสต๊อก ', 'นับ  สต็อก'].every((q) => T.tourAskFind(q)[0] && T.tourAskFind(q)[0].q.indexOf('นับสต๊อก') === 0), 'พิมพ์ สต็อก/สต๊อก/สตอก/เว้นวรรค ได้ผลเหมือนกัน');
asRole('eng');
ok(['PIN', 'pin', 'ลืม PIN', 'ลืมพิน'].every((q) => T.tourAskFind(q).some((x) => x.q.indexOf('PIN') >= 0)), 'พิมพ์ pin ตัวเล็ก/ใหญ่ ได้ผล');

/* ---- 4. ตำแหน่งต่ำกว่า: บอกว่าต้องให้ใครทำ ไม่พาไปชี้ ---- */
asRole('tech');
const f1 = T.tourAskFind('รับของเข้า');
ok(f1[0] && f1[0].ok === false && f1[0].g.min === 'lead', 'ช่างถามรับของเข้า: ได้งานแต่ติดธง ok=false (ให้บอกว่าต้องหัวหน้าช่าง)');
const f2 = T.tourAskFind('ลืม pin');
ok(f2[0] && f2[0].ok === false && f2[0].g.min === 'eng', 'ช่างถามลืม PIN: ติดธง ต้องวิศวกร/ผู้ดูแล');

/* ---- 5. ค้นไม่เจอ / ข้อความแปลก ---- */
asRole('tech');
ok(T.tourAskFind('').length === 0 && T.tourAskFind(' ').length === 0 && T.tourAskFind('ก').length === 0, 'ข้อความว่าง/สั้นไป = ไม่มีผล');
ok(T.tourAskFind('xyzqq').length === 0 && T.tourAskFind('สมุดโทรศัพท์').length === 0, 'พิมพ์เรื่องที่ระบบไม่มี = ไม่มีผล (ไม่เดามั่ว)');
const weird = ['<script>alert(1)</script>', '"; DROP TABLE', '😀😀', 'a'.repeat(300), '\u0000'];
ok(weird.every((q) => { try { return Array.isArray(T.tourAskFind(q)); } catch (e) { return false; } }), 'อักขระแปลก/ยาวมาก ไม่ทำให้พัง');
/* ค้นสำรอง: ไม่ตรงงานที่เตรียมไว้ แต่ตรงข้อความของขั้นไหนสักขั้น */
const fb = T.tourAskFind('ปุ่มสีแดง');
ok(fb.length > 0 && fb.every((x) => x.ok && !x.g), 'ค้นสำรองจากข้อความทุกขั้น ได้เป็นรายขั้น (ไม่ผูกงาน)');
asRole('tech');
const fbTech = T.tourAskFind('ตั้งค่าอะไหล่').filter((x) => x.step);
ok(fbTech.every((x) => !x.step.roles || x.step.roles.includes('tech')), 'ค้นสำรองของช่างไม่โผล่ขั้นที่ช่างไม่เห็น');

/* ---- 6. แผนที่จะเล่น ---- */
const plan = T.tourAskPlan(T.tourAskFind('เบิกของ')[0]);
ok(plan[0].kind === 'askintro' && plan[plan.length - 1].kind === 'end' && plan[plan.length - 1].mode === 'ask', 'แผนเริ่มด้วยการ์ดบอกลำดับ จบด้วยการ์ดจบ');
ok(plan.slice(1, -1).every((s) => s.go === s.tab && s.sel), 'ทุกขั้นในแผนสั่งเปิดหน้าของมันก่อน (go) และมี sel');
ok(plan[0].list.length === plan.length - 2 && plan[0].list.every((x) => typeof x === 'string'), 'การ์ดแรกแสดงรายการขั้นครบเท่าที่จะพาไป');
let bodyOk = true;
plan.forEach((s) => { const b = T.tourBody(s); if (!b.title || !b.text) bodyOk = false; T.tourPose(s); T.tourSay(s, 1, plan.length); });
ok(bodyOk, 'การ์ดทุกใบของแผน (บทนำ/ขั้น/จบ) สร้างข้อความได้');
const single = T.tourAskPlan(T.tourAskFind('ปุ่มสีแดง')[0]);
ok(single.length === 3 && single[0].list.length === 1, 'ผลค้นสำรอง = บทนำ + 1 ขั้น + จบ');

/* ---- 7. ความเป็นส่วนตัว + จุดเชื่อม ---- */
const block = js.slice(js.indexOf('const TOUR_ASK = ['), js.indexOf('document.addEventListener("input"'));
ok(!/fetch\(|XMLHttpRequest|google\.script|sendBeacon|api\(/.test(block) && net.length === 0, 'ส่วนถามดุ๊กดิ๊กค้นในเครื่องล้วน ไม่เรียกเครือข่าย/เซิร์ฟเวอร์');
ok(!/\/\//.test(block.replace(/\/\*[\s\S]*?\*\//g, '')), 'ไม่มีสแลชสองตัวในโค้ดส่วนนี้ (HtmlService)');
ok(/data-tour="ask"/.test(js) && /a === "ask"/.test(js) && /a === "ask-go"/.test(js) && /a === "ask-try"/.test(js) && /a === "ask-close"/.test(js), 'เมนู 🎓 มีปุ่มถามดุ๊กดิ๊กและตัวจัดการคลิกครบ');
ok(/esc\(it\.q\)/.test(js) && !/innerHTML\s*=\s*[^;]*\bq\b\s*[+;]/.test(block.replace(/esc\(q\)/g, '')), 'คำที่ผู้ใช้พิมพ์ไม่ถูกใส่ลง HTML ตรง ๆ');

console.log(fails ? '\n*** ถามดุ๊กดิ๊ก: ไม่ผ่าน ' + fails + ' ข้อ ***' : '\nถามดุ๊กดิ๊ก: ผ่านครบ — ' + T.TOUR_ASK.length + ' งาน · ' + cases.length + ' ตัวอย่างคำถาม');
process.exit(fails ? 1 : 0);

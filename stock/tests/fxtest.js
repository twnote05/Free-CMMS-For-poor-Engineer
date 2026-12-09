/*! Free CMMS for poor engineers — https://github.com/twnote05/Free-CMMS-For-poor-Engineer
 *  Required Notice: Copyright 2026 IE จอมขี้เกียจ
 *  PolyForm Noncommercial 1.0.0 — ห้ามใช้เชิงพาณิชย์ · ดู LICENSE.md
 */
// ลูกเล่น GSAP ของหน้าเว็บ — ตัดโค้ดจริงจาก App.js.html มารันกับ gsap จำลอง
//   1) ไม่มี gsap (โหลดไม่ได้/ยังไม่โหลด) หรือเปิด reduce-motion = ไม่เรียกอะไร ไม่ error · แอปทำงานปกติ
//   2) เล่นเฉพาะตอนเปลี่ยนหน้า ไม่เล่นทุกครั้งที่วาดใหม่ (พิมพ์ค้นหา/สแกนแล้วจอไม่กะพริบ)
//   3) ทุก tween มี clearProps (ไม่มีสไตล์ inline ค้าง) · ไล่การ์ดไม่เกิน 24 ใบ · #view ไม่ใช้ transform (กัน fixed ข้างในเพี้ยน)
//   4) ตัวโหลด: ล็อกเวอร์ชันบน cdnjs · โหลดครั้งเดียว · ไม่อยู่ใน Index.html (ไม่ถ่วงตอนเปิดแอป) · โหลดพังไม่ throw
const fs = require('fs'), vm = require('vm'), path = require('path');
const dir = path.join(path.dirname(__dirname), 'src');
const app = fs.readFileSync(dir + '/App.js.html', 'utf8');
const index = fs.readFileSync(dir + '/Index.html', 'utf8');
const a = app.indexOf('const GSAP_URL'), b = app.indexOf('function openModal(');
if (a < 0 || b < a) { console.log('✗ หาบล็อก FX ใน App.js.html ไม่เจอ'); process.exit(1); }
const block = app.slice(a, b);

let fails = 0;
const ok = (c, m) => { console.log((c ? '✓ ' : '✗ ') + m); if (!c) fails++; };

const calls = [], appended = [];
let reduced = false, cardCount = 40, countEls = [];
const els = { view: { id: 'view' }, modal: {}, 'modal-card': { id: 'modal-card' } };
const ctx = {
  window: { matchMedia: q => ({ matches: reduced && /reduce/.test(q) }) },
  document: {
    createElement: () => ({}),
    querySelector: () => ({ id: 'tick' }),
    head: { appendChild: s => appended.push(s) },
    querySelectorAll: sel => /data-count/.test(sel) ? countEls : Array.from({ length: /part-grid/.test(sel) ? cardCount : 1 }, (_, i) => ({ sel, i }))
  },
  $: id => els[id] || null,
  S: { tab: 'issue' },
  money: n => '฿' + (Number(n) || 0).toFixed(2),
  setTimeout: fn => { fn(); return 1; },
  Array
};
ctx.window.gsap = null;
vm.createContext(ctx);
vm.runInContext(block + '\nthis.F = { FX, GSAP_URL, fxOn, fxLoad, fxEnter, fxPop, fxModal, fxCount, fxTick };', ctx);
const F = ctx.F;
const gsapMock = {
  fromTo: (t, f, to) => { calls.push(['fromTo', t, f, to]); },
  from: (t, v) => { calls.push(['from', t, v]); },
  to: (t, v) => { calls.push(['to', t, v]); },
  set: () => {}
};
const withGsap = on => { ctx.window.gsap = on ? gsapMock : null; ctx.gsap = on ? gsapMock : undefined; };

// ---- 1) ไม่มี gsap / reduce-motion ----
withGsap(false); calls.length = 0;
let err = null; try { F.fxEnter(); F.fxPop('.flash'); F.fxModal(); } catch (e) { err = e; }
ok(!err && calls.length === 0, 'ไม่มี gsap → ฟังก์ชันทั้งหมดเงียบ ไม่ error');
withGsap(true); reduced = true; calls.length = 0;
F.fxEnter(); F.fxPop('.flash'); F.fxModal();
ok(calls.length === 0 && F.fxOn() === false, 'ผู้ใช้เปิด reduce-motion → ไม่มีการเคลื่อนไหวเลย');
reduced = false;

// ---- 2) เล่นเฉพาะตอนเปลี่ยนหน้า ----
calls.length = 0; F.FX.tab = ''; ctx.S.tab = 'issue';
ok(F.fxEnter(true) === undefined && calls.some(c => c[0] === 'fromTo' && c[1] === els.view), 'เปลี่ยนหน้า (entering) → จาง #view เข้า');
calls.length = 0;
F.fxEnter(false);
ok(calls.length === 0, 'วาดใหม่หน้าเดิม (พิมพ์ค้นหา/สแกน) → ไม่เล่นอะไร จอไม่กะพริบ');

// ---- 3) ความปลอดภัยของสไตล์ ----
calls.length = 0; F.fxEnter(true);
const viewTween = calls.find(c => c[1] === els.view);
ok(viewTween && viewTween[2].opacity === 0 && viewTween[3].opacity === 1 && !('y' in viewTween[2]) && !('scale' in viewTween[2]), '#view จางอย่างเดียว ไม่ใช้ transform (transform บน #view ทำให้ตะกร้า fixed เพี้ยนระหว่างเล่น)');
const cardTween = calls.find(c => c[0] === 'from');
ok(cardTween && Array.isArray(cardTween[1]) && cardTween[1].length === 24, 'การ์ดอะไหล่ไล่เข้าไม่เกิน 24 ใบ (คลัง 700+ รายการ เครื่องช้าไม่สะดุด) — ได้ ' + (cardTween && cardTween[1].length));
cardCount = 5; calls.length = 0; F.fxEnter(true);
ok(calls.find(c => c[0] === 'from')[1].length === 5, 'การ์ดน้อยกว่า 24 → ไล่เท่าที่มี');
cardCount = 0; calls.length = 0; F.fxEnter(true);
ok(!calls.some(c => c[0] === 'from'), 'ไม่มีการ์ด (หน้าอื่น) → ไม่เรียก from กับรายการว่าง');
F.fxPop('#cart-lines .flash'); F.fxModal();
const tweens = calls.map(c => c[c.length - 1]);
ok(calls.length >= 3 && tweens.every(t => t && typeof t.clearProps === 'string' && t.clearProps.length), 'ทุก tween มี clearProps (ไม่มีสไตล์ inline ค้างหลังเล่นจบ)');
ok(tweens.every(t => t.duration <= 0.4), 'ทุก tween ไม่เกิน 0.4 วินาที (เครื่องมือหน้างาน ไม่ใช่หน้าโชว์)');

// ---- 4) ตัวโหลด ----
ok(/^https:\/\/cdnjs\.cloudflare\.com\/ajax\/libs\/gsap\/3\.\d+\.\d+\/gsap\.min\.js$/.test(F.GSAP_URL), 'โหลดจาก cdnjs ล็อกเวอร์ชันเต็ม: ' + F.GSAP_URL);
ok(!/gsap/i.test(index), 'Index.html ไม่มี gsap (ไม่ถ่วงตอนเปิดแอป)');
withGsap(false); appended.length = 0; F.FX.asked = false;
F.fxLoad(); F.fxLoad(); F.fxLoad();
ok(appended.length === 1 && appended[0].src === F.GSAP_URL && appended[0].async === true, 'fxLoad เรียกกี่ครั้งก็ใส่ <script> ครั้งเดียว แบบ async');
err = null; try { appended[0].onerror(); } catch (e) { err = e; }
ok(!err, 'โหลดไม่ได้ (เน็ตหลุด) → ไม่ throw แอปใช้ต่อได้');
withGsap(true); appended.length = 0; F.FX.asked = false; F.fxLoad();
ok(appended.length === 0, 'มี gsap อยู่แล้ว → ไม่โหลดซ้ำ');

// ---- 5) ตัวเลขรายงานนับขึ้น (A1) ----
const mkCount = (key, val, txt) => ({ textContent: txt, _a: { 'data-count': String(val), 'data-key': key }, getAttribute(n) { return this._a[n]; } });
withGsap(true); F.FX.nums = {}; calls.length = 0;
let c1 = mkCount('เบิกออก', 1250.5, '฿1250.50');
countEls = [c1]; F.fxCount('#report [data-count]');
let cnt = calls.find(c => c[0] === 'to');
ok(cnt && cnt[2].v === 1250.5 && cnt[2].duration <= 0.4, 'ครั้งแรก: นับขึ้นจาก 0 ถึงค่าจริง ใน ≤ 0.4 วิ');
cnt[2].onUpdate && cnt[2].onUpdate();
ok(typeof cnt[2].onComplete === 'function', 'มี onComplete คืนข้อความเดิม');
c1.textContent = 'ค้าง'; cnt[2].onComplete();
ok(c1.textContent === '฿1250.50', 'จบแล้วข้อความเท่ากับที่ระบบวาดไว้เป๊ะ (ทศนิยม/สกุลเงินไม่เพี้ยน)');
calls.length = 0; F.fxCount('#report [data-count]');
ok(calls.length === 0, 'ค่าเดิม (ดูรายงานซ้ำ/กลับมาหน้าเดิม) → ไม่เล่นซ้ำ');
c1 = mkCount('เบิกออก', 1400, '฿1400.00'); countEls = [c1]; calls.length = 0; F.fxCount('#report [data-count]');
ok(calls.find(c => c[0] === 'to')[2].v === 1400, 'ค่าเปลี่ยน → นับต่อจากค่าก่อนหน้า');
withGsap(false); calls.length = 0; F.FX.nums = {};
err = null; try { F.fxCount('#report [data-count]'); F.fxTick(); } catch (e) { err = e; }
ok(!err && calls.length === 0, 'ไม่มี gsap → fxCount/fxTick เงียบ และข้อความที่วาดไว้ไม่ถูกแตะ');
reduced = true; withGsap(true); countEls = [mkCount('x', 5, '฿5.00')]; calls.length = 0; F.FX.nums = {};
F.fxCount('#report [data-count]'); F.fxTick();
ok(calls.length === 0, 'reduce-motion → ไม่เล่น');
reduced = false;
countEls = [mkCount('bad', 'abc', '?')]; calls.length = 0; F.FX.nums = {}; withGsap(true);
F.fxCount('#report [data-count]');
ok(calls.length === 0, 'data-count ไม่ใช่ตัวเลข → ข้าม ไม่ทำให้เป็น NaN');

// ---- 6) ติ๊กถูกวาดเส้น (A2) ----
withGsap(true); calls.length = 0; F.fxTick();
const tk = calls.find(c => c[0] === 'fromTo');
ok(tk && tk[2].strokeDashoffset === 1 && tk[3].strokeDashoffset === 0 && tk[3].duration <= 0.4 && /strokeDashoffset/.test(tk[3].clearProps), 'ติ๊ก: เส้นวาดจาก offset 1 → 0 ใน ≤ 0.4 วิ มี clearProps');

// ---- โครงโค้ด ----
ok(/const entering = S\.tab !== FX\.tab;\s*FX\.tab = S\.tab;/.test(app) && /fxEnter\(entering\)/.test(app), 'render(): เล่นเฉพาะเมื่อ S.tab เปลี่ยนจากครั้งก่อน');
ok(/function openModal\([^)]*\) \{[\s\S]{0,400}fxModal\(\)/.test(app), 'openModal เรียก fxModal');
ok(/slipDone[\s\S]{0,3000}fxTick\(\)/.test(app) && /class="tick"/.test(app) && /pathLength="1"/.test(app), 'ใบเบิกสำเร็จ: ติ๊ก SVG (pathLength=1 มีเส้นเต็มอยู่แล้ว ไม่มี gsap ก็เห็น) แล้วสั่งวาดเส้น');
const adm = fs.readFileSync(dir + '/Admin.js.html', 'utf8');
ok(/data-count="\$\{/.test(adm) && /fxCount\('#report \[data-count\]'\)/.test(adm), 'หน้ารายงาน: ใส่ data-count ที่ป้ายตัวเลข และสั่ง fxCount หลังวาด');
ok(/fxPop\('#cart-lines \.flash'\);\s*S\.flash = null;/.test(app), 'ตะกร้า: เด้งบรรทัดที่เพิ่งเพิ่ม ก่อนล้าง S.flash');
ok(/fxLoad\(\)/.test(app.slice(app.indexOf('function render()'), app.indexOf('function render()') + 1500)), 'render() สั่งโหลด gsap แบบเลื่อนเวลา (หลังหน้าแรกขึ้นแล้ว)');

console.log(fails ? `\n*** ไม่ผ่าน ${fails} จุด ***` : '\nผ่านครบ');
process.exit(fails ? 1 : 0);

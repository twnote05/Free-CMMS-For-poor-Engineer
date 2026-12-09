/*! Free CMMS for poor engineers — https://github.com/twnote05/Free-CMMS-For-poor-Engineer
 *  Required Notice: Copyright 2026 IE จอมขี้เกียจ
 *  PolyForm Noncommercial 1.0.0 — ห้ามใช้เชิงพาณิชย์ · ดู LICENSE.md
 */
// หมวกตลกในกล้องถ่ายรูปผู้เบิก — ตัดโค้ดจริงจาก App.js.html มารันกับ canvas จำลอง
//   1) วางหมวก: ฐานหมวกไม่ต่ำกว่าขอบบนของกรอบหน้า (ไม่บังหน้าที่ตรวจเจอ) · ไม่ล้นขอบบนรูป · หน้าชิดขอบบนจนไม่มีที่ = ไม่วาด
//   2) ตรวจหน้าไม่ได้ = หมวกเล็กกลางขอบบน (ไม่เกิน 22% ของความสูงรูป)
//   3) ทั้ง 5 แบบ วาดได้ ไม่ล้ำต่ำกว่าฐาน · ถ่ายรูป: หมวกติดไปในรูปก่อนแถบชื่อ/เวลา (แถบไม่ถูกบัง)
//   4) สุ่มตอนเปิดกล้อง · 🎲 เปลี่ยนแบบ · ปิด/เปิดได้ · CAM_HAT=0 ปิดทั้งระบบ · ตรวจหน้าพังไม่ทำให้ถ่ายไม่ได้
const fs = require('fs'), vm = require('vm'), path = require('path');
const src = fs.readFileSync(path.join(path.dirname(__dirname), 'src', 'App.js.html'), 'utf8');
const a = src.indexOf('const CAM = {'), b = src.indexOf('function camTestClose()');
if (a < 0 || b < 0) { console.log('✗ หาบล็อกกล้องใน App.js.html ไม่เจอ'); process.exit(1); }
const block = src.slice(a, src.indexOf('\n', b));       /* camTestClose เป็นบรรทัดเดียว */

let fails = 0;
const ok = (c, m) => { console.log((c ? '✓ ' : '✗ ') + m); if (!c) fails++; };

const log = [];                      // [ชื่อคำสั่ง, ...อาร์กิวเมนต์] ของ canvas ทุกตัวที่สร้าง
const g2d = new Proxy({}, { get: (t, k) => (...args) => { log.push([k, ...args]); }, set: () => true });
const els = {};
const ctx = {
  CFG: { ISSUE_PHOTO: '1', CAM_HAT: '1' },
  ME: { name: 'สมชาย', role: 'TECH' }, S: { target: {} },
  $: id => els[id] || null,
  esc: x => String(x), can: () => false, api: async () => ({}), openModal() {}, closeModal() {},
  Promise, Math: Object.assign(Object.create(Math), { random: () => ctx._rand }), String, Number, Date, Array, Object,
  _rand: 0, timers: [],
  setInterval: fn => { ctx.timers.push(fn); return ctx.timers.length; }, clearInterval: id => { ctx.timers[id - 1] = null; },
  navigator: { mediaDevices: { getUserMedia: async () => ({ getTracks: () => [{ stop() {} }] }) } },
  document: { createElement: () => ({ width: 0, height: 0, getContext: () => g2d, toDataURL: () => 'data:image/jpeg;base64,AAAA' }) }
};
vm.createContext(ctx);
vm.runInContext(block + '\nthis.H = { CAM, HATS, hatPlace, hatView, hatDraw, camSnap, camStart, camStop, camTick, camHatNext, camHatToggle };', ctx);
const H = ctx.H;
const near = (x, y) => Math.abs(x - y) < 1e-6;

(async () => {
  // ---- 1) วางหมวกตามกรอบหน้า ----
  const W = 800, Ht = 450;
  let p = H.hatPlace({ x: 300, y: 150, width: 100, height: 130 }, W, Ht);
  ok(p && near(p.cx, 350) && near(p.w, 120) && p.base <= 150, 'มีกรอบหน้า: กลางหมวก=กลางหน้า · กว้าง 1.2 เท่าของหน้า · ฐานหมวกไม่ต่ำกว่าขอบบนหน้า (base=' + (p && p.base) + ')');
  ok(p && p.base - p.h >= 0, 'หมวกไม่ล้นขอบบนรูป');
  p = H.hatPlace({ x: 300, y: 60, width: 200, height: 220 }, W, Ht);
  ok(p && p.base - p.h >= 0 && p.base <= 60 && p.w < 240, 'หน้าสูงชิดบน หมวกใหญ่เกินที่ว่าง → ย่อให้พอดี ไม่ล้น ไม่ลงมาบังหน้า');
  ok(H.hatPlace({ x: 300, y: 8, width: 200, height: 220 }, W, Ht) === null, 'หน้าชิดขอบบนจนแทบไม่มีที่ → ไม่วางหมวก (ดีกว่าวางทับหน้า)');
  ok(H.hatPlace({ x: 10, y: 150, width: 0, height: 0 }, W, Ht) !== null && H.hatPlace({ x: NaN, y: 150, width: 100, height: 100 }, W, Ht) !== undefined, 'กรอบหน้าเพี้ยน (ขนาดศูนย์/NaN) ไม่ทำให้ throw');

  // ---- 2) ตรวจหน้าไม่ได้ ----
  p = H.hatPlace(null, W, Ht);
  ok(p && near(p.cx, W / 2) && p.base <= Ht * 0.22 && p.base - p.h >= 0, 'ไม่มีกรอบหน้า: หมวกเล็กกลางขอบบน ไม่เกิน 22% ของความสูง (base=' + (p && Math.round(p.base)) + ' ของ ' + Ht + ')');
  p = H.hatPlace(null, 450, 800);
  ok(p && p.base <= 800 * 0.22 && p.w <= 450 * 0.22 + 1e-6, 'รูปตั้ง: หมวกเล็กลงตามด้านกว้าง');

  // ---- แปลงพิกัด preview (cover + กลับซ้ายขวา) ----
  let v = H.hatView({ cx: 640, base: 100, w: 200 }, 1280, 720, 112, 84);
  const s = Math.max(112 / 1280, 84 / 720);
  ok(near(v.cx, 56) && near(v.w, 200 * s), 'จุดกลางภาพอยู่กลาง preview · ความกว้างคูณสเกล cover');
  v = H.hatView({ cx: 0, base: 100, w: 100 }, 1280, 720, 112, 84);
  ok(v.cx > 56, 'preview กลับซ้ายขวา: ขอบซ้ายของวิดีโอไปอยู่ฝั่งขวา');

  // ---- 3) วาดทั้ง 5 แบบ ----
  ok(H.HATS.length === 5, 'มี 5 แบบ');
  H.HATS.forEach((name, i) => {
    log.length = 0;
    const base = 200, w = 100, cx = 400;
    H.hatDraw(g2d, i, cx, base, w);
    let worst = -Infinity, minX = Infinity, maxX = -Infinity, shapes = 0;
    log.forEach(c => {
      if (c[0] === 'fillRect') { worst = Math.max(worst, c[2] + c[4]); minX = Math.min(minX, c[1]); maxX = Math.max(maxX, c[1] + c[3]); shapes++; }
      if (c[0] === 'moveTo' || c[0] === 'lineTo') { worst = Math.max(worst, c[2]); minX = Math.min(minX, c[1]); maxX = Math.max(maxX, c[1]); }
      if (c[0] === 'arc') { const up = c[4] >= Math.PI && c[5] <= 2 * Math.PI + 1e-9; worst = Math.max(worst, up ? c[2] : c[2] + c[3]); minX = Math.min(minX, c[1] - c[3]); maxX = Math.max(maxX, c[1] + c[3]); shapes++; }
      if (c[0] === 'fill') shapes++;
    });
    ok(shapes > 0 && worst <= base + 1e-6, 'หมวก ' + name + ': วาดได้ และไม่ล้ำต่ำกว่าฐาน (' + Math.round(worst) + ' ≤ ' + base + ')');
    ok(minX >= cx - w * 0.6 && maxX <= cx + w * 0.6, 'หมวก ' + name + ': กว้างไม่เกิน 1.2 เท่าของค่า w');
  });

  // ---- ถ่ายรูป: หมวกติดในรูป ก่อนแถบชื่อ/เวลา ----
  H.CAM.hat = 2; H.CAM.face = { x: 960, y: 300, width: 200, height: 260 };      /* พิกัดวิดีโอ 1920×1080 */
  log.length = 0;
  H.camSnap({ videoWidth: 1920, videoHeight: 1080 }, 'สมชาย · 2026-12-02 10:00:00');
  const iDraw = log.findIndex(c => c[0] === 'drawImage'), iHat = log.findIndex(c => c[0] === 'beginPath' || c[0] === 'arc'), iText = log.findIndex(c => c[0] === 'fillText');
  ok(iDraw >= 0 && iHat > iDraw && iText > iHat, 'ลำดับ: วาดภาพ → หมวก → แถบชื่อ/เวลา (แถบประทับไม่ถูกหมวกบัง)');
  const mx = log.filter(c => c[0] === 'moveTo' || c[0] === 'lineTo').map(c => c[2]);
  ok(mx.length && Math.max(...mx) <= 300 * (450 / 1080) + 1e-6, 'พิกัดหน้าถูกย่อตามขนาดรูปที่เก็บ (800×450) หมวกอยู่เหนือหน้า');
  H.CAM.hat = -1; log.length = 0;
  H.camSnap({ videoWidth: 1920, videoHeight: 1080 }, 'x');
  ok(!log.some(c => c[0] === 'beginPath' || c[0] === 'arc'), 'ปิดหมวก (hat = -1) → รูปไม่มีหมวก');

  // ---- 4) สุ่ม/สลับ/ปิด ----
  ctx._rand = 0.99; H.camStop(); await H.camStart();
  ok(H.CAM.hat === 4, 'เปิดกล้อง → สุ่มหมวกหนึ่งแบบ (random 0.99 → แบบสุดท้าย)');
  ctx.CFG.CAM_HAT = '0'; H.camStop(); await H.camStart();
  ok(H.CAM.hat === -1, 'CAM_HAT = 0 → ไม่มีหมวกเลย');
  ctx.CFG.CAM_HAT = '1'; H.camStop(); ctx._rand = 0; await H.camStart();
  const before = H.CAM.hat; H.camHatNext();
  ok(H.CAM.hat !== before && H.CAM.hat >= 0 && H.CAM.hat < 5, '🎲 สุ่มใหม่ → ได้แบบที่ไม่ซ้ำเดิม');
  H.camHatToggle(); ok(H.CAM.hat === -1, 'กดปิดหมวก → -1');
  H.camHatToggle(); ok(H.CAM.hat >= 0, 'กดอีกครั้ง → กลับมามีหมวก');

  // ---- ตัวตรวจหน้า ----
  els['cam-video'] = { videoWidth: 1280, videoHeight: 720, readyState: 4 };
  H.CAM.stream = { getTracks: () => [] };
  H.CAM.face = null;
  ctx.FaceDetector = function () { this.detect = async () => [{ boundingBox: { x: 500, y: 200, width: 150, height: 190 } }]; };
  await H.camTick();
  ok(H.CAM.face && H.CAM.face.x === 500 && H.CAM.face.height === 190, 'FaceDetector เจอหน้า → เก็บกรอบหน้าล่าสุด');
  ctx.FaceDetector = function () { this.detect = async () => []; };
  await H.camTick();
  ok(H.CAM.face === null, 'ไม่เจอหน้า → กรอบหน้าล้าง (ไม่ใช้กรอบเก่าค้าง)');
  ctx.FaceDetector = function () { this.detect = async () => { throw new Error('ไม่รองรับ'); }; };
  let thrown = null; try { await H.camTick(); await H.camTick(); } catch (e) { thrown = e; }
  ok(!thrown && H.CAM.face === null, 'ตัวตรวจหน้าพัง → ไม่ throw ถ่ายรูปได้ต่อ (ใช้หมวกกลางขอบบนแทน)');
  delete ctx.FaceDetector;
  ok(!(await H.camTick().then(() => false, () => true)), 'เบราว์เซอร์ไม่มี FaceDetector → ไม่ error');
  H.camStop(); ok(H.CAM.face === null, 'ปิดกล้อง → ล้างกรอบหน้า');

  // ---- โครงโค้ด ----
  ok(/id="cam-hat"/.test(src) && /camHatNext\(\)/.test(src) && /camHatToggle\(\)/.test(src), 'หน้าเบิกมี canvas ซ้อนวิดีโอ + ปุ่มสุ่ม/ปิดหมวก');
  const code = block.replace(/\/\*[\s\S]*?\*\//g, '');
  ok(!/\/\//.test(code), 'ไม่มี // ในบล็อกกล้อง (HtmlService ตัดผิดได้)');
  const code0 = fs.readFileSync(path.join(path.dirname(__dirname), 'src', 'Code.gs'), 'utf8');
  ok(/CAM_HAT:\s+'1'/.test(code0), 'Code.gs: ค่าตั้งต้น CAM_HAT = 1');

  console.log(fails ? `\n*** ไม่ผ่าน ${fails} จุด ***` : '\nผ่านครบ');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.log('✗ ' + (e && e.stack || e)); process.exit(1); });

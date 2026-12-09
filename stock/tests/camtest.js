/*! Free CMMS for poor engineers — https://github.com/twnote05/Free-CMMS-For-poor-Engineer
 *  Required Notice: Copyright 2026 IE จอมขี้เกียจ
 *  PolyForm Noncommercial 1.0.0 — ห้ามใช้เชิงพาณิชย์ · ดู LICENSE.md
 */
// กล้องถ่ายรูปผู้เบิก (ฝั่งหน้าเว็บ) — ตัดโค้ดจริงจาก App.js.html มารันกับกล้อง/canvas จำลอง
//   1) ย่อรูปด้านยาว ≤ 800px · ลดคุณภาพจนไฟล์ไม่เกินเพดาน · ประทับชื่อ+เวลา
//   2) ช่าง: กล้องใช้ไม่ได้/อัปไม่ผ่าน = เบิกไม่ได้ · หัวหน้า: ข้ามได้ต้องมีเหตุผล · ยกเลิกคือไม่เบิก
//   3) เน็ตหลุดลองซ้ำหนเดียว · ข้อมูลผิด (ไม่ใช่ JPEG/ใหญ่เกิน) ไม่ลองซ้ำ
//   4) ออกจากหน้าเบิก = ปิดกล้อง · ปิดหน้าต่างคำถามเฉย ๆ ไม่ทำให้ปุ่มเบิกค้าง
const fs = require('fs'), vm = require('vm');
const src = fs.readFileSync(require('path').join(require('path').dirname(__dirname), 'src', 'App.js.html'), 'utf8');
const a = src.indexOf('const CAM = {'), b = src.indexOf('function camTestClose()');
if (a < 0 || b < 0) { console.log('✗ หาบล็อกกล้องใน App.js.html ไม่เจอ'); process.exit(1); }
const block = src.slice(a, src.indexOf('\n}\n', b) + 3);

let fails = 0;
const ok = (c, m) => { console.log((c ? '✓ ' : '✗ ') + m); if (!c) fails++; };

// ---- สภาพแวดล้อมจำลอง ----
const calls = [], modals = [];
let ROLE = 'TECH', apiImpl = async () => ({ ok: true }), gum = null;
const els = {};
const el = id => (els[id] = els[id] || { innerHTML: '', className: '', value: '', classList: { toggle() {}, add() {}, remove() {} }, videoWidth: 1280, videoHeight: 720, readyState: 4, play: async () => {} });
const canvasLog = [];
const ctx = {
  CFG: { ISSUE_PHOTO: '1' },
  ME: { name: 'สมชาย', email: 'a@x', role: 'TECH' },
  S: { target: { requester: '' } },
  $: el,
  esc: x => String(x == null ? '' : x).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])),
  can: min => ({ TECH: 1, LEAD: 2 }[ROLE] || 0) >= ({ TECH: 1, LEAD: 2 }[min] || 0),
  api: (...a) => { calls.push(a); return apiImpl(...a); },
  openModal: (body, foot) => modals.push({ body, foot }),
  closeModal() {},
  Promise, Math, String, Number, Date, Array,
  navigator: { get mediaDevices() { return ctx._md; } },
  document: { createElement: () => {
    const c = { width: 0, height: 0, getContext: () => ({ drawImage(v, x, y, w, h) { canvasLog.push(['draw', w, h]); }, fillRect() {}, fillText(t) { canvasLog.push(['text', t]); }, set fillStyle(v) {}, set font(v) {}, set textBaseline(v) {} }),
      toDataURL: (type, q) => { canvasLog.push(['encode', type, Math.round(q * 100) / 100]); return 'data:image/jpeg;base64,' + 'A'.repeat(Math.round(q * 1000000)); } };
    return c;
  } },
  _md: { getUserMedia: async () => { if (gum) return gum(); return { getTracks: () => [{ stop() { ctx.stopped = (ctx.stopped || 0) + 1; } }] }; } }
};
vm.createContext(ctx);
vm.runInContext(block + '\nthis.api2 = { CAM, camFit, camErr, camStart, camStop, camReady, camSnap, camAttach, camAskDone, camStamp, askNoPhoto, camUpload, CAM_MAX, CAM_URL_MAX };', ctx);
const A = ctx.api2;
const J = o => JSON.stringify(o);

(async () => {
  // ---- 1) ย่อรูป ----
  ok(J(A.camFit(1920, 1080, 800)) === J({ w: 800, h: 450 }), 'ย่อ 1920×1080 → 800×450 (คงสัดส่วน)');
  ok(J(A.camFit(1080, 1920, 800)) === J({ w: 450, h: 800 }), 'รูปตั้ง: ด้านยาวเป็น 800');
  ok(J(A.camFit(640, 480, 800)) === J({ w: 640, h: 480 }), 'รูปเล็กอยู่แล้วไม่ขยาย');
  ok(A.camFit(0, 0, 800).w >= 1, 'ขนาดศูนย์ไม่ทำให้ canvas เป็น 0/NaN');
  const stamp = A.camStamp('สมชาย');
  ok(/^สมชาย · \d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(stamp), 'ประทับ ชื่อ · วันเวลา: ' + stamp);

  const video = { videoWidth: 1920, videoHeight: 1080 };
  canvasLog.length = 0;
  const url = A.camSnap(video, 'สมชาย · 2026-11-28 16:00:00');
  ok(canvasLog.some(x => x[0] === 'draw' && x[1] === 800 && x[2] === 450), 'วาดลง canvas ขนาด 800×450');
  ok(canvasLog.some(x => x[0] === 'text' && /สมชาย/.test(x[1])), 'ประทับชื่อ+เวลาลงบนรูป');
  const enc = canvasLog.filter(x => x[0] === 'encode');
  ok(enc.length >= 2 && enc[0][2] === 0.65 && enc[enc.length - 1][2] < 0.65, 'ไฟล์ใหญ่เกินเพดาน → ลดคุณภาพทีละขั้น (0.65 → ' + enc[enc.length - 1][2] + ')');
  ok(url.length <= A.CAM_URL_MAX && /^data:image\/jpeg;base64,/.test(url), 'ผลลัพธ์ไม่เกินเพดาน ' + A.CAM_URL_MAX + ' (เซิร์ฟเวอร์รับ ≤ 400 KB)');
  canvasLog.length = 0;
  A.camSnap({ videoWidth: 640, videoHeight: 480 }, '');
  ok(!canvasLog.some(x => x[0] === 'text'), 'ไม่มีข้อความประทับ = ไม่วาดแถบ');

  // ---- กล้อง: เปิด/ข้อผิดพลาด/ปิด ----
  ctx._md = null;
  ok((await A.camStart()) === false && /ไม่รองรับกล้อง/.test(A.CAM.err), 'เบราว์เซอร์ไม่มี mediaDevices → บอกว่าไม่รองรับ (ไม่ throw)');
  ctx._md = { getUserMedia: async () => { throw { name: 'NotAllowedError' }; } };
  ok((await A.camStart()) === false && /ไม่ได้อนุญาต/.test(A.CAM.err), 'ไม่อนุญาตสิทธิ์ → ข้อความไทย');
  ctx._md = { getUserMedia: async () => { throw { name: 'NotFoundError' }; } };
  await A.camStart();
  ok(/ไม่พบกล้อง.*USB/.test(A.CAM.err), 'ไม่พบกล้อง → ให้ตรวจ USB/อุปกรณ์รู้จักกล้อง');
  ctx._md = { getUserMedia: async () => { throw { name: 'NotReadableError' }; } };
  await A.camStart();
  ok(/ถูกโปรแกรมอื่นใช้อยู่/.test(A.CAM.err), 'กล้องถูกใช้อยู่ → ข้อความตรงสาเหตุ');
  let opened = 0;
  ctx._md = { getUserMedia: async () => { opened++; return { getTracks: () => [{ stop() { ctx.stopped = (ctx.stopped || 0) + 1; } }] }; } };
  ok((await A.camStart()) === true && (await A.camStart()) === true && opened === 1, 'เปิดแล้วเรียกซ้ำ = ไม่ขอสิทธิ์/เปิดกล้องซ้ำ (render หน้าเบิกหลายรอบ)');
  ok(A.camReady({ videoWidth: 1280, readyState: 4 }) === true && A.camReady({ videoWidth: 0, readyState: 4 }) === false && A.camReady(null) === false, 'camReady: ต้องมี stream + มีภาพจริง');
  ctx.stopped = 0; A.camStop();
  ok(ctx.stopped === 1 && A.CAM.stream === null && A.camReady({ videoWidth: 1280, readyState: 4 }) === false, 'ปิดกล้อง → หยุด track (ไฟกล้องดับ) และไม่พร้อมถ่ายอีก');

  // ---- 2) ถ่าย + อัป ก่อนเบิก ----
  const ready = async () => { ctx._md = { getUserMedia: async () => ({ getTracks: () => [{ stop() {} }] }) }; A.camStop(); await A.camStart(); els['cam-video'] = { videoWidth: 1920, videoHeight: 1080, readyState: 4 }; };
  const doc = () => ({ ref: 'REF-TEST-0001', lines: [] });

  await ready(); calls.length = 0; apiImpl = async () => ({ ok: true });
  let d = doc();
  ok((await A.camAttach(d)) === true && !d.noPhoto && calls.length === 1 && calls[0][0] === 'uploadIssuePhoto' && calls[0][2] === 'REF-TEST-0001' && /^data:image\/jpeg/.test(calls[0][1]), 'กล้องพร้อม → ถ่าย+อัปรูปด้วย ref ของตะกร้า ไม่มี noPhoto');

  // ช่าง: กล้องไม่พร้อม = โยน error ไม่เรียก api
  A.camStop(); calls.length = 0; ROLE = 'TECH';
  let err = null; try { await A.camAttach(doc()); } catch (e) { err = e; }
  ok(err && /หัวหน้าช่างเข้าระบบมาเบิกแทน/.test(err.message) && calls.length === 0, 'ช่าง + กล้องไม่พร้อม → เบิกไม่ได้ (บอกให้หัวหน้าเบิกแทน) ไม่ยิง API');

  // ช่าง: อัปไม่ผ่านทั้งสองรอบ = โยน error
  await ready(); calls.length = 0; apiImpl = async () => { throw new Error('เครือข่ายขัดข้อง'); };
  err = null; try { await A.camAttach(doc()); } catch (e) { err = e; }
  ok(err && /ส่งรูปไม่สำเร็จ: เครือข่ายขัดข้อง/.test(err.message) && calls.length === 2, 'เน็ตหลุด → ลองซ้ำ 1 ครั้ง (รวม 2) แล้วบอกเหตุ');
  // เน็ตหลุดรอบแรกแล้วผ่านรอบสอง
  await ready(); calls.length = 0; let n = 0; apiImpl = async () => { if (n++ === 0) throw new Error('timeout'); return { ok: true }; };
  ok((await A.camAttach(doc())) === true && calls.length === 2, 'เน็ตหลุดครั้งเดียว → ลองซ้ำแล้วผ่าน ไม่รบกวนผู้ใช้');
  // ข้อมูลผิด: ไม่ลองซ้ำ
  await ready(); calls.length = 0; apiImpl = async () => { throw new Error('รูปใหญ่เกินไป (500 KB) — ถ่ายใหม่'); };
  err = null; try { await A.camAttach(doc()); } catch (e) { err = e; }
  ok(err && calls.length === 1, 'ข้อมูลผิด (ใหญ่เกิน/ไม่ใช่ JPEG) → ไม่ลองซ้ำ (ซ้ำก็ผิดเหมือนเดิม)');

  // หัวหน้า: กล้องไม่พร้อม → ถามข้ามรูป
  ROLE = 'LEAD'; A.camStop(); calls.length = 0; modals.length = 0;
  d = doc();
  let p = A.camAttach(d);
  await Promise.resolve();
  ok(modals.length === 1 && /เบิกโดยไม่มีรูป/.test(modals[0].body) && /ยังไม่พร้อม|ไม่พบกล้อง|ไม่รองรับ|กล้อง/.test(modals[0].body), 'หัวหน้า + กล้องไม่พร้อม → ถามว่าจะเบิกโดยไม่มีรูปไหม (บอกสาเหตุ)');
  A.camAskDone('กล้องทีวีไม่ติด');
  ok((await p) === true && d.noPhoto && d.noPhoto.reason === 'กล้องทีวีไม่ติด' && calls.length === 0, 'หัวหน้ากรอกเหตุผล → doc.noPhoto.reason (ส่งต่อให้ issue)');
  d = doc(); p = A.camAttach(d); await Promise.resolve(); A.camAskDone('   ');
  ok((await p) === false && !d.noPhoto, 'เหตุผลว่าง/ยกเลิก → ไม่เบิก (false)');

  // ---- 4) โครงโค้ด: ลำดับ/ปิดกล้อง/ไม่ค้าง ----
  const iss = src.slice(src.indexOf('function doIssue('), src.indexOf('/** เบิกเสร็จ'));
  ok(iss.indexOf('camAttach(doc)') > 0 && iss.indexOf('camAttach(doc)') < iss.indexOf("api('issue', doc)"), 'doIssue: ถ่าย+อัปรูปก่อนเรียก issue เสมอ');
  ok(/camOn\(\) && !\(await camAttach\(doc\)\)\) return/.test(iss), 'ยกเลิกที่ขั้นรูป = ไม่เบิก');
  ok(/function render\(\) \{\s*if \(S\.tab !== 'issue'\) camStop\(\)/.test(src), 'ออกจากหน้าเบิก = ปิดกล้องทันที');
  ok(/function closeModal\(\) \{[\s\S]{0,260}if \(CAM_ASK\) \{ const r = CAM_ASK; CAM_ASK = null; r\(null\); \}/.test(src), 'ปิดหน้าต่างคำถามเฉย ๆ = ยกเลิก (ปุ่มเบิกไม่ค้างในสถานะ busy)');
  ok(/renderParts\(\);\s*renderCart\(\);\s*camSync\(\);\s*\}/.test(src), 'วาดหน้าเบิกเสร็จ → เปิดกล้องผูก <video>');
  ok(/id="cam-box" class="\$\{camOn\(\) \? '' : 'hidden'\}/.test(src), 'ISSUE_PHOTO ปิด → ไม่โชว์กล่องกล้อง ไม่ขอสิทธิ์กล้อง');
  ok(/r\.photo === 'OK'[\s\S]{0,200}r\.photo === 'SKIPPED'/.test(src), 'ใบเบิกบอกผู้เบิกว่าบันทึกรูปแล้ว/เบิกไม่มีรูป');
  const camOff = !/camSync\(\)[\s\S]{0,40}ISSUE_PHOTO/.test(src);
  ok(camOff && /if \(!camOn\(\)\) \{ box\.classList\.add\('hidden'\); camStop\(\); return; \}/.test(src), 'camSync: ปิดบังคับ = ซ่อนกล่อง + ปิดกล้อง');
  const adm = fs.readFileSync(require('path').join(require('path').dirname(__dirname), 'src', 'Admin.js.html'), 'utf8');
  ok(/showIssuePhoto\('\$\{esc\(s\.issueId\)\}'/.test(adm) && /api\('getIssuePhoto', id\)/.test(adm), 'หน้าคืนของมีปุ่มดูรูปผู้เบิก (หัวหน้าเท่านั้น — server กันซ้ำ)');
  ok(/openCamTest\(\)/.test(adm) && /\?page=camtest/.test(adm), 'หน้าตั้งค่ามีปุ่มทดสอบกล้อง + บอกวิธีเปิดหน้าทดสอบบนทีวี');
  ok(!/\/\/[^'"\n]*camera/i.test(block.replace(/\/\*[\s\S]*?\*\//g, '')) , 'ไม่มีคอมเมนต์ // ในบล็อกกล้อง (HtmlService ตัดผิดได้)');

  console.log(fails ? `\n*** ไม่ผ่าน ${fails} จุด ***` : '\nผ่านครบ');
  process.exit(fails ? 1 : 0);
})();

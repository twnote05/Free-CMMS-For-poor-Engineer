/*! Free CMMS for poor engineers — https://github.com/twnote05/Free-CMMS-For-poor-Engineer
 *  Required Notice: Copyright 2026 IE จอมขี้เกียจ
 *  PolyForm Noncommercial 1.0.0 — ห้ามใช้เชิงพาณิชย์ · ดู LICENSE.md
 */
/**
 * ไลบรารีบาร์โค้ด/QR ต้องไม่ถ่วงตอนเปิดแอป
 *
 * ช่างเปิดแอปวันละหลายครั้งบน Wi-Fi โรงงาน แต่คนพิมพ์แท็กคือวิศวกรนาน ๆ ครั้ง
 * สองตัวนี้จึงต้องโหลดตอนเข้าหน้าแท็กเท่านั้น และต้องกดใหม่ได้เมื่อเน็ตหลุด
 */
const fs = require('fs'), vm = require('vm');
const dir = require('path').join(require('path').dirname(__dirname), 'src');   // ไฟล์ที่เอาไปวางใน Apps Script อยู่ใน src/

let bad = 0;
function ok(cond, what) {
  console.log((cond ? '✓ ' : '✗ ') + what);
  if (!cond) bad++;
}

const index = fs.readFileSync(dir + '/Index.html', 'utf8');
const admin = fs.readFileSync(dir + '/Admin.js.html', 'utf8');

/* ---- 1. ต้องไม่มีอยู่ในเส้นทาง boot ------------------------------------ */
ok(!/<script[^>]+jsbarcode/i.test(index), 'Index.html ไม่โหลด JsBarcode ตอนเปิดแอป');
ok(!/<script[^>]+qrcode/i.test(index), 'Index.html ไม่โหลด qrcodejs ตอนเปิดแอป');

/* ---- 2. ใช้บิลด์เฉพาะ code128 ------------------------------------------ */
ok(admin.includes('barcodes/JsBarcode.code128.min.js'), 'ใช้บิลด์ code128 (28 KB)');
ok(!admin.includes('JsBarcode.all'), 'ไม่ใช้บิลด์ .all (61 KB) — ที่นี่ใช้ฟอร์แมตเดียว');

/* ---- 3. สั่งพิมพ์ต้องรอบาร์โค้ดวาดเสร็จ ไม่งั้นได้สติกเกอร์เปล่าทั้งแผ่น -- */
ok(/async function drawLabelCodes/.test(admin), 'drawLabelCodes เป็น async');
ok(/await drawLabelCodes\(/.test(admin), 'printLabels รอ drawLabelCodes ก่อน window.print()');

/* ---- 4. พฤติกรรมจริงของตัวโหลด ----------------------------------------- */
const block = admin.slice(admin.indexOf('const LABEL_LIBS'), admin.indexOf('function viewLabels'));

let netUp = false, added = [];
const ctx = {
  window: {},
  document: {
    createElement: () => ({}),
    head: {
      appendChild: s => {
        added.push(s.src);
        if (!netUp) return s.onerror();
        ctx.window.JsBarcode = function () {};     // ไลบรารีลงทะเบียน global ตอนโหลดเสร็จ
        ctx.window.QRCode = function () {};
        s.onload();
      }
    }
  }
};
vm.createContext(ctx);
vm.runInContext(block, ctx);

(async () => {
  // เน็ตล่ม — ต้อง reject และต้องยอมให้ลองใหม่
  added = [];
  let threw = false;
  try { await ctx.loadLabelLibs(); } catch (e) { threw = true; }
  ok(threw, 'เน็ตล่ม → แจ้งพัง ไม่เงียบ');
  ok(added.length === 2, 'โหลดทั้งสองตัว (ได้ ' + added.length + ')');
  ok(/barcodes\/JsBarcode\.code128\.min\.js$/.test(added[0]), 'ยิงไปที่บิลด์ code128');

  // กดใหม่หลังเน็ตกลับมา — ต้องลองใหม่จริง ไม่ค้างที่ promise เดิม
  netUp = true;
  added = [];
  let again = true;
  try { await ctx.loadLabelLibs(); } catch (e) { again = false; }
  ok(again, 'เน็ตกลับมา กดใหม่แล้วโหลดผ่าน');
  ok(added.length === 2, 'ลองใหม่จริง ไม่ค้างที่ promise ที่ reject ไปแล้ว');

  // โหลดแล้วไม่โหลดซ้ำ
  added = [];
  await ctx.loadLabelLibs();
  ok(added.length === 0, 'โหลดแล้วไม่ยิงซ้ำ');

  process.exit(bad ? 1 : 0);
})();

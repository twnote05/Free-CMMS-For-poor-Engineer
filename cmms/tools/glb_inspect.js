#!/usr/bin/env node
/*! Free CMMS for poor engineers — https://github.com/twnote05/Free-CMMS-For-poor-Engineer
 *  Required Notice: Copyright 2026 IE จอมขี้เกียจ
 *  PolyForm Noncommercial 1.0.0 — ห้ามใช้เชิงพาณิชย์ · ดู LICENSE.md
 */
/* อ่านโครงสร้างไฟล์ .glb (ส่งออกจาก SketchUp) โดยไม่ต้องติดตั้งอะไรเพิ่ม — ไว้ใช้ทำผังโรงงานแบบ A (เอาตำแหน่ง/ขนาดของแต่ละชิ้นไปวางผังไอโซเมตริก)
   ใช้:  node tools/glb_inspect.js <ไฟล์.glb>                  สรุป: จำนวนชิ้น/สามเหลี่ยม/ขนาดรวม/ชื่อที่ซ้ำ/ชั้นบนสุด
         node tools/glb_inspect.js <ไฟล์.glb> --json out.json   เขียนรายการชิ้นที่ "มีชื่อและมีรูปทรง" พร้อมกล่องขอบเขตในพิกัดโลก (เมตร) ออกเป็น JSON
         node tools/glb_inspect.js <ไฟล์.glb> --find <คำ>        ค้นชื่อชิ้นที่มีคำนั้น
         node tools/glb_inspect.js --selftest                    ทดสอบการคำนวณ (ใช้ใน test.js)
   พิกัด glTF: Y ขึ้น — พื้นโรงงานคือแกน X กับ Z, ความสูงคือ Y · หน่วยเมตร (ตัวส่งออกของ SketchUp แปลงจากนิ้ว/มม.ให้แล้ว ถ้าตัวเลขดูผิดสเกลให้ตรวจที่นี่ก่อน) */
"use strict";
const fs = require("fs");

function parseGlb(buf) {
  if (buf.length < 20 || buf.toString("latin1", 0, 4) !== "glTF") throw new Error("ไม่ใช่ไฟล์ .glb (ไม่มีหัว glTF)");
  const ver = buf.readUInt32LE(4);
  if (ver !== 2) throw new Error("รองรับ glTF เวอร์ชัน 2 เท่านั้น (ไฟล์นี้เวอร์ชัน " + ver + ")");
  let off = 12, json = null;
  while (off + 8 <= buf.length) {
    const len = buf.readUInt32LE(off), type = buf.readUInt32LE(off + 4);
    if (type === 0x4E4F534A) { json = JSON.parse(buf.toString("utf8", off + 8, off + 8 + len)); break; }   // chunk "JSON"
    off += 8 + len + ((4 - (len % 4)) % 4);
  }
  if (!json) throw new Error("ไม่พบข้อมูลโครงสร้าง (JSON chunk) ในไฟล์");
  return json;
}

const I4 = () => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
function mul(a, b) {                       // เมทริกซ์ 4x4 แบบ column-major: a·b
  const o = new Array(16).fill(0);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k];
  return o;
}
function trs(t, q, s) {
  const [x, y, z, w] = q, [sx, sy, sz] = s;
  const xx = x * x, yy = y * y, zz = z * z, xy = x * y, xz = x * z, yz = y * z, wx = w * x, wy = w * y, wz = w * z;
  return [(1 - 2 * (yy + zz)) * sx, (2 * (xy + wz)) * sx, (2 * (xz - wy)) * sx, 0,
          (2 * (xy - wz)) * sy, (1 - 2 * (xx + zz)) * sy, (2 * (yz + wx)) * sy, 0,
          (2 * (xz + wy)) * sz, (2 * (yz - wx)) * sz, (1 - 2 * (xx + yy)) * sz, 0,
          t[0], t[1], t[2], 1];
}
const local = (n) => n.matrix ? n.matrix.slice() : trs(n.translation || [0, 0, 0], n.rotation || [0, 0, 0, 1], n.scale || [1, 1, 1]);
const apply = (m, p) => [m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]];

/** กล่องขอบเขตของ mesh ในพิกัดตัวเอง (รวมทุก primitive จาก min/max ของ POSITION) + จำนวนสามเหลี่ยม */
function meshBox(g, mi) {
  const mesh = g.meshes[mi]; let lo = null, hi = null, tris = 0;
  (mesh.primitives || []).forEach((p) => {
    const acc = g.accessors[p.attributes && p.attributes.POSITION];
    if (acc && acc.min && acc.max) { lo = lo ? lo.map((v, i) => Math.min(v, acc.min[i])) : acc.min.slice(); hi = hi ? hi.map((v, i) => Math.max(v, acc.max[i])) : acc.max.slice(); }
    const ia = p.indices !== undefined ? g.accessors[p.indices] : null;
    tris += ia ? Math.floor(ia.count / 3) : acc ? Math.floor(acc.count / 3) : 0;
  });
  return lo ? { lo, hi, tris } : null;
}

/** เดินต้นไม้ node ทั้งหมด → รายการ { name, path, depth, min, max (โลก), tris, hasMesh } */
function walk(g) {
  const out = [], seen = new Set();
  const scene = (g.scenes && g.scenes[g.scene || 0]) || { nodes: (g.nodes || []).map((_, i) => i) };
  const visit = (i, parent, path, depth) => {
    if (seen.has(i)) return; seen.add(i);
    const n = g.nodes[i], m = mul(parent, local(n)), name = n.name || "", p = path.concat(name || "#" + i);
    let min = null, max = null, tris = 0, hasMesh = false;
    if (n.mesh !== undefined) {
      const b = meshBox(g, n.mesh);
      if (b) {
        hasMesh = true; tris = b.tris;
        for (let c = 0; c < 8; c++) {
          const w = apply(m, [c & 1 ? b.hi[0] : b.lo[0], c & 2 ? b.hi[1] : b.lo[1], c & 4 ? b.hi[2] : b.lo[2]]);
          min = min ? min.map((v, k) => Math.min(v, w[k])) : w.slice(); max = max ? max.map((v, k) => Math.max(v, w[k])) : w.slice();
        }
      }
    }
    const rec = { name, path: p.join(" / "), depth, min, max, tris, hasMesh };
    out.push(rec);
    (n.children || []).forEach((c) => visit(c, m, p, depth + 1));
    // กล่องของกลุ่ม = รวมกล่องของลูกทั้งหมด (SketchUp ส่งออก Component เป็นโหนดที่ลูกเป็นชิ้นเรขาคณิต)
    let lo = rec.min, hi = rec.max, t = rec.tris;
    out.filter((r) => r.path.startsWith(rec.path + " / ") && r.min).forEach((r) => { lo = lo ? lo.map((v, k) => Math.min(v, r.min[k])) : r.min.slice(); hi = hi ? hi.map((v, k) => Math.max(v, r.max[k])) : r.max.slice(); });
    out.filter((r) => r.path.startsWith(rec.path + " / ")).forEach((r) => { t += r.tris; });
    rec.gmin = lo; rec.gmax = hi; rec.gtris = t;
  };
  (scene.nodes || []).forEach((i) => visit(i, I4(), [], 0));
  return out;
}

function summarize(g) {
  const all = walk(g), named = all.filter((r) => r.name && r.gmin);
  let lo = null, hi = null;
  all.filter((r) => r.depth === 0 && r.gmin).forEach((r) => { lo = lo ? lo.map((v, k) => Math.min(v, r.gmin[k])) : r.gmin.slice(); hi = hi ? hi.map((v, k) => Math.max(v, r.gmax[k])) : r.gmax.slice(); });
  const dup = {}; named.forEach((r) => { dup[r.name] = (dup[r.name] || 0) + 1; });
  return { nodes: (g.nodes || []).length, meshes: (g.meshes || []).length, materials: (g.materials || []).length, tris: all.reduce((s, r) => s + r.tris, 0),
           named: named.length, bounds: lo ? { min: lo, max: hi, size: hi.map((v, k) => v - lo[k]) } : null,
           dupNames: Object.keys(dup).filter((k) => dup[k] > 1).map((k) => [k, dup[k]]).sort((a, b) => b[1] - a[1]), all };
}

function selftest() {
  const assert = require("assert");
  const gltf = { asset: { version: "2.0" }, scene: 0, scenes: [{ nodes: [0] }],
    nodes: [{ name: "โรงงาน", children: [1, 2], translation: [10, 0, 5] },
            { name: "Extrusion 1 - 80", mesh: 0, translation: [1, 0, 0] },
            { name: "กลุ่ม", scale: [2, 2, 2], children: [3] }, { name: "Chiller", mesh: 0, rotation: [0, Math.SQRT1_2, 0, Math.SQRT1_2] }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0 }, indices: 1 }] }],
    accessors: [{ count: 8, min: [0, 0, 0], max: [1, 2, 3] }, { count: 36 }] };
  const j = Buffer.from(JSON.stringify(gltf)); const pad = Buffer.alloc((4 - (j.length % 4)) % 4, 0x20), body = Buffer.concat([j, pad]);
  const head = Buffer.alloc(20); head.write("glTF", 0, "latin1"); head.writeUInt32LE(2, 4); head.writeUInt32LE(20 + body.length, 8); head.writeUInt32LE(body.length, 12); head.writeUInt32LE(0x4E4F534A, 16);
  const g = parseGlb(Buffer.concat([head, body])), s = summarize(g), by = Object.fromEntries(s.all.map((r) => [r.name, r]));
  const near = (a, b) => a.every((v, i) => Math.abs(v - b[i]) < 1e-9);
  assert.ok(near(by["Extrusion 1 - 80"].min, [11, 0, 5]) && near(by["Extrusion 1 - 80"].max, [12, 2, 8]), "เลื่อนตามโหนดแม่ + ตัวเอง");
  // Chiller: หมุน 90° รอบ Y (x→-z, z→x) แล้วสเกล 2 ของกลุ่ม แล้วเลื่อนโหนดแม่ → x: 10+2*[0..3]=[10,16], z: 5+2*[-1..0]=[3,5]
  assert.ok(near(by["Chiller"].min, [10, 0, 3]) && near(by["Chiller"].max, [16, 4, 5]), "หมุน+สเกลซ้อนกัน: " + JSON.stringify([by["Chiller"].min, by["Chiller"].max]));
  assert.ok(near(by["โรงงาน"].gmin, [10, 0, 3]) && near(by["โรงงาน"].gmax, [16, 4, 8]), "กล่องของกลุ่มรวมกล่องของลูก");
  assert.strictEqual(s.tris, 24, "นับสามเหลี่ยมจาก indices (36/3 ต่อ mesh × 2)");
  assert.strictEqual(s.named, 4);
  assert.throws(() => parseGlb(Buffer.from("not a glb file at all, really")), /ไม่ใช่ไฟล์ .glb/);
  console.log("selftest OK");
}

if (require.main === module) {
  const args = process.argv.slice(2);
  if (args.includes("--selftest")) return selftest();
  const file = args.find((a, i) => !a.startsWith("--") && !(args.indexOf("--json") > -1 && i === args.indexOf("--json") + 1) && !(args.indexOf("--find") > -1 && i === args.indexOf("--find") + 1));
  if (!file) { console.error("ใช้: node tools/glb_inspect.js <ไฟล์.glb> [--json out.json] [--find คำ]"); process.exit(2); }
  const g = parseGlb(fs.readFileSync(file)), s = summarize(g), f = (a) => a.map((v) => Math.round(v * 100) / 100).join(", ");
  const ji = args.indexOf("--json"), fi = args.indexOf("--find");
  if (fi > -1) {
    const q = String(args[fi + 1] || "").toLowerCase();
    s.all.filter((r) => r.name.toLowerCase().includes(q) && r.gmin).forEach((r) => console.log(r.path + "   [" + f(r.gmin) + "] → [" + f(r.gmax) + "]   " + r.gtris + " tris"));
  } else {
    console.log("ไฟล์:", file, "(" + (fs.statSync(file).size / 1048576).toFixed(1) + " MB)");
    console.log("โหนด", s.nodes, "· mesh", s.meshes, "· วัสดุ", s.materials, "· สามเหลี่ยมรวม", s.tris.toLocaleString(), "· โหนดที่มีชื่อ", s.named);
    if (s.bounds) console.log("ขนาดรวม (เมตร, กว้าง X × สูง Y × ลึก Z):", f(s.bounds.size), "| มุมต่ำ:", f(s.bounds.min));
    console.log("ชื่อที่ซ้ำกัน:", s.dupNames.length ? s.dupNames.slice(0, 15).map((d) => d[0] + " ×" + d[1]).join(" · ") : "ไม่มี");
    console.log("\nชั้นบนสุด (depth 0-1):");
    s.all.filter((r) => r.depth <= 1 && r.gmin).slice(0, 60).forEach((r) => console.log("  ".repeat(r.depth) + (r.name || "(ไม่มีชื่อ)") + "   " + r.gtris.toLocaleString() + " tris   [" + f(r.gmin) + "] → [" + f(r.gmax) + "]"));
  }
  if (ji > -1) {
    const out = s.all.filter((r) => r.name && r.gmin).map((r) => ({ name: r.name, path: r.path, depth: r.depth, min: r.gmin, max: r.gmax, tris: r.gtris }));
    fs.writeFileSync(args[ji + 1], JSON.stringify({ bounds: s.bounds, items: out }, null, 1));
    console.log("\nเขียน", out.length, "รายการ →", args[ji + 1]);
  }
}

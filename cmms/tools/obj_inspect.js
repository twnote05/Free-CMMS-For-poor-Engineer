#!/usr/bin/env node
/*! Free CMMS for poor engineers — https://github.com/twnote05/Free-CMMS-For-poor-Engineer
 *  Required Notice: Copyright 2026 IE จอมขี้เกียจ
 *  PolyForm Noncommercial 1.0.0 — ห้ามใช้เชิงพาณิชย์ · ดู LICENSE.md
 */
/* อ่านไฟล์ .obj ที่ส่งออกจาก SketchUp (Alias OBJ) — สรุปกลุ่ม (g) ทุกกลุ่ม พร้อมกล่องขอบเขตเป็น "เมตร" ในแกนแบบ SketchUp (X = ตะวันออก, Y = เหนือ, Z = สูง)
   ใช้:  node tools/obj_inspect.js <ไฟล์.obj>                    สรุปภาพรวม + กลุ่มใหญ่สุด
         node tools/obj_inspect.js <ไฟล์.obj> --json out.json     เขียนทุกกลุ่มออกเป็น JSON
         node tools/obj_inspect.js <ไฟล์.obj> --find <คำ>          ค้นชื่อกลุ่ม
         node tools/obj_inspect.js --selftest
   OBJ ของ SketchUp: หัวไฟล์บอกหน่วย ("File units = inches") · แกนเป็น Y ขึ้น (obj_y = สูง, obj_z = -เหนือ) จึงแปลงกลับเป็น X/Y/Z แบบ SketchUp ให้ที่นี่
   ชื่อกลุ่มเป็นรูป "Mesh12 ชื่อจริง Model" — ตัดคำนำ MeshN และคำท้ายออกเหลือชื่อจริง */
"use strict";
const fs = require("fs");

const UNIT = { inches: 0.0254, inch: 0.0254, feet: 0.3048, millimeters: 0.001, centimeters: 0.01, meters: 1, metres: 1 };

function parseObj(text) {
  const lines = text.split(/\r?\n/);
  let k = 1;
  const um = /File units\s*=\s*(\w+)/i.exec(text.slice(0, 600));
  if (um) { k = UNIT[um[1].toLowerCase()]; if (!k) throw new Error("ไม่รู้จักหน่วย " + um[1]); }
  const V = [];                                   // พิกัดแบบ SketchUp เป็นเมตร: [x, y, z]
  const groups = new Map();
  let cur = null;
  for (const ln of lines) {
    const c = ln.charCodeAt(0);
    if (c === 118 && ln.charCodeAt(1) === 32) {            // "v "
      const p = ln.split(/\s+/);
      V.push([Number(p[1]) * k, -Number(p[3]) * k, Number(p[2]) * k]);
    } else if (c === 102 && ln.charCodeAt(1) === 32) {     // "f "
      if (!cur) cur = ensure(groups, "(ไม่มีกลุ่ม)", "");
      const idx = ln.trim().split(/\s+/).slice(1).map((t) => { const i = parseInt(t, 10); return i < 0 ? V.length + i : i - 1; });
      for (const i of idx) { const v = V[i]; if (!v) continue; for (let a = 0; a < 3; a++) { if (v[a] < cur.min[a]) cur.min[a] = v[a]; if (v[a] > cur.max[a]) cur.max[a] = v[a]; } }
      cur.faces++; cur.tris += Math.max(0, idx.length - 2);
    } else if ((c === 103 || c === 111) && ln.charCodeAt(1) === 32) {   // "g " / "o "
      const raw = ln.slice(2).trim();
      cur = ensure(groups, raw, cleanName(raw));
    } else if (ln.startsWith("usemtl ") && cur) cur.mats.add(ln.slice(7).trim());
  }
  const out = [...groups.values()].filter((g) => g.faces).map((g) => Object.assign(g, { mats: [...g.mats], size: g.max.map((v, i) => v - g.min[i]) }));
  return { units: um ? um[1] : "(ไม่ระบุ — ถือเป็นเมตร)", vertices: V.length, groups: out };
}
function ensure(map, raw, name) {
  if (!map.has(raw)) map.set(raw, { raw, name, min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity], faces: 0, tris: 0, mats: new Set() });
  return map.get(raw);
}
/** "Mesh1 BLDG_SLAB Model" → "BLDG_SLAB" (ตัดคำนำ MeshN กับคำท้าย Model) */
function cleanName(raw) { return raw.replace(/^Mesh\d+\s+/i, "").replace(/\s+Model$/i, "").trim() || raw; }

function selftest() {
  const assert = require("assert");
  const txt = ["# File units = inches", "g Mesh1 BLDG_SLAB Model", "v 0 0 0", "v 100 0 0", "v 100 20 -50", "v 0 20 -50", "f 1 2 3 4", "g Mesh2 Extrusion 1 - 80 Model", "v 10 5 -10", "v 20 5 -10", "v 20 9 -30", "f 5 6 7", "f -3 -2 -1"].join("\n");
  const r = parseObj(txt), by = Object.fromEntries(r.groups.map((g) => [g.name, g]));
  const near = (a, b) => a.every((v, i) => Math.abs(v - b[i]) < 1e-9);
  assert.strictEqual(r.units, "inches");
  assert.ok(near(by.BLDG_SLAB.min, [0, 0, 0]) && near(by.BLDG_SLAB.max, [2.54, 1.27, 0.508]), "แปลงหน่วยนิ้ว→เมตร และแกน Y ขึ้น→Z สูง (obj_z ติดลบ = เหนือ)");
  assert.strictEqual(by.BLDG_SLAB.tris, 2, "สี่เหลี่ยม = 2 สามเหลี่ยม");
  assert.ok(by["Extrusion 1 - 80"] && by["Extrusion 1 - 80"].faces === 2, "ชื่อที่มีเว้นวรรค/ขีดถูกตัดคำนำคำท้ายถูก · ดัชนีติดลบอ้างจากท้าย");
  console.log("selftest OK");
}

if (require.main === module) {
  const args = process.argv.slice(2);
  if (args.includes("--selftest")) { selftest(); process.exit(0); }
  const ji = args.indexOf("--json"), fi = args.indexOf("--find");
  const file = args.find((a, i) => !a.startsWith("--") && !(ji > -1 && i === ji + 1) && !(fi > -1 && i === fi + 1));
  if (!file) { console.error("ใช้: node tools/obj_inspect.js <ไฟล์.obj> [--json out.json] [--find คำ]"); process.exit(2); }
  const r = parseObj(fs.readFileSync(file, "utf8")), f = (a) => a.map((v) => Math.round(v * 100) / 100).join(", ");
  if (fi > -1) {
    const q = String(args[fi + 1] || "").toLowerCase();
    r.groups.filter((g) => g.name.toLowerCase().includes(q)).forEach((g) => console.log(g.name + "   [" + f(g.min) + "] → [" + f(g.max) + "]   " + g.tris + " tris"));
  } else {
    let lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    r.groups.forEach((g) => { for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], g.min[a]); hi[a] = Math.max(hi[a], g.max[a]); } });
    console.log("ไฟล์:", file, "(" + (fs.statSync(file).size / 1048576).toFixed(1) + " MB) · หน่วยเดิม:", r.units);
    console.log("จุด", r.vertices.toLocaleString(), "· กลุ่ม", r.groups.length, "· สามเหลี่ยม", r.groups.reduce((s, g) => s + g.tris, 0).toLocaleString());
    console.log("ขนาดรวม (เมตร, X × Y × Z):", f(hi.map((v, i) => v - lo[i])), "| มุมต่ำ:", f(lo));
    const dup = {}; r.groups.forEach((g) => { dup[g.name] = (dup[g.name] || 0) + 1; });
    console.log("ชื่อที่ซ้ำ:", Object.keys(dup).filter((k) => dup[k] > 1).sort((a, b) => dup[b] - dup[a]).slice(0, 25).map((k) => k + " ×" + dup[k]).join(" · ") || "ไม่มี");
  }
  if (ji > -1) { fs.writeFileSync(args[ji + 1], JSON.stringify(r.groups.map((g) => ({ name: g.name, raw: g.raw, min: g.min, max: g.max, size: g.size, tris: g.tris, mats: g.mats })), null, 1)); console.log("เขียน", r.groups.length, "กลุ่ม →", args[ji + 1]); }
}
module.exports = { parseObj, cleanName };

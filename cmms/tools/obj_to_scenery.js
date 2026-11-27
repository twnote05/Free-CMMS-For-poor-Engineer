#!/usr/bin/env node
/*! Free CMMS for poor engineers — https://github.com/twnote05/Free-CMMS-For-poor-Engineer
 *  Required Notice: Copyright 2026 IE จอมขี้เกียจ
 *  PolyForm Noncommercial 1.0.0 — ห้ามใช้เชิงพาณิชย์ · ดู LICENSE.md
 */
/* แปลงโมเดล SketchUp (.obj) เป็น "ฉาก" ของผังโรงงาน — ชั้นวาง · เสา · สายพาน · ถัง · พาเลท · เครื่องกำเนิดไฟฟ้า
   ไม่แตะ LAYOUT (เครื่องจักรตามทะเบียน) — เครื่องจักรยังใช้ตำแหน่งเดิมจากแปลน CAD จนกว่าโมเดลจะมีเครื่องครบ
   ที่ไม่เอามาจากโมเดล: บ่อน้ำ (อยู่ไกลนอกอาคาร x 137-155 ม. ทำให้ผังกว้างขึ้นโดยไม่ช่วยงานซ่อม) · ไซโล/คูลลิ่งทาวเวอร์ (มีเป็นเครื่องในทะเบียนอยู่แล้ว วาดซ้ำจะทับ) · สายเอ็กซ์ทรูดสายเดียวที่ตำแหน่งไม่ตรงผังเดิม · ประตู/ทางหนีไฟ/คน/ท่อ
   ใช้:  node tools/obj_to_scenery.js <ไฟล์.obj>                พิมพ์ตัวอย่างบล็อกที่จะได้ + สถิติ (ไม่เขียนไฟล์)
         node tools/obj_to_scenery.js <ไฟล์.obj> --apply        เขียนทับบล็อก SCENERY ใน gas/plant_layout.html (ระหว่างเครื่องหมาย SCENERY:BEGIN/END)
         node tools/obj_to_scenery.js --selftest
   พิกัดผัง: เมตร · x ไปขวาจากผนังตะวันตก · y ลงล่างจากผนังเหนือ (ตรงกับ plant_layout.html) · ใช้ขอบ BLDG_SLAB ของโมเดลเป็นจุดอ้างอิง */
"use strict";
const fs = require("fs"), path = require("path");
const { parseObj } = require("./obj_inspect.js");

const r1 = (v) => Math.round(v * 10) / 10;
const base = (n) => n.replace(/^Mesh\d+\s+/i, "").replace(/^Group\d+\s+/i, "").replace(/\s+Model$/i, "").replace(/^Group\d+\s+/i, "");

/** รวมชิ้นที่แตะ/ซ้อนกัน (ขยายกล่อง gap เมตร) เป็นก้อนเดียว — ชั้นวาง 1,136 ชิ้นส่วน → ไม่กี่สิบแถว */
function cluster(parts, gap) {
  const p = parts.map((q) => ({ x0: q.x0 - gap, y0: q.y0 - gap, x1: q.x1 + gap, y1: q.y1 + gap }));
  const par = parts.map((_, i) => i), find = (i) => { while (par[i] !== i) { par[i] = par[par[i]]; i = par[i]; } return i; };
  for (let i = 0; i < p.length; i++) for (let j = i + 1; j < p.length; j++)
    if (p[i].x0 <= p[j].x1 && p[j].x0 <= p[i].x1 && p[i].y0 <= p[j].y1 && p[j].y0 <= p[i].y1) par[find(i)] = find(j);
  const out = new Map();
  parts.forEach((q, i) => {
    const k = find(i), c = out.get(k) || { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity, h: 0, n: 0 };
    c.x0 = Math.min(c.x0, q.x0); c.y0 = Math.min(c.y0, q.y0); c.x1 = Math.max(c.x1, q.x1); c.y1 = Math.max(c.y1, q.y1); c.h = Math.max(c.h, q.h); c.n++;
    out.set(k, c);
  });
  return [...out.values()];
}

function build(obj) {
  const slab = obj.groups.find((g) => /BLDG_SLAB/.test(g.raw));
  if (!slab) throw new Error("ไม่พบ BLDG_SLAB ในโมเดล — ใช้เป็นจุดอ้างอิงมุมอาคาร");
  const X0 = slab.min[0], Y1 = slab.max[1];
  const plan = (g) => ({ x0: g.min[0] - X0, x1: g.max[0] - X0, y0: Y1 - g.max[1], y1: Y1 - g.min[1], h: g.max[2] });
  const pick = (re) => obj.groups.filter((g) => re.test(base(g.raw))).map(plan);
  const out = [], stats = {};
  const add = (k, list) => { stats[k] = list.length; list.forEach((c) => out.push(Object.assign({ k }, c))); };

  add("rack", cluster(pick(/^RACK_PALLET/), 0.35).filter((c) => (c.x1 - c.x0) * (c.y1 - c.y0) >= 2));
  add("col", pick(/^BLDG_COLUMNS/).map((c) => ({ x0: c.x0, y0: c.y0, x1: c.x1, y1: c.y1, h: 0.6 })));      // ฐานเสา — สูงจริง 15 ม. วาดเตี้ยไว้ให้เห็นกริดเสา ไม่บังเครื่อง
  add("conv", cluster(pick(/^CONVEYOR_ROLLER/), 0.3));
  add("pallet", cluster(pick(/^PALLET_LOADED/), 0.2));
  add("tank", cluster(pick(/^CAPSULE_TANK/), 0.02));     // ถังสองใบวางต่อกันห่างแค่ ~0.1 ม. — ช่องรวมต้องเล็กกว่านั้นจึงแยกเป็นสองใบ
  add("gen", cluster(pick(/^GENERATOR_DIESEL/), 0.3));
  const rows = out.map((c) => "  { k:\"" + c.k + "\", x0:" + r1(c.x0) + ", y0:" + r1(c.y0) + ", x1:" + r1(c.x1) + ", y1:" + r1(c.y1) + ", h:" + r1(c.h) + " },");
  return { items: out, stats, rows, origin: { x: X0, y: Y1 } };
}

const BEGIN = "/* SCENERY:BEGIN", END = "/* SCENERY:END */";
function block(res, file) {
  return BEGIN + " — สร้างอัตโนมัติจาก " + path.basename(file) + " ด้วย tools/obj_to_scenery.js (อย่าแก้มือ — รันใหม่ทับได้) ═══\n" +
    "   ฉาก = สิ่งที่ไม่ใช่เครื่องในทะเบียน: ชั้นวางพาเลท · ฐานเสา · สายพาน · พาเลทกองของ · ถัง · เครื่องกำเนิดไฟฟ้า (หน่วยเมตร พิกัดเดียวกับ LAYOUT)\n" +
    "   สถิติ: " + Object.keys(res.stats).map((k) => k + " " + res.stats[k]).join(" · ") + " */\n" +
    "const SCENERY = [\n" + res.rows.join("\n") + "\n];\n" + END;
}

function selftest() {
  const assert = require("assert");
  const { parseObj: p } = require("./obj_inspect.js");
  const quad = (name, x0, x1, y0, y1, z1) => ["g Mesh1 " + name + " Model", "v " + x0 + " 0 " + (-y0), "v " + x1 + " 0 " + (-y0), "v " + x1 + " " + z1 + " " + (-y1), "v " + x0 + " " + z1 + " " + (-y1)].join("\n");
  // หน่วยเมตร: ไม่มีหัว "File units" → ใช้ตามตัวเลข · แกน: obj_z = -เหนือ
  let n = 0;
  const f = (name, x0, x1, y0, y1, z1) => { const s = quad(name, x0, x1, y0, y1, z1); const idx = [1, 2, 3, 4].map((i) => n + i).join(" "); n += 4; return s + "\nf " + idx; };
  const txt = [f("BLDG_SLAB", 10, 120, 0, 80, 0.2), f("RACK_PALLET_A", 20, 21, 10, 12, 6), f("RACK_PALLET_B", 21.2, 22.2, 10, 12, 6), f("RACK_PALLET_C", 40, 41, 10, 12, 6), f("BLDG_COLUMNS", 11, 11.5, 1, 1.5, 15), f("PALLET_LOADED_1", 30, 31, 5, 6, 1.4)].join("\n");
  const res = build(p(txt));
  assert.strictEqual(res.stats.rack, 0 + 2 - 0, "สองก้อน: A+B ติดกัน (ห่าง 0.2 ม. < ช่องรวม 0.35×2) รวมเป็นแถวเดียว · C แยก");
  const racks = res.items.filter((c) => c.k === "rack");
  assert.ok(Math.abs(racks[0].x0 - 10) < 1e-9 && Math.abs(racks[0].x1 - 12.2) < 1e-9, "A+B รวมกัน: x 20-22.2 → เลื่อนตามขอบ slab (x-10) = 10-12.2");
  assert.ok(Math.abs(racks[0].y0 - 68) < 1e-9 && Math.abs(racks[0].y1 - 70) < 1e-9, "y ลงล่างจากผนังเหนือ: slab เหนือสุด y=80 → ชั้นวางที่ y 10-12 อยู่ห่างผนังเหนือ 68-70");
  assert.strictEqual(racks[0].h, 6);
  const col = res.items.find((c) => c.k === "col");
  assert.ok(col && col.h === 0.6 && Math.abs(col.x0 - 1) < 1e-9, "เสาวาดเป็นฐานเตี้ย");
  assert.ok(res.items.some((c) => c.k === "pallet"));
  assert.ok(!res.items.some((c) => c.k === "pond"), "ไม่เอาบ่อ");
  const b = block(res, "x.obj");
  assert.ok(b.startsWith(BEGIN) && b.endsWith(END) && /const SCENERY = \[/.test(b));
  assert.throws(() => build(p("g Mesh1 FOO Model\nv 0 0 0\nv 1 0 0\nv 1 1 0\nf 1 2 3")), /BLDG_SLAB/);
  console.log("selftest OK");
}

if (require.main === module) {
  const args = process.argv.slice(2);
  if (args.includes("--selftest")) { selftest(); process.exit(0); }
  const file = args.find((a) => !a.startsWith("--"));
  if (!file) { console.error("ใช้: node tools/obj_to_scenery.js <ไฟล์.obj> [--apply]"); process.exit(2); }
  const res = build(parseObj(fs.readFileSync(file, "utf8")));
  console.log("สถิติ:", JSON.stringify(res.stats), "· รวม", res.items.length, "รายการ · จุดอ้างอิงมุมอาคาร (โมเดล):", res.origin.x.toFixed(2), res.origin.y.toFixed(2));
  if (args.includes("--apply")) {
    const target = path.join(__dirname, "..", "gas", "plant_layout.html");
    let s = fs.readFileSync(target, "utf8");
    const i = s.indexOf(BEGIN), j = s.indexOf(END);
    if (i < 0 || j < 0 || j < i) throw new Error("ไม่พบเครื่องหมาย SCENERY:BEGIN / SCENERY:END ใน plant_layout.html");
    s = s.slice(0, i) + block(res, file) + s.slice(j + END.length);
    fs.writeFileSync(target, s);
    console.log("เขียนบล็อก SCENERY →", target);
  } else console.log("\n" + block(res, file).split("\n").slice(0, 14).join("\n") + "\n  …");
}
module.exports = { build, cluster };

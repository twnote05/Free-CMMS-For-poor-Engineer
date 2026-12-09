// รัน: node tools/harden-htmlservice.js <โฟลเดอร์ชุดที่จะ push>   (ดู docs/LOG.md 2026-11-20 "HtmlService ลบคอมเมนต์ผิด")
// ทำให้สคริปต์ในไฟล์ .html ทนตัวลบคอมเมนต์ของ HtmlService: ลบคอมเมนต์เอง + escape "//" "/*" ในสตริง/เทมเพลต
// ใช้กับชุดที่จะ push เท่านั้น — src/ ยังมีคอมเมนต์ครบ · ตรวจว่า AST เหมือนเดิมทุกประการ (ต่างแค่คอมเมนต์กับ escape)
const fs = require("fs"), path = require("path"), vm = require("vm");
const acorn = require("acorn");   // npm install acorn@8.11.3 (ในโฟลเดอร์ที่รันสคริปต์นี้ หรือ --prefix)
const DIR = path.resolve(process.argv[2] || ".") + "/";   // โฟลเดอร์ชุดที่จะ clasp push (ไฟล์ชื่อแบบของ live)
const FILES = ["App.js.html", "Admin.js.html", "Index.html", "CamTest.html", "Tour.html"];
const OPT = { ecmaVersion: "latest", sourceType: "script" };

// escape ตัวที่สองของคู่ "//" และ "/*" (ดูตัวอักษรที่ปล่อยออกไปล่าสุด ไม่ใช่ตัวต้นฉบับ — ไม่งั้น "\/" ต่อด้วย "/" ยังเป็น "//")
// escape เดิมของต้นฉบับ (\n \/ ฯลฯ) คงไว้ ไม่ซ้อน backslash
function escSlashes(raw) {
  let out = "", last = "";
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    if (ch === "\\") { out += ch + (raw[i + 1] || ""); last = raw[i + 1] || ""; i++; continue; }   // "\/" ทิ้งตัว "/" ไว้เป็นตัวล่าสุด
    if ((ch === "/" || ch === "*") && last === "/") { out += "\\" + ch; last = ch; continue; }
    out += ch; last = ch;
  }
  return out;
}

function harden(js, label) {
  const comments = [], edits = [];
  for (const t of acorn.tokenizer(js, Object.assign({ onComment: (block, text, start, end) => comments.push({ block, start, end }) }, OPT))) {
    const raw = js.slice(t.start, t.end);
    const hasPair = /\/\/|\/\*/.test(raw);
    if (t.type.label === "string" && hasPair) edits.push({ start: t.start, end: t.end, text: escSlashes(raw) });
    else if (t.type.label === "template" && hasPair) edits.push({ start: t.start, end: t.end, text: escSlashes(raw) });
    else if (t.type.label === "regexp" && /\/\*/.test(raw.slice(1))) throw new Error(label + ": regex มี /* — ตรวจเอง: " + raw.slice(0, 60));
  }
  for (const c of comments) {
    const body = js.slice(c.start, c.end);
    edits.push({ start: c.start, end: c.end, text: c.block ? (body.includes("\n") ? "\n".repeat(body.split("\n").length - 1) : " ") : "" });
  }
  edits.sort((a, b) => b.start - a.start);
  let out = js;
  for (const e of edits) out = out.slice(0, e.start) + e.text + out.slice(e.end);

  // 1) ต้องคอมไพล์ได้ 2) AST เหมือนต้นฉบับ (ไม่นับตำแหน่ง/raw) 3) ไม่เหลือ // หรือ /* ที่ไหนเลย
  new vm.Script(out);
  const norm = src => JSON.stringify(acorn.parse(src, OPT), (k, v) => (k === "start" || k === "end" || k === "raw") ? undefined : v);
  if (norm(js) !== norm(out)) throw new Error(label + ": AST เปลี่ยนหลังแปลง");
  const left = [];
  out.split("\n").forEach((l, i) => { if (/\/\/|\/\*/.test(l)) left.push((i + 1) + ": " + l.trim().slice(0, 100)); });
  return { out, removed: comments.length, escaped: edits.filter(e => e.text !== "" && !/^\s*$/.test(e.text) && !comments.some(c => c.start === e.start)).length, left };
}

let bad = 0;
for (const f of FILES) {
  const src = fs.readFileSync(DIR + f, "utf8");
  let n = 0, rem = 0, esc = 0;
  const out = src.replace(/(<script(?![^>]*\bsrc\b)[^>]*>)([\s\S]*?)(<\/script>)/g, (m, a, js, z) => {
    n++;
    const r = harden(js, f + " บล็อก " + n);
    rem += r.removed; esc += r.escaped;
    if (r.left.length) { bad++; console.log("  เหลือ // หรือ /* ใน", f, "บล็อก", n, ":\n   " + r.left.join("\n   ")); }
    return a + r.out + z;
  });
  fs.writeFileSync(DIR + f, out);
  console.log(f.padEnd(15), "สคริปต์", n, "บล็อก · ลบคอมเมนต์", rem, "· escape สตริง", esc, "· ขนาด", src.length, "→", out.length);
}
console.log(bad ? "ยังมีจุดค้าง " + bad + " บล็อก — ดูด้านบน" : "สะอาด: ไม่มี // หรือ /* เหลือในสคริปต์ใด ๆ");
process.exit(bad ? 1 : 0);

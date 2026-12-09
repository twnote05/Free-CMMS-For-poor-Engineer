/* รวมเนื้อหาทัวร์รายหน้า tools/tour_pages/*.json เข้า TOUR_PAGES ใน src/Tour.html (ระหว่าง TOUR_PAGES_START..END)
   ไฟล์ละหนึ่งหน้า: { "tab": "inv", "roles": [...], "steps": [ { sel, dynamic, sub, roles, th, ... } ] }
   ช่องที่ใช้เฉพาะตอนร่าง (src, pending, note) ถูกตัดออกก่อนฝัง
   ใช้: node tools/merge_tour_pages.js */
const fs = require("fs"), path = require("path");
const dir = "tools/tour_pages";
const ORDER = ["issue", "inv", "assets", "recv", "count", "reports", "labels", "settings"];
const pages = {};
const conv = (arr) => arr.filter((s) => !s.pending).map((s) => {
  const o = { sel: s.sel };
  if (s.dynamic) o.dynamic = true;
  if (s.sub) o.sub = s.sub;
  if (s.roles) o.roles = s.roles;
  o.th = s.th;
  return o;
});
fs.readdirSync(dir).filter((f) => f.endsWith(".json")).forEach((f) => {
  const j = JSON.parse(fs.readFileSync(path.join(dir, f), "utf8"));
  if (!j.tab || !Array.isArray(j.steps)) throw new Error(f + ": ต้องมี tab และ steps");
  if (pages[j.tab]) { pages[j.tab].steps = pages[j.tab].steps.concat(conv(j.steps)); return; }   /* หลายไฟล์ต่อหนึ่งแท็บ = ต่อท้ายตามชื่อไฟล์ */
  pages[j.tab] = {
    roles: j.roles,
    steps: conv(j.steps)
  };
});
const keys = ORDER.filter((k) => pages[k]).concat(Object.keys(pages).filter((k) => ORDER.indexOf(k) < 0));
const lines = keys.map((k) => {
  const p = pages[k];
  return "  " + JSON.stringify(k) + ": { \"roles\": " + JSON.stringify(p.roles) + ", \"steps\": [\n" +
    p.steps.map((s) => "    " + JSON.stringify(s)).join(",\n") + "\n  ] }";
});
const body = "const TOUR_PAGES = {\n" + lines.join(",\n") + "\n};\n";
let t = fs.readFileSync("src/Tour.html", "utf8");
const a = t.indexOf("/* @@TOUR_PAGES_START@@ */"), b = t.indexOf("/* @@TOUR_PAGES_END@@ */");
if (a < 0 || b < 0) throw new Error("ไม่เจอหลักเขต TOUR_PAGES ใน src/Tour.html");
t = t.slice(0, a) + "/* @@TOUR_PAGES_START@@ */\n" + body + t.slice(b);
fs.writeFileSync("src/Tour.html", t);
console.log("รวมทัวร์", keys.length, "หน้า", keys.map((k) => k + ":" + pages[k].steps.length).join(" "));

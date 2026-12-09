/* ฝังภาพนายช่างดุ๊กดิ๊ก (assets/duk-dik/*.webp) ลง src/Tour.html ระหว่างหลักเขต MASCOT_START..MASCOT_END
   Apps Script โฮสต์ไฟล์ภาพแยกไม่ได้ จึงฝังเป็นสตริงใน JS แล้วสร้าง data URI ตอนใช้
   HtmlService ลบคอมเมนต์ผิด: ตัดทุกอย่างหลังสแลชสองตัวในสตริงทิ้ง และ base64 ธรรมดามีสแลชได้ → ฝังเป็น base64url
   (ใช้ - และ _ แทน + และ /) แล้วแปลงกลับตอนรัน ห้ามมีสแลชสองตัวหรือสแลชตามด้วยดอกจันในข้อมูลที่ฝัง
   ใช้: node tools/build_tour_mascot.js */
const fs = require("fs");
const POSES = ["welcome", "thinking", "working", "success", "empty", "search", "menu", "warn", "settings", "create", "parts", "mine", "mlog", "check", "report", "qr"];
const out = {};
POSES.forEach((p) => {
  const buf = fs.readFileSync("assets/duk-dik/" + p + ".webp");
  if (buf.slice(0, 4).toString() !== "RIFF" || buf.slice(8, 12).toString() !== "WEBP") throw new Error(p + ".webp ไม่ใช่ไฟล์ WebP");
  const s = buf.toString("base64").split("+").join("-").split("/").join("_").split("=").join("");
  if (s.includes("//") || s.includes("/*") || /[^A-Za-z0-9_-]/.test(s)) throw new Error(p + " base64url มีอักขระต้องห้าม");
  out[p] = s;
});
const body = "const MASCOT = {\n" + POSES.map((p) => "  " + p + ": " + JSON.stringify(out[p])).join(",\n") + "\n};\n";
let t = fs.readFileSync("src/Tour.html", "utf8");
const a = t.indexOf("/* @@MASCOT_START@@ */"), b = t.indexOf("/* @@MASCOT_END@@ */");
if (a < 0 || b < 0) throw new Error("ไม่เจอหลักเขต MASCOT ใน src/Tour.html");
t = t.slice(0, a) + "/* @@MASCOT_START@@ */\n" + body + t.slice(b);
fs.writeFileSync("src/Tour.html", t);
console.log("ฝังนายช่างดุ๊กดิ๊ก", POSES.length, "ท่า", body.length, "ตัวอักษร");

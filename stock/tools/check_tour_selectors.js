/* ตรวจว่า selector ของทุกขั้นทัวร์ (TOUR_MENU / TOUR_CHROME / TOUR_PAGES รวม sub) มีอยู่จริงในซอร์สของหน้า
   หน้าถูกเรนเดอร์จากเทมเพลตสตริง จึงตรวจแบบสแตติก: id / class / ค่าแอตทริบิวต์ ต้องปรากฏในไฟล์
   (ค่าที่เรนเดอร์จากตัวแปร เช่น id="st-${k}" ยอมถ้าคำนำหน้าตรง) · ตรวจบนหน้าจริงต้องดูด้วยตาในเบราว์เซอร์ต่างหาก
   ใช้: node tools/check_tour_selectors.js   (ออกด้วยรหัส 1 ถ้ามีขั้นที่ selector ไม่เจอ) */
const fs = require("fs"), vm = require("vm"), path = require("path");
const src = path.join(__dirname, "..", "src");
const read = (f) => fs.readFileSync(path.join(src, f), "utf8");
const pool = ["Index.html", "App.js.html", "Admin.js.html"].map(read).join("\n");

const tour = read("Tour.html");
const js = tour.slice(tour.indexOf("<script>") + 8, tour.lastIndexOf("</script>"));
const ctx = vm.createContext({ document: { addEventListener() {}, querySelector() {} }, window: { addEventListener() {}, matchMedia() { return { matches: false }; } }, S: {}, esc: String, localStorage: {} });
vm.runInContext(js + "\n;this.__T = { TOUR_MENU, TOUR_CHROME, TOUR_PAGES };", ctx);
const T = ctx.__T;

const has = (s) => pool.includes(s);
const Q = String.fromCharCode(34), A = String.fromCharCode(39), BS = String.fromCharCode(92);
/* ค่าที่เรนเดอร์จากตัวแปร: name="st-${k}" · name="${g}" — ยอมถ้าคำนำหน้า (ตัดที่ - หรือ _) ตรงแล้วตามด้วย ${ */
const dyn = (name, val) => {
  for (let i = val.length; i > 0; i--) {
    const pre = val.slice(0, i);
    if (i < val.length && !/[-_.]$/.test(pre)) continue;
    if (has(name + "=" + Q + pre + "${") || has(name + "=" + Q + pre + Q + " +")) return true;
  }
  return has(name + "=" + Q + "${");
};
const ATTR = /^\[([\w-]+)(\^=|\$=|\*=|=)?(?:"([^"]*)"|'([^']*)')?\]$/;
function bad(sel) {
  const miss = [];
  const rest = sel.replace(/\[(?:[^\]'"]|'[^']*'|"[^"]*")*\]/g, (m) => {
    const r = ATTR.exec(m);
    if (!r) { miss.push(m); return " "; }
    const name = r[1], op = r[2], val = r[3] !== undefined ? r[3] : r[4];
    if (!op) { if (!has(name)) miss.push(m); return " "; }
    if (!has(name + "=" + Q + val) && !has(name + "=" + A + val) && !has(name + "=" + BS + Q + val) && !dyn(name, val)) miss.push(m);
    return " ";
  });
  (rest.match(/#[\w-]+/g) || []).forEach((t) => {
    const id = t.slice(1);
    if (!has("id=" + Q + id + Q) && !has("id=" + A + id + A) && !has("id: " + A + id + A) && !has("id=" + BS + Q + id) && !dyn("id", id)) miss.push(t);
  });
  (rest.match(/\.[\w-]+/g) || []).forEach((t) => {
    const c = t.slice(1);
    const re = new RegExp("class[^=]*=[^>]*[\" ]" + c.replace(/-/g, "\\-") + "[\" ]");
    if (!re.test(pool) && !has(A + c + A) && !has(" " + c + " ")) miss.push(t);
  });
  return miss;
}

let steps = 0, fails = 0;
const report = (where, sel, miss) => { fails++; console.log("✗ " + where + "  " + sel + "  ไม่เจอ: " + miss.join(" ")); };
T.TOUR_MENU.concat(T.TOUR_CHROME).forEach((s, i) => {
  steps++;
  const m = bad(s.sel);
  if (m.length) report("เมนู/หัวจอ #" + i, s.sel, m);
});
Object.keys(T.TOUR_PAGES).forEach((tab) => {
  T.TOUR_PAGES[tab].steps.forEach((s, i) => {
    steps++;
    const m = bad(s.sel);
    if (m.length) report(tab + " #" + (i + 1), s.sel, m);
    if (s.sub) { steps++; const n = bad(s.sub); if (n.length) report(tab + " #" + (i + 1) + " sub", s.sub, n); }
  });
});
console.log("steps " + steps + " bad " + fails);
process.exit(fails ? 1 : 0);

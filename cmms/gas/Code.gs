/*! Free CMMS for poor engineers — https://github.com/twnote05/Free-CMMS-For-poor-Engineer
 *  Required Notice: Copyright 2026 IE จอมขี้เกียจ
 *  PolyForm Noncommercial 1.0.0 — ห้ามใช้เชิงพาณิชย์ · ดู LICENSE.md
 */
/**
 * ระบบแจ้งซ่อมบำรุง — YOUR COMPANY
 * Google Apps Script: Sheet เป็นฐานข้อมูล, Drive เก็บรูป, GAS เสิร์ฟหน้าเว็บเอง
 * ฉบับปรับปรุงความปลอดภัยและประสิทธิภาพ (Rev.2)
 *
 * ── ติดตั้งครั้งเดียว ──────────────────────────────────────────────
 * 1) Project Settings > Script Properties เพิ่ม 4 ตัว
 *      SHEET_ID           = id ของ Google Sheet (จาก URL .../d/<SHEET_ID>/edit)
 *      DRIVE_FOLDER_ID    = id ของโฟลเดอร์ใน Drive ที่จะเก็บรูป
 *      DASHBOARD_PASSWORD = รหัสผ่านเปิด Dashboard/Export
 *      AUTH_SECRET        = ข้อความสุ่มยาว ๆ (รัน makeSecret() แล้วคัดลอกมา)
 * 2) รัน setup()        → สร้างชีตและหัวคอลัมน์
 * 3) รัน setupTriggers() → ตั้งแจ้งเตือนรายวันและออกใบ PM อัตโนมัติ
 * 4) Deploy > New deployment > Web app
 *      Execute as: Me    |    Who has access: Anyone
 *
 * ⚠️ Rev.2 เปลี่ยน signature ของ apiUpdateTicket เป็น (token, ticketId, changes)
 *    ต้องแก้ app.html ให้ส่ง token ด้วย — ดูหมายเหตุท้ายไฟล์
 * ─────────────────────────────────────────────────────────────────
 */

var SHEET_MAIN     = 'Sheet1';
var SHEET_PM       = 'PM รายเดือน';
var SHEET_MACHINES = 'ทะเบียนเครื่องจักร';
var SHEET_PMPLAN   = 'แผน PM';
var PMPLAN_HEAD = ['เครื่องจักร', 'งาน PM', 'รอบ (วัน)', 'ทำครั้งล่าสุด', 'ผู้รับผิดชอบ', 'ใช้งาน',
                   'ประเภทงาน', 'ชั่วโมงที่วางแผน', 'หัวข้อตรวจ'];
var SHEET_CONFIG   = 'ตั้งค่า';
var SHEET_USERS    = 'Users';           // ชื่อ/คอลัมน์ตรงกับ Auth.gs ของโปรเจค Stock อะไหล่
var SHEET_CHECK    = 'Daily Check';     // ชีตคำตอบของ Google Form เช็คชีตประจำวัน
var SHEET_AUDIT    = 'Audit';           // บันทึกการแก้ไขย้อนหลัง
var SHEET_HOLIDAY  = 'วันหยุด';         // วันหยุดของโรงงาน — ไม่ใช่วันหยุดราชการเสมอไป
var SHEET_CHECKMAP = 'เช็คชีต-เครื่องจักร';   // ชีตคำตอบใบไหน = เครื่องอะไรในทะเบียน

/* หัวคอลัมน์ Sheet1 — เรียงให้ตรงกับไฟล์ แจ้งซ่อม.xlsx เดิม */
var HEADERS = [
  'ลำดับ', 'เวลาแจ้ง', 'วันที่แจ้ง', 'ฝ่าย', 'ผู้แจ้ง', 'ลักษณะงาน', 'เครื่องจักร',
  'ระบุรายละเอียด', 'สาเหตุ', 'ระบุความต้องการ', 'หมายเลขแจ้งซ่อม', 'ค่าใช้จ่าย', 'เลขที่ PR',
  'สถานะ', 'สถานะ (ละเอียด)', 'ลำดับความสำคัญ', 'กำหนดเสร็จ', 'ผู้รับผิดชอบ',
  'เริ่มซ่อม', 'เวลาซ่อมจบ', 'ผู้เข้าซ่อม', 'การซ่อม', 'ใช้เวลา',
  'ผู้ตรวจรับงาน', 'วันที่ตรวจรับ', 'ผลการตรวจรับ', 'สาเหตุที่ส่งกลับแก้ไข',
  'จำนวนครั้งที่ส่งกลับ', 'ประเภท', 'รูป',
  'ผู้รับซ่อมภายนอก', 'กำหนดรับคืน', 'เหตุผลที่ยกเลิก',
  'เครื่องหยุดเดิน', 'รหัสสาเหตุ', 'อะไหล่ที่ใช้',
  'รายการค่าใช้จ่าย',  // ต่อท้ายเสมอ — รัน upgradeSheet() เพื่อเติมให้ชีตที่มีอยู่แล้ว
  'ชิ้นส่วนที่เสีย',   // "รหัสแผนภาพ#เลขที่ · ชื่อ" จากหน้าแผนภาพอะไหล่ ดู partRefStamp_
  'ใบต้นทาง'          // ใบอะไหล่ที่แยกออกจากใบซ่อมเครื่อง — จำไว้ว่ามาจากใบไหน (ดู apiPartOut)
];

var AUDIT_HEADERS = ['เวลา', 'ผู้ใช้', 'การกระทำ', 'หมายเลขแจ้งซ่อม', 'ฟิลด์', 'ค่าเดิม', 'ค่าใหม่'];

/* เก้าคอลัมน์แรกเรียงตรงกับ Auth.gs ของโปรเจคระบบ Stock อะไหล่ (US ด้านล่าง) ห้ามสลับ
   "ชื่อเดิมที่เคยใช้" ต่อท้ายเป็นคอลัมน์ที่ 10 จึงไม่กระทบ index เดิม

   ช่อง "ผู้เข้าซ่อม" เคยเป็นข้อความพิมพ์เองอิสระ ชื่อคนเดียวกันจึงกระจายเป็นหลายแบบ
   ("ชล" / "ช่างชล" / "ชล+ตั้ม") ซึ่งเป็นปัญหาเดียวกับชื่อเครื่องจักรที่แตก 117 แบบ
   แก้ด้วยวิธีเดียวกัน: ชิปให้กดเลือกที่หน้าจอ + ตารางชื่อเดิมไว้กู้ข้อมูลเก่า */
var USERS_HEAD = ['อีเมล', 'ชื่อ-นามสกุล', 'บทบาท', 'ใช้งาน', 'PIN', 'SALT',
                  'FAILED', 'LOCKED', 'รูป', 'ชื่อเดิมที่เคยใช้', 'สถานีประจำ', 'สิทธิ์เสริม'];

/* ═══ ช่างเทคนิคประจำสถานี ═══
   ของจริงไม่ได้แบ่งเป็น "ช่างคนนี้ดูเครื่องนี้" แต่แบ่งเป็นกลุ่มเครื่องตามสายงาน
     ช่าง Ext      -> Extrusion 80 · 92 · 110 · Hot and Coolmix 2 · 3
     ช่าง UV       -> UV 2
     ช่าง Cut Slot -> Sloted 1 · 2 · Tranfer 1 · 3
     ช่าง XPE      -> XPE 1 · 2

   ผูกสองทาง: คนมีคอลัมน์ "สถานีประจำ" ในชีต Users ·
   เครื่องใช้คอลัมน์ "ผู้ดูแล" ในทะเบียนเครื่องจักรที่มีอยู่แล้ว ใส่ชื่อสถานีลงไปตรง ๆ
   ไม่เพิ่มคอลัมน์ให้ทะเบียน เพราะ "ผู้ดูแล" คือความหมายนี้อยู่แล้ว และส่งถึงหน้าเว็บอยู่แล้ว */
/** สถานีทั้งหมด — อ่านจากช่อง "ผู้ดูแล" ในทะเบียนเครื่องจักร

    เคยพิมพ์รายชื่อตายไว้ในโค้ด ('ช่าง Ext' ฯลฯ) แต่ของจริงในชีตใช้ 'EXT'
    สองฝั่งจึงไม่เคยตรงกันเลย และยังมี 'MT' ที่ไม่มีในโค้ดสักคำ

    รายชื่อที่ต้องตามข้อมูลให้ทัน คือรายชื่อที่ไม่ควรอยู่ในโค้ด */
function stations_() {
  var seen = {}, out = [];
  machines_().forEach(function (m) {
    var v = String(m.owner || '').trim();
    if (v && !seen[v]) { seen[v] = 1; out.push(v); }
  });
  return out.sort();
}

var FIELD_MAP = {
  ticket_id: 'หมายเลขแจ้งซ่อม',
  created_at: 'เวลาแจ้ง',
  department: 'ฝ่าย',
  reporter: 'ผู้แจ้ง',
  work_type: 'ลักษณะงาน',
  machine_name: 'เครื่องจักร',
  description: 'ระบุรายละเอียด',
  cause: 'สาเหตุ',
  action_needed: 'ระบุความต้องการ',
  cost: 'ค่าใช้จ่าย',
  parts: 'อะไหล่ที่ใช้',
  cost_items: 'รายการค่าใช้จ่าย',
  part_ref: 'ชิ้นส่วนที่เสีย',
  pr_no: 'เลขที่ PR',
  status_legacy: 'สถานะ',
  status: 'สถานะ (ละเอียด)',
  priority: 'ลำดับความสำคัญ',
  due_at: 'กำหนดเสร็จ',
  assignee: 'ผู้รับผิดชอบ',
  started_at: 'เริ่มซ่อม',
  completed_at: 'เวลาซ่อมจบ',
  technician: 'ผู้เข้าซ่อม',
  repair_action: 'การซ่อม',
  repair_minutes: 'ใช้เวลา',
  verified_by: 'ผู้ตรวจรับงาน',
  verified_at: 'วันที่ตรวจรับ',
  verification_status: 'ผลการตรวจรับ',
  rejection_note: 'สาเหตุที่ส่งกลับแก้ไข',
  reject_count: 'จำนวนครั้งที่ส่งกลับ',
  source: 'ประเภท',
  image_url: 'รูป',
  vendor: 'ผู้รับซ่อมภายนอก',
  expect_back: 'กำหนดรับคืน',
  machine_down: 'เครื่องหยุดเดิน',
  cause_code: 'รหัสสาเหตุ',
  cancel_reason: 'เหตุผลที่ยกเลิก',
  related_id: 'ใบต้นทาง'
};

var DATE_FIELDS   = ['created_at', 'started_at', 'completed_at', 'verified_at', 'due_at', 'expect_back'];
var NUMBER_FIELDS = ['cost', 'repair_minutes', 'reject_count'];

/* ฟิลด์ที่คนไม่ได้ล็อกอินก็เห็นได้ — กรองที่ server เพราะถ้าซ่อนด้วย JS ใครเปิด DevTools ก็เห็น */
var PUBLIC_FIELDS = [
  'ticket_id', 'machine_name', 'work_type', 'description', 'cause', 'action_needed',
  'status', 'status_legacy', 'priority', 'due_at', 'assignee',
  'created_at', 'started_at', 'completed_at', 'reporter',
  'department', 'verified_by', 'verified_at', 'verification_status', 'rejection_note',
  'source', 'image_url', 'vendor', 'expect_back', 'cancel_reason', 'machine_down', 'cause_code',
  'related_id'
];

/* ฟิลด์ที่ Guest (ฝ่ายผลิต) เขียนได้ตอนตรวจรับงาน ISO เท่านั้น
   แยกออกจาก apiUpdateTicket เพราะตัวนั้นบังคับล็อกอินแล้ว */
var VERIFY_FIELDS = ['verification_status', 'verified_by', 'rejection_note'];

var STATUS_DONE   = 'ซ่อมเสร็จสมบูรณ์';
var STATUS_WAIT   = 'รอฝ่ายผลิตตรวจสอบ';
var STATUS_OPEN   = 'รอซ่อม';
var STATUS_DOING  = 'กำลังซ่อม';
/* ของบางอย่างซ่อมเองไม่ได้ ต้องส่งออกไปข้างนอกหรือส่งเคลม ซึ่งกินเวลาเป็นสัปดาห์
   เดิมใบพวกนี้ค้างอยู่ที่ "กำลังซ่อม" ทำให้ MTTR เพี้ยนและไม่มีใครรู้ว่าของอยู่ที่ไหน
   แยกสถานะออกมาพร้อมช่อง "ผู้รับซ่อมภายนอก" กับ "กำหนดรับคืน" จะได้ตามของถูกที่ */
var STATUS_OUT    = 'ส่งซ่อมภายนอก';
/* ใบที่แจ้งผิด แจ้งซ้ำ หรือยกเลิกกลางทาง เดิมไม่มีทางปิดนอกจากลากผ่านขั้นตอนตรวจรับทั้งชุด
   ซึ่งไม่มีใครทำ ใบพวกนี้จึงค้างเป็น "งานค้าง" ตลอดไปและทำให้ตัวเลขทุกตัวเพี้ยน

   เลือก "เปลี่ยนสถานะ" ไม่ใช่ "ลบแถว" เพราะ ISO ต้องตามรอยได้ว่าใบนี้เคยมีอยู่และใครสั่งยกเลิก
   กู้คืนได้ตลอดด้วยการเปลี่ยนสถานะกลับ ข้อมูลไม่เคยหายไปจากชีต */
var STATUS_CANCEL = 'ยกเลิก';
/* ใบอะไหล่ — เคสที่แยกออกจากใบซ่อมเครื่อง "โดยตั้งใจให้ไม่มีชื่อเครื่อง"

   เคสจริงที่ทำให้ต้องมี: อะไหล่เสีย → ช่างเปลี่ยนของทดแทน → เครื่องเดินได้ใน 5 นาที
   แต่ของที่ถอดออกต้องส่งร้านนอก ซึ่งใช้เวลาหลายสัปดาห์

   ถ้าใช้ใบเดิม ใบนั้นต้องเปิดค้างรอของกลับมา แล้วตัวเลขอัตโนมัติเพี้ยนทั้งชุด —
   เวลาหยุดเครื่องของใบนั้นยาวเป็นสัปดาห์ทั้งที่เครื่องเดินไปนานแล้ว

   ใบใหม่จึงไม่มีชื่อเครื่อง: สถิติรายเครื่อง ซ่อมซ้ำ %Breakdown และ MTTR ของเครื่อง
   ไม่นับมันอยู่แล้ว — แต่ยังอยู่ในรายการงานค้างและกระดิ่งเตือนกำหนดรับคืน
   เพราะยังมีของต้องตามอยู่จริง (ตั้งชื่อให้ตรงกับ PART_WORK ใน app.html) */
var WORK_PART = 'งานอะไหล่ (ส่งซ่อมภายนอก)';

var MAX_IMAGE_BYTES = 6 * 1024 * 1024;   // 6MB — กันคนอัปรูปจากกล้องมือถือเต็มความละเอียด

/* ระดับความสำคัญ + เวลาที่ต้องปิดงาน (ชม.)
   เดิมใช้ SLA ค่าเดียวกับทุกใบ ซึ่งไม่จริง — ไฟดับทั้งไลน์กับหลอดไฟเสียไม่ควรมีกำหนดเท่ากัน
   ปรับชั่วโมงได้ที่ชีต "ตั้งค่า" */
var PRIORITIES = [
  { key: 'วิกฤต',      hours: 4,   note: 'เครื่องหยุดผลิต / ไม่ปลอดภัย' },
  { key: 'ด่วน',       hours: 24,  note: 'ผลิตได้แต่เสี่ยงเสียหายเพิ่ม' },
  { key: 'ปกติ',       hours: 72,  note: 'ยังผลิตได้ตามปกติ' },
  { key: 'ไม่เร่งด่วน', hours: 168, note: 'งานปรับปรุง ทำเมื่อว่าง' }
];
var PRIORITY_DEFAULT = 'ปกติ';

/* ความต้องการของผู้แจ้ง — เดิมเป็นช่องพิมพ์อิสระ กรอกจริงแค่ 26 จาก 334 ใบ
   ทำเป็นตัวเลือกเพื่อให้นับสถิติได้ว่ามีงานกี่ใบที่หน้างานจัดการกันเองได้
   แก้รายการที่นี่ที่เดียว ฝั่งหน้าเว็บดึงไปสร้างดรอปดาวน์เอง */
var ACTION_NEEDED = ['ซ่อมเอง', 'ต้องการเรียกช่างซ่อมบำรุง'];

/* ผู้แจ้งเป็นคนบอกเองว่าเครื่องหยุดไหม ไม่ใช่ให้ระบบเดาจากสถานะใบ
   เขายืนอยู่หน้าเครื่องตอนกรอก ไม่มีใครรู้ดีกว่านั้น — และ "มีใบแต่เครื่องยังเดินได้"
   เป็นเรื่องปกติในโรงงาน การอนุมานจากสถานะใบจึงให้ตัวเลขที่ดูน่าเชื่อแต่ผิด */
/* ═══ รหัสสาเหตุ ═══
   ช่อง "สาเหตุ" เป็นข้อความอิสระ ซึ่งแปลว่าทำ Pareto ตาม failure mode ไม่ได้เลย
   และ Pareto ตาม failure mode คือฐานของ RCA กับ FMEA ทั้งหมด
   ระบบจึงตอบได้แค่ "เครื่องไหนเสียบ่อย" ไม่มีวันตอบว่า "เสียเพราะอะไรบ่อย"

   คนเลือกรหัสคือ "ช่างตอนปิดงาน" ไม่ใช่ "ผู้แจ้งตอนเปิดใบ" — ผู้แจ้งเห็นแค่อาการ
   ช่างคือคนเดียวที่รู้สาเหตุจริงหลังรื้อออกมาดูแล้ว

   แก้รายการได้จากชีต "ตั้งค่า" ช่อง "รหัสสาเหตุ" คั่นด้วยจุลภาค ไม่ต้องรอคนแก้โค้ด
   แต่ต้องระวัง — ลบรหัสที่เคยใช้ไปแล้ว ใบเก่าจะอ้างรหัสที่ไม่มีในรายการ
   ระบบยังแสดงผลได้ปกติ แค่แก้ใบนั้นต่อไม่ได้จนกว่าจะเลือกรหัสใหม่ */
var CAUSE_CODES_DEFAULT = [
  'ลูกปืน/แบริ่ง', 'มอเตอร์/เกียร์', 'ระบบไฟฟ้า/คอนโทรล', 'PLC/โปรแกรม/จอ',
  'เซนเซอร์/สวิตช์', 'ลม/ไฮดรอลิก/วาล์ว', 'สายพาน/โซ่/คัปปลิ้ง',
  'ฮีตเตอร์/ระบบทำความร้อน', 'ระบบหล่อเย็น/น้ำ', 'ใบมีด/ชุดตัด', 'แม่พิมพ์/ดาย',
  'โครงสร้าง/ท่อ/รั่วซึม', 'ชิ้นงานติด/อุดตัน', 'ตั้งค่า/ใช้งานผิดวิธี',
  'สึกหรอตามอายุ', 'อื่น ๆ'
];

function causeCodes_() {
  var raw = String(cfg_('รหัสสาเหตุ', '')).trim();
  if (!raw) return CAUSE_CODES_DEFAULT;
  var list = raw.split(',').map(function (x) { return x.trim(); }).filter(String);
  return list.length ? list : CAUSE_CODES_DEFAULT;
}

/* คำค้น -> รหัสสาเหตุ สำหรับ "เสนอ" รหัสให้ใบเก่าที่ยังไม่มี
   ย้ำว่าเสนอ ไม่ใช่เขียนให้ — คนต้องกดยืนยันทุกใบ
   เขียนทับข้อมูลจริงด้วยการเดาจากคำค้น คือการสร้างข้อมูลปลอมที่ดูน่าเชื่อ
   ซึ่งแย่กว่าช่องว่าง เพราะช่องว่างยังรู้ว่าไม่รู้

   เรียงจากเฉพาะเจาะจงไปกว้าง ตัวแรกที่เจอชนะ — "ปั๊มลมรั่ว" ต้องได้ลม ไม่ใช่รั่วซึม */
var CAUSE_HINTS = [
  ['ลูกปืน/แบริ่ง',          ['ลูกปืน', 'แบริ่ง', 'bearing']],
  ['ใบมีด/ชุดตัด',           ['ใบมีด', 'ใบเลื่อย', 'คมตัด', 'blade', 'ชุดตัด']],
  ['แม่พิมพ์/ดาย',           ['แม่พิมพ์', 'ดาย', 'mold', 'die', 't-die']],
  ['ฮีตเตอร์/ระบบทำความร้อน', ['ฮีตเตอร์', 'heater', 'ความร้อน', 'อุณหภูมิ', 'เทอร์โม']],
  ['ระบบหล่อเย็น/น้ำ',        ['หล่อเย็น', 'ชิลเลอร์', 'chiller', 'คูลลิ่ง', 'น้ำหล่อ', 'ปั๊มน้ำ']],
  ['ลม/ไฮดรอลิก/วาล์ว',      ['ลม', 'นิวเมติก', 'ไฮดรอลิก', 'วาล์ว', 'กระบอก', 'โซลินอยด์', 'คอมเพรสเซอร์']],
  ['สายพาน/โซ่/คัปปลิ้ง',     ['สายพาน', 'โซ่', 'คัปปลิ้ง', 'พูเลย์', 'เฟือง']],
  ['PLC/โปรแกรม/จอ',         ['plc', 'โปรแกรม', 'จอ', 'หน้าจอ', 'ทัชสกรีน', 'hmi', 'อินเวอร์เตอร์']],
  ['เซนเซอร์/สวิตช์',         ['เซนเซอร์', 'sensor', 'สวิตช์', 'ลิมิต', 'พร็อกซ์']],
  ['ระบบไฟฟ้า/คอนโทรล',      ['เบรกเกอร์', 'แมคเนติค', 'ไฟฟ้า', 'สายไฟ', 'ตู้คอนโทรล', 'ไฟดับ', 'ช็อต', 'ฟิวส์']],
  ['มอเตอร์/เกียร์',          ['มอเตอร์', 'motor', 'เกียร์', 'ขดลวด', 'โบร์เวอร์', 'blower']],
  ['ชิ้นงานติด/อุดตัน',       ['ติด', 'อุดตัน', 'ตัน', 'ค้าง', 'กรองตัน', 'ถุงกรอง']],
  ['ตั้งค่า/ใช้งานผิดวิธี',    ['ตั้งค่า', 'อะลายเม้น', 'ตั้งศูนย์', 'ปรับตั้ง', 'เซ็ตค่า']],
  ['โครงสร้าง/ท่อ/รั่วซึม',   ['รั่ว', 'ซึม', 'ท่อ', 'แตก', 'ร้าว', 'เชื่อม']],
  ['สึกหรอตามอายุ',          ['สึก', 'หมดอายุ', 'เสื่อม', 'ครบอายุ']]
];

function suggestCause_(text) {
  var s = String(text || '').toLowerCase();
  if (!s) return null;
  for (var i = 0; i < CAUSE_HINTS.length; i++) {
    var code = CAUSE_HINTS[i][0], words = CAUSE_HINTS[i][1];
    for (var j = 0; j < words.length; j++) {
      if (s.indexOf(words[j]) > -1) return { code: code, word: words[j] };
    }
  }
  return null;
}

/** ใบที่ยังไม่มีรหัสสาเหตุ พร้อมรหัสที่ระบบเดาให้ — คนเป็นคนตัดสิน */
function apiCauseSuggest(token, offset, limit) {
  requireAuth_(token, 'LEAD');
  var codes = causeCodes_();
  var all = rowsToObjects_().filter(function (t) {
    /* เฉพาะใบที่ซ่อมจบแล้ว — ใบที่ยังค้างอยู่ ช่างจะเลือกรหัสเองตอนส่งตรวจรับ
       ไม่ต้องมานั่งเดาแทนเขา */
    return !t.cause_code && t.status === STATUS_DONE;
  });

  var off = Math.max(0, Number(offset) || 0);
  var lim = Math.min(50, Math.max(1, Number(limit) || 25));
  var page = all.slice(off, off + lim).map(function (t) {
    var hit = suggestCause_([t.description, t.cause, t.repair_action].join(' '));
    return {
      ticket_id: t.ticket_id, machine_name: t.machine_name,
      description: truncate_(t.description), cause: truncate_(t.cause),
      repair_action: truncate_(t.repair_action), created_at: iso_(t.created_at),
      suggest: hit && codes.indexOf(hit.code) > -1 ? hit.code : '',
      word: hit ? hit.word : ''
    };
  });
  return { items: page, total: all.length, offset: off, codes: codes };
}

/** บันทึกรหัสที่คนยืนยันแล้วทีเดียวหลายใบ */
function apiCauseApply(token, items) {
  var user = requireAuth_(token, 'LEAD');
  items = items || [];
  if (!items.length) return { ok: true, saved: 0 };
  if (items.length > 50) throw new Error('บันทึกได้ครั้งละไม่เกิน 50 ใบ');

  var codes = causeCodes_();
  var saved = 0, failed = [];
  items.forEach(function (it) {
    if (!it) return;
    var code = String(it.cause_code || '').trim();
    if (!code || codes.indexOf(code) === -1) return;      // ข้ามใบที่ยังไม่เลือก
    /* ห่อทีละใบ — เดิมใบเดียวพังแล้วโยนออกกลางคัน ใบที่บันทึกไปแล้วก่อนหน้าก็บันทึกไปจริง
       แต่หน้าเว็บได้ error อย่างเดียว ไม่รู้ว่าสำเร็จไปแล้วกี่ใบ แล้วกดซ้ำทั้งชุด */
    try {
      updateTicketInternal_(String(it.ticket_id), { cause_code: code }, {
        action: 'ติดรหัสสาเหตุย้อนหลัง',
        who: user.name + ' (' + user.role + ')',
        quiet: true                                        // งานจัดข้อมูล ไม่ต้องยิงเมลหาใคร
      });
      saved++;
    } catch (e) {
      failed.push(String(it.ticket_id) + ': ' + e.message);
    }
  });
  return { ok: true, saved: saved, failed: failed };
}

var MACHINE_DOWN_YES = 'หยุดเดิน';
var MACHINE_DOWN_NO  = 'เดินต่อได้';
var MACHINE_DOWN     = [MACHINE_DOWN_YES, MACHINE_DOWN_NO];

/** งานอาคาร ห้องน้ำ ประตู ไฟถนน ไม่มีเครื่องจักรให้เลือก — บังคับเฉพาะงานที่เป็นเครื่องจักรจริง
 *  (ของเดิมบังคับทุกใบ ทำให้งานกลุ่มนี้ซึ่งเป็น 23% ของทั้งหมด แจ้งเข้าระบบไม่ได้เลย) */
function needsMachine_(workType) {
  return String(workType || '').indexOf('เครื่องจักร') > -1;
}

function slaHoursFor_(priority) {
  for (var i = 0; i < PRIORITIES.length; i++) {
    if (PRIORITIES[i].key === priority) {
      return Number(cfg_('SLA ' + PRIORITIES[i].key, PRIORITIES[i].hours)) || PRIORITIES[i].hours;
    }
  }
  return Number(cfg_('SLA ' + PRIORITY_DEFAULT, 72)) || 72;
}

function dueFrom_(createdAt, priority) {
  var base = createdAt instanceof Date ? createdAt : new Date(createdAt || Date.now());
  return new Date(base.getTime() + slaHoursFor_(priority) * 3600 * 1000);
}

/* ─────────── หน้าเว็บ ─────────── */

function doGet(e) {
  /* ผังโรงงานเป็นหน้าแยก ไม่ใช่แท็บในหน้าเดิม — มันเป็น SVG เต็มจอที่กินทั้งความกว้าง
     ยัดรวมหน้าเดียวแล้วเปิดบนมือถือไม่ไหว และเป็นหน้าที่เปิดค้างไว้บนจอหน้าโรงงาน
     คนละอายุการใช้งานกับหน้าแจ้งซ่อมที่เปิด ๆ ปิด ๆ */
  if (e && e.parameter && e.parameter.page === 'plant') {
    return HtmlService.createTemplateFromFile('plant').evaluate()
      .setTitle('ผังโรงงาน — ' + String(cfg_('ชื่อบริษัท', 'YOUR COMPANY')))
      .addMetaTag('viewport', 'width=device-width, initial-scale=1')
      .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.DEFAULT);
  }

  var t = HtmlService.createTemplateFromFile('index');

  // รับชื่อเครื่องจาก QR แต่ต้องมีอยู่จริงในทะเบียนเท่านั้น
  // ถ้าส่งค่าดิบเข้า template แล้ว index.html ใช้ <?!= ?> จะกลายเป็นช่อง XSS ทันที
  var raw = (e && e.parameter && e.parameter.machine) || '';
  t.prefillMachine = whitelistMachine_(raw);

  /* ลิงก์ไปผังโรงงานต้องกดได้ตั้งแต่ยังไม่ล็อกอิน แต่ webAppUrl ที่หน้าเว็บใช้อยู่
     มาจาก apiGetConfig ซึ่งต้องมี token — ตอนยังไม่ล็อกอินจึงเป็นค่าว่าง
     ส่งมาทาง template แทน ไม่ต้องเพิ่ม endpoint ใหม่ และ location.href ใช้ไม่ได้
     เพราะหน้านี้รันใน iframe ของ Apps Script ซึ่งเป็นคนละโดเมนกับ /exec */
  t.plantUrl = ScriptApp.getService().getUrl() + '?page=plant';

  /* ชื่อระบบอ่านจากชีต ตั้งค่า — โรงงานอื่นตั้งชื่อเองได้โดยไม่ต้องแก้โค้ด
     ส่งทาง template เพราะหัวเมนูต้องโชว์ก่อนล็อกอิน (apiGetConfig ต้องมี token) */
  t.systemName = String(cfg_('ชื่อระบบ', 'EngineerHub'));

  /* ธีมเทศกาล: สวิตช์ปิดทั้งระบบ + รหัสบังคับไว้ทดสอบ — ส่งทาง template เพราะต้องรู้ก่อนล็อกอิน · รหัสผ่านรูปแบบตายตัวเท่านั้น (ไม่ส่งค่าดิบเข้า template) */
  t.keepDays = String(keepDays_());
  t.festOn = String(cfg_('ธีมเทศกาล', 'ใช่')).trim() === 'ไม่' ? '' : '1';
  t.festForce = /^[a-z]{2,12}$/.test(String(cfg_('ธีมเทศกาลทดสอบ', '')).trim()) ? String(cfg_('ธีมเทศกาลทดสอบ', '')).trim() : '';

  /* โหมดทีวี: ?tv=1 · คีย์ลิงก์อ่านอย่างเดียวอยู่ใน ?k= (รูปแบบตายตัว ไม่ผ่านรูปแบบ = ทิ้ง ไม่ส่งค่าดิบเข้า template) */
  var q = (e && e.parameter) || {};
  t.tvFlag = String(q.tv || '') === '1' ? '1' : '';
  t.tvKey = /^tv[0-9a-f]{32}$/.test(String(q.k || '')) ? String(q.k) : '';

  return t.evaluate()
    .setTitle(t.systemName + ' — ' + String(cfg_('ชื่อบริษัท', 'YOUR COMPANY')))
    /* ทีวี: WebView ของทีวีที่ความหนาแน่นจอ 2 เห็นหน้าเว็บกว้างแค่ 960px ถ้าไม่บอก — ตั้งความกว้าง 1920 (ห้ามใส่ initial-scale เพราะมันล็อกซูมจนไม่พอดีจอ) เฉพาะ ?tv=1 หน้าเว็บคอม/มือถือไม่เปลี่ยน */
    .addMetaTag('viewport', t.tvFlag === '1' ? 'width=1920' : 'width=device-width, initial-scale=1')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.DEFAULT);
}

/** คืนชื่อมาตรฐานถ้าหาเจอในทะเบียน (เทียบได้ทั้งรหัสเครื่อง/ชื่อ/ชื่อเดิม) ไม่เจอคืนค่าว่าง */
function whitelistMachine_(raw) {
  var key = String(raw || '').trim();
  if (!key) return '';
  var list = machines_();
  for (var i = 0; i < list.length; i++) {
    if (list[i].code && list[i].code.toLowerCase() === key.toLowerCase()) return list[i].name;
  }
  var c = canonical_(key);
  for (var j = 0; j < list.length; j++) if (list[j].name === c) return c;
  return '';
}

function include(name) {
  return HtmlService.createHtmlOutputFromFile(name).getContent();
}

/* ─────────── ตัวช่วย ─────────── */

function prop_(key) {
  return PropertiesService.getScriptProperties().getProperty(key) || '';
}

/* ═══════════ รหัสไฟล์/โฟลเดอร์ของ Google ═══════════
   คนตั้งค่าไม่ได้ก๊อปรหัสเปล่ามาวาง เขากด "คัดลอกลิงก์" แล้ววางทั้งลิงก์
   ซึ่งได้ค่าหน้าตาแบบนี้ลงไปใน Script Properties

     1AbCdEfGhIjKlMnOpQrStUvWxYz012345?usp=drive_link
     https://drive.google.com/drive/folders/1Pxv...?usp=sharing

   DriveApp.getFolderById() ปฏิเสธทั้งสองแบบ แล้วโยน "รหัสไฟล์หรือโฟลเดอร์ไม่ถูกต้อง"
   ซึ่งเป็นข้อความที่อ่านแล้วไม่มีทางเดาได้ว่าต้องไปแก้ตรงไหน

   แก้ที่ตัวอ่านค่าครั้งเดียว ไม่ใช่ไปไล่บอกทุกคนให้ตัด ?usp ออกเอง
   เพราะคนตั้งค่าใหม่ในอีกสองปีก็จะวางลิงก์แบบเดิมอีก */
function driveId_(raw) {
  var v = String(raw == null ? '' : raw).trim();
  if (!v) return '';
  /* รหัสของ Google ยาว 25 ตัวขึ้นไปและมีแค่ A-Z a-z 0-9 _ -
     ชื่อโดเมนกับ path มีจุดและทับคั่นอยู่แล้ว จึงไม่โดนจับไปด้วย */
  var m = /[-\w]{25,}/.exec(v);
  return m ? m[0] : v.split(/[?#]/)[0];
}

function ss_() {
  var id = driveId_(prop_('SHEET_ID'));
  if (!id) throw new Error('ยังไม่ได้ตั้งค่า SHEET_ID ใน Script Properties');
  return SpreadsheetApp.openById(id);
}

function sheet_(name) {
  var sh = ss_().getSheetByName(name);
  if (!sh) throw new Error('ไม่พบชีต "' + name + '" — ลองรัน setup() ก่อน');
  return sh;
}

/** อ่านทั้งชีตเป็น array ของ object โดยใช้แถวแรกเป็นชื่อคีย์ */
function readSheet_(name) {
  var sh = sheet_(name);
  if (sh.getLastRow() < 2) return [];
  var values = sh.getDataRange().getValues();
  var head = values.shift();
  return values.map(function (r) {
    var o = {};
    head.forEach(function (h, i) { if (h) o[h] = r[i]; });
    return o;
  });
}

/** "ใช้งานอยู่ไหม" — รับได้ทั้ง boolean จาก checkbox และข้อความ 'ใช่'/'ไม่'
    เดิมชีต Users เช็ค !== false ส่วนทะเบียนเครื่องเช็ค !== 'ไม่' ทำให้ปิดคนละแบบ */
function isActive_(v) {
  if (v === true) return true;
  if (v === false) return false;
  var s = String(v == null ? '' : v).trim().toLowerCase();
  if (!s) return true;                       // เว้นว่าง = ถือว่ายังใช้งาน (ตามพฤติกรรมเดิม)
  return ['ไม่', 'no', 'n', 'false', '0', 'ปิด', 'ยกเลิก', 'inactive'].indexOf(s) === -1;
}

/** บทบาทจากชีต Users: ตัดช่องว่าง · ตัวใหญ่ · ว่าง = TECH — ใช้ที่เดียวกันทุกจุด (ล็อกอิน/สิทธิ์สด/รายชื่อทีม) */
function roleOf_(v) { return String(v == null ? '' : v).trim().toUpperCase() || 'TECH'; }
function knownRole_(r) { return r === 'TV' || Object.prototype.hasOwnProperty.call(RANK, r); }

function makeSecret() {
  var s = Utilities.getUuid() + Utilities.getUuid();
  Logger.log(s);
  return s;
}

function hmac_(msg) {
  var secret = prop_('AUTH_SECRET');
  if (!secret) throw new Error('ยังไม่ได้ตั้งค่า AUTH_SECRET ใน Script Properties');
  return Utilities.computeHmacSha256Signature(String(msg), secret)
    .map(function (b) { return ('0' + (b & 0xff).toString(16)).slice(-2); }).join('');
}

/* token เดี๋ยวนี้เป็น base64(JSON).hmac ไม่ใช่ timestamp.hmac แบบเดิมแล้ว
   ถ้ายังเทียบ Number(parts[0]) จะได้ NaN ทุกครั้ง = หัวหน้าล็อกอินแล้วก็ยังเห็นข้อมูลแบบ public */
function verify_(token) {
  var u = userFromToken_(token);
  if (!u) return false;
  if (String(u.email || '').indexOf(TV_PREFIX) === 0) return !!tvLinkLive_(String(u.email).slice(TV_PREFIX.length));   // ลิงก์ทีวี: เพิกถอนแล้วตัดทันที
  var all = usersNow_();                      // อ่านชีตไม่ได้ = ไม่ล็อกทั้งโรงงานออก (ตามที่ requireAuth_ ทำ)
  if (all) {
    var now = all[String(u.email || '').trim().toLowerCase()];
    if (!now || !now.active) return false;    // บัญชีถูกปิด/ลบแล้ว token เดิมต้องไม่เห็นข้อมูลเต็มอีก
    if (u.fp && u.fp !== now.fp) return false; // เปลี่ยน/รีเซ็ต PIN แล้ว token ที่ค้างไว้หมดสิทธิ์
  }
  return true;
}

var CACHE_KEY_USERS = 'usersnow_v1';
var CACHE_SEC_USERS = 60;   /* สั้นกว่าแคชอื่นมาก — ปิดบัญชีแล้วต้องมีผลเกือบทันที */

/** สิทธิ์ล่าสุดของทุกคนจากชีต Users — คืน null ถ้าอ่านชีตไม่ได้

    token อายุ 8 ชม. ระหว่างนั้นหัวหน้าอาจปิดบัญชีหรือลดบทบาทไปแล้ว
    ถ้าเชื่อสิ่งที่ติดมากับ token อย่างเดียว คนที่ถูกปิดบัญชียังทำงานต่อได้อีกค่อนวัน */
function usersNow_() {
  var cache = null;
  try { cache = CacheService.getScriptCache(); } catch (e) {}
  if (cache) {
    var hit = cache.get(CACHE_KEY_USERS);
    if (hit) { try { return JSON.parse(hit); } catch (e) {} }
  }
  var map;
  try {
    map = {};
    readSheet_(SHEET_USERS).forEach(function (u) {
      var mail = String(u['อีเมล'] || '').trim().toLowerCase();
      if (!mail) return;
      map[mail] = {
        name: String(u['ชื่อ-นามสกุล'] || '').trim(),
        role: roleOf_(u['บทบาท']),
        station: String(u['สถานีประจำ'] || '').trim(),
        perms: String(u['สิทธิ์เสริม'] || '').trim(),
        active: isActive_(u['ใช้งาน']),
        fp: pinFp_(String(u['SALT'] || ''))      // ลายนิ้วมือของ salt (ไม่ใช่ salt/PIN) ไว้ตัด token ที่ค้างไว้เมื่อเปลี่ยน PIN
      };
    });
  } catch (e) { return null; }   // ชีตมีปัญหา — อย่าล็อกทั้งโรงงานออกจากระบบ
  if (cache) { try { cache.put(CACHE_KEY_USERS, JSON.stringify(map), CACHE_SEC_USERS); } catch (e) {} }
  return map;
}

/* ═══════════ ลิงก์ทีวีแบบอ่านอย่างเดียว ═══════════
   จอทีวีไม่มีคีย์บอร์ด จึงเข้าด้วยลิงก์ที่มีคีย์สุ่มแทนการพิมพ์ PIN:  <exec>?tv=1&k=tv<32 hex>
   - คีย์เป็นเลขสุ่ม ไม่ใช่รหัสผ่านของใคร · ชีต "TV-ลิงก์" เก็บแค่แฮช SHA-256 (ดูคีย์เดิมย้อนหลังไม่ได้ ถ้าหายต้องสร้างใหม่)
   - หมดอายุเอง (ค่าเริ่มต้น 90 วัน) และเพิกถอนได้ทันที (revokeTvLink หรือพิมพ์ "ใช่" ในช่อง เพิกถอน)
   - ได้แค่บทบาท TV = ดูอย่างเดียว (requireAuth_ ปฏิเสธการเขียนทุกอย่าง) · session token อายุ 6 ชม. ต่ออายุเองจากคีย์ — เพิกถอนแล้ว token ที่ค้างก็ใช้ไม่ได้ในทุกคำสั่ง
   สร้างและเพิกถอนทำจาก Apps Script editor เท่านั้น (ownerOnly_) — คีย์ตัวจริงแสดงครั้งเดียวใน Execution log */
var SHEET_TVLINK = 'TV-ลิงก์';
var TVLINK_HEAD = ['รหัส', 'ชื่อจอ', 'แฮชคีย์ (SHA-256)', 'สร้างเมื่อ', 'หมดอายุ', 'เพิกถอน', 'ใช้ล่าสุด'];
var TV_SESSION_SEC = 6 * 3600;
var TV_PREFIX = 'tv-link:';

function tvHash_(key) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(key))
    .map(function (b) { return ('0' + (b & 255).toString(16)).slice(-2); }).join('');
}

/** อ้างอิงลิงก์ในตัวตนของ token: "รหัส:แฮช 8 ตัวแรก" — รหัสถูกใช้ซ้ำ/แถวถูกแทนด้วยคีย์ใหม่ token เก่าจึงใช้ไม่ได้ */
function tvRefOf_(row) { return String(row['รหัส']) + ':' + String(row['แฮชคีย์ (SHA-256)']).slice(0, 8); }

/** ลิงก์นี้ยังใช้ได้ไหม → {id,name} หรือ null (อ่านชีตสดทุกครั้ง เพิกถอนแล้วมีผลทันที)
    เงื่อนไข: มีแถวเดียวที่รหัสตรง (รหัสซ้ำ = ปฏิเสธ ไม่เดา) · แฮชตรงกับที่ผูกใน token · ช่องเพิกถอนว่าง · หมดอายุเป็น yyyy-mm-dd ที่ยังไม่ถึง และไม่ไกลเกิน 400 วัน */
function tvLinkLive_(ref) {
  var parts = String(ref == null ? '' : ref).split(':'), id = parts[0], hp = parts[1] || '';
  var rows = partsRead_(SHEET_TVLINK).filter(function (r) { return String(r['รหัส']) === id; });
  if (rows.length !== 1) return null;
  var row = rows[0];
  if (!hp || String(row['แฮชคีย์ (SHA-256)']).slice(0, 8) !== hp) return null;
  if (String(row['เพิกถอน'] == null ? '' : row['เพิกถอน']).trim() !== '') return null;
  var e = row['หมดอายุ'], t;
  if (Object.prototype.toString.call(e) === '[object Date]') t = e.getTime();
  else { var s = String(e).trim(); t = /^20\d\d-\d\d-\d\d$/.test(s) ? Date.parse(s + 'T23:59:59+07:00') : NaN; }
  if (isNaN(t) || t < Date.now() || t > Date.now() + 400 * 864e5) return null;    // อ่านไม่ออก/ปีพุทธ/ไกลเกินไป = ถือว่าใช้ไม่ได้ ไม่เดาให้ใช้ต่อ
  return { id: id, ref: ref, name: String(row['ชื่อจอ'] || '').trim() };
}

/** เลขคอลัมน์จากแถวหัวจริงในชีต (ถ้ามีคนสลับ/แทรกคอลัมน์ ห้ามเขียนผิดช่องเงียบ ๆ) */
function tvCol_(sh, name) {
  var head = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0], i = head.indexOf(name);
  if (i < 0) throw new Error('ชีต ' + SHEET_TVLINK + ' ไม่มีคอลัมน์ "' + name + '" — ห้ามแก้แถวหัว');
  return i + 1;
}

/** รันจาก editor: createTvLink("จอโรงงานชั้น 1", 90) — คีย์ตัวจริงอยู่ใน log ครั้งเดียว */
function createTvLink(label, days) {
  ownerOnly_();
  var name = String(label == null ? '' : label).trim();
  if (!name) throw new Error('ใส่ชื่อจอ เช่น createTvLink("จอโรงงานชั้น 1", 90)');
  var d = days === undefined || days === '' ? 90 : Number(days);
  if (!isFinite(d) || d < 1 || d > 365) throw new Error('อายุลิงก์ต้อง 1–365 วัน');
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    partSheet_(SHEET_TVLINK, TVLINK_HEAD);
    var sh = sheet_(SHEET_TVLINK), max = 0;
    partsRead_(SHEET_TVLINK).forEach(function (r) { var m = /^L-(\d+)$/.exec(String(r['รหัส'])); if (m && +m[1] > max) max = +m[1]; });
    var id = 'L-' + ('00' + (max + 1)).slice(-3);
    var key = 'tv' + Utilities.getUuid().replace(/-/g, '');   // รหัสอาจถูกใช้ซ้ำเมื่อลบแถวท้ายสุด — token ผูกกับแฮชของคีย์ด้วย จึงไม่ปนกัน
    var exp = Utilities.formatDate(new Date(Date.now() + Math.floor(d) * 864e5), 'Asia/Bangkok', 'yyyy-MM-dd');
    var rg = sh.getRange(sh.getLastRow() + 1, 1, 1, TVLINK_HEAD.length);
    rg.setNumberFormat('@');
    rg.setValues([[id, name, tvHash_(key), new Date().toISOString(), exp, '', '']]);
    SpreadsheetApp.flush();
    writeAudit_('สร้างลิงก์ TV', id, [], 'เจ้าของระบบ');
    var url = ScriptApp.getService().getUrl() + '?tv=1&k=' + key;
    Logger.log('ลิงก์ ' + id + ' (' + name + ') หมดอายุ ' + exp + '\n' + url + '\n— แสดงครั้งเดียว: คัดลอกไปใส่ในแอปทีวีเดี๋ยวนี้ ระบบเก็บแค่แฮช ดูย้อนหลังไม่ได้');
    return url;
  } finally { lock.releaseLock(); }
}

/** รันจากปุ่ม "เรียกใช้" ใน editor ได้เลย (ปุ่มนั้นส่งค่าให้ฟังก์ชันไม่ได้ จึงมีตัวที่ไม่ต้องใส่ค่า) — เปลี่ยนชื่อจอ/อายุได้ที่สองค่าข้างล่าง
    หรือเรียก createTvLink("ชื่อจอ", จำนวนวัน) เองจากฟังก์ชันอื่น */
function makeTvLink() { return createTvLink('จอทีวีโรงงาน', 90); }

/** ฉุกเฉิน: เพิกถอนลิงก์ทีวีที่ยังใช้ได้ทั้งหมดในครั้งเดียว (รันจากปุ่ม "เรียกใช้" ได้) */
function revokeAllTvLinks() {
  ownerOnly_();
  var ids = [];
  partsRead_(SHEET_TVLINK).forEach(function (r) { if (tvLinkLive_(tvRefOf_(r)) && ids.indexOf(String(r['รหัส'])) < 0) ids.push(String(r['รหัส'])); });
  ids.forEach(function (id) { revokeTvLink(id); });
  return ids.length ? 'เพิกถอน ' + ids.join(', ') + ' แล้ว' : 'ไม่มีลิงก์ที่ยังใช้ได้';
}

/** รันจาก editor: revokeTvLink("L-001") — มีผลทันที ทั้งคีย์และ token ที่ค้างอยู่ */
function revokeTvLink(id) {
  ownerOnly_();
  var want = String(id == null ? '' : id).trim();
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var sh = sheet_(SHEET_TVLINK), last = sh.getLastRow(), col = tvCol_(sh, 'เพิกถอน');
    var ids = last > 1 ? sh.getRange(2, 1, last - 1, 1).getValues() : [], n = 0;
    for (var i = 0; i < ids.length; i++) {
      if (String(ids[i][0]) !== want) continue;
      sh.getRange(i + 2, col).setValue('ใช่ ' + new Date().toISOString());
      n++;
    }
    if (!n) throw new Error('ไม่พบลิงก์ ' + want);
    SpreadsheetApp.flush();
    partsRead_(SHEET_TVLINK).forEach(function (r) {
      if (String(r['รหัส']) === want && tvLinkLive_(tvRefOf_(r))) throw new Error('เพิกถอน ' + want + ' ไม่สำเร็จ (ยังใช้ได้อยู่) — ตรวจชีต ' + SHEET_TVLINK + ' แล้วพิมพ์ "ใช่" ในช่อง เพิกถอน เอง');
    });
    writeAudit_('เพิกถอนลิงก์ TV', want, [], 'เจ้าของระบบ');
    return 'เพิกถอน ' + want + ' แล้ว' + (n > 1 ? ' (พบรหัสซ้ำ ' + n + ' แถว เพิกถอนทั้งหมด)' : '');
  } finally { lock.releaseLock(); }
}

/** หน้าเว็บส่งคีย์จาก ?k= มาแลก session token (บทบาท TV) — ไม่ต้องพิมพ์อะไร · เรียกซ้ำได้เมื่อ token ใกล้หมด */
function apiTvLogin(key) {
  key = String(key == null ? '' : key).trim();
  var bad = new Error('ลิงก์ TV ไม่ถูกต้อง ถูกเพิกถอน หรือหมดอายุ');
  if (!/^tv[0-9a-f]{32}$/.test(key)) throw bad;
  var h = tvHash_(key), found = partsRead_(SHEET_TVLINK).filter(function (r) { return safeEqual_(String(r['แฮชคีย์ (SHA-256)']), h); });
  var live = found.length === 1 && tvLinkLive_(tvRefOf_(found[0]));       // แฮชซ้ำหลายแถว = ปฏิเสธ
  if (!live) throw bad;                                                    // คีย์ยาว 122 บิต เดาไม่ได้ จึงไม่หน่วงเวลา (กันกินโควตา concurrent)
  try {                                                                    // บันทึกเวลาใช้ล่าสุด ไม่เกินครั้งละ 30 นาที (หน้าทีวีรีโหลดทุก 5 นาที)
    var cache = CacheService.getScriptCache(), ck = 'tvseen_' + live.id;
    if (!cache.get(ck)) {
      cache.put(ck, '1', 1800);
      var sh = sheet_(SHEET_TVLINK), last = sh.getLastRow(), ids = sh.getRange(2, 1, last - 1, 1).getValues(), col = tvCol_(sh, 'ใช้ล่าสุด');
      for (var i = 0; i < ids.length; i++) if (String(ids[i][0]) === live.id) { sh.getRange(i + 2, col).setValue(new Date().toISOString()); break; }
    }
  } catch (e) { /* บันทึกเวลาใช้ล่าสุดไม่ได้ ไม่กระทบการเข้าดู */ }
  var user = { email: TV_PREFIX + live.ref, name: 'จอ TV · ' + live.name, role: 'TV' };
  return { token: signUser_(user, TV_SESSION_SEC), user: user, expiresInHours: TV_SESSION_SEC / 3600 };
}

/* ใบงานสำหรับจอทีวี: ใบที่ปิดไปนานแล้ว (เกิน 40 วัน) หรือยกเลิก เหลือเฉพาะช่องที่หน้าสรุปรายเดือน/ชั่วโมงเครื่องหยุดใช้ — ทีวีไม่แสดงรายการพวกนั้นเลย
   ตัดแล้วข้อมูลที่ส่งผ่านเน็ตเล็กลงมาก (ทีวี CPU/เน็ตช้า) ช่องที่เก็บต้องคงตรงกับที่ tvMonthStats/breakdownSpan ฝั่งหน้าเว็บอ่าน (มีเทสต์ล็อกไว้) */
var TV_SLIM_KEEP = ['ticket_id', 'status', 'created_at', 'completed_at', 'started_at', 'repair_minutes', 'machine_name', 'machine_down', 'priority', 'due_at', 'cost'];
function tvSlim_(rows) {
  var cut = new Date(Date.now() - 40 * 864e5).toISOString();
  return (rows || []).map(function (t) {
    var old = t.status === STATUS_DONE && t.completed_at && String(t.completed_at) < cut;
    if (!old && t.status !== STATUS_CANCEL) return t;
    var o = {};
    TV_SLIM_KEEP.forEach(function (k) { o[k] = t[k]; });
    return o;
  });
}

/** โพลล์ใบงานของจอทีวี (อ่านอย่างเดียว) */
function apiTvTickets(token) {
  requireAuth_(token, undefined, true);
  var d = apiGetTickets(token, {});
  d.tickets = tvSlim_(d.tickets);
  return d;
}

/** เปิดจอทีวีด้วยลิงก์: แลกคีย์ + ทะเบียนเครื่อง + ใบงาน ในการเรียกเดียว
    (เดิมหน้าเว็บเรียกต่อกัน 3 รอบ ทีวีช้าเสียเวลารอบละหลายวินาที) — สิทธิ์ตรวจเหมือน apiTvLogin ทุกอย่าง (คีย์ผิด/เพิกถอน/หมดอายุ = ปฏิเสธ) */
function apiTvStart(key) {
  var login = apiTvLogin(key);
  return { token: login.token, user: login.user, expiresInHours: login.expiresInHours, config: apiGetConfig(login.token), tickets: apiTvTickets(login.token) };
}

/** ใช้แทนการเช็ค token ซ้ำ ๆ ทุกฟังก์ชัน */
/**
 * @param {string} token
 * @param {string} [minRole] ต่ำสุดที่ยอมให้ผ่าน เช่น 'LEAD'
 * @param {boolean} [readOnlyOk] true = ฟังก์ชันนี้ "อ่านอย่างเดียว" บัญชี TV เรียกได้
 *   บัญชีบทบาท TV (จอทีวีในโรงงาน) ดูได้ทุกหน้าที่หัวหน้างานดูได้ แต่เขียนอะไรไม่ได้เลย
 *   ปฏิเสธเป็นค่าเริ่มต้น: ฟังก์ชันที่ลืมใส่ true จะกัน TV ไว้เอง (ผลเสียแค่หน้านั้นไม่ขึ้นบนทีวี ไม่ใช่เขียนข้อมูลได้)
 * @return {{email:string,name:string,role:string,station:string}}
 */
function requireAuth_(token, minRole, readOnlyOk) {
  var u = userFromToken_(token);
  if (!u) throw new Error('ต้องเข้าสู่ระบบก่อน');

  /* ตัวตนแบบลิงก์ทีวี: ไม่มีแถวใน Users — เช็คชีต TV-ลิงก์สดทุกครั้ง (เพิกถอน/หมดอายุแล้วใช้ไม่ได้) และเป็น TV เสมอไม่ว่า token อ้างอะไร */
  var all = null;
  if (String(u.email || '').indexOf(TV_PREFIX) === 0) {
    var L = tvLinkLive_(String(u.email).slice(TV_PREFIX.length));
    if (!L) throw new Error('ลิงก์ TV ถูกเพิกถอนหรือหมดอายุ — ติดต่อผู้ดูแลระบบ');
    u.role = 'TV'; u.name = 'จอ TV · ' + L.name; u.station = ''; u.perms = '';
  } else all = usersNow_();
  /* บทบาทที่ติดมากับ token คือของตอนที่ล็อกอิน ไม่ใช่ของตอนนี้ */
  if (all) {
    var now = all[String(u.email || '').trim().toLowerCase()];
    if (!now) throw new Error('ไม่พบบัญชีนี้ในระบบแล้ว — เข้าสู่ระบบใหม่');
    if (!now.active) throw new Error('บัญชีนี้ถูกปิดใช้งาน — ติดต่อผู้ดูแลระบบ');
    if (u.fp && u.fp !== now.fp) throw new Error('PIN ของบัญชีนี้ถูกเปลี่ยนหรือรีเซ็ตแล้ว — เข้าสู่ระบบใหม่');
    u.role = now.role;
    u.station = now.station;
    u.perms = now.perms;                 // สิทธิ์เสริม (R&D ฯลฯ) อ่านสดจากชีตทุกครั้ง ไม่ติดมากับ token
    if (now.name) u.name = now.name;
  }

  if (!knownRole_(u.role)) throw new Error('บทบาทของบัญชีนี้ไม่ถูกต้อง — แจ้งผู้ดูแลระบบให้แก้ช่อง "บทบาท" ในชีต Users');
  if (u.role === 'TV') {
    if (!readOnlyOk) throw new Error('บัญชี TV ดูข้อมูลได้อย่างเดียว');
    if (minRole && (RANK[minRole] || 0) > RANK.LEAD) throw new Error('บัญชี TV ไม่มีสิทธิ์ดูหน้านี้');   // งานผู้ดูแลระบบ (ADMIN) ไม่เปิดให้ TV
    return u;
  }
  var dcc = isDcc_(u);
  if (dcc && !readOnlyOk) throw new Error('บัญชี DCC ดูข้อมูลได้อย่างเดียว');   // เขียน/เข้า R&D/งานวิศวกรไม่ได้ ไม่ว่าบทบาทในชีตจะเป็นอะไร
  /* DCC ดูหน้าที่หัวหน้างานดูได้ (Dashboard · KPI · ภาระงาน) แบบเดียวกับ TV — เฉพาะฟังก์ชันที่ประกาศอ่านอย่างเดียว · งานผู้ดูแลระบบไม่เปิด */
  var dccView = dcc && readOnlyOk && (RANK[minRole] || 0) <= RANK.LEAD;
  if (minRole && !dccView && (RANK[u.role] || 0) < (RANK[minRole] || 0)) {
    throw new Error('บัญชีนี้ไม่มีสิทธิ์ทำรายการนี้ (ต้องเป็นหัวหน้างานขึ้นไป)');
  }
  return u;
}

/** เทียบผ่าน HMAC เพื่อให้ทั้งสองฝั่งยาวเท่ากันเสมอ — ไม่ leak ความยาวรหัสผ่านจริง */
function safeEqual_(a, b) {
  var ha = hmac_(String(a == null ? '' : a));
  var hb = hmac_(String(b == null ? '' : b));
  var diff = 0;
  for (var i = 0; i < ha.length; i++) diff |= ha.charCodeAt(i) ^ hb.charCodeAt(i);
  return diff === 0;
}

function iso_(v) {
  if (!v) return '';
  if (Object.prototype.toString.call(v) === '[object Date]') return v.toISOString();
  return String(v);
}

function toDate_(v) {
  if (!v) return null;
  var d = Object.prototype.toString.call(v) === '[object Date]' ? v : new Date(v);
  return isNaN(d.getTime()) ? null : d;
}

function thDate_(v) {
  var d = toDate_(v);
  if (!d) return '-';
  return Utilities.formatDate(d, Session.getScriptTimeZone(), 'dd/MM/') + (d.getFullYear() + 543) +
         Utilities.formatDate(d, Session.getScriptTimeZone(), ' HH:mm');
}

/* ตั้งค่าทั้งชีตถูกอ่านครั้งเดียวต่อการรัน 1 ครั้ง
   เดิม apiGetConfig() เรียก cfg_() 5 รอบ = อ่านชีตเดิมซ้ำ 5 รอบโดยไม่จำเป็น */
var cfgCache_ = null;
function cfg_(key, fallback) {
  if (cfgCache_ === null) {
    cfgCache_ = {};
    try {
      readSheet_(SHEET_CONFIG).forEach(function (r) {
        var k = String(r['ชื่อค่า'] == null ? '' : r['ชื่อค่า']).trim();
        if (k) cfgCache_[k] = r['ค่า'];
      });
    } catch (e) {
      return fallback;                        // ยังไม่ได้รัน setup()
    }
  }
  var v = cfgCache_[key];
  return (v === '' || v === undefined || v === null) ? fallback : v;
}

/* ─────────── Audit Log ─────────── */

/** บันทึกการแก้ไข — ห้าม throw เด็ดขาด ไม่งั้น log พังแล้วงานหลักพังตาม */
function writeAudit_(action, ticketId, diffs, who) {
  try {
    if (String(cfg_('เปิด Audit Log', 'ใช่')).trim() === 'ไม่') return;
    var ss = ss_();
    var sh = ss.getSheetByName(SHEET_AUDIT);
    if (!sh) {
      sh = ss.insertSheet(SHEET_AUDIT);
      sh.getRange(1, 1, 1, AUDIT_HEADERS.length).setValues([AUDIT_HEADERS])
        .setFontWeight('bold').setBackground('#fdf0e3');
      sh.setFrozenRows(1);
    }
    var now = new Date();
    var user = who || 'ระบบ';
    var rows = (diffs && diffs.length)
      ? diffs.map(function (d) {
          return [now, user, action, ticketId, d.field,
                  truncate_(d.oldValue), truncate_(d.newValue)];
        })
      : [[now, user, action, ticketId, '', '', '']];

    // เขียนครั้งเดียวจบ อย่า loop appendRow ทีละแถว เพราะกินโควตาและช้ามาก
    sh.getRange(sh.getLastRow() + 1, 1, rows.length, AUDIT_HEADERS.length).setValues(rows);
  } catch (err) {
    Logger.log('เขียน Audit ไม่สำเร็จ: ' + err.message);
  }
}

function truncate_(v) {
  if (Object.prototype.toString.call(v) === '[object Date]') return iso_(v);
  var s = String(v == null ? '' : v);
  return deFormula_(s.length > 300 ? s.slice(0, 300) + '…' : s);
}

/* ═══ กันสูตรหลุดลงชีต ═══
   หน้าแจ้งซ่อมกับหน้าตรวจรับเปิดให้ฝ่ายผลิตใช้โดยไม่ต้องล็อกอิน ซึ่งถูกแล้ว
   แต่ setValues/appendRow ของ Apps Script ตีความสตริงที่ขึ้นต้นด้วย = + - @ เป็น "สูตร"
   แล้วสูตรนั้นรันด้วยสิทธิ์เจ้าของไฟล์ ซึ่งอ่านชีต Users ที่มี PIN hash กับ salt ได้
   พิมพ์ =IMPORTDATA("https://.../?x="&Users!E2&Users!F2) ลงช่องอาการ = ข้อมูลออกนอกทันที

   เติม ' ข้างหน้าเฉพาะตัวที่ขึ้นต้นอันตราย — Sheets ใช้ ' เป็นเครื่องหมาย "อันนี้เป็นข้อความ"
   และไม่แสดงมันออกมา ข้อความปกติไม่ถูกแตะเลยสักตัว

   จงใจไม่ดัก "-" ทั้งที่ตำราบอกให้ดัก — ช่างขึ้นต้นบรรทัดด้วย - เป็นปกติเวลาไล่รายการ
   ("-เปลี่ยนลูกปืน -ทำความสะอาด") ข้อมูลจริงในชีตตอนนี้ก็เก็บเป็นข้อความธรรมดาไม่ใช่สูตร
   ดักเพิ่มจะได้ ' ไปเกาะหน้าบันทึกการซ่อมแทบทุกใบ แลกกับช่องที่ไม่ได้เปิดอยู่จริง */
function deFormula_(v) {
  if (typeof v !== 'string' || !v) return v;
  return /^[=+@]/.test(v) ? "'" + v : v;
}

/* ─────────── ติดตั้ง ─────────── */

/** ค่าเริ่มต้นของชีต "ตั้งค่า" — setup() ใช้สร้างชีตใหม่ หน้าตั้งค่าระบบใช้เติมแถวที่ชีตเดิมยังไม่มี */
var CFG_HEAD = ['ชื่อค่า', 'ค่า', 'คำอธิบาย'];
function configDefaults_() {
  return [
    ['น้ำหนัก First-Time Fix', 25, 'คะแนนผลงานช่าง — ซ่อมผ่านตรวจรับตั้งแต่ครั้งแรก'],
    ['น้ำหนัก ปิดทันกำหนด',  20, 'คะแนนผลงานช่าง — ไม่รวมใบที่รอของจากข้างนอก'],
    ['น้ำหนัก วินัยการบันทึก', 20, 'คะแนนผลงานช่าง — ลงเวลาซ่อมและสิ่งที่ทำครบ'],
    ['น้ำหนัก ไม่ซ่อมซ้ำ',    20, 'คะแนนผลงานช่าง — ซ่อมแล้วเครื่องไม่กลับมาเสียอีก'],
    ['น้ำหนัก PM ตามแผน',    15, 'คะแนนผลงานช่าง — ทำ PM ที่ได้รับมอบหมายครบ · รวมทุกตัวไม่จำเป็นต้องเป็น 100'],
    ['อีเมลช่าง',        '', 'ผู้รับแจ้งเตือนเมื่อมีใบแจ้งซ่อมใหม่ (คั่นหลายคนด้วย ,)'],
    ['อีเมลหัวหน้า',      '', 'ผู้รับสรุปงานค้างประจำวัน'],
    ['ชั่วโมงก่อนเตือนช่าง', 24, 'งานค้างเกินกี่ชั่วโมงถึงส่งอีเมลเตือนช่างที่รับผิดชอบ'],
    ['เท่าของ SLA ก่อนแจ้งหัวหน้า', 2, 'เลยกำหนดมาอีกกี่เท่าของเวลาที่ให้ไว้ ถึงส่งเมลยกระดับถึงหัวหน้า'],
    ['ทำงานวันเสาร์',    'ไม่', 'ใส่ "ใช่" ถ้าโรงงานทำงานวันเสาร์ — ปฏิทินจะไม่ถือว่าเป็นวันหยุด'],
    ['รอบต่ำสุดที่กางลงปฏิทิน', 7, 'งานที่รอบสั้นกว่านี้ไม่กางลงปฏิทิน PM — ใช้เช็คชีตประจำวันแทน'],
    ['SLA วิกฤต',        4,   'ต้องปิดงานภายในกี่ชั่วโมง (เครื่องหยุดผลิต)'],
    ['SLA ด่วน',         24,  'ต้องปิดงานภายในกี่ชั่วโมง'],
    ['SLA ปกติ',         72,  'ต้องปิดงานภายในกี่ชั่วโมง'],
    ['SLA ไม่เร่งด่วน',   168, 'ต้องปิดงานภายในกี่ชั่วโมง'],
    ['เปิดแจ้งเตือน',     'ใช่', 'ใส่ "ไม่" เพื่อปิดอีเมลทั้งหมด'],
    ['วันค้างล็อกอิน',    14, 'ผู้ใช้ติ๊ก "ค้างล็อกอิน" ตอนเข้าสู่ระบบ → อยู่ได้กี่วันบนเครื่องนั้น (0 = ปิดฟีเจอร์ · ไม่เกิน 90) · ปิดบัญชี/ลดบทบาทมีผลทันที และรีเซ็ต PIN ทำให้ที่ค้างไว้หลุดทุกเครื่อง'],
    ['ธีมเทศกาล',        'ใช่', 'ใส่ "ไม่" เพื่อปิดธีมเทศกาลทั้งระบบ (เปลี่ยนแล้วมีผลเมื่อเปิดหน้าเว็บใหม่) — ธีมตามจันทรคติ (วันพระใหญ่ ลอยกระทง) มีตารางถึงปี 2027 · ตรุษจีนถึงปี 2030'],
    ['ธีมเทศกาลทดสอบ',   '',    'เลือกธีมเพื่อบังคับไว้ทดสอบ (เปิดหน้าเว็บใหม่เพื่อดู) — เลือก "ตามวันจริง" เพื่อกลับสู่ปกติ'],
    ['เปิดแจ้งเตือน LINE', 'ไม่', 'ใส่ "ใช่" เพื่อส่งใบวิกฤต/ด่วนเข้ากลุ่ม LINE — ต้องตั้ง LINE_TOKEN และ LINE_TO ใน Script properties ก่อน'],
    ['เปิด Audit Log',   'ใช่', 'ใส่ "ไม่" เพื่อหยุดบันทึกประวัติการแก้ไข'],
    ['ชื่อระบบ',          'EngineerHub',   'ชื่อที่โชว์บนหัวเมนู แท็บเบราว์เซอร์ และอีเมลแจ้งเตือน'],
    ['เวลาเริ่มกะเช้า',   '07:30', 'พิมพ์เป็นข้อความ HH:mm — กะเช้า 07:30-19:30 รวมโอที'],
    ['เวลาเริ่มกะดึก',    '19:30', 'พิมพ์เป็นข้อความ HH:mm — กะดึก 19:30-07:30 รวมโอที (ข้ามเที่ยงคืน)'],
    ['เป้าเช็คก่อนเดินเครื่อง (นาที)', 30, 'ต้องเช็คเครื่อง+ลงพารามิเตอร์ให้เสร็จภายในกี่นาทีนับจากเริ่มกะ'],
    ['ชื่อบริษัท',        'YOUR COMPANY', 'ใช้บนหัวเอกสาร PDF'],
    ['สิทธิ์รูปภาพ',      'ทุกคนที่มีลิงก์', 'ใส่ "เฉพาะในองค์กร" ถ้าไม่ต้องการให้รูปเปิดสาธารณะ'],
    ['คอลัมน์เครื่องจักร', 'เครื่องจักร', 'ชื่อคอลัมน์ในชีต Daily Check ที่เก็บชื่อเครื่อง'],
    ['คอลัมน์ผู้ตรวจ',    'ผู้ตรวจ',     'ชื่อคอลัมน์ผู้ตรวจในชีต Daily Check'],
    ['คอลัมน์ผลการตรวจ',  'ผลการตรวจ',   'ชื่อคอลัมน์ผลการตรวจในชีต Daily Check'],
    ['คำว่าผิดปกติ',      'ผิดปกติ',     'ถ้าผลการตรวจมีคำนี้ ถือว่าเครื่องมีปัญหา'],
    ['ลิงก์ฟอร์มเช็คชีต',  '',            'ลิงก์ Google Form สำหรับให้ช่างกรอกเช็คชีตประจำวัน'],
    ['ลิงก์ฟอร์มพารามิเตอร์', '',        'URL เว็บแอปของระบบบันทึกพารามิเตอร์ - ปุ่ม "บันทึกค่ารอบนี้" พาไปที่นั่น'],
    ['MEMO ถึง',         'ผจก.โรงงาน และ ฝ่ายบริหาร', 'MEMO เปลี่ยนสูตรผลิต — บรรทัด "ถึง/เรียน"'],
    ['MEMO สำเนาถึง',    'หัวหน้าแผนกควบคุมคุณภาพ', 'MEMO เปลี่ยนสูตรผลิต — บรรทัด "สำเนาถึง"'],
    ['MEMO ผู้อนุมัติ 1', 'ผจก.โรงงาน', 'MEMO เปลี่ยนสูตรผลิต — ตำแหน่งใต้ช่องเซ็นผู้อนุมัติคนที่ 1'],
    ['MEMO ผู้อนุมัติ 2', 'ผู้บริหาร', 'MEMO เปลี่ยนสูตรผลิต — ตำแหน่งใต้ช่องเซ็นผู้อนุมัติคนที่ 2'],
    ['QR เลี้ยงเบียร์ช่าง', '',           'พร้อมเพย์กองกลางช่าง — ใส่เบอร์โทร 10 หลัก / เลขบัตรประชาชน 13 หลัก แล้วระบบสร้าง QR ให้เอง (หรือใส่รูป QR เป็น id ไฟล์ใน Drive / ลิงก์แชร์ / URL ก็ได้)'],
    ['ที่อยู่ Bitcoin เลี้ยงเบียร์', '',  'ที่อยู่ BTC ของกองกลางช่าง — ระบบสร้าง QR ให้เอง เว้นว่าง = ไม่โชว์']
  ];
}

function setup() {
  ownerOnly_();
  var ss = ss_();

  function ensure_(name, headers, rows) {
    var sh = ss.getSheetByName(name) || ss.insertSheet(name);
    if (sh.getLastRow() === 0) {
      sh.getRange(1, 1, 1, headers.length).setValues([headers])
        .setFontWeight('bold').setBackground('#e8fbf1');
      sh.setFrozenRows(1);
      if (rows && rows.length) sh.getRange(2, 1, rows.length, rows[0].length).setValues(rows);
    }
    return sh;
  }

  ensure_(SHEET_MAIN, HEADERS);
  ensure_(SHEET_PM, ['ปี', 'เดือน', 'ชั่วโมงทำงาน', 'แผน PM', 'PM เสร็จ']);
  ensure_(SHEET_FEEDBACK, FEEDBACK_HEAD);
  ensure_(SHEET_PMCAL, PMCAL_HEAD);
  clearCache();                       // เพิ่งแตะโครงชีต อย่าให้แคชค้างของเก่า
  ensure_(SHEET_AUDIT, AUDIT_HEADERS);
  ensure_(SHEET_HOLIDAY, HOLIDAY_HEAD);
  partSheet_(SHEET_PARTDIAG, PARTDIAG_HEAD);
  partSheet_(SHEET_PARTS, PARTS_HEAD);
  partSheet_(SHEET_MANUAL, MANUAL_HEAD);
  partSheet_(SHEET_MANLINK, MANLINK_HEAD);
  partSheet_(SHEET_TNOTE, TNOTE_HEAD);
  partSheet_(SHEET_KPINOTE, KPINOTE_HEAD);

  // ทะเบียนจริงจากเอกสาร FM-MT-01/Rev.03 — รหัสเครื่องมีอาคารอยู่ในตัว (SM-B4-EX-03)
  ensure_(SHEET_MACHINES,
    ['รหัสเครื่อง', 'ชื่อเครื่องจักร', 'ประเภท', 'อาคาร', 'ยี่ห้อ/รุ่น', 'ผู้ให้บริการ',
     'ผู้ดูแล', 'ชื่อเดิมที่เคยใช้', 'ใช้งาน'],
    [
      ['SM-B4-HC-02', 'Hot and cold mixer 2', 'เครื่องจักรหลัก', 'อาคาร B4', 'SWHL 500/100', 'Sky win', '', 'Hotmix 2, Hot & Cold Mix 2', 'ใช่'],
      ['SM-B4-HC-03', 'Hot and cold mixer 3', 'เครื่องจักรหลัก', 'อาคาร B4', '', 'Sky win', '', 'Hotmix 3', 'ใช่'],
      ['SM-B4-EX-01', 'Extrusion 1 - 80', 'เครื่องจักรหลัก', 'อาคาร B4', 'SWDB-1', 'Sky win', '', 'Ext1-80', 'ใช่'],
      ['SM-B4-EX-02', 'Extrusion 2 - 92', 'เครื่องจักรหลัก', 'อาคาร B4', '', 'Sky win', '', 'Ext2-92, Ext2-92 งานPM', 'ใช่'],
      ['SM-B4-EX-03', 'Extrusion 3 - 110', 'เครื่องจักรหลัก', 'อาคาร B4', '', 'Sky win', '', 'Ext3-110, Pm  Ext3-110, Ext3-110 งานPM', 'ใช่'],
      ['SM-B3-UV-01', 'UV 1', 'เครื่องจักรหลัก', 'อาคาร B3', 'Guosen/Sky win', 'Guosen/Sky win', '', 'UV1', 'ใช่'],
      ['SM-B3-UV-02', 'UV 2', 'เครื่องจักรหลัก', 'อาคาร B3', 'Guosen/Sky win', 'Guosen/Sky win', '', 'UV2', 'ใช่'],
      ['SM-B3-MB-01', 'Multi blade saw 1', 'เครื่องจักรหลัก', 'อาคาร B3', 'Hotjin', 'Hotjin', '', '', 'ใช่'],
      ['SM-B3-MB-02', 'Multi blade saw 2', 'เครื่องจักรหลัก', 'อาคาร B3', 'Hotjin', 'Hotjin', '', 'Multi Blade2', 'ใช่'],
      ['SM-B3-SL-01', 'Cut-Slot 1', 'เครื่องจักรหลัก', 'อาคาร B3', 'Hotjin', 'Hotjin', '', 'Cut Slot1, Cut 2', 'ใช่'],
      ['SM-B3-SL-02', 'Cut-Slot 2', 'เครื่องจักรหลัก', 'อาคาร B3', 'Hotjin', 'Hotjin', '', 'Cut Slot2, Slot  2, Slot 2, บดผงไซโล Slot2', 'ใช่'],
      ['SM-B2-XP-01', 'XPE 1', 'เครื่องจักรหลัก', 'อาคาร B2', 'Haofu HF 4000 377', 'Haofu', '', 'XPE1', 'ใช่'],
      ['SM-B2-XP-02', 'XPE 2', 'เครื่องจักรหลัก', 'อาคาร B2', 'Haofu', 'Haofu', '', 'XPE2', 'ใช่'],
      ['SM-B4-SW-01', 'Slot - waste 1', 'เครื่องจักรหลัก', 'อาคาร B4', 'Hotjin', 'Haofu', '', '', 'ใช่'],
      ['SM-B4-SW-02', 'Slot - waste 2', 'เครื่องจักรหลัก', 'อาคาร B4', 'Hotjin', 'Haofu', '', 'Slot waste 2', 'ใช่'],
      ['SM-B4-CL-01', 'Cooling tower', 'เครื่องจักรรอง', 'อาคาร B4', 'Profess cooling PFS50RT', 'บ. โปรเฟส คูลลิ่ง จำกัด', '', 'ล้างบ่อ cooling Tower', 'ใช่'],
      ['SM-B4-CL-02', 'Cooling tower 2', 'เครื่องจักรรอง', 'อาคาร B4', 'Spaco cooling SPL-50 .RT', 'บ. สเปคโก้ คูลลิ่ง เทาว์เวอร์', '', '', 'ใช่'],
      ['SM-B4-AC-01', 'Air compresser 60hp', 'เครื่องจักรรอง', 'อาคาร B4', 'Puma industrial PP-315', '', '', 'ปั้มลม 60 แรง, ปั้มลม 60แรง, ปั้มลมเหลือง 60 แรง, Air pump 60Hp, เเอร์ไดเออร์ ปั็มลม 60 เเร็ง, ปั้มลม 40 แรง', 'ใช่'],
      ['SM-B4-AC-02', 'Air compresser 100hp', 'เครื่องจักรรอง', 'อาคาร B4', 'Jagual', '', '', 'ปั้มลม100แรง, ปั้มลม 100แรง, ปั้ม ลม100แรง, ปั้มลม 100HP จากั่ว', 'ใช่'],
      ['SM-B4-CR-01', 'Crane', 'เครื่องจักรรอง', 'อาคาร B4', 'AJ moving on up TGL-500DB', 'บ. เอเจ ฮ้อยซ์ เครน เซอร์วิส', '', 'เครนเหนือศีรษะ', 'ใช่'],
      ['SM-B4-GN-01', 'Generator', 'เครื่องจักรรอง', 'อาคาร B4', 'CUMMINS IF-450', 'K. โสภณ', '', 'เครื่องปั่นไฟ Generator', 'ใช่'],
      ['SM-B4-PM-01', 'Powder mill', 'เครื่องจักรรอง', 'อาคาร B4', 'Sky win SWMF200', '', '', 'Powder mill 1, Powder mill 2, powder mill, เครื่อง บดไซโล 2', 'ใช่'],
      ['SM-B4-WC-01', 'Wpc crusher', 'เครื่องจักรรอง', 'อาคาร B4', 'Sky win SWPS400', '', '', 'Crusher, เครื่องบดหยาบ, บดหยาบ 2, บดหยาบ2, Overhaul เครื่อง บดหยาบ 2', 'ใช่'],
      ['SM-B2-AS-01', 'Arm saw', 'เครื่องจักรรอง', 'อาคาร B2', '', '', '', '', 'ใช่'],
      ['SM-B2-DP-01', 'Drill press', 'เครื่องจักรรอง', 'อาคาร B2', '', '', '', '', 'ใช่'],
      ['SM-B4-HC-01', 'Hot and cold mixer 1', 'เครื่องจักรหลัก', 'อาคาร B4', 'SWHL 500/100', 'Sky win', '', '', 'ใช่'],
      ['SM-B4-EF-01', 'Exhaust fan-EX1', 'เครื่องจักรรอง', 'อาคาร B4', '', '', '', '', 'ใช่'],
      ['SM-B4-EF-02', 'Exhaust fan-EX2', 'เครื่องจักรรอง', 'อาคาร B4', '', '', '', '', 'ใช่'],
      ['SM-B3-EF-03', 'Exhaust fan-UV1', 'เครื่องจักรรอง', 'อาคาร B3', '', '', '', '', 'ใช่'],
      ['SM-B3-EF-04', 'Exhaust fan-UV2', 'เครื่องจักรรอง', 'อาคาร B3', '', '', '', '', 'ใช่'],
      ['SM-B3-BL-01', 'Blower 1', 'เครื่องจักรรอง', 'อาคาร B3', '', '', '', 'Blower vaccum 1', 'ใช่'],
      ['SM-B3-BL-02', 'Blower 2', 'เครื่องจักรรอง', 'อาคาร B3', '', '', '', 'Blower vaccum 2, เครื่อง Blower vaccum 2', 'ใช่'],
      ['FN-Ext-01', 'พัดลมสำหรับคน Ext 1', 'เครื่องใช้ไฟฟ้า', 'อาคาร B4', 'Hatari', '', 'EXT', 'พัดลม', 'ใช่'],
      ['FN-Ext-02', 'พัดลมสำหรับคน Ext 2', 'เครื่องใช้ไฟฟ้า', 'อาคาร B4', 'Hatari', '', 'EXT', '', 'ใช่'],
      ['FN-GRD-01', 'พัดลมสำหรับคน Grinding', 'เครื่องใช้ไฟฟ้า', 'อาคาร B4', 'Hatari', '', 'EXT', '', 'ใช่'],
      ['BL-Ext-01', 'พัดลมอัดอากาศ Ext', 'เครื่องใช้ไฟฟ้า', 'อาคาร B4', 'POLO', '', '', 'พัดลมฟาร์มระบายอากาศ 50นิ้ว, พัดลมฟาร์ม 55"', 'ใช่']
    ]);

  ensure_(SHEET_PMPLAN, PMPLAN_HEAD,
    [['Extrusion 3 - 110', 'ตรวจเช็คระบบหล่อลื่นและเปลี่ยนน้ำมันเกียร์', 90, '', '', 'ใช่',
      'PM ตามรอบ', 4,
      'ตรวจระดับน้ำมันเกียร์ | อยู่ระหว่างขีด MIN–MAX\n' +
      'เปลี่ยนน้ำมันเกียร์ | ISO VG 220 จำนวน 12 ลิตร\n' +
      'ตรวจการรั่วซึมที่ซีลเพลา | ไม่มีคราบน้ำมัน\n' +
      'อัดจาระบีแบริ่งทุกจุด | 3 จุด\n' +
      'วัดอุณหภูมิเสื้อเกียร์ขณะเดินเครื่อง | ไม่เกิน 70 °C']]);

  /* ถ้ายังไม่ได้ผูก Google Form ชีตนี้จะว่าง — พอผูกแล้ว Form จะเขียนหัวคอลัมน์ทับให้เอง */
  ensure_(SHEET_CHECK, ['ประทับเวลา', 'เครื่องจักร', 'ผู้ตรวจ', 'ผลการตรวจ', 'หมายเหตุ']);

  /* ฟอร์มของเครื่องจักรรองไม่เข้าแม่พิมพ์ "หนึ่งแถว = หนึ่งเครื่อง" ที่ฟอร์มสายผลิตใช้
     ปั๊มลมกรอกใบเดียวครอบสามตัว ส่วนห้องอินเวอร์เตอร์ทั้งใบคืออุปกรณ์ตัวเดียว
     ไม่มีช่องให้เลือกเครื่องเลย — สองอย่างนี้โค้ดเดาเองไม่ได้ ต้องให้คนบอก

     เว้น "หัวข้อหมวด" ว่าง = ทั้งชีตเป็นเครื่องตัวนั้น · ใส่ไว้ = เฉพาะหมวดที่ชื่อมีคำนี้
     เทียบแบบ "มีคำนี้อยู่ข้างใน" ไม่ใช่ตรงเป๊ะ จะได้ไม่พังตอนมีคนไปแก้หัวข้อในฟอร์ม */
  ensure_(SHEET_CHECKMAP,
    ['ชีตคำตอบ', 'หัวข้อหมวด (เว้นว่าง = ทั้งชีต)', 'ชื่อเครื่องในทะเบียน'],
    [['Invertor room', '', ''],
     ['Air pump', '40 แรง', ''],
     ['Air pump', '60 แรง', ''],
     ['Air pump', '100 แรง', '']]);

  /* คอลัมน์เรียงตรงกับ Auth.gs ของโปรเจคระบบ Stock อะไหล่ (US = EMAIL,NAME,ROLE,ACTIVE,PIN,SALT,FAILED,LOCKED,PHOTO)
     ตอนนี้ใช้แค่ 4 คอลัมน์แรกทำ dropdown ผู้รับผิดชอบ — พอยก Auth.gs มาจะล็อกอินได้ทันทีโดยไม่ต้องย้ายข้อมูล
     บทบาท: TECH = ช่าง, LEAD = หัวหน้าช่าง, ENG = วิศวกร */
  ensure_(SHEET_USERS, USERS_HEAD,
    [['', 'ช่างชล', 'TECH', 'ใช่', '', '', '', '', '', 'ชล, นายชล', 'ช่าง Ext'],
     ['', 'ช่างตั้ม', 'TECH', 'ใช่', '', '', '', '', '', 'ตั้ม', 'ช่าง UV'],
     ['', 'ช่างโฟร์', 'TECH', 'ใช่', '', '', '', '', '', 'โฟร์', 'ช่าง Cut Slot'],
     ['', 'หัวหน้าช่าง', 'LEAD', 'ใช่', '', '', '', '', '', '', '']]);

  ensure_(SHEET_CONFIG, CFG_HEAD, configDefaults_());

  cfgCache_ = null;

  /* ค่าที่วางมาเป็นลิงก์จะใช้งานไม่ได้ แต่ไม่ได้ "ว่าง" จึงไม่ถูกจับด้วยการเช็คค่าว่าง
     ตรวจตั้งแต่ตอน setup จะได้รู้ก่อนมีคนแจ้งซ่อมจริงแล้วเจอ error */
  ['SHEET_ID', 'DRIVE_FOLDER_ID'].forEach(function (k) {
    var v = prop_(k);
    if (v && driveId_(v) !== String(v).trim()) {
      Logger.log('⚠ ' + k + ' เป็นลิงก์ ไม่ใช่รหัสเปล่า — ระบบจะตัดให้เองเป็น: ' + driveId_(v));
    }
  });

  var missing = ['SHEET_ID', 'DRIVE_FOLDER_ID', 'DASHBOARD_PASSWORD', 'AUTH_SECRET']
    .filter(function (k) { return !prop_(k); });
  var msg = missing.length
    ? 'สร้างชีตเรียบร้อย แต่ยังขาด Script Properties: ' + missing.join(', ')
    : 'ติดตั้งเรียบร้อย — รัน setupTriggers() ต่อ แล้ว Deploy เป็น Web app';
  Logger.log(msg);
  return msg;
}

/** ตั้งงานอัตโนมัติรายวัน (รันครั้งเดียว) */
/** เติมคอลัมน์ใหม่ให้ชีตที่สร้างไปแล้ว — setup() จะข้ามชีตที่มีข้อมูลอยู่
 *  รันซ้ำได้ คอลัมน์ที่มีแล้วจะไม่ถูกแตะ ข้อมูลเดิมไม่ขยับ
 *  (ทุกฟังก์ชันอ้างคอลัมน์ด้วยชื่อหัวตาราง ตำแหน่งจึงไม่สำคัญ) */
/** เติมคอลัมน์ที่ขาดให้ชีตเดียว — ต่อท้ายเสมอ ไม่แทรกกลาง เพื่อไม่ให้สูตรเดิมเลื่อน */
/** ชีตเปล่าพร้อมหัวคอลัมน์ — มีอยู่แล้วไม่แตะ แค่เติมหัวที่ขาด */
function newSheet_(name, headers) {
  var ss = ss_();
  if (ss.getSheetByName(name)) return addMissingCols_(name, headers);
  ss.insertSheet(name).getRange(1, 1, 1, headers.length).setValues([headers])
    .setFontWeight('bold').setBackground('#e8fbf1');
  return name + ': สร้างใหม่';
}

function addMissingCols_(name, headers) {
  var sh = ss_().getSheetByName(name);
  if (!sh) return name + ': ยังไม่มีชีตนี้ (รัน setup() ก่อน)';

  var head = sh.getLastColumn()
    ? sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0]
        .map(function (h) { return String(h == null ? '' : h).trim(); })
    : [];
  var missing = headers.filter(function (h) { return head.indexOf(h) === -1; });
  if (!missing.length) return name + ': ครบแล้ว';

  sh.getRange(1, head.length + 1, 1, missing.length).setValues([missing])
    .setFontWeight('bold').setBackground('#e8fbf1');
  return name + ': เพิ่ม ' + missing.join(', ');
}

/* เดิมดูแลแค่ Sheet1 — พอ "ตาราง PM" กับ "แผน PM" มีคอลัมน์ใหม่ด้วย
   คนที่รัน upgradeSheet() แล้วเห็นว่า "คอลัมน์ครบแล้ว" จะเข้าใจผิดว่าอัปเกรดครบทั้งไฟล์ */
function upgradeSheet() {
  ownerOnly_();
  var out = [
    addMissingCols_(SHEET_MAIN, HEADERS),
    addMissingCols_(SHEET_PMCAL, PMCAL_HEAD),
    addMissingCols_(SHEET_PMPLAN, PMPLAN_HEAD),
    addMissingCols_(SHEET_USERS, USERS_HEAD),
    /* สร้างชีตเช็คลิสต์ให้เลย พร้อมหัวคอลัมน์ — ชื่อหัวพิมผิดแม้ตัวเดียว คอลัมน์นั้นหายเงียบ */
    newSheet_(PARAM_SHEET_CHECK, CHECK_HEAD),
    newSheet_(SHEET_PARAM_OK, PARAM_OK_HEAD),
    partSheet_(SHEET_PARTDIAG, PARTDIAG_HEAD),
    partSheet_(SHEET_PARTS, PARTS_HEAD),
    partSheet_(SHEET_MANUAL, MANUAL_HEAD),
    partSheet_(SHEET_MANLINK, MANLINK_HEAD),
    partSheet_(SHEET_TNOTE, TNOTE_HEAD),
    partSheet_(SHEET_KPINOTE, KPINOTE_HEAD)
  ];
  SpreadsheetApp.flush();
  clearCache();
  var msg = out.join(' · ');
  Logger.log(msg);
  return msg;
}

function setupTriggers() {
  ownerOnly_();
  ScriptApp.getProjectTriggers().forEach(function (t) {
    // generatePMTickets ถูกถอดออกแล้ว แต่ต้องอยู่ในรายการนี้เพื่อลบ trigger เก่าที่ยังชี้ไปหามัน
    if (['dailyDigest', 'generatePMTickets', 'nudgeAssignees', 'extendPmSchedule']
        .indexOf(t.getHandlerFunction()) > -1) {
      ScriptApp.deleteTrigger(t);
    }
  });
  ScriptApp.newTrigger('extendPmSchedule').timeBased().atHour(6).everyDays(1).create();
  ScriptApp.newTrigger('dailyDigest').timeBased().atHour(7).everyDays(1).create();
  // ตั้งไว้ 08:00 ให้ช่างได้อ่านตอนเข้ากะเช้าพอดี ไม่ใช่ตอนยังไม่ตื่น
  ScriptApp.newTrigger('nudgeAssignees').timeBased().atHour(8).everyDays(1).create();
  Logger.log('ตั้งงานอัตโนมัติแล้ว: ต่อตาราง PM 06:00 · สรุปงานค้างให้หัวหน้า 07:00 · เตือนช่าง 08:00');
  return 'ตั้งงานอัตโนมัติเรียบร้อย';
}

/* ═══════════ วันหยุด ═══════════
   ทำเป็น "ชีต" ไม่ใช่ตารางฝังในโค้ด ด้วยเหตุผลสองข้อ

   1. วันหยุดนักขัตฤกษ์ไทยหลายวันกำหนดตามจันทรคติ (มาฆบูชา · วิสาขบูชา · อาสาฬหบูชา)
      เลื่อนทุกปี ฝังไว้ในโค้ดแปลว่าต้องแก้โปรแกรมทุกปี
   2. วันหยุดของโรงงาน ≠ วันหยุดราชการ — โรงงานหยุดชดเชยคนละวัน ทำงานเสาร์บางสัปดาห์
      หรือหยุดยาวสงกรานต์เกินที่ราชการประกาศ ชีตให้เจ้าของโรงงานตัดสินเอง

   เสาร์–อาทิตย์ระบบรู้เองจากปฏิทิน ไม่ต้องกรอก (ปิดวันเสาร์ได้ที่ชีตตั้งค่า) */

var HOLIDAY_HEAD = ['วันที่', 'ชื่อวันหยุด', 'ประเภท'];
var CACHE_KEY_HOLIDAY = 'hol_v1';
var holidayCache_ = null;

function holidaySheet_() {
  var ss = ss_();
  var sh = ss.getSheetByName(SHEET_HOLIDAY);
  if (!sh) {
    sh = ss.insertSheet(SHEET_HOLIDAY);
    sh.getRange(1, 1, 1, HOLIDAY_HEAD.length).setValues([HOLIDAY_HEAD])
      .setFontWeight('bold').setBackground('#e8fbf1');
    sh.setFrozenRows(1);
  }
  return sh;
}

/** { 'yyyy-MM-dd': { name, type } } — อ่านทั้งชีตครั้งเดียวแล้วแคชไว้ */
function holidays_() {
  if (holidayCache_) return holidayCache_;
  var hit = cacheGet_(CACHE_KEY_HOLIDAY);
  if (hit) { holidayCache_ = hit; return hit; }

  var map = {};
  try {
    var sh = holidaySheet_();
    if (sh.getLastRow() > 1) {
      sh.getRange(2, 1, sh.getLastRow() - 1, 3).getValues().forEach(function (r) {
        var d = toDate_(r[0]);
        if (!d) return;                       // แถวที่ยังไม่ได้ใส่วันที่ (วันหยุดตามจันทรคติ) ข้ามไป
        map[dayKey_(d)] = {
          name: String(r[1] || 'วันหยุด').trim(),
          type: String(r[2] || 'นักขัตฤกษ์').trim()
        };
      });
    }
  } catch (e) {
    Logger.log('อ่านชีตวันหยุดไม่ได้: ' + e.message);   // ไม่มีวันหยุดต้องไม่ทำให้ปฏิทินพังทั้งหน้า
  }
  holidayCache_ = map;
  cachePut_(CACHE_KEY_HOLIDAY, map);
  return map;
}

/** วันหยุดของ "เดือนเดียว" ตามรูปแบบ yyyy-MM — ส่งให้หน้าเว็บเท่าที่ใช้จริง */
function holidaysOfMonth_(key) {
  var all = holidays_(), out = {};
  Object.keys(all).forEach(function (k) { if (k.slice(0, 7) === key) out[k] = all[k]; });
  return out;
}

/* วันหยุดที่ "วันที่ตายตัวทุกปี" เท่านั้น
   วันหยุดตามจันทรคติถูกใส่ไว้เป็นแถวเปล่ารอให้กรอกวันที่เอง เพราะเลื่อนทุกปี
   เขียนวันที่มั่ว ๆ ลงไปให้ แย่กว่าปล่อยว่างไว้ให้เห็นชัดว่ายังไม่ได้ใส่ */
var FIXED_HOLIDAYS = [
  ['01-01', 'วันขึ้นปีใหม่'],
  ['04-06', 'วันจักรี'],
  ['04-13', 'วันสงกรานต์'],
  ['04-14', 'วันสงกรานต์'],
  ['04-15', 'วันสงกรานต์'],
  ['05-01', 'วันแรงงานแห่งชาติ'],
  ['05-04', 'วันฉัตรมงคล'],
  ['06-03', 'วันเฉลิมพระชนมพรรษา สมเด็จพระนางเจ้าฯ พระบรมราชินี'],
  ['07-28', 'วันเฉลิมพระชนมพรรษา พระบาทสมเด็จพระเจ้าอยู่หัว'],
  ['08-12', 'วันแม่แห่งชาติ'],
  ['10-13', 'วันนวมินทรมหาราช'],
  ['10-23', 'วันปิยมหาราช'],
  ['12-05', 'วันพ่อแห่งชาติ · วันชาติ'],
  ['12-10', 'วันรัฐธรรมนูญ'],
  ['12-31', 'วันสิ้นปี']
];
var LUNAR_HOLIDAYS = ['วันมาฆบูชา', 'วันวิสาขบูชา', 'วันอาสาฬหบูชา', 'วันเข้าพรรษา'];

/**
 * เติมวันหยุดตั้งต้นของปีที่ระบุ — รันจาก Apps Script editor
 * ไม่ทับของเดิม แถวที่มีวันที่ซ้ำอยู่แล้วจะถูกข้าม
 * @param {number} year ปี ค.ศ. เช่น 2026 (ไม่ใส่ = ปีปัจจุบัน)
 */
function seedHolidays(year) {
  ownerOnly_();
  var y = Number(year) || new Date().getFullYear();
  var sh = holidaySheet_();
  var have = {};
  if (sh.getLastRow() > 1) {
    sh.getRange(2, 1, sh.getLastRow() - 1, 1).getValues().forEach(function (r) {
      var d = toDate_(r[0]);
      if (d) have[dayKey_(d)] = 1;
    });
  }

  var rows = [];
  FIXED_HOLIDAYS.forEach(function (h) {
    var key = y + '-' + h[0];
    if (have[key]) return;
    rows.push([new Date(key + 'T00:00:00'), h[1], 'นักขัตฤกษ์']);
  });
  LUNAR_HOLIDAYS.forEach(function (name) {
    rows.push(['', name + ' ' + (y + 543) + ' — ใส่วันที่เอง (เลื่อนทุกปีตามจันทรคติ)', 'นักขัตฤกษ์']);
  });

  if (rows.length) {
    sh.getRange(sh.getLastRow() + 1, 1, rows.length, 3).setValues(rows);
    sh.getRange(2, 1, sh.getLastRow() - 1, 1).setNumberFormat('dd/MM/yyyy');
  }
  clearCache();
  var msg = 'เติมวันหยุดปี ' + y + ' แล้ว ' + rows.length + ' แถว — ' +
            'อย่าลืมใส่วันที่ให้วันหยุดตามจันทรคติ ' + LUNAR_HOLIDAYS.length + ' วัน';
  Logger.log(msg);
  return msg;
}

/**
 * ดึงวันหยุดจากปฏิทิน "วันหยุดในประเทศไทย" ของ Google — ได้วันตามจันทรคติที่ถูกต้องมาด้วย
 * ต้องไปกด subscribe ปฏิทินนั้นใน Google Calendar ของบัญชีนี้ก่อน ไม่งั้นจะคืน null
 * @param {number} year ปี ค.ศ.
 */
function importHolidaysFromGoogle(year) {
  ownerOnly_();
  var y = Number(year) || new Date().getFullYear();
  var cal;
  try { cal = CalendarApp.getCalendarById('th.th#holiday@group.v.calendar.google.com'); }
  catch (e) { cal = null; }
  if (!cal) {
    var m = 'ยังไม่ได้ subscribe ปฏิทิน "Holidays in Thailand" ในบัญชีนี้ — ' +
            'เปิด Google Calendar → Other calendars → Browse calendars of interest → Thailand → ติ๊ก Holidays ' +
            'แล้วรันใหม่ หรือใช้ seedHolidays() กรอกเองแทน';
    Logger.log(m);
    return m;
  }

  var evs = cal.getEvents(new Date(y, 0, 1), new Date(y + 1, 0, 1));
  var sh = holidaySheet_();
  var have = {};
  if (sh.getLastRow() > 1) {
    sh.getRange(2, 1, sh.getLastRow() - 1, 1).getValues().forEach(function (r) {
      var d = toDate_(r[0]);
      if (d) have[dayKey_(d)] = 1;
    });
  }

  var rows = [];
  evs.forEach(function (e) {
    var d = e.getStartTime();
    var key = dayKey_(d);
    if (have[key]) return;
    have[key] = 1;                                  // ปฏิทินมีหลายรายการซ้อนวันเดียวกันได้
    rows.push([d, e.getTitle(), 'นักขัตฤกษ์']);
  });
  if (rows.length) {
    sh.getRange(sh.getLastRow() + 1, 1, rows.length, 3).setValues(rows);
    sh.getRange(2, 1, sh.getLastRow() - 1, 1).setNumberFormat('dd/MM/yyyy');
  }
  clearCache();
  var msg = 'ดึงวันหยุดปี ' + y + ' จาก Google มา ' + rows.length + ' วัน';
  Logger.log(msg);
  return msg;
}

/* ─────────── อ่าน / เขียน ใบแจ้งซ่อม ─────────── */

function rowsToObjects_() {
  var sh = sheet_(SHEET_MAIN);
  if (sh.getLastRow() < 2) return [];

  // ใช้ getLastColumn() ไม่ใช่ HEADERS.length เผื่อชีตถูกสร้างไว้ก่อนมีคอลัมน์ใหม่
  var values = sh.getRange(1, 1, sh.getLastRow(), sh.getLastColumn()).getValues();
  var head = values.shift();
  var idx = {};
  Object.keys(FIELD_MAP).forEach(function (key) { idx[key] = head.indexOf(FIELD_MAP[key]); });

  return values
    .filter(function (r) { return r[idx.ticket_id]; })
    .map(function (r) {
      var o = {};
      Object.keys(idx).forEach(function (key) {
        var v = idx[key] === -1 ? '' : r[idx[key]];
        if (DATE_FIELDS.indexOf(key) > -1) v = iso_(v);
        else if (NUMBER_FIELDS.indexOf(key) > -1) v = Number(v) || 0;
        else v = v === '' || v == null ? '' : String(v);
        o[key] = v;
      });
      o.machine_raw = o.machine_name;                 // เก็บชื่อที่พนักงานพิมพ์ไว้ดูย้อนหลัง
      o.machine_name = canonical_(o.machine_name);    // สถิติใช้ชื่อมาตรฐานจากทะเบียน
      o.has_image = !!o.image_url;
      return o;
    })
    .sort(function (a, b) { return String(b.created_at).localeCompare(String(a.created_at)); });
}

/**
 * @param {string} token   token จาก apiLogin (ไม่ส่ง = โหมด public)
 * @param {Object} options { limit, offset, status, machine, openOnly }
 */
/** แนบจำนวน/เวลา/ผู้พิมพ์ข้อความล่าสุดของแต่ละใบ — ใช้ทำป้าย "ข้อความ N" และเตือนที่กระดิ่ง (ไม่ส่งตัวข้อความ) */
function withNotes_(rows) {
  var idx = tnoteIndex_();
  rows.forEach(function (t) {
    var o = idx[String(t.ticket_id)];
    if (o) { t.note_n = o.n; t.note_at = o.at; t.note_by = o.by; }
  });
  return rows;
}

function apiGetTickets(token, options) {
  var full = verify_(token);
  var opt = options || {};
  var rows = rowsToObjects_();

  // กรองที่ server ก่อนส่ง ไม่ใช่ส่งทั้งหมดแล้วให้หน้าเว็บกรองเอง
  if (opt.openOnly) rows = rows.filter(function (t) {
    return t.status !== STATUS_DONE && t.status !== STATUS_CANCEL;
  });
  if (opt.status)   rows = rows.filter(function (t) { return t.status === opt.status; });
  if (opt.machine) {
    var mc = canonical_(opt.machine);
    rows = rows.filter(function (t) { return t.machine_name === mc; });
  }

  var total  = rows.length;
  var offset = Math.max(0, Number(opt.offset) || 0);
  var limit  = Number(opt.limit) || 0;                // 0 = เอาทั้งหมด (ค่าเดิม)
  var page   = limit > 0 ? rows.slice(offset, offset + limit) : rows.slice(offset);

  return {
    scope: full ? 'full' : 'public',
    total: total,
    offset: offset,
    returned: page.length,
    hasMore: offset + page.length < total,
    tickets: full ? withNotes_(page) : page.map(function (t) {
      var o = {};
      PUBLIC_FIELDS.forEach(function (k) { if (k in t) o[k] = t[k]; });
      o.has_image = t.has_image;
      return o;
    })
  };
}

/* ═══════════ แคชข้ามคำขอ ═══════════
   ตัวแปรระดับไฟล์ (machinesCache_ · teamCache_ · cfgCache_) หายทุกครั้งที่ GAS จบการทำงานหนึ่งรอบ
   จึงช่วยได้แค่ภายในคำขอเดียว ไม่ช่วยตอนเปิดหน้าครั้งแรก ซึ่งเป็นจังหวะที่ช้าที่สุดพอดี

   CacheService อยู่ข้ามคำขอ — apiGetConfig() ที่เดิมอ่านชีต 3 ใบ
   (ทะเบียนเครื่องจักร · Users · ตั้งค่า) กลายเป็นอ่านแคชก้อนเดียว

   ── ทำไม TTL ถึงสั้น ──
   ทะเบียนเครื่องจักรกับ Users ถูกแก้ "ในชีตโดยตรง" ไม่ได้ผ่านหน้าเว็บ
   ระบบจึงไม่มีทางรู้ว่ามีคนแก้ ต้องรอหมดอายุอย่างเดียว
   5 นาทีคือจุดที่รับได้ — แก้ชีตแล้วรอไม่นาน แต่ตัดการอ่านซ้ำได้เกือบหมด
   ถ้าไม่อยากรอ ให้รัน clearCache() จาก Apps Script editor */

var CACHE_SEC = 300;
/* ⚠️ เพิ่ม/ลบช่องใน apiGetConfig() แล้วต้องขยับเลขท้ายคีย์นี้ทุกครั้ง
   ไม่งั้นเครื่องที่เคยเปิดจะได้ก้อนแคชโครงเก่าที่ไม่มีช่องใหม่ไปอีก 5 นาที
   แล้วคนตั้งค่าจะนั่งงงว่าใส่ค่าในชีตแล้วทำไมหน้าเว็บไม่ขึ้น (เจอมาแล้วกับปุ่มเลี้ยงเบียร์) */
var CACHE_KEY_CONFIG = 'cfg_v9';   // v6 = เพิ่ม machineDown — ขยับเลขทุกครั้งที่เพิ่ม/ลบฟิลด์ใน apiGetConfig
var CACHE_SEC_FORM = 21600;   // ลิงก์ฟอร์มแทบไม่เปลี่ยน เก็บยาวกว่าแคชตั้งค่า
/* เพดานของ CacheService คือ 100KB ต่อคีย์ และนับเป็น "ไบต์" ไม่ใช่จำนวนตัวอักษร
   ภาษาไทยกินตัวละ 3 ไบต์ใน UTF-8 ถ้าเช็คด้วย .length จะประเมินต่ำไป 3 เท่า
   คิดแบบแย่ที่สุดคือไทยล้วน จึงจำกัดที่ 30,000 ตัวอักษร = 90,000 ไบต์
   (config จริงตอนนี้ราว 10,600 ไบต์ เหลือที่ให้โตได้อีกมาก) */
var CACHE_MAX_CHARS = 30000;

function cacheGet_(key) {
  try {
    var s = CacheService.getScriptCache().get(key);
    return s ? JSON.parse(s) : null;
  } catch (e) {
    return null;                      // แคชมีปัญหาต้องไม่ทำให้ระบบล่มตาม แค่กลับไปอ่านชีตเหมือนเดิม
  }
}

function cachePut_(key, value) {
  try {
    var s = JSON.stringify(value);
    if (s.length > CACHE_MAX_CHARS) {
      Logger.log('ข้ามการแคช ' + key + ' — ยาว ' + s.length + ' ตัวอักษร เกินเพดาน');
      return;
    }
    CacheService.getScriptCache().put(key, s, CACHE_SEC);
  } catch (e) {
    Logger.log('เขียนแคชไม่สำเร็จ: ' + e.message);
  }
}

/** ล้างแคชทันที — รันจาก Apps Script editor หลังแก้ทะเบียนเครื่องจักรหรือชีต Users */
function clearCache() {
  try {
    CacheService.getScriptCache().removeAll(
    [CACHE_KEY_CONFIG, CACHE_KEY_HOLIDAY, CACHE_KEY_CHKFORM, CACHE_KEY_USERS]);
    holidayCache_ = machinesCache_ = aliasMapCache_ = teamCache_ = techAliasCache_ = machineLinksCache_ = null;
    Logger.log('ล้างแคชแล้ว — เปิดหน้าเว็บใหม่จะเห็นข้อมูลล่าสุดทันที');
    return 'ล้างแคชแล้ว';
  } catch (e) {
    return 'ล้างแคชไม่สำเร็จ: ' + e.message;
  }
}

/** ทะเบียนเครื่องจักรจากชีต */
var machinesCache_ = null;
function machines_() {
  if (machinesCache_) return machinesCache_;
  try {
    machinesCache_ = readSheet_(SHEET_MACHINES)
      .filter(function (m) { return m['ชื่อเครื่องจักร'] && isActive_(m['ใช้งาน']); })
      .map(function (m) {
        return {
          code: String(m['รหัสเครื่อง'] || ''), name: String(m['ชื่อเครื่องจักร']).trim(),
          group: String(m['ประเภท'] || 'อื่นๆ'), location: String(m['อาคาร'] || ''),
          detail: String(m['ยี่ห้อ/รุ่น'] || ''), provider: String(m['ผู้ให้บริการ'] || ''),
          owner: String(m['ผู้ดูแล'] || ''),
          scope: machineScopeOf_(m[MACHINE_SCOPE_COL]),
          aliases: String(m['ชื่อเดิมที่เคยใช้'] || '').split(',')
                     .map(function (x) { return x.trim(); }).filter(String)
        };
      });
  } catch (e) { machinesCache_ = []; }   // ยังไม่ได้รัน setup()
  return machinesCache_;
}

/** ลิงก์ฟอร์มรายเครื่อง (ตั้งที่ ตั้งค่าระบบ › ทะเบียนเครื่องจักร) — { ชื่อเครื่อง(ตัวเล็ก): {check, param} }
    แยกจาก machines_() ตั้งใจ: machines_() ถูกส่งให้ผู้แจ้งซ่อมที่ไม่ล็อกอินด้วย ลิงก์ฟอร์มเช็คชีต/พารามิเตอร์ต้องไปกับคำตอบที่ต้องมี token เท่านั้น */
var MACHINE_LINK_COLS = ['ลิงก์ฟอร์มเช็คชีต', 'ลิงก์ฟอร์มพารามิเตอร์'];
/** ขอบเขตงานซ่อมบำรุง: Utility = ระบบสนับสนุน/พลังงานที่ส่งไปเลี้ยงเครื่องผลิต (ปั๊มลม คูลลิ่งทาวเวอร์ เจนเนอเรเตอร์)
    Facility = อาคารสถานที่/สิ่งอำนวยความสะดวก (อาคาร ไฟส่องสว่าง พัดลมระบายอากาศ เครน) · ว่าง = เครื่องผลิต แยกหลัก/รองตามช่อง ประเภท
    ไม่ใช่ข้อมูลลับ จึงอยู่ใน machines_() ได้ ต่างจากลิงก์ฟอร์ม */
var MACHINE_SCOPE_COL = 'ขอบเขตงาน';
/** ชื่อคนที่รับผิดชอบเครื่อง (ต่างจาก "ผู้ดูแล" ที่เป็นสถานีช่าง เช่น EXT/UV) — เห็นเฉพาะหน้าทะเบียนของแอดมิน
    ไม่ใส่ใน machines_() เพราะ machines_() ถูกส่งให้ผู้แจ้งซ่อมที่ไม่ล็อกอินด้วย ไม่ควรเปิดชื่อพนักงานให้คนนอกเห็น */
var MACHINE_RESP_COL = 'ผู้รับผิดชอบเครื่อง';
/** ลิงก์ฟอร์มเปลี่ยนสูตรผลิตของเครื่องนี้ — ใช้ทำ QR (เมนู QR ติดเครื่องจักร) เห็นเฉพาะหน้าทะเบียนของแอดมิน ไม่ใส่ใน machines_() */
var MACHINE_FORMULA_COL = 'ลิงก์ฟอร์มเปลี่ยนสูตร';
var MACHINE_SCOPES = ['Utility', 'Facility'];
/** ค่าในชีต -> 'Utility' | 'Facility' | '' (ตัวพิมพ์/ช่องว่างไม่สำคัญ · ค่าแปลก ๆ ถือว่าว่าง ไม่โยน error ตอนอ่าน) */
function machineScopeOf_(v) {
  var t = String(v == null ? '' : v).trim().toLowerCase();
  for (var i = 0; i < MACHINE_SCOPES.length; i++) if (MACHINE_SCOPES[i].toLowerCase() === t) return MACHINE_SCOPES[i];
  return '';
}
var machineLinksCache_ = null;
function machineLinks_() {
  if (machineLinksCache_) return machineLinksCache_;
  var out = {};
  function ok(v) { v = String(v == null ? '' : v).trim(); return /^https:\/\/\S+$/.test(v) ? v : ''; }   // ลิงก์ที่ไม่ใช่ https ที่ติดมากับชีตไม่ถูกส่งออก
  try {
    readSheet_(SHEET_MACHINES).forEach(function (m) {
      var n = String(m['ชื่อเครื่องจักร'] || '').trim();
      if (!n || !isActive_(m['ใช้งาน'])) return;
      var c = ok(m[MACHINE_LINK_COLS[0]]), p = ok(m[MACHINE_LINK_COLS[1]]);
      if (c || p) out[n.toLowerCase()] = { check: c, param: p };
    });
  } catch (e) { out = {}; }
  return (machineLinksCache_ = out);
}

/** ชื่อเก่า -> ชื่อมาตรฐาน เพื่อให้สถิติรายเครื่องไม่แตกเป็นหลายชื่อ */
var aliasMapCache_ = null;
function aliasMap_() {
  if (aliasMapCache_) return aliasMapCache_;
  var map = {};
  machines_().forEach(function (m) {
    map[m.name.toLowerCase()] = m.name;
    if (m.code) map[m.code.toLowerCase()] = m.name;
    m.aliases.forEach(function (a) { map[a.toLowerCase()] = m.name; });
  });
  aliasMapCache_ = map;
  return map;
}

function canonical_(name) {
  var key = String(name || '').trim().toLowerCase();
  return aliasMap_()[key] || String(name || '').trim();
}

/** ตรวจว่าชื่อเครื่องอยู่ในทะเบียนจริง — หัวใจของการกันชื่อแตก 117 แบบ */
function assertKnownMachine_(name) {
  var c = canonical_(name);
  var list = machines_();
  if (!list.length) return c;                 // ยังไม่มีทะเบียน ก็ปล่อยผ่านไม่งั้นระบบใช้ไม่ได้เลย
  for (var i = 0; i < list.length; i++) if (list[i].name === c) return c;
  throw new Error('ไม่พบเครื่องจักร "' + name + '" ในทะเบียน — เลือกจากรายการที่ระบบมีให้เท่านั้น');
}

/** ทีมช่างที่ยังใช้งานอยู่ — ใช้ทำ dropdown ผู้รับผิดชอบ */
var teamCache_ = null;
function team_() {
  if (teamCache_) return teamCache_;
  try {
    teamCache_ = readSheet_(SHEET_USERS)
      .filter(function (u) { return u['ชื่อ-นามสกุล'] && isActive_(u['ใช้งาน']) && roleOf_(u['บทบาท']) !== 'TV'; })
      .map(function (u) {
        return {
          name: String(u['ชื่อ-นามสกุล']).trim(),
          role: roleOf_(u['บทบาท']),
          email: String(u['อีเมล'] || '').trim(),
          station: String(u['สถานีประจำ'] || '').trim(),
          aliases: String(u['ชื่อเดิมที่เคยใช้'] || '').split(',')
                     .map(function (x) { return x.trim(); }).filter(String)
        };
      });
  } catch (e) { teamCache_ = []; }
  return teamCache_;
}

/* หน้าแจ้งซ่อมเปิดให้ฝ่ายผลิตใช้โดยไม่ต้องล็อกอิน ตัวนี้จึงเรียกได้โดยไม่มี token
   แต่ "รายชื่อพนักงานทั้งแผนก + บทบาท + สถานี" ไม่ใช่ของที่คนนอกควรได้ไปพร้อมกัน
   แยกส่งเฉพาะคนที่ล็อกอินแล้ว — ส่วนที่เหลือเหมือนเดิม และยังแคชรวมก้อนเดียวได้ */
function apiGetConfig(token) {
  var out = cacheGet_(CACHE_KEY_CONFIG);
  if (out) return configForViewer_(out, token);

  out = {
    machines: machines_(),
    team: team_().map(function (u) {                                 // ไม่ส่งอีเมลออกหน้าเว็บ
      return { name: u.name, role: u.role, station: u.station };
    }),
    stations: stations_(),
    priorities: PRIORITIES.map(function (p) {
      return { key: p.key, hours: slaHoursFor_(p.key), note: p.note };
    }),
    priorityDefault: PRIORITY_DEFAULT,
    actionNeeded: ACTION_NEEDED,
    machineDown: MACHINE_DOWN,
    machineStatuses: MSTATUS_ALL,
    causeCodes: causeCodes_(),
    statuses: [STATUS_OPEN, STATUS_DOING, STATUS_OUT, STATUS_WAIT, STATUS_DONE, STATUS_CANCEL],
    webAppUrl: ScriptApp.getService().getUrl(),
    slaHours: slaHoursFor_(PRIORITY_DEFAULT),   // ใช้เป็นค่าอ้างอิงบนหน้า KPI เท่านั้น
    companyName: String(cfg_('ชื่อบริษัท', 'YOUR COMPANY')),
    systemName: String(cfg_('ชื่อระบบ', 'EngineerHub')),
    formUrl: String(cfg_('ลิงก์ฟอร์มเช็คชีต', '')),
    beerQr: beerQrUrl_(),
    beerPromptPay: promptPayPayload_(cfg_('QR เลี้ยงเบียร์ช่าง', '')),
    beerBtc: String(cfg_('ที่อยู่ Bitcoin เลี้ยงเบียร์', '')).trim(),
    /* URL ของ Apps Script เปลี่ยนทุกครั้งที่กด New deployment
       เก็บไว้ในชีต "ตั้งค่า" จะได้แก้เองได้โดยไม่ต้องรอคนแก้โค้ด */
    stockUrl: String(cfg_('ลิงก์ระบบ Stock อะไหล่', '')),
    /* โปรแกรมสร้างเอกสาร WI/OPL/FMEA — เป็นหน้าเว็บนิ่ง ๆ ไม่ได้ฝังเข้ามาในนี้
       เพราะมันพิมพ์ A4/A3 กับโหลด Excel ออก ซึ่งทำใน iframe ของ Apps Script ไม่ได้ดี */
    wiUrl: String(cfg_('ลิงก์โปรแกรมสร้างเอกสาร WI',
      'https://twnote05.github.io/WI-Generator/WI_Generator.html')),
    maxImageBytes: MAX_IMAGE_BYTES,
    /* น้ำหนักคะแนนผลงานช่าง — อยู่ในชีตเพราะเป็น "นโยบาย" ไม่ใช่ "ตรรกะ"
       ปีไหนอยากเน้นวินัยการบันทึกก็ขยับเลขในชีต ไม่ต้องรอคนแก้โค้ดแล้ว deploy ใหม่ */
    techWeights: {
      ftf:    Number(cfg_('น้ำหนัก First-Time Fix', 25)) || 0,
      onTime: Number(cfg_('น้ำหนัก ปิดทันกำหนด', 20)) || 0,
      log:    Number(cfg_('น้ำหนัก วินัยการบันทึก', 20)) || 0,
      repeat: Number(cfg_('น้ำหนัก ไม่ซ่อมซ้ำ', 20)) || 0,
      pm:     Number(cfg_('น้ำหนัก PM ตามแผน', 15)) || 0
    }
  };

  cachePut_(CACHE_KEY_CONFIG, out);
  return configForViewer_(out, token);
}

/** ตัดรายชื่อพนักงานออกถ้าคนเรียกยังไม่ได้ล็อกอิน

    แคชเก็บชุดเต็มไว้ชุดเดียว แล้วค่อยตัดตอนส่งออก — ถ้าแยกแคชสองชุด
    จะมีวันที่สองชุดไม่ตรงกัน แล้วไล่หาสาเหตุยากกว่าเดิมมาก */
function configForViewer_(cfg, token) {
  if (verify_(token)) return cfg;
  var out = {};
  Object.keys(cfg).forEach(function (k) { out[k] = cfg[k]; });
  out.team = [];
  return out;
}

/** รูป QR พร้อมเพย์สำหรับปุ่มเลี้ยงเบียร์ — เว้นว่าง = ปุ่มมีแค่ส่งคำขอบคุณ ไม่มีช่องทางโอน
    รับได้ทั้ง id ไฟล์ใน Drive · ลิงก์แชร์ของ Drive · URL รูปจากที่อื่น
    ใช้ driveId_() ตัวเดียวกับโฟลเดอร์รูป เพราะคนวางลิงก์แชร์มาทั้งเส้นเป็นเรื่องปกติ
    (บั๊กนี้เคยกินใบแจ้งซ่อมทั้งใบมาแล้วตอนตั้งค่า DRIVE_FOLDER_ID) */
function beerQrUrl_() {
  var v = String(cfg_('QR เลี้ยงเบียร์ช่าง', '')).trim();
  if (!v || promptPayPayload_(v)) return '';    // เป็นเบอร์/เลขบัตร = สร้าง QR เองไม่ต้องใช้รูป
  if (/^https?:/.test(v) && v.indexOf('drive.google.com') === -1) return v;
  var id = driveId_(v);
  return id ? 'https://drive.google.com/thumbnail?id=' + id + '&sz=w480' : '';
}

/* ═══════════ QR พร้อมเพย์ ═══════════
   คนที่ไปตั้งค่าพิมพ์ "เบอร์พร้อมเพย์" ลงไป ไม่ได้ไปแคปรูป QR จากแอปธนาคารมาวาง
   ซึ่งถูกแล้ว เบอร์คือสิ่งที่เขามีอยู่ในหัว ระบบจึงต้องเป็นฝ่ายสร้าง QR ให้เอง

   payload เป็นมาตรฐาน EMVCo ที่ธนาคารไทยทุกเจ้าอ่านได้ ประกอบเองได้ด้วยโค้ดไม่กี่บรรทัด
   ไม่ต้องพึ่ง API ข้างนอก — ซึ่งสำคัญ เพราะการยิงเบอร์พร้อมเพย์ไปเว็บคนอื่นเพื่อขอรูป QR
   คือการส่งข้อมูลการเงินของช่างออกนอกองค์กรโดยไม่มีใครขอ

   ไม่ใส่ยอดเงิน (tag 54) โดยตั้งใจ — ให้คนโอนพิมพ์เอง จะเลี้ยงเท่าไหร่เป็นเรื่องของเขา */

/** CRC-16/CCITT-FALSE — ท้าย payload ของ EMVCo บังคับว่าต้องมี ธนาคารเช็คค่านี้ */
function crc16_(str) {
  var crc = 0xFFFF;
  for (var i = 0; i < str.length; i++) {
    crc ^= str.charCodeAt(i) << 8;
    for (var j = 0; j < 8; j++) {
      crc = (crc & 0x8000) ? (((crc << 1) ^ 0x1021) & 0xFFFF) : ((crc << 1) & 0xFFFF);
    }
  }
  return ('000' + crc.toString(16).toUpperCase()).slice(-4);
}

/**
 * สร้าง payload พร้อมเพย์จากเบอร์โทร / เลขบัตรประชาชน / เลข e-Wallet
 * คืนค่าว่างถ้าไม่ใช่รูปแบบที่รู้จัก — ผู้เรียกใช้ค่าว่างเป็นสัญญาณว่า "อันนี้ไม่ใช่พร้อมเพย์"
 */
function promptPayPayload_(raw) {
  var d = String(raw == null ? '' : raw).replace(/\D/g, '');
  var tag, val;
  if (d.length === 10 && d.charAt(0) === '0') { tag = '01'; val = '0066' + d.slice(1); }
  else if (d.length === 13) { tag = '02'; val = d; }     // เลขบัตรประชาชน
  else if (d.length === 15) { tag = '03'; val = d; }     // เลข e-Wallet
  else return '';

  // ความยาวเป็นเลขสองหลักเสมอตามมาตรฐาน ค่าที่ใช้ที่นี่ยาวไม่เกิน 99 ทั้งหมด
  function f(id, v) { return id + ('0' + v.length).slice(-2) + v; }

  var body = f('00', '01') +                              // เวอร์ชันของรูปแบบ
             f('01', '11') +                              // 11 = QR ใช้ซ้ำได้ ไม่ผูกยอด
             f('29', f('00', 'A000000677010111') + f(tag, val)) +
             f('53', '764') +                             // สกุลเงิน THB
             f('58', 'TH');
  return body + '6304' + crc16_(body + '6304');
}

/** เลขลำดับสูงสุดของปีปัจจุบัน — อ่านชีตครั้งเดียว แล้วให้ผู้เรียก ++ เอง */
function maxTicketSeq_() {
  var year = new Date().getFullYear() + 543;
  var sh = sheet_(SHEET_MAIN);
  if (sh.getLastRow() < 2) return 0;

  var head = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0];
  var c = head.indexOf(FIELD_MAP.ticket_id) + 1;
  if (c === 0) return 0;

  // ดึงเฉพาะคอลัมน์เลขที่ใบ ไม่ต้องลากทั้งชีตมาเหมือนเดิม
  var ids = sh.getRange(2, c, sh.getLastRow() - 1, 1).getValues();
  var max = 0;
  for (var i = 0; i < ids.length; i++) {
    var m = /^MT-(\d{4})\/(\d{4})$/.exec(String(ids[i][0] || ''));
    if (m && Number(m[2]) === year) max = Math.max(max, Number(m[1]));
  }
  return max;
}

function formatTicketId_(seq) {
  return 'MT-' + ('000' + seq).slice(-4) + '/' + (new Date().getFullYear() + 543);
}

function nextTicketId_() {
  return formatTicketId_(maxTicketSeq_() + 1);
}

/** เก็บรูปลง Drive แล้วคืนลิงก์ — เซลล์ Sheet รับได้ 50,000 ตัวอักษร ≈ รูป 37KB เท่านั้น */
function saveImage_(dataUrl, ticketId) {
  if (!dataUrl) return '';
  var folderId = driveId_(prop_('DRIVE_FOLDER_ID'));
  if (!folderId) return '';

  var m = /^data:(image\/[a-z.+-]+);base64,(.*)$/i.exec(String(dataUrl));
  if (!m) return '';

  // base64 ยาว n ตัว ≈ n*3/4 ไบต์ — เช็คก่อน decode จะได้ไม่เปลือง memory
  if (m[2].length * 0.75 > MAX_IMAGE_BYTES) {
    throw new Error('รูปใหญ่เกิน ' + Math.round(MAX_IMAGE_BYTES / 1048576) + 'MB — กรุณาถ่ายใหม่หรือย่อขนาดก่อน');
  }

  var ext = m[1].indexOf('png') > -1 ? 'png' : 'jpg';
  var blob = Utilities.newBlob(Utilities.base64Decode(m[2]), m[1],
                               ticketId.replace(/\//g, '-') + '.' + ext);
  var folder;
  try {
    folder = DriveApp.getFolderById(folderId);
  } catch (e) {
    /* บอกให้ตรงจุดว่าต้องไปแก้ที่ไหน ไม่ใช่โยนข้อความดิบของ Google ที่อ่านไม่รู้เรื่อง
       ผู้แจ้งเห็นข้อความนี้บนมือถือกลางโรงงาน เขาต้องรู้ว่าต้องไปตามใคร */
    throw new Error('เก็บรูปไม่ได้ — ค่า DRIVE_FOLDER_ID ใน Script Properties ไม่ถูกต้อง ' +
                    '(ต้องเป็นรหัสโฟลเดอร์เปล่า ๆ ไม่ใช่ลิงก์) แจ้งผู้ดูแลระบบ');
  }
  var file = folder.createFile(blob);

  // ค่าเริ่มต้นยังเป็น public link เพื่อให้เปิดจากมือถือได้เหมือนเดิม
  // แต่ถ้ารูปในไลน์ผลิตถือเป็นความลับ ให้เปลี่ยนค่าในชีตตั้งค่าเป็น "เฉพาะในองค์กร"
  try {
    if (String(cfg_('สิทธิ์รูปภาพ', 'ทุกคนที่มีลิงก์')).trim() === 'เฉพาะในองค์กร') {
      file.setSharing(DriveApp.Access.DOMAIN_WITH_LINK, DriveApp.Permission.VIEW);
    } else {
      file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    }
  } catch (e) {
    Logger.log('ตั้งสิทธิ์ไฟล์ไม่สำเร็จ: ' + e.message);
  }
  return file.getUrl();
}

function appendTicket_(t, sh, head) {
  sh = sh || sheet_(SHEET_MAIN);
  head = head || sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0];

  var keyOf = {};
  Object.keys(FIELD_MAP).forEach(function (k) { keyOf[FIELD_MAP[k]] = k; });

  var seqNo = sh.getLastRow();                 // header อยู่แถว 1 จึงเท่ากับจำนวนใบเดิม + 1
  sh.appendRow(head.map(function (h) {
    if (h === 'ลำดับ') return seqNo;
    if (h === 'วันที่แจ้ง') return t.created_at;
    var k = keyOf[h];
    return k && t[k] !== undefined ? deFormula_(t[k]) : '';
  }));
}

function apiCreateTicket(payload) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);                       // กันสองคนกดพร้อมกันแล้วได้เลขซ้ำ
  try {
    if (!payload) throw new Error('ไม่มีข้อมูลใบแจ้งซ่อม');
    if (!payload.description || !String(payload.description).trim()) {
      throw new Error('ต้องระบุรายละเอียดอาการเสีย');
    }
    if (needsMachine_(payload.work_type) && !payload.machine_name) {
      throw new Error('ลักษณะงานเป็นเครื่องจักร ต้องเลือกเครื่องจักรด้วย');
    }
    var want = String(payload.action_needed || '').trim();
    if (!want) throw new Error('ต้องเลือกความต้องการ (ซ่อมเอง หรือ เรียกช่างซ่อมบำรุง)');
    if (ACTION_NEEDED.indexOf(want) === -1) {
      throw new Error('ความต้องการต้องเป็น: ' + ACTION_NEEDED.join(' หรือ '));
    }

    var machine = payload.machine_name ? assertKnownMachine_(payload.machine_name) : '';

    /* ไม่บังคับกรอก — ใบงานสร้าง/งานอาคารไม่มีเครื่องจักรให้พูดถึง เว้นว่างได้
       แต่ถ้ากรอกมา ต้องเป็นค่าใดค่าหนึ่งในสองค่านี้เท่านั้น ไม่งั้นคอลัมน์จะแตกเป็นข้อความอิสระ
       แบบเดียวกับที่ชื่อเครื่องจักรเคยแตกเป็น 117 แบบ */
    var down = String(payload.machine_down || '').trim();
    if (down && MACHINE_DOWN.indexOf(down) === -1) {
      throw new Error('สถานะเครื่องต้องเป็น: ' + MACHINE_DOWN.join(' หรือ '));
    }
    if (down && !machine) down = '';          // ไม่มีเครื่อง ก็ไม่มีอะไรให้หยุด
    /* ค่าว่างบนใบที่มีเครื่องจักร แปลไม่ได้ว่าอะไร — สมุดเครื่องจักรอ่านว่า "ไม่หยุด"
       ส่วน %Breakdown อ่านว่า "หยุด" สองหน้าจอพูดคนละเรื่องเกี่ยวกับใบเดียวกัน
       บังคับให้มีค่าเสมอ แล้วความกำกวมก็จบที่ต้นทาง ไม่ต้องไปตีความทีหลัง */
    if (machine && !down) {
      throw new Error('ต้องระบุว่าเครื่องหยุดเดินหรือยังเดินต่อได้ — ค่านี้ใช้ทั้งสมุดเครื่องจักรและ % Breakdown');
    }

    var priority = PRIORITIES.filter(function (p) { return p.key === payload.priority; }).length
      ? payload.priority : PRIORITY_DEFAULT;

    var id = nextTicketId_();
    var now = new Date();
    var t = {
      ticket_id: id, created_at: now,
      department: String(payload.department || ''), reporter: String(payload.reporter || ''),
      work_type: String(payload.work_type || ''), machine_name: machine,
      description: String(payload.description).trim(), cause: String(payload.cause || ''),
      action_needed: want,
      cost: 0, pr_no: '', status_legacy: 'รอซ่อม', status: STATUS_OPEN,
      priority: priority, due_at: dueFrom_(now, priority),
      assignee: String(payload.assignee || ''),
      started_at: '', completed_at: '', technician: '', repair_action: '', repair_minutes: '',
      verified_by: '', verified_at: '', verification_status: '', rejection_note: '',
      reject_count: 0, source: String(payload.source || 'แจ้งซ่อม'),
      image_url: '', machine_down: down,
      part_ref: partRefStamp_(payload.part_ref),
      /* ช่องนี้ปกติว่าง — มีค่าเฉพาะใบอะไหล่ที่ระบบเปิดเองจาก apiPartOut
         ตรวจว่ามีใบต้นทางจริงอยู่ด้วย ไม่ใช่ปล่อยให้เขียนเลขอะไรก็ได้ลงชีต */
      related_id: String(payload.related_id || '').trim().slice(0, 40)
    };

    /* รูปแนบพังต้องไม่ทำให้ใบแจ้งซ่อมหายไปทั้งใบ
       ผู้แจ้งกรอกฟอร์มมาจนครบแล้ว การโยนทิ้งทั้งหมดเพราะอัปรูปไม่ผ่าน
       คือวิธีที่ทำให้เขาเลิกใช้ระบบแล้วกลับไปโทรบอกช่างเหมือนเดิม
       ใบเข้าระบบก่อน แล้วค่อยบอกว่ารูปไม่ผ่านเพราะอะไร */
    var imgWarn = '';
    try {
      t.image_url = saveImage_(payload.image_base64, id);
    } catch (e) {
      imgWarn = e.message;
      Logger.log('แนบรูปไม่สำเร็จสำหรับ ' + id + ': ' + e.message);
    }

    appendTicket_(t);
    SpreadsheetApp.flush();                   // ต้อง commit ก่อนปล่อย lock ไม่งั้นคนถัดไปอ่านไม่เจอ = เลขซ้ำ

    writeAudit_('สร้างใบแจ้งซ่อม', id, [
      { field: 'เครื่องจักร', oldValue: '', newValue: machine },
      { field: 'ผู้แจ้ง', oldValue: '', newValue: t.reporter }
    ], t.reporter || 'ผู้แจ้ง');

    /* แจ้งว่าเครื่องหยุด = Machine log ขึ้นว่าหยุดทันที ไม่ต้องรอหัวหน้ามากดซ้ำ
       ห่อ try ไว้ เพราะใบแจ้งซ่อมเข้าระบบแล้ว ถ้าเขียนสถานะพลาดต้องไม่ลากใบหายไปด้วย
       เหตุผลเดียวกับที่แนบรูปไม่ผ่านแล้วใบยังอยู่ */
    if (down === MACHINE_DOWN_YES) {
      try {
        logMachineStatus_(machine, MSTATUS_STOP,
          id + ' — ' + String(payload.description).trim(),
          t.reporter || 'ผู้แจ้ง', now, true);     // true = อยู่ใน lock ของ apiCreateTicket แล้ว
      } catch (e) {
        Logger.log('อัปเดตสถานะเครื่องจาก ' + id + ' ไม่สำเร็จ: ' + e.message);
      }
    }

    notifyNewTicket_(t);
    return { ok: true, ticket_id: id, image_url: t.image_url, due_at: iso_(t.due_at),
             imageWarning: imgWarn };
  } finally {
    lock.releaseLock();
  }
}

/* ─────────── แยกเคสอะไหล่ที่ต้องส่งซ่อมภายนอก ───────────
   เรียกจากปุ่มในใบซ่อมเครื่อง หลังเครื่องซ่อมเสร็จแล้ว

   ใบซ่อมเครื่อง "ไม่ถูกแตะเลย" — มันจบที่ตอนช่างกดซ่อมเสร็จอยู่แล้ว (completed_at)
   ที่ทำคือเปิดใบที่สองสำหรับตามของ ซึ่งเป็นคนละงาน คนละความหมายกับ "เครื่องเสีย"

   แยกเป็นสองใบแทนการเพิ่มสถานะใหม่ เพราะคำถามของสองใบนี้ต่างกันจริง ๆ:
     ใบเครื่อง — เครื่องหยุดนานแค่ไหน (ต้องจบตอนเครื่องเดิน)
     ใบอะไหล่ — ของอยู่ที่ไหน กำหนดคืนเมื่อไร (จบตอนของกลับมา)
   ยัดรวมใบเดียวแล้วตอบได้ทีละคำถามเท่านั้น อีกคำถามจะกลายเป็นข้อมูลเท็จ */
function apiPartOut(token, p) {
  var user = requireAuth_(token);
  p = p || {};

  var from   = String(p.from || '').trim();
  var part   = String(p.part || '').trim();
  var vendor = String(p.vendor || '').trim();
  var note   = String(p.note || '').trim();
  var back   = toDate_(p.expectBack);

  if (!from)   throw new Error('ต้องระบุใบซ่อมต้นทาง');
  if (!part)   throw new Error('ต้องระบุชื่ออะไหล่ที่ส่งซ่อม');
  if (!vendor) throw new Error('ต้องระบุผู้รับซ่อมภายนอก — ไม่งั้นไม่มีใครรู้ว่าของอยู่ที่ไหน');
  if (!back)   throw new Error('ต้องระบุกำหนดรับคืน — ไม่มีกำหนดก็ไม่มีใครตามของ');

  /* คอลัมน์ "ใบต้นทาง" อยู่ท้ายตาราง เติมหัวให้เองถ้าชีตยังไม่มี
     ไม่งั้นค่าใบต้นทางจะถูกเมินตอนเขียนแถว แล้วใบใหม่จะจำใบเดิมไม่ได้เลย
     (appendTicket_ เขียนตามหัวของชีตจริง ไม่ใช่ตาม HEADERS) */
  addMissingCols_(SHEET_MAIN, HEADERS);

  var all = rowsToObjects_();
  var src = null;
  all.forEach(function (t) { if (String(t.ticket_id) === from) src = t; });
  if (!src) throw new Error('ไม่พบใบแจ้งซ่อม ' + from);
  if (String(src.status || '').trim() === STATUS_CANCEL) {
    throw new Error('ใบ ' + from + ' ถูกยกเลิกไปแล้ว');
  }

  /* เครื่องต้องซ่อมเสร็จก่อน — นี่คือหัวใจของเรื่องนี้
     ถ้าแยกก่อน ใบเครื่องยังค้างและเวลาหยุดเครื่องก็ยังไม่ถูกบันทึกอยู่ดี
     ข้อความจึงบอกทางที่ต้องทำต่อ ไม่ใช่แค่ปฏิเสธ */
  if (!src.completed_at) {
    throw new Error('ใบ ' + from + ' ยังไม่ได้กด "ซ่อมเสร็จ" — กดซ่อมเสร็จให้เครื่องก่อน แล้วจึงแยกเคสอะไหล่');
  }

  /* หนึ่งใบเครื่อง = หนึ่งใบอะไหล่ อะไหล่หลายชิ้นให้ใส่รวมในใบเดียว
     ถ้าแยกหลายใบต่อใบเดียว ยอดค่าซ่อมภายนอกจะถูกนับซ้ำในรายงาน */
  var dup = null;
  all.forEach(function (t) {
    if (!dup && String(t.related_id || '').trim() === from) dup = t;
  });
  if (dup) throw new Error('ใบ ' + from + ' แยกเคสอะไหล่ไปแล้วที่ใบ ' + dup.ticket_id);

  var machine = String(src.machine_name || '').trim();
  var res = apiCreateTicket({
    department: String(src.department || 'ฝ่ายซ่อมบำรุง'),
    reporter: user.name,
    work_type: WORK_PART,
    machine_name: '',                      // ตั้งใจ (ดู WORK_PART) — ไม่ให้สถิติเครื่องขยับ
    machine_down: '',
    description: 'อะไหล่ที่เปลี่ยนออกจากใบ ' + from +
                 (machine ? ' (' + machine + ')' : '') + ': ' + part +
                 (note ? ' — ' + note : ''),
    cause: 'อะไหล่ชำรุด — ส่งซ่อมภายนอก',
    action_needed: 'ต้องการเรียกช่างซ่อมบำรุง',
    priority: 'ไม่เร่งด่วน',
    assignee: user.name,
    related_id: from,
    source: 'แยกเคสอะไหล่'
  });

  /* ตั้งเป็น "ส่งซ่อมภายนอก" ผ่านทางเดิม ไม่เขียนชีตเอง
     เพื่อให้ได้ทั้งการตรวจฟิลด์ การประทับ started_at และบันทึก Audit ครบเหมือนใบอื่น
     ถ้าขั้นนี้พลาด ใบยังอยู่สถานะ "รอซ่อม" ซึ่งแก้ได้ด้วยมือ ไม่มีอะไรหาย */
  apiUpdateTicket(token, res.ticket_id, {
    status: STATUS_OUT,
    vendor: vendor,
    expect_back: iso_(back)
  });

  writeAudit_('แยกเคสอะไหล่ส่งซ่อมภายนอก', from, [
    { field: 'ใบอะไหล่ที่เปิดใหม่', oldValue: '',
      newValue: res.ticket_id + ' · ' + vendor + ' · กำหนดรับคืน ' + thDate_(back) }
  ], user.name);

  return { ok: true, ticket_id: res.ticket_id };
}

/* ─────────── แก้ไขใบแจ้งซ่อม ───────────
   แยก logic ออกเป็น internal เพื่อให้ทั้งฝั่งล็อกอินและฝั่งตรวจรับ ISO ใช้ร่วมกันได้
   โดยที่ apiUpdateTicket บังคับ token ส่วน apiVerifyTicket จำกัดฟิลด์แทน            */

function updateTicketInternal_(ticketId, changes, ctx) {
  ctx = ctx || {};
  /* แปลงชื่อคนตรงนี้ที่เดียว เพราะทุกเส้นทางที่เขียนชีต (แก้ใบ · จ่ายงานหลายใบ · ตรวจรับ)
     วิ่งผ่านฟังก์ชันนี้หมด ถ้าไปดักที่ apiUpdateTicket จะหลุดทางอื่น */
  ['technician', 'assignee'].forEach(function (f) {
    if (changes && changes[f] !== undefined) changes[f] = canonTech_(changes[f]);
  });
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var sh = sheet_(SHEET_MAIN);
    var lastCol = sh.getLastColumn();
    var head = sh.getRange(1, 1, 1, lastCol).getValues()[0];
    var col = head.indexOf(FIELD_MAP.ticket_id) + 1;
    if (col === 0) throw new Error('ไม่พบคอลัมน์หมายเลขแจ้งซ่อม');
    if (sh.getLastRow() < 2) throw new Error('ไม่พบใบแจ้งซ่อม ' + ticketId);

    var ids = sh.getRange(2, col, sh.getLastRow() - 1, 1).getValues();
    var rowIndex = -1;
    for (var i = 0; i < ids.length; i++) {
      if (String(ids[i][0]) === String(ticketId)) { rowIndex = i + 2; break; }
    }
    if (rowIndex === -1) throw new Error('ไม่พบใบแจ้งซ่อม ' + ticketId);

    // อ่านทั้งแถวครั้งเดียว แก้ใน memory แล้วค่อยเขียนกลับ — เดิม setValue ทีละ cell = หลาย API call
    var rowVals = sh.getRange(rowIndex, 1, 1, lastCol).getValues()[0];
    var colOf = function (key) {
      var h = FIELD_MAP[key];
      return h ? head.indexOf(h) : -1;
    };
    var getVal = function (key) {
      var c = colOf(key);
      return c === -1 ? '' : rowVals[c];
    };

    /* บางเส้นทางเรียกได้โดยไม่ต้องล็อกอิน จึงต้องบังคับว่าใบต้องอยู่สถานะที่ถูกต้องก่อน
       เช็คตรงนี้เพราะแถวถูกอ่านแล้วและยังอยู่ในล็อก ถ้าไปเช็คข้างนอกจะมีช่องให้สถานะ
       เปลี่ยนระหว่างที่เช็คเสร็จกับตอนเขียนจริง */
    if (ctx.requireStatus && String(getVal('status') || '').trim() !== ctx.requireStatus) {
      throw new Error('ใบนี้อยู่สถานะ "' + (getVal('status') || '—') + '" จึงทำรายการนี้ไม่ได้');
    }

    /* อะไหล่ของใบที่ซ่อมจบไปแล้ว = เติมข้อมูลย้อนหลัง เป็นสิทธิ์ของหัวหน้างานขึ้นไป
       เดิมกันด้วยการซ่อนปุ่มอย่างเดียว ซึ่งไม่ใช่การกันสิทธิ์ — ใบที่ปิดและส่งให้คลัง
       ตัดสต๊อกไปแล้วเมื่อสัปดาห์ก่อน ถ้าใครแก้รหัสทีหลังได้ ยอดที่ไม่ตรงจะหาสาเหตุไม่เจอ
       ctx.rank ไม่ถูกส่ง = เส้นทางภายใน (ตรวจรับ · จ่ายงานหลายใบ) ซึ่งไม่แตะช่องนี้อยู่แล้ว */
    /* "เครื่องหยุดเดิน" อยู่ในกองเดียวกับอะไหล่และค่าใช้จ่าย เพราะมันขยับ %Breakdown
       ของทั้งแผนกโดยตรง ช่างกดเองได้ตอนใบยังเปิด (ตอนนั้นเขาคือคนเดียวที่รู้ว่า
       เครื่องเดินอยู่ไหม) แต่ใบที่ปิดไปแล้วแก้ได้เฉพาะหัวหน้า ไม่งั้นเดือนไหนตัวเลขไม่สวย
       ก็ย้อนไปติ๊ก "ไม่หยุด" ให้ใบเก่าได้เรื่อย ๆ */
    if (changes && ctx.rank !== undefined && ctx.rank < RANK.LEAD && getVal('completed_at') &&
        (changes.parts !== undefined || changes.cost !== undefined ||
         changes.cost_items !== undefined || changes.machine_down !== undefined)) {
      throw new Error('ใบนี้ซ่อมจบแล้ว การแก้อะไหล่ ค่าใช้จ่าย หรือสถานะเครื่องหยุดย้อนหลัง ต้องให้หัวหน้างานขึ้นไปเป็นคนแก้');
    }

    var work = {};
    Object.keys(changes || {}).forEach(function (k) {
      if (FIELD_MAP[k]) work[k] = changes[k];
    });

    /* "คนเป็นคนกรอกเวลามาเอง" ต้องจำไว้ตรงนี้ ก่อนที่ระบบจะประทับเวลาให้เองข้างล่าง
       ไม่งั้นตัวตรวจเวลาจะไปเล่นงานเวลาที่ระบบประทับเอง แล้วใบที่มีเวลาเสร็จแต่ไม่มีเวลาเริ่ม
       (เปิดใบแล้วข้ามไปรอตรวจเลย) จะกดเริ่มซ่อมไม่ได้อีกเลย เพราะ started_at ที่เพิ่งประทับ
       เป็นเวลาปัจจุบัน ซึ่งอยู่หลังเวลาเสร็จเดิมเสมอ */
    var userStart = work.started_at !== undefined;
    var userEnd   = work.completed_at !== undefined;

    // เปลี่ยนระดับความสำคัญแล้วไม่ได้กำหนดวันเองมาด้วย → เลื่อนกำหนดเสร็จตามระดับใหม่
    if (work.priority && !work.due_at) {
      work.due_at = dueFrom_(toDate_(getVal('created_at')) || new Date(), work.priority);
    }

    // กดเริ่มซ่อม / ปิดงาน แล้วยังไม่ได้ส่งเวลามา ให้ระบบประทับเองฝั่ง server
    if ((work.status === STATUS_DOING || work.status === STATUS_OUT) &&
        !work.started_at && !getVal('started_at')) {
      work.started_at = new Date();
    }
    if ((work.status === STATUS_WAIT || work.status === STATUS_DONE) &&
        !work.completed_at && !getVal('completed_at')) {
      work.completed_at = new Date();
    }

    /* ยอดรวมค่าใช้จ่ายคิดที่ server เหตุผลเดียวกับนาทีซ่อม — ใบที่มีรายการย่อยอยู่
       แล้วยอดรวมไม่เท่าผลบวก คือเลขที่ไม่มีใครกล้าใช้ในที่ประชุม

       อ่านรายการจากแถวเดิมด้วยถ้าครั้งนี้ไม่ได้ส่งมา — ช่างกดเปลี่ยนสถานะบนใบที่มีรายการอยู่
       หน้าจอจะส่ง cost เก่ามาด้วยทุกครั้ง ถ้าไม่ทับก็จะกลายเป็นยอดเก่าก่อนแก้รายการ */
    var costText = work.cost_items !== undefined ? work.cost_items : getVal('cost_items');
    var costItems = parseCosts_(costText);
    if (costItems.length) {
      work.cost = costsSum_(costItems);
    } else if (work.cost_items !== undefined && String(getVal('cost_items') || '').trim()) {
      /* ลบรายการย่อยออกหมด = ยอดรวมไม่ได้อ้างอิงอะไรอีกแล้ว ต้องเป็นศูนย์
         ค้างยอดเก่าไว้ คือใบที่มียอดค่าใช้จ่ายลอยอยู่โดยไม่มีอะไรรองรับสักบาท

         เช็ค getVal ด้วย — ใบที่ไม่เคยมีรายการย่อยเลย ยอดก้อนเดียวของมันยังเป็นของจริง
         ห้ามล้างทิ้งเพราะหน้าจอส่ง cost_items ว่างมาด้วยทุกครั้งที่กดบันทึก */
      work.cost = 0;
    }

    // นาทีที่ใช้ซ่อมต้องคิดที่ server เท่านั้น ไม่งั้น MTTR ปลอมได้จากหน้าเว็บ
    var startEff = toDate_(work.started_at !== undefined ? work.started_at : getVal('started_at'));
    var endEff   = toDate_(work.completed_at !== undefined ? work.completed_at : getVal('completed_at'));

    /* ตรวจเฉพาะเวลาที่คนกรอกมาเอง ไม่ตรวจเวลาที่ระบบประทับให้
       ใบเก่าที่เวลาเพี้ยนอยู่แล้วต้องยังแก้ฟิลด์อื่นและยังปิดงานได้ ไม่งั้นใบที่ข้อมูลเสีย
       จะกลายเป็นใบที่แตะอะไรไม่ได้เลย ซึ่งแย่กว่าปล่อยให้ตัวเลขเพี้ยน */
    var ceiling = new Date(Date.now() + 5 * 60000);     // เผื่อนาฬิกาเครื่องที่กรอกเดินเร็ว
    if (userStart && startEff && startEff > ceiling) throw new Error('เวลาเริ่มซ่อมเป็นเวลาในอนาคต');
    if (userEnd && endEff && endEff > ceiling) throw new Error('เวลาซ่อมเสร็จเป็นเวลาในอนาคต');
    if ((userStart || userEnd) && startEff && endEff && endEff < startEff) {
      throw new Error('เวลาซ่อมเสร็จต้องไม่ก่อนเวลาเริ่มซ่อม');
    }

    if (startEff && endEff && endEff >= startEff) {
      work.repair_minutes = Math.round((endEff - startEff) / 60000);
    } else if ((userStart || userEnd) && (!startEff || !endEff)) {
      /* ลบเวลาข้างใดข้างหนึ่งทิ้งแล้วนาทีเดิมค้างอยู่ = MTTR อ้างอิงเวลาที่ไม่มีแล้ว
         ล้างทิ้งไปเลย ให้เห็นว่า "ยังไม่รู้" ดีกว่าโชว์ตัวเลขที่พิสูจน์ไม่ได้ */
      work.repair_minutes = '';
    }

    // ส่งกลับแก้ไข = นับจำนวนครั้งเพิ่มเองที่ server
    if (work.verification_status && String(work.verification_status).indexOf('ส่งกลับ') > -1) {
      work.reject_count = (Number(getVal('reject_count')) || 0) + 1;
      work.status = STATUS_DOING;
      work.completed_at = '';
      work.repair_minutes = '';
    }
    if (work.verification_status && !work.verified_at) work.verified_at = new Date();

    // สถานะ 4 ขั้นของระบบใหม่ ต้อง map กลับเป็น 2 ค่าเดิมเสมอ ให้สูตร/Pivot เดิมยังนับได้
    if (work.status !== undefined) {
      work.status_legacy = work.status === STATUS_DONE   ? 'ซ่อมแล้ว'
                         : work.status === STATUS_CANCEL ? 'ยกเลิก'
                         : 'รอซ่อม';
    }
    if (work.machine_name) work.machine_name = assertKnownMachine_(work.machine_name);
    if (work.cost !== undefined) work.cost = Number(work.cost) || 0;

    var prevAssignee = String(getVal('assignee') || '').trim();
    var diffs = [];
    var touched = [];

    Object.keys(work).forEach(function (key) {
      var c = colOf(key);
      if (c === -1) return;
      var v = work[key];
      if (DATE_FIELDS.indexOf(key) > -1 && v) v = new Date(v);
      else v = deFormula_(v);                 // ข้อความที่แก้ทีหลังต้องกันสูตรเหมือนตอนเปิดใบ
      var before = rowVals[c];
      if (String(iso_(before)) === String(iso_(v))) return;    // ไม่เปลี่ยนจริง ไม่ต้องเขียน
      rowVals[c] = v;
      touched.push(c);
      diffs.push({ field: FIELD_MAP[key], oldValue: before, newValue: v });
    });

    var auditAction = ctx.action || 'แก้ไขใบแจ้งซ่อม';
    if (ctx.needDueReason) {          // ชื่อเดิม — ครอบทั้งกำหนดเสร็จ (dueReason) และกำหนดรับคืน (backReason)
      var moves = [];
      var dd = diffs.filter(function (d) { return d.field === FIELD_MAP.due_at; })[0];
      var dueWas = dd ? toDate_(dd.oldValue) : null, dueNow = dd ? toDate_(dd.newValue) : null;
      if (dueWas && (!dueNow || Math.abs(dueNow.getTime() - dueWas.getTime()) >= 60000)) {
        if (!ctx.dueReason) throw new Error('ต้องระบุเหตุผลที่เลื่อนหรือเปลี่ยนวันกำหนดเสร็จ');
        moves.push(DUE_ACTION + ' — ' + ctx.dueReason);
      }
      var bd = diffs.filter(function (d) { return d.field === FIELD_MAP.expect_back; })[0];
      var backWas = bd ? toDate_(bd.oldValue) : null, backNow = bd ? toDate_(bd.newValue) : null;
      if (backWas && (!backNow || dayKey_(backWas) !== dayKey_(backNow))) {
        if (!ctx.backReason) throw new Error('ต้องระบุเหตุผลที่เลื่อนหรือเปลี่ยนวันกำหนดรับคืน');
        moves.push(BACK_ACTION + ' — ' + ctx.backReason);
      }
      if (moves.length) auditAction = (auditAction === 'แก้ไขใบแจ้งซ่อม' ? '' : auditAction + ' · ') + moves.join(' · ');
    }

    if (touched.length) {
      // เขียนเฉพาะช่วงคอลัมน์ที่แตะจริง ไม่ทับทั้งแถวเผื่อมีสูตรอยู่นอกช่วง
      var minC = Math.min.apply(null, touched);
      var maxC = Math.max.apply(null, touched);
      sh.getRange(rowIndex, minC + 1, 1, maxC - minC + 1)
        .setValues([rowVals.slice(minC, maxC + 1)]);
      SpreadsheetApp.flush();
      writeAudit_(auditAction, ticketId, diffs, ctx.who);
    }

    // แจ้งเตือนหลังเขียนเสร็จ และยิงเฉพาะตอนเปลี่ยนจริง ไม่ใช่ทุกครั้งที่มีฟิลด์นี้ส่งมา
    /* ส่งเมลเฉพาะคนที่ "เพิ่งถูกเพิ่ม" ไม่ใช่ทุกคนในรายการ
       ไม่งั้นเพิ่มช่างคนที่สาม คนที่หนึ่งกับสองจะโดนเมลซ้ำโดยไม่มีอะไรเปลี่ยนสำหรับเขา */
    if (!ctx.quiet) {
      if (work.assignee && String(work.assignee).trim() !== prevAssignee) {
        var had = nameList_(prevAssignee);
        var added = nameList_(work.assignee).filter(function (n) { return had.indexOf(n) === -1; });
        if (added.length) notifyAssigned_(ticketId, added.join(','));
      }
      if (work.status === STATUS_WAIT) notifyWaitVerify_(ticketId);
    }

    return { ok: true, changed: diffs.length, repair_minutes: work.repair_minutes };
  } finally {
    lock.releaseLock();
  }
}

/**
 * แก้ไขใบแจ้งซ่อม — ต้องล็อกอิน
 * ⚠️ signature เปลี่ยนจาก Rev.1: เพิ่ม token เป็นพารามิเตอร์ตัวแรก
 */
/* ฟิลด์ที่เป็นการ "วางแผนและจ่ายงาน" — ตาม Role ที่กำหนด เป็นงานของ Management & Lead
   pr_no = เลขใบขอซื้อจาก ERP หัวหน้าซ่อมบำรุง/หัวหน้าช่างเทคนิคเป็นคนกรอก ใช้ส่งต่อให้ฝ่ายบัญชี */
var LEAD_ONLY_FIELDS = ['priority', 'due_at', 'assignee', 'pr_no', 'cancel_reason'];

/* ═══════════ แผนภาพอะไหล่ (Exploded view) ═══════════
   ข้อมูลอยู่ในชีต ไม่ใช่ในโค้ด — เพิ่มเครื่องหรือมอเตอร์ตัวใหม่ได้โดยไม่ต้อง deploy

     ชีต "แผนภาพอะไหล่"  1 แถว = 1 รูป  (รหัส · ชื่อ · เครื่องจักร · ไฟล์รูปบน Drive)
     ชีต "ชิ้นส่วน"      1 แถว = 1 เลขอ้างอิงบนรูป (เลขที่ · ชื่อ · ตำแหน่งบนรูป · รหัส Stock)

   ตำแหน่งเลขบนรูปเก็บเป็น "% ของรูป" ("x,y,w,h" หลายจุดคั่นด้วย ;) ไม่ใช่พิกเซล
   เปลี่ยนไฟล์เป็นความละเอียดสูงกว่าแล้วจุดยังตรงที่เดิม

   ใบแจ้งซ่อมเก็บ "รหัสแผนภาพ#เลขที่ · ชื่อ" ไว้ในคอลัมน์ ชิ้นส่วนที่เสีย
   ส่วนหน้า "รหัสแผนภาพ#เลขที่" ใช้นับสถิติรายชิ้น ส่วนชื่อเป็นภาพถ่ายตอนแจ้ง
   ถ้าชีตถูกแก้เลขภายหลัง ใบเก่ายังอ่านรู้เรื่อง

   ภาพ/ตารางที่มาจากคู่มือผู้ผลิตเป็นลิขสิทธิ์ของเขา ใช้ภายในโรงงานเท่านั้น ห้ามใส่ในรีโปสาธารณะ */

var SHEET_PARTDIAG = 'แผนภาพอะไหล่';
var SHEET_PARTS    = 'ชิ้นส่วน';
var PARTDIAG_HEAD  = ['รหัสแผนภาพ', 'ชื่อแผนภาพ', 'เครื่องจักร', 'ไฟล์รูป', 'แหล่งที่มา', 'หมายเหตุ', 'ใช้งาน'];
var PARTS_HEAD     = ['รหัสแผนภาพ', 'เลขที่', 'ชื่อ (อังกฤษ)', 'ชื่อไทย', 'ตำแหน่งบนรูป',
                      'รหัสผู้ผลิต', 'รหัส Stock', 'จำนวนต่อชุด', 'ชุดซ่อม', 'หมายเหตุ', 'รูปปกติ'];
var PART_SEP       = ' · ';
var PART_PHOTO_MAX = 1048576;       // รูปสภาพปกติของชิ้นส่วน (ย่อจากมือถือมาแล้ว ปกติไม่ถึง 200KB)
var PART_DIR_NAME  = 'EngineerHub - แผนภาพอะไหล่';   // โฟลเดอร์สำรองเมื่อแผนภาพไม่มีไฟล์รูปให้อิงโฟลเดอร์
var PART_IMAGE_MAX = 3 * 1048576;   // ผ่าน google.script.run เป็น base64 — เกินนี้โหลดบนมือถือช้าจนช่างเลิกใช้

/** ชีตข้อความล้วนทั้งชีต — Sheets แปลง "15-1" เป็นวันที่ 15 ม.ค. ตอนวางข้อมูล เลขชิ้นส่วนเพี้ยนทันที */
function partSheet_(name, headers) {
  var ss = ss_();
  if (ss.getSheetByName(name)) return addMissingCols_(name, headers);
  var sh = ss.insertSheet(name);
  sh.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight('bold').setBackground('#e8fbf1');
  sh.setFrozenRows(1);
  sh.getRange(2, 1, sh.getMaxRows() - 1, headers.length).setNumberFormat('@');
  return name + ': สร้างใหม่';
}

/** ชีตยังไม่ถูกสร้างหรือยังว่าง = ไม่มีแผนภาพ ไม่ใช่ error — ระบบเก่าที่ยังไม่รัน upgradeSheet() ต้องไม่พัง */
function partsRead_(name) {
  var sh = ss_().getSheetByName(name);
  return sh && sh.getLastRow() > 1 ? readSheet_(name) : [];
}

/** "x,y,w,h;x,y,w,h" (เปอร์เซ็นต์ของรูป) -> [[x,y,w,h], …] ตัดชิ้นที่อ่านไม่ออกหรือตกขอบรูปทิ้ง
    ค่าเพี้ยนจากการพิมพ์มือต้องไม่ทำให้ทั้งหน้าพัง */
function parseSpots_(s) {
  var out = [];
  String(s == null ? '' : s).split(';').forEach(function (p) {
    var n = p.split(',').map(function (v) { return Number(String(v).trim()); });
    if (n.length !== 4 || n.some(function (v) { return !isFinite(v); })) return;
    if (n[0] < 0 || n[1] < 0 || n[2] <= 0 || n[3] <= 0 || n[0] + n[2] > 101 || n[1] + n[3] > 101) return;
    out.push(n);
  });
  return out;
}

function partIdOf_(row) { return String(row['รหัสแผนภาพ'] == null ? '' : row['รหัสแผนภาพ']).trim(); }

/** ใบที่ยังไม่ยกเลิก นับต่อชิ้น: { เลขที่: {n, last} } */
function partFails_(id) {
  var out = {};
  rowsToObjects_().forEach(function (t) {
    if (!t.part_ref || t.status === STATUS_CANCEL) return;
    var key = String(t.part_ref).split(PART_SEP)[0], i = key.indexOf('#');
    if (i < 1 || key.slice(0, i) !== id) return;
    var o = out[key.slice(i + 1)] || (out[key.slice(i + 1)] = { n: 0, last: '' });
    o.n++;
    if (String(t.created_at) > o.last) o.last = String(t.created_at);
  });
  return out;
}

/** รูปเป็น data URI — Drive ไม่ต้องเปิดแชร์สาธารณะ เพราะ web app ที่ deploy อ่านไฟล์ในนามเจ้าของ */
function partImage_(raw, max) {
  max = max || PART_IMAGE_MAX;
  var fid = driveId_(raw);
  if (!fid) throw new Error('แผนภาพนี้ยังไม่มีไฟล์รูป — อัปโหลดรูปขึ้น Google Drive แล้ววางลิงก์ในคอลัมน์ "ไฟล์รูป" ของชีต ' + SHEET_PARTDIAG);
  var blob;
  try { blob = DriveApp.getFileById(fid).getBlob(); }
  catch (e) { throw new Error('เปิดไฟล์รูปไม่ได้ — ตรวจลิงก์ในคอลัมน์ "ไฟล์รูป" และว่าบัญชีเจ้าของระบบเข้าถึงไฟล์นั้นได้'); }
  var type = blob.getContentType(), bytes = blob.getBytes();
  if (!/^image\/(png|jpe?g|gif|webp)$/.test(type)) throw new Error('ไฟล์ที่ลิงก์ไว้ไม่ใช่รูป (' + type + ')');
  if (bytes.length > max) {
    throw new Error('รูปใหญ่เกิน ' + Math.round(max / 1048576) + 'MB — ย่อก่อนอัปโหลด (รูปเส้นลาย PNG สีเทาเล็กกว่ามาก)');
  }
  return 'data:' + type + ';base64,' + Utilities.base64Encode(bytes);
}

/** รายการแผนภาพที่เปิดใช้งาน — ต้องล็อกอิน: ภาพจากคู่มือผู้ผลิตไม่ควรหลุดออกหน้าเว็บสาธารณะ */
function apiPartDiagrams(token) {
  requireAuth_(token, undefined, true);
  var n = {};
  partsRead_(SHEET_PARTS).forEach(function (p) {
    if (String(p['เลขที่']).trim()) { var k = partIdOf_(p); n[k] = (n[k] || 0) + 1; }
  });
  return partsRead_(SHEET_PARTDIAG)
    .filter(function (d) { return partIdOf_(d) && isActive_(d['ใช้งาน']); })
    .map(function (d) {
      var id = partIdOf_(d);
      return { id: id, name: String(d['ชื่อแผนภาพ'] || id), machine: String(d['เครื่องจักร'] || ''), parts: n[id] || 0 };
    });
}

function apiPartDiagram(token, id) {
  requireAuth_(token, undefined, true);
  id = String(id == null ? '' : id).trim();
  var d = partsRead_(SHEET_PARTDIAG).filter(function (r) { return partIdOf_(r) === id && isActive_(r['ใช้งาน']); })[0];
  if (!d) throw new Error('ไม่พบแผนภาพ "' + id + '"');

  var fails = partFails_(id);
  var str = function (v) { return v == null ? '' : String(v).trim(); };
  var out = {
    id: id, name: str(d['ชื่อแผนภาพ']) || id, machine: str(d['เครื่องจักร']),
    source: str(d['แหล่งที่มา']), note: str(d['หมายเหตุ']),
    parts: partsRead_(SHEET_PARTS).filter(function (p) { return partIdOf_(p) === id && str(p['เลขที่']); })
      .map(function (p) {
        var ref = str(p['เลขที่']), f = fails[ref] || {};
        return {
          ref: ref, en: str(p['ชื่อ (อังกฤษ)']), th: str(p['ชื่อไทย']), spots: parseSpots_(p['ตำแหน่งบนรูป']),
          mfr: str(p['รหัสผู้ผลิต']), sku: str(p['รหัส Stock']), qty: str(p['จำนวนต่อชุด']),
          kit: str(p['ชุดซ่อม']), note: str(p['หมายเหตุ']), photo: !!driveId_(p['รูปปกติ']), fails: f.n || 0, last: f.last || ''
        };
      })
  };
  /* รูปพังต้องไม่ทำให้ตารางชิ้นส่วนหายไปด้วย ช่างยังเปิดดูชื่อ/รหัสอะไหล่ได้ */
  /* ช่อง "ไฟล์รูป" ว่าง = แผนภาพแบบรายการล้วนโดยตั้งใจ (อุปกรณ์ที่ไม่มีภาพ exploded) ไม่ใช่ error
     มีลิงก์แต่เปิดไม่ได้ต่างหากที่ต้องบอก */
  if (driveId_(d['ไฟล์รูป'])) {
    try { out.image = partImage_(d['ไฟล์รูป']); } catch (e) { out.imageError = e.message; }
  }
  return out;
}

/** ที่เก็บรูปของแผนภาพ: โฟลเดอร์เดียวกับรูปแผนภาพ (เขียนได้แน่ เพราะบัญชีนี้เป็นคนวางไว้เอง)
    ไม่ใช้ DRIVE_FOLDER_ID ตรง ๆ — ที่ผ่านมาโฟลเดอร์นั้นบางที่บัญชีมีสิทธิ์แค่ดู เขียนไม่ได้ */
function partFolder_(id) {
  var d = partsRead_(SHEET_PARTDIAG).filter(function (r) { return partIdOf_(r) === id; })[0];
  var fid = d && driveId_(d['ไฟล์รูป']);
  if (fid) { try { return DriveApp.getFileById(fid).getParents().next(); } catch (e) { /* ใช้โฟลเดอร์สำรองด้านล่าง */ } }
  var it = DriveApp.getFoldersByName(PART_DIR_NAME);
  return it.hasNext() ? it.next() : DriveApp.createFolder(PART_DIR_NAME);
}

function partMatch_(id, ref) {
  return function (r) { return partIdOf_(r) === id && String(r['เลขที่']).trim() === ref; };
}

/** รูปสภาพปกติของชิ้นส่วน — ดึงทีละชิ้นตอนช่างกดเลือก ไม่ฝังมากับ apiPartDiagram (รูปทุกชิ้นรวมกันหนักเกินไป) */
function apiPartPhoto(token, id, ref) {
  requireAuth_(token, undefined, true);
  id = String(id == null ? '' : id).trim(); ref = String(ref == null ? '' : ref).trim();
  var p = partsRead_(SHEET_PARTS).filter(partMatch_(id, ref))[0];
  if (!p || !driveId_(p['รูปปกติ'])) return { photo: '' };
  try { return { photo: partImage_(p['รูปปกติ'], PART_PHOTO_MAX) }; }
  catch (e) { return { photo: '', error: e.message }; }
}

/** หัวหน้างานขึ้นไปเท่านั้น: แก้ข้อมูลหลักที่ทุกคนเห็น — ช่างทั่วไปดูได้อย่างเดียว
    รูปเดิมไม่ถูกลบจาก Drive (แค่เลิกชี้) และทุกครั้งลง Audit */
function apiSetPartPhoto(token, id, ref, dataUri) {
  var u = requireAuth_(token, 'LEAD');
  id = String(id == null ? '' : id).trim(); ref = String(ref == null ? '' : ref).trim();
  var m = /^data:(image\/(?:png|jpe?g|webp));base64,([A-Za-z0-9+\/=]+)$/.exec(String(dataUri || ''));
  if (!m) throw new Error('ไฟล์ต้องเป็นรูป PNG / JPG / WEBP');
  if (m[2].length * 0.75 > PART_PHOTO_MAX) {
    throw new Error('รูปใหญ่เกิน ' + Math.round(PART_PHOTO_MAX / 1048576) + 'MB — ถ่ายใหม่หรือย่อรูปก่อน');
  }
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var sh = sheet_(SHEET_PARTS), vals = sh.getDataRange().getValues();
    var head = vals[0].map(function (h) { return String(h).trim(); });
    var cId = head.indexOf('รหัสแผนภาพ'), cRef = head.indexOf('เลขที่'), cPhoto = head.indexOf('รูปปกติ');
    if (cPhoto < 0) throw new Error('ชีต ' + SHEET_PARTS + ' ยังไม่มีคอลัมน์ "รูปปกติ" — รัน upgradeSheet() ก่อน');
    var r = -1;
    for (var i = 1; i < vals.length; i++) {
      if (String(vals[i][cId]).trim() === id && String(vals[i][cRef]).trim() === ref) { r = i; break; }
    }
    if (r < 0) throw new Error('ไม่พบชิ้นส่วน ' + ref + ' ในแผนภาพ ' + id);

    var ext = m[1].indexOf('png') > -1 ? 'png' : m[1].indexOf('webp') > -1 ? 'webp' : 'jpg';
    var file = partFolder_(id).createFile(Utilities.newBlob(Utilities.base64Decode(m[2]), m[1],
      'part-' + id + '-' + ref.replace(/[^\w.-]/g, '_') + '-' + Date.now() + '.' + ext));
    sh.getRange(r + 1, cPhoto + 1).setValue(file.getUrl());
    SpreadsheetApp.flush();
    writeAudit_('เปลี่ยนรูปสภาพปกติของชิ้นส่วน', id + '#' + ref, [
      { field: 'รูปปกติ', oldValue: String(vals[r][cPhoto] || ''), newValue: file.getUrl() }
    ], u.name || u.email || '');
    return { ok: true };
  } finally {
    lock.releaseLock();
  }
}

/* ═══════════ ห้องสมุดคู่มือ (E-Book) ═══════════
   คู่มือเป็นไฟล์ PDF บน Drive — ระบบไม่เก็บเนื้อหา เก็บแค่ "ทะเบียน" กับ "ตารางผูก" ในชีต

     ชีต "คู่มือ"      1 แถว = 1 เล่ม (ชื่อ · หมวด · ลิงก์ Drive · จำนวนหน้า · สรุป)
     ชีต "คู่มือ-ผูก"  1 แถว = 1 หัวข้อที่แนะนำ (เล่ม · หน้า · หัวข้อ · ผูกกับ แผนภาพ/ชิ้นส่วน/เครื่องจักร)

   หน้าเว็บคำนวณ "คู่มือที่แนะนำ" ของใบแจ้งซ่อมเอง จากชิ้นส่วนที่เลือก (part_ref) และเครื่องจักรของใบ
   ตารางผูกแก้ได้ในชีตโดยไม่ต้อง deploy · ช่องผูกเว้นว่างได้ (ค่าที่กรอกไว้ยิ่งเจาะจงยิ่งขึ้นก่อน)

   ไฟล์คู่มือเปิดผ่านลิงก์ Drive โดยตรง (ช่างเข้าระบบด้วย PIN ไม่ใช่บัญชี Google จึงต้องตั้งแชร์เป็น "ทุกคนที่มีลิงก์ดูได้")
   ใช้กับคู่มือที่แจกฟรี/ไม่เป็นความลับเท่านั้น — เอกสารภายในที่เป็นความลับห้ามใส่ */

var SHEET_MANUAL  = 'คู่มือ';
var SHEET_MANLINK = 'คู่มือ-ผูก';
var MANUAL_HEAD   = ['รหัสคู่มือ', 'ชื่อคู่มือ', 'หมวด', 'ผู้จัดทำ/แหล่งที่มา', 'ไฟล์ (Drive)', 'จำนวนหน้า', 'สรุป', 'ใช้งาน'];
var MANLINK_HEAD  = ['รหัสคู่มือ', 'หน้า', 'หัวข้อ', 'แผนภาพ', 'ชิ้นส่วน', 'เครื่องจักร', 'หมายเหตุ'];

/** ต้องล็อกอิน (ระบบนี้เปิดให้ช่างดูเฉพาะคนที่ล็อกอิน) — ส่งทะเบียนทั้งหมดในครั้งเดียว ข้อมูลหลักร้อยแถว ไม่ต้องแบ่งหน้า */
function apiManuals(token) {
  requireAuth_(token, undefined, true);
  var str = function (v) { return v == null ? '' : String(v).trim(); };
  var books = partsRead_(SHEET_MANUAL)
    .filter(function (b) { return str(b['รหัสคู่มือ']) && isActive_(b['ใช้งาน']); })
    .map(function (b) {
      return { id: str(b['รหัสคู่มือ']), title: str(b['ชื่อคู่มือ']) || str(b['รหัสคู่มือ']), cat: str(b['หมวด']) || 'อื่น ๆ',
               source: str(b['ผู้จัดทำ/แหล่งที่มา']), pages: Number(b['จำนวนหน้า']) || 0, summary: str(b['สรุป']),
               fileId: driveId_(b['ไฟล์ (Drive)']) };
    });
  var ok = {};
  books.forEach(function (b) { ok[b.id] = true; });
  var links = partsRead_(SHEET_MANLINK)
    .filter(function (l) { return ok[str(l['รหัสคู่มือ'])]; })        // ผูกกับเล่มที่ปิดใช้งานหรือไม่มีแล้ว = ข้าม
    .map(function (l) {
      var m = str(l['เครื่องจักร']);
      return { book: str(l['รหัสคู่มือ']), page: Number(l['หน้า']) || 0, title: str(l['หัวข้อ']),
               diagram: str(l['แผนภาพ']), ref: str(l['ชิ้นส่วน']), machine: m ? canonical_(m) : '', note: str(l['หมายเหตุ']) };
    });
  return { books: books, links: links };
}

/* ═══ บันทึกคุยกันในใบงาน ═══
   ข้อความสั้น ๆ ที่คนในระบบทิ้งไว้ที่ใบแจ้งซ่อม — "อะไหล่มาแล้ว" "ลองเปลี่ยนแล้วยังดัง"
   หนึ่งข้อความ = หนึ่งแถวในชีต เพิ่มได้อย่างเดียว ไม่มีทั้งแก้และลบ (ไม่มีฟังก์ชันไหนเขียนทับ) เพื่อให้ใช้เป็นหลักฐานทบทวนงานได้
   ต้องล็อกอิน ทั้งอ่านและเขียน — ผู้ที่ไม่ได้ล็อกอินไม่เห็นแม้แต่ว่าใบไหนมีข้อความ
   ผู้บันทึกมาจากบัญชีที่ล็อกอิน (ฝั่ง server) ไม่ใช่ค่าที่หน้าเว็บส่งมา — เครื่องกลางหลายคนใช้ร่วมกันก็ยังแยกคนได้ตามที่ล็อกอิน */
var SHEET_TNOTE = 'บันทึกในใบงาน';
var TNOTE_HEAD  = ['เวลา', 'เลขใบ', 'ผู้บันทึก', 'ข้อความ'];
var TNOTE_MAX   = 500;
var CACHE_KEY_TNOTE = 'tnote_v1';

/** ใบไหนมีข้อความกี่ข้อความ ล่าสุดเมื่อไหร่ ใครพิมพ์ — แคชไว้ เพราะ apiGetTickets ถูกเรียกทุกครั้งที่เปิดหน้า
    ตอนเพิ่มข้อความแล้วล้างแคชทันที จึงไม่ค้างของเก่า */
function tnoteIndex_() {
  try {
    var hit = CacheService.getScriptCache().get(CACHE_KEY_TNOTE);
    if (hit) return JSON.parse(hit);
  } catch (e) {}
  var idx = {};
  try {                                            // ชีตข้อความเสียหายหรือยังไม่ถูกสร้าง ต้องไม่ทำให้รายการใบทั้งหน้าพัง
    partsRead_(SHEET_TNOTE).forEach(function (r) {
      var id = String(r['เลขใบ'] || '').trim();
      if (!id) return;
      var o = idx[id] || (idx[id] = { n: 0, at: '', by: '' });
      o.n++;
      var at = String(r['เวลา'] || '');
      if (at >= o.at) { o.at = at; o.by = String(r['ผู้บันทึก'] || ''); }
    });
  } catch (e) { return {}; }
  try { CacheService.getScriptCache().put(CACHE_KEY_TNOTE, JSON.stringify(idx), CACHE_SEC); } catch (e) {}
  return idx;
}

function apiTicketNotes(token, ticketId) {
  requireAuth_(token, undefined, true);
  var id = String(ticketId || '').trim();
  if (!id) throw new Error('ไม่ระบุเลขใบ');
  return partsRead_(SHEET_TNOTE)
    .filter(function (r) { return String(r['เลขใบ'] || '').trim() === id; })
    .map(function (r) { return { at: String(r['เวลา'] || ''), by: String(r['ผู้บันทึก'] || ''), text: String(r['ข้อความ'] || '') }; })
    .sort(function (a, b) { return a.at < b.at ? -1 : a.at > b.at ? 1 : 0; })
    .slice(-100);                                  // ใบที่คุยยาวมากแสดงล่าสุด 100 ข้อความ ที่เหลืออยู่ในชีตครบ
}

function apiAddTicketNote(token, ticketId, text) {
  var u = requireAuth_(token);
  var id = String(ticketId || '').trim();
  var msg = String(text == null ? '' : text).replace(/\s+/g, ' ').trim();
  if (!msg) throw new Error('ยังไม่ได้พิมพ์ข้อความ');
  if (msg.length > TNOTE_MAX) throw new Error('ข้อความยาวเกิน ' + TNOTE_MAX + ' ตัวอักษร — แบ่งเป็นหลายข้อความ');
  /* ใบต้องมีอยู่จริง — เลขใบที่หน้าเว็บส่งมาเป็นแค่ข้อความ เชื่อไม่ได้ ไม่งั้นจะมีข้อความลอยที่ไม่มีใบรองรับ */
  var exists = rowsToObjects_().some(function (t) { return String(t.ticket_id) === id; });
  if (!exists) throw new Error('ไม่พบใบแจ้งซ่อม ' + id);

  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var row = { at: new Date().toISOString(), by: String(u.name || u.email || ''), text: msg };
    partSheet_(SHEET_TNOTE, TNOTE_HEAD);              // ระบบเก่าที่ยังไม่ได้รัน upgradeSheet() ก็ใช้ได้ทันที — สร้างชีตให้ตอนข้อความแรก
    sheet_(SHEET_TNOTE).appendRow([row.at, id, deFormula_(row.by), deFormula_(msg)]);
    SpreadsheetApp.flush();
    try { CacheService.getScriptCache().remove(CACHE_KEY_TNOTE); } catch (e) {}
    return row;
  } finally {
    lock.releaseLock();
  }
}

/* ═══ DCC (ผู้ควบคุมเอกสาร ISO) — ดูอย่างเดียว ═══
   สิทธิ์เสริม "DCC" ในชีต Users: เห็นหน้า "ติดตาม ISO" กับหน้าที่อ่านอย่างเดียวของระบบ · เข้า R&D และงานวิศวกรไม่ได้ · เขียนอะไรไม่ได้
   กั้นเขียนที่ requireAuth_ จุดเดียว (ฟังก์ชันที่ไม่ได้ประกาศ readOnlyOk จะถูกปฏิเสธเอง) ไม่ใช่เช็คทีละหน้า
   ผู้ดูแลระบบ (ADMIN) ไม่ถูกจำกัด แม้ใส่ DCC ไว้ในสิทธิ์เสริมด้วย */
function permHas_(u, p) { return String((u && u.perms) || '').toUpperCase().split(/[\s,;]+/).indexOf(p) >= 0; }
function isDcc_(u) { return !!u && (RANK[u.role] || 0) < RANK.ADMIN && permHas_(u, 'DCC'); }
function isoLevel_(u) { return u && ((RANK[u.role] || 0) >= RANK.ADMIN || isDcc_(u)) ? 'view' : ''; }

/** ใบแจ้งซ่อมที่ ISO ต้องตามต่อ: รอฝ่ายผลิตตรวจรับ · ถูกส่งกลับแก้ไข · เลยกำหนด · ยกเลิก (ดูว่ามีเหตุผลกำกับไหม) — รายการละไม่เกิน 30 แต่บอกจำนวนจริงเสมอ */
function isoTickets_(rows, nowMs) {
  var LIM = 30;
  var age = function (iso) { var ms = Date.parse(iso); return isNaN(ms) ? null : Math.max(0, Math.floor((nowMs - ms) / 864e5)); };
  var open = rows.filter(function (t) { return t.status !== STATUS_DONE && t.status !== STATUS_CANCEL; });
  var waiting = rows.filter(function (t) { return t.status === STATUS_WAIT; }).map(function (t) {
    return { id: t.ticket_id, machine: t.machine_name, assignee: t.assignee, since: t.completed_at, days: age(t.completed_at || t.created_at) };
  }).sort(function (a, b) { return (b.days || 0) - (a.days || 0); });
  var rejected = open.filter(function (t) { return String(t.verification_status || '').indexOf('ส่งกลับ') > -1; }).map(function (t) {
    return { id: t.ticket_id, machine: t.machine_name, assignee: t.assignee, note: t.rejection_note, by: t.verified_by, at: t.verified_at };
  });
  var overdue = open.filter(function (t) { var d = Date.parse(t.due_at); return !isNaN(d) && d < nowMs; }).map(function (t) {
    return { id: t.ticket_id, machine: t.machine_name, priority: t.priority, status: t.status, due: t.due_at, days: age(t.due_at) };
  }).sort(function (a, b) { return (b.days || 0) - (a.days || 0); });
  var cancelled = rows.filter(function (t) { return t.status === STATUS_CANCEL; }).map(function (t) {
    return { id: t.ticket_id, machine: t.machine_name, reason: t.cancel_reason, created: t.created_at, noReason: !String(t.cancel_reason || '').trim() };
  });   // rows เรียงใหม่→เก่ามาแล้ว
  return {
    openCount: open.length,
    waitingCount: waiting.length, waiting: waiting.slice(0, LIM),
    rejectedCount: rejected.length, rejected: rejected.slice(0, LIM),
    overdueCount: overdue.length, overdue: overdue.slice(0, LIM),
    cancelledCount: cancelled.length, cancelledNoReason: cancelled.filter(function (x) { return x.noReason; }).length, cancelled: cancelled.slice(0, LIM)
  };
}

/** แผน PM ที่ ISO ต้องตาม: เลยกำหนดยังไม่ทำ · ถูกยกเลิก (ต้องมีเหตุผลกำกับ) */
function isoPmLists_(items, today) {
  var LIM = 30;
  var overdue = items.filter(function (x) { return x.planned && x.planned < today && x.status !== PM_DONE && x.status !== PM_SKIP && x.status !== PM_MOVED; })
    .sort(function (a, b) { return a.planned.localeCompare(b.planned); })
    .map(function (x) { return { id: x.id, machine: x.machine, task: x.task, planned: x.planned, status: x.status, owner: x.owner }; });
  var cancelled = items.filter(function (x) { return x.status === PM_SKIP; })
    .sort(function (a, b) { return b.planned.localeCompare(a.planned); })
    .map(function (x) { return { id: x.id, machine: x.machine, task: x.task, planned: x.planned, reason: x.reason, noReason: !String(x.reason || '').trim() }; });
  return {
    overdueCount: overdue.length, overdue: overdue.slice(0, LIM),
    cancelledCount: cancelled.length, cancelledNoReason: cancelled.filter(function (x) { return x.noReason; }).length, cancelled: cancelled.slice(0, LIM)
  };
}

/** Audit ล่าสุด (ใหม่→เก่า) — อ่านเฉพาะหางชีต ไม่ลากทั้งชีต */
function auditRow_(r) {
  return { at: iso_(r[0]), by: String(r[1] || ''), action: String(r[2] || ''), ref: String(r[3] || ''), field: String(r[4] || ''), oldValue: String(r[5] || ''), newValue: String(r[6] || '') };
}
function isoAudit_(n) {
  var sh = ss_().getSheetByName(SHEET_AUDIT);
  if (!sh || sh.getLastRow() < 2) return [];
  var last = sh.getLastRow(), start = Math.max(2, last - (n || 60) + 1);
  return sh.getRange(start, 1, last - start + 1, AUDIT_HEADERS.length).getValues().map(auditRow_).reverse();
}

/** แถว Audit ของใบเดียว (ใหม่→เก่า) จากหาง 5000 แถว — อ่านเฉพาะคอลัมน์เลขใบก่อน แล้วอ่านช่วงที่มีใบนี้ครั้งเดียว (ไม่ลากทั้งชีตทุกครั้งที่เปิดใบ) */
function isoAuditFor_(ticketId) {
  var sh = ss_().getSheetByName(SHEET_AUDIT);
  if (!sh || sh.getLastRow() < 2) return [];
  var last = sh.getLastRow(), start = Math.max(2, last - 4999);
  var refs = sh.getRange(start, 4, last - start + 1, 1).getValues(), lo = -1, hi = -1;
  for (var i = 0; i < refs.length; i++) if (String(refs[i][0]).trim() === ticketId) { if (lo < 0) lo = i; hi = i; }
  if (lo < 0) return [];
  return sh.getRange(start + lo, 1, hi - lo + 1, AUDIT_HEADERS.length).getValues().map(auditRow_)
    .filter(function (r) { return r.ref.trim() === ticketId; }).reverse();
}

/** การเลื่อน/เปลี่ยนกำหนดเสร็จล่าสุดพร้อมเหตุผล (rows = แถว Audit ใหม่→เก่า) — เหตุผลอยู่หลัง "เลื่อนกำหนดเสร็จ — " ในคอลัมน์การกระทำ */
function dueMovesOf_(rows) {
  var K = [{ kind: 'due', field: FIELD_MAP.due_at, mark: DUE_ACTION + ' — ' }, { kind: 'back', field: FIELD_MAP.expect_back, mark: BACK_ACTION + ' — ' }];
  var out = [];
  rows.forEach(function (r) {
    K.forEach(function (k, n) {
      if (r.field !== k.field) return;
      var i = r.action.indexOf(k.mark);
      if (i < 0) return;
      var why = r.action.slice(i + k.mark.length), j = why.indexOf(' · ' + K[1 - n].mark);   // บันทึกครั้งเดียวอาจเลื่อนทั้งสองกำหนด: เหตุผลแรกจบก่อนตัวคั่นของอีกกำหนด
      out.push({ kind: k.kind, at: r.at, by: r.by, ref: r.ref, reason: j > -1 ? why.slice(0, j) : why, oldValue: r.oldValue, newValue: r.newValue });
    });
  });
  return out;
}
function isoDueChanges_(rows) {
  var all = dueMovesOf_(rows);
  return { count: all.length, items: all.slice(0, 30) };
}

/** ประวัติการเลื่อนกำหนด (กำหนดเสร็จ/กำหนดรับคืน) พร้อมเหตุผลของใบเดียว — หน้าต่างรายละเอียดใบเรียกตอนเปิด · ทุกคนที่ล็อกอินดูได้ รวม DCC (อ่านอย่างเดียว) ยกเว้นจอ TV */
function apiTicketMoves(token, ticketId) {
  var u = requireAuth_(token, undefined, true);
  if (u.role === 'TV') throw new Error('บัญชี TV ไม่มีสิทธิ์ดูหน้านี้');
  var id = String(ticketId == null ? '' : ticketId).trim();
  if (!id) throw new Error('ต้องระบุหมายเลขใบแจ้งซ่อม');
  return dueMovesOf_(isoAuditFor_(id));
}

/** ผู้ใช้นี้เห็นหน้า "ติดตาม ISO" ไหม + ถูกจำกัดแบบ DCC ไหม (หน้าเว็บเอาไปซ่อมเมนู R&D/งานวิศวกรให้ตรงกับที่ server กั้นจริง) */
function apiIsoAccess(token) {
  var u = requireAuth_(token, undefined, true);
  return { level: isoLevel_(u), restricted: isDcc_(u) };
}

/** หน้า "ติดตาม ISO" — ข้อมูลอ่านอย่างเดียวรวมจุดที่ ISO ต้องตามไว้ที่เดียว ส่วนที่อ่านไม่ได้ (ยังไม่ตั้งค่า) บอกเป็น error ของส่วนนั้น ไม่ทำให้ทั้งหน้าล้ม */
function apiIsoOverview(token) {
  var u = requireAuth_(token, undefined, true);
  if (!isoLevel_(u)) throw new Error('หน้านี้สำหรับ DCC และผู้ดูแลระบบเท่านั้น');
  var now = new Date(), today = dayKey_(now), part = function (fn) { try { return fn(); } catch (e) { return { error: String(e.message || e) }; } };

  var tickets = part(function () { return isoTickets_(rowsToObjects_(), now.getTime()); });
  var pm = part(function () {
    var pack = pmRows_(), i = pmIdx_(pack.head), items = [];
    pack.rows.forEach(function (r) { var o = pmObj_(r, i); if (o.planned) items.push(o); });
    var out = isoPmLists_(items, today);
    out.month = today.slice(0, 7);
    out.summary = apiPmCalendar(token, Number(today.slice(0, 4)), Number(today.slice(5, 7))).summary;
    return out;
  });
  var check = part(function () {
    var days = [];
    for (var k = 0; k < 7; k++) {
      var d = dayKey_(new Date(now.getTime() - k * 864e5)), c = apiGetDailyCheck(token, d);
      days.push({ date: d, total: c.total, checked: c.checked, abnormal: c.abnormal, noWho: !!c.noWho });
    }
    return { days: days };
  });
  var param = part(function () {
    var s = apiParamStatus(token), forms = {};
    s.machines.forEach(function (m) { var f = m.form || '(ไม่ระบุรหัสฟอร์ม)'; forms[f] = (forms[f] || 0) + 1; });
    return {
      asOf: s.asOf, round: s.round, total: s.machines.length,
      stale: s.machines.filter(function (m) { return m.stale; }).length,
      awaitingApproval: s.machines.filter(function (m) { return !m.stale && !m.approved; }).length,
      forms: Object.keys(forms).sort().map(function (k) { return { code: k, machines: forms[k] }; })
    };
  });
  var docs = part(function () {
    var books = partsRead_(SHEET_MANUAL).filter(function (b) { return String(b['รหัสคู่มือ'] || '').trim() && isActive_(b['ใช้งาน']); });
    return {
      repairForm: FORM_CODE,
      manualCount: books.length,
      manualNoFile: books.filter(function (b) { return !driveId_(b['ไฟล์ (Drive)']); }).map(function (b) { return String(b['ชื่อคู่มือ'] || b['รหัสคู่มือ']); }).slice(0, 30)
    };
  });
  var tail = part(function () { return isoAudit_(3000); });      // อ่านหาง 3000 แถวครั้งเดียว แล้วแบ่งใช้ทั้ง Audit ล่าสุดกับรายการเลื่อนกำหนด
  var audit = Array.isArray(tail) ? tail.slice(0, 60) : tail;
  var dueChanges = Array.isArray(tail) ? isoDueChanges_(tail) : tail;
  return { asOf: today, tickets: tickets, dueChanges: dueChanges, pm: pm, check: check, param: param, docs: docs, audit: audit };
}

/* ═══ R&D Hub — ตารางงานโปรเจค · งานย่อย · ติดตามผล Lab ═══
   ใช้ข้อมูลชุดเดียวกับระบบแจ้งซ่อมไปก่อน (โปรเจคยังไม่เยอะ) แต่ทุกอย่างอยู่ในชีตที่ขึ้นต้น RD- และฟังก์ชันชื่อขึ้นต้น rd กับ apiRd กลุ่มเดียว
   ถ้าวันหนึ่งต้องแยกเป็น Apps Script อีกโปรเจค ยกบล็อกนี้ + ชีต RD- ไปได้ทั้งก้อน โดยเหลือผูกกับระบบนี้แค่ requireAuth_/Users
   สิทธิ์: ชีต Users คอลัมน์ "สิทธิ์เสริม"  RD = แก้ได้ · RDVIEW = ดูอย่างเดียว (ผู้บริหาร) · ADMIN แก้ได้เสมอ
   ไม่มีการลบ — เลิกทำคือเปลี่ยนสถานะเป็น "ยกเลิก" · ทุกการแก้ลงชีต Audit (ค่าเก่า→ใหม่) · ทุกการเข้าดู/แก้ลงชีต RD-Log */
var SHEET_RDPROJ = 'RD-โปรเจค';
var SHEET_RDTASK = 'RD-งานย่อย';
var SHEET_RDLAB  = 'RD-ส่ง Lab';
var SHEET_RDLOG  = 'RD-Log';
var SHEET_RDSTD  = 'RD-มาตรฐาน';
var SHEET_RDEXP  = 'RD-ค่าใช้จ่าย';
var SHEET_RDFILE = 'RD-ไฟล์ผล Lab';
var RDPROJ_HEAD = ['รหัสโปรเจค', 'ชื่อโปรเจค', 'ประเภท', 'ผลิตภัณฑ์', 'ผู้รับผิดชอบ', 'สถานะ', 'ขั้น', 'วันเริ่ม', 'กำหนดเสร็จ', 'หมายเหตุ', 'สร้างโดย', 'สร้างเมื่อ'];
var RDTASK_HEAD = ['รหัสงาน', 'รหัสโปรเจค', 'ชื่องาน', 'ผู้รับผิดชอบ', 'วันเริ่ม', 'กำหนดเสร็จ', 'ความคืบหน้า (%)', 'สถานะ', 'รอหลังจากงาน', 'หมายเหตุ'];
var RDLAB_HEAD  = ['รหัสตัวอย่าง', 'รหัสโปรเจค', 'รายการทดสอบ', 'ชนิด', 'Lab', 'วันที่ส่ง', 'กำหนดผล', 'สถานะ', 'ผลโดยย่อ', 'ลิงก์รายงาน', 'ค่าใช้จ่าย', 'ส่งซ้ำจาก', 'หมายเหตุ', 'ผู้บันทึก', 'บันทึกเมื่อ', 'มาตรฐาน'];   // มาตรฐาน ต่อท้ายเสมอ — ชีตเดิมถูกเติมคอลัมน์ให้เองตอนบันทึก (addMissingCols_)
var RDSTD_HEAD  = ['รหัสมาตรฐาน', 'ชื่อมาตรฐาน', 'หัวข้อทดสอบ', 'เกณฑ์', 'เครื่องมือ', 'วิธีทดสอบโดยย่อ', 'ลิงก์เอกสาร', 'สถานะ', 'หมายเหตุ', 'สร้างโดย', 'สร้างเมื่อ'];
var RDEXP_HEAD  = ['รหัสรายการ', 'วันที่', 'รหัสโปรเจค', 'รหัสงาน', 'หมวด', 'รายละเอียด', 'จำนวนเงิน', 'เอกสารอ้างอิง', 'สถานะ', 'หมายเหตุ', 'บันทึกโดย', 'บันทึกเมื่อ'];
var RDFILE_HEAD = ['รหัสไฟล์', 'รหัสตัวอย่าง', 'ชื่อไฟล์', 'ขนาด (KB)', 'SHA-256', 'Drive ไฟล์', 'สถานะ', 'เหตุผลยกเลิก', 'อัปโหลดโดย', 'อัปโหลดเมื่อ', 'รหัสโปรเจค', 'ประเภทเอกสาร', 'หมายเหตุ'];   // 3 คอลัมน์ท้ายเติมทีหลัง (addMissingCols_) — แถวเดิม (PDF ผล Lab) ว่าง
/* เอกสารแนบระดับโปรเจค (ไฟล์นำเสนอ/ผลทดสอบทดลอง) — ลากไฟล์มาวางได้ · ตรวจ "เนื้อไฟล์จริง" ไม่เชื่อนามสกุล (ตัวอักษรเปิดไฟล์ตรงกับชนิดที่อ้าง) · ไม่รับไฟล์รันได้/zip
   ชนิดที่รับ: PDF · PowerPoint · Word · Excel · CSV · รูป (PNG/JPG) */
var RD_DOC_KINDS = ['นำเสนอ', 'ผลทดสอบ/ทดลอง', 'รายงาน', 'ข้อมูลดิบ/ตารางผล', 'รูปภาพ', 'อื่น ๆ'];
var RD_DOC_MIME = {
  pdf: 'application/pdf', ppt: 'application/vnd.ms-powerpoint', doc: 'application/msword', xls: 'application/vnd.ms-excel',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  csv: 'text/csv', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg'
};
var RD_FILE_MAX = 8 * 1024 * 1024;   // ไฟล์ละไม่เกิน 8 MB — ผ่าน google.script.run เป็น base64 (ใหญ่ขึ้น ~1.33 เท่า) ทั้งขาขึ้นและขาดาวน์โหลด
var RDLOG_HEAD  = ['เวลา', 'ผู้ใช้', 'การกระทำ', 'เป้าหมาย', 'รายละเอียด'];
var RD_OPTS = {
  dockinds: RD_DOC_KINDS, docext: Object.keys(RD_DOC_MIME),
  types:   ['สินค้าใหม่', 'ปรับสูตร', 'แก้ปัญหา', 'ลดต้นทุน', 'ตามคำขอลูกค้า', 'อื่น ๆ'],
  pstatus: ['วางแผน', 'กำลังทำ', 'รอผล Lab', 'พักไว้', 'เสร็จ', 'ยกเลิก'],
  tstatus: ['ยังไม่เริ่ม', 'กำลังทำ', 'ติดขัด', 'เสร็จ'],
  lstatus: ['เตรียมตัวอย่าง', 'ส่งแล้ว', 'ได้ผลแล้ว', 'ไม่ผ่าน', 'ส่งซ้ำ', 'ยกเลิก'],
  lkinds:  ['ภายนอก', 'ภายใน'],
  sstatus: ['ใช้งาน', 'เลิกใช้'],
  ecats:   ['วัตถุดิบ', 'เครื่องมือ/อุปกรณ์', 'ค่าจ้าง/บริการภายนอก', 'เดินทาง/ขนส่ง', 'อื่น ๆ'],
  estatus: ['ปกติ', 'ยกเลิก']
};

/** 'edit' | 'view' | '' — อ่านจากบทบาท + สิทธิ์เสริมของบัญชีที่ล็อกอิน (u มาจาก requireAuth_ ซึ่งอ่านสดจากชีต Users) */
function rdLevel_(u) {
  if (u.role === 'TV') return 'tv';                           // จอ TV: อ่านชุดย่อยเสมอ ไม่ว่าสิทธิ์เสริมจะเขียนว่าอะไร (rdBoardForTv_)
  if (isDcc_(u)) return '';                                   // DCC ไม่เกี่ยวกับ R&D — แม้ใครเผลอใส่ RD ไว้ในช่องเดียวกัน
  if ((RANK[u.role] || 0) >= RANK.ADMIN) return 'edit';
  var p = String(u.perms || '').toUpperCase().split(/[\s,;]+/);
  return p.indexOf('RD') >= 0 ? 'edit' : p.indexOf('RDVIEW') >= 0 ? 'view' : '';
}

/** ชุดข้อมูล R&D ที่จอ TV เห็น — ตัดที่ server ไม่ใช่แค่ซ่อนในหน้าเว็บ: ไม่มีค่าใช้จ่าย · ไม่มีไฟล์ PDF · ไม่มีค่าใช้จ่ายและลิงก์ในใบส่ง Lab */
function rdBoardForTv_(d) {
  d.labs = d.labs.map(function (l) { var r = {}; Object.keys(l).forEach(function (k) { if (k !== 'ค่าใช้จ่าย' && k !== 'ลิงก์รายงาน') r[k] = l[k]; }); return r; });
  d.exps = []; d.files = []; d.people = [];
  return d;
}

function requireRd_(token, write) {
  var u = requireAuth_(token, undefined, !write);
  var lv = rdLevel_(u);
  if (!lv) throw new Error('บัญชีนี้ไม่มีสิทธิ์ใช้งาน R&D');
  if (write && lv !== 'edit') throw new Error('บัญชีนี้ดูข้อมูล R&D ได้อย่างเดียว');
  u.rd = lv;
  return u;
}

/** ผู้ใช้ปัจจุบันเข้า R&D ได้ไหม — ให้หน้าเว็บรู้ว่าจะโชว์เมนูหรือไม่ (ซ่อนเมนูไม่ใช่การกันสิทธิ์ — ทุก api ด้านล่างตรวจเองอีกชั้น) */
function apiRdAccess(token) {
  var u = requireAuth_(token, undefined, true);
  return { level: rdLevel_(u) };
}

/* ── ตรวจค่าที่หน้าเว็บส่งมา — ทุกค่าเป็นแค่ข้อความ เชื่อไม่ได้ ── */
function rdText_(v, max, label, required, multi) {
  if (v !== null && typeof v === 'object') throw new Error(label + 'ไม่ถูกต้อง');
  var t = String(v == null ? '' : v).replace(/[\u200B-\u200D\u2060\uFEFF\u3164\u2800]/g, '');    // ตัวอักษรล่องหนผ่านช่อง "ต้องระบุ" ไม่ได้
  t = (multi ? t.replace(/[^\S\n]+/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{3,}/g, '\n\n') : t.replace(/\s+/g, ' ')).trim();
  if (required && !t) throw new Error('ต้องระบุ' + label);
  if (t.length > max) throw new Error(label + 'ยาวเกิน ' + max + ' ตัวอักษร');
  return t;
}
function rdEnum_(v, list, label) {
  var t = String(v == null ? '' : v).trim();
  if (list.indexOf(t) < 0) throw new Error(label + 'ไม่ถูกต้อง');
  return t;
}
function rdDate_(v, label) {
  var t = String(v == null ? '' : v).trim();
  if (!t) return '';
  var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(t);
  var d = m && new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  if (!d || +m[1] < 2000 || +m[1] > 2100 || d.getUTCMonth() !== +m[2] - 1 || d.getUTCDate() !== +m[3]) throw new Error(label + 'ต้องเป็นวันที่แบบ ปปปป-ดด-วว (ค.ศ. 2000–2100)');
  return t;
}
function rdNum_(v, min, max, label) {
  if (v === '' || v == null) return '';
  var s = String(v).trim();
  var n = typeof v === 'object' || typeof v === 'boolean' || !/^-?\d+(\.\d+)?$/.test(s) ? NaN : Number(s);
  if (!isFinite(n) || n < min || n > max) throw new Error(label + 'ต้องเป็นตัวเลข ' + min + '–' + max);
  return n;
}
function rdUrl_(v) {
  var t = String(v == null ? '' : v).trim();
  if (!t) return '';
  if (!/^https:\/\/[^\s]+$/i.test(t) || t.length > 500) throw new Error('ลิงก์รายงานต้องขึ้นต้นด้วย https://');
  return t;
}
function rdOrder_(a, b) { return String(a).localeCompare(String(b), 'en', { numeric: true }); }
function rdToday_() { return Utilities.formatDate(new Date(), 'Asia/Bangkok', 'yyyy-MM-dd'); }

function rdSheet_(name, head) {
  partSheet_(name, head);                              // สร้างให้ตอนเขียนครั้งแรก — ไม่ต้องรัน upgradeSheet ก่อน
  return sheet_(name);
}

/** บันทึกเหตุการณ์ — เขียนต่อท้ายเท่านั้น ล้มเหลวต้องไม่ทำให้งานหลักล้ม */
function rdLog_(user, action, target, detail) {
  try {
    rdSheet_(SHEET_RDLOG, RDLOG_HEAD).appendRow([new Date().toISOString(), deFormula_(String(user || '')), action, deFormula_(String(target || '')), deFormula_(String(detail || '').slice(0, 4000))]);   // เต็มกว่า Audit (ตัดที่ 300) — ค่าเดิมของผล Lab ยาวต้องกู้ได้
  } catch (e) { Logger.log('RD-Log: ' + e.message); }
}

/** เปิดหน้า R&D = เหตุการณ์ "เปิดดู" แต่บันทึกไม่เกินครั้งละ 30 นาทีต่อคน ไม่งั้นชีตโตตามจำนวนครั้งที่กด refresh */
function rdViewLog_(u) {
  var key = 'rdv_' + String(u.email || u.name || '').toLowerCase();
  try {
    var c = CacheService.getScriptCache();
    if (c.get(key)) return;
    c.put(key, '1', 1800);
  } catch (e) {}
  rdLog_(u.name || u.email, 'เปิดดู', 'R&D', '');
}

/** แถวของชีตเป็น object ตามหัวคอลัมน์ — ชีตยังไม่มี = ว่าง */
function rdRead_(name) { return partsRead_(name).map(function (o) { var r = {}; Object.keys(o).forEach(function (k) { r[k] = rdCell_(o[k]); }); return r; }); }

/** Date → ข้อความ (วันล้วน = ปปปป-ดด-วว · มีเวลา = ISO) — Date ส่งออกผ่าน google.script.run ไม่ได้ ทั้งก้อนจะกลายเป็น null */
function rdCell_(v) {
  if (Object.prototype.toString.call(v) !== '[object Date]') return v;
  if (isNaN(v.getTime())) return '';
  var tz = Session.getScriptTimeZone(), day = Utilities.formatDate(v, tz, 'yyyy-MM-dd');
  return Utilities.formatDate(v, tz, 'HH:mm:ss') === '00:00:00' ? day : v.toISOString();
}

/** เพิ่มหรือแก้ 1 แถว ในล็อกเดียว: id ว่าง = เพิ่ม (newId สร้างจากแถวที่มีอยู่) · มีค่า = แก้แถวที่รหัสตรง
    make(old, rows) คืนอาเรย์ค่าทั้งแถว (old = object ของแถวเดิม หรือ null) — คอลัมน์ที่ไม่ควรเปลี่ยนต้องก๊อปจาก old เอง */
function rdUpsert_(name, head, id, newId, make, who, action, noRdLog) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var sh = rdSheet_(name, head);
    var vals = sh.getLastRow() > 1 ? sh.getRange(2, 1, sh.getLastRow() - 1, head.length).getValues() : [];
    var objs = vals.map(function (r) { var o = {}; head.forEach(function (h, i) { o[h] = rdCell_(r[i]); }); return o; });
    var at = -1;
    if (id) {
      objs.forEach(function (o, i) { if (String(o[head[0]]) === String(id)) at = i; });
      if (at < 0) throw new Error('ไม่พบรายการ ' + id);
    }
    var old = at >= 0 ? objs[at] : null;
    var key = id || newId(objs);
    if (!id && objs.some(function (o) { return String(o[head[0]]) === String(key); })) throw new Error('รายการ ' + key + ' ถูกบันทึกพร้อมกันโดยอีกคนแล้ว — โหลดหน้าใหม่แล้วลองอีกครั้ง');
    var row = make(old, objs, key);
    row[0] = key;
    var safe = row.map(function (v) { return typeof v === 'string' ? deFormula_(v) : v; });
    var diffs = [];
    safe.forEach(function (v, i) {
      var was = old ? old[head[i]] : '';
      if (String(was == null ? '' : was) !== String(v == null ? '' : v)) diffs.push({ field: head[i], oldValue: was, newValue: v });
    });
    /* ตั้งเป็นข้อความก่อนเขียนทุกครั้ง — ไม่งั้น Sheets แปลง "2026-02-13" เป็น Date เอง */
    var rowNo = at >= 0 ? at + 2 : sh.getLastRow() + 1;
    if (at < 0 || diffs.length) {
      var rg = sh.getRange(rowNo, 1, 1, head.length);
      rg.setNumberFormat('@');
      rg.setValues([safe]);
    }
    SpreadsheetApp.flush();
    if (diffs.length || at < 0) {
      writeAudit_(action + (at >= 0 ? ' (แก้)' : ' (เพิ่ม)'), key, at >= 0 ? diffs : [], who);
      if (!noRdLog) rdLog_(who, at >= 0 ? 'แก้' : 'เพิ่ม', key, at >= 0 ? JSON.stringify(diffs) : name);
    }
    var out = {};
    head.forEach(function (h, i) { out[h] = row[i]; });
    return out;
  } finally {
    lock.releaseLock();
  }
}

function rdNextSeq_(objs, idCol, prefix) {
  var max = 0, re = new RegExp('^' + prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(\\d+)$');
  objs.forEach(function (o) { var m = re.exec(String(o[idCol])); if (m && +m[1] > max) max = +m[1]; });
  return max + 1;
}
function rdPad_(n, w) { var s = String(n); while (s.length < w) s = '0' + s; return s; }    // ห้ามตัดหลักท้าย — เลขที่ 100 ต้องเป็น 100 ไม่ใช่ 00

function apiRdSaveProject(token, p) { return rdSaveProject_(requireRd_(token, true), p); }
function rdSaveProject_(u, p) {
  p = p || {};
  var f = {
    name: rdText_(p.name, 120, 'ชื่อโปรเจค', true), type: rdEnum_(p.type, RD_OPTS.types, 'ประเภท'),
    product: rdText_(p.product, 120, 'ผลิตภัณฑ์'), owner: rdText_(p.owner, 80, 'ผู้รับผิดชอบ', true),
    status: rdEnum_(p.status || 'วางแผน', RD_OPTS.pstatus, 'สถานะ'), stage: rdText_(p.stage, 60, 'ขั้น'),
    start: rdDate_(p.start, 'วันเริ่ม'), due: rdDate_(p.due, 'กำหนดเสร็จ'), note: rdText_(p.note, 500, 'หมายเหตุ', false, true)
  };
  if (f.start && f.due && f.due < f.start) throw new Error('กำหนดเสร็จต้องไม่ก่อนวันเริ่ม');
  var yy = rdToday_().slice(2, 4);
  return rdUpsert_(SHEET_RDPROJ, RDPROJ_HEAD, String(p.id || '').trim(),
    function (objs) { return 'RD-P-' + yy + '-' + rdPad_(rdNextSeq_(objs, 'รหัสโปรเจค', 'RD-P-' + yy + '-'), 2); },
    function (old) {
      return ['', f.name, f.type, f.product, f.owner, f.status, f.stage, f.start, f.due, f.note,
              old ? old['สร้างโดย'] : (u.name || u.email), old ? old['สร้างเมื่อ'] : new Date().toISOString()];
    }, u.name || u.email, 'R&D โปรเจค');
}

function rdProjectExists_(id) {
  return rdRead_(SHEET_RDPROJ).some(function (o) { return String(o['รหัสโปรเจค']) === id; });
}

/** งานที่ "รอหลังจาก" ต้องอยู่โปรเจคเดียวกัน ไม่รอตัวเอง และไม่วนเป็นวงกลม — ใช้ร่วมกับงานวิศวกร (ชีตงานทั้งสองใช้ชื่อคอลัมน์ รหัสงาน/รหัสโปรเจค/รอหลังจากงาน เหมือนกัน) */
function rdAfterCheck_(rows, pid, tid, after) {
  if (!after) return;
  if (!pid) throw new Error('งานที่ไม่อยู่ในโปรเจคตั้งให้รองานอื่นไม่ได้');
  var dep = rows.filter(function (o) { return String(o['รหัสงาน']) === after && String(o['รหัสโปรเจค']) === pid; })[0];
  if (!dep) throw new Error('งานที่ต้องรอ ' + after + ' ไม่อยู่ในโปรเจคนี้');
  if (after === tid) throw new Error('งานรอตัวเองไม่ได้');
  if (tid) {
    var byId = {}; rows.forEach(function (o) { byId[String(o['รหัสงาน'])] = o; });
    for (var hop = dep, n = 0; hop && n < 500; n++, hop = byId[String(hop['รอหลังจากงาน'] || '')])
      if (String(hop['รหัสงาน']) === tid) throw new Error('งานรอกันเป็นวงกลม — ' + tid + ' ต้องรอตัวเองทางอ้อม');
  }
}

function apiRdSaveTask(token, t) { return rdSaveTask_(requireRd_(token, true), t); }
function rdSaveTask_(u, t) {
  t = t || {};
  var tid = String(t.id || '').trim();
  var cur = tid ? rdRead_(SHEET_RDTASK).filter(function (o) { return String(o['รหัสงาน']) === tid; })[0] : null;
  var pid = cur ? String(cur['รหัสโปรเจค']) : rdText_(t.project, 40, 'รหัสโปรเจค', true);   // แก้งานเดิม = โปรเจคเดิม ไม่เชื่อค่าจากหน้าเว็บ
  if (!rdProjectExists_(pid)) throw new Error('ไม่พบโปรเจค ' + pid);
  var f = {
    name: rdText_(t.name, 160, 'ชื่องาน', true), owner: rdText_(t.owner, 80, 'ผู้รับผิดชอบ'),
    start: rdDate_(t.start, 'วันเริ่ม'), due: rdDate_(t.due, 'กำหนดเสร็จ'),
    pct: rdNum_(t.pct, 0, 100, 'ความคืบหน้า'), status: rdEnum_(t.status || 'ยังไม่เริ่ม', RD_OPTS.tstatus, 'สถานะ'),
    after: rdText_(t.after, 40, 'รอหลังจากงาน'), note: rdText_(t.note, 500, 'หมายเหตุ', false, true)
  };
  if (f.start && f.due && f.due < f.start) throw new Error('กำหนดเสร็จต้องไม่ก่อนวันเริ่ม');
  if (f.status === 'เสร็จ') f.pct = 100;
  rdAfterCheck_(rdRead_(SHEET_RDTASK), pid, tid, f.after);
  return rdUpsert_(SHEET_RDTASK, RDTASK_HEAD, String(t.id || '').trim(),
    function (objs) { return pid + '.' + rdPad_(rdNextSeq_(objs.filter(function (o) { return String(o['รหัสโปรเจค']) === pid; }), 'รหัสงาน', pid + '.'), 2); },
    function (old) { return ['', old ? old['รหัสโปรเจค'] : pid, f.name, f.owner, f.start, f.due, f.pct === '' ? 0 : f.pct, f.status, f.after, f.note]; },
    u.name || u.email, 'R&D งานย่อย');
}

function apiRdSaveLab(token, l) {
  var u = requireRd_(token, true);
  l = l || {};
  var pid = rdText_(l.project, 40, 'รหัสโปรเจค');
  if (pid && !rdProjectExists_(pid)) throw new Error('ไม่พบโปรเจค ' + pid);
  var f = {
    tests: rdText_(l.tests, 600, 'รายการทดสอบ', true, true), kind: rdEnum_(l.kind || 'ภายนอก', RD_OPTS.lkinds, 'ชนิด'),
    lab: rdText_(l.lab, 120, 'Lab', true), sent: rdDate_(l.sent, 'วันที่ส่ง'), due: rdDate_(l.due, 'กำหนดผล'),
    status: rdEnum_(l.status || 'เตรียมตัวอย่าง', RD_OPTS.lstatus, 'สถานะ'), result: rdText_(l.result, 500, 'ผลโดยย่อ', false, true),
    url: rdUrl_(l.url), cost: rdNum_(l.cost, 0, 100000000, 'ค่าใช้จ่าย'), redo: rdText_(l.redo, 40, 'ส่งซ้ำจาก'),
    note: rdText_(l.note, 500, 'หมายเหตุ', false, true)
  };
  if (f.sent && f.due && f.due < f.sent) throw new Error('กำหนดผลต้องไม่ก่อนวันที่ส่ง');
  if (f.status === 'ส่งแล้ว' && !f.sent) throw new Error('สถานะ "ส่งแล้ว" ต้องมีวันที่ส่ง');
  f.stds = rdStdCodes_(l.stds);
  if (f.redo && f.redo === String(l.id || '').trim()) throw new Error('ส่งซ้ำจากตัวเองไม่ได้');
  if (f.redo && !rdRead_(SHEET_RDLAB).some(function (o) { return String(o['รหัสตัวอย่าง']) === f.redo; })) throw new Error('ไม่พบตัวอย่างเดิม ' + f.redo);
  var ym = rdToday_().slice(2, 4) + rdToday_().slice(5, 7);
  return rdUpsert_(SHEET_RDLAB, RDLAB_HEAD, String(l.id || '').trim(),
    function (objs) { return 'RD-' + ym + '-' + rdPad_(rdNextSeq_(objs, 'รหัสตัวอย่าง', 'RD-' + ym + '-'), 3); },
    function (old) {
      return ['', pid, f.tests, f.kind, f.lab, f.sent, f.due, f.status, f.result, f.url, f.cost, f.redo, f.note,
              old ? old['ผู้บันทึก'] : (u.name || u.email), old ? old['บันทึกเมื่อ'] : new Date().toISOString(), f.stds];
    }, u.name || u.email, 'R&D ส่ง Lab');
}

/** มาตรฐานที่เลือกในใบส่ง Lab: "รหัส, รหัส" → ตรวจว่ามีในทะเบียนจริงทุกตัว · คืนข้อความที่จัดรูปแล้ว (ไม่ซ้ำ) */
function rdStdCodes_(raw) {
  var want = rdText_(raw, 400, 'มาตรฐาน').split(',').map(function (x) { return x.trim(); }).filter(String);
  if (!want.length) return '';
  var have = {};
  rdRead_(SHEET_RDSTD).forEach(function (o) { have[String(o['รหัสมาตรฐาน'])] = true; });
  var out = [];
  want.forEach(function (w) {
    if (!have[w]) throw new Error('ไม่พบมาตรฐาน ' + w + ' ในทะเบียน');
    if (out.indexOf(w) < 0) out.push(w);
  });
  return out.join(', ');
}

/** ทะเบียนมาตรฐานการทดสอบ — ทดสอบอะไร / เกณฑ์ / เครื่องมือ · รหัสตั้งเองครั้งเดียวแก้ไม่ได้ (ใบส่ง Lab อ้างรหัสนี้)
    ปรับเกณฑ์ภายหลัง = แก้แถวเดิม (Audit เก็บค่าเดิม→ใหม่) · ถ้าเป็นฉบับใหม่ของมาตรฐาน ให้เพิ่มรหัสใหม่ แล้วตั้งฉบับเก่าเป็น "เลิกใช้" */
function apiRdSaveStd(token, s) { return rdSaveStd_(requireRd_(token, true), s); }
function rdSaveStd_(u, s) {
  s = s || {};
  var id = String(s.id || '').trim();
  var f = {
    name: rdText_(s.name, 160, 'ชื่อมาตรฐาน', true), tests: rdText_(s.tests, 800, 'หัวข้อทดสอบ', true, true),
    criteria: rdText_(s.criteria, 1200, 'เกณฑ์', false, true), equip: rdText_(s.equip, 400, 'เครื่องมือ', false, true),
    method: rdText_(s.method, 1200, 'วิธีทดสอบโดยย่อ', false, true), url: rdUrl_(s.url),
    status: rdEnum_(s.status || 'ใช้งาน', RD_OPTS.sstatus, 'สถานะ'), note: rdText_(s.note, 500, 'หมายเหตุ', false, true)
  };
  var code = id || rdText_(s.code, 40, 'รหัสมาตรฐาน', true);
  if (/[,;|]/.test(code)) throw new Error('รหัสมาตรฐานห้ามมีเครื่องหมาย , ; |');
  return rdUpsert_(SHEET_RDSTD, RDSTD_HEAD, id,
    function (objs) {
      if (objs.some(function (o) { return String(o['รหัสมาตรฐาน']).toLowerCase() === code.toLowerCase(); })) throw new Error('มีรหัสมาตรฐาน ' + code + ' อยู่แล้ว');
      return code;
    },
    function (old) {
      return ['', f.name, f.tests, f.criteria, f.equip, f.method, f.url, f.status, f.note,
              old ? old['สร้างโดย'] : (u.name || u.email), old ? old['สร้างเมื่อ'] : new Date().toISOString()];
    }, u.name || u.email, 'R&D มาตรฐาน');
}

/** สมุดค่าใช้จ่ายของโปรเจค/งานย่อย — บันทึกใหม่ได้ แก้ได้เฉพาะ เอกสารอ้างอิง · หมายเหตุ · ยกเลิก (ต้องใส่เหตุผล)
    วันที่/โปรเจค/งาน/หมวด/รายละเอียด/ยอดเงิน แก้ไม่ได้หลังบันทึก — พิมพ์ผิดให้ยกเลิกแล้วลงใหม่ (ตัวเลขการเงินไม่ถูกแก้เงียบ ๆ)
    ค่า Lab ให้ลงที่ช่อง "ค่าใช้จ่าย" ในใบส่ง Lab หน้าสรุปนับรวมให้เอง — ห้ามลงซ้ำที่นี่ */
function apiRdSaveExp(token, x) { return rdSaveExp_(requireRd_(token, true), x); }
function rdSaveExp_(u, x) {
  x = x || {};
  var id = String(x.id || '').trim();
  var ref = rdText_(x.ref, 60, 'เอกสารอ้างอิง'), note = rdText_(x.note, 300, 'หมายเหตุ', false, true);
  var status = rdEnum_(x.status || 'ปกติ', RD_OPTS.estatus, 'สถานะ');
  var f = null;
  if (!id) {
    if (status === 'ยกเลิก') throw new Error('บันทึกใหม่เป็นสถานะยกเลิกไม่ได้');
    f = { date: rdDate_(x.date, 'วันที่'), project: rdText_(x.project, 40, 'รหัสโปรเจค', true), task: rdText_(x.task, 40, 'งานย่อย'),
          cat: rdEnum_(x.cat, RD_OPTS.ecats, 'หมวด'), desc: rdText_(x.desc, 200, 'รายละเอียด', true), amount: rdNum_(x.amount, 0.01, 100000000, 'จำนวนเงิน') };
    if (!f.date) throw new Error('ต้องระบุวันที่');
    if (f.amount === '') throw new Error('ต้องระบุจำนวนเงิน');
    f.amount = Math.round(f.amount * 100) / 100;
    if (!rdProjectExists_(f.project)) throw new Error('ไม่พบโปรเจค ' + f.project);
    if (f.task && !rdRead_(SHEET_RDTASK).some(function (o) { return String(o['รหัสงาน']) === f.task && String(o['รหัสโปรเจค']) === f.project; }))
      throw new Error('งานย่อย ' + f.task + ' ไม่อยู่ในโปรเจคนี้');
  }
  var ym = rdToday_().slice(2, 4) + rdToday_().slice(5, 7);
  return rdUpsert_(SHEET_RDEXP, RDEXP_HEAD, id,
    function (objs) { return 'RD-E-' + ym + '-' + rdPad_(rdNextSeq_(objs, 'รหัสรายการ', 'RD-E-' + ym + '-'), 3); },
    function (old) {
      if (old) {
        var was = old['สถานะ'] || 'ปกติ';
        if (was === 'ยกเลิก' && status !== 'ยกเลิก') throw new Error('รายการที่ยกเลิกแล้วเปิดกลับไม่ได้ — บันทึกรายการใหม่แทน');
        if (was !== 'ยกเลิก' && status === 'ยกเลิก' && !note) throw new Error('ยกเลิกรายการต้องใส่เหตุผลในหมายเหตุ');
        // ช่องที่แก้ไม่ได้ใช้ค่าเดิมในชีตเสมอ ไม่เชื่อค่าจากหน้าเว็บ
        return ['', old['วันที่'], old['รหัสโปรเจค'], old['รหัสงาน'], old['หมวด'], old['รายละเอียด'], old['จำนวนเงิน'], ref, status, note, old['บันทึกโดย'], old['บันทึกเมื่อ']];
      }
      return ['', f.date, f.project, f.task, f.cat, f.desc, f.amount, ref, 'ปกติ', note, u.name || u.email, new Date().toISOString()];
    }, u.name || u.email, 'R&D ค่าใช้จ่าย');
}

/** โฟลเดอร์เก็บ PDF ผล Lab ใน Drive ของเจ้าของระบบ — สร้างเป็นส่วนตัว ไม่แชร์ให้ใคร (คนดูไฟล์ผ่านแอปนี้ที่ตรวจสิทธิ์ R&D ก่อนทุกครั้ง)
    รหัสโฟลเดอร์เก็บใน Script Properties (ไม่ใช่ชีตที่แชร์กัน) */
function rdLabFolder_() {
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var props = PropertiesService.getScriptProperties(), id = props.getProperty('RD_LAB_FOLDER');
    if (id) { try { var f = DriveApp.getFolderById(id); if (!f.isTrashed()) return f; } catch (e) { /* โฟลเดอร์หาย/ถูกลบ → สร้างใหม่ */ } }
    var nf = DriveApp.createFolder('EngineerHub R&D — ผลทดสอบ Lab');
    props.setProperty('RD_LAB_FOLDER', nf.getId());
    return nf;
  } finally { lock.releaseLock(); }
}

/** ชื่อไฟล์ที่ปลอดภัย: ตัดพาธ/อักขระควบคุม/อักขระต้องห้าม · ต้องลงท้าย .pdf · ไม่เกิน 100 ตัวอักษร */
function rdFileName_(raw) {
  var n = String(raw == null ? '' : raw).split(/[\\\/]/).pop().replace(/[\u0000-\u001f<>:"|?*\u200B-\u200D\uFEFF]/g, '').replace(/\s+/g, ' ').trim();
  if (!/\.pdf$/i.test(n)) throw new Error('ไฟล์ต้องเป็น PDF (นามสกุล .pdf)');
  if (n.length > 100) n = n.slice(0, 96).replace(/\.+$/, '') + '.pdf';
  if (n.length < 5) throw new Error('ชื่อไฟล์ไม่ถูกต้อง');
  return n;
}

/** ชื่อไฟล์เอกสารที่ปลอดภัย + นามสกุลที่รับ (ตัดพาธ/อักขระควบคุม/อักขระต้องห้าม เหมือน rdFileName_) → { name, ext } */
function rdDocName_(raw) {
  var n = String(raw == null ? '' : raw).split(/[\\\/]/).pop().replace(/[\u0000-\u001f<>:"|?*\u200B-\u200D\uFEFF]/g, '').replace(/\s+/g, ' ').trim();
  var m = /\.([A-Za-z0-9]{2,5})$/.exec(n), ext = m ? m[1].toLowerCase() : '';
  if (!RD_DOC_MIME[ext]) throw new Error('รับเฉพาะไฟล์ ' + Object.keys(RD_DOC_MIME).join(' · ') + ' — ชนิด "' + (ext || 'ไม่มีนามสกุล') + '" แนบไม่ได้');
  if (n.length > 100) n = n.slice(0, 100 - ext.length - 1).replace(/\.+$/, '') + '.' + ext;
  if (n.length < ext.length + 2) throw new Error('ชื่อไฟล์ไม่ถูกต้อง');
  return { name: n, ext: ext };
}

/** เนื้อไฟล์ตรงกับนามสกุลที่อ้างไหม — ดูตัวอักษรแรก ๆ (magic bytes) · CSV ไม่มีเลขนำ จึงเช็คว่าเป็นข้อความ (ไม่มีไบต์ 0) */
function rdDocSniff_(ext, b) {
  var at = function (i) { return b[i] & 255; };
  var starts = function (arr) { if (b.length < arr.length) return false; for (var i = 0; i < arr.length; i++) if (at(i) !== arr[i]) return false; return true; };
  if (ext === 'pdf') return starts([0x25, 0x50, 0x44, 0x46, 0x2D]);                       // %PDF-
  if (ext === 'png') return starts([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]);
  if (ext === 'jpg' || ext === 'jpeg') return starts([0xFF, 0xD8, 0xFF]);
  if (ext === 'pptx' || ext === 'docx' || ext === 'xlsx') return starts([0x50, 0x4B, 0x03, 0x04]);     // OOXML = zip
  if (ext === 'ppt' || ext === 'doc' || ext === 'xls') return starts([0xD0, 0xCF, 0x11, 0xE0, 0xA1, 0xB1, 0x1A, 0xE1]);   // OLE2
  if (ext === 'csv') { for (var i = 0; i < b.length && i < 4096; i++) if (at(i) === 0) return false; return b.length > 0; }
  return false;
}

/** แนบเอกสารกับโปรเจค (ไฟล์นำเสนอ/ผลทดสอบ) — p = {project, kind, name, b64, note}
    ตรวจสิทธิ์แก้ → โปรเจคต้องมีอยู่ → ชนิดไฟล์+เนื้อไฟล์ → ขนาด → ไม่ซ้ำ (แฮชเดียวกันในโปรเจคเดียวกัน) → เก็บใน Drive ส่วนตัวของเจ้าของระบบ
    แถวทะเบียนเพิ่มได้อย่างเดียว ไฟล์ใน Drive ไม่ถูกลบ/เขียนทับ — ยกเลิกใช้ apiRdVoidFile (ต้องมีเหตุผล) */
function apiRdAttach(token, p) {
  var u = requireRd_(token, true);
  p = p || {};
  var project = rdText_(p.project, 40, 'รหัสโปรเจค', true);
  if (!rdProjectExists_(project)) throw new Error('ไม่พบโปรเจค ' + project);
  var kind = rdEnum_(p.kind, RD_DOC_KINDS, 'ประเภทเอกสาร');
  var note = rdText_(p.note, 200, 'หมายเหตุ', false);
  var nm = rdDocName_(p.name);
  var b64 = String(p.b64 == null ? '' : p.b64).replace(/\s+/g, '');
  if (!b64) throw new Error('ไม่พบข้อมูลไฟล์');
  if (b64.length > Math.ceil(RD_FILE_MAX / 3) * 4) throw new Error('ไฟล์ใหญ่เกิน ' + (RD_FILE_MAX / 1048576) + ' MB');
  var bytes;
  try { bytes = Utilities.base64Decode(b64); } catch (e) { throw new Error('ข้อมูลไฟล์เสียหาย'); }
  if (bytes.length > RD_FILE_MAX) throw new Error('ไฟล์ใหญ่เกิน ' + (RD_FILE_MAX / 1048576) + ' MB');
  if (!rdDocSniff_(nm.ext, bytes)) throw new Error('เนื้อไฟล์ไม่ตรงกับนามสกุล .' + nm.ext + ' — ไฟล์อาจเสียหรือเปลี่ยนนามสกุลมา');
  var hash = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, bytes).map(function (b) { return ('0' + (b & 255).toString(16)).slice(-2); }).join('');
  var dup = function (objs) { return objs.some(function (o) { return String(o['รหัสโปรเจค']) === project && String(o['SHA-256']) === hash && o['สถานะ'] !== 'ยกเลิก'; }); };
  if (dup(rdRead_(SHEET_RDFILE))) throw new Error('ไฟล์นี้แนบกับโปรเจค ' + project + ' ไว้แล้ว');
  var file = rdLabFolder_().createFile(Utilities.newBlob(bytes, RD_DOC_MIME[nm.ext], project + '_' + nm.name));
  var ym = rdToday_().slice(2, 4) + rdToday_().slice(5, 7);
  var row = rdUpsert_(SHEET_RDFILE, RDFILE_HEAD, '',
    function (objs) { return 'RD-F-' + ym + '-' + rdPad_(rdNextSeq_(objs, 'รหัสไฟล์', 'RD-F-' + ym + '-'), 3); },
    function (old, objs) {
      if (dup(objs)) throw new Error('ไฟล์นี้แนบกับโปรเจค ' + project + ' ไว้แล้ว');
      return ['', '', nm.name, Math.max(1, Math.round(bytes.length / 1024)), hash, file.getId(), 'ปกติ', '', u.name || u.email, new Date().toISOString(), project, kind, note];
    }, u.name || u.email, 'R&D เอกสารโปรเจค');
  return rdFilePublic_(row);
}

function rdFilePublic_(o) { var r = {}; Object.keys(o).forEach(function (k) { if (k !== 'Drive ไฟล์') r[k] = o[k]; }); return r; }   // รหัสไฟล์ใน Drive ไม่ส่งออกหน้าเว็บ

/** แนบ PDF ผล Lab: ตรวจสิทธิ์แก้ → ตรวจ PDF จริง (ตัวอักษรเปิด %PDF- ไม่เชื่อนามสกุลหรือ mime จากหน้าเว็บ) · ขนาด · ซ้ำ (SHA-256) → เก็บใน Drive
    แถวทะเบียนเพิ่มได้อย่างเดียว ไฟล์ใน Drive ไม่ถูกลบ/เขียนทับ — ยกเลิกคือสถานะในทะเบียน (พร้อมเหตุผล) */
function apiRdUploadFile(token, p) {
  var u = requireRd_(token, true);
  p = p || {};
  var lab = rdText_(p.lab, 40, 'รหัสตัวอย่าง', true), name = rdFileName_(p.name);
  var labRow = rdRead_(SHEET_RDLAB).filter(function (o) { return String(o['รหัสตัวอย่าง']) === lab; })[0];
  if (!labRow) throw new Error('ไม่พบตัวอย่าง ' + lab);
  var labProject = String(labRow['รหัสโปรเจค'] || '');
  var b64 = String(p.b64 == null ? '' : p.b64).replace(/\s+/g, '');
  if (!b64) throw new Error('ไม่พบข้อมูลไฟล์');
  if (b64.length > Math.ceil(RD_FILE_MAX / 3) * 4) throw new Error('ไฟล์ใหญ่เกิน ' + (RD_FILE_MAX / 1048576) + ' MB');
  var bytes;
  try { bytes = Utilities.base64Decode(b64); } catch (e) { throw new Error('ข้อมูลไฟล์เสียหาย'); }
  if (bytes.length > RD_FILE_MAX) throw new Error('ไฟล์ใหญ่เกิน ' + (RD_FILE_MAX / 1048576) + ' MB');
  var head = ''; for (var i = 0; i < 5 && i < bytes.length; i++) head += String.fromCharCode(bytes[i] & 255);
  if (head !== '%PDF-') throw new Error('ไฟล์นี้ไม่ใช่ PDF');
  var hash = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, bytes).map(function (b) { return ('0' + (b & 255).toString(16)).slice(-2); }).join('');
  var dup = function (objs) { return objs.some(function (o) { return String(o['รหัสตัวอย่าง']) === lab && String(o['SHA-256']) === hash && o['สถานะ'] !== 'ยกเลิก'; }); };
  if (dup(rdRead_(SHEET_RDFILE))) throw new Error('ไฟล์นี้แนบกับตัวอย่าง ' + lab + ' ไว้แล้ว');
  var file = rdLabFolder_().createFile(Utilities.newBlob(bytes, 'application/pdf', lab + '_' + name));
  var ym = rdToday_().slice(2, 4) + rdToday_().slice(5, 7);
  var row = rdUpsert_(SHEET_RDFILE, RDFILE_HEAD, '',
    function (objs) { return 'RD-F-' + ym + '-' + rdPad_(rdNextSeq_(objs, 'รหัสไฟล์', 'RD-F-' + ym + '-'), 3); },
    function (old, objs) {
      if (dup(objs)) throw new Error('ไฟล์นี้แนบกับตัวอย่าง ' + lab + ' ไว้แล้ว');
      return ['', lab, name, Math.max(1, Math.round(bytes.length / 1024)), hash, file.getId(), 'ปกติ', '', u.name || u.email, new Date().toISOString(), labProject, 'ผลทดสอบ/ทดลอง', ''];
    }, u.name || u.email, 'R&D ไฟล์ผล Lab');
  return rdFilePublic_(row);
}

/** ยกเลิกไฟล์ (ต้องมีเหตุผล) — ไฟล์ใน Drive คงอยู่เป็นหลักฐาน · เปิดกลับไม่ได้ ให้แนบใหม่ */
function apiRdVoidFile(token, id, reason) {
  var u = requireRd_(token, true);
  var why = rdText_(reason, 200, 'เหตุผลที่ยกเลิก', true);
  var row = rdUpsert_(SHEET_RDFILE, RDFILE_HEAD, String(id || '').trim(), null,
    function (old) {
      if (old['สถานะ'] === 'ยกเลิก') throw new Error('ไฟล์นี้ยกเลิกไปแล้ว');
      var r = RDFILE_HEAD.map(function (h) { return old[h]; });
      r[RDFILE_HEAD.indexOf('สถานะ')] = 'ยกเลิก'; r[RDFILE_HEAD.indexOf('เหตุผลยกเลิก')] = why;
      return r;
    }, u.name || u.email, 'R&D ไฟล์ผล Lab');
  return rdFilePublic_(row);
}

/** ส่งไฟล์ให้หน้าเว็บเปิด/ดาวน์โหลด — ผู้ดูอย่างเดียว (RDVIEW) ก็เปิดได้ · ไฟล์ที่ยกเลิกแล้วยังเปิดได้ (หลักฐาน) · ทุกครั้งลง RD-Log */
function apiRdGetFile(token, id) {
  var u = requireRd_(token, false);
  if (u.rd === 'tv') throw new Error('บัญชี TV เปิดไฟล์ PDF ไม่ได้');
  var fid = String(id || '').trim();
  var row = rdRead_(SHEET_RDFILE).filter(function (o) { return String(o['รหัสไฟล์']) === fid; })[0];
  if (!row) throw new Error('ไม่พบไฟล์ ' + fid);
  var blob;
  try { blob = DriveApp.getFileById(String(row['Drive ไฟล์'])).getBlob(); } catch (e) { throw new Error('เปิดไฟล์ใน Drive ไม่ได้ (ถูกย้ายหรือลบ?) — แจ้งผู้ดูแลระบบ'); }
  rdLog_(u.name || u.email, 'เปิดไฟล์', fid, String(row['ชื่อไฟล์']));
  var ext = (/\.([A-Za-z0-9]{2,5})$/.exec(String(row['ชื่อไฟล์'])) || [])[1];
  return { name: String(row['ชื่อไฟล์']), b64: Utilities.base64Encode(blob.getBytes()), mime: RD_DOC_MIME[String(ext || '').toLowerCase()] || 'application/octet-stream' };
}

function apiRdBoard(token) {
  var u = requireRd_(token, false);
  rdViewLog_(u);
  var users = usersNow_() || {};
  var people = Object.keys(users).map(function (k) { return users[k]; })
    .filter(function (x) { return x.active && rdLevel_({ role: x.role, perms: x.perms }) === 'edit'; })   // ตัวเลือกผู้รับผิดชอบ = คนที่แก้ได้ ไม่รวมผู้บริหารที่ดูอย่างเดียว
    .map(function (x) { return x.name; }).filter(String).sort();
  var board = {
    level: u.rd, today: rdToday_(), opts: RD_OPTS, people: people,
    projects: rdRead_(SHEET_RDPROJ), tasks: rdRead_(SHEET_RDTASK), labs: rdRead_(SHEET_RDLAB), stds: rdRead_(SHEET_RDSTD), exps: rdRead_(SHEET_RDEXP), files: rdRead_(SHEET_RDFILE).map(rdFilePublic_)
  };
  return u.rd === 'tv' ? rdBoardForTv_(board) : board;
}

/** เตือนที่กระดิ่ง: งานย่อย/โปรเจคที่เลยกำหนดและเป็นของเรา · Lab ที่ส่งแล้วแต่เลยกำหนดผล (ของโปรเจคเรา หรือเราบันทึกเอง)
    key มีวันกำหนดอยู่ด้วย — เลื่อนกำหนดแล้วเตือนใหม่ เหมือนงานเลยกำหนดของใบแจ้งซ่อม */
function apiRdAlerts(token) {
  var u = requireRd_(token, false);
  var me = String(u.name || '').trim(), today = rdToday_(), out = [];
  if (!me) return out;
  var projs = rdRead_(SHEET_RDPROJ), mine = {};
  projs.forEach(function (p) {
    var own = String(p['ผู้รับผิดชอบ']).trim() === me;
    if (own) mine[String(p['รหัสโปรเจค'])] = true;
    var due = String(p['กำหนดเสร็จ'] || '');
    if (own && due && due < today && ['เสร็จ', 'ยกเลิก'].indexOf(p['สถานะ']) < 0)
      out.push({ key: 'p:' + p['รหัสโปรเจค'] + ':' + due, th: 'โปรเจคเลยกำหนด — ' + p['ชื่อโปรเจค'], en: 'Project overdue — ' + p['ชื่อโปรเจค'] });
  });
  rdRead_(SHEET_RDTASK).forEach(function (t) {
    var due = String(t['กำหนดเสร็จ'] || '');
    var who = String(t['ผู้รับผิดชอบ']).trim();
    if ((who ? who === me : mine[String(t['รหัสโปรเจค'])]) && due && due < today && t['สถานะ'] !== 'เสร็จ')
      out.push({ key: 't:' + t['รหัสงาน'] + ':' + due, th: 'งานเลยกำหนด — ' + t['ชื่องาน'], en: 'Task overdue — ' + t['ชื่องาน'] });
  });
  rdRead_(SHEET_RDLAB).forEach(function (l) {
    var due = String(l['กำหนดผล'] || '');
    if (l['สถานะ'] === 'ส่งแล้ว' && due && due < today && (mine[String(l['รหัสโปรเจค'])] || String(l['ผู้บันทึก']).trim() === me))
      out.push({ key: 'l:' + l['รหัสตัวอย่าง'] + ':' + due, th: 'ผล Lab เลยกำหนด — ' + l['รหัสตัวอย่าง'] + ' (' + l['Lab'] + ')', en: 'Lab result overdue — ' + l['รหัสตัวอย่าง'] + ' (' + l['Lab'] + ')' });
  });
  return out;
}

/** ค่าที่หน้าเว็บส่งมาเป็นแค่ข้อความ เชื่อไม่ได้ — ตรวจกับชีตแล้วสร้างค่าที่จะเก็บเอง
    ไม่ตรงกับชิ้นส่วนที่มีจริง = ไม่เก็บ (ใบแจ้งซ่อมยังสร้างได้ตามปกติ) */
function partRefStamp_(raw) {
  var s = String(raw == null ? '' : raw).trim(), i = s.indexOf('#');
  if (i < 1) return '';
  try {
    var id = s.slice(0, i), ref = s.slice(i + 1);
    var p = partsRead_(SHEET_PARTS).filter(function (r) {
      return partIdOf_(r) === id && String(r['เลขที่']).trim() === ref;
    })[0];
    if (!p) return '';
    var th = String(p['ชื่อไทย'] || '').trim(), en = String(p['ชื่อ (อังกฤษ)'] || '').trim();
    return id + '#' + ref + PART_SEP + (th && en ? th + ' (' + en + ')' : th || en);
  } catch (e) { return ''; }
}

/* ═══ อะไหล่ที่ใช้ในใบนี้ ═══
   หนึ่งใบใส่ได้หลายรหัส เก็บเป็นข้อความหลายบรรทัดในคอลัมน์เดียว ไม่ได้แยกเป็นชีตใหม่
   เพราะทุกรายงานในระบบนี้อ่าน "หนึ่งแถว = หนึ่งใบ" แยกชีตเมื่อไหร่แปลว่าต้อง join
   ทุกครั้งที่อ่านใบ ซึ่งแพงกว่าประโยชน์ที่ได้ตอนนี้มาก

   รูปแบบคงที่ "รหัส x จำนวน" จึง parse กลับเป็นรายการได้ ทั้งตอนเติมลงฟอร์ม FM-MT-04
   และตอนที่ระบบ Stock เริ่มใช้งานจริงแล้วต้องมาคิดต้นทุนอะไหล่รายเครื่อง
   ponytail: คอลัมน์ข้อความ — แยกเป็นชีต Parts_Used เมื่อต้องรายงานรายอะไหล่ข้ามใบ

   ไม่ตรวจว่ารหัสมีอยู่จริงในชีต Parts ของระบบ Stock โดยตั้งใจ — คนละสเปรดชีตกัน
   และของจริงยังไม่ได้เริ่มใช้ ถ้าบังคับตอนนี้คือกรอกอะไรไม่ได้เลยสักรายการ

   ไม่อยู่ใน LEAD_ONLY_FIELDS เพราะช่างคือคนเดียวที่รู้ว่าถอดตัวไหนออกใส่ตัวไหนเข้า
   ถ้าช่างกรอกไม่ได้ ก็ไม่มีรหัสให้คลังตัดสต๊อกมาตั้งแต่ต้นทาง — หน้าจอเป็นคนกำหนดว่า
   ใบที่ปิดแล้วเหลือเฉพาะหัวหน้าที่แก้ได้ ระดับเดียวกับช่อง "การซ่อม" และ "ค่าใช้จ่าย" */
var PARTS_MAX = 30;                       // หนึ่งงานซ่อมใช้เกินนี้ แปลว่ากรอกผิดช่อง

/* ═══ ค่าใช้จ่ายแยกเป็นรายการ ═══
   ช่องอะไหล่ด้านบนบังคับรหัส SKU เพราะคลังเอาไปตัดสต๊อก แต่งานซ่อมจำนวนมาก
   ไม่ได้เบิกของจากคลังเลย — ซื้อของจากซัพมาใส่ตรง ๆ หรือจ่ายแค่ค่าบริการร้านนอก
   ของพวกนี้ไม่มีรหัสให้กรอก ช่างจึงพิมพ์ราคาลงช่องรายละเอียดอาการเสียแทน
   ("ใบมีดตัดตรง 1 ใบ 1260บาท ใบโปรไฟล์ 1 ใบ 6840บาท") แล้วยอดก็หาไม่เจอจากรายงานไหน

   เก็บเป็นข้อความหลายบรรทัดในคอลัมน์เดียวแบบเดียวกับอะไหล่ ด้วยเหตุผลเดียวกัน —
   ทุกรายงานในระบบนี้อ่าน "หนึ่งแถว = หนึ่งใบ" แยกชีตเมื่อไหร่แปลว่าต้อง join ทุกครั้งที่อ่านใบ

   แยกจากช่องอะไหล่โดยตั้งใจ ไม่ได้เอามารวมเป็นตารางเดียวแล้วใส่ราคาต่อแถว
   เพราะแผ่น "อะไหล่ตัดสต๊อก" ที่ส่งให้คลังต้องมีแต่รหัสที่คลังมีจริง
   ค่าบริการลับคมหลุดเข้าไปในนั้นเมื่อไหร่ คลังจะตัดสต๊อกรหัสที่ไม่มีอยู่จริง

   ใช้ "=" คั่น ไม่ใช่ " x " แบบอะไหล่ — คำอธิบายเป็นข้อความอิสระที่มีทั้งช่องว่าง
   ตัวเลข และตัว x ปนอยู่เต็มไปหมด ("Oil seal 60*90*12") ตัวคั่นต้องไม่ใช่อะไรที่โผล่ในนั้นได้ */
var COSTS_MAX = 20;

function parseCosts_(text) {
  var out = [];
  String(text == null ? '' : text).split(/[\r\n]+/).forEach(function (ln) {
    var s = ln.trim();
    if (!s) return;
    /* รับเครื่องหมายจุลภาคในตัวเลขด้วย เพราะคนคัดลอกยอดมาจากใบเสนอราคา ("6,840")
       แล้วถ้าไม่รับ จะเด้ง error ใส่หน้าคนที่กรอกถูกตามที่เห็นในเอกสารทุกประการ */
    var m = s.match(/^(.*\S)\s*=\s*([0-9][0-9,]*(?:\.[0-9]+)?)$/);
    if (!m) {
      throw new Error('บรรทัด "' + s + '" ผิดรูปแบบ — ต้องเป็น "คำอธิบาย = จำนวนเงิน"');
    }
    var note = m[1].trim().replace(/\s+/g, ' ');
    var amount = Number(m[2].replace(/,/g, ''));
    if (!isFinite(amount) || amount < 0) throw new Error('จำนวนเงินของ "' + note + '" ไม่ถูกต้อง');
    if (amount >= 1e9) throw new Error('จำนวนเงินของ "' + note + '" ไม่สมเหตุสมผล (' + m[2] + ')');
    out.push({ note: note, amount: amount });
  });
  if (out.length > COSTS_MAX) throw new Error('ใส่รายการค่าใช้จ่ายได้ไม่เกิน ' + COSTS_MAX + ' รายการต่อใบ');
  return out;
}

/** เขียนกลับเป็นรูปแบบเดียวเสมอ — เหตุผลเดียวกับ partsText_ */
function costsText_(items) {
  return items.map(function (c) { return c.note + ' = ' + c.amount; }).join('\n');
}

function costsSum_(items) {
  return items.reduce(function (a, c) { return a + c.amount; }, 0);
}

function parseParts_(text) {
  var out = [], seen = {};
  String(text == null ? '' : text).split(/[\r\n]+/).forEach(function (ln) {
    var s = ln.trim();
    if (!s) return;
    /* ต้องมี "ช่องว่าง" คั่นหน้าตัว x เสมอ และกินให้ยาวที่สุด (ไม่ใช่ lazy)
       ของเดิมใช้ \s* กับ .*? — "Oil seal TC 35x52x7" ซึ่งเป็นการเขียนขนาดซีลตามปกติ
       และไม่มีจำนวนต่อท้ายเลย ถูกอ่านเป็นรหัส "Oil seal TC 35x52" จำนวน 7
       ซีลหนึ่งตัวกลายเป็นเจ็ดตัวในแผ่นที่คลังเอาไปตัดสต๊อก พิสูจน์แล้วด้วยสคริปต์
       ตอนนี้บรรทัดแบบนั้นจะไม่ผ่าน ซึ่งถูกแล้ว เพราะมันไม่ได้บอกจำนวนมาจริง ๆ
       "สายพาน 2x4 x 10" ยังอ่านได้ถูกเพราะตัวคั่นจริงมีช่องว่างนำหน้า */
    var m = s.match(/^(.*\S)\s+[x\u00d7*]\s*([0-9]+(?:\.[0-9]+)?)$/i);
    if (!m) throw new Error('บรรทัด "' + s + '" ผิดรูปแบบ — ต้องเป็น "รหัสอะไหล่ x จำนวน" ' +
                            '(ต้องเว้นวรรคหน้าตัว x)');
    /* บีบให้เป็นรูปแบบเดียวตั้งแต่ตอนเก็บ ไม่ใช่แค่ตอนเทียบว่าซ้ำ
       บนมือถือแป้นไทย ลูกปืนตัวเดียวกลายเป็น "6204-2RS" / "6204  2RS" / "6204-2rs"
       ได้ภายในเดือนเดียว — เรื่องเดิมกับชื่อเครื่องจักรที่เคยแตกเป็น 117 แบบ
       พอแตกแล้วคำถาม "ปีนี้ใช้อะไหล่ตัวนี้ไปเท่าไร" ตอบไม่ได้ ซึ่งคือเหตุผลเดียว
       ที่เก็บข้อมูลชุดนี้ตั้งแต่ต้น · ตัวอักษรไทยไม่มีตัวใหญ่ toUpperCase จึงไม่กระทบ */
    var code = m[1].trim().replace(/\s+/g, ' ').toUpperCase(), qty = Number(m[2]);
    if (!code) throw new Error('มีบรรทัดที่ไม่ได้ใส่รหัสอะไหล่');
    if (!(qty > 0)) throw new Error('จำนวนของ "' + code + '" ต้องมากกว่า 0');
    /* กันเลขที่พิมพ์พลาดจนกลายเป็น exponent — Number(1e21) เขียนกลับเป็น "1e+21"
       ซึ่ง regex ข้างบนอ่านไม่ออก แปลว่า server เขียนข้อความที่ตัวเองอ่านไม่ได้ลงชีต
       แล้วการแก้ใบนั้นครั้งถัดไปจะ error ใส่ข้อความที่ server เขียนเอง
       งานซ่อมหนึ่งงานไม่มีทางใช้อะไหล่ถึงหลักล้านชิ้น ตีกรอบไว้เลยจบกว่า */
    if (qty >= 1e6 || qty < 1e-3) {
      throw new Error('จำนวนของ "' + code + '" ไม่สมเหตุสมผล (' + m[2] + ')');
    }
    /* รหัสซ้ำแล้วบวกให้เงียบ ๆ = คนกรอกไม่รู้ว่าระบบแก้ตัวเลขให้ ทักไปเลยตรงกว่า */
    var key = code;                           // บีบรูปแบบไปแล้วตั้งแต่ข้างบน
    if (seen[key]) throw new Error('รหัส "' + code + '" ซ้ำกัน — รวมเป็นบรรทัดเดียวแล้วใส่จำนวนรวม');
    seen[key] = 1;
    out.push({ code: code, qty: qty });
  });
  if (out.length > PARTS_MAX) throw new Error('ใส่อะไหล่ได้ไม่เกิน ' + PARTS_MAX + ' รายการต่อใบ');
  return out;
}

/** เขียนกลับเป็นรูปแบบเดียวเสมอ — ตรวจค่าหนึ่งแล้วเก็บอีกค่าหนึ่งคือที่มาของข้อมูลแตกรูปแบบ */
function partsText_(items) {
  return items.map(function (p) { return p.code + ' x ' + p.qty; }).join('\n');
}

/* ลงเวลาย้อนหลัง — งานที่ซ่อมจริงไปแล้วแต่มาเปิด/ปิดใบทีหลัง เวลาที่ server ประทับให้จึงไม่ตรง
   ปล่อยไว้ MTTR กับ %Breakdown เพี้ยนทั้งเดือน แต่แก้ได้ทุกคนก็คือแต่งตัวเลขได้ทุกคน

   ISO ไม่ได้ห้ามแก้ย้อนหลัง ห้ามแก้แบบไม่มีร่องรอย — Audit เก็บ "ใคร · จากอะไรเป็นอะไร"
   อยู่แล้ว ขาดข้อเดียวคือ "เพราะอะไร" จึงบังคับกรอกเหตุผลแล้วเขียนลงคอลัมน์การกระทำของ Audit */
var BACKDATE_FIELDS = ['started_at', 'completed_at'];

/* เลื่อน/เปลี่ยนวัน "กำหนดเสร็จ" ของใบที่เคยมีกำหนดอยู่แล้ว ต้องมีเหตุผล — เก็บใน Audit ที่คอลัมน์การกระทำ (แบบเดียวกับลงเวลาย้อนหลัง)
   ISO ต้องย้อนถามได้ว่าทำไมกำหนดขยับ · ใบที่ยังไม่เคยมีกำหนด (ตั้งครั้งแรก) ไม่ต้องมีเหตุผล · เทียบระดับนาที เพราะช่องวันที่ของหน้าเว็บตัดวินาที */
var DUE_ACTION = 'เลื่อนกำหนดเสร็จ';
var BACK_ACTION = 'เลื่อนกำหนดรับคืน';      // กำหนดรับคืนของงานส่งซ่อมนอก (expect_back) — กติกาเดียวกัน เทียบระดับ "วัน" เพราะช่องเป็นวันที่ล้วน
var DUE_REASON_MAX = 200;
function dueReasonOf_(v) {
  var w = String(v == null ? '' : v).replace(/[\u0000-\u001F]/g, ' ').replace(/\s+/g, ' ').trim();
  if (w.length > DUE_REASON_MAX) throw new Error('เหตุผลที่เลื่อนกำหนดยาวเกิน ' + DUE_REASON_MAX + ' ตัวอักษร');
  return w;
}

/* ค่าเดียวที่ช่างตั้งเองได้ตอนส่งงานให้ฝ่ายผลิต — คำตัดสินอีกสองค่าต้องมาจากหน้าตรวจรับ */
var VERIFY_PENDING = 'รอตรวจรับ';

/* ปลดเครื่องกลับมาเดิน ถ้าไม่มีอะไรค้างไว้แล้ว
   ใช้ร่วมกันสองทาง — ตอนฝ่ายผลิตตรวจรับงานผ่าน กับตอนแก้ใบเป็น "เดินต่อได้" ทีหลัง
   ก่อนหน้านี้มีแค่ทางแรก ทางที่สองจึงทิ้งเครื่องค้างเป็น "หยุดเสีย" ถาวร:
   ใบที่ถูกแก้แล้วไม่ใช่ "หยุดเดิน" อีกต่อไป ทางปลดปกติจะข้ามมันไป (เช็คที่ apiVerifyTicket)
   และ isDownTicket_ ก็มองไม่เห็นมันแล้ว ไม่เหลือทางไหนปลดให้เลยนอกจากหัวหน้าไปกดเอง */
function releaseMachine_(machine, ticketId, by, why) {
  if (!machine) return;
  /* เครื่องถูกสั่งหยุดตามแผน PM อยู่ — ปลดตรงนี้คือไปลบสถานะที่คนอื่นตั้งใจตั้งไว้ */
  var cur = machineStatus_()[machine];
  if (cur && (cur.status === MSTATUS_PLAN || cur.status === MSTATUS_PROD)) {     // หยุดตามแผน (PM หรือแผนผลิต) อยู่ — ปิดใบแจ้งซ่อมไม่ควรไปปลดให้เดิน
    Logger.log('ไม่ปลด ' + machine + ' เพราะกำลังหยุดตามแผนอยู่ (' + cur.status + ')');
    return;
  }
  /* ยังมีใบอื่นที่บอกว่าเครื่องนี้หยุดอยู่ ปิดใบนี้ใบเดียวไม่ได้แปลว่าเครื่องเดินได้แล้ว
     ปล่อยให้ขึ้นว่าเดินทั้งที่ยังซ่อมไม่เสร็จ คือตัวเลข Availability ที่โกหก */
  var still = otherDownTickets_(machine, ticketId);
  if (still.length) {
    Logger.log('ไม่ปลด ' + machine + ' เพราะยังมีใบค้าง: ' +
      still.map(function (x) { return x.ticket_id; }).join(', '));
    return;
  }
  logMachineStatus_(machine, MSTATUS_RUN, ticketId + ' — ' + why, by, new Date());
}

function apiUpdateTicket(token, ticketId, changes) {
  var user = requireAuth_(token);
  if (!ticketId) throw new Error('ต้องระบุหมายเลขใบแจ้งซ่อม');

  var planning = Object.keys(changes || {}).filter(function (k) {
    return LEAD_ONLY_FIELDS.indexOf(k) > -1;
  });
  if (planning.length) requireAuth_(token, 'LEAD');

  /* รหัสสาเหตุต้องอยู่ในรายการเท่านั้น ปล่อยให้พิมพ์เองเมื่อไหร่ก็กลับไปเป็นข้อความอิสระ
     แล้ว Pareto ก็พังอีกรอบ — บทเรียนเดียวกับชื่อเครื่องจักรที่เคยแตกเป็น 117 แบบ
     ค่าว่างผ่านได้ เพราะใบเก่า 347 ใบยังไม่มีรหัส และยังต้องแก้ฟิลด์อื่นของมันได้ */
  if (changes && changes.cause_code) {
    var cc = String(changes.cause_code).trim();
    if (causeCodes_().indexOf(cc) === -1) {
      throw new Error('รหัสสาเหตุ "' + cc + '" ไม่อยู่ในรายการ — เลือกจากที่ระบบมีให้เท่านั้น');
    }
    changes.cause_code = cc;          // เขียนค่าที่ตัดช่องว่างแล้วกลับไป ไม่ใช่ตรวจค่าหนึ่งเก็บอีกค่าหนึ่ง
  }

  /* ตอนเปิดใบตรวจไว้แล้ว แต่ตอนแก้ใบไม่ได้ตรวจ — ช่างจึงยัดข้อความอะไรก็ได้ลงช่องนี้
     ค่าที่ไม่ใช่ "หยุดเดิน" เป๊ะ ๆ ทำให้ isDownTicket_ มองไม่เห็นใบนั้น
     กฎกันปลดเครื่องก่อนเวลาเลยถูกปิดไปเงียบ ๆ และคอลัมน์กลับไปเป็นข้อความอิสระ */
  /* เช็ค !== undefined ไม่ใช่ truthy — ค่าว่างเคยลอดไปเขียนทับคอลัมน์ได้
     แล้วใบนั้นกลายเป็นใบที่สมุดเครื่องจักรกับ %Breakdown อ่านคนละอย่าง */
  if (changes && changes.machine_down !== undefined) {
    var md = String(changes.machine_down).trim();
    if (MACHINE_DOWN.indexOf(md) === -1) {
      throw new Error('สถานะเครื่องต้องเป็น: ' + MACHINE_DOWN.join(' หรือ '));
    }
    changes.machine_down = md;
  }

  /* ตรวจที่ server ไม่ใช่แค่ที่หน้าจอ — หน้าจอไม่ใช่ขอบเขตความเชื่อถือ
     ค่าว่างผ่านได้ เพราะต้องลบรายการที่ใส่ผิดออกทั้งหมดได้ */
  if (changes && changes.parts !== undefined) {
    changes.parts = partsText_(parseParts_(changes.parts));
  }
  /* ตรวจที่นี่เพื่อให้คนกรอกเห็น error ทันทีว่าบรรทัดไหนผิด
     ส่วนการบวกยอดทำใน updateTicketInternal_ ซึ่งทุกปากทางผ่านจุดเดียวกัน */
  if (changes && changes.cost_items !== undefined) {
    changes.cost_items = costsText_(parseCosts_(changes.cost_items));
  }

  var backdating = Object.keys(changes || {}).some(function (k) {
    return BACKDATE_FIELDS.indexOf(k) > -1;
  });
  var why = '';
  if (backdating) {
    requireAuth_(token, 'LEAD');
    why = String(changes.backdate_reason || '').trim();
    if (!why) throw new Error('ต้องระบุเหตุผลที่ลงเวลาย้อนหลัง');
  }

  /* "ซ่อมเสร็จสมบูรณ์" ตั้งเองจากทางนี้ไม่ได้ ต้องผ่าน apiVerifyTicket ทางเดียว
     เพราะที่นั่นคือจุดที่ฝ่ายผลิตเซ็นรับงาน แล้ว server เป็นคนตั้งสถานะให้เอง (ไม่รับจาก client)
     ไม่งั้นช่างที่ล็อกอินแล้วยิง apiUpdateTicket ตรง ๆ จะปิดงานตัวเองได้โดยไม่มีคนตรวจรับ
     บันทึกการตรวจรับทั้งชุดกลายเป็นของปลอม ซึ่งเป็นเรื่องเดียวกับที่ apiBulkUpdate
     กันไว้แล้วตั้งแต่แรก ("ปิดงานหลายใบพร้อมกันไม่ได้") แต่ทางใบเดี่ยวยังเปิดอยู่

     ปล่อยให้ตั้งสถานะอื่นได้ตามเดิม — เริ่มซ่อม ส่งซ่อมนอก ส่งตรวจรับ คืองานประจำวันของช่าง */
  if (changes && changes.status === STATUS_DONE) {
    throw new Error('ปิดงานเองไม่ได้ — ต้องให้ฝ่ายผลิตกดตรวจรับงานตามขั้นตอน ISO');
  }

  /* ผลการตรวจรับตั้งจากทางนี้ไม่ได้ เหตุผลเดียวกับที่ปิดงานเองไม่ได้ —
     แต่ร้ายกว่า เพราะค่าที่มีคำว่า "ส่งกลับ" สั่งล้าง completed_at กับ repair_minutes
     (ดู updateTicketInternal_) ยิงสองครั้งก็ปลดประตูที่กันการแก้อะไหล่ ค่าใช้จ่าย
     และสถานะเครื่องหยุดย้อนหลังได้ทั้งหมด โดยไม่ต้องเป็นหัวหน้างานเลยสักขั้น

     "รอตรวจรับ" ผ่านได้ เพราะเป็นค่าที่ช่างตั้งตอนส่งงานให้ฝ่ายผลิต ไม่ใช่คำตัดสิน */
  if (changes && changes.verification_status !== undefined &&
      String(changes.verification_status).trim() &&
      String(changes.verification_status).trim() !== VERIFY_PENDING) {
    throw new Error('ผลการตรวจรับต้องมาจากหน้าตรวจรับงานเท่านั้น');
  }

  /* ยกเลิกใบเป็นสิทธิ์ของหัวหน้างานเท่านั้น และต้องมีเหตุผลเสมอ
     ใบที่หายไปจากสถิติโดยไม่มีคำอธิบาย คือช่องโหว่ที่ทำให้ตัวเลขถูกแต่งได้ */
  if (changes && changes.status === STATUS_CANCEL) {
    requireAuth_(token, 'LEAD');
    if (!String(changes.cancel_reason || '').trim()) throw new Error('ต้องระบุเหตุผลที่ยกเลิก');
  }
  /* อ่านค่าเดิมไว้ก่อน เพราะหลังเขียนแล้วแยกไม่ออกว่าใบนี้เคยบอกว่าเครื่องหยุดไหม
     ปลดเฉพาะใบที่ "เคยเป็นหยุดเดินจริง" — ถ้าปลดทุกครั้งที่เห็นค่า "เดินต่อได้"
     จะไปลบสถานะหยุดที่หัวหน้าตั้งไว้เองด้วยมือ ซึ่งไม่เกี่ยวกับใบนี้เลย */
  var backFrom = '';
  if (changes && changes.machine_down === MACHINE_DOWN_NO) {
    var before = rowsToObjects_().filter(function (x) { return x.ticket_id === ticketId; })[0];
    if (before && before.machine_down === MACHINE_DOWN_YES) backFrom = before.machine_name || '';
  }

  var dueWhy = dueReasonOf_(changes && changes.due_reason), backWhy = dueReasonOf_(changes && changes.back_reason);
  var out = updateTicketInternal_(ticketId, changes, {
    needDueReason: true, dueReason: dueWhy, backReason: backWhy,
    action: why ? 'ลงเวลาย้อนหลัง — ' + why : 'แก้ไขใบแจ้งซ่อม',
    who: user.name + ' (' + user.role + ')',    // Audit ต้องรู้ว่าใครเป็นคนแก้
    /* ส่งระดับสิทธิ์ลงไปตรวจตอนอ่านแถวแล้ว — ตรงนั้นที่เดียวที่รู้ว่าใบปิดไปหรือยัง
       โดยไม่ต้องอ่านชีตซ้ำ และยังอยู่ในล็อก สถานะจึงเปลี่ยนแทรกกลางทางไม่ได้ */
    rank: RANK[user.role] || 0
  });

  /* ปลดไม่สำเร็จไม่ควรทำให้การแก้ใบล้มทั้งใบ — ใบถูกเขียนไปแล้วตอนนี้
     แบบเดียวกับที่ apiVerifyTicket ครอบ try ไว้รอบการปลดของมัน */
  if (backFrom) {
    try {
      releaseMachine_(backFrom, ticketId, user.name, 'แก้ใบเป็น "เดินต่อได้" เครื่องเดินปกติ');
    } catch (e) {
      Logger.log('ปลดสถานะเครื่องจาก ' + ticketId + ' ไม่สำเร็จ: ' + e.message);
    }
  }
  return out;
}

/* ═══════════ จัดการงานทีละหลายใบ ═══════════
   หัวหน้าเปิดรายการเจองานใหม่ 15 ใบที่ต้องจ่ายให้ช่างคนเดียวกัน การเปิดทีละใบ
   กดทีละครั้ง ปิดทีละครั้ง คือเหตุผลที่คนกลับไปใช้ Excel

   ไม่ครอบ LockService ตรงนี้ เพราะ updateTicketInternal_ ล็อกเองอยู่แล้ว
   ครอบซ้ำจะกลายเป็นถือล็อกยาวตลอดลูป คนอื่นบันทึกอะไรไม่ได้เลยระหว่างนั้น */

/* จงใจไม่ให้ปิดงาน (ซ่อมเสร็จสมบูรณ์) แบบหลายใบ — ISO ต้องมีผู้ตรวจรับเซ็นรายใบ
   ถ้าเปิดช่องไว้ วันหนึ่งจะมีคนกดปิด 30 ใบรวดเดียวแล้วบันทึกการตรวจรับกลายเป็นของปลอมทั้งชุด */
var BULK_FIELDS = ['status', 'assignee', 'priority', 'due_at'];
var BULK_MAX = 50;                  // GAS ตัดการทำงานที่ 6 นาที เผื่อไว้ไม่ให้ค้างกลางทาง

function apiBulkUpdate(token, ids, changes) {
  var user = requireAuth_(token, 'LEAD');

  var seen = {}, list = [];
  (ids || []).forEach(function (v) {
    var id = String(v == null ? '' : v).trim();
    if (!id || seen[id]) return;    // กดเลือกซ้ำจากหน้าเว็บไม่ควรกลายเป็นเขียนซ้ำ
    seen[id] = 1;
    list.push(id);
  });
  if (!list.length) throw new Error('ยังไม่ได้เลือกใบแจ้งซ่อม');
  if (list.length > BULK_MAX) throw new Error('เลือกได้ครั้งละไม่เกิน ' + BULK_MAX + ' ใบ');

  var safe = {};
  Object.keys(changes || {}).forEach(function (k) {
    if (BULK_FIELDS.indexOf(k) > -1 && changes[k] !== '' && changes[k] != null) safe[k] = changes[k];
  });
  if (safe.status === STATUS_DONE) throw new Error('ปิดงานหลายใบพร้อมกันไม่ได้ — ต้องผ่านการตรวจรับรายใบ');
  // ยกเลิกต้องมีเหตุผลรายใบ ซึ่งการเลือกทีละหลายใบให้ไม่ได้ ต้องเปิดทีละใบ
  if (safe.status === STATUS_CANCEL) throw new Error('ยกเลิกหลายใบพร้อมกันไม่ได้ — ต้องระบุเหตุผลรายใบ');
  if (!Object.keys(safe).length) throw new Error('ยังไม่ได้เลือกสิ่งที่จะแก้');
  /* เปลี่ยนความสำคัญทำให้ server คิดกำหนดเสร็จใหม่ — ถือเป็นการเปลี่ยนกำหนด ต้องมีเหตุผลเหมือนแก้วันเอง (ตรวจก่อนเริ่มลูป ไม่ใช่ล้มทีละใบ) */
  var dueWhy = dueReasonOf_(changes && changes.due_reason);
  if ((safe.due_at || safe.priority) && !dueWhy) throw new Error('ต้องระบุเหตุผลที่เปลี่ยนวันกำหนดเสร็จ (การเปลี่ยนความสำคัญทำให้กำหนดเสร็จเปลี่ยนด้วย)');

  var done = [], failed = [];
  list.forEach(function (id) {
    try {
      updateTicketInternal_(id, safe, {
        action: 'แก้ไขหลายใบพร้อมกัน',
        needDueReason: true, dueReason: dueWhy,
        who: user.name + ' (' + user.role + ')',
        quiet: true               // เมลรวมส่งทีเดียวท้ายสุด ไม่ใช่ใบละฉบับ
      });
      done.push(id);
    } catch (e) {
      failed.push(id + ' — ' + e.message);
    }
  });

  /* จ่ายงาน 15 ใบให้ช่างคนเดียวแล้วส่งเมล 15 ฉบับ คือวิธีที่ทำให้เขาตั้งกฎกรองเมลเราทิ้ง
     ส่งฉบับเดียวที่มีรายการครบแทน */
  if (safe.assignee && done.length) {
    var url = ticketLink_();
    nameList_(safe.assignee).forEach(function (n) {
      var to = emailOf_(n);
      if (!to) return;
      sendMail_(to, 'ได้รับมอบหมายงาน ' + done.length + ' ใบ',
        '<p>สวัสดีครับ ' + esc_(n) + ' — คุณได้รับมอบหมายงาน ' + done.length + ' ใบ</p><ul>' +
        done.map(function (x) { return '<li>' + esc_(x) + '</li>'; }).join('') + '</ul>' +
        (url ? '<p><a href="' + url + '">เปิดระบบแจ้งซ่อม</a></p>' : ''));
    });
  }

  return { ok: true, done: done.length, failed: failed };
}

/**
 * ตรวจรับงานตามมาตรฐาน ISO — ฝ่ายผลิตทำได้โดยไม่ต้องล็อกอิน
 * แต่เขียนได้แค่ 3 ฟิลด์ที่ whitelist ไว้เท่านั้น แก้ค่าใช้จ่าย/สถานะเองไม่ได้
 */
function apiVerifyTicket(ticketId, payload) {
  if (!ticketId) throw new Error('ต้องระบุหมายเลขใบแจ้งซ่อม');
  payload = payload || {};

  var safe = {};
  VERIFY_FIELDS.forEach(function (k) {
    if (payload[k] !== undefined) safe[k] = String(payload[k]);
  });
  if (!safe.verification_status) throw new Error('ต้องระบุผลการตรวจรับ');
  if (!safe.verified_by) throw new Error('ต้องระบุชื่อผู้ตรวจรับงาน');

  var pass = safe.verification_status.indexOf('ส่งกลับ') === -1;
  if (!pass && !safe.rejection_note) throw new Error('ส่งกลับแก้ไขต้องระบุสาเหตุ');
  if (pass) safe.status = STATUS_DONE;        // ตั้งให้เองฝั่ง server ไม่รับจาก client

  /* เส้นทางนี้ไม่ต้องใช้ token โดยตั้งใจ ฝ่ายผลิตจะได้ตรวจรับโดยไม่ต้องมีบัญชี
     แต่เลขใบเรียงกันจึงเดาได้ ถ้าไม่บังคับสถานะ ใครก็กดปิดใบที่ยังซ่อมไม่เสร็จ
     ปลุกใบที่ยกเลิกไปแล้ว หรือกด "ส่งกลับ" ใส่ใบที่ปิดแล้วเพื่อล้างเวลาซ่อมทิ้งได้
     หน้าจอก็เปิดปุ่มนี้เฉพาะสถานะนี้อยู่แล้ว ไม่ได้ตัดทางที่ใช้งานจริง */
  var res = updateTicketInternal_(ticketId, safe, {
    action: pass ? 'ตรวจรับงานผ่าน' : 'ส่งกลับแก้ไข',
    who: safe.verified_by,
    requireStatus: STATUS_WAIT
  });

  /* ผู้ตรวจรับยืนยันว่าเครื่องกลับมาเดินแล้ว — คนเดียวกับที่เพิ่งไปดูของจริงที่หน้าเครื่อง
     ปลดให้เฉพาะตอนตรวจรับผ่าน ส่งกลับแก้ไขแปลว่างานยังไม่จบ เครื่องยังไม่ควรขึ้นว่าเดิน */
  if (pass && payload.machine_back) {
    try {
      var t = rowsToObjects_().filter(function (x) { return x.ticket_id === ticketId; })[0];
      var mc = t && t.machine_name;
      /* ต้องเป็นใบที่ "ผู้แจ้งบอกว่าเครื่องหยุด" เท่านั้น
         เดิมเชื่อ machine_back จากหน้าเว็บอย่างเดียว ซึ่งเส้นทางนี้ไม่ต้องล็อกอิน
         ใครรู้เลขใบก็ส่งมาได้ แล้วไปลบสถานะหยุดที่หัวหน้าตั้งไว้เองโดยไม่มีใบเกี่ยวข้อง */
      if (mc && t.machine_down !== MACHINE_DOWN_YES) {
        Logger.log('ข้ามการปลด ' + mc + ' — ใบ ' + ticketId + ' ไม่ได้แจ้งว่าเครื่องหยุด');
        mc = '';
      }
      releaseMachine_(mc, ticketId, safe.verified_by, 'ตรวจรับงานผ่าน เครื่องกลับมาเดินปกติ');
    } catch (e) {
      Logger.log('ปลดสถานะเครื่องจาก ' + ticketId + ' ไม่สำเร็จ: ' + e.message);
    }
  }

  /* ให้คะแนนได้เฉพาะตอนอนุมัติ — งานที่ส่งกลับยังไม่จบ ให้คะแนนตอนนี้ก็ยังไม่รู้ผล
     และเหตุผลที่ส่งกลับถูกเก็บไว้ที่ใบแจ้งซ่อมอยู่แล้ว ไม่ต้องเก็บซ้ำ */
  var rating = Number(payload.rating) || 0;
  var comment = String(payload.comment || '').trim();
  if (pass && (rating || comment)) {
    try {
      writeFeedback_({
        type: rating >= 4 ? FEEDBACK_TYPES[0] : rating && rating <= 2 ? FEEDBACK_TYPES[2] : FEEDBACK_TYPES[1],
        rating: rating, subject: 'ตรวจรับงาน ' + ticketId,
        detail: comment, by: safe.verified_by, dept: '', ticketId: ticketId
      });
    } catch (e) {
      Logger.log('บันทึกคะแนนตรวจรับไม่สำเร็จ: ' + e.message);   // ให้การตรวจรับผ่านไปก่อน คะแนนเป็นของแถม
    }
  }
  return res;
}

/* ─────────── เข้าสู่ระบบ ─────────── */

/* ═══════════ เข้าสู่ระบบรายคน ═══════════
   Requester (ผู้แจ้ง) ไม่ต้องล็อกอิน — แจ้งซ่อมและตรวจรับงานได้เลย
   ล็อกอินเฉพาะ Technician กับ Management & Lead

   บัญชีอยู่ในชีต Users คอลัมน์เรียงตรงกับ Auth.gs ของโปรเจคระบบ Stock อะไหล่
   เข้าครั้งแรก = ตั้ง PIN ของตัวเอง จึงควรให้ทุกคนตั้ง PIN ทันทีหลัง deploy
   ก่อนหน้านั้นใครรู้อีเมลในลิสต์ก็ยึดบัญชีได้                              */

var MAX_FAILURES = 5;
var LOCK_MINUTES = 15;

/* TECH = ช่างซ่อมบำรุง/ช่างเทคนิค — รับงาน บันทึกผลซ่อม ทำ PM
   LEAD = ผจก./รอง ผจก./วิศวกร/หัวหน้าซ่อมบำรุง/หัวหน้าช่าง — ครบทุกอย่าง
   ENG  = ชื่อเดิมจากโปรเจค Stock อะไหล่ ถือเท่ากับ LEAD เพื่อให้ใช้ชีต Users ร่วมกันได้ */
/* ADMIN เคยหลุดจากตารางนี้ทั้งที่ paramCanApprove_ อ้างถึง
   ผลคือใครที่ใส่บทบาท ADMIN ในชีตจะได้ RANK 0 คือต่ำกว่าช่าง แล้วทำอะไรไม่ได้เลย
   โดยไม่มี error บอกว่าเป็นเพราะบทบาทไม่มีในตาราง */
/* ระดับผู้บริหาร: GM = ผู้จัดการโรงงาน · DGM = รองผู้จัดการโรงงาน · DM = ผู้จัดการแผนก
   RANK 3 เท่า ADMIN ทุกอย่าง → เข้าได้ทุกฟังก์ชัน (รวมตั้งค่า/ผู้ใช้และสิทธิ์) และอนุมัติได้ทุกเรื่อง (เลื่อนแผน PM · ล็อกแผนแม่บท · รับรองพารามิเตอร์)
   ทุกจุดที่ต้องการ "ผู้อนุมัติ" ต้องเช็คด้วย RANK >= RANK.ADMIN (หรือ requireAuth_(token,'ADMIN')) ห้ามเทียบสตริง 'ADMIN' ตรง ๆ ไม่งั้นบทบาทเหล่านี้หลุด */
var RANK = { TECH: 1, MT: 1, LEAD: 2, ENG: 2, ADMIN: 3, GM: 3, DGM: 3, DM: 3 };   // MT = ช่างซ่อมบำรุง (TECH = ช่างเทคนิค)

/* ตำแหน่งคอลัมน์ในชีต Users (ตรงกับ US ของ Auth.gs) */
var US = { EMAIL: 0, NAME: 1, ROLE: 2, ACTIVE: 3, PIN: 4, SALT: 5, FAILED: 6, LOCKED: 7,
           PHOTO: 8, ALIAS: 9, STATION: 10 };

function sha256_(text) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, text, Utilities.Charset.UTF_8)
    .map(function (b) { return ('0' + (b & 0xff).toString(16)).slice(-2); }).join('');
}

function randomHex_(bytes) {
  var out = '';
  for (var i = 0; i < bytes; i++) out += ('0' + Math.floor(Math.random() * 256).toString(16)).slice(-2);
  return out + Utilities.getUuid().replace(/-/g, '').slice(0, 8);
}

function hashPin_(pin, salt) { return sha256_(salt + ':' + String(pin)); }

/* ═══ รูปโปรไฟล์พนักงาน (คอลัมน์ "รูป" ในชีต Users) ═══
   ไฟล์เก็บใน Drive ของเจ้าของระบบแบบไม่แชร์ใคร (ไม่เปิดลิงก์สาธารณะ) · ช่อง "รูป" เก็บลิงก์ไฟล์
   หน้าเว็บอ่านผ่าน apiUserPhotos เป็น data URI — ต้องล็อกอิน และ "ไม่เปิดให้จอ TV" (รูปคนไม่ขึ้นทีวีในโรงงาน)
   อัปโหลดได้เฉพาะรูปตัวเอง · ADMIN อัปโหลดแทนคนอื่นได้ · หน้าเว็บย่อรูปเหลือราว 192px ก่อนส่ง (ราว 10-25KB) */
var USER_PHOTO_MAX = 307200;
var USER_PHOTO_DIR = 'EngineerHub - รูปพนักงาน';

function userPhotoFolder_() {
  var it = DriveApp.getFoldersByName(USER_PHOTO_DIR);
  return it.hasNext() ? it.next() : DriveApp.createFolder(USER_PHOTO_DIR);
}

/** email ว่าง = ของตัวเอง */
function apiSetUserPhoto(token, email, dataUri) {
  var u = requireAuth_(token);                       // TV / DCC (ดูอย่างเดียว) ถูกปฏิเสธโดยค่าเริ่มต้น
  var mine = String(u.email || '').trim().toLowerCase();
  var mail = String(email == null ? '' : email).trim().toLowerCase() || mine;
  if (mail !== mine && (RANK[u.role] || 0) < RANK.ADMIN) {
    throw new Error('เปลี่ยนได้เฉพาะรูปของตัวเอง — ผู้ดูแลระบบ (ADMIN) เปลี่ยนให้คนอื่นได้');
  }
  var m = /^data:(image\/(?:png|jpe?g|webp));base64,([A-Za-z0-9+\/=]+)$/.exec(String(dataUri || ''));
  if (!m) throw new Error('ไฟล์ต้องเป็นรูป PNG / JPG / WEBP');
  if (m[2].length * 0.75 > USER_PHOTO_MAX) throw new Error('รูปใหญ่เกิน ' + Math.round(USER_PHOTO_MAX / 1024) + 'KB — เลือกรูปใหม่');

  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var T = tableOf_(SHEET_USERS, ['อีเมล', 'ชื่อ-นามสกุล', 'รูป']);
    var r = -1;
    for (var i = 1; i < T.vals.length; i++) {
      if (String(T.vals[i][T.h['อีเมล']] || '').trim().toLowerCase() === mail) { r = i; break; }
    }
    if (r < 0) throw new Error('ไม่พบผู้ใช้นี้');
    var old = String(T.vals[r][T.h['รูป']] || '');
    var ext = m[1].indexOf('png') > -1 ? 'png' : m[1].indexOf('webp') > -1 ? 'webp' : 'jpg';
    var file = userPhotoFolder_().createFile(Utilities.newBlob(Utilities.base64Decode(m[2]), m[1],
      'user-' + mail.replace(/[^\w.@-]/g, '_') + '-' + Date.now() + '.' + ext));
    T.sh.getRange(r + 1, T.h['รูป'] + 1).setValue(file.getUrl());
    var oldId = driveId_(old);                        // รูปเก่าที่ระบบสร้างเอง ย้ายลงถังขยะ (กู้คืนได้ 30 วัน) — ลิงก์ที่คนอื่นวางไว้ไม่แตะ
    if (oldId) { try { var of = DriveApp.getFileById(oldId); if (of.getName().indexOf('user-') === 0) of.setTrashed(true); } catch (e) { /* ลบไม่ได้ก็ปล่อย */ } }
    SpreadsheetApp.flush();
    writeAudit_('เปลี่ยนรูปโปรไฟล์', '', [{ field: mail + ' · รูป', oldValue: old, newValue: file.getUrl() }], u.name || mine);
    return { ok: true, name: String(T.vals[r][T.h['ชื่อ-นามสกุล']] || '').trim() };
  } finally {
    lock.releaseLock();
  }
}

/** { photos: { "ชื่อ-นามสกุล": "data:image/..." } } — เฉพาะบัญชีที่ใช้งานอยู่
    ตั้งใจไม่ประกาศ "อ่านอย่างเดียว" (ไม่ใส่ true) → บัญชี TV ถูกปฏิเสธเป็นค่าเริ่มต้น รูปคนไม่ขึ้นทีวี (บัญชี DCC ดูอย่างเดียวจึงไม่เห็นรูปด้วย) */
function apiUserPhotos(token) {
  requireAuth_(token);
  var cache = null;
  try { cache = CacheService.getScriptCache(); } catch (e) {}
  var out = {};
  readSheet_(SHEET_USERS).forEach(function (r) {
    var name = String(r['ชื่อ-นามสกุล'] || '').trim(), fid = driveId_(r['รูป']);
    if (!name || !fid || !isActive_(r['ใช้งาน'])) return;
    var key = 'uph_' + fid, uri = cache ? cache.get(key) : null;   // รหัสไฟล์เปลี่ยนทุกครั้งที่เปลี่ยนรูป จึงไม่ต้องมีวันหมดอายุสั้น
    if (!uri) {
      try {
        var blob = DriveApp.getFileById(fid).getBlob(), type = blob.getContentType(), bytes = blob.getBytes();
        if (!/^image\/(png|jpe?g|webp)$/.test(type) || bytes.length > USER_PHOTO_MAX) return;
        uri = 'data:' + type + ';base64,' + Utilities.base64Encode(bytes);
        if (cache && uri.length < 90000) { try { cache.put(key, uri, 21600); } catch (e) {} }
      } catch (e) { return; }                         // ไฟล์หาย/เปิดไม่ได้ = ข้าม ใช้อักษรย่อแทน
    }
    out[name] = uri;
  });
  return { photos: out };
}

/** token พกตัวตนไปด้วย เพื่อให้ Audit รู้ว่าใครเป็นคนแก้ */
/* ⚠️ ต้องระบุ Charset.UTF_8 เสมอ
   Utilities.base64EncodeWebSafe(string) แบบไม่ใส่ charset ใช้ชุดอักขระเริ่มต้น
   ซึ่งแปลงตัวอักษรไทยทุกตัวเป็น "?" ชื่อ "ช่างตั้ม" จึงกลายเป็น "??????" ตั้งแต่ตอนออก token

   เจอเพราะเอกสาร FM-MT-06 ขึ้นว่า "โดย ??????" ทั้งที่ชื่อไทยที่อื่นในใบเดียวกันปกติหมด
   (ที่อื่นอ่านจากชีตตรง ๆ ไม่ได้ผ่าน token)

   ผลกระทบจริงหนักกว่าเอกสาร — ชื่อผู้แก้ในชีต Audit มาจาก token ตัวนี้
   แปลว่าประวัติการแก้ไขทั้งหมดที่ผ่านมาบันทึกชื่อคนไทยไว้เป็น ?????? ซึ่งเป็นสิ่งที่ ISO ต้องการที่สุด

   ขาถอดรหัสไม่ต้องแก้ — newBlob().getDataAsString() ใช้ UTF-8 อยู่แล้ว
   token เก่าที่ค้างในเครื่องยังใช้ได้ต่อ แค่ชื่อยังเป็น ?????? จนกว่าจะล็อกอินใหม่ */
var TV_TTL_SEC = 30 * 24 * 3600;   // เฉพาะบทบาท TV — อ่านอย่างเดียว และ verify_/requireAuth_ เช็คสถานะบัญชีสดทุกครั้ง
function signUser_(user, ttlSeconds, fp) {
  var payload = { e: user.email, n: user.name, r: user.role, x: Date.now() + (ttlSeconds || 8 * 3600) * 1000 };
  if (fp) payload.s = fp;                     // ลายนิ้วมือของ salt PIN ตอนออก token — เปลี่ยน/รีเซ็ต PIN แล้ว token ที่ค้างไว้ต้องตก (requireAuth_/verify_)
  var body = Utilities.base64EncodeWebSafe(JSON.stringify(payload), Utilities.Charset.UTF_8);
  return body + '.' + hmac_(body);
}

function userFromToken_(token) {
  var parts = String(token || '').split('.');
  if (parts.length !== 2) return null;
  if (!safeEqual_(parts[1], hmac_(parts[0]))) return null;
  var d;
  try {
    d = JSON.parse(Utilities.newBlob(Utilities.base64DecodeWebSafe(parts[0])).getDataAsString());
  } catch (e) { return null; }
  if (!d || Number(d.x) < Date.now()) return null;
  return { email: d.e || '', name: d.n || '', role: String(d.r || 'TECH').toUpperCase(), fp: String(d.s || '') };
}

/** ลายนิ้วมือของ salt PIN (10 ตัวแรกของแฮช) — ไม่ใช่ salt จริง ย้อนกลับไม่ได้ ส่งเข้าแคช/token ได้ · ยังไม่ตั้ง PIN = ว่าง */
function pinFp_(salt) { return salt ? sha256_('fp:' + String(salt)).slice(0, 10) : ''; }

var KEEP_MAX_DAYS = 90, KEEP_DEFAULT_DAYS = 14;
/** วันที่ให้ค้างล็อกอินได้ตามชีตตั้งค่า (0 = ปิดฟีเจอร์) — ค่าเพี้ยนใช้ค่าเริ่มต้น เกิน 90 ตัดเหลือ 90 */
function keepDays_() {
  var n = Number(cfg_('วันค้างล็อกอิน', KEEP_DEFAULT_DAYS));
  if (isNaN(n) || n < 0) return KEEP_DEFAULT_DAYS;
  return Math.min(Math.floor(n), KEEP_MAX_DAYS);
}

/** คำตอบของ apiLogin: อายุ token = TV 30 วัน · ติ๊กค้างล็อกอิน (และฟีเจอร์เปิดอยู่) = N วัน · ปกติ 8 ชม. */
function loginOut_(user, keep, fp, firstTime) {
  var days = keep === true && user.role !== 'TV' ? keepDays_() : 0, kept = days > 0;
  var ttl = user.role === 'TV' ? TV_TTL_SEC : kept ? days * 86400 : 0;
  if (kept) writeAudit_('เข้าสู่ระบบแบบค้างไว้ ' + days + ' วัน', '', [], user.name);
  var out = { token: signUser_(user, ttl, fp), user: user, expiresInHours: ttl ? ttl / 3600 : 8 };
  if (firstTime) out.firstTime = true;
  if (kept) out.kept = true;
  return out;
}

function apiLogin(email, pin, keep) {
  email = String(email || '').trim().toLowerCase();
  pin = String(pin || '').trim();
  if (!email || !pin) throw new Error('กรอกอีเมลและรหัส PIN');
  if (!/^\d{4,8}$/.test(pin)) throw new Error('PIN ต้องเป็นตัวเลข 4–8 หลัก');

  var sh = sheet_(SHEET_USERS);
  var rows = sh.getDataRange().getValues();

  for (var i = 1; i < rows.length; i++) {
    if (String(rows[i][US.EMAIL]).trim().toLowerCase() !== email) continue;
    /* เดิมเทียบ === false อย่างเดียว คนที่พิมพ์ "ไม่" ลงช่องใช้งานจึงยังล็อกอินได้
       ทั้งที่หัวหน้าคิดว่าปิดไปแล้ว — ใช้ตัวเดียวกับที่หน้าอื่นใช้ */
    if (!isActive_(rows[i][US.ACTIVE])) throw new Error('บัญชีนี้ถูกปิดใช้งาน');

    var lockedUntil = rows[i][US.LOCKED] instanceof Date ? rows[i][US.LOCKED].getTime() : 0;
    if (lockedUntil > Date.now()) {
      throw new Error('ถูกล็อกอีก ' + Math.ceil((lockedUntil - Date.now()) / 60000) + ' นาที');
    }

    var stored = String(rows[i][US.PIN] || '');
    var salt = String(rows[i][US.SALT] || '');
    var user = {
      email: email,
      name: String(rows[i][US.NAME] || email),
      role: roleOf_(rows[i][US.ROLE]),
      station: String(rows[i][US.STATION] || '').trim()
    };

    // ยังไม่เคยตั้ง PIN → ครั้งนี้คือการตั้ง
    if (!stored) {
      /* บังคับเฉพาะตอนตั้งใหม่ — คนที่ใช้ PIN 4 หลักอยู่เดิมยังเข้าได้เหมือนเดิม
         ไล่ให้ทุกคนเปลี่ยพร้อมกัน = ช่างเข้าระบบไม่ได้ทั้งกะ ซึ่งแย่กว่า PIN สั้น */
      var weak = pinTooWeak_(pin);
      if (weak) throw new Error(weak);
      var newSalt = randomHex_(8);
      sh.getRange(i + 1, US.PIN + 1, 1, 2).setValues([[hashPin_(pin, newSalt), newSalt]]);
      sh.getRange(i + 1, US.FAILED + 1, 1, 2).setValues([[0, '']]);
      writeAudit_('ตั้ง PIN ครั้งแรก', '', [], user.name);
      return loginOut_(user, keep, pinFp_(newSalt), true);
    }

    if (!safeEqual_(hashPin_(pin, salt), stored)) {
      var failed = (Number(rows[i][US.FAILED]) || 0) + 1;
      var until = failed >= MAX_FAILURES ? new Date(Date.now() + LOCK_MINUTES * 60000) : '';
      sh.getRange(i + 1, US.FAILED + 1, 1, 2).setValues([[failed, until]]);
      Utilities.sleep(700);                   // หน่วงกันเดารัว ๆ
      throw new Error(until
        ? 'ใส่ PIN ผิดหลายครั้ง — ล็อก ' + LOCK_MINUTES + ' นาที'
        : 'PIN ไม่ถูกต้อง เหลืออีก ' + (MAX_FAILURES - failed) + ' ครั้ง');
    }

    sh.getRange(i + 1, US.FAILED + 1, 1, 2).setValues([[0, '']]);
    return loginOut_(user, keep, pinFp_(salt), false);
  }

  Utilities.sleep(700);
  throw new Error('ไม่พบอีเมลนี้ในระบบ — แจ้งหัวหน้าให้เพิ่มบัญชีในชีต Users');
}

/** คำอธิบายว่าทำไม PIN นี้ใช้ไม่ได้ — คืน '' แปลว่าใช้ได้

    เลข 4 หลักมีแค่ 10,000 แบบ ถ้าชีต Users หลุดออกไป เดาหมดในไม่กี่วินาที
    การล็อกหลังใส่ผิดหลายครั้งช่วยอะไรไม่ได้ เพราะคนเดาไม่ได้เดาผ่านหน้าเว็บ */
function pinTooWeak_(pin) {
  if (!/^\d{6,8}$/.test(pin)) return 'PIN ต้องเป็นตัวเลข 6–8 หลัก';
  if (/^(\d)\1*$/.test(pin)) return 'PIN ห้ามเป็นเลขซ้ำกันทั้งหมด';
  /* เรียงขึ้นหรือเรียงลง เช่น 123456 / 987654 — สองแบบนี้อยู่ต้นๆ ของทุกรายการเดา */
  var up = 1, down = 1;
  for (var i = 1; i < pin.length; i++) {
    var d = pin.charCodeAt(i) - pin.charCodeAt(i - 1);
    if (d !== 1) up = 0;
    if (d !== -1) down = 0;
  }
  if (up || down) return 'PIN ห้ามเป็นเลขเรียงติดกัน';
  return '';
}

/** ฟังก์ชันระดับบนที่ชื่อไม่ลงท้าย _ หน้าเว็บเรียกผ่าน google.script.run ได้เลยโดยไม่ต้องมี token
    งานของเจ้าของระบบ (ล้าง PIN, setup, ลบแผน PM ...) จึงต้องเช็คว่ารันจาก editor จริง
    ผู้เข้าเว็บแบบไม่ล็อกอินได้อีเมลว่าง → ไม่ตรงกับเจ้าของ → ถูกปฏิเสธ
    (ฟังก์ชันที่ trigger เรียก ห้ามใส่ — trigger ไม่มีผู้ใช้ปัจจุบัน) */
function ownerOnly_() {
  if (typeof Session === 'undefined' || !Session.getActiveUser || !Session.getEffectiveUser) return;
  var me = Session.getActiveUser().getEmail();
  if (!me || me !== Session.getEffectiveUser().getEmail()) {
    throw new Error('คำสั่งนี้รันได้เฉพาะเจ้าของสคริปต์จาก Apps Script editor');
  }
}

/** ทางออกฉุกเฉิน: รันจาก Apps Script editor เพื่อล้าง PIN ให้ตั้งใหม่ */
function resetPin(email) {
  ownerOnly_();
  var sh = sheet_(SHEET_USERS);
  var rows = sh.getDataRange().getValues();
  for (var i = 1; i < rows.length; i++) {
    if (String(rows[i][US.EMAIL]).trim().toLowerCase() === String(email).trim().toLowerCase()) {
      sh.getRange(i + 1, US.PIN + 1, 1, 4).setValues([['', '', 0, '']]);
      clearCache();                                // ตัด token ที่ค้างไว้ของคนนี้ทันที (ไม่รอแคชรายชื่อหมดอายุ)
      Logger.log('ล้าง PIN ของ ' + email + ' แล้ว — เข้าครั้งหน้าจะเป็นการตั้ง PIN ใหม่ และทุกเครื่องที่ค้างล็อกอินไว้จะหลุด');
      return 'ล้าง PIN แล้ว';
    }
  }
  Logger.log('ไม่พบอีเมล ' + email + ' ในชีต Users');
  return 'ไม่พบอีเมล';
}

/** แม่แบบฟอร์ม KPI Report (base64 ของ .xlsx — ข้อมูลอยู่ใน KpiTemplate.gs) ให้หน้าเว็บเติมตัวเลขแล้วส่งออก · หัวหน้างานขึ้นไป · TV เรียกไม่ได้ (ไม่ใส่ readOnlyOk) */
function apiKpiTemplate(token) {
  requireAuth_(token, 'LEAD');
  if (typeof KPI_TPL_B64 === 'undefined' || !KPI_TPL_B64) throw new Error('ยังไม่ได้ติดตั้งแม่แบบ KPI Report (gas/KpiTemplate.gs)');
  return { b64: KPI_TPL_B64 };
}

/** ให้หน้าเว็บเช็คได้ว่า token ยังไม่หมดอายุ */
function apiCheckToken(token) {
  var u = verify_(token) ? userFromToken_(token) : null;
  return u ? { valid: true, user: u } : { valid: false };
}

/* ─────────── PM รายเดือน (ตัวเลขสำหรับ KPI) ─────────── */

function apiGetPM() {
  var out = {};
  readSheet_(SHEET_PM).forEach(function (r) {
    if (!r['ปี'] || !r['เดือน']) return;
    out[r['ปี'] + '-' + ('0' + r['เดือน']).slice(-2)] = {
      workHours: Number(r['ชั่วโมงทำงาน']) || 0,
      pmPlan: Number(r['แผน PM']) || 0,
      pmDone: Number(r['PM เสร็จ']) || 0
    };
  });
  return out;
}

/* จำนวนงาน PM ตามแผนและที่ทำเสร็จ แยกรายเดือน — คีย์รูปเดียวกับ apiGetPM
   จะได้รวมทั้งปีด้วยวิธีเดียวกันที่หน้าจอ ไม่ต้องเขียนตัวรวมสองแบบ

   มีไว้เพราะการ์ด "% การทำ PM" เคยอ่านจากตัวเลขที่คนพิมพ์เองในชีตตั้งค่า
   ซึ่งเป็นตัวเลขชุดเดียวกับที่ตารางแผน PM รู้อยู่แล้ว ของจริงไม่มีใครมานั่งกรอกซ้ำ
   การ์ดจึงขึ้นว่า "ยังไม่มีข้อมูล" ตลอด ทั้งที่แผนทั้งเดือนกางไว้ครบแล้ว

   ไม่นับรายการที่ยกเลิก — มันไม่ใช่แผนที่ต้องทำ จะไปโผล่ทั้งตัวตั้งและตัวหารไม่ได้
   (กฎเดียวกับ summary.total ของ apiPmCalendar ซึ่งนับเฉพาะ active)

   ไม่บังคับล็อกอิน ระดับเดียวกับ apiGetPM ที่คืนตัวเลขชุดเดียวกันนี้อยู่แล้ว
   เป็นยอดรวมรายเดือน ไม่มีชื่อเครื่อง ชื่อคน หรือรายละเอียดงานติดไปด้วย */
function apiPmCounts() {
  var pack = pmRows_(), i = pmIdx_(pack.head), out = {};
  pack.rows.forEach(function (r) {
    var o = pmObj_(r, i);
    if (!o.planned || o.status === PM_SKIP) return;
    var key = String(o.planned).slice(0, 7);
    var c = out[key] || (out[key] = { pmPlan: 0, pmDone: 0 });
    c.pmPlan++;
    if (o.status === PM_DONE) c.pmDone++;
  });
  return out;
}

function apiSetPM(token, year, month, data) {
  var actor = requireAuth_(token, 'LEAD');
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var sh = sheet_(SHEET_PM);
    var rows = sh.getLastRow() > 1 ? sh.getRange(2, 1, sh.getLastRow() - 1, 2).getValues() : [];
    var mm = ('0' + month).slice(-2);
    var target = -1;
    for (var i = 0; i < rows.length; i++) {
      if (String(rows[i][0]) === String(year) && ('0' + rows[i][1]).slice(-2) === mm) { target = i + 2; break; }
    }
    var values = [Number(year), Number(month), Number(data.workHours) || 0,
                  Number(data.pmPlan) || 0, Number(data.pmDone) || 0];
    if (target === -1) sh.appendRow(values); else sh.getRange(target, 1, 1, 5).setValues([values]);
    SpreadsheetApp.flush();
    writeAudit_('บันทึก PM รายเดือน', year + '-' + mm, [], actor.name);
    return { ok: true };
  } finally {
    lock.releaseLock();
  }
}

/* ═══════════ หมายเหตุของ KPI ที่ไม่บรรลุเป้าหมาย (รายเดือน) ═══════════
   ฟอร์ม KPI Report ของ DCC ต้องมี 3 หัวข้อต่อชีต: 1) Cause (สาเหตุ) · 2) Corrective Action (การแก้ไข) · 3) Preventive Action (การป้องกัน)
   เดิมระบบเว้นว่างไว้ ทุกเดือนที่ส่งออกต้องไปพิมพ์ใหม่ในไฟล์ — เก็บในระบบแทน แล้วตอน Export ลงช่องให้เอง
   1 แถว = 1 เดือน × 1 KPI (breakdown/open/pm/repeat = 4 ชีตของฟอร์ม) × 3 หัวข้อ · ครบสามช่องว่าง = ลบแถว
   อ่านได้ทุกคนที่ล็อกอิน (DCC ดูได้ ไม่ใช่ TV) · เขียนได้หัวหน้างานขึ้นไป
   ผู้บันทึกมาจากบัญชีที่ล็อกอิน (ฝั่ง server) ไม่ใช่ค่าที่หน้าเว็บส่งมา
   คอลัมน์ "การแก้ไข/การป้องกัน" เพิ่มทีหลัง จึงอยู่ต่อท้ายสุด (ห้ามขยับคอลัมน์เดิม) */
var SHEET_KPINOTE = 'สาเหตุ KPI';
var KPINOTE_HEAD  = ['ปี', 'เดือน', 'KPI', 'สาเหตุ', 'ผู้บันทึก', 'เวลา', 'การแก้ไข', 'การป้องกัน'];
var KPINOTE_KEYS  = ['breakdown', 'open', 'pm', 'repeat'];
var KPINOTE_FIELDS = [['cause', 'สาเหตุ'], ['fix', 'การแก้ไข'], ['prevent', 'การป้องกัน']];   // [ชื่อที่ส่งกับหน้าเว็บ, ชื่อคอลัมน์]
var KPINOTE_MAX   = 400;

/** { 'MM': { kpi: { cause, fix, prevent, by, at } } } ของปีที่ขอ */
function apiKpiNotes(token, year) {
  requireAuth_(token, undefined, true);
  var y = Number(year), out = {};
  partsRead_(SHEET_KPINOTE).forEach(function (r) {
    var k = String(r['KPI'] || '').trim();
    if (Number(r['ปี']) !== y || KPINOTE_KEYS.indexOf(k) < 0) return;
    var mm = ('0' + Number(r['เดือน'])).slice(-2);
    var o = { by: String(r['ผู้บันทึก'] || ''), at: String(r['เวลา'] || '') };
    KPINOTE_FIELDS.forEach(function (f) { o[f[0]] = String(r[f[1]] || ''); });   // ชีตเก่าที่ยังไม่มีคอลัมน์ใหม่ = ว่าง
    (out[mm] || (out[mm] = {}))[k] = o;
  });
  return out;
}

/** note = { cause, fix, prevent } — ส่งครบสามช่องทุกครั้ง (ช่องที่ไม่ส่ง = ว่าง) · คืน note ที่ทำความสะอาดแล้วให้หน้าเว็บใช้แทนค่าที่พิมพ์ */
function apiKpiNoteSet(token, year, month, key, note) {
  var u = requireAuth_(token, 'LEAD');
  var y = Number(year), m = Number(month), k = String(key || '');
  if (!(y >= 2000 && y <= 2200 && y === Math.floor(y)) || !(m >= 1 && m <= 12 && m === Math.floor(m))) throw new Error('ปีหรือเดือนไม่ถูกต้อง');
  if (KPINOTE_KEYS.indexOf(k) < 0) throw new Error('ไม่รู้จัก KPI นี้');
  note = note || {};
  var clean = {}, empty = true;
  KPINOTE_FIELDS.forEach(function (f) {
    var s = String(note[f[0]] == null ? '' : note[f[0]]).replace(/\s+/g, ' ').trim();
    if (s.length > KPINOTE_MAX) throw new Error(f[1] + 'ยาวเกิน ' + KPINOTE_MAX + ' ตัวอักษร — ช่องในฟอร์มมีไม่กี่บรรทัด สรุปให้สั้นลง');
    if (s) empty = false;
    clean[f[0]] = s;
  });
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    partSheet_(SHEET_KPINOTE, KPINOTE_HEAD);          // ระบบเก่าที่ยังไม่รัน upgradeSheet() ก็ใช้ได้ทันที (เติมคอลัมน์ใหม่ให้เอง)
    var sh = sheet_(SHEET_KPINOTE), n = sh.getLastRow() - 1;
    var keys = n > 0 ? sh.getRange(2, 1, n, 3).getValues() : [], at = -1;
    for (var i = 0; i < keys.length; i++) {
      if (Number(keys[i][0]) === y && Number(keys[i][1]) === m && String(keys[i][2]).trim() === k) { at = i + 2; break; }
    }
    var mm = ('0' + m).slice(-2);
    var old = at > 0 ? sh.getRange(at, 1, 1, KPINOTE_HEAD.length).getValues()[0] : [];
    var before = { cause: String(old[3] || ''), fix: String(old[6] || ''), prevent: String(old[7] || '') };
    if (empty) {
      if (at > 0) sh.deleteRow(at);
    } else {
      var vals = [String(y), mm, k, deFormula_(clean.cause), deFormula_(String(u.name || u.email || '')), new Date().toISOString(), deFormula_(clean.fix), deFormula_(clean.prevent)];
      if (at > 0) sh.getRange(at, 1, 1, vals.length).setValues([vals]); else sh.appendRow(vals);
    }
    SpreadsheetApp.flush();
    var diffs = KPINOTE_FIELDS.filter(function (f) { return before[f[0]] !== clean[f[0]]; })
      .map(function (f) { return { field: f[1], oldValue: before[f[0]], newValue: clean[f[0]] }; });
    if (diffs.length) writeAudit_('หมายเหตุ KPI ' + k, y + '-' + mm, diffs, u.name);
    return { ok: true, note: clean };
  } finally {
    lock.releaseLock();
  }
}

/* ─────────── แผน PM อัตโนมัติ ─────────── */

/* ═══════════ งาน PM ไม่ใช่ใบแจ้งซ่อม ═══════════
   เดิม generatePMTickets() ออก "ใบแจ้งซ่อม" ลง Sheet1 ให้ทุกงาน PM ที่ถึงรอบ
   ซึ่งผิดตั้งแต่แนวคิด แล้วสร้างปัญหาต่อเนื่องสี่ข้อ

   1. สถิติเพี้ยน — งาน PM ที่วางแผนไว้ถูกนับรวมกับ "ของพัง"
      MTTR · Pareto · อัตราซ่อมซ้ำ · Heatmap ล้วนคิดจากใบแจ้งซ่อม
      ยิ่งทำ PM ขยันเท่าไหร่ ตัวเลขยิ่งดูเหมือนเครื่องเสียบ่อยขึ้นเท่านั้น

   2. เอกสารผิดประเภท — งาน PM ได้ FM-MT-04 ซึ่งเป็นช่องเขียนบรรยายว่าซ่อมอะไร
      ทั้งที่ต้องการ FM-MT-05 ที่เป็นรายการติ๊กตามหัวข้อตรวจ

   3. ขั้นตอนไม่สมเหตุผล — ใบแจ้งซ่อมต้องผ่าน "ฝ่ายผลิตตรวจรับ"
      แต่งาน PM ฝ่ายผลิตไม่ได้เป็นคนร้องขอ จะให้เขาตรวจรับอะไร

   4. แผนโกหก — ของเดิมเลื่อน "ทำครั้งล่าสุด" ตอน *ออกใบ* ไม่ใช่ตอน *ทำเสร็จ*
      ออกใบแล้วไม่มีใครทำ รอบถัดไปก็ยังถูกเลื่อนไปอีก 90 วันอยู่ดี
      ตอนนี้มีแต่ touchPlanLastDone_() ที่เขียนช่องนี้ และมันถูกเรียกตอนกดเสร็จเท่านั้น

   ตาราง PM ทำหน้าที่นี้อยู่แล้วและทำได้ดีกว่าทุกข้อ — มีสถานะรายครั้ง เลื่อนแผนพร้อมรายการชดเชย
   และคิด Compliance ได้จริง งานรายวันจึงเหลือแค่ "ต่อตารางไม่ให้หมด" ไม่ใช่ออกใบ

   ── ทิศทางเดียวที่ยังเชื่อมกันอยู่ ──
   ทำ PM แล้ว *เจอของเสีย* → เปิดใบแจ้งซ่อม  ซึ่งถูกต้องและต้องมี
   แต่ต้องเป็นคนกดเอง ไม่ใช่ระบบออกให้ทุกใบ ดู apiPmMakeTicket() */

/**
 * ลบรายการ PM ที่ "ยังไม่ได้ทำ" ของงานหนึ่งออกจากตาราง — รันจาก Apps Script editor
 * ใช้เก็บกวาดงานรอบสั้นที่เคยกางลงปฏิทินไปแล้วหลายร้อยแถว
 * แถวที่ทำไปแล้ว เลื่อนไปแล้ว หรือผูกใบแจ้งซ่อมไว้ จะไม่ถูกแตะ เพราะเป็นประวัติที่ต้องเก็บ
 *
 * @param {string} machine ชื่อเครื่องจักรตามทะเบียน
 * @param {string} task    ชื่องาน PM ให้ตรงกับในชีตแผน
 */
function removePlannedPm(machine, task) {
  ownerOnly_();
  var pack = pmRows_(), i = pmIdx_(pack.head);
  var mc = canonical_(machine), tk = String(task || '').trim();
  if (!mc || !tk) return 'ต้องระบุชื่อเครื่องจักรและชื่องาน PM';

  var rows = [];
  pack.rows.forEach(function (r, n) {
    var o = pmObj_(r, i);
    if (o.machine !== mc || o.task !== tk) return;
    if (o.status !== PM_PLANNED || o.actual || o.ticketId) return;   // มีประวัติแล้ว อย่าลบ
    rows.push(n + 2);
  });
  if (!rows.length) return 'ไม่พบรายการที่ลบได้ของ ' + mc + ' · ' + tk;

  // ลบจากล่างขึ้นบน ไม่งั้นเลขแถวเลื่อนระหว่างลบ
  rows.reverse().forEach(function (n) { pack.sheet.deleteRow(n); });
  SpreadsheetApp.flush();
  clearCache();
  writeAudit_('ลบรายการ PM ที่ยังไม่ได้ทำ', mc + ' · ' + tk + ' จำนวน ' + rows.length, [], 'ผู้ดูแลระบบ');
  var msg = 'ลบ ' + rows.length + ' รายการของ ' + mc + ' · ' + tk + ' (เฉพาะที่ยังไม่ได้ทำ)';
  Logger.log(msg);
  return msg;
}

/** ต่อตาราง PM ให้ยาวล่วงหน้าเสมอ — งานรายวันแทนตัวออกใบเดิม */
function extendPmSchedule() {
  var r = pmBuildSchedule_(12);
  var msg = 'ต่อตาราง PM ล่วงหน้า 12 เดือน — เพิ่ม ' + r.created + ' ครั้ง';
  if (r.skipped.length) msg += '\nข้าม ' + r.skipped.length + ' แผน:\n  ' + r.skipped.join('\n  ');
  Logger.log(msg);
  return msg;
}

/**
 * เปิดใบแจ้งซ่อมจากงาน PM — ใช้เมื่อตรวจแล้วเจอของที่ต้องซ่อมจริง
 * ผูกเลขใบกลับเข้าแถว PM เพื่อให้ตามรอยได้ว่าใบนี้มาจากการตรวจรอบไหน
 */
function apiPmMakeTicket(token, id, payload) {
  var user = requireAuth_(token);
  payload = payload || {};
  var detail = String(payload.description || '').trim();
  if (!detail) throw new Error('ต้องระบุสิ่งที่พบจากการตรวจ');

  var pack = pmRows_(), i = pmIdx_(pack.head);
  var row = pmFindRow_(pack, i, id);
  var o = pmObj_(pack.rows[row - 2], i);
  if (o.ticketId) throw new Error('งาน PM นี้เปิดใบแจ้งซ่อม ' + o.ticketId + ' ไว้แล้ว');

  var res = apiCreateTicket({
    department: 'ฝ่ายซ่อมบำรุง',
    reporter: user.name,
    /* ไม่ใช้ลักษณะงาน "PM เครื่องจักร" โดยตั้งใจ — ใบนี้คือของที่พังจริงและต้องถูกนับ
       ในสถิติเหมือนงานเสียอื่น ๆ ที่มาจาก PM คือ "ที่มา" ไม่ใช่ "ประเภทงาน" */
    work_type: o.machine ? 'เครื่องจักร' : 'งานโครงสร้างอาคารและสถานที่',
    machine_name: o.machine,
    machine_down: MACHINE_DOWN_NO,    // เจอตอนตรวจ PM — เครื่องยังไม่ได้หยุดเพราะเรื่องนี้
    description: detail,
    cause: 'พบจากการตรวจ PM: ' + o.task,
    action_needed: 'ต้องการเรียกช่างซ่อมบำรุง',
    priority: PRIORITIES.filter(function (x) { return x.key === payload.priority; }).length
      ? payload.priority : PRIORITY_DEFAULT,
    assignee: o.owner || '',
    source: 'พบจากการตรวจ PM'
  });

  pack.sheet.getRange(row, i['เลขที่ใบแจ้งซ่อม'] + 1).setValue(res.ticket_id);
  SpreadsheetApp.flush();
  writeAudit_('เปิดใบแจ้งซ่อมจากงาน PM', id + ' → ' + res.ticket_id, [], user.name);
  return { ok: true, ticket_id: res.ticket_id };
}

function apiGetPMPlan(token) {
  requireAuth_(token, undefined, true);
  var today = new Date();
  return readSheet_(SHEET_PMPLAN)
    .filter(function (r) { return r['เครื่องจักร'] && isActive_(r['ใช้งาน']); })
    .map(function (r) {
      var cycle = Number(r['รอบ (วัน)']) || 0;
      var last = toDate_(r['ทำครั้งล่าสุด']);
      var due = last && cycle ? new Date(last.getTime() + cycle * 864e5) : null;
      return {
        machine: canonical_(r['เครื่องจักร']), task: String(r['งาน PM']), cycle: cycle,
        last: last ? last.toISOString() : '', due: due ? due.toISOString() : '',
        daysLeft: due ? Math.ceil((due - today) / 864e5) : 0,
        owner: String(r['ผู้รับผิดชอบ'] || ''),
        kind: String(r['ประเภทงาน'] || PM_KIND_DEFAULT),
        hours: Number(r['ชั่วโมงที่วางแผน']) || 0,
        checklist: String(r['หัวข้อตรวจ'] || '')
      };
    })
    .sort(function (a, b) { return a.daysLeft - b.daysLeft; });
}

/* ═══════════ ตาราง PM (ปฏิทิน) ═══════════
   ชีต "แผน PM" เดิมเก็บแค่ "รอบกี่วัน" กับ "ทำครั้งล่าสุด" ซึ่งพอสำหรับออกใบอัตโนมัติ
   แต่ทำปฏิทินไม่ได้ เพราะไม่มีวันที่ของแต่ละครั้งเก็บไว้จริง ๆ

   ชีตนี้จึงเก็บ "แต่ละครั้งที่ต้องทำ" เป็นแถวของตัวเอง — 1 แถว = PM 1 ครั้ง
   ได้ปฏิทิน ได้สถานะรายครั้ง และที่สำคัญคือคิด PM Compliance ได้จริง

   ── การเลื่อนแผน ──
   ไม่แก้วันที่ในแถวเดิม แต่ปิดแถวเดิมเป็น "เลื่อน" แล้วสร้างแถวชดเชยใหม่
   ถ้าแก้วันที่ทับไปเลย ประวัติการเลื่อนจะหายหมด แล้ว Compliance จะสวยเกินจริง 100% ตลอด
   ซึ่งเป็นตัวเลขที่ไม่มีใครเชื่อและใช้ตัดสินใจอะไรไม่ได้ */

var SHEET_PMCAL = 'ตาราง PM';
var PMCAL_HEAD = ['รหัส', 'เครื่องจักร', 'งาน PM', 'วันที่วางแผน', 'วันที่ทำจริง', 'สถานะ',
                  'ผู้รับผิดชอบ', 'เลขที่ใบแจ้งซ่อม', 'ชดเชยจากวันที่', 'เหตุผลที่เลื่อน', 'หมายเหตุ',
                  'ประเภทงาน', 'ชั่วโมงที่วางแผน',
                  // ── คำขอเลื่อนที่รอผู้จัดการอนุมัติ (ต่อท้ายเสมอ ตามกฎ "ห้ามขยับคอลัมน์เดิม") ──
                  'วันที่ขอเลื่อนไป', 'ผู้ขอเลื่อน', 'เวลาที่ขอเลื่อน', 'ผู้อนุมัติ', 'เวลาอนุมัติ',
                  'เหตุผลที่ไม่อนุมัติ',
                  // ── วันที่ตามแผนแม่บท: เขียนตอนล็อกปีแล้วไม่แก้อีก (ดู pmMasterBuild_) ──
                  'วันที่ตามแผนแม่บท',
                  // ความถี่ตามฟอร์ม FM-MT-02 (1 สัปดาห์ … 1 ปี) — เขียนพร้อมวันแม่บท ไม่แก้อีก
                  'ความถี่แผนแม่บท'];

/* ═══════════ งานที่วางแผนไว้ — ไม่ใช่แค่ PM ตามรอบ ═══════════
   ชีต "แผนงานซ่อมบำรุง" ใน Excel เดิมมีงานอีกชนิดที่ระบบมองไม่เห็นเลย — งานที่หัวหน้า
   วางเองว่าเดือนนี้จะทำอะไร (ล้าง Cooling Tower · Modify ชุดลำเลียง · ย้ายกล้องวงจรปิด)
   36 งานใน 2 เดือน กินเวลาทีมไป 370 ชั่วโมง

   ไม่สร้างชีตใหม่ให้มันโดยตั้งใจ — ตาราง PM รองรับได้เกือบครบอยู่แล้ว
   (1 แถว = งาน 1 ครั้ง มีวันวางแผน วันทำจริง สถานะ ผู้รับผิดชอบ เหตุผลที่เลื่อน)
   ขาดแค่ "นี่งานชนิดไหน" กับ "วางแผนไว้กี่ชั่วโมง" จึงเติมสองคอลัมน์แล้วจบ

   ชั่วโมงที่วางแผนคือตัวตั้งของ PMP (Planned Maintenance Percentage)
   ซึ่งตอบคำถามที่หัวหน้าซ่อมบำรุงโดนถามบ่อยที่สุด — ทีมวิ่งดับไฟกี่ % ทำงานที่วางไว้กี่ % */
var PM_KINDS = ['PM ตามรอบ', 'ปรับปรุง', 'ติดตั้งใหม่', 'งานอาคาร', 'อื่นๆ'];
var PM_KIND_DEFAULT = 'PM ตามรอบ';

var PM_PLANNED = 'วางแผนไว้';
var PM_DOING   = 'กำลังทำ';
var PM_DONE    = 'เสร็จแล้ว';
var PM_MOVED   = 'เลื่อน';
var PM_SKIP    = 'ยกเลิก';
/* "รออนุมัติเลื่อน" = มีคนยื่นคำขอ แต่แผนยังไม่ขยับ — ต้องรอผู้จัดการ (ADMIN) กดอนุมัติ
   ต่างจาก "เลื่อน" ที่คือแผนที่ย้ายจริงแล้ว จึงต้องเป็นคนละสถานะ ไม่ใช่ธงเสริมของ PM_PLANNED
   ไม่งั้นปฏิทิน/Compliance จะนับคำขอที่ยังไม่อนุมัติเป็นแผนที่ยังทำได้ตามปกติ */
var PM_PENDING = 'รออนุมัติเลื่อน';
var PM_STATUS  = [PM_PLANNED, PM_DOING, PM_DONE, PM_MOVED, PM_SKIP, PM_PENDING];
var PM_PENDING_MAX = 50;   // คิวที่ส่งให้ผู้จัดการดูต่อครั้ง — เกินนี้บอกจำนวนจริงไว้ ไม่ตัดหายเงียบ

function pmCalSheet_() {
  var ss = ss_();
  var sh = ss.getSheetByName(SHEET_PMCAL);
  if (!sh) {
    sh = ss.insertSheet(SHEET_PMCAL);
    sh.getRange(1, 1, 1, PMCAL_HEAD.length).setValues([PMCAL_HEAD])
      .setFontWeight('bold').setBackground('#e8fbf1');
    sh.setFrozenRows(1);
  }
  /* ชีตที่ติดตั้งมาก่อนมีระบบอนุมัติยังมี 13 คอลัมน์ — เติมหัวที่ขาดต่อท้ายให้เองตอนแตะครั้งแรก
     ไม่ต้องรอเจ้าของระบบไปรัน upgradeSheet() ก่อน ไม่งั้นคนกดเลื่อนจะเจอ error จาก getRange(row, 0)
     ซึ่งอ่านไม่รู้เรื่อง (การเติมหัวไม่ได้แตะข้อมูลเดิมแม้แถวเดียว) */
  if (sh.getLastColumn() < PMCAL_HEAD.length) addMissingCols_(SHEET_PMCAL, PMCAL_HEAD);
  return sh;
}

function pmRows_() {
  var sh = pmCalSheet_();
  if (sh.getLastRow() < 2) return { rows: [], head: PMCAL_HEAD, sheet: sh };
  var vals = sh.getDataRange().getValues();
  var head = vals.shift();
  return { rows: vals, head: head, sheet: sh };
}

function pmIdx_(head) {
  var o = {};
  PMCAL_HEAD.forEach(function (h) { o[h] = head.indexOf(h); });
  return o;
}

function pmObj_(r, i) {
  var planned = toDate_(r[i['วันที่วางแผน']]);
  var actual  = toDate_(r[i['วันที่ทำจริง']]);
  var reqAt   = toDate_(r[i['เวลาที่ขอเลื่อน']]);
  var appAt   = toDate_(r[i['เวลาอนุมัติ']]);
  return {
    id: String(r[i['รหัส']] || ''),
    machine: canonical_(r[i['เครื่องจักร']]),
    task: String(r[i['งาน PM']] || ''),
    planned: planned ? dayKey_(planned) : '',
    /* วันที่ทำจริงมีความหมายเฉพาะแถวที่ "เสร็จแล้ว" — แถวที่เคยกดเสร็จแล้วถูกย้อนสถานะ/ยกเลิก
       ยังมีวันที่เก่าค้างอยู่ในชีต ถ้าปล่อยผ่านจะโผล่ในไทม์ไลน์เป็น "ทำ PM เสร็จ" ทั้งที่แถวนั้นยกเลิกไปแล้ว */
    actual: actual && String(r[i['สถานะ']] || PM_PLANNED) === PM_DONE ? dayKey_(actual) : '',
    status: String(r[i['สถานะ']] || PM_PLANNED),
    owner: String(r[i['ผู้รับผิดชอบ']] || ''),
    ticketId: String(r[i['เลขที่ใบแจ้งซ่อม']] || ''),
    movedFrom: pmDay_(r[i['ชดเชยจากวันที่']]),
    reason: String(r[i['เหตุผลที่เลื่อน']] || ''),
    note: String(r[i['หมายเหตุ']] || ''),
    // สองช่องนี้เพิ่งมี แถวเก่าจึงว่าง — ให้ถือว่าเป็น PM ตามรอบไว้ก่อน ซึ่งเป็นของจริงของแถวเก่าทั้งหมด
    kind: String(r[i['ประเภทงาน']] || PM_KIND_DEFAULT),
    hours: Number(r[i['ชั่วโมงที่วางแผน']]) || 0,
    // ── คำขอเลื่อน (ว่าง = ไม่เคยมีคำขอ) ──
    reqDate: pmDay_(r[i['วันที่ขอเลื่อนไป']]),
    reqBy: String(r[i['ผู้ขอเลื่อน']] || ''),
    /* ใช้ thDate_ ตัวเดิมของระบบ (dd/MM/พ.ศ. HH:mm) — ไม่ต้องมีตัวจัดรูปแบบเพิ่มอีกตัว */
    reqAt: reqAt ? thDate_(reqAt) : '',
    approver: String(r[i['ผู้อนุมัติ']] || ''),
    approvedAt: appAt ? thDate_(appAt) : '',
    rejectReason: String(r[i['เหตุผลที่ไม่อนุมัติ']] || ''),
    // ว่าง = ไม่อยู่ในแผนแม่บท (แถวก่อนมีระบบ หรือเพิ่มหลังล็อกปี) ชีตเก่าที่ยังไม่มีคอลัมน์ index = -1 อ่านได้ undefined
    master: pmDay_(r[i['วันที่ตามแผนแม่บท']]),
    freq: String(r[i['ความถี่แผนแม่บท']] || '')
  };
}

/** วันที่ในชีต -> 'YYYY-MM-DD' หรือ '' (ช่องที่ยังไม่มีคอลัมน์ index = -1 อ่านได้ undefined) */
function pmDay_(v) {
  var d = toDate_(v);
  return d ? dayKey_(d) : '';
}


/** ออกตารางล่วงหน้าจากชีต "แผน PM" — ครั้งที่มีอยู่แล้วในวันเดียวกันจะถูกข้าม รันซ้ำได้ */
function apiPmBuildSchedule(token, months) {
  var user = requireAuth_(token, 'LEAD');
  var r = pmBuildSchedule_(months, user.name);
  return { ok: true, created: r.created, skipped: r.skipped,
           message: 'ออกตาราง PM เพิ่ม ' + r.created + ' ครั้ง (ล่วงหน้า ' +
                    Math.min(Math.max(Number(months) || 6, 1), 24) + ' เดือน)' +
                    (r.skipped.length ? ' · ข้าม ' + r.skipped.length + ' แผน' : '') };
}

/** แกนของการกางตาราง — แยกออกมาให้ทั้งปุ่มบนหน้าเว็บและงานรายวันใช้ร่วมกัน */
function pmBuildSchedule_(months, who) {
  months = Math.min(Math.max(Number(months) || 6, 1), 24);
  /* งานรอบ 1 วันกางลงปฏิทิน 12 เดือน = 365 แถวต่องานเดียว
     เจอจริงแล้ว — "Air compresser 100hp ทำความสะอาดฟิวเตอร์" รอบ 1 วัน
     ทำให้รายงานทั้งหน้ากลายเป็นบรรทัดเดียวกันซ้ำ ๆ และปฏิทินอ่านไม่ได้

     งานรายวันไม่ควรอยู่ในปฏิทิน PM ตั้งแต่แรก — มันคือ "เช็คชีตประจำวัน"
     ซึ่งระบบมีอยู่แล้วผ่าน Google Form และไม่ต้องมีแถวต่อครั้ง
     ปรับเกณฑ์ได้ที่ชีตตั้งค่าถ้าโรงงานอยากได้จริง ๆ */
  var minCycle = Number(cfg_('รอบต่ำสุดที่กางลงปฏิทิน', 7)) || 7;
  var skipped = [];

  var plan = readSheet_(SHEET_PMPLAN)
    .filter(function (r) { return r['เครื่องจักร'] && r['งาน PM'] && isActive_(r['ใช้งาน']); });
  if (!plan.length) return { created: 0, skipped: [] };

  var pack = pmRows_(), i = pmIdx_(pack.head);
  var seen = {}, maxSeq = 0, latest = {}, locked = pmLockedYears_(), covered = {};
  pack.rows.forEach(function (r) {
    var o = pmObj_(r, i);
    seen[o.machine + '|' + o.task + '|' + o.planned] = true;
    if (pmInLockedMaster_(o, locked)) covered[o.machine + '|' + String(o.task).trim()] = true;
    var sk = o.machine + '|' + String(o.task).trim();
    if (o.planned && (!latest[sk] || o.planned > latest[sk])) latest[sk] = o.planned;   // วันล่าสุดที่เคยวางแผนไว้ของแผนนี้
    var m = /^PM-(\d+)$/.exec(o.id);
    if (m) maxSeq = Math.max(maxSeq, Number(m[1]));
  });

  var today = new Date();
  today.setHours(0, 0, 0, 0);
  var limit = new Date(today.getTime());
  limit.setMonth(limit.getMonth() + months);

  var out = [];
  plan.forEach(function (r) {
    var label = String(r['เครื่องจักร']) + ' · ' + String(r['งาน PM']);

    var cycle = Number(r['รอบ (วัน)']) || 0;
    if (cycle <= 0) { skipped.push(label + ' — ยังไม่ได้ใส่รอบ (วัน)'); return; }
    if (cycle < minCycle) {
      skipped.push(label + ' — รอบ ' + cycle + ' วัน สั้นกว่า ' + minCycle +
                   ' วัน ควรใช้เช็คชีตประจำวันแทน');
      return;
    }

    var machine;
    try { machine = assertKnownMachine_(r['เครื่องจักร']); }
    catch (e) {
      /* เดิมข้ามไปเงียบ ๆ — วางแผนมา 50 แถวแล้วออกมา 32 ครั้ง ไม่มีทางรู้ว่าอีก 18 หายไปไหน */
      skipped.push(label + ' — ชื่อเครื่องไม่ตรงทะเบียน');
      return;
    }

    var task = String(r['งาน PM']);
    var owner = String(r['ผู้รับผิดชอบ'] || '');
    var kind = String(r['ประเภทงาน'] || PM_KIND_DEFAULT);
    var hours = Number(r['ชั่วโมงที่วางแผน']) || 0;
    /* จุดเริ่มนับต้องนิ่ง ไม่ขยับตามวันที่กดกาง — ของเดิมแผนที่ "ทำครั้งล่าสุด" ว่างหรือเก่ากว่ารอบ
       เริ่มนับจาก "วันนี้" ทุกครั้ง ทริกเกอร์รายวันเลยเปิดชุดรายสัปดาห์ใหม่ทุกเช้า (1,8,15 แล้ว 2,9,16 ...)
       ตัวกันซ้ำเทียบเฉพาะวันที่ตรงกันเป๊ะ จึงไม่เห็นว่าเป็นงานเดียวกันที่ซ้อนกัน
       ให้ต่อจากครั้งที่ใหม่สุดของแผนนี้ในปฏิทิน (หรือวันที่ทำล่าสุด ถ้าใหม่กว่า) */
    var last = toDate_(r['ทำครั้งล่าสุด']);
    var prev = latest[machine + '|' + task.trim()];
    var from = prev && (!last || new Date(prev) > last) ? new Date(prev) : last;
    var next = from ? new Date(from.getTime() + cycle * 864e5) : new Date(today.getTime());
    if (next < today) next = new Date(today.getTime());   // ค้างมานาน ให้เริ่มนับจากวันนี้ ไม่ใช่ถมย้อนหลังเป็นร้อยแถว

    while (next <= limit) {
      var key = machine + '|' + task + '|' + dayKey_(next);
      /* ปีที่ล็อกแผนแม่บทแล้ว งานที่อยู่ในแผนแม่บทมีครบทั้งปีอยู่แล้ว — เติมเองจะกลายเป็นครั้งซ้อนที่ไม่ตรงสัปดาห์แม่บท
         ส่วนงานที่เพิ่มกลางปี (ไม่อยู่ในแผนแม่บท) ยังกางได้ตามเดิม และจะแสดงเป็น "นอกแผนแม่บท" */
      if (!seen[key] && !(locked[dayKey_(next).slice(0, 4)] && covered[machine + '|' + task.trim()])) {
        seen[key] = true;
        /* สร้างแถวจากหัวตารางจริง ไม่เขียน array ตรง ๆ อีกต่อไป
           ของเดิมฮาร์ดโค้ดได้ 13 ช่อง ซึ่งพอเพิ่มคอลัมน์อนุมัติเลื่อนแล้ว
           setValues จะทั้งสั้นกว่าช่วงที่ระบุ (Apps Script โยน error) หรือเขียนผิดช่องเงียบ ๆ */
        var row = [];
        PMCAL_HEAD.forEach(function () { row.push(''); });
        row[i['รหัส']] = 'PM-' + (++maxSeq);
        row[i['เครื่องจักร']] = machine;
        row[i['งาน PM']] = task;
        row[i['วันที่วางแผน']] = new Date(next.getTime());
        row[i['สถานะ']] = PM_PLANNED;
        row[i['ผู้รับผิดชอบ']] = owner;
        if (i['ประเภทงาน'] > -1) row[i['ประเภทงาน']] = kind;
        if (i['ชั่วโมงที่วางแผน'] > -1) row[i['ชั่วโมงที่วางแผน']] = hours;
        out.push(row);
      }
      next = new Date(next.getTime() + cycle * 864e5);
    }
  });

  if (out.length) {
    /* ต้องถือล็อกตอนเขียน — ของเดิมไม่ถือเลยสักทางในสามทางที่เรียก (ทริกเกอร์รายวัน ·
       ปุ่มออกตารางล่วงหน้า · ปุ่มล้างแล้วกางใหม่) สองคนกดพร้อมกันจะอ่าน getLastRow()
       ได้เลขเดียวกันแล้วเขียนทับบล็อกของกันและกัน ได้รหัส PM- ซ้ำและครั้งที่หายไปเงียบ ๆ
       "กางตารางเป็น idempotent" จริงเฉพาะตอนรันทีละคน ไม่ใช่ตอนรันพร้อมกัน

       อ่านใหม่ในล็อกด้วย ไม่ใช้ seen จากตอนต้นฟังก์ชัน เพราะระหว่างที่คิดอยู่
       อีกคนอาจเพิ่งเขียนวันเดียวกันลงไปแล้ว */
    var lk = LockService.getScriptLock();
    lk.waitLock(20000);
    try {
      var p2 = pmRows_(), i2 = pmIdx_(p2.head), has = {};
      p2.rows.forEach(function (r2) {
        var o2 = pmObj_(r2, i2);
        has[o2.machine + '|' + o2.task + '|' + o2.planned] = true;
      });
      out = out.filter(function (row) {
        // row เรียงตาม PMCAL_HEAD: 1=เครื่องจักร 2=งาน PM 3=วันที่วางแผน
        return !has[canonical_(row[1]) + '|' + String(row[2]) + '|' + dayKey_(row[3])];
      });
      if (out.length) {
        p2.sheet.getRange(p2.sheet.getLastRow() + 1, 1, out.length, PMCAL_HEAD.length).setValues(out);
        SpreadsheetApp.flush();
      }
    } finally {
      lk.releaseLock();
    }
    if (out.length) {
      writeAudit_('ออกตาราง PM ล่วงหน้า', out.length + ' ครั้ง / ' + months + ' เดือน', [], who || 'ระบบ');
    }
  }
  return { created: out.length, skipped: skipped };
}

/** รายการของเดือนที่เลือก + สรุป Compliance ของเดือนนั้น */
function apiPmCalendar(token, year, month) {
  var viewer = requireAuth_(token, undefined, true);
  var canApprove = pmCanApprove_(viewer);
  var pack = pmRows_(), i = pmIdx_(pack.head);
  var key = Utilities.formatString('%04d-%02d', Number(year), Number(month));

  var items = [], machines = {}, pending = [];
  pack.rows.forEach(function (r) {
    var o = pmObj_(r, i);
    if (!o.planned) return;
    machines[o.machine] = true;
    if (o.planned.slice(0, 7) === key) items.push(o);
    /* คำขอเลื่อนค้างอยู่นอกเดือนที่เปิดดูได้ — แผนของอีก 3 เดือนข้างหน้าต้องอนุมัติได้
       โดยไม่ต้องกด ‹ › ไล่หาเอง จึงส่งคิวทั้งหมดมาให้เฉพาะคนที่อนุมัติได้ (ช่างไม่ต้องเห็น) */
    if (canApprove && o.status === PM_PENDING && canApproveMachine_(viewer, o.machine)) pending.push(o);
  });

  items.sort(function (a, b) {
    return a.planned.localeCompare(b.planned) || a.machine.localeCompare(b.machine);
  });
  pending.sort(function (a, b) {
    return (a.reqDate || '').localeCompare(b.reqDate || '') || a.machine.localeCompare(b.machine);
  });

  var done = items.filter(function (x) { return x.status === PM_DONE; });
  var onTime = done.filter(function (x) { return x.actual && x.actual <= x.planned; });
  var active = items.filter(function (x) { return x.status !== PM_SKIP; });

  return {
    month: key,
    items: items,
    machines: Object.keys(machines).sort(),
    statuses: PM_STATUS,
    kinds: PM_KINDS,
    lockedYears: (function () { try { return Object.keys(pmLockedYears_()).sort(); } catch (e) { return []; } })(),
    // หน้าจอถามสิทธิ์อนุมัติจาก server ไม่ใช่จากบทบาทของตัวเอง — ส่วนกลางที่เดียว
    canApprove: canApprove,
    pending: canApprove ? pending.slice(0, PM_PENDING_MAX) : [],
    pendingTotal: canApprove ? pending.length : 0,
    // ส่งเฉพาะวันหยุดของเดือนที่กำลังดู ไม่ต้องลากทั้งปีข้ามสายมาให้หน้าเว็บกรองเอง
    holidays: holidaysOfMonth_(key),
    workSaturday: String(cfg_('ทำงานวันเสาร์', 'ไม่')).trim() === 'ใช่',
    summary: {
      total: active.length,
      done: done.length,
      moved: items.filter(function (x) { return x.status === PM_MOVED; }).length,
      overdue: items.filter(function (x) {
        return x.status !== PM_DONE && x.status !== PM_SKIP && x.status !== PM_MOVED &&
               x.planned < dayKey_(new Date());
      }).length,
      // ชั่วโมงที่วางแผนไว้ทั้งเดือน — ตัวตั้งของ PMP นับเฉพาะรายการที่ยังไม่ถูกยกเลิก
      hours: active.reduce(function (a, x) { return a + (x.hours || 0); }, 0),
      // ทำตามแผนกี่ % — นับเฉพาะที่เสร็จ "ไม่เกินวันที่วางไว้" ไม่งั้นเลื่อนแล้วทำก็ยังได้ 100%
      compliance: active.length ? Math.round((onTime.length / active.length) * 100) : null
    }
  };
}

function pmFindRow_(pack, i, id) {
  for (var r = 0; r < pack.rows.length; r++) {
    if (String(pack.rows[r][i['รหัส']]) === String(id)) return r + 2;   // +2 = ข้ามหัวตาราง และนับจาก 1
  }
  throw new Error('ไม่พบรายการ PM รหัส ' + id);
}

/** อัปเดตสถานะรายครั้ง — ช่างกดจากหน้าเว็บได้ ไม่ต้องเปิดชีต */
function apiPmUpdate(token, id, changes) {
  var user = requireAuth_(token);
  changes = changes || {};

  var pack = pmRows_(), i = pmIdx_(pack.head);
  var row = pmFindRow_(pack, i, id);
  var cur = pmObj_(pack.rows[row - 2], i);
  /* รายการที่รออนุมัติเลื่อนห้ามแก้สถานะ — ถ้าปลอยให้กด "เสร็จแล้ว" ทับ
     คำขอจะหายไปโดยไม่มีใครอนุมัติ และตัวเลข Compliance จะขยับโดยไม่มีร่องรอย */
  if (cur.status === PM_PENDING) throw new Error('รายการนี้รอผู้จัดการอนุมัติการเลื่อน — ต้องอนุมัติหรือตีกลับก่อนจึงจะแก้ได้');
  var sh = pack.sheet;

  var status = String(changes.status || '');
  if (status && PM_STATUS.indexOf(status) === -1) throw new Error('สถานะไม่ถูกต้อง');
  if (status === PM_SKIP) throw new Error('การยกเลิกแผนต้องใช้ปุ่มยกเลิกแผน เพื่อให้มีเหตุผลกำกับ');
  if (status === PM_MOVED) throw new Error('การเลื่อนแผนต้องใช้ปุ่มเลื่อนแผน เพื่อให้มีรายการชดเชยด้วย');
  if (status === PM_PENDING) throw new Error('ตั้งสถานะเป็น "รออนุมัติเลื่อน" เองไม่ได้ — ต้องใช้ปุ่มเลื่อนแผน');

  if (status) {
    sh.getRange(row, i['สถานะ'] + 1).setValue(status);
    // กดเสร็จแล้วแต่ไม่ได้ระบุวันที่ทำจริง = ทำวันนี้ ไม่ใช่ทำตามวันที่วางแผน
    if (status === PM_DONE && !changes.actual && !pack.rows[row - 2][i['วันที่ทำจริง']]) {
      sh.getRange(row, i['วันที่ทำจริง'] + 1).setValue(new Date());
    }
    /* ย้อนจาก "เสร็จแล้ว" เป็นสถานะอื่น = ยังไม่ได้ทำ ต้องล้างวันที่ทำจริงทิ้ง
       ไม่งั้นวันที่เก่าค้างอยู่ แล้วพอกด "เสร็จแล้ว" อีกครั้ง ระบบเห็นว่ามีวันที่อยู่แล้วเลยไม่ใส่วันนี้ให้ */
    if (status !== PM_DONE && !changes.actual && pack.rows[row - 2][i['วันที่ทำจริง']]) {
      sh.getRange(row, i['วันที่ทำจริง'] + 1).setValue('');
    }
  }
  if (changes.actual) sh.getRange(row, i['วันที่ทำจริง'] + 1).setValue(new Date(changes.actual));
  if (changes.owner !== undefined) sh.getRange(row, i['ผู้รับผิดชอบ'] + 1).setValue(String(changes.owner));
  if (changes.note !== undefined) sh.getRange(row, i['หมายเหตุ'] + 1).setValue(String(changes.note));
  /* เช็ค > -1 ทุกครั้ง เพราะชีตที่ยังไม่ได้รัน upgradeSheet() จะไม่มีสองคอลัมน์นี้
     ถ้าไม่เช็ค getRange(row, 0) จะโยน error แล้วบันทึกสถานะไม่ได้ทั้งรายการ */
  if (changes.kind !== undefined && i['ประเภทงาน'] > -1) {
    if (PM_KINDS.indexOf(String(changes.kind)) === -1) throw new Error('ประเภทงานไม่ถูกต้อง');
    sh.getRange(row, i['ประเภทงาน'] + 1).setValue(String(changes.kind));
  }
  if (changes.hours !== undefined && i['ชั่วโมงที่วางแผน'] > -1) {
    sh.getRange(row, i['ชั่วโมงที่วางแผน'] + 1).setValue(Number(changes.hours) || 0);
  }
  SpreadsheetApp.flush();

  /* ปิดงาน PM แล้วต้องเลื่อน "ทำครั้งล่าสุด" ในชีตแผนด้วย
     ไม่งั้นตัวออกใบอัตโนมัติจะยังคิดว่าค้างอยู่แล้วออกใบซ้ำทุกเช้า */
  if (status === PM_DONE) {
    var o = pmObj_(pack.rows[row - 2], i);
    touchPlanLastDone_(o.machine, o.task, toDate_(changes.actual) || new Date());
  }

  writeAudit_('อัปเดต PM', id + ' → ' + (status || 'แก้ข้อมูล'), [], user.name);
  return { ok: true };
}

function touchPlanLastDone_(machine, task, when) {
  try {
    var sh = sheet_(SHEET_PMPLAN);
    var vals = sh.getDataRange().getValues();
    var head = vals[0];
    var iM = head.indexOf('เครื่องจักร'), iT = head.indexOf('งาน PM'), iL = head.indexOf('ทำครั้งล่าสุด');
    if (iM === -1 || iT === -1 || iL === -1) return;
    for (var r = 1; r < vals.length; r++) {
      if (canonical_(vals[r][iM]) === machine && String(vals[r][iT]).trim() === task) {
        sh.getRange(r + 1, iL + 1).setValue(when);
        SpreadsheetApp.flush();
        return;
      }
    }
  } catch (e) {
    Logger.log('อัปเดตทำครั้งล่าสุดไม่สำเร็จ: ' + e.message);   // สถานะบันทึกไปแล้ว อย่าให้ล้มทั้งคำสั่ง
  }
}

/* เลื่อนกำหนดของแผน PM — ตั้งแต่ 2026-11-16 ไม่ได้ทำทันทีทุกกรณีอีกแล้ว
   "เลื่อน" คือการเอางานที่วางแผนไว้ทั้งเดือนออกไปข้างหน้า ถ้าหัวหน้าซ่อมบำรุงคนเดียวตัดสินได้
   ผู้จัดการจะเห็น Compliance ตกทีหลังโดยไม่รู้ว่าใครเลื่อน เพราะอะไร ระบบจึงแยกเป็นสองจังหวะ

   1) คนที่อนุมัติไม่ได้ (ช่าง/หัวหน้า/วิศวกร) → **ยื่นคำขอ**: แถวเดิมเป็น "รออนุมัติเลื่อน"
      วันที่วางแผนยังไม่ขยับ เก็บวันที่ขอ/เหตุผล/ชื่อผู้ขอไว้ให้ผู้จัดการเห็นที่หน้างาน
   2) ผู้จัดการ (ADMIN) → อนุมัติที่ apiPmApprove จึงจะย้ายจริง หรือกดเลื่อนเอง = อนุมัติในตัว
      (บันทึกว่า "อนุมัติโดยตัวเอง") ไม่ให้ระบบขวางงานของคนที่มีสิทธิ์อยู่แล้ว

   การอนุมัติ/ตีกลับอยู่ใน apiPmApprove / apiPmReject — ตัวเดียวที่เรียก pmApplyMove_ */
function apiPmReschedule(token, id, newDate, reason) {
  var user = requireAuth_(token);
  var when = toDate_(newDate);
  if (!when) throw new Error('ต้องระบุวันที่ใหม่');
  reason = String(reason || '').trim();
  if (!reason) throw new Error('ต้องระบุเหตุผลที่เลื่อน — เป็นข้อมูลที่ผู้จัดการถามแน่นอน');
  if (reason.length > 300) throw new Error('เหตุผลยาวเกิน 300 ตัวอักษร (ไม่เกิน 300)');

  /* ถือล็อกตั้งแต่ตรวจสถานะจนเขียนเสร็จ — คำขอสองครั้งพร้อมกันบนรายการเดียวกัน
     อ่านสถานะ "วางแผนไว้" ทั้งคู่แล้วเขียนทับกันกลายเป็นคำขอซ้อนที่มีคนเห็นแค่ใบเดียว */
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var pack = pmRows_(), i = pmIdx_(pack.head);
    var row = pmFindRow_(pack, i, id);
    var old = pmObj_(pack.rows[row - 2], i);
    if (old.status === PM_DONE) throw new Error('รายการนี้ทำเสร็จแล้ว เลื่อนไม่ได้');
    if (old.status === PM_MOVED) throw new Error('รายการนี้ถูกเลื่อนไปแล้ว ให้ไปเลื่อนที่รายการชดเชยแทน');
    if (old.status === PM_SKIP) throw new Error('รายการนี้ยกเลิกไปแล้ว เลื่อนไม่ได้');
    if (old.status === PM_PENDING) throw new Error('รายการนี้มีคำขอเลื่อนรอผู้จัดการอนุมัติอยู่แล้ว — รออนุมัติหรือตีกลับก่อน');

    if (pmCanApprove_(user)) {
      var mv = pmApplyMove_(pack, i, row, when, reason);
      pmStampApproval_(pack.sheet, i, row, user.name);
      writeAudit_('เลื่อนแผน PM (อนุมัติโดยตัวเอง)', id + ' → ' + dayKey_(when) + ' (' + reason + ')', [], user.name);
      return { ok: true, approved: true, newId: mv.newId };
    }

    /* คนที่อนุมัติไม่ได้ ยื่นคำขอได้เฉพาะรายการที่ยังไม่เริ่มทำ
       รายการที่เริ่มทำแล้วถ้าตีกลับต้องกลับไปเป็น "วางแผนไว้" ซึ่งจะลบสถานะ "กำลังทำ" ทิ้ง
       ให้ผู้จัดการเลื่อนเองแทน (เขาย้ายได้ทุกสถานะอยู่แล้ว) — ทางเดียว ไม่ต้องเก็บสถานะก่อนขอเพิ่ม */
    if (old.status !== PM_PLANNED) throw new Error('รายการนี้เริ่มทำแล้ว — เลื่อนเองไม่ได้ ให้ผู้จัดการเลื่อนให้');

    var sh = pack.sheet;
    sh.getRange(row, i['สถานะ'] + 1).setValue(PM_PENDING);
    sh.getRange(row, i['เหตุผลที่เลื่อน'] + 1).setValue(deFormula_(reason));
    sh.getRange(row, i['วันที่ขอเลื่อนไป'] + 1).setValue(when);
    sh.getRange(row, i['ผู้ขอเลื่อน'] + 1).setValue(user.name);
    sh.getRange(row, i['เวลาที่ขอเลื่อน'] + 1).setValue(new Date());
    SpreadsheetApp.flush();

    writeAudit_('ขอเลื่อนแผน PM (รออนุมัติ)', id + ' → ' + dayKey_(when) + ' (' + reason + ')', [], user.name);
    return { ok: true, pending: true };
  } finally {
    lock.releaseLock();
  }
}

/** ผู้จัดการเท่านั้นที่อนุมัติได้ — นิยามไว้จุดเดียว หน้าจอถามค่ากลับจาก server ไม่เดาเอง */
function pmCanApprove_(user) { return !!user && (RANK[user.role] || 0) >= RANK.ADMIN; }

/* ขอบเขตแผนกของผู้จัดการแผนก (DM): ชีต Users คอลัมน์ "สถานีประจำ" ใส่ได้หลายสถานีคั่นด้วยจุลภาค (สถานี = ค่าในคอลัมน์ "ผู้ดูแล" ของทะเบียนเครื่องจักร)
   แผนกของ DM = กลุ่มสถานีนั้น · เว้นว่าง = ทั้งโรงงาน · GM/DGM/ADMIN ไม่ถูกจำกัด
   จำกัดเฉพาะ "การอนุมัติที่เป็นของผู้จัดการ" (อนุมัติ/ตีกลับการเลื่อนแผน PM · ล็อกแผนแม่บท) — เมนู/ฟังก์ชันอื่นเข้าได้ครบเหมือนเดิม */
function deptStations_(user) {
  if (!user || user.role !== 'DM') return null;
  var list = String(user.station || '').split(/[,;，、]+/).map(function (x) { return x.trim(); }).filter(String);
  return list.length ? list : null;
}
function machineStation_(machine) {
  var key = canonical_(machine), hit = machines_().filter(function (m) { return m.name === key; })[0];
  return hit ? hit.owner : '';
}
function canApproveMachine_(user, machine) {
  if (!pmCanApprove_(user)) return false;
  var scope = deptStations_(user);
  return !scope || scope.indexOf(machineStation_(machine)) > -1;
}
/** โยน error ภาษาคนเมื่อผู้จัดการแผนกอนุมัติเครื่องนอกแผนกตัวเอง — machines = รายชื่อเครื่องที่การอนุมัตินี้แตะ */
function requireApproveMachines_(user, machines, what) {
  var scope = deptStations_(user);
  if (!scope) return;
  var out = [], seen = {};
  machines.forEach(function (m) {
    if (seen[m]) return;
    seen[m] = 1;
    if (scope.indexOf(machineStation_(m)) < 0) out.push(m + ' (สถานี ' + (machineStation_(m) || 'ไม่ระบุ') + ')');
  });
  if (out.length) {
    throw new Error('ผู้จัดการแผนกอนุมัติ' + what + 'ได้เฉพาะเครื่องในแผนกตัวเอง (' + scope.join(', ') + ') — มีเครื่องนอกแผนก ' + out.length + ' เครื่อง เช่น ' +
                    out.slice(0, 3).join(', ') + ' · ให้ผู้จัดการโรงงานหรือรองผู้จัดการโรงงานเป็นคนทำ');
  }
}

function pmStampApproval_(sh, i, row, name) {
  if (i['ผู้อนุมัติ'] > -1) sh.getRange(row, i['ผู้อนุมัติ'] + 1).setValue(name);
  if (i['เวลาอนุมัติ'] > -1) sh.getRange(row, i['เวลาอนุมัติ'] + 1).setValue(new Date());
}

/* แกนของการเลื่อนจริง — ผู้เรียกต้องหาแถวและถือล็อกมาแล้ว
   แถวเดิมถูกปิดเป็น "เลื่อน" แล้วออกแถวชดเชยในวันใหม่ (เก็บทั้งสองแถวเพื่อตอบได้ว่าเลื่อนกี่ครั้ง เพราะอะไร) */
function pmApplyMove_(pack, i, row, when, reason) {
  var old = pmObj_(pack.rows[row - 2], i);
  var maxSeq = 0;
  pack.rows.forEach(function (r) {
    var m = /^PM-(\d+)$/.exec(String(r[i['รหัส']] || ''));
    if (m) maxSeq = Math.max(maxSeq, Number(m[1]));
  });

  var sh = pack.sheet;
  sh.getRange(row, i['สถานะ'] + 1).setValue(PM_MOVED);
  sh.getRange(row, i['เหตุผลที่เลื่อน'] + 1).setValue(reason);

  var line = [];
  PMCAL_HEAD.forEach(function () { line.push(''); });
  line[i['รหัส']] = 'PM-' + (maxSeq + 1);
  line[i['เครื่องจักร']] = old.machine;
  line[i['งาน PM']] = old.task;
  line[i['วันที่วางแผน']] = when;
  line[i['สถานะ']] = PM_PLANNED;
  line[i['ผู้รับผิดชอบ']] = old.owner;
  if (i['ประเภทงาน'] > -1) line[i['ประเภทงาน']] = old.kind;
  if (i['ชั่วโมงที่วางแผน'] > -1) line[i['ชั่วโมงที่วางแผน']] = old.hours;
  line[i['ชดเชยจากวันที่']] = toDate_(old.planned);
  if (old.master && i['วันที่ตามแผนแม่บท'] > -1) line[i['วันที่ตามแผนแม่บท']] = toDate_(old.master);   // ส่งต่อค่าเดิม ห้ามเปลี่ยน
  if (old.freq && i['ความถี่แผนแม่บท'] > -1) line[i['ความถี่แผนแม่บท']] = old.freq;
  line[i['เหตุผลที่เลื่อน']] = reason;
  sh.getRange(sh.getLastRow() + 1, 1, 1, PMCAL_HEAD.length).setValues([line]);
  SpreadsheetApp.flush();
  return { newId: line[i['รหัส']] };
}

/* อนุมัติคำขอเลื่อน — ADMIN เท่านั้น · ไม่ต้องกรอกอะไร (กดครั้งเดียวจบ ตามงบเทรนด์ 5 นาที/คน)
   วันใหม่เอาจากคำขอที่เก็บไว้ ไม่รับจากหน้าเว็บ — กันคนกดแก้วันที่ตอนกดอนุมัติ */
function apiPmApprove(token, id) {
  var user = requireAuth_(token, 'ADMIN');
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var pack = pmRows_(), i = pmIdx_(pack.head);
    var row = pmFindRow_(pack, i, id);
    var o = pmObj_(pack.rows[row - 2], i);
    requireApproveMachines_(user, [o.machine], 'การเลื่อนแผน');
    if (o.status !== PM_PENDING) throw new Error('รายการนี้ไม่มีคำขอเลื่อนรออนุมัติ (สถานะ: ' + o.status + ')');
    var when = toDate_(o.reqDate);
    if (!when) throw new Error('คำขอนี้ไม่มีวันที่ขอเลื่อน — ตีกลับแล้วให้ยื่นใหม่');

    var mv = pmApplyMove_(pack, i, row, when, o.reason || '');
    pmStampApproval_(pack.sheet, i, row, user.name);
    writeAudit_('อนุมัติเลื่อนแผน PM', id + ' → ' + dayKey_(when) + ' (ขอโดย ' + o.reqBy + ')', [], user.name);
    return { ok: true, newId: mv.newId, when: dayKey_(when) };
  } finally {
    lock.releaseLock();
  }
}

/* ตีกลับคำขอ — แผนกลับไปเป็น "วางแผนไว้" ตามวันที่เดิม ไม่มีการสร้างรายการชดเชย
   เหตุผลบังคับ เพราะคนที่ยื่นคำขอต้องรู้ว่าทำไมไม่ผ่าน (และเป็นข้อมูลที่หัวหน้าถามต่อ) */
function apiPmReject(token, id, reason) {
  var user = requireAuth_(token, 'ADMIN');
  reason = String(reason == null ? '' : reason).replace(/\s+/g, ' ').trim();
  if (!reason) throw new Error('ต้องระบุเหตุผลที่ไม่อนุมัติ');
  if (reason.length > 200) throw new Error('เหตุผลยาวเกิน 200 ตัวอักษร (ไม่เกิน 200)');

  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var pack = pmRows_(), i = pmIdx_(pack.head);
    var row = pmFindRow_(pack, i, id);
    var o = pmObj_(pack.rows[row - 2], i);
    requireApproveMachines_(user, [o.machine], 'การเลื่อนแผน');
    if (o.status !== PM_PENDING) throw new Error('รายการนี้ไม่มีคำขอเลื่อนรออนุมัติ (สถานะ: ' + o.status + ')');

    var sh = pack.sheet;
    sh.getRange(row, i['สถานะ'] + 1).setValue(PM_PLANNED);
    if (i['เหตุผลที่ไม่อนุมัติ'] > -1) sh.getRange(row, i['เหตุผลที่ไม่อนุมัติ'] + 1).setValue(deFormula_(reason));
    pmStampApproval_(pack.sheet, i, row, user.name);
    SpreadsheetApp.flush();

    writeAudit_('ไม่อนุมัติเลื่อนแผน PM', id + ' — ' + reason, [], user.name);
    return { ok: true };
  } finally {
    lock.releaseLock();
  }
}

/** ยกเลิกแผน PM รายครั้ง — ต้องมีเหตุผล · ครั้งที่ทำเสร็จ/เลื่อน/ยกเลิกไปแล้วแตะไม่ได้ (ประวัติที่ปิดแล้วห้ามถูกเขียนทับ)
    เหตุผลเก็บในช่อง "เหตุผลที่เลื่อน" เดียวกับตอนเลื่อน (แถวหนึ่งมีได้ทางใดทางหนึ่ง) และลง Audit พร้อมชื่อคนกด
    ที่ผ่านมารายการสถานะเลือก "ยกเลิก" ได้เลยโดยไม่มีเหตุผล จึงปิดทางนั้นใน apiPmUpdate แล้ว */
function apiPmCancel(token, id, reason, name) {
  var user = requireAuth_(token);
  reason = String(reason == null ? '' : reason).replace(/\s+/g, ' ').trim();
  if (!reason) throw new Error('ต้องระบุเหตุผลที่ยกเลิก — เป็นข้อมูลที่ผู้จัดการถามแน่นอน');
  if (reason.length > 200) throw new Error('เหตุผลยาวเกิน 200 ตัวอักษร (ไม่เกิน 200)');
  /* ชื่อผู้ยกเลิกที่พิมพ์เอง — หน้างานบางทีคนอื่นกดบนเครื่องของช่างที่ล็อกอินค้างไว้ Audit จึงเก็บทั้งชื่อที่กรอกและบัญชีที่กด */
  name = String(name == null ? '' : name).replace(/\s+/g, ' ').trim();
  if (!name) throw new Error('ต้องระบุชื่อผู้ยกเลิก');
  if (name.length > 60) throw new Error('ชื่อผู้ยกเลิกยาวเกิน 60 ตัวอักษร (ไม่เกิน 60)');

  var pack = pmRows_(), i = pmIdx_(pack.head);
  var row = pmFindRow_(pack, i, id);
  var cur = pmObj_(pack.rows[row - 2], i);
  if (cur.status === PM_PENDING) throw new Error('รายการนี้มีคำขอเลื่อนรอผู้จัดการอนุมัติ — ให้อนุมัติหรือตีกลับก่อน');
  if (cur.status === PM_DONE) throw new Error('รายการนี้ทำเสร็จแล้ว ยกเลิกไม่ได้');
  if (cur.status === PM_MOVED) throw new Error('รายการนี้ถูกเลื่อนไปแล้ว ให้ยกเลิกที่รายการชดเชยแทน');
  if (cur.status === PM_SKIP) throw new Error('รายการนี้ยกเลิกไปแล้ว');

  pack.sheet.getRange(row, i['สถานะ'] + 1).setValue(PM_SKIP);
  pack.sheet.getRange(row, i['เหตุผลที่เลื่อน'] + 1).setValue(deFormula_(reason + ' (ยกเลิกโดย ' + name + ')'));
  SpreadsheetApp.flush();
  clearCache();
  writeAudit_('ยกเลิกแผน PM', id + ' ' + cur.machine + ' · ' + cur.task + ' (' + cur.planned + ') — ' + reason + ' · ยกเลิกโดย ' + name, [], user.name);
  return { ok: true };
}

/* คอลัมน์ของชีต "แผน PM" ตามชื่อหัว — ใช้ร่วมกันทั้งบันทึกทีละแถวและทีละหลายแถว */
function pmPlanCols_(head) {
  var c = {};
  [['M', 'เครื่องจักร'], ['T', 'งาน PM'], ['C', 'รอบ (วัน)'], ['L', 'ทำครั้งล่าสุด'], ['O', 'ผู้รับผิดชอบ'],
   ['A', 'ใช้งาน'], ['K', 'ประเภทงาน'], ['H', 'ชั่วโมงที่วางแผน'], ['X', 'หัวข้อตรวจ']]
    .forEach(function (p) { c[p[0]] = head.indexOf(p[1]); });
  return c;
}

/** ตรวจแถวที่ส่งมาแล้วคืน { machine, task, cycle } — โยน error ภาษาคนถ้าผิด */
function pmPlanCheck_(row) {
  row = row || {};
  var machine = assertKnownMachine_(row.machine);
  var task = String(row.task || '').trim();
  if (!task) throw new Error('ต้องระบุชื่องาน PM');
  var cycle = Number(row.cycle) || 0;
  if (cycle <= 0) throw new Error('รอบ (วัน) ต้องมากกว่า 0');
  return { machine: machine, task: task, cycle: cycle };
}

/** สร้างแถวของชีตแผน — prev = แถวเดิม (เมื่อแก้) เพื่อไม่ล้าง "ทำครั้งล่าสุด" ที่ไม่ได้ส่งมา */
function pmPlanLine_(head, x, row, ck, prev) {
  var line = [];
  head.forEach(function () { line.push(''); });
  line[x.M] = ck.machine;
  line[x.T] = ck.task;
  line[x.C] = ck.cycle;
  if (x.L > -1) line[x.L] = row.last ? new Date(row.last) : (prev ? prev[x.L] : '');
  if (x.O > -1) line[x.O] = String(row.owner || '');
  if (x.A > -1) line[x.A] = row.active === false ? 'ไม่' : 'ใช่';
  if (x.K > -1) line[x.K] = PM_KINDS.indexOf(String(row.kind)) > -1 ? String(row.kind) : PM_KIND_DEFAULT;
  if (x.H > -1) line[x.H] = Number(row.hours) || 0;
  if (x.X > -1) line[x.X] = String(row.checklist || '');
  return line;
}

/** เพิ่ม/แก้แถวในชีต "แผน PM" จากหน้าเว็บ — ซ้ำคู่ (เครื่อง, งาน) ถือเป็นการแก้ */
function apiPmSavePlan(token, row) {
  var user = requireAuth_(token, 'LEAD');
  var ck = pmPlanCheck_(row);

  var sh = sheet_(SHEET_PMPLAN);
  var vals = sh.getDataRange().getValues();
  var head = vals[0], x = pmPlanCols_(head);

  for (var r = 1; r < vals.length; r++) {
    if (canonical_(vals[r][x.M]) === ck.machine && String(vals[r][x.T]).trim() === ck.task) {
      var upd = pmPlanLine_(head, x, row, ck, vals[r]);
      sh.getRange(r + 1, 1, 1, upd.length).setValues([upd]);
      SpreadsheetApp.flush();
      writeAudit_('แก้แผน PM', ck.machine + ' · ' + ck.task, [], user.name);
      return { ok: true, updated: true };
    }
  }
  var line = pmPlanLine_(head, x, row, ck, null);
  sh.getRange(sh.getLastRow() + 1, 1, 1, line.length).setValues([line]);
  SpreadsheetApp.flush();
  writeAudit_('เพิ่มแผน PM', ck.machine + ' · ' + ck.task, [], user.name);
  return { ok: true, updated: false };
}

/* เพิ่มแผน PM ทีละหลายแถว — วางจาก Excel หรือคัดลอกชุดงานจากเครื่องอื่น
   อ่านชีตครั้งเดียว ถือล็อกครั้งเดียว เขียนรวมก้อนเดียว (ทีละแถวผ่าน apiPmSavePlan 50 แถวใช้เวลาเป็นนาที)
   แถวที่ผิดไม่ทำให้ทั้งก้อนล้ม — คืนรายการ errors พร้อมเลขแถวให้แก้แล้วส่งใหม่เฉพาะแถวนั้น
   onlyNew=true → คู่ (เครื่อง, งาน) ที่มีอยู่แล้วถูกข้าม ไม่ทับ (ท่าคัดลอกชุดงาน) */
function apiPmSavePlans(token, rows, onlyNew) {
  var user = requireAuth_(token, 'LEAD');
  if (!Array.isArray(rows) || !rows.length) throw new Error('ไม่มีรายการให้บันทึก');
  if (rows.length > 300) throw new Error('บันทึกได้ครั้งละไม่เกิน 300 แถว (ส่งมา ' + rows.length + ')');

  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  var res = { ok: true, added: 0, updated: 0, skipped: 0, errors: [] };
  try {
    var sh = sheet_(SHEET_PMPLAN);
    var vals = sh.getDataRange().getValues();
    var head = vals[0], x = pmPlanCols_(head), at = {}, pend = {}, out = [];
    for (var r = 1; r < vals.length; r++) {
      at[canonical_(vals[r][x.M]) + '|' + String(vals[r][x.T]).trim()] = r;
    }
    rows.forEach(function (row, n) {
      try {
        var ck = pmPlanCheck_(row), key = ck.machine + '|' + ck.task;
        if (pend[key] !== undefined) throw new Error('ซ้ำกับแถวก่อนหน้าในรายการที่ส่งมา');
        if (at[key] !== undefined) {
          if (onlyNew) { res.skipped++; return; }
          var upd = pmPlanLine_(head, x, row, ck, vals[at[key]]);
          sh.getRange(at[key] + 1, 1, 1, upd.length).setValues([upd]);
          res.updated++;
        } else {
          pend[key] = out.length;
          out.push(pmPlanLine_(head, x, row, ck, null));
          res.added++;
        }
      } catch (e) {
        res.errors.push({ row: n + 1, message: e.message });
      }
    });
    if (out.length) sh.getRange(sh.getLastRow() + 1, 1, out.length, head.length).setValues(out);
    SpreadsheetApp.flush();
  } finally {
    lock.releaseLock();
  }
  if (res.added || res.updated) {
    writeAudit_('เพิ่ม/แก้แผน PM หลายรายการ', 'เพิ่ม ' + res.added + ' · แก้ ' + res.updated +
                (onlyNew ? ' (ข้ามของเดิม ' + res.skipped + ')' : ''), [], user.name);
  }
  return res;
}

/* ลบแผน PM — เครื่องถูกขาย งานถูกยุบรวม หรือรอบที่วางไว้ไม่ตรงกับหน้างานแล้ว
   แผนนั้นก็ไม่ควรกางลงปฏิทินต่อ

   ชีต "แผน PM" เป็นทะเบียนแม่ ไม่ใช่บันทึกเหตุการณ์ จึงลบแถวได้โดยไม่ขัดข้อกำหนด append-only
   ส่วนปฏิทินลบเฉพาะครั้งที่ยัง "วางแผนไว้" และวันยังไม่ถึง — ครั้งที่ทำไปแล้วคือประวัติ
   ห้ามแตะเด็ดขาด ไม่งั้น %PM Compliance ของเดือนที่ปิดไปแล้วจะขยับเองโดยไม่มีใครรู้ตัว */
/* ลบครั้งที่ "วางแผนไว้" และวันยังไม่ถึง ของแผนเดียว — คืนจำนวนที่ลบไป
   ครั้งที่ทำไปแล้วหรือเลยวันมาแล้วไม่แตะ นั่นคือประวัติที่ %PM Compliance ย้อนหลังใช้อยู่
   ไล่จากล่างขึ้นบน ลบจากบนลงล่างแล้วแถวที่เหลือจะเลื่อนขึ้น ตัวนับจะข้ามแถวถัดไปทุกครั้ง
   ผู้เรียกต้องถือล็อกมาแล้ว — ฟังก์ชันนี้ลบแถวรัว ๆ ไม่ควรมีใครเขียนชีตแทรกกลางทาง */
function pmDropFuture_(m, t, onlyFuture, kept) {
  var today = dayKey_(new Date());
  var locked = pmLockedYears_();   // อ่านพัง = โยน error ออกไปเลย ดีกว่าลบแถวแม่บทเพราะเดาว่าไม่มีล็อก
  var pack = pmRows_(), i = pmIdx_(pack.head), dropped = 0;
  for (var k = pack.rows.length - 1; k >= 0; k--) {
    var o = pmObj_(pack.rows[k], i);
    /* เทียบชื่องานแบบตัดช่องว่างหัวท้าย — ฝั่งชีตแผนเทียบแบบ trim อยู่แล้ว
       แถวที่คีย์ลงชีตตรง ๆ แล้วติดเว้นวรรคท้ายจะหลุดทุกครั้งถ้าสองฝั่งเทียบไม่เหมือนกัน
       ผลคือแผนถูกลบ แต่ครั้งในปฏิทินค้างตลอดกาลโดยไม่มีแผนอยู่ข้างหลัง

       ครั้งที่มีใบแจ้งซ่อมผูกแล้วห้ามลบ — ช่างไปตรวจรอบหน้าก่อนกำหนด เจอของเสีย
       แล้วเปิดใบจากรอบนั้น แถวนั้นยังเป็น "วางแผนไว้" อยู่ ลบไปคือใบซ่อมนั้น
       อ้างที่มาไม่ได้อีก — ท่าเดียวกับที่ removePlannedPm ระวังไว้แล้ว */
    if (o.machine === m && String(o.task).trim() === t && o.status === PM_PLANNED &&
        !o.actual && !o.ticketId && o.planned &&
        (!onlyFuture || o.planned >= today)) {
      if (pmInLockedMaster_(o, locked)) { if (kept) kept.n++; continue; }   // แผนแม่บทที่ล็อกแล้วต้องอยู่ครบ — ให้ยกเลิกพร้อมเหตุผลแทน
      pack.sheet.deleteRow(k + 2);            // +1 แถวหัวตาราง +1 เพราะแถวชีตเริ่มนับที่ 1
      dropped++;
    }
  }
  return dropped;
}

/* ล้างครั้งที่ซ้อนวันกันในปฏิทิน PM — ของเสียที่บั๊กกางตารางเก่าทิ้งไว้ (แผนรายสัปดาห์ติดกันทีละวัน)
   ไล่ครั้งที่ "วางแผนไว้" ตั้งแต่วันนี้เป็นต้นไปของแต่ละแผนตามวัน เก็บครั้งแรกไว้ แล้วทิ้งครั้งที่อยู่ใกล้
   ครั้งที่เก็บไว้ก่อนหน้าน้อยกว่า "รอบ (วัน)" ของแผน — ได้ชุดแรกกลับมาห่างกันเท่ารอบ
   ไม่แตะ: ครั้งที่มีใบแจ้งซ่อมผูกแล้ว · ครั้งชดเชยที่เลื่อนมาตั้งใจ · ครั้งที่ทำแล้ว/เลยวันมาแล้ว · แผนที่ไม่มีรอบ
   commit=false = ดูจำนวนเฉย ๆ ไม่ลบ */
function apiPmCleanOverlap(token, commit) {
  var user = requireAuth_(token, 'LEAD');
  var locked = pmLockedYears_();
  var cycles = {};
  readSheet_(SHEET_PMPLAN).forEach(function (r) {
    var c = Number(r['รอบ (วัน)']) || 0;
    if (r['เครื่องจักร'] && r['งาน PM'] && c > 0) cycles[canonical_(r['เครื่องจักร']) + '|' + String(r['งาน PM']).trim()] = c;
  });
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  var drop = [], names = {};
  try {
    var today = dayKey_(new Date());
    var pack = pmRows_(), i = pmIdx_(pack.head), groups = {};
    pack.rows.forEach(function (r, k) {
      var o = pmObj_(r, i);
      if (o.status !== PM_PLANNED || o.actual || !o.planned || o.planned < today) return;
      if (pmInLockedMaster_(o, locked)) return;   // ครั้งในแผนแม่บทที่ล็อกแล้วไม่ใช่ของซ้ำ
      var key = o.machine + '|' + String(o.task).trim();
      if (!cycles[key]) return;
      (groups[key] = groups[key] || []).push({ k: k, d: o.planned, keep: !!(o.ticketId || o.movedFrom), id: o.id });
    });
    Object.keys(groups).forEach(function (key) {
      var kept = null;
      groups[key].sort(function (x, y) { return x.d < y.d ? -1 : x.d > y.d ? 1 : 0; }).forEach(function (x) {
        var gap = kept ? (new Date(x.d).getTime() - new Date(kept).getTime()) / 864e5 : Infinity;
        if (x.keep || gap >= cycles[key]) { kept = x.d; return; }
        drop.push(x.k); names[key] = (names[key] || 0) + 1;
      });
    });
    if (commit && drop.length) {
      drop.sort(function (x, y) { return y - x; }).forEach(function (k) { pack.sheet.deleteRow(k + 2); });   // ลบจากล่างขึ้นบนกันเลขแถวเลื่อน
      SpreadsheetApp.flush();
    }
  } finally {
    lock.releaseLock();
  }
  if (commit && drop.length) {
    clearCache();
    writeAudit_('ล้างงาน PM ซ้อนวัน', drop.length + ' ครั้ง / ' + Object.keys(names).length + ' แผน', [], user.name);
  }
  return { ok: true, committed: !!commit, dropped: drop.length,
           plans: Object.keys(names).map(function (n) { return n.replace('|', ' · ') + ' (' + names[n] + ')'; }) };
}

/* ปฏิทินตอนนี้กางไปถึงกี่เดือนข้างหน้า — ใช้รักษาระยะเดิมไว้ตอนกางใหม่
   อย่างน้อย 12 เดือนเท่าทริกเกอร์รายวัน ไม่เกิน 24 เท่าเพดานของ apiPmBuildSchedule */
function pmHorizonMonths_() {
  var pack = pmRows_(), i = pmIdx_(pack.head), max = '';
  pack.rows.forEach(function (r) {
    var o = pmObj_(r, i);
    if (o.planned && o.planned > max) max = o.planned;
  });
  if (!max) return 12;
  var months = Math.ceil((new Date(max).getTime() - Date.now()) / (30 * 864e5));
  return Math.min(Math.max(months, 12), 24);
}

/* ล้างตารางล่วงหน้าของแผนเดียวแล้วกางใหม่ — ท่าที่ต้องใช้ทุกครั้งหลังแก้ "รอบ (วัน)"

   แก้รอบจาก 90 เป็น 30 วันแล้วกด "ออกตารางล่วงหน้า" เฉย ๆ จะได้วันของรอบเก่าค้างปนกับรอบใหม่
   เพราะตัวกางตารางข้ามเฉพาะคู่ เครื่อง|งาน|วันที่ ที่ซ้ำกันเป๊ะ มันไม่มีทางรู้ว่าวันเดิม
   มาจากรอบที่เลิกใช้แล้ว

   กางใหม่ให้เลยในคำสั่งเดียว — ล้างแล้วลืมกดกาง คือปฏิทินของแผนนั้นว่างเปล่า ซึ่งแย่กว่าเดิม */
function apiPmClearSchedule(token, machine, task) {
  var user = requireAuth_(token, 'LEAD');
  var m = canonical_(machine);
  var t = String(task || '').trim();
  if (!m || !t) throw new Error('ต้องระบุเครื่องจักรและชื่องาน PM');

  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  var dropped, horizon, kept;
  try {
    /* จำระยะที่ปฏิทินกางไว้เดิมก่อนลบ — ของเดิมลบอนาคตทิ้งแบบไม่มีเพดาน แล้วกางกลับ
       แค่ 12 เดือนตายตัว โรงงานที่เคยกดกาง 24 เดือนจะเสียเดือนที่ 13-24 ของแผนนั้น
       ไปเงียบ ๆ ทั้งที่ข้อความแจ้งผลขึ้นว่าสำเร็จ */
    horizon = pmHorizonMonths_();
    /* ปุ่มนี้คือ "เปลี่ยนรอบแล้วกางใหม่" จึงแตะเฉพาะอนาคต — ครั้งที่เลยกำหนดแล้วยังไม่ได้ทำ
       คือหนี้ค้างจริงที่ต้องเห็นต่อไป ต่างจากปุ่มลบแผนที่ตั้งใจเคลียร์ทั้งกระดาน */
    kept = { n: 0 };
    dropped = pmDropFuture_(m, t, true, kept);
    SpreadsheetApp.flush();
    /* เขียน Audit ตรงนี้ ก่อนออกจากล็อกและก่อนกางใหม่ — ของเดิมเขียนหลังกางเสร็จ
       ถ้ากางตารางชนเพดาน 6 นาทีของ GAS แถวที่ลบไป commit เรียบร้อยแล้ว
       แต่ไม่มี Audit สักแถว ไม่มีใครรู้ว่าวันไหนหายไปและใครเป็นคนสั่ง */
    writeAudit_('ล้างตารางล่วงหน้า', m + ' · ' + t,
                [{ field: 'ตาราง PM ล่วงหน้า', oldValue: dropped + ' ครั้ง',
                   newValue: 'ลบแล้ว รอกางใหม่ ' + horizon + ' เดือน' }], user.name);
  } finally {
    lock.releaseLock();
  }

  /* กางนอกล็อก — ท่อนนี้ยาวกว่ามาก ถือล็อกคร่อมไว้ด้วยแปลว่าคนอื่นบันทึกอะไรไม่ได้เลยทั้งช่วง
     กางตารางเป็น idempotent อยู่แล้ว (ข้ามคู่ที่มีอยู่) ใครมากดพร้อมกันก็ไม่เกิดแถวซ้ำ */
  var r = pmBuildSchedule_(horizon, user.name);

  /* นับของแผนนี้เองหลังกางเสร็จ — r.created เป็นยอดรวมทั้งโรงงาน ซึ่งถูกกลบด้วยแผนอื่น
     จนอ่านไม่ออกว่าแผนที่เพิ่งแก้ได้ตารางกลับมาจริงไหม ถ้าชื่อเครื่องไม่ตรงทะเบียน
     แผนนี้จะถูกข้ามเงียบ ๆ ได้ 0 ครั้ง ทั้งที่ยอดรวมขึ้นเป็นร้อย */
  var today2 = dayKey_(new Date());
  var p3 = pmRows_(), i3 = pmIdx_(p3.head), mine = 0;
  p3.rows.forEach(function (row) {
    var o = pmObj_(row, i3);
    if (o.machine === m && String(o.task).trim() === t && o.status === PM_PLANNED &&
        o.planned && o.planned >= today2) mine++;
  });
  clearCache();
  writeAudit_('กางตาราง PM ใหม่หลังล้าง', m + ' · ' + t,
              [{ field: 'ตาราง PM ล่วงหน้า', oldValue: 'ลบไป ' + dropped + ' ครั้ง',
                 newValue: 'แผนนี้ได้ ' + mine + ' ครั้ง (ทั้งระบบ ' + r.created + ')' }],
              user.name);
  return { ok: true, dropped: dropped, mine: mine, created: r.created, skipped: r.skipped, keptMaster: kept.n };
}

function apiPmDeletePlan(token, machine, task) {
  var user = requireAuth_(token, 'LEAD');
  var m = canonical_(machine);
  var t = String(task || '').trim();
  if (!m || !t) throw new Error('ต้องระบุเครื่องจักรและชื่องาน PM ที่จะลบ');

  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var sh = sheet_(SHEET_PMPLAN);
    var vals = sh.getDataRange().getValues();
    var head = vals[0];
    var iM = head.indexOf('เครื่องจักร'), iT = head.indexOf('งาน PM');
    var hit = 0, saved = [];
    /* ไล่จากล่างขึ้นบน — ลบจากบนลงล่างแล้วแถวที่เหลือจะเลื่อนขึ้น ตัวนับจะข้ามแถวถัดไปทุกครั้ง */
    for (var r = vals.length - 1; r >= 1; r--) {
      if (canonical_(vals[r][iM]) === m && String(vals[r][iT]).trim() === t) {
        /* เก็บค่าทุกช่องลง Audit ก่อนลบ — รอบ · ผู้รับผิดชอบ · ทำครั้งล่าสุด · หัวข้อตรวจ
           อยู่ในแถวนี้ที่เดียว ชีตตาราง PM ไม่มีคอลัมน์หัวข้อตรวจ และ pmChecklistOf_
           ไปอ่านจากชีตแผนสด ๆ ตอนสั่งพิมพ์ ลบแผนทิ้งแล้วใบงาน PM ของรอบที่ทำไปแล้ว
           จะพิมพ์ออกมาเป็นบรรทัดว่าง — เก็บไว้ใน Audit อย่างน้อยยังกู้กลับมาคีย์ใหม่ได้ */
        head.forEach(function (h, c) {
          if (String(vals[r][c] || '') !== '') {
            saved.push({ field: String(h), oldValue: String(vals[r][c]), newValue: '(ลบ)' });
          }
        });
        sh.deleteRow(r + 1);
        hit++;
      }
    }
    if (!hit) throw new Error('ไม่พบแผน "' + m + ' · ' + t + '" ในชีตแผน PM');

    /* เคลียร์ออกจากกระดานทั้งหมด ทั้งที่เลยกำหนดและที่วางไว้ล่วงหน้า — ลบแผนแล้ว
       วิศวกรจะใส่แผนชุดใหม่เข้าไปแทน ถ้าเหลือของเก่าคาไว้ ปฏิทินจะปนกันสองชุด
       ครั้งที่ทำไปแล้วและครั้งที่มีใบแจ้งซ่อมผูกอยู่ยังอยู่ครบ นั่นคือประวัติ ไม่ใช่แผน */
    var kept = { n: 0 };
    var dropped = pmDropFuture_(m, t, false, kept);
    SpreadsheetApp.flush();
    clearCache();
    /* ไม่เก็บรายวันที่ที่เคลียร์ออก — รอบที่ไม่มีบันทึกว่าช่างผู้รับผิดชอบทำแล้ว
       ไม่ใช่ข้อมูลที่ต้องเก็บ เก็บแค่จำนวนไว้ให้รู้ว่ากระทบปฏิทินแค่ไหนก็พอ
       ส่วนตัวนิยามแผน (รอบ · ผู้รับผิดชอบ · หัวข้อตรวจ) ลง Audit ไปแล้วข้างบน
       เพราะอันนั้นคือของที่ต้องใช้ตอนคีย์แผนชุดใหม่เข้าไปแทน */
    saved.push({ field: 'ตาราง PM ที่ยังไม่ได้ทำ', oldValue: dropped + ' ครั้ง',
                 newValue: 'เคลียร์ออกจากปฏิทินแล้ว' });
    if (kept.n) saved.push({ field: 'ครั้งในแผนแม่บทที่ล็อกแล้ว', oldValue: kept.n + ' ครั้ง', newValue: 'คงไว้ในปฏิทิน (ลบไม่ได้)' });
    writeAudit_('ลบแผน PM', m + ' · ' + t, saved, user.name);
    return { ok: true, dropped: dropped, keptMaster: kept.n };
  } finally {
    lock.releaseLock();
  }
}

/* ═══════════ แผนแม่บทประจำปี (Master plan) ═══════════
   ปฏิทิน PM เลื่อนได้ตามหน้างาน แต่ออดิทต้องเห็น "แผนที่ตั้งไว้ตอนต้นปี" เสมอ
   ระบบจึงเก็บวันที่ตามแผนแม่บทไว้ที่คอลัมน์ 'วันที่ตามแผนแม่บท' ของแต่ละครั้ง — เขียนครั้งเดียวตอนล็อกปี
   แล้วไม่มีโค้ดตัวไหนแก้ช่องนี้อีก การเลื่อน (pmApplyMove_) แค่ส่งต่อค่าเดิมให้แถวชดเชย

   ล็อกปีแล้ว = มีแถวของปีนั้นในชีต 'แผนแม่บท PM' และครั้งที่อยู่ในแผนแม่บทห้ามลบ
   (ล้างตารางล่วงหน้า / ลบแผน / ล้างงานซ้อนวัน จะข้าม) — ถ้าไม่ทำต่อแล้วให้ "ยกเลิก" พร้อมเหตุผล
   เพื่อให้แผนแม่บทยังโชว์ว่าครั้งนั้นถูกยกเลิกเพราะอะไร ไม่ใช่หายไปเฉย ๆ
   ครั้งที่เกิดหลังล็อก (เพิ่มแผนใหม่กลางปี) ไม่มีวันแม่บท = "นอกแผนแม่บท" แสดงแยกให้เห็นตรง ๆ

   ── แบบฟอร์ม FM-MT-02 วางแผนเป็น "สัปดาห์" ไม่ใช่วัน ──
   1 เดือน = 4 ช่อง: W1 = วันที่ 1-7 · W2 = 8-14 · W3 = 15-21 · W4 = 22-สิ้นเดือน
   วันแม่บทของครั้งที่นำเข้าจากฟอร์ม = วันทำงานแรกของสัปดาห์นั้น (ข้ามเสาร์-อาทิตย์/วันหยุด)
   และถือว่า "ทำทันแผนแม่บท" เมื่อเสร็จไม่เกินวันสุดท้ายของสัปดาห์นั้น (pmWeekEnd_) ตามที่ฟอร์มวางแผนไว้ */
var SHEET_PMMASTER = 'แผนแม่บท PM';
var PMMASTER_HEAD = ['ปี', 'ล็อกเมื่อ', 'ล็อกโดย', 'จำนวนครั้ง', 'ชั่วโมงรวม'];
/* ความถี่ตามสีในฟอร์ม: ดำ 1 สัปดาห์ · แดง 2 สัปดาห์ · ส้ม 1 เดือน · เขียว 3 เดือน · เหลือง 6 เดือน · ฟ้า 1 ปี */
var PM_FREQS = ['1 สัปดาห์', '2 สัปดาห์', '1 เดือน', '3 เดือน', '6 เดือน', '1 ปี'];
var PM_FREQ_DAYS = [7, 14, 30, 90, 180, 365];

/** รอบ (วัน) → ป้ายความถี่ที่ใกล้ที่สุด (ใช้กับแผนที่กางจากรอบวัน) */
function pmFreqOfDays_(d) {
  d = Number(d) || 0;
  if (d <= 0) return '';
  var cut = [10, 21, 45, 135, 270];
  for (var i = 0; i < cut.length; i++) if (d <= cut[i]) return PM_FREQS[i];
  return PM_FREQS[5];
}

function pmYearArg_(year) {
  var y = Math.floor(Number(year));
  if (!(y >= 2000 && y <= 2100)) throw new Error('ปีไม่ถูกต้อง');
  return y;
}

function pmMasterSheet_(create) {
  var ss = ss_();
  var sh = ss.getSheetByName(SHEET_PMMASTER);
  if (!sh && create) {
    sh = ss.insertSheet(SHEET_PMMASTER);
    sh.getRange(1, 1, 1, PMMASTER_HEAD.length).setValues([PMMASTER_HEAD])
      .setFontWeight('bold').setBackground('#e8fbf1');
    sh.setFrozenRows(1);
  }
  return sh;
}

/** ปีที่ล็อกแล้ว -> { '2027': {at, by, count, hours} } — อ่านพังต้องโยน error ต่อ (ห้ามเดาว่า "ไม่มีล็อก" แล้วไปลบแถวแม่บท) */
function pmLockedYears_() {
  var sh = pmMasterSheet_(false), out = {};
  if (!sh || sh.getLastRow() < 2) return out;
  sh.getRange(2, 1, sh.getLastRow() - 1, PMMASTER_HEAD.length).getValues().forEach(function (r) {
    var y = String(r[0]).trim();
    if (!/^\d{4}$/.test(y)) return;
    var at = toDate_(r[1]);
    out[y] = { at: at ? thDate_(at) : '', by: String(r[2] || ''), count: Number(r[3]) || 0, hours: Number(r[4]) || 0 };
  });
  return out;
}

/** แถวนี้อยู่ในแผนแม่บทที่ล็อกแล้วหรือไม่ — ใช้กันการลบ */
function pmInLockedMaster_(o, locked) {
  return !!(o.master && locked[o.master.slice(0, 4)]);
}

function pmParseDay_(s) {
  var p = String(s).split('-');
  return new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
}
function pmAddDays_(d, n) { return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n); }
function pmDayNum_(s) {
  var p = String(s).split('-');
  return Date.UTC(Number(p[0]), Number(p[1]) - 1, Number(p[2])) / 864e5;
}

/** วันสุดท้ายของสัปดาห์ฟอร์ม (W1=7 · W2=14 · W3=21 · W4=สิ้นเดือน) ที่วันนี้อยู่ — 'YYYY-MM-DD' */
function pmWeekEnd_(day) {
  var p = String(day).split('-'), y = Number(p[0]), m = Number(p[1]), d = Number(p[2]);
  var w = Math.min(Math.floor((d - 1) / 7), 3);
  return dayKey_(new Date(y, m - 1, w < 3 ? (w + 1) * 7 : new Date(y, m, 0).getDate()));
}

/** วันตามแผนแม่บทของช่อง (เดือน m, สัปดาห์ w) = วันทำงานแรกในช่วงนั้น · ไม่เหลือวันทำงานเลยก็ใช้วันแรกของช่วง */
function pmWeekDate_(year, m, w) {
  var last = new Date(year, m, 0).getDate();
  var from = (w - 1) * 7 + 1, to = w < 4 ? w * 7 : last;
  var sat = String(cfg_('ทำงานวันเสาร์', 'ไม่')).trim() === 'ใช่';
  var hol = {};
  try { hol = holidaysOfMonth_(Utilities.formatString('%04d-%02d', year, m)) || {}; } catch (e) { hol = {}; }
  for (var d = from; d <= to; d++) {
    var dt = new Date(year, m - 1, d), dow = dt.getDay();
    if (dow === 0 || (dow === 6 && !sat) || hol[dayKey_(dt)]) continue;
    return dt;
  }
  return new Date(year, m - 1, from);
}

function pmBlankRow_() {
  var row = [];
  PMCAL_HEAD.forEach(function () { row.push(''); });
  return row;
}

/* คำนวณแผนแม่บทของปี โดยยังไม่เขียนอะไร — ปุ่มดูตัวอย่างกับปุ่มล็อกใช้ตัวเดียวกัน จะได้ตัวเลขตรงกันเป๊ะ
   1) รับรอง (adopt) ครั้งที่อยู่ในปฏิทินแล้วและวันแม่บทตกในปีนี้ — ตารางที่ออกล่วงหน้าไว้ก่อนหน้า
      วันแม่บทของครั้งที่เลื่อนมาแล้ว = วันเดิมต้นสาย (ไล่ "ชดเชยจากวันที่" ย้อนไป)
   2) เติมครั้งที่ยังไม่มีจากรอบ (วัน) ของชีต "แผน PM" — นับต่อจากครั้งล่าสุดก่อนต้นปี ไม่มีประวัติเลย
      ให้เริ่มที่ 1 ม.ค. (ส่งเป็นคำเตือน) ไม่ขยับเลี่ยงวันหยุด: วันแม่บทคือแผน ปรับตามหน้างานทีหลังด้วยการเลื่อน */
function pmMasterBuild_(year) {
  var minCycle = Number(cfg_('รอบต่ำสุดที่กางลงปฏิทิน', 7)) || 7;
  var Y = String(year), y0 = Y + '-01-01', yEnd = new Date(year, 11, 31);
  var pack = pmRows_(), i = pmIdx_(pack.head);
  var objs = pack.rows.map(function (r) { return pmObj_(r, i); });
  var byKey = {}, maxSeq = 0;
  objs.forEach(function (o) {
    byKey[o.machine + '|' + o.task.trim() + '|' + o.planned] = o;
    var m = /^PM-(\d+)$/.exec(o.id);
    if (m) maxSeq = Math.max(maxSeq, Number(m[1]));
  });
  function derive(o, n) {
    if (o.master) return o.master;
    if (!o.movedFrom) return o.planned;
    var old = byKey[o.machine + '|' + o.task.trim() + '|' + o.movedFrom];
    return old && n < 50 ? derive(old, n + 1) : o.movedFrom;
  }

  var planAll = readSheet_(SHEET_PMPLAN), cycleOf = {};
  planAll.forEach(function (r) {
    var c = Number(r['รอบ (วัน)']) || 0;
    if (r['เครื่องจักร'] && r['งาน PM'] && c > 0) cycleOf[canonical_(r['เครื่องจักร']) + '|' + String(r['งาน PM']).trim()] = c;
  });

  var adopt = [], known = {}, before = {}, hours = 0, occ = {}, nOcc = 0;   // adopt นับเป็นแถว · nOcc นับเป็น "ครั้ง" (ต้นสาย+ชดเชยรวมเป็นครั้งเดียว)
  objs.forEach(function (o, k) {
    if (!o.planned) return;
    var d = derive(o, 0), pk = o.machine + '|' + o.task.trim();
    if (d.slice(0, 4) === Y) {
      (known[pk] = known[pk] || {})[d] = true;
      if (!o.master) {
        adopt.push({ k: k, d: d, f: pmFreqOfDays_(cycleOf[pk]) });
        if (!occ[pk + '|' + d]) { occ[pk + '|' + d] = 1; nOcc++; }
        if (o.status !== PM_MOVED) hours += o.hours || 0;   // นับชั่วโมงจากแถวที่ยังมีชีวิตของสายนั้นแถวเดียว
      }
    } else if (d < y0 && o.status !== PM_SKIP && (!before[pk] || d > before[pk])) {
      before[pk] = d;
    }
  });

  var add = [], skipped = [], warnings = [], plans = 0;
  planAll
    .filter(function (r) { return r['เครื่องจักร'] && r['งาน PM'] && isActive_(r['ใช้งาน']); })
    .forEach(function (r) {
      var label = String(r['เครื่องจักร']) + ' · ' + String(r['งาน PM']);
      var cycle = Number(r['รอบ (วัน)']) || 0;
      if (cycle <= 0) { skipped.push(label + ' — ยังไม่ได้ใส่รอบ (วัน)'); return; }
      if (cycle < minCycle) { skipped.push(label + ' — รอบ ' + cycle + ' วัน สั้นกว่า ' + minCycle + ' วัน ควรใช้เช็คชีตประจำวันแทน'); return; }
      var machine;
      try { machine = assertKnownMachine_(r['เครื่องจักร']); }
      catch (e) { skipped.push(label + ' — ชื่อเครื่องไม่ตรงทะเบียน'); return; }

      var task = String(r['งาน PM']).trim(), pk = machine + '|' + task;
      var kn = known[pk] || {}, anchor = before[pk] || '';
      var last = toDate_(r['ทำครั้งล่าสุด']), lastD = last ? dayKey_(last) : '';
      if (lastD && lastD < y0 && lastD > anchor) anchor = lastD;

      var next, guard = 0;
      if (anchor) {
        next = pmAddDays_(pmParseDay_(anchor), cycle);
        while (dayKey_(next) < y0 && guard++ < 4000) next = pmAddDays_(next, cycle);
      } else if (Object.keys(kn).length) {
        next = pmParseDay_(Object.keys(kn).sort()[0]);
        while (dayKey_(pmAddDays_(next, -cycle)) >= y0 && guard++ < 4000) next = pmAddDays_(next, -cycle);
      } else {
        next = new Date(year, 0, 1);
        warnings.push(label + ' — ไม่มีวันทำครั้งล่าสุด เริ่มนับจาก 1 ม.ค.');
      }

      var n = 0;
      while (next <= yEnd) {
        var dk = dayKey_(next);
        if (!kn[dk]) {
          var row = pmBlankRow_();
          row[i['รหัส']] = 'PM-' + (++maxSeq);
          row[i['เครื่องจักร']] = machine;
          row[i['งาน PM']] = String(r['งาน PM']);
          row[i['วันที่วางแผน']] = new Date(next.getTime());
          row[i['สถานะ']] = PM_PLANNED;
          row[i['ผู้รับผิดชอบ']] = String(r['ผู้รับผิดชอบ'] || '');
          if (i['ประเภทงาน'] > -1) row[i['ประเภทงาน']] = String(r['ประเภทงาน'] || PM_KIND_DEFAULT);
          if (i['ชั่วโมงที่วางแผน'] > -1) row[i['ชั่วโมงที่วางแผน']] = Number(r['ชั่วโมงที่วางแผน']) || 0;
          row[i['วันที่ตามแผนแม่บท']] = new Date(next.getTime());
          row[i['ความถี่แผนแม่บท']] = pmFreqOfDays_(cycle);
          add.push(row);
          hours += Number(r['ชั่วโมงที่วางแผน']) || 0;
          n++;
        }
        next = pmAddDays_(next, cycle);
      }
      if (n) plans++;
    });
  return { pack: pack, i: i, adopt: adopt, add: add, count: nOcc + add.length, adopted: nOcc, hours: hours, plans: plans, skipped: skipped, warnings: warnings };
}

/* นำเข้าแผนแม่บทจากฟอร์ม FM-MT-02 (วางเป็นแถว: เครื่องจักร · งาน · ความถี่ · สัปดาห์ที่ 1-48)
   สัปดาห์ที่ n → เดือน (n-1)/4+1, W ((n-1)%4)+1 → วันแม่บท = วันทำงานแรกของสัปดาห์นั้น
   ครั้งที่มีในปฏิทินแล้ว (ชื่อเครื่อง+งานตรงกัน และวันวางแผนอยู่ในสัปดาห์นั้น) ถูกรับรองแทนการสร้างซ้ำ
   เครื่องที่ชื่อไม่ตรงทะเบียน/แถวที่ผิด ไม่ถูกข้ามเงียบ — คืนเป็นรายการให้แก้ก่อน (ตอนล็อกต้องไม่เหลือเลย) */
function pmMasterImportBuild_(year, rows) {
  var Y = String(year);
  var pack = pmRows_(), i = pmIdx_(pack.head);
  var objs = pack.rows.map(function (r) { return pmObj_(r, i); });
  var maxSeq = 0, byPlan = {};
  objs.forEach(function (o, k) {
    var m = /^PM-(\d+)$/.exec(o.id);
    if (m) maxSeq = Math.max(maxSeq, Number(m[1]));
    if (o.planned && !o.master && o.planned.slice(0, 4) === Y) (byPlan[o.machine + '|' + o.task.trim()] = byPlan[o.machine + '|' + o.task.trim()] || []).push(k);
  });

  var adopt = [], add = [], errors = [], unmatched = {}, used = {}, seenKey = {}, nOcc = 0, hrs = 0;
  (rows || []).forEach(function (r, n) {
    var line = n + 1, task = String((r && r.task) || '').trim();
    var freq = String((r && r.freq) || '').trim();
    var weeks = (r && r.weeks) || [];
    var machine;
    try { machine = assertKnownMachine_(r && r.machine); }
    catch (e) { unmatched[String((r && r.machine) || '')] = true; return; }
    if (!task) { errors.push({ row: line, message: 'ไม่มีชื่องาน' }); return; }
    if (PM_FREQS.indexOf(freq) < 0) { errors.push({ row: line, message: 'ความถี่ "' + freq + '" ไม่อยู่ในรายการ (' + PM_FREQS.join(' · ') + ')' }); return; }
    var key = machine + '|' + task + '|' + freq;
    if (seenKey[key]) { errors.push({ row: line, message: 'ซ้ำกับแถวก่อนหน้า (เครื่อง + งาน + ความถี่เดียวกัน)' }); return; }
    seenKey[key] = true;
    var ws = [];
    for (var j = 0; j < weeks.length; j++) {
      var w = Number(weeks[j]);
      if (!(w >= 1 && w <= 48) || Math.floor(w) !== w) { errors.push({ row: line, message: 'สัปดาห์ที่ "' + weeks[j] + '" ต้องเป็นเลข 1-48' }); ws = null; break; }
      if (ws.indexOf(w) < 0) ws.push(w);
    }
    if (!ws) return;
    if (!ws.length) { errors.push({ row: line, message: 'ไม่มีสัปดาห์ที่วางแผน' }); return; }
    ws.sort(function (a, b) { return a - b; }).forEach(function (wk) {
      var m = Math.floor((wk - 1) / 4) + 1, w = (wk - 1) % 4 + 1;
      var dt = pmWeekDate_(year, m, w), dk = dayKey_(dt), end = pmWeekEnd_(dk), start = dayKey_(new Date(year, m - 1, (w - 1) * 7 + 1));
      nOcc++;
      var cand = (byPlan[machine + '|' + task] || []).filter(function (k) {
        return !used[k] && objs[k].planned >= start && objs[k].planned <= end;
      })[0];
      if (cand !== undefined) { used[cand] = true; adopt.push({ k: cand, d: objs[cand].planned, f: freq }); return; }
      var row = pmBlankRow_();
      row[i['รหัส']] = 'PM-' + (++maxSeq);
      row[i['เครื่องจักร']] = machine;
      row[i['งาน PM']] = String(r.task).trim();
      row[i['วันที่วางแผน']] = dt;
      row[i['สถานะ']] = PM_PLANNED;
      row[i['ผู้รับผิดชอบ']] = String(r.owner || '');
      if (i['ประเภทงาน'] > -1) row[i['ประเภทงาน']] = PM_KIND_DEFAULT;
      if (i['ชั่วโมงที่วางแผน'] > -1) row[i['ชั่วโมงที่วางแผน']] = Number(r.hours) || 0;
      hrs += Number(r.hours) || 0;
      row[i['วันที่ตามแผนแม่บท']] = new Date(dt.getTime());
      row[i['ความถี่แผนแม่บท']] = freq;
      add.push(row);
    });
  });
  var outside = 0;
  objs.forEach(function (o, k) { if (o.planned && !o.master && !used[k] && o.planned.slice(0, 4) === Y) outside++; });
  return { pack: pack, i: i, adopt: adopt, add: add, count: nOcc, adopted: adopt.length, hours: hrs, plans: 0,
           skipped: [], warnings: [], errors: errors, unmatched: Object.keys(unmatched).sort(), outside: outside };
}

/** เขียนแผนแม่บทลงชีต + บันทึกว่าล็อก — ผู้เรียกต้องถือล็อกสคริปต์แล้วและตรวจแล้วว่าปียังไม่ล็อก */
function pmMasterCommit_(user, year, b) {
  if (deptStations_(user)) {
    var touched = b.add.map(function (r) { return r[b.i['เครื่องจักร']]; })
      .concat(b.adopt.map(function (a) { return b.pack.rows[a.k][b.i['เครื่องจักร']]; }));
    requireApproveMachines_(user, touched, 'การล็อกแผนแม่บท');
  }
  var col = b.i['วันที่ตามแผนแม่บท'], fcol = b.i['ความถี่แผนแม่บท'];
  if (col === undefined || col < 0 || fcol === undefined || fcol < 0) {
    throw new Error('ชีต "ตาราง PM" ยังไม่มีคอลัมน์แผนแม่บท — รัน upgradeSheet() ก่อน');
  }
  var sh = b.pack.sheet;
  if (b.adopt.length) {
    var dv = b.pack.rows.map(function (r) { return [r[col] === undefined ? '' : r[col]]; });
    var fv = b.pack.rows.map(function (r) { return [r[fcol] === undefined ? '' : r[fcol]]; });
    b.adopt.forEach(function (a) { dv[a.k][0] = pmParseDay_(a.d); if (a.f) fv[a.k][0] = a.f; });
    sh.getRange(2, col + 1, dv.length, 1).setValues(dv);
    sh.getRange(2, fcol + 1, fv.length, 1).setValues(fv);
  }
  if (b.add.length) sh.getRange(sh.getLastRow() + 1, 1, b.add.length, PMCAL_HEAD.length).setValues(b.add);
  SpreadsheetApp.flush();

  // บันทึกการล็อกเป็นขั้นสุดท้าย — ถ้าสองขั้นบนพัง จะไม่มีปีที่ "ล็อกแล้วแต่ไม่มีข้อมูล" และกดซ้ำได้
  var ms = pmMasterSheet_(true);
  ms.getRange(ms.getLastRow() + 1, 1, 1, PMMASTER_HEAD.length)
    .setValues([[year, new Date(), user.name, b.count, b.hours]]);
  SpreadsheetApp.flush();
}

/** ดูตัวอย่างก่อนล็อก — ไม่เขียนอะไรลงชีต */
function apiPmMasterPreview(token, year) {
  requireAuth_(token, 'LEAD');
  year = pmYearArg_(year);
  var lk = pmLockedYears_()[String(year)] || null;
  if (lk) return { ok: true, year: year, locked: lk };
  var b = pmMasterBuild_(year);
  return { ok: true, year: year, locked: null, adopt: b.adopted, add: b.add.length,
           count: b.count, hours: b.hours, plans: b.plans,
           skipped: b.skipped, warnings: b.warnings };
}

/** ออกแผนแม่บทของปีแล้วล็อก — ผู้จัดการเท่านั้น และล็อกแล้วแก้ไม่ได้ (นี่คือจุดที่ออดิทอ้างอิง) */
function apiPmMasterLock(token, year) {
  var user = requireAuth_(token, 'ADMIN');
  year = pmYearArg_(year);
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  var b;
  try {
    if (pmLockedYears_()[String(year)]) throw new Error('แผนแม่บทปี ' + year + ' ล็อกไปแล้ว — แก้ไม่ได้');
    b = pmMasterBuild_(year);
    if (!b.count) throw new Error('ไม่มีรายการสำหรับแผนแม่บทปี ' + year + ' — ตรวจชีต "แผน PM" ว่ามีรอบ (วัน) และชื่อเครื่องตรงทะเบียน');
    pmMasterCommit_(user, year, b);
  } finally {
    lock.releaseLock();
  }
  clearCache();
  writeAudit_('ล็อกแผนแม่บท PM ปี ' + year, b.count + ' ครั้ง (รับรองของเดิม ' + b.adopted + ' · เพิ่มใหม่ ' + b.add.length + ')',
              [{ field: 'แผนแม่บท PM ' + year, oldValue: '(ยังไม่มี)', newValue: 'ล็อกแล้ว ' + b.count + ' ครั้ง / ' + b.hours + ' ชม.' }], user.name);
  return { ok: true, year: year, count: b.count, adopted: b.adopted, added: b.add.length,
           hours: b.hours, skipped: b.skipped, warnings: b.warnings };
}

/** แกนการนำเข้า/ส่งแผนแม่บทเข้าปฏิทิน — ใช้ร่วมกันทั้งการนำเข้าจากฟอร์มและการส่งร่างในระบบ
    commit=false ดูตัวอย่าง (หัวหน้างานขึ้นไป) · commit=true ล็อกจริง (ผู้จัดการเท่านั้น) */
function pmImportRun_(token, year, rows, commit, label) {
  var user = requireAuth_(token, commit ? 'ADMIN' : 'LEAD');
  year = pmYearArg_(year);
  if (!Array.isArray(rows) || !rows.length) throw new Error('ไม่มีแถวให้นำเข้า');
  if (rows.length > 600) throw new Error('นำเข้าได้ครั้งละไม่เกิน 600 แถว (ส่งมา ' + rows.length + ')');
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  var b, res;
  try {
    if (pmLockedYears_()[String(year)]) throw new Error('แผนแม่บทปี ' + year + ' ล็อกไปแล้ว — แก้ไม่ได้');
    b = pmMasterImportBuild_(year, rows);
    res = { ok: true, year: year, committed: false, count: b.count, adopted: b.adopted, added: b.add.length,
            outside: b.outside, unmatched: b.unmatched, errors: b.errors };
    if (!commit) return res;
    if (b.unmatched.length || b.errors.length) {
      throw new Error('ยังมีเครื่องที่ชื่อไม่ตรงทะเบียน ' + b.unmatched.length + ' ชื่อ และแถวผิด ' + b.errors.length + ' แถว — แก้ให้หมดก่อนล็อก');
    }
    pmMasterCommit_(user, year, b);
    res.committed = true;
  } finally {
    lock.releaseLock();
  }
  clearCache();
  writeAudit_(label.replace('{Y}', year), b.count + ' ครั้ง (รับรองของเดิม ' + b.adopted + ' · เพิ่มใหม่ ' + b.add.length + ')',
              [{ field: 'แผนแม่บท PM ' + year, oldValue: '(ยังไม่มี)', newValue: 'ล็อกแล้ว ' + b.count + ' ครั้ง' }], user.name);
  return res;
}

/** นำเข้าแผนแม่บทจากฟอร์ม FM-MT-02 — commit=false ดูตัวอย่าง (หัวหน้างานขึ้นไป) · commit=true ล็อกจริง (ผู้จัดการเท่านั้น) */
function apiPmMasterImport(token, year, rows, commit) {
  requireAuth_(token, commit ? 'ADMIN' : 'LEAD');
  return pmImportRun_(token, year, rows, commit, 'นำเข้าแผนแม่บท PM ปี {Y} จากฟอร์ม FM-MT-02');
}

/* ═══════════ ร่างแผนแม่บท (ตั้งแผนประจำปีในระบบ) ═══════════
   งานประจำปีของฝ่ายซ่อมบำรุง: ต้นปีตั้ง Master plan ก่อน — เลือกเครื่องจักร เพิ่ม "หัวข้อใหญ่" (ไม่ลงรายละเอียด)
   กำหนดความถี่ + สัปดาห์เริ่มต้น แล้วส่งเข้าปฏิทิน (ล็อก) ปฏิทินค่อยเลื่อนตามหน้างานทีหลัง

   ร่างเก็บแยกเป็นของแต่ละปีในชีต 'ร่างแผนแม่บท' (1 แถว = 1 หัวข้อของ 1 เครื่อง) แก้ได้จนกว่าจะล็อก
   สัปดาห์ที่วางจากความถี่ + สัปดาห์เริ่ม: ทุก 1 สัปดาห์ = ทุกช่อง · 2 สัปดาห์ = เว้น 1 ช่อง · 1 เดือน = ทุก 4 ช่อง
   (W เดิมของเดือนถัดไป) · 3 เดือน = ทุก 12 ช่อง · 6 เดือน = ทุก 24 ช่อง · 1 ปี = ครั้งเดียว — ตรงกับรูปแบบในฟอร์ม FM-MT-02
   ส่งเข้าปฏิทินใช้ทางเดียวกับการนำเข้าจากฟอร์ม (pmMasterImportBuild_) จึงได้กติกาเดียวกันทุกข้อ */
var SHEET_PMDRAFT = 'ร่างแผนแม่บท';
var PMDRAFT_HEAD = ['ปี', 'เครื่องจักร', 'หัวข้อ', 'ความถี่', 'เริ่มสัปดาห์ที่', 'ผู้รับผิดชอบ', 'ชั่วโมง'];
var PM_FREQ_STEP = [1, 2, 4, 12, 24, 48];     // ขนานกับ PM_FREQS: ระยะห่างเป็น "ช่องสัปดาห์"
var PMDRAFT_TASK_MAX = 120;

/** ความถี่ + ช่องเริ่ม (1-48) → รายการช่องสัปดาห์ที่ต้องทำ */
function pmDraftWeeks_(freq, start) {
  var k = PM_FREQS.indexOf(String(freq));
  var s = Math.floor(Number(start));
  if (k < 0) throw new Error('ความถี่ "' + freq + '" ไม่อยู่ในรายการ');
  if (!(s >= 1 && s <= 48)) throw new Error('สัปดาห์เริ่มต้นต้องเป็นเลข 1-48');
  var out = [];
  for (var w = s; w <= 48; w += PM_FREQ_STEP[k]) out.push(w);
  return out;
}

function pmDraftSheet_(create) {
  var ss = ss_();
  var sh = ss.getSheetByName(SHEET_PMDRAFT);
  if (!sh && create) {
    sh = ss.insertSheet(SHEET_PMDRAFT);
    sh.getRange(1, 1, 1, PMDRAFT_HEAD.length).setValues([PMDRAFT_HEAD]).setFontWeight('bold').setBackground('#e8fbf1');
    sh.setFrozenRows(1);
  }
  return sh;
}

/** แถวร่างของปีนั้น — เรียงตามลำดับที่ลงข้อมูล (ลำดับในชีต) ซึ่งเป็นลำดับที่ฟอร์มจะพิมพ์ */
function pmDraftRows_(year) {
  var sh = pmDraftSheet_(false), out = [];
  if (!sh || sh.getLastRow() < 2) return out;
  sh.getRange(2, 1, sh.getLastRow() - 1, PMDRAFT_HEAD.length).getValues().forEach(function (r) {
    if (String(r[0]).trim() !== String(year)) return;
    out.push({ machine: canonical_(r[1]), task: String(r[2] || '').trim(), freq: String(r[3] || ''),
               start: Number(r[4]) || 1, owner: String(r[5] || ''), hours: Number(r[6]) || 0 });
  });
  return out;
}

/** ร่างของปี + สถานะล็อก + มีแผนแม่บทปีก่อนให้ใช้เป็นตั้งต้นไหม */
function apiPmDraftGet(token, year) {
  requireAuth_(token, 'LEAD');
  year = pmYearArg_(year);
  var locks = pmLockedYears_(), prev = locks[String(year - 1)] || null;
  return { year: year, locked: locks[String(year)] || null, rows: pmDraftRows_(year),
           prev: prev ? { year: year - 1, count: prev.count } : null };
}

/** ตรวจรายการหัวข้อของเครื่องเดียว — คืนแถวที่ล้างช่องว่างแล้ว หรือโยน error ภาษาคน */
function pmDraftCheck_(machine, items) {
  var m = assertKnownMachine_(machine), seen = {}, out = [];
  if (!Array.isArray(items)) throw new Error('รายการหัวข้อไม่ถูกต้อง');
  if (items.length > 100) throw new Error('หนึ่งเครื่องมีหัวข้อได้ไม่เกิน 100 รายการ');
  items.forEach(function (it, n) {
    var task = String((it && it.task) || '').replace(/\s+/g, ' ').trim();
    if (!task) throw new Error('แถวที่ ' + (n + 1) + ': ยังไม่ได้ใส่หัวข้อ');
    if (task.length > PMDRAFT_TASK_MAX) throw new Error('แถวที่ ' + (n + 1) + ': หัวข้อยาวเกิน ' + PMDRAFT_TASK_MAX + ' ตัวอักษร (ไม่ต้องลงรายละเอียด)');
    var freq = String((it && it.freq) || ''), start = Number(it && it.start);
    pmDraftWeeks_(freq, start);                                  // ตรวจความถี่/สัปดาห์เริ่มด้วยตัวเดียวกับตอนส่งเข้าปฏิทิน
    var hours = it && it.hours !== '' && it.hours != null ? Number(it.hours) : 0;
    if (isNaN(hours) || hours < 0 || hours > 999) throw new Error('แถวที่ ' + (n + 1) + ': ชั่วโมงต้องเป็นตัวเลข 0-999');
    var key = task + '|' + freq;
    if (seen[key]) throw new Error('แถวที่ ' + (n + 1) + ': หัวข้อ "' + task + '" ความถี่ ' + freq + ' ซ้ำกับแถวก่อนหน้า');
    seen[key] = true;
    out.push([m, task, freq, Math.floor(start), String((it && it.owner) || '').trim().slice(0, 60), hours]);
  });
  return { machine: m, rows: out };
}

/** บันทึกหัวข้อทั้งหมดของเครื่องเดียว (ทับของเดิมของเครื่องนั้นในปีนั้น) — ส่งรายการว่าง = ล้างเครื่องนี้ออกจากร่าง */
function apiPmDraftSave(token, year, machine, items) {
  var user = requireAuth_(token, 'LEAD');
  year = pmYearArg_(year);
  var ck = pmDraftCheck_(machine, items);
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  var dropped = 0;
  try {
    if (pmLockedYears_()[String(year)]) throw new Error('แผนแม่บทปี ' + year + ' ล็อกไปแล้ว — แก้ร่างไม่ได้');
    var sh = pmDraftSheet_(true);
    if (sh.getLastRow() > 1) {
      var vals = sh.getRange(2, 1, sh.getLastRow() - 1, PMDRAFT_HEAD.length).getValues();
      for (var r = vals.length - 1; r >= 0; r--) {        // ลบจากล่างขึ้นบน กันเลขแถวเลื่อน
        if (String(vals[r][0]).trim() === String(year) && canonical_(vals[r][1]) === ck.machine) { sh.deleteRow(r + 2); dropped++; }
      }
    }
    if (ck.rows.length) {
      var lines = ck.rows.map(function (x) { return [year, x[0], x[1], x[2], x[3], x[4], x[5]]; });
      sh.getRange(sh.getLastRow() + 1, 1, lines.length, PMDRAFT_HEAD.length).setValues(lines);
    }
    SpreadsheetApp.flush();
  } finally {
    lock.releaseLock();
  }
  writeAudit_('แก้ร่างแผนแม่บท ' + year, ck.machine + ' · ' + ck.rows.length + ' หัวข้อ (เดิม ' + dropped + ')', [], user.name);
  return { ok: true, saved: ck.rows.length, replaced: dropped };
}

/** เขียนร่างของปีนี้ทับทั้งปี (ปีอื่นไม่แตะ) — items = {machine, task, freq, first, owner, hours} · เรียกภายใน lock แล้วเท่านั้น */
function pmDraftReplaceYear_(year, items) {
  var sh = pmDraftSheet_(true);
  if (sh.getLastRow() > 1) {
    var vals = sh.getRange(2, 1, sh.getLastRow() - 1, PMDRAFT_HEAD.length).getValues();
    for (var r = vals.length - 1; r >= 0; r--) if (String(vals[r][0]).trim() === String(year)) sh.deleteRow(r + 2);
  }
  if (items.length) {
    var lines = items.map(function (g) { return [year, g.machine, g.task, g.freq, g.first, g.owner, g.hours]; });
    sh.getRange(sh.getLastRow() + 1, 1, lines.length, PMDRAFT_HEAD.length).setValues(lines);
  }
  SpreadsheetApp.flush();
  return items.length;
}

/** ตั้งต้นร่างปีนี้จากแผนแม่บทที่ล็อกแล้วของปีก่อน: หัวข้อ/ความถี่/ชั่วโมง/ผู้รับผิดชอบเดิม สัปดาห์เริ่ม = สัปดาห์แรกที่เคยวางไว้
   ร่างของปีนี้ไม่ว่างต้องยืนยันทับ (replace=true) — กันกดพลาดแล้วงานที่ตั้งไว้หาย */
function apiPmDraftSeedLast(token, year, replace) {
  var user = requireAuth_(token, 'LEAD');
  year = pmYearArg_(year);
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  var n = 0;
  try {
    var locks = pmLockedYears_();
    if (locks[String(year)]) throw new Error('แผนแม่บทปี ' + year + ' ล็อกไปแล้ว — แก้ร่างไม่ได้');
    if (!locks[String(year - 1)]) throw new Error('ปี ' + (year - 1) + ' ยังไม่มีแผนแม่บทที่ล็อกแล้วให้ใช้เป็นตั้งต้น');
    if (pmDraftRows_(year).length && !replace) throw new Error('ร่างปี ' + year + ' มีหัวข้ออยู่แล้ว — ต้องยืนยันทับ');

    var Y = String(year - 1), pack = pmRows_(), i = pmIdx_(pack.head), by = {}, order = [];
    pack.rows.forEach(function (r) {
      var o = pmObj_(r, i);
      if (!o.master || o.master.slice(0, 4) !== Y) return;
      var k = o.machine + '|' + o.task.trim() + '|' + o.freq;
      if (!by[k]) { by[k] = { machine: o.machine, task: o.task.trim(), freq: o.freq, first: 99, owner: '', hours: 0, id: Infinity, alive: false }; order.push(k); }
      var g = by[k], m = Number(o.master.slice(5, 7)), d = Number(o.master.slice(8, 10));
      g.first = Math.min(g.first, (m - 1) * 4 + Math.min(Math.floor((d - 1) / 7), 3) + 1);
      if (o.status !== PM_SKIP) g.alive = true;               // ทุกครั้งถูกยกเลิก (เช่น เครื่องเลิกใช้) = ไม่ยกไปปีหน้า
      if (o.owner && !g.owner) g.owner = o.owner;
      if (o.hours > g.hours) g.hours = o.hours;
      var idn = Number((/\d+/.exec(o.id) || [Infinity])[0]);
      if (idn < g.id) g.id = idn;
    });
    var items = order.map(function (k) { return by[k]; })
      .filter(function (g) { return g.alive && PM_FREQS.indexOf(g.freq) > -1; })      // ไม่มีป้ายความถี่ = ไม่เดาให้ ต้องตั้งเอง
      .sort(function (a, b) { return a.id - b.id; });
    n = pmDraftReplaceYear_(year, items);
  } finally {
    lock.releaseLock();
  }
  writeAudit_('ตั้งต้นร่างแผนแม่บท ' + year + ' จากปี ' + (year - 1), n + ' หัวข้อ', [], user.name);
  return { ok: true, seeded: n };
}

/** ตั้งต้นร่างปีนี้จากชีต "แผน PM" (รอบเป็นวัน → ความถี่ในฟอร์ม · วันครั้งแรกของปี → สัปดาห์เริ่ม) แทนการกางแล้วล็อกเลย
   ผู้ใช้แก้หัวข้อ/ความถี่/สัปดาห์ในตัวแก้ร่างได้ก่อนส่งเข้าปฏิทิน · รอบที่ไม่ตรงความถี่ในฟอร์มเป๊ะ (เช่น 60 วัน) ปัดเป็นความถี่ใกล้สุด
   ครั้งที่อยู่ในปฏิทินแล้วนับด้วย (ช่วยหาสัปดาห์เริ่ม) · งานที่หาความถี่ไม่ได้ส่งกลับใน skipped ให้ตั้งเอง · ร่างปีนี้ไม่ว่างต้องยืนยันทับ (replace=true) */
function apiPmDraftSeedSheet(token, year, replace) {
  var user = requireAuth_(token, 'LEAD');
  year = pmYearArg_(year);
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  var items = [], skipped = [], warnings = [];
  try {
    if (pmLockedYears_()[String(year)]) throw new Error('แผนแม่บทปี ' + year + ' ล็อกไปแล้ว — แก้ร่างไม่ได้');
    if (pmDraftRows_(year).length && !replace) throw new Error('ร่างปี ' + year + ' มีหัวข้ออยู่แล้ว — ต้องยืนยันทับ');
    var b = pmMasterBuild_(year), i = b.i, by = {}, order = [];
    function put(machine, task, freq, day, owner, hours) {
      var k = machine + '|' + task + '|' + freq;
      if (!by[k]) { by[k] = { machine: machine, task: task, freq: freq, days: [], owner: '', hours: 0 }; order.push(k); }
      var g = by[k];
      g.days.push(day);
      if (owner && !g.owner) g.owner = owner;
      if (hours > g.hours) g.hours = hours;
    }
    b.add.forEach(function (r) {
      put(r[i['เครื่องจักร']], String(r[i['งาน PM']]).trim(), String(r[i['ความถี่แผนแม่บท']] || ''), dayKey_(r[i['วันที่ตามแผนแม่บท']]),
          String(r[i['ผู้รับผิดชอบ']] || ''), Number(r[i['ชั่วโมงที่วางแผน']]) || 0);
    });
    var noFreq = {}, noFreqOrder = [];
    b.adopt.forEach(function (a) {
      var o = pmObj_(b.pack.rows[a.k], i);
      if (a.f) return put(o.machine, o.task.trim(), a.f, a.d, o.owner, o.hours || 0);
      var k = o.machine + '|' + o.task.trim();                    // ไม่อยู่ในชีตแผน PM → เดาความถี่จากระยะห่างของวัน
      if (!noFreq[k]) { noFreq[k] = { machine: o.machine, task: o.task.trim(), days: [], owner: '', hours: 0 }; noFreqOrder.push(k); }
      noFreq[k].days.push(a.d);
      if (o.owner && !noFreq[k].owner) noFreq[k].owner = o.owner;
      if ((o.hours || 0) > noFreq[k].hours) noFreq[k].hours = o.hours || 0;
    });
    noFreqOrder.forEach(function (k) {
      var g = noFreq[k], f = pmGuessFreq_(g.days);
      if (f) put(g.machine, g.task, f, g.days.slice().sort()[0], g.owner, g.hours);
      else skipped.push(g.machine + ' · ' + g.task + ' — ไม่มีรอบในชีตแผน PM และมีครั้งเดียวในปฏิทิน จึงเดาความถี่ไม่ได้ ตั้งเองในร่าง');
    });
    order.forEach(function (k) {
      var g = by[k], first = g.days.slice().sort()[0], m = Number(first.slice(5, 7)), d = Number(first.slice(8, 10));
      items.push({ machine: g.machine, task: g.task, freq: g.freq, owner: g.owner, hours: g.hours,
                   first: (m - 1) * 4 + Math.min(Math.floor((d - 1) / 7), 3) + 1 });
    });
    skipped = b.skipped.concat(skipped);
    warnings = b.warnings;
    pmDraftReplaceYear_(year, items);
  } finally {
    lock.releaseLock();
  }
  writeAudit_('ตั้งต้นร่างแผนแม่บท ' + year + ' จากชีตแผน PM', items.length + ' หัวข้อ · ข้าม ' + skipped.length, [], user.name);
  return { ok: true, seeded: items.length, skipped: skipped, warnings: warnings };
}

/** ส่งร่างเข้าปฏิทิน — commit=false ดูตัวอย่าง (หัวหน้างานขึ้นไป) · commit=true ล็อกจริง (ผู้จัดการเท่านั้น) */
function apiPmDraftPublish(token, year, commit) {
  requireAuth_(token, commit ? 'ADMIN' : 'LEAD');
  year = pmYearArg_(year);
  var rows = pmDraftRows_(year).map(function (d) {
    return { machine: d.machine, task: d.task, freq: d.freq, weeks: pmDraftWeeks_(d.freq, d.start), owner: d.owner, hours: d.hours };
  });
  if (!rows.length) throw new Error('ร่างปี ' + year + ' ยังไม่มีหัวข้อ — เลือกเครื่องแล้วเพิ่มหัวข้อก่อน');
  return pmImportRun_(token, year, rows, commit, 'ส่งร่างแผนแม่บท PM ปี {Y} เข้าปฏิทิน');
}

/* เดาความถี่ของงานที่ไม่มีป้ายความถี่ (แถวรับรองจากปฏิทินเก่าที่ไม่อยู่ในชีตแผน) จากระยะห่างกลางของวันแม่บท */
function pmGuessFreq_(dates) {
  if (dates.length < 2) return '';
  var gaps = [];
  dates.slice().sort().forEach(function (d, k, a) { if (k) gaps.push(pmDayNum_(d) - pmDayNum_(a[k - 1])); });
  gaps.sort(function (a, b) { return a - b; });
  return pmFreqOfDays_(gaps[Math.floor(gaps.length / 2)]);
}

/** แผนแม่บทของปี เทียบกับที่เกิดขึ้นจริง รายครั้ง — หน้าที่ออดิทเปิดดู (อ่านอย่างเดียว ทุกบทบาทรวม DCC) */
function apiPmMaster(token, year) {
  var viewer = requireAuth_(token, undefined, true);
  if (viewer.role === 'TV') throw new Error('บัญชี TV ไม่มีสิทธิ์ดูหน้านี้');   // จอทีวีไม่ใช่หน้าของออดิท
  year = pmYearArg_(year);
  var Y = String(year), locks = pmLockedYears_(), lk = locks[Y] || null;
  var pack = pmRows_(), i = pmIdx_(pack.head), today = dayKey_(new Date());
  var groups = {}, extra = [];
  pack.rows.forEach(function (r) {
    var o = pmObj_(r, i);
    if (!o.planned) return;
    if (o.master) {
      if (o.master.slice(0, 4) !== Y) return;
      // ความถี่อยู่ในกุญแจด้วย: งานเดียวกันมีตรวจทุกสัปดาห์ + ทุก 3 เดือนในสัปดาห์เดียวกันได้ เป็นคนละครั้ง
      var k = o.machine + '|' + o.task.trim() + '|' + o.freq + '|' + o.master;
      (groups[k] = groups[k] || []).push(o);
    } else if (lk && o.planned.slice(0, 4) === Y) {
      extra.push(o);
    }
  });

  var items = Object.keys(groups).map(function (k) {
    var g = groups[k].sort(function (a, b) { return a.planned.localeCompare(b.planned); });
    var moved = g.filter(function (x) { return x.status === PM_MOVED; });
    var live = g.filter(function (x) { return x.status !== PM_MOVED; });
    var cur = live.length ? live[live.length - 1] : g[g.length - 1];
    var reasons = moved.map(function (x) { return x.reason; }).filter(Boolean);
    if (cur.status === PM_SKIP && cur.reason) reasons.push(cur.reason);
    var base = g.filter(function (x) { return x.hours > 0; })[0] || cur;   // แถวชดเชยของสายเก่าไม่มีชั่วโมง — ใช้ของแถวที่มี
    return { id: cur.id, machine: cur.machine, task: cur.task, kind: base.kind, hours: base.hours,
             owner: cur.owner, master: cur.master, due: pmWeekEnd_(cur.master), freq: cur.freq,
             planned: cur.planned, actual: cur.actual,
             status: cur.status, ticketId: cur.ticketId, moves: moved.length,
             shift: pmDayNum_(cur.planned) - pmDayNum_(cur.master), reasons: reasons };
  }).sort(function (a, b) {
    return a.master.localeCompare(b.master) || a.machine.localeCompare(b.machine) || a.task.localeCompare(b.task);
  });

  // ป้ายความถี่ที่ว่าง → เดาจากระยะห่างของวันแม่บทในงานเดียวกัน
  var datesOf = {};
  items.forEach(function (x) { if (!x.freq) (datesOf[x.machine + '|' + x.task.trim()] = datesOf[x.machine + '|' + x.task.trim()] || []).push(x.master); });
  items.forEach(function (x) { if (!x.freq) x.freq = pmGuessFreq_(datesOf[x.machine + '|' + x.task.trim()]); });

  var act = items.filter(function (x) { return x.status !== PM_SKIP; });
  var done = act.filter(function (x) { return x.status === PM_DONE; });
  var onMaster = done.filter(function (x) { return x.actual && x.actual <= x.due; });
  var open = act.filter(function (x) { return x.status !== PM_DONE; });
  extra.sort(function (a, b) { return a.planned.localeCompare(b.planned) || a.machine.localeCompare(b.machine); });
  return {
    year: year, locked: lk, lockedYears: Object.keys(locks).sort(), items: items,
    extra: extra.map(function (x) {
      return { id: x.id, machine: x.machine, task: x.task, kind: x.kind, hours: x.hours,
               planned: x.planned, actual: x.actual, status: x.status };
    }),
    summary: {
      total: items.length, active: act.length, done: done.length, onMaster: onMaster.length,
      shifted: items.filter(function (x) { return x.moves > 0; }).length,
      cancelled: items.length - act.length,
      overdue: open.filter(function (x) { return x.planned < today; }).length,
      hours: act.reduce(function (a, x) { return a + (x.hours || 0); }, 0),
      extra: extra.length,
      // ทำทันแผนแม่บทกี่ % = เสร็จ "ไม่เกินสัปดาห์ของวันแม่บท" ÷ ครั้งที่ไม่ถูกยกเลิก (เลื่อนไปสัปดาห์อื่นแล้วทำ = ไม่นับ)
      rate: act.length ? Math.round(onMaster.length / act.length * 100) : null,
      doneRate: act.length ? Math.round(done.length / act.length * 100) : null
    }
  };
}

/* ═══════════ ความคิดเห็นต่อฝ่ายซ่อมบำรุง ═══════════
   เก็บสองทาง เพราะคนสองกลุ่มพูดคนละจังหวะกัน

   1) คะแนนตอนกดตรวจรับงาน — ทุกใบที่ปิดต้องผ่านจุดนี้อยู่แล้ว 100%
      ได้ผลตอบรับผูกกับงานจริงว่าใบไหน เครื่องไหน ใครซ่อม
   2) เมนูแนะนำ/ติชม — สำหรับเรื่องที่ไม่ผูกกับใบไหนเป็นพิเศษ
      เช่น "อยากให้มีช่างประจำกะดึก" ซึ่งไม่มีทางโผล่จากข้อ 1

   ทั้งสองทางลงชีตเดียวกัน จะได้นับรวมเป็นภาพเดียวไม่ต้องไปไล่อ่านสองที่ */

var SHEET_FEEDBACK = 'ความคิดเห็น';
var FEEDBACK_HEAD  = ['ประทับเวลา', 'ประเภท', 'คะแนน', 'เรื่อง', 'รายละเอียด',
                      'ผู้ให้ความเห็น', 'แผนก', 'เลขที่ใบแจ้งซ่อม'];
var FEEDBACK_TYPES = ['ชมเชย', 'เสนอแนะ', 'ติชม / ร้องเรียน'];
/* เลี้ยงเบียร์ = ความคิดเห็นอีกประเภท ไม่ใช่ชีตใหม่
   ชีต "ความคิดเห็น" มีช่องครบอยู่แล้ว และ Dashboard ของหัวหน้าก็อ่านชีตนี้อยู่แล้ว
   แยกชีตใหม่แปลว่าต้องเขียน ต้องอ่าน ต้องกันแถวบวม และต้องทำหน้าจอใหม่ เพื่อของที่มีอยู่แล้ว

   แต่ไม่อยู่ใน FEEDBACK_TYPES เพราะนั่นคือรายการชิปบนฟอร์ม
   ถ้าใส่รวมไป จะมีชิป "เลี้ยงเบียร์ช่าง" โผล่คู่กับ "ติชม / ร้องเรียน" ซึ่งคนละจังหวะกัน

   ชื่อช่างเก็บในช่อง "เรื่อง" ตรง ๆ ไม่ได้เพิ่มคอลัมน์ใหม่ — ใบประเภทนี้ไม่มีหัวข้อเรื่องอื่นให้เก็บ
   การนับยอดรายคนจึงเป็นแค่การจัดกลุ่มตามช่องเดิม ไม่ต้องไล่เติมคอลัมน์ให้ชีตเก่า */
var FEEDBACK_BEER  = 'เลี้ยงเบียร์ช่าง';
var BEER_TEAM      = 'ทั้งทีมซ่อมบำรุง';
var FEEDBACK_MAX   = 2000;

/** สร้างให้เองถ้ายังไม่มี — คนที่อัปเกรดจากเวอร์ชันก่อนจะได้ไม่ต้องรัน setup() ซ้ำ */
function fbSheet_() {
  var ss = ss_();
  var sh = ss.getSheetByName(SHEET_FEEDBACK);
  if (!sh) {
    sh = ss.insertSheet(SHEET_FEEDBACK);
    sh.getRange(1, 1, 1, FEEDBACK_HEAD.length).setValues([FEEDBACK_HEAD])
      .setFontWeight('bold').setBackground('#e8fbf1');
    sh.setFrozenRows(1);
  }
  return sh;
}

function writeFeedback_(row) {
  var sh = fbSheet_();
  sh.getRange(sh.getLastRow() + 1, 1, 1, FEEDBACK_HEAD.length).setValues([[
    new Date(),
    row.type,
    row.rating || '',
    truncate_(row.subject || ''),
    deFormula_(String(row.detail || '').slice(0, FEEDBACK_MAX)),
    truncate_(row.by || ''),
    truncate_(row.dept || ''),
    String(row.ticketId || '')
  ]]);
}

/* ผู้แจ้งไม่ต้องล็อกอิน เหมือนกับการแจ้งซ่อมและตรวจรับงาน
   บังคับแผนกแต่ไม่บังคับชื่อ — บังคับชื่อเมื่อไหร่ คนจะไม่กล้าติ เหลือแต่คำชม
   ซึ่งเท่ากับไม่ได้ข้อมูลอะไรเลย ส่วนแผนกยังพอไล่ต้นตอได้ถ้าเจอเรื่องหนัก */
function apiSendFeedback(payload) {
  payload = payload || {};
  var type = String(payload.type || '').trim();
  var beer = type === FEEDBACK_BEER;
  if (!beer && FEEDBACK_TYPES.indexOf(type) === -1) throw new Error('กรุณาเลือกประเภทความคิดเห็น');

  var subject = String(payload.subject || '').trim();
  if (!subject) throw new Error(beer ? 'กรุณาเลือกช่างที่จะเลี้ยง' : 'กรุณากรอกหัวข้อเรื่อง');
  /* เลี้ยงเบียร์ไม่บังคับแผนก — เป็นการขอบคุณ ไม่ใช่เรื่องร้องเรียนที่ต้องตามกลับไปหาต้นเรื่อง
     การบังคับกรอกเพิ่มอีกช่องในจังหวะแบบนี้ คือจังหวะที่คนกดปิดหน้าต่างทิ้ง */
  var dept = String(payload.dept || '').trim();
  if (!beer && !dept) throw new Error('กรุณาเลือกแผนกของผู้ให้ความเห็น');

  var rating = Number(payload.rating) || 0;
  if (rating && (rating < 1 || rating > 5)) throw new Error('คะแนนต้องอยู่ระหว่าง 1–5');

  writeFeedback_({
    type: type, rating: rating, subject: subject,
    detail: payload.detail, by: payload.by, dept: dept, ticketId: ''
  });
  SpreadsheetApp.flush();

  writeAudit_('รับความคิดเห็น', type, [], String(payload.by || 'ไม่ระบุชื่อ'));
  if (type === FEEDBACK_TYPES[2]) {
    sendMail_(cfg_('อีเมลหัวหน้า', ''), 'ความคิดเห็นถึงฝ่ายซ่อมบำรุง — ' + type,
      '<p><b>' + esc_(subject) + '</b></p><p>' + esc_(String(payload.detail || '')) + '</p>' +
      '<p>จาก: ' + esc_(String(payload.by || 'ไม่ระบุชื่อ')) + ' · ' + esc_(dept) + '</p>');
  }
  return { ok: true };
}

/** อ่านได้เฉพาะหัวหน้างานขึ้นไป — ความเห็นที่ไม่ลงชื่อต้องไม่กลายเป็นของสาธารณะ */
function apiGetFeedback(token) {
  requireAuth_(token, 'LEAD');
  var sh = fbSheet_();
  if (sh.getLastRow() < 2) return [];
  var vals = sh.getDataRange().getValues();
  var head = vals.shift();
  var idx = {};
  FEEDBACK_HEAD.forEach(function (h) { idx[h] = head.indexOf(h); });

  return vals.filter(function (r) { return r[idx['ประเภท']]; }).map(function (r) {
    return {
      at: iso_(toDate_(r[idx['ประทับเวลา']])),
      type: String(r[idx['ประเภท']]),
      rating: Number(r[idx['คะแนน']]) || 0,
      subject: String(r[idx['เรื่อง']] || ''),
      detail: String(r[idx['รายละเอียด']] || ''),
      by: String(r[idx['ผู้ให้ความเห็น']] || ''),
      dept: String(r[idx['แผนก']] || ''),
      ticketId: String(r[idx['เลขที่ใบแจ้งซ่อม']] || '')
    };
  }).sort(function (a, b) { return String(b.at).localeCompare(String(a.at)); });
}

/* ═══════════ พารามิเตอร์เครื่องจักร — อ่านอย่างเดียว ═══════════
   CMMS เป็นแค่ "หน้าต่าง" ของโปรเจค ระบบบันทึกพารามิเตอร์เครื่องจักร
   ช่างยังกรอกที่ระบบนั้นเหมือนเดิม โมดูลนี้ไม่มีคำสั่งเขียนแม้แต่บรรทัดเดียว

   ตั้ง Script Property: PARAM_SHEET_ID = Spreadsheet ID ของโปรเจคนั้น
   บัญชีที่รัน CMMS ต้องเปิดไฟล์นั้นได้ (แชร์แบบ "ผู้มีสิทธิ์อ่าน" ก็พอ)

   เราไม่ได้เป็นคนออกแบบชีตปลายทาง จึงเดาหัวคอลัมน์จากชื่อที่พบบ่อย
   และรองรับสองทรงที่เจอจริง:
     long  — แถวละหนึ่งค่า   (… | พารามิเตอร์ | ค่า | …)
     wide  — แถวละหนึ่งกะ แล้วแตกคอลัมน์ตามพารามิเตอร์ (ทรงของ Google Form)
   เดาไม่ถูกให้ทับด้วยชีต "ตั้งค่า" ของ CMMS ไม่ต้องแก้โค้ด — ดู apiParamPeek() */

var PARAM_ALIAS = {
  date:    ['วันที่', 'วันที่บันทึก', 'วันที่ตรวจ', 'date', 'ประทับเวลา', 'timestamp'],
  shift:   ['กะ', 'ช่วงเวลา', 'รอบ', 'shift', 'round'],
  machine: ['เครื่องจักร', 'ชื่อเครื่อง', 'เครื่อง', 'machine'],
  param:   ['พารามิเตอร์', 'รายการตรวจ', 'รายการ', 'หัวข้อ', 'parameter'],
  value:   ['ค่าที่วัดได้', 'ผลการวัด', 'ค่าที่อ่านได้', 'ค่า', 'value', 'reading'],
  by:      ['ผู้บันทึก', 'ผู้กรอก', 'ผู้ตรวจ', 'ชื่อผู้บันทึก', 'by', 'operator'],
  note:    ['หมายเหตุ', 'note', 'remark'],
  data:    ['data', 'ค่าที่วัดทั้งหมด'],
  status:  ['สถานะ', 'สถานะเครื่อง', 'status'],
  time:    ['time', 'เวลา']
};

/* ทับการเดาได้ที่ชีต "ตั้งค่า" — ใส่ชื่อหัวคอลัมน์จริงลงไปตรง ๆ */
var PARAM_CFG = {
  sheet:   'ชีตพารามิเตอร์',
  date:    'คอลัมน์วันที่พารามิเตอร์',
  shift:   'คอลัมน์กะพารามิเตอร์',
  machine: 'คอลัมน์เครื่องจักรพารามิเตอร์',
  param:   'คอลัมน์ชื่อพารามิเตอร์',
  value:   'คอลัมน์ค่าพารามิเตอร์',
  by:      'คอลัมน์ผู้บันทึกพารามิเตอร์',
  note:    'คอลัมน์หมายเหตุพารามิเตอร์',
  data:    'คอลัมน์ค่ารวมพารามิเตอร์'
};

function paramSS_() {
  var id = prop_('PARAM_SHEET_ID');
  return id ? SpreadsheetApp.openById(id) : ss_();
}

/* ไฟล์จริงของโรงงานแยกชีตตามตระกูลเครื่อง — "Data" (Extruder) · "Data UV" · "Data Cut-Slot"
   อ่านแค่ชีตเดียวจะเห็นเครื่องแค่กลุ่มเดียว แล้วอีกสองกลุ่มหายไปเงียบ ๆ โดยไม่มี error
   จึงรวมทุกชีตที่หน้าตาเป็นชีตบันทึก และกันชีตพิกัด/กราฟออกไป */
function paramLogSheets_() {
  var ss = paramSS_();
  var want = String(cfg_(PARAM_CFG.sheet, '')).trim();
  if (want) {
    var one = ss.getSheetByName(want);
    if (!one) throw new Error('ไม่พบชีต "' + want + '" ในไฟล์พารามิเตอร์');
    return [one];
  }
  var out = ss.getSheets().filter(function (sh) {
    var n = sh.getName().toLowerCase();
    if (n.indexOf('std') > -1 || n.indexOf('พิกัด') > -1 || n.indexOf('spec') > -1) return false;
    if (n.indexOf('chart') > -1 || n.indexOf('กราฟ') > -1 || n === 'machines') return false;
    return sh.getLastRow() > 1;
  });
  return out.length ? out : [ss.getSheets()[0]];
}

/** ชีตแรกที่เป็นชีตบันทึก — ส่วนที่ยังอ่านทีละชีตอยู่ใช้ตัวนี้ */
function paramLogSheet_() {
  var ss = paramSS_();
  var want = String(cfg_(PARAM_CFG.sheet, '')).trim();
  if (want) {
    var sh = ss.getSheetByName(want);
    if (!sh) throw new Error('ไม่พบชีต "' + want + '" ในไฟล์พารามิเตอร์');
    return sh;
  }
  var all = ss.getSheets();
  for (var i = 0; i < all.length; i++) {
    var n = all[i].getName().toLowerCase();
    /* ชีตบันทึกของโปรเจคต้นทางชื่อ "Logs" ซึ่งไม่มีคำว่าพารามิเตอร์อยู่เลย
       ถ้าไม่ใส่ไว้ ตัวเดาจะไปหยิบชีตแรกของไฟล์ซึ่งคือ Machines แล้วอ่านไม่ออกทั้งหน้า */
    if (n === 'logs' || n === 'log' || n === 'บันทึก') return all[i];
    if (n.indexOf('พารามิเตอร์') > -1 || n.indexOf('parameter') > -1 || n.indexOf('param') > -1) {
      if (n.indexOf('พิกัด') === -1 && n.indexOf('spec') === -1) return all[i];
    }
  }
  return all[0];       // ไฟล์ที่มีชีตเดียวคือกรณีที่เจอบ่อยที่สุด
}

/** หาคอลัมน์: ค่าที่ตั้งเองมาก่อน → ชื่อตรงเป๊ะ → ชื่อที่มีคำนั้นอยู่ข้างใน */
function pickCol_(low, aliases, override) {
  var i;
  if (override) {
    i = low.indexOf(String(override).trim().toLowerCase());
    if (i > -1) return i;
  }
  for (i = 0; i < aliases.length; i++) {
    var j = low.indexOf(aliases[i]);
    if (j > -1) return j;
  }
  for (i = 0; i < aliases.length; i++) {
    for (var k = 0; k < low.length; k++) {
      if (low[k] && low[k].indexOf(aliases[i]) > -1) return k;
    }
  }
  return -1;
}

function paramMap_(head) {
  var low = head.map(function (h) { return String(h || '').trim().toLowerCase(); });
  var m = {};
  Object.keys(PARAM_ALIAS).forEach(function (k) {
    m[k] = pickCol_(low, PARAM_ALIAS[k], cfg_(PARAM_CFG[k], ''));
  });
  /* ทรงที่สาม — kv: ค่าที่วัดได้ทุกตัวอยู่ในเซลล์ "data" เซลล์เดียว เป็น "key=value;key=value"
     โปรเจคต้นทางออกแบบแบบนี้เพื่อประหยัดเซลล์ (8 เซลล์ต่อการบันทึก แทน 29)
     และเพิ่มฟิลด์ใหม่ได้โดยไม่ต้องเพิ่มคอลัมน์ ราคาที่จ่ายคือ Pivot ตรง ๆ ไม่ได้
     ต้องมีคนกางออกก่อน ซึ่งคือหน้าที่ของ adapter ตัวนี้

     ชื่อที่คนอ่านรู้เรื่อง ค่ามาตรฐาน และเกณฑ์ ± ไม่ได้อยู่ในแถวบันทึก
     ต้องไปอ่านจากชีต Machines ของไฟล์เดียวกัน — ดู paramDefs_() */
  m.data = pickCol_(low, PARAM_ALIAS.data, cfg_(PARAM_CFG.data, ''));
  m.layout = m.data > -1 ? 'kv'
           : (m.param > -1 && m.value > -1) ? 'long' : 'wide';
  if (m.layout === 'wide') {
    var used = [m.date, m.shift, m.machine, m.by, m.note];
    m.cols = [];
    for (var i = 0; i < head.length; i++) {
      if (head[i] && used.indexOf(i) === -1) m.cols.push(i);
    }
  }
  return m;
}

/** ส่องชีตปลายทางว่าระบบเห็นอะไร — ใช้ตอนตั้งค่าครั้งแรกหรือเวลาข้อมูลไม่ขึ้น */
function apiParamPeek(token) {
  requireAuth_(token, 'LEAD');
  var ss = paramSS_();
  var sh = paramLogSheet_();
  var head = sh.getLastRow() ? sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0] : [];
  var m = paramMap_(head);
  var named = {};
  ['date', 'shift', 'machine', 'param', 'value', 'by', 'note'].forEach(function (k) {
    named[k] = m[k] > -1 ? String(head[m[k]]) : '(ไม่เจอ)';
  });
  return {
    file: ss.getName(),
    external: !!prop_('PARAM_SHEET_ID'),
    sheets: ss.getSheets().map(function (x) { return x.getName(); }),
    using: sh.getName(),
    rows: Math.max(0, sh.getLastRow() - 1),
    headers: head.map(String),
    layout: m.layout,
    matched: named,
    paramColumns: m.layout === 'wide'
      ? m.cols.map(function (i) { return String(head[i]); }) : []
  };
}

/** พิกัดของทรง kv — โปรเจคต้นทางเก็บเป็น std กับเกณฑ์ ± ไม่ได้เก็บเป็นช่วง min/max
    แปลงเป็นช่วงตรงนี้ทีเดียว ตารางกับกราฟเดิมจะได้ตัดสินผ่าน/ไม่ผ่านได้โดยไม่ต้องรู้เรื่อง std */
function paramLimitsKv_() {
  var defs = paramDefs_(), out = [];
  Object.keys(defs).forEach(function (id) {
    var d = defs[id], lab = paramLabels_(d);
    Object.keys(d.std).forEach(function (k) {
      var t = Number(d.std[k]);
      if (!isFinite(t)) return;
      var tol = kvTolFor_(d.tol, k);
      out.push({
        machine: canonical_(id), param: lab[k] ? lab[k].label : k, unit: '',
        min: t - tol, target: t, max: t + tol
      });
    });
  });
  return out;
}

/** พิกัดมาตรฐาน — มีก็ใช้ ไม่มีก็แสดงค่าดิบไปโดยไม่ต้องบ่น */
function paramLimits_() {
  var kv = paramLimitsKv_();
  if (kv.length) return kv;
  var ss = paramSS_();
  var sh = null, all = ss.getSheets();
  for (var i = 0; i < all.length; i++) {
    var n = all[i].getName().toLowerCase();
    if (n.indexOf('พิกัด') > -1 || n.indexOf('spec') > -1 || n.indexOf('มาตรฐาน') > -1) { sh = all[i]; break; }
  }
  if (!sh || sh.getLastRow() < 2) return [];

  var vals = sh.getDataRange().getValues();
  var head = vals.shift();
  var low = head.map(function (h) { return String(h || '').trim().toLowerCase(); });
  var iM = pickCol_(low, PARAM_ALIAS.machine, ''),
      iP = pickCol_(low, PARAM_ALIAS.param, ''),
      iU = pickCol_(low, ['หน่วย', 'unit'], ''),
      iLo = pickCol_(low, ['ค่าต่ำสุด', 'ต่ำสุด', 'min'], ''),
      iTg = pickCol_(low, ['ค่ามาตรฐาน', 'มาตรฐาน', 'target'], ''),
      iHi = pickCol_(low, ['ค่าสูงสุด', 'สูงสุด', 'max'], '');
  if (iM === -1 || iP === -1) return [];

  return vals.filter(function (r) { return r[iM] && r[iP]; }).map(function (r) {
    return {
      machine: canonical_(r[iM]), param: String(r[iP]).trim(),
      unit: iU > -1 ? String(r[iU] || '') : '',
      min: iLo > -1 ? numOrBlank_(r[iLo]) : '',
      target: iTg > -1 ? numOrBlank_(r[iTg]) : '',
      max: iHi > -1 ? numOrBlank_(r[iHi]) : ''
    };
  });
}

function numOrBlank_(v) {
  if (v === '' || v === null || v === undefined) return '';
  var n = Number(v);
  return isNaN(n) ? '' : n;
}

function paramStatus_(v, lo, hi) {
  if (lo !== '' && v < Number(lo)) return 'ต่ำกว่าพิกัด';
  if (hi !== '' && v > Number(hi)) return 'สูงกว่าพิกัด';
  return 'ปกติ';
}

/* ─────────── นิยามเครื่องจักรจากโปรเจคต้นทาง (ชีต Machines) ───────────
   สี่ฟังก์ชันแรกยกมาจาก Code.gs ของโปรเจคระบบบันทึกพารามิเตอร์ตรง ๆ
   ตั้งใจไม่เขียนใหม่ให้ "สวยกว่า" เพราะถ้าตีความ std/tol ต่างจากต้นทางแม้นิดเดียว
   สองระบบจะบอกว่าค่าเดียวกันผ่าน/ไม่ผ่านคนละอย่าง ซึ่งแย่กว่าไม่มีหน้านี้เลย */

var PARAM_SHEET_DEFS = 'Machines';

function kvParse_(str) {
  var out = {};
  String(str == null ? '' : str).split(';').forEach(function (pair) {
    var i = pair.indexOf('=');
    if (i > 0) out[pair.slice(0, i).trim()] = pair.slice(i + 1).trim();
  });
  return out;
}

/** "#กลุ่ม;z1:ZONE 1:num" เป็น [{group:'กลุ่ม', fields:[{key,label,type}]}] */
function kvFields_(spec) {
  var groups = [], cur = null;
  String(spec == null ? '' : spec).split(';').forEach(function (tok) {
    tok = tok.trim();
    if (!tok) return;
    if (tok.charAt(0) === '#') {
      cur = { group: tok.slice(1).trim(), fields: [] };
      groups.push(cur);
      return;
    }
    if (!cur) { cur = { group: 'พารามิเตอร์', fields: [] }; groups.push(cur); }
    var a = tok.split(':');
    cur.fields.push({ key: a[0].trim(), label: (a[1] || a[0]).trim(), type: (a[2] || 'num').trim() });
  });
  return groups;
}

/** เกณฑ์ ± รับได้ทั้ง "10" (ทั้งเครื่อง) และ "z1=10;*=5" (รายฟิลด์ + ค่าตั้งต้น) */
function kvTol_(v) {
  var str = String(v === 0 ? '0' : (v == null ? '' : v)).trim();
  if (str.indexOf('=') < 0) return { all: Number(str) || 0, by: {} };
  var by = kvParse_(str);
  return { all: Number(by['*']) || 0, by: by };
}

function kvTolFor_(tol, key) {
  var t = tol.by[key];
  return (t === undefined || t === '') ? tol.all : (Number(t) || 0);
}

/** ค่าหลุดเมื่อ |ค่าที่วัด − std| > tol ของฟิลด์นั้น — ฟิลด์ที่ไม่มี std คือไม่ได้เฝ้า */
function kvCheck_(values, std, tol) {
  return Object.keys(std || {}).filter(function (k) {
    var a = Number(values[k]), t = Number(std[k]);
    return values[k] !== undefined && values[k] !== '' && isFinite(a) && isFinite(t) &&
           Math.abs(a - t) > kvTolFor_(tol, k);
  }).map(function (k) {
    return { key: k, actual: Number(values[k]), std: Number(std[k]), tol: kvTolFor_(tol, k) };
  });
}

/* ═══ พิกัดมาตรฐาน ═══
   ไฟล์ต้นทางมีชีต "Std.parameter" อยู่แล้ว เป็นทรง long หนึ่งแถว = หนึ่งพารามิเตอร์ของหนึ่งเครื่อง
   เดิมหน้านี้เปิดดูค่าได้แต่ตัดสินผ่าน/ไม่ผ่านไม่ได้ เพราะ std ว่าง

   หัวคอลัมน์อ่านจากหัวตาราง ไม่นับตำแหน่ง เพราะชีตนี้คนของโรงงานแก้เอง สลับคอลัมน์เมื่อไรก็ได้
   ยังคงอ่านอย่างเดียว ไม่มีคำสั่งเขียนกลับไปที่ไฟล์ต้นทางแม้แต่บรรทัดเดียว */
/* เว็บแอป "EXTRUSION MONITOR & CONTROL" ที่ช่างใช้ลงค่าจริง
   วางเป็นค่าตั้งต้นแบบเดียวกับลิงก์ระบบ Stock อะไหล่ — ชีต "ตั้งค่า" ยังทับได้เสมอ
   เพราะ URL ของ Apps Script เปลี่ยนทุกครั้งที่กด New deployment
   ก่อนหน้านี้ค่าตั้งต้นเป็นค่าว่าง ปุ่ม "ลงค่า" จึงซ่อนตัวเองทุกที่จนไม่มีใครเห็น */
/* ใส่ URL เว็บแอปบันทึกพารามิเตอร์ของคุณตรงนี้ หรือกรอกที่ชีต "ตั้งค่า" ก็ได้
   ว่างไว้ = ปุ่ม "ลงค่า" ซ่อนตัวเอง ดีกว่าปุ่มที่กดแล้วไปหน้า 404 */
var PARAM_FORM_URL = '';

/* ไฟล์ของโรงงานมีชีตพิกัดสองใบที่คนละทรงกัน และจะมีใบที่สามได้อีกเรื่อย ๆ
     Std.parameter — ทรงกว้าง ของ Extrusion ขึ้นทะเบียนไว้ตั้งแต่แรก
     Std.fields    — ทรงยาว ของเครื่องที่เหลือ วิศวกรแก้เองได้จากหน้าเว็บ
   ของเดิมคืนใบแรกที่เจอแล้วหยุด เครื่องที่พิกัดอยู่ในใบหลังจึงไม่มีพิกัดเลย
   ทั้งที่กรอกไว้เรียบร้อย — คืนทุกใบแล้วเอามารวมกันแทน */
function paramStdSheets_() {
  var all;
  try { all = paramSS_().getSheets(); } catch (e) { return []; }
  return all.filter(function (sh) {
    var n = sh.getName().toLowerCase();
    return (n.indexOf('std') > -1 || n.indexOf('พิกัด') > -1 || n.indexOf('spec') > -1) &&
           sh.getLastRow() > 1;
  });
}

/* ═══ ชีตพิกัดทรงกว้าง ═══
   ไฟล์จริงของโรงงาน (ชีต "Std.parameter") เก็บแถวละหนึ่งเครื่อง แล้วแตกคอลัมน์ตามจุดวัด
     Machine | STD Z1 … STD Z7 | STD T-Die Z1 … STD T-Die Z7 | หมายเหตุ
   ตัวอ่านทรงยาวข้างล่างมองไม่เห็นเลย เพราะไม่มีคอลัมน์ "ชื่อพารามิเตอร์" ให้จับ
   แล้วมันคืนค่าว่างทั้งก้อน — ผลคือหน้าพารามิเตอร์ดูค่าได้ แต่ตัดสินผ่าน/ไม่ผ่าน
   ไม่ได้สักเครื่อง ทั้งที่โรงงานขึ้นทะเบียนพิกัดไว้กับผู้ตรวจเรียบร้อยแล้ว

   ชื่อจุดวัดในชีตพิกัดกับในชีตบันทึกคนละคนตั้ง ต้องแปลงให้ตรงกันตรงนี้
     STD Z<n>        ->  ZONE <n>    บาร์เรล Extruder
     STD T-Die Z<n>  ->  MOLD <n>    หัว T-Die
   ชื่ออื่นแค่ตัดคำว่า STD ออกแล้วใช้ตามเดิม ไฟล์ของสายงานอื่นจะได้ไม่ต้องมาแก้โค้ด */
function paramStdName_(h) {
  var s = String(h || '').trim().replace(/^std\s*/i, '').trim();
  var m = /^t[\s-]*die\s*z\s*(\d+)$/i.exec(s);
  if (m) return 'MOLD ' + m[1];
  m = /^z\s*(\d+)$/i.exec(s);
  if (m) return 'ZONE ' + m[1];
  return s;
}

function paramStdWide_(vals, raw, cM) {
  var out = {}, cols = [], cNote = -1;
  raw.forEach(function (h, i) {
    if (i === cM) return;
    if (/^\s*std\b/i.test(String(h || ''))) { cols.push({ i: i, key: paramStdName_(h) }); return; }
    var n = String(h || '').trim().toLowerCase();
    if (cNote < 0 && (n === 'หมายเหตุ' || n === 'note' || n === 'remark' || n.indexOf('tol') === 0)) {
      cNote = i;
    }
  });
  if (!cols.length) return out;

  vals.forEach(function (r) {
    var id = String(r[cM] || '').trim();
    if (!id) return;
    /* "บวก - ลบ ไม่เกิน 10องศา" -> 10 · ไม่มีตัวเลขก็ปล่อย 0 ซึ่ง kvCheck_ แปลว่า
       ต้องตรงเป๊ะ แล้วจะฟ้องรัวทุกแถว — ตั้งใจให้เป็นแบบนั้น เพราะพิกัดที่ไม่มีเกณฑ์
       คือพิกัดที่ยังกรอกไม่เสร็จ ควรเห็นว่าผิดดีกว่าเงียบ */
    var raw2 = cNote > -1 ? String(r[cNote] || '') : '';
    var tol = Number((raw2.replace(/[^0-9.]/g, ' ').trim().split(/\s+/)[0]) || NaN);
    var d = out[id] || (out[id] = { std: {}, tol: { all: isFinite(tol) ? tol : 0, by: {} } });
    cols.forEach(function (c) {
      var v = r[c.i];
      if (v === '' || v === null || v === undefined) return;
      var n = Number(v);
      /* 0 = เครื่องรุ่นนี้ไม่มีจุดวัดนั้น (EXT1 ไม่มี Z6 Z7 · EXT2 ไม่มี Z7)
         ไม่ใช่พิกัดศูนย์องศา อ่านตรง ๆ จะกลายเป็น 0±10 แล้วฟ้องว่าหลุดสเปกทุกแถว
         ซึ่งแย่กว่าไม่ฟ้องเลย เพราะพอฟ้องมั่วแล้วคนจะเลิกเชื่อทั้งหน้า */
      if (!isFinite(n) || n === 0) return;
      d.std[c.key] = n;
    });
  });
  return out;
}

/* "EXT3-110" ในชีตบันทึก กับ "EXT3" ในชีตพิกัด คือเครื่องเดียวกัน
   ชีตพิกัดเขียนแค่รุ่น ชีตบันทึกเขียนรุ่นต่อด้วยขนาดสกรู ตัดตั้งแต่ตัวคั่นแรกแล้วเทียบ
   ใช้เป็นทางสุดท้ายหลังเทียบตรงตัวและเทียบแบบไม่สนตัวพิมพ์ไม่เจอแล้วเท่านั้น */
function paramBase_(s) {
  return String(s || '').trim().toLowerCase().split(/[-–—\s]/)[0];
}

/** { เครื่อง: { std: {พารามิเตอร์: ค่า}, tol: {all, by} } } — ไม่มีชีตก็คืนว่าง */
function paramStd_() {
  /* รวมทุกใบ ใบหลังทับใบหน้าเป็นรายช่อง ไม่ใช่ทับทั้งเครื่อง
     Std.fields ถูกแก้ทีหลังและเป็นของที่วิศวกรตั้งเอง จึงควรชนะค่าตั้งต้นจากฟอร์ม
     แต่ชนะเฉพาะช่องที่กรอกไว้จริง ช่องที่เว้นว่างต้องไม่ไปล้างของเดิมทิ้ง */
  var out = {};
  paramStdSheets_().forEach(function (sh) {
    var one = paramStdOne_(sh);
    Object.keys(one).forEach(function (id) {
      var d = out[id] || (out[id] = { std: {}, tol: { all: 0, by: {} } });
      Object.keys(one[id].std).forEach(function (k) { d.std[k] = one[id].std[k]; });
      Object.keys(one[id].tol.by).forEach(function (k) { d.tol.by[k] = one[id].tol.by[k]; });
      if (one[id].tol.all) d.tol.all = one[id].tol.all;
    });
  });
  return out;
}

function paramStdOne_(sh) {
  var out = {};
  if (!sh) return out;
  var vals = sh.getDataRange().getValues();
  var raw = vals.shift().map(function (h) { return String(h || '').trim(); });
  var head = raw.map(function (h) { return h.toLowerCase(); });
  var col = function (names) {
    for (var j = 0; j < names.length; j++)
      for (var i = 0; i < head.length; i++)
        if (head[i] === names[j] || head[i].indexOf(names[j]) === 0) return i;
    return -1;
  };
  var cM = col(['machine', 'เครื่อง', 'รหัส']);
  var cP = col(['param', 'พารามิเตอร์', 'หัวข้อ', 'จุดวัด']);
  var cS = col(['std', 'มาตรฐาน', 'ค่ากลาง']);
  var cT = col(['tol', 'เกณฑ์', 'พิกัด']);
  var cLo = col(['min', 'ต่ำสุด']);
  var cHi = col(['max', 'สูงสุด']);
  if (cM < 0) return out;
  if (cP < 0) return paramStdWide_(vals, raw, cM);   // ไม่มีคอลัมน์ชื่อจุดวัด = ทรงกว้าง

  vals.forEach(function (r) {
    var id = String(r[cM] || '').trim(), p = String(r[cP] || '').trim();
    if (!id || !p) return;
    /* ช่องว่างคือ "ไม่ได้กำหนด" ไม่ใช่ศูนย์ — Number('') คืน 0 ซึ่งจะกลายเป็นพิกัด 0±0 */
    var cell = function (c) {
      if (c < 0 || r[c] === '' || r[c] === null || r[c] === undefined) return NaN;
      return Number(r[c]);
    };
    var s = cell(cS), t = cell(cT);
    /* บางช่องเขียนเป็น min/max แทน std/± — แปลงเป็นกึ่งกลาง ± ครึ่งช่วง
       เพราะ kvCheck_ ตัดสินด้วย |ค่า − std| > tol ตัวเดียว ไม่รู้จักช่วง */
    if (!isFinite(s) && cLo > -1 && cHi > -1) {
      var lo = cell(cLo), hi = cell(cHi);
      if (isFinite(lo) && isFinite(hi) && hi >= lo) { s = (lo + hi) / 2; t = (hi - lo) / 2; }
    }
    if (!isFinite(s)) return;                  // ไม่มีค่ามาตรฐาน = ไม่ได้เฝ้าช่องนี้
    var d = out[id] || (out[id] = { std: {}, tol: { all: 0, by: {} } });
    d.std[p] = s;
    if (isFinite(t)) d.tol.by[p] = t;
  });
  return out;
}

/** เติมพิกัดลงนิยามเครื่อง — ชื่อเทียบแบบไม่สนตัวพิมพ์
    ชีตพิกัดกับหัวคอลัมน์ของชีตบันทึกเป็นคนละคนพิมพ์ "Zone 1" กับ "ZONE 1" คืออันเดียวกัน */
function paramApplyStd_(defs) {
  var std;
  try { std = paramStd_(); } catch (e) { return defs; }
  var ids = Object.keys(std);
  if (!ids.length) return defs;
  var byLow = {}, byBase = {};
  ids.forEach(function (k) {
    byLow[k.toLowerCase()] = std[k];
    var b = paramBase_(k);
    if (b && !byBase[b]) byBase[b] = std[k];   // ชนกันให้ตัวแรกชนะ อย่าเดามั่ว
  });

  Object.keys(defs).forEach(function (id) {
    var src = std[id] || byLow[String(id).toLowerCase()] || byBase[paramBase_(id)];
    if (!src) return;
    var d = defs[id], low = {};
    (d.groups || []).forEach(function (grp) {
      (grp.fields || []).forEach(function (fl) { low[String(fl.key).toLowerCase()] = fl.key; });
    });
    Object.keys(src.std).forEach(function (p) {
      var key = low[p.toLowerCase()] || p;
      d.std[key] = src.std[p];
      if (src.tol.by[p] !== undefined) d.tol.by[key] = src.tol.by[p];
    });
  });
  return defs;
}

/* ═══ เช็คลิสต์พารามิเตอร์ (ถอดจากฟอร์ม ISO) ═══
   ไฟล์ต้นทางมีแต่หัวคอลัมน์ดิบ "ZONE 1" "AMP." ซึ่งพอเอามาเรียงเป็นหน้าจอแล้ว
   ช่างมองไม่ออกว่าอันไหนคือจุดไหนบนเครื่อง และไม่รู้ว่าช่องไหนเป็นสวิตช์ ช่องไหนเครื่องแสดงเอง

   ของพวกนี้อยู่ในฟอร์ม ISO (FM-MT-10 ถึง FM-MT-23) ไม่ได้อยู่ในชีตข้อมูล
   จึงถอดมาเก็บไว้ที่ชีตของ CMMS เอง — ไม่ไปแตะไฟล์ต้นทางซึ่งเป็นอ่านอย่างเดียว

   ชีตนี้กำหนด "หน้าตา" อย่างเดียว ไม่ใช่เจ้าของค่า ค่ายังมาจากไฟล์ต้นทางเสมอ
   ส่วนพิกัด ถ้า Std.parameter ของต้นทางมี ให้ของต้นทางชนะ — เขาคือคนขึ้นทะเบียนกับผู้ตรวจ */
var PARAM_SHEET_CHECK = 'เช็คลิสต์พารามิเตอร์';
var CHECK_HEAD = ['เครื่อง', 'ฟอร์ม', 'รหัสเครื่องจักร', 'กลุ่ม', 'ลำดับ', 'ป้าย', 'key',
                  'ชนิด', 'std', 'min', 'max', 'หน่วย', 'tol', 'หมายเหตุ'];

/** { ชื่อเครื่อง: { form, groups: [{group, fields:[...]}] } } — ไม่มีชีตก็คืนค่าว่าง */
/** ไฟล์พารามิเตอร์เป็นเจ้าของเช็คลิสต์ (ฟอร์มถูกสร้างจากที่นั่น) — มีที่นั่นก็อ่านที่นั่น ไม่มีค่อยใช้ชีตของ CMMS เอง
    เปิดไฟล์นั้นไม่ได้ (ไม่มีสิทธิ์/ID ผิด) ก็ถอยกลับมาใช้ของ CMMS ไม่ให้หน้าพารามิเตอร์ล่ม */
function paramChecklistSheet_() {
  var own = null;
  try { own = paramSS_().getSheetByName(PARAM_SHEET_CHECK); } catch (e) { own = null; }
  return own && own.getLastRow() > 1 ? own : ss_().getSheetByName(PARAM_SHEET_CHECK);
}

function paramChecklist_() {
  var sh = paramChecklistSheet_();
  var out = {};
  if (!sh || sh.getLastRow() < 2) return out;

  var vals = sh.getDataRange().getValues();
  var head = vals.shift().map(function (h) { return String(h || '').trim(); });
  var ix = {};
  head.forEach(function (h, i) { ix[h] = i; });
  if (ix['เครื่อง'] === undefined || ix['ป้าย'] === undefined) return out;

  var get = function (r, name) {
    var i = ix[name];
    return i === undefined ? '' : String(r[i] === null || r[i] === undefined ? '' : r[i]).trim();
  };

  vals.forEach(function (r) {
    var mc = get(r, 'เครื่อง');
    if (!mc) return;
    var m = out[mc] || (out[mc] = { form: '', code: '', groups: [], index: {} });
    if (!m.form) m.form = get(r, 'ฟอร์ม');
    if (!m.code) m.code = get(r, 'รหัสเครื่องจักร');

    var gname = get(r, 'กลุ่ม') || 'พารามิเตอร์';
    var grp = m.index[gname];
    if (!grp) {
      grp = m.index[gname] = { group: gname, fields: [] };
      m.groups.push(grp);
    }

    var kind = get(r, 'ชนิด') || 'num';
    var std = get(r, 'std'), lo = get(r, 'min'), hi = get(r, 'max'), tol = get(r, 'tol');
    /* เขียน min/max แทน std/± ก็ได้ — แปลงเป็นกึ่งกลาง ± ครึ่งช่วง เหมือนชีต Std.parameter */
    if (std === '' && lo !== '' && hi !== '' && Number(hi) >= Number(lo)) {
      std = String((Number(lo) + Number(hi)) / 2);
      tol = String((Number(hi) - Number(lo)) / 2);
    }
    grp.fields.push({
      key: get(r, 'key') || get(r, 'ป้าย'),
      label: get(r, 'ป้าย'),
      type: kind,
      unit: get(r, 'หน่วย'),
      std: std === '' ? '' : Number(std),
      tol: tol === '' ? '' : Number(tol),
      note: get(r, 'หมายเหตุ')
    });
  });

  Object.keys(out).forEach(function (k) { delete out[k].index; });
  return out;
}

/** จับช่องในเช็คลิสต์เข้ากับคอลัมน์จริงในชีตบันทึก — เทียบ key ก่อน แล้วค่อยเทียบป้าย
    ทั้งคู่ไม่สนตัวพิมพ์ เพราะคนเขียนฟอร์มกับคนตั้งหัวคอลัมน์เป็นคนละคน */
function paramMatchKey_(fl, seen) {
  /* ฟอร์มที่สร้างจาก Google Form ตั้งหัวคอลัมน์เป็น "กลุ่ม [หัวข้อ]" เหมือนฟอร์มเช็คชีต
     จึงลองเทียบกับชื่อที่ถอดวงเล็บออกแล้วด้วย ไม่งั้นย้ายมาใช้ฟอร์มเมื่อไรจับคู่ไม่ติดสักช่อง */
  var tries = [fl.key, fl.label];
  var strip = function (t) {
    var d = checkItemHead_(t);
    return d ? d.label : '';
  };
  Object.keys(seen).forEach(function (k) {
    if (k.charAt(0) === '\u0000') return;
    var lab = strip(k);
    if (lab && (lab === fl.label || lab === fl.key)) tries.push(k);
  });
  for (var i = 0; i < tries.length; i++) {
    var t = String(tries[i] || '').trim();
    if (!t) continue;
    if (seen[t]) return t;
    var low = seen['\u0000' + t.toLowerCase()];
    if (low) return low;
  }
  return '';
}

/** เอาโครงจากเช็คลิสต์มาแทนโครงที่อนุมานจากหัวคอลัมน์
    คอลัมน์ในชีตบันทึกที่ไม่มีในเช็คลิสต์ ต้องไม่หายไป — ไปอยู่กลุ่มท้ายสุดแทน
    ถ้าปล่อยให้หาย ช่างจะเห็นหน้าจอครบสวยทั้งที่ค่าบางตัวถูกซ่อน */
function paramApplyChecklist_(defs) {
  var cl;
  try { cl = paramChecklist_(); } catch (e) { return defs; }
  if (!Object.keys(cl).length) return defs;
  var byLow = {}, byCanon = {};
  Object.keys(cl).forEach(function (k) {
    byLow[k.toLowerCase()] = cl[k];
    /* ชื่อในเช็คลิสต์มาจากฟอร์ม ISO ("Extrusion 80") ไม่ใช่ชื่อในทะเบียน ("Extrusion 1 - 80")
       ต้องแปลงทั้งสองฝั่งก่อนเทียบ ไม่งั้นรวมไม่ติดแล้วขึ้นการ์ดสองใบของเครื่องเดียวกัน */
    var c = paramCmmsName_(k, k);
    if (c) byCanon[c.toLowerCase()] = cl[k];
  });

  Object.keys(defs).forEach(function (id) {
    var d = defs[id];
    var cm = paramCmmsName_(id, d.name);
    var src = cl[id] || byLow[String(id).toLowerCase()];
    if (!src && cm) src = cl[cm] || byLow[cm.toLowerCase()] || byCanon[cm.toLowerCase()];
    if (!src) return;
    src.used = 1;
    /* การ์ดใช้ชื่อในทะเบียนเสมอ — ปล่อยให้แต่ละไฟล์ใช้ชื่อของตัวเอง
       คนอ่านหน้าจอจะนึกว่าเป็นคนละเครื่อง ทั้งที่เป็นตัวเดียวกัน */
    if (cm) d.name = cm;

    // คอลัมน์ที่มีอยู่จริงในชีตบันทึก ทั้งแบบตรงตัวและแบบ lowercase
    var seen = {};
    (d.groups || []).forEach(function (grp) {
      (grp.fields || []).forEach(function (fl) {
        seen[fl.key] = 1;
        seen['\u0000' + String(fl.key).toLowerCase()] = fl.key;
      });
    });

    var used = {}, groups = [];
    src.groups.forEach(function (grp) {
      groups.push({
        group: grp.group,
        fields: grp.fields.map(function (fl) {
          var hit = paramMatchKey_(fl, seen);
          if (hit) used[hit] = 1;
          var o = {
            key: hit || fl.key, label: fl.label || fl.key, type: fl.type,
            unit: fl.unit, note: fl.note, linked: !!hit
          };
          /* พิกัดของต้นทางชนะเสมอ ของในเช็คลิสต์เป็นตัวสำรองเมื่อต้นทางยังไม่ได้ลง */
          if (d.std[o.key] === undefined && fl.std !== '') {
            d.std[o.key] = fl.std;
            if (fl.tol !== '') d.tol.by[o.key] = fl.tol;
          }
          return o;
        })
      });
    });

    var left = Object.keys(seen).filter(function (k) {
      return k.charAt(0) !== '\u0000' && !used[k];
    });
    if (left.length) {
      groups.push({
        group: 'ไม่อยู่ในเช็คลิสต์',
        fields: left.map(function (k) {
          return { key: k, label: k, type: 'num', unit: '', note: '', linked: true };
        })
      });
    }
    d.groups = groups;
    d.fromChecklist = true;
    if (!d.form && src.form) d.form = src.form;
    if (!d.code && src.code) d.code = src.code;
  });

  /* ═══ เครื่องที่ยังไม่เคยมีใครบันทึกค่า ═══
     เดิมรายชื่อเครื่องมาจาก "ใครเคยกรอกอะไรไว้บ้าง" ซึ่งใช้ได้ตอนที่หน้านี้อ่านอย่างเดียว
     พอหน้านี้ลงบันทึกได้แล้ว มันกลายเป็นงูกินหาง — ไม่มีข้อมูล จึงไม่มีการ์ด
     จึงไม่มีที่ให้กรอก จึงไม่มีข้อมูลตลอดไป เครื่องใหม่เข้าระบบไม่ได้เลยสักเครื่อง

     เช็คลิสต์คือ "เครื่องที่ ISO สั่งให้ตรวจ" ซึ่งคือรายชื่อที่ถูกต้องกว่า
     เครื่องที่ยังไม่มีค่าขึ้นการ์ดว่าง ๆ พร้อมปุ่มลงบันทึก ไม่ใช่หายไปเฉย ๆ */
  Object.keys(cl).forEach(function (name) {
    var src = cl[name];
    if (src.used || defs[name]) return;

    var d = { id: name, name: paramCmmsName_(name, name) || name,
              form: src.form || '', code: src.code || '', remark: '',
              std: {}, tol: { all: 0, by: {} }, derived: true, fromChecklist: true,
              groups: [] };
    src.groups.forEach(function (grp) {
      d.groups.push({
        group: grp.group,
        fields: grp.fields.map(function (fl) {
          if (fl.std !== '') {
            d.std[fl.key] = fl.std;
            if (fl.tol !== '') d.tol.by[fl.key] = fl.tol;
          }
          /* linked = true เพราะไม่ได้รอคอลัมน์จากไฟล์ต้นทาง — ช่องพวกนี้เก็บที่ชีตของเราเอง
             ขึ้นเส้นประว่า "ต้นทางไม่เก็บ" ทั้งเครื่องจะเป็นการโกหก */
          return { key: fl.key, label: fl.label || fl.key, type: fl.type,
                   unit: fl.unit, note: fl.note, linked: true };
        })
      });
    });
    defs[name] = d;
  });

  Object.keys(cl).forEach(function (k) { delete cl[k].used; });
  return defs;
}

/** นิยามทุกเครื่องจากชีต Machines — ไม่มีชีตนี้ก็คืนค่าว่าง ไม่ใช่โยน error
    เพราะทรง long/wide ที่รองรับอยู่เดิมไม่ได้ต้องใช้มัน */
var paramDefsCache_ = null;
function paramDefs_() {
  if (paramDefsCache_) return paramDefsCache_;
  paramDefsCache_ = {};
  var sh;
  /* เปิดไฟล์ต้นทางไม่ได้ (id ผิด/ไม่มีสิทธิ์) ก็ยังเหลือเช็คลิสต์
     หน้านี้จึงยังใช้งานได้ — ช่างลงค่าใหม่ได้ แค่ไม่เห็นของเก่าที่อยู่ในไฟล์นั้น */
  try { sh = paramSS_().getSheetByName(PARAM_SHEET_DEFS); }
  catch (e) { return (paramDefsCache_ = paramApplyChecklist_(paramDefsCache_)); }
  if (!sh || sh.getLastRow() < 2)
    return (paramDefsCache_ = paramApplyChecklist_(paramApplyStd_(paramDefsFromLogs_())));

  sh.getDataRange().getValues().slice(1).forEach(function (r) {
    var id = String(r[0] || '').trim();
    if (!id) return;
    paramDefsCache_[id] = {
      id: id,
      name: String(r[1] || id).trim(),
      groups: kvFields_(r[2]),
      std: kvParse_(r[3]),
      tol: kvTol_(r[4]),
      remark: String(r[5] || ''),
      /* รหัสแบบฟอร์ม ISO — จะเปลี่ยนหลังขึ้นทะเบียนกับผู้ตรวจ อ่านจากชีตเสมอ ห้าม hardcode */
      form: String(r[6] || '')
    };
  });
  /* ชีต Machines อาจเว้น std ไว้แล้วไปเขียนที่ Std.parameter แทน — เติมทับของเดิม */
  return (paramDefsCache_ = paramApplyChecklist_(paramApplyStd_(paramDefsCache_)));
}

/* ═══ ไฟล์พารามิเตอร์ที่ไม่มีชีต "Machines" ═══
   ไฟล์จริงของโรงงาน (EXT Condition data) ไม่มีชีตนิยามเครื่อง มีแต่ชีตบันทึกกับ "Std.parameter"
   เดิมหน้านี้จึงตายทั้งหน้าพร้อมข้อความให้ไปตั้ง PARAM_SHEET_ID ทั้งที่ตั้งถูกแล้ว

   ของที่ "จำเป็นต้องมี" จริง ๆ เพื่อให้หน้านี้ใช้งานได้คือ รายชื่อเครื่อง กับ ชื่อฟิลด์
   ซึ่งอนุมานจากข้อมูลที่บันทึกไว้แล้วได้ทั้งคู่ — เครื่องมาจากคอลัมน์เครื่องจักร
   ฟิลด์มาจากหัวคอลัมน์ที่เหลือ ไม่ต้องให้ใครมานั่งประกาศซ้ำ

   ส่วน std/tol (พิกัดมาตรฐาน) ปล่อยว่างไว้โดยตั้งใจ — ยังไม่รู้รูปแบบชีต "Std.parameter"
   เดาแล้วตีความผิด = หน้าจอบอกว่าค่าหลุดสเปกทั้งที่ปกติ แล้วมีคนเปิดใบแจ้งซ่อมทิ้ง
   ซึ่งแย่กว่าไม่บอกเลย · ว่างแปลว่า "ดูค่าได้ แต่ยังไม่ตัดสินผ่าน/ไม่ผ่าน" */
function paramDefsFromLogs_() {
  var out = {};
  var logs;
  try { logs = paramLogs_(); } catch (e) { return out; }

  logs.forEach(function (x) {
    var id = x.machine;
    if (!id) return;
    var d = out[id] || (out[id] = {
      id: id, name: id, groups: [{ group: 'พารามิเตอร์', fields: [] }],
      std: {}, tol: { all: 0, by: {} }, remark: '', form: '', derived: true
    });
    var seen = {};
    d.groups[0].fields.forEach(function (f) { seen[f.key] = 1; });
    Object.keys(x.values).forEach(function (k) {
      if (!seen[k]) { seen[k] = 1; d.groups[0].fields.push({ key: k, label: k, type: 'num' }); }
    });
  });
  return out;
}

/** key เป็นชื่อที่คนอ่านรู้เรื่อง — key ที่ไม่มีในนิยาม (ฟิลด์ที่เพิ่งถูกลบ) ใช้ key เดิมไปก่อน
    ข้อมูลเก่ายังต้องอ่านได้ ถึงจะไม่มีช่องกรอกของมันในฟอร์มแล้วก็ตาม */
function paramLabels_(def) {
  var out = {};
  (def ? def.groups : []).forEach(function (g) {
    g.fields.forEach(function (f) { out[f.key] = { label: f.label, group: g.group, type: f.type }; });
  });
  return out;
}

/** ข้อมูลทั้งหมดที่หน้าเว็บต้องใช้ในการเรียกครั้งเดียว
    machines ได้จากข้อมูลจริง ไม่ใช่ทะเบียนของ CMMS — เครื่องที่ไม่มีใครกรอกค่าไม่ต้องขึ้นให้เลือก */
function apiParamData(token, machine, fromYmd, toYmd) {
  requireAuth_(token, undefined, true);

  var sh = paramLogSheet_();
  if (sh.getLastRow() < 2) {
    return { rows: [], machines: [], limits: [], layout: '', sheet: sh.getName(),
             external: !!prop_('PARAM_SHEET_ID') };
  }

  var vals = sh.getDataRange().getValues();
  var head = vals.shift();
  var m = paramMap_(head);
  if (m.machine === -1) {
    throw new Error('หาคอลัมน์เครื่องจักรในชีต "' + sh.getName() + '" ไม่เจอ — ' +
      'ใส่ชื่อหัวคอลัมน์จริงที่ชีต "ตั้งค่า" คีย์ "' + PARAM_CFG.machine + '" ' +
      '(รัน apiParamPeek ดูว่าระบบเห็นหัวคอลัมน์อะไรบ้าง)');
  }

  var tz = Session.getScriptTimeZone();
  var want = machine ? canonical_(machine) : '';
  var limits = {};
  paramLimits_().forEach(function (x) { limits[x.machine + '|' + x.param] = x; });

  var machines = {}, latest = {};

  vals.forEach(function (r) {
    if (!r[m.machine]) return;
    var mc = canonical_(r[m.machine]);
    machines[mc] = true;
    if (want && mc !== want) return;

    var d = m.date > -1 ? toDate_(r[m.date]) : null;
    if (!d) return;                                  // ไม่มีวันที่ก็เอามาวางบนแกนเวลาไม่ได้
    var ymd = Utilities.formatDate(d, tz, 'yyyy-MM-dd');
    if (fromYmd && ymd < fromYmd) return;
    if (toYmd && ymd > toYmd) return;

    var shift = m.shift > -1 ? String(r[m.shift] || '') : '';
    var by    = m.by > -1 ? String(r[m.by] || '') : '';
    var note  = m.note > -1 ? String(r[m.note] || '') : '';

    var pairs = [];
    if (m.layout === 'kv') {
      /* ใช้ชื่อที่แสดงผลเป็นชื่อพารามิเตอร์ ไม่ใช่ key ดิบ — "z1" ไม่มีความหมายกับใคร
         และ limits ด้านล่างก็ผูกด้วยชื่อที่แสดงผลเหมือนกัน จะได้เทียบกันติด */
      var lab = paramLabels_(paramDefs_()[String(r[m.machine]).trim()]);
      var kv = kvParse_(r[m.data]);
      Object.keys(kv).forEach(function (k) {
        pairs.push([(lab[k] ? lab[k].label : k), kv[k]]);
      });
    } else if (m.layout === 'long') {
      pairs.push([String(r[m.param] || '').trim(), r[m.value]]);
    } else {
      m.cols.forEach(function (i) { pairs.push([String(head[i]).trim(), r[i]]); });
    }

    pairs.forEach(function (pv) {
      var name = pv[0];
      if (!name) return;
      var n = Number(pv[1]);
      if (pv[1] === '' || pv[1] === null || isNaN(n)) return;   // ช่องว่าง = ไม่ได้วัด ไม่ใช่ 0

      var lim = limits[mc + '|' + name] || {};
      /* กะเดียวกันบันทึกซ้ำถือว่าแก้ค่า เก็บแถวท้ายสุดของชีตพอ
         ถ้าเก็บทุกแถว กราฟจะมีจุดซ้อนกันในเวลาเดียวโดยไม่มีใครรู้ว่าอันไหนจริง */
      latest[ymd + '|' + shift + '|' + mc + '|' + name] = {
        date: ymd, shift: shift, machine: mc, param: name, value: n,
        unit: lim.unit || '',
        status: paramStatus_(n, lim.min === undefined ? '' : lim.min,
                                lim.max === undefined ? '' : lim.max),
        by: by, note: note
      };
    });
  });

  var rows = Object.keys(latest).map(function (k) { return latest[k]; })
    .sort(function (a, b) {
      return (a.date + a.shift).localeCompare(b.date + b.shift) || a.param.localeCompare(b.param);
    });

  return {
    rows: rows,
    machines: Object.keys(machines).sort(),
    limits: want ? paramLimits_().filter(function (x) { return x.machine === want; }) : [],
    layout: m.layout,
    sheet: sh.getName(),
    external: !!prop_('PARAM_SHEET_ID')
  };
}


/* ═══════════ สถานะพารามิเตอร์รายเครื่อง ═══════════
   หน้านี้ตอบคำถามเดียว "ตอนนี้เครื่องไหนต้องเข้าไปดู" ซึ่งตารางค่ากับกราฟแนวโน้มตอบไม่ได้
   ตารางบอกว่าเคยเกิดอะไร กราฟบอกว่าแนวโน้มไปทางไหน แต่ไม่มีอันไหนบอกว่าตอนนี้ต้องทำอะไร

   ทุกอย่างอ่านอย่างเดียว ไม่มีคำสั่งเขียนกลับไปที่ไฟล์ต้นทางแม้แต่บรรทัดเดียว
   ช่างยังกรอกที่ระบบเดิม CMMS ไม่รับกรอก — ปุ่มบนหน้าจอพาไปที่ฟอร์มของระบบนั้น */

/** แถวบันทึกทั้งหมด เรียงเก่า -> ใหม่ ตามลำดับที่ต่อท้ายชีต (ข้อมูลเป็น append-only) */
/* คอลัมน์ที่เป็น "ข้อมูลประจำแถว" ไม่ใช่ "ค่าที่วัด" — ที่เหลือทั้งหมดถือเป็นพารามิเตอร์
   ทำแบบนี้เพราะเพิ่ม ZONE 8 ในไฟล์ต้นทางแล้วต้องขึ้นเองโดยไม่ต้องมาแก้โค้ดที่นี่ */
function paramMetaCols_(m, head) {
  var skip = {};
  ['date', 'time', 'shift', 'machine', 'status', 'by', 'note', 'param', 'value', 'data']
    .forEach(function (k) { if (m[k] > -1) skip[m[k]] = 1; });
  // คอลัมน์ที่หัวว่าง = คอลัมน์ที่ถูกลากทิ้งไว้ ไม่ใช่พารามิเตอร์
  head.forEach(function (h, i) { if (!String(h || '').trim()) skip[i] = 1; });
  return skip;
}

/** อ่านบันทึกทุกชีต — รองรับทั้งทรง kv (คอลัมน์ data) และทรง wide (คอลัมน์ละค่า) */
function paramLogs_() {
  var tz = Session.getScriptTimeZone();
  var out = [];

  paramLogSheets_().forEach(function (sh) {
    if (sh.getLastRow() < 2) return;
    var vals = sh.getDataRange().getValues();
    var head = vals.shift();
    var m = paramMap_(head);
    /* ชีตบันทึกต้องมีทั้ง "เครื่องไหน" และ "เมื่อไหร่" — ขาดอย่างใดอย่างหนึ่งไม่ใช่ชีตบันทึก
       กันไม่ให้ชีตนิยาม/ชีตพิกัดที่บังเอิญมีคอลัมน์ชื่อเครื่อง ถูกอ่านเป็นแถวบันทึก
       ซึ่งจะทำให้เครื่องที่ยังไม่มีใครกรอกค่า ดูเหมือนมีข้อมูลแล้ว */
    if (m.machine < 0 || (m.date < 0 && m.time < 0)) return;
    var wide = m.data < 0;
    var skip = wide ? paramMetaCols_(m, head) : null;

    vals.forEach(function (r) {
      if (!r[m.machine]) return;
      var d = m.date > -1 ? toDate_(r[m.date]) : null;
      var values;
      if (wide) {
        values = {};
        head.forEach(function (h, i) {
          if (skip[i]) return;
          var v = r[i];
          if (v === '' || v === null || v === undefined) return;
          values[String(h).trim()] = v;
        });
      } else {
        values = kvParse_(r[m.data]);
      }
      out.push({
        sheet: sh.getName(),
        date: d ? Utilities.formatDate(d, tz, 'yyyy-MM-dd') : String(r[m.date] || ''),
        round: m.shift > -1 ? String(r[m.shift] || '')
             : (m.time > -1 ? String(r[m.time] || '') : ''),
        machine: String(r[m.machine]).trim(),
        operator: m.by > -1 ? String(r[m.by] || '') : '',
        status: m.status > -1 ? String(r[m.status] || '') : '',
        values: values,
        note: m.note > -1 ? String(r[m.note] || '') : ''
      });
    });
  });

  // เรียงเก่า -> ใหม่ เพราะผู้เรียกใช้ "ตัวท้าย = ล่าสุด"
  out.sort(function (a, b) { return String(a.date).localeCompare(String(b.date)); });
  return out;
}

/** ชื่อเครื่องในทะเบียน CMMS ที่ตรงกับเครื่องของระบบพารามิเตอร์ - ไม่ตรงคืนค่าว่าง
    ไม่เดาแบบใกล้เคียง เพราะใบแจ้งซ่อมที่ผูกเครื่องผิดแย่กว่าใบที่ออกไม่ได้ */
function paramCmmsName_(id, name) {
  var list = machines_();
  if (!list.length) return '';
  var tries = [id, name];
  for (var i = 0; i < tries.length; i++) {
    var c = canonical_(tries[i]);
    for (var j = 0; j < list.length; j++) if (list[j].name === c) return c;
  }
  return '';
}

/** { ชื่อเครื่องในทะเบียน: ลิงก์ฟอร์มพารามิเตอร์ } เฉพาะเครื่องที่ตั้งไว้ */
function paramLinkMap_() {
  var out = {}, links = machineLinks_();
  machines_().forEach(function (m) { var l = links[m.name.toLowerCase()]; if (l && l.param) out[m.name] = l.param; });
  return out;
}

function paramState_(log, alerts) {
  if (!log) return 'none';
  if (String(log.status).indexOf('หยุด') > -1) return 'stop';
  return alerts.length ? 'bad' : 'ok';
}

/** การ์ดสถานะทุกเครื่อง - เรียกครั้งเดียวตอนเปิดหน้า */
function apiParamStatus(token) {
  var viewer = requireAuth_(token, undefined, true);
  var defs = paramDefs_();
  var ids = Object.keys(defs);
  if (!ids.length) {
    throw new Error(prop_('PARAM_SHEET_ID')
      ? 'เปิดไฟล์พารามิเตอร์ได้ แต่ยังอ่านเครื่องจักรไม่ได้สักเครื่อง - ' +
        'ชีตบันทึกต้องมีคอลัมน์ชื่อเครื่องจักร (เช่น "เครื่องจักร") และมีข้อมูลอย่างน้อย 1 แถว - ' +
        'รัน apiParamPeek เพื่อดูหัวคอลัมน์ที่ระบบมองเห็น'
      : 'ยังไม่ได้ตั้ง Script Property ชื่อ PARAM_SHEET_ID ให้ชี้ไฟล์ของระบบบันทึกพารามิเตอร์');
  }

  var logs = paramLogs_();
  var last = {};
  logs.forEach(function (x) { last[x.machine] = x; });      // เรียงเก่า->ใหม่ ตัวท้ายคือล่าสุด

  /* "รอบปัจจุบัน" = รอบของแถวที่เพิ่งถูกบันทึกล่าสุดในชีต
     ต้นทางไม่ได้เก็บตารางรอบไว้ที่ไหน การอ่านจากข้อมูลจริงจึงตรงกว่าการเพิ่มช่องตั้งค่า
     อีกช่องที่จะลืมแก้เวลาโรงงานเปลี่ยนกะ */
  var newest = logs.length ? logs[logs.length - 1] : null;
  var curKey = newest ? newest.date + '|' + newest.round : '';
  var oks = paramApprovals_();

  var out = ids.map(function (id) {
    var d = defs[id], log = last[id] || null;
    var lab = paramLabels_(d);
    var alerts = log ? kvCheck_(log.values, d.std, d.tol) : [];
    alerts.forEach(function (a) { a.label = lab[a.key] ? lab[a.key].label : a.key; });

    var total = 0;
    d.groups.forEach(function (g) { total += g.fields.length; });

    return {
      id: id, name: d.name, form: d.form, remark: d.remark,
      code: d.code || '',
      cmms: paramCmmsName_(id, d.name),
      approved: log ? ((oks[paramRoundKey_(id, log.date, log.round)] || {}).result || '') : '',
      state: paramState_(log, alerts),
      stale: !log || (log.date + '|' + log.round) !== curKey,
      date: log ? log.date : '', round: log ? log.round : '',
      operator: log ? log.operator : '', status: log ? log.status : '',
      watched: Object.keys(d.std).length, total: total,
      alerts: alerts
    };
  });

  return {
    machines: out,
    canApprove: paramCanApprove_(viewer),            // หน้าการ์ดจะโชว์ช่องติ๊กรับรองหลายเครื่องไหม (เซิร์ฟเวอร์ตรวจสิทธิ์ซ้ำตอนกดรับรองจริง)
    round: newest ? newest.round : '',
    asOf: newest ? newest.date : '',
    formUrl: String(cfg_('ลิงก์ฟอร์มพารามิเตอร์', PARAM_FORM_URL)),
    links: paramLinkMap_(),                      // ลิงก์ฟอร์มพารามิเตอร์รายเครื่อง { ชื่อเครื่อง: url } — มีเฉพาะเครื่องที่ตั้งไว้ (ไม่มี = ใช้ลิงก์กลาง)
    external: !!prop_('PARAM_SHEET_ID'),
    /* ยังไม่มีพิกัดมาตรฐานให้เทียบสักเครื่อง = หน้าจอดูค่าได้ แต่ยังตัดสินผ่าน/ไม่ผ่านไม่ได้
       ต้องบอกไว้ ไม่งั้นทุกเครื่องขึ้นเขียวแล้วคนเข้าใจว่าระบบตรวจให้แล้ว */
    noLimits: out.every(function (x) { return !x.watched; })
  };
}

/* ═══ วิศวกรรับรองค่าที่ช่างลง ═══
   เก็บเป็นชีตแยก ไม่ได้ไปเติมคอลัมน์ในแถวบันทึก เพราะเหตุผลสองข้อ
     1. แถวบันทึกเป็น append-only ตามข้อกำหนด ISO แก้ย้อนหลังไม่ได้
     2. แถวบันทึกบางแถวอยู่ในไฟล์ต้นทางซึ่งโมดูลนี้ "อ่านอย่างเดียว" — เขียนทับไม่ได้อยู่แล้ว
   การรับรองจึงเป็น "ข้อเท็จจริงใหม่ที่พูดถึงแถวเดิม" ไม่ใช่การแก้แถวเดิม

   ชีตนี้ก็ append-only เหมือนกัน เปลี่ยนใจให้รับรองใหม่ทับ แถวเก่ายังอยู่ให้ตรวจย้อน */
var SHEET_PARAM_OK = 'รับรองพารามิเตอร์';
var PARAM_OK_HEAD = ['เครื่องจักร', 'วันที่', 'รอบ', 'ผล', 'ผู้รับรอง', 'หมายเหตุ', 'รับรองเมื่อ'];
var PARAM_OK_RESULTS = ['รับรองแล้ว', 'ตีกลับให้ลงใหม่'];

function paramOkSheet_(create) {
  var ss = ss_();
  var sh = ss.getSheetByName(SHEET_PARAM_OK);
  if (!sh && create) {
    sh = ss.insertSheet(SHEET_PARAM_OK);
    sh.getRange(1, 1, 1, PARAM_OK_HEAD.length).setValues([PARAM_OK_HEAD])
      .setFontWeight('bold').setBackground('#e8fbf1');
    sh.setFrozenRows(1);
  }
  return sh;
}

/** คีย์ของ "หนึ่งรอบการบันทึก" — เครื่อง + วัน + รอบ */
function paramRoundKey_(id, date, round) {
  return [String(id || '').trim(), String(date || '').trim(), String(round || '').trim()].join('|');
}

/** { 'เครื่อง|วัน|รอบ': {result, by, at, note} } — แถวหลังทับแถวก่อน */
function paramApprovals_() {
  var sh;
  try { sh = paramOkSheet_(false); } catch (e) { return {}; }
  if (!sh || sh.getLastRow() < 2) return {};

  var vals = sh.getDataRange().getValues();
  var head = vals.shift().map(function (h) { return String(h || '').trim(); });
  var ix = {};
  head.forEach(function (h, i) { ix[h] = i; });
  var g = function (r, n) {
    var i = ix[n];
    return i === undefined ? '' : String(r[i] === null || r[i] === undefined ? '' : r[i]).trim();
  };

  var out = {};
  vals.forEach(function (r) {
    var id = g(r, 'เครื่องจักร');
    if (!id) return;
    out[paramRoundKey_(id, g(r, 'วันที่'), g(r, 'รอบ'))] = {
      result: g(r, 'ผล'), by: g(r, 'ผู้รับรอง'),
      note: g(r, 'หมายเหตุ'), at: g(r, 'รับรองเมื่อ')
    };
  });
  return out;
}

function paramCanApprove_(user) {
  return (RANK[String(user.role).toUpperCase()] || 0) >= RANK.LEAD;
}

/** รับรอง (หรือตีกลับ) ค่าของรอบหนึ่ง — คืนรายละเอียดเครื่องชุดใหม่ให้หน้าจอวาดต่อ */
function apiParamApprove(token, id, payload) {
  var user = requireAuth_(token);
  if (!paramCanApprove_(user)) {
    throw new Error('เฉพาะหัวหน้างานหรือวิศวกรเท่านั้นที่รับรองค่าได้');
  }
  id = String(id || '').trim();
  payload = payload || {};

  var result = String(payload.result || '').trim();
  if (PARAM_OK_RESULTS.indexOf(result) < 0) {
    throw new Error('ผลการรับรองต้องเป็น ' + PARAM_OK_RESULTS.join(' หรือ '));
  }

  var date = String(payload.date || '').trim();
  var round = String(payload.round || '').trim();
  if (!date) throw new Error('ยังไม่มีรอบบันทึกให้รับรอง');

  /* คนลงค่ากับคนรับรองต้องไม่ใช่คนเดียวกัน — ถ้าเซ็นรับรองงานตัวเองได้
     ลายเซ็นนั้นไม่ได้แปลว่ามีใครมาตรวจ มันแปลว่าแค่มีคนกดปุ่มเพิ่มอีกหนึ่งครั้ง */
  var mine = paramLogs_().filter(function (x) {
    return x.machine === id && x.date === date && String(x.round) === round;
  });
  var who = mine.length ? mine[mine.length - 1].operator : '';
  if (who && who === user.name) {
    throw new Error('รอบนี้คุณเป็นคนลงบันทึกเอง ให้คนอื่นเป็นผู้รับรอง');
  }

  var tz = Session.getScriptTimeZone();
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var sh = paramOkSheet_(true);
    var head = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0]
      .map(function (h) { return String(h || '').trim(); });
    var row = {
      'เครื่องจักร': id, 'วันที่': date, 'รอบ': round, 'ผล': result,
      'ผู้รับรอง': user.name, 'หมายเหตุ': String(payload.note || '').trim(),
      'รับรองเมื่อ': Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd HH:mm:ss')
    };
    sh.appendRow(head.map(function (h) { return row[h] === undefined ? '' : row[h]; }));
  } finally {
    lock.releaseLock();
  }

  return apiParamMachine(token, id, 7);
}

/* รับรองหลายรอบของเครื่องเดียวในครั้งเดียว + หมายเหตุเดียวใช้กับทุกรอบ (เดิมต้องรับรองทีละรอบและรับรองได้เฉพาะรอบล่าสุด รอบเก่าที่ค้างจึงค้างตลอด)
   กติกาเท่ากับ apiParamApprove: เฉพาะหัวหน้างานขึ้นไป · รอบที่ตัวเองลงบันทึกรับรองเองไม่ได้ (ข้ามและบอกกลับ ไม่ทำให้ทั้งชุดล้ม)
   ข้ามเพิ่ม: รอบที่รับรองแล้ว (กดซ้ำไม่เขียนซ้ำ) · รอบที่ไม่มีในบันทึกของเครื่องนี้ · เขียนทีเดียวใต้ล็อกเดียว ทุกแถวมีผู้รับรองและเวลาเดียวกัน
   รับรองอย่างเดียว — ตีกลับต้องเป็นรายรอบ เพราะต้องดูค่าของรอบนั้นก่อน */
var PARAM_BULK_MAX = 50;          // เท่ากับจำนวนรอบสูงสุดที่ตารางประวัติแสดง (apiParamMachine จำกัดที่ 50)

/** แกนกลางของการรับรองหลายรายการ — items = [{id, date, round}] · ผู้เรียกตรวจสิทธิ์/เพดาน/หมายเหตุมาแล้ว
    ข้ามพร้อมบอกเหตุ (ไม่ทำให้ทั้งชุดล้ม): รอบที่ตัวเองลงบันทึก · รับรองแล้ว · ไม่มีในบันทึกของเครื่องนั้น · ซ้ำ
    เขียนทีเดียวใต้ล็อกเดียว ทุกแถวผู้รับรอง/เวลาเดียวกัน เขียนตามชื่อหัวคอลัมน์ (ไม่ผูกตำแหน่ง) */
function paramApproveRounds_(user, items, note) {
  var logs = paramLogs_(), oks = paramApprovals_();
  var seen = {}, rows = [], skipped = [];
  items.forEach(function (r) {
    var id = String(r.id || '').trim(), date = String(r.date || '').trim(), round = String(r.round || '').trim();
    var key = paramRoundKey_(id, date, round);
    if (!id || !date || seen[key]) return;                // เลือกซ้ำ/แถวว่าง ไม่ใช่เรื่องต้องแจ้ง
    seen[key] = 1;
    var mine = logs.filter(function (x) { return x.machine === id && x.date === date && String(x.round) === round; });
    var base = { id: id, date: date, round: round };
    if (!mine.length) { skipped.push(Object.assign(base, { why: 'ไม่พบรอบนี้ในบันทึกของเครื่อง' })); return; }
    var who = mine[mine.length - 1].operator;
    if (who && who === user.name) { skipped.push(Object.assign(base, { why: 'คุณเป็นคนลงบันทึกรอบนี้เอง' })); return; }
    if (oks[key] && oks[key].result === PARAM_OK_RESULTS[0]) { skipped.push(Object.assign(base, { why: 'รับรองแล้ว' })); return; }
    rows.push(base);
  });

  if (rows.length) {
    var tz = Session.getScriptTimeZone();
    var lock = LockService.getScriptLock();
    lock.waitLock(20000);
    try {
      var sh = paramOkSheet_(true);
      var head = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(function (h) { return String(h || '').trim(); });
      var at = Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd HH:mm:ss');
      var values = rows.map(function (r) {
        var row = { 'เครื่องจักร': r.id, 'วันที่': r.date, 'รอบ': r.round, 'ผล': PARAM_OK_RESULTS[0],
                    'ผู้รับรอง': user.name, 'หมายเหตุ': deFormula_(note), 'รับรองเมื่อ': at };
        return head.map(function (h) { return row[h] === undefined ? '' : row[h]; });
      });
      sh.getRange(sh.getLastRow() + 1, 1, values.length, head.length).setValues(values);   // เขียนครั้งเดียวจบ ไม่ appendRow ทีละแถว
    } finally {
      lock.releaseLock();
    }
  }
  return { approved: rows.length, skipped: skipped };
}

function paramBulkNote_(v) {
  var note = String(v == null ? '' : v).replace(/[\u0000-\u001F]/g, ' ').trim();
  if (note.length > 300) throw new Error('หมายเหตุยาวเกิน 300 ตัวอักษร');
  return note;
}

function paramBulkUser_(token) {
  var user = requireAuth_(token);
  if (!paramCanApprove_(user)) {
    throw new Error('เฉพาะหัวหน้างานหรือวิศวกรเท่านั้นที่รับรองค่าได้');
  }
  return user;
}

/** หลายรอบของเครื่องเดียว (ตารางประวัติ) */
function apiParamApproveMany(token, id, payload) {
  var user = paramBulkUser_(token);
  id = String(id || '').trim();
  payload = payload || {};
  var list = Array.isArray(payload.rounds) ? payload.rounds : [];
  if (!list.length) throw new Error('ยังไม่ได้เลือกรอบที่จะรับรอง');
  if (list.length > PARAM_BULK_MAX) throw new Error('รับรองได้ครั้งละไม่เกิน ' + PARAM_BULK_MAX + ' รอบ');
  var note = paramBulkNote_(payload.note);
  if (!paramDefs_()[id]) throw new Error('ไม่พบเครื่อง "' + id + '" ในชีต ' + PARAM_SHEET_DEFS);

  var res = paramApproveRounds_(user, list.map(function (r) { return { id: id, date: r && r.date, round: r && r.round }; }), note);
  var out = apiParamMachine(token, id, 7);
  out.bulk = res;
  return out;
}

/** รอบล่าสุดของหลายเครื่อง (หน้าการ์ด) — payload = {ids: ['EXT3-110', ...], note}
    "รอบล่าสุด" หาจากบันทึกของเครื่องนั้นที่ server ไม่ใช่ค่าที่หน้าเว็บส่งมา จึงรับรองรอบเก่า/รอบที่ไม่มีอยู่ผ่านทางนี้ไม่ได้
    คืนสถานะการ์ดชุดใหม่พร้อม bulk ให้หน้าเว็บวาดต่อ */
function apiParamApproveLatest(token, payload) {
  var user = paramBulkUser_(token);
  payload = payload || {};
  var ids = Array.isArray(payload.ids) ? payload.ids.map(function (x) { return String(x || '').trim(); }).filter(String) : [];
  if (!ids.length) throw new Error('ยังไม่ได้เลือกเครื่องที่จะรับรอง');
  if (ids.length > PARAM_BULK_MAX) throw new Error('รับรองได้ครั้งละไม่เกิน ' + PARAM_BULK_MAX + ' เครื่อง');
  var note = paramBulkNote_(payload.note);

  var latest = {};
  paramLogs_().forEach(function (x) { latest[x.machine] = x; });         // เรียงเก่า→ใหม่ ตัวท้ายคือล่าสุด
  var defs = paramDefs_(), items = [], pre = [];
  ids.forEach(function (id) {
    if (!defs[id]) { pre.push({ id: id, date: '', round: '', why: 'ไม่พบเครื่องในระบบพารามิเตอร์' }); return; }
    var l = latest[id];
    if (!l) { pre.push({ id: id, date: '', round: '', why: 'ยังไม่มีบันทึกของเครื่องนี้' }); return; }
    items.push({ id: id, date: l.date, round: l.round });
  });

  var res = paramApproveRounds_(user, items, note);
  res.skipped = pre.concat(res.skipped);
  var out = apiParamStatus(token);
  out.bulk = res;
  return out;
}

/** รายละเอียดเครื่องเดียว - ค่าที่วัดเทียบมาตรฐานทีละค่า + ประวัติย้อนหลัง */
function apiParamMachine(token, id, history) {
  requireAuth_(token, undefined, true);
  id = String(id || '').trim();
  var d = paramDefs_()[id];
  if (!d) throw new Error('ไม่พบเครื่อง "' + id + '" ในชีต ' + PARAM_SHEET_DEFS);

  var mine = paramLogs_().filter(function (x) { return x.machine === id; });
  var log = mine.length ? mine[mine.length - 1] : null;
  var values = log ? log.values : {};
  var bad = {};
  kvCheck_(values, d.std, d.tol).forEach(function (a) { bad[a.key] = a; });

  var groups = d.groups.map(function (g) {
    return {
      group: g.group,
      fields: g.fields.map(function (f) {
        var std = f.type === 'num' || !f.type ? d.std[f.key] : undefined;
        var has = std !== undefined && std !== '' && isFinite(Number(std));
        var v = values[f.key] === undefined ? '' : values[f.key];
        /* ช่องที่เครื่องแสดงเอง กับช่องที่เลิกใช้แล้ว ไม่ใช่ "ไม่ได้เฝ้า" คนละความหมายกัน
           ช่างต้องแยกออกว่าอันไหน "ไม่ต้องกรอก" กับอันไหน "กรอกแล้วแต่ไม่มีเกณฑ์" */
        var result = f.type === 'na' ? 'ไม่ได้ใช้งาน'
                   : f.type === 'auto' ? 'เครื่องแสดงเอง'
                   : f.type === 'onoff' ? (v === '' ? 'ยังไม่ลง' : String(v))
                   : !has ? 'ไม่ได้เฝ้า' : bad[f.key] ? 'หลุด' : 'ผ่าน';
        return {
          key: f.key, label: f.label, type: f.type,
          unit: f.unit || '', note: f.note || '',
          /* ช่องในเช็คลิสต์ที่หาคอลัมน์ในชีตบันทึกไม่เจอ = ต้นทางยังไม่ได้เก็บค่านี้
             ต้องบอกให้ต่างจาก "เก็บแล้วแต่ยังว่าง" ไม่งั้นไล่หาสาเหตุไม่เจอ */
          linked: f.linked === undefined ? true : !!f.linked,
          value: v,
          std: has ? Number(std) : '',
          tol: has ? kvTolFor_(d.tol, f.key) : '',
          result: result,
          diff: bad[f.key] ? bad[f.key].actual - bad[f.key].std : ''
        };
      })
    };
  });

  var oks = paramApprovals_();
  var n = Math.min(Math.max(Number(history) || 7, 1), 50);
  var hist = mine.slice(-n).reverse().map(function (x) {
    var ok = oks[paramRoundKey_(id, x.date, x.round)] || null;
    return {
      date: x.date, round: x.round, operator: x.operator, status: x.status,
      bad: kvCheck_(x.values, d.std, d.tol).length,
      okResult: ok ? ok.result : '', okBy: ok ? ok.by : ''
    };
  });

  return {
    id: id, name: d.name, form: d.form, remark: d.remark,
    cmms: paramCmmsName_(id, d.name),
    state: paramState_(log, kvCheck_(values, d.std, d.tol)),
    date: log ? log.date : '', round: log ? log.round : '',
    operator: log ? log.operator : '', status: log ? log.status : '',
    note: log ? log.note : '',
    groups: groups, history: hist,
    /* บอกหน้าเว็บไปเลยว่าคนนี้ลงเครื่องนี้ได้ไหม — ซ่อนปุ่มดีกว่าให้กดแล้วค่อยเด้ง error
       (ฝั่งเซิร์ฟเวอร์ยังเช็คซ้ำอยู่ดี ปุ่มที่ซ่อนไม่ใช่การกันสิทธิ์) */
    code: d.code || '',
    /* การรับรองของรอบล่าสุด — ไม่มี = ยังไม่มีใครตรวจ ซึ่งต่างจาก "ตรวจแล้วไม่ผ่าน" */
    approval: log ? (oks[paramRoundKey_(id, log.date, log.round)] || null) : null,
    canApprove: paramCanApprove_(requireAuth_(token, undefined, true)),
    approveSelf: !!(log && log.operator && log.operator === requireAuth_(token, undefined, true).name),
    formUrl: String(paramLinkMap_()[paramCmmsName_(id, d.name)] || cfg_('ลิงก์ฟอร์มพารามิเตอร์', PARAM_FORM_URL))
  };
}

/**
 * เปิดใบแจ้งซ่อมจากค่าที่หลุดมาตรฐาน - จุดที่สองระบบมาบรรจบกัน
 * เติมเครื่องจักร ค่าที่ผิดปกติ ค่ามาตรฐาน ผู้บันทึก และเวลาให้อัตโนมัติ
 * คนแจ้งไม่ต้องพิมพ์ตัวเลขซ้ำ ซึ่งเป็นจังหวะที่ตัวเลขจะเริ่มไม่ตรงกับที่วัดได้จริง
 */
function apiParamMakeTicket(token, id, payload) {
  var user = requireAuth_(token);
  payload = payload || {};
  var info = apiParamMachine(token, id, 1);
  if (!info.cmms) {
    throw new Error('เครื่อง "' + id + '" ยังไม่ได้ผูกกับทะเบียนเครื่องจักรของระบบแจ้งซ่อม - ' +
      'ใส่ "' + id + '" ลงช่อง "ชื่อเดิมที่เคยใช้" ของเครื่องนั้นในชีต "ทะเบียนเครื่องจักร" แล้วรัน clearCache()');
  }

  /* เครื่องที่ถูกบันทึกว่าหยุดเครื่องอ่านค่าได้ 0 แทบทุกช่อง ซึ่งหลุดมาตรฐานทุกตัวตามสูตร
     แต่มันคือเครื่องที่ดับอยู่ ไม่ใช่เครื่องที่พัง ออกใบให้จะได้ใบที่บอกว่า
     "ความเข้มแสง UV = 0 มาตรฐาน 160" ทั้งที่ไม่มีอะไรเสีย แล้วสถิติงานเสียก็เพี้ยนตาม */
  if (info.state === 'stop') {
    throw new Error('รอบล่าสุดของเครื่องนี้บันทึกไว้ว่า "' + info.status + '" ' +
      'ค่าที่อ่านได้จึงไม่ใช่ความผิดปกติ — ถ้าเครื่องเสียจริงให้แจ้งซ่อมจากหน้าแจ้งซ่อมใหม่ตามปกติ');
  }

  var bad = [];
  info.groups.forEach(function (g) {
    g.fields.forEach(function (f) {
      if (f.result === 'หลุด') {
        bad.push(f.label + ' = ' + f.value + ' (มาตรฐาน ' + f.std + ' +-' + f.tol + ')');
      }
    });
  });
  if (!bad.length) throw new Error('เครื่องนี้ไม่มีค่าที่หลุดมาตรฐานในรอบล่าสุด');

  var when = info.date + (info.round ? ' รอบ ' + info.round + ' น.' : '');
  var res = apiCreateTicket({
    department: 'ฝ่ายซ่อมบำรุง',
    reporter: user.name,
    work_type: 'เครื่องจักร',
    machine_name: info.cmms,
    machine_down: MACHINE_DOWN_NO,    // อ่านค่าพารามิเตอร์ได้ แปลว่าเครื่องเดินอยู่
    description: 'พารามิเตอร์หลุดมาตรฐาน ' + bad.length + ' ค่า - ' + bad.join(' · ') +
                 (payload.note ? ' | ' + String(payload.note).trim() : ''),
    /* อ้างรหัสแบบฟอร์มและผู้บันทึกไว้ในใบ เพราะผู้ตรวจ ISO จะตามจากใบนี้กลับไปหาบันทึกต้นทาง */
    cause: 'พบจากการบันทึกพารามิเตอร์ ' + when + ' โดย ' + (info.operator || 'ไม่ระบุ') +
           (info.form ? ' (' + info.form + ')' : ''),
    action_needed: 'ต้องการเรียกช่างซ่อมบำรุง',
    priority: PRIORITIES.filter(function (x) { return x.key === payload.priority; }).length
      ? payload.priority : PRIORITY_DEFAULT,
    source: 'พบจากพารามิเตอร์เครื่องจักร'
  });

  writeAudit_('เปิดใบแจ้งซ่อมจากพารามิเตอร์', id + ' -> ' + res.ticket_id, [], user.name);
  return { ok: true, ticket_id: res.ticket_id };
}


/* ═══════════ สถานะเครื่องจักร เดิน / หยุด ═══════════
   ทะเบียนเครื่องจักรบอกได้แค่ว่าเครื่องยังอยู่ในระบบไหม ไม่ได้บอกว่าตอนนี้เดินอยู่หรือหยุดอยู่
   คำถามที่ผู้จัดการถามทุกเช้า — "ตอนนี้มีเครื่องไหนหยุดอยู่บ้าง" — ระบบจึงตอบไม่ได้เลย

   เก็บเป็นชีตแยกแบบ append-only ไม่ได้เติมคอลัมน์ลงทะเบียนเครื่องจักร เพราะสองข้อ
     1. ทะเบียนเป็นชีตที่คนแก้มือ ให้โปรแกรมเขียนทับทุกครั้งที่กดหยุดเครื่องคือคนละหน้าที่กัน
        และทะเบียนยังถูกใช้ร่วมกับโปรเจคอื่น การขยับคอลัมน์มีราคาสูงกว่าที่เห็น
     2. ถ้าเก็บเป็นคอลัมน์จะเหลือแค่ "สถานะล่าสุด" — หยุดกี่ครั้ง ครั้งละนานเท่าไหร่ หายหมด
        ซึ่งเป็นตัวเลขที่ใช้คิด Availability ทีหลัง

   แถวหลังทับแถวก่อน รูปแบบเดียวกับชีตรับรองพารามิเตอร์ แถวเก่ายังอยู่ให้ตรวจย้อนได้ */
var SHEET_MSTATUS = 'บันทึกสถานะเครื่อง';
var MSTATUS_HEAD  = ['เวลาบันทึก', 'เครื่องจักร', 'สถานะ', 'เวลาที่เกิดจริง', 'สาเหตุ/อาการ', 'ผู้บันทึก'];
var MSTATUS_RUN   = 'เดินปกติ';
var MSTATUS_STOP  = 'หยุดเสีย';
var MSTATUS_PLAN  = 'หยุดตามแผน PM';
/* หยุดเพราะไม่มีแผนผลิต/ไม่มีออเดอร์ — เครื่องไม่ได้เสียและไม่ได้ทำ PM จึงเป็นอีกสถานะ ไม่ใช่ของเสีย (ไม่ลง Availability)
   และไม่นับเป็นชั่วโมงที่เครื่องเดิน (MTBF) · แยกจาก PM เพื่อให้รู้ว่าเวลาหยุดที่วางแผนไว้ แบ่งเป็น PM เท่าไร ไม่มีงานผลิตเท่าไร */
var MSTATUS_PROD  = 'หยุดตามแผนผลิต';
var MSTATUS_ALL   = [MSTATUS_RUN, MSTATUS_STOP, MSTATUS_PLAN, MSTATUS_PROD];

/* แถวเก่าเขียนไว้แค่ว่า "หยุด" ตอนที่ยังมีสองสถานะ แปลงตอนอ่านไม่ใช่ไปไล่แก้ของเดิม
   ชีตนี้เป็น append-only ตามข้อกำหนด ISO การย้อนไปแก้ถ้อยคำในแถวที่บันทึกไปแล้ว
   คือการแก้ประวัติ ซึ่งแย่กว่าการแปลตอนอ่านทุกครั้ง */
var MSTATUS_LEGACY = { 'หยุด': MSTATUS_STOP };

function mstatusSheet_(create) {
  var ss = ss_();
  var sh = ss.getSheetByName(SHEET_MSTATUS);
  if (!sh && create) {
    sh = ss.insertSheet(SHEET_MSTATUS);
    sh.getRange(1, 1, 1, MSTATUS_HEAD.length).setValues([MSTATUS_HEAD])
      .setFontWeight('bold').setBackground('#e8eefb');
    sh.setFrozenRows(1);
  }
  return sh;
}

/** { 'ชื่อเครื่อง': {status, since, note, by, at} } — แถวหลังทับแถวก่อน
    เครื่องที่ไม่เคยถูกบันทึกจะไม่มีคีย์ ฝั่งจอถือว่า "ยังไม่เคยระบุ" ไม่ใช่ "เดินปกติ"
    เดาว่าเดินปกติให้คือการโกหกว่าระบบรู้ ทั้งที่ยังไม่มีใครบอกมันสักครั้ง */
function machineStatus_() {
  var sh;
  try { sh = mstatusSheet_(false); } catch (e) { return {}; }
  if (!sh || sh.getLastRow() < 2) return {};

  var vals = sh.getDataRange().getValues();
  var head = vals.shift().map(function (h) { return String(h || '').trim(); });
  var ix = {};
  head.forEach(function (h, i) { ix[h] = i; });
  var g = function (r, n) {
    var i = ix[n];
    return i === undefined ? '' : r[i];
  };

  var out = {}, when = {};
  vals.forEach(function (r) {
    var name = String(g(r, 'เครื่องจักร') || '').trim();
    if (!name) return;
    var st = String(g(r, 'สถานะ') || '').trim();

    /* ตัดสิน "ล่าสุด" ด้วยเวลาที่เกิดจริง ไม่ใช่ลำดับแถว — ต้องใช้เกณฑ์เดียวกับ apiMachineUptime
       ไม่งั้นลงย้อนหลังทีเดียว การ์ดจะบอกอย่าง รายงาน Availability บอกอีกอย่าง
       แถวที่เวลาเท่ากันให้แถวหลังชนะ เพราะเป็นการแก้ของแถวก่อน */
    var at = toDate_(g(r, 'เวลาที่เกิดจริง')) || toDate_(g(r, 'เวลาบันทึก'));
    if (when[name] && at && when[name] > at) return;
    if (at) when[name] = at;

    out[name] = {
      status: MSTATUS_LEGACY[st] || st,
      since:  iso_(g(r, 'เวลาที่เกิดจริง')),
      note:   String(g(r, 'สาเหตุ/อาการ') || '').trim(),
      by:     String(g(r, 'ผู้บันทึก') || '').trim(),
      at:     iso_(g(r, 'เวลาบันทึก'))
    };
  });
  return out;
}

/* ═══ Availability จากเวลาหยุดจริง ═══
   %Breakdown ที่มีอยู่คิดจากเวลาในใบแจ้งซ่อม ซึ่งเป็น "ตัวแทน" ของเวลาหยุด ไม่ใช่เวลาหยุด
   ใบเปิดค้างสามวันทั้งที่เครื่องเดินอยู่ก็มี เครื่องหยุดโดยไม่มีใบก็มี

   ชีตบันทึกสถานะเก็บคู่ หยุด→เดิน ของจริง จึงคิดเวลาหยุดได้ตรง ๆ
   และแยก "หยุดเสีย" ออกจาก "หยุดตามแผน PM" ได้ ซึ่งเป็นคนละเรื่องกันในทางวิศวกรรม —
   การหยุดที่วางแผนไว้ไม่ใช่ความล้มเหลว แต่เป็นการลงทุน

   คืนจำนวนวันที่มีข้อมูลจริงมาด้วยเสมอ ตัวเลข Availability ที่คิดจากข้อมูล 3 วัน
   ไม่ได้แปลว่าเครื่องดี มันแปลว่ายังไม่รู้ — ต้องบอกให้คนอ่านรู้ด้วย ไม่ใช่โชว์แต่ % */
function apiMachineUptime(token, year, month) {
  requireAuth_(token, 'LEAD', true);

  /* server เป็นคนประกอบช่วงเวลาเอง ไม่รับวันที่สำเร็จรูปจากหน้าเว็บ
     เบราว์เซอร์สร้างขอบเดือนด้วยโซนเวลาของเครื่องตัวเอง เครื่องที่ตั้งเป็น UTC
     จะทำให้ "1 ต.ค." เริ่มที่ 07:00 ตามเวลาไทย แล้วเหตุการณ์ตอนตีสามถูกนับเป็นเดือนก่อน
     ให้ที่เดียวที่รู้โซนเวลาจริงเป็นคนคิด — appsscript.json ตั้ง Asia/Bangkok ไว้แล้ว */
  var now = new Date();
  var y  = Number(year) || now.getFullYear();
  var mo = Number(month) || 0;                       // 0 = ทั้งปี
  var from = mo ? new Date(y, mo - 1, 1) : new Date(y, 0, 1);
  var edge = mo ? new Date(y, mo, 0, 23, 59, 59, 999)
                : new Date(y, 11, 31, 23, 59, 59, 999);
  var to = edge > now ? now : edge;

  /* เลือกเดือนที่ยังมาไม่ถึง — เดิมส่ง from > to แล้วโดนสลับกันที่ server
     กลายเป็นหน้าต่างที่ยื่นไปในอนาคต เครื่องที่หยุดอยู่ตอนนี้เลยถูกนับว่าหยุดยาวไปถึงสิ้นเดือนหน้า
     ตอบไปตรง ๆ ว่ายังไม่มีข้อมูล ดีกว่าสลับให้เงียบ ๆ แล้วได้ตัวเลขที่อ่านแล้วเชื่อ */
  if (from >= to) {
    return { machines: [], days: 0, from: iso_(from), to: iso_(to), future: true };
  }

  var sh;
  try { sh = mstatusSheet_(false); } catch (e) { sh = null; }
  if (!sh || sh.getLastRow() < 2) {
    return { machines: [], days: 0, from: iso_(from), to: iso_(to) };
  }

  var vals = sh.getDataRange().getValues();
  var head = vals.shift().map(function (h) { return String(h || '').trim(); });
  var ix = {};
  head.forEach(function (h, i) { ix[h] = i; });

  /* เรียงตามเวลาที่เกิดจริง ไม่ใช่ลำดับแถว — แถวที่ลงย้อนหลังอยู่ท้ายชีต
     แต่ช่วงเวลาที่มันพูดถึงอยู่ก่อนหน้า เรียงผิดแล้วช่วงหยุดคำนวณกลับหัว

     ทิ้งแถวที่สถานะไม่ใช่สามค่าที่รู้จัก — เดิมปล่อยผ่านแล้ว cur กลายเป็นค่าว่าง
     ซึ่งมีผลเท่ากับ "ปิดช่วงหยุดเงียบ ๆ" แล้วเวลานั้นถูกนับเป็นเดินโดยไม่มีใครรู้ */
  var evs = vals.map(function (r) {
    var st = String(r[ix['สถานะ']] || '').trim();
    st = MSTATUS_LEGACY[st] || st;
    return {
      machine: String(r[ix['เครื่องจักร']] || '').trim(),
      status: st,
      at: toDate_(r[ix['เวลาที่เกิดจริง']]) || toDate_(r[ix['เวลาบันทึก']])
    };
  }).filter(function (e) {
    return e.machine && e.at && MSTATUS_ALL.indexOf(e.status) > -1;
  }).sort(function (a, b) { return a.at - b.at; });

  if (!evs.length) return { machines: [], days: 0, from: iso_(from), to: iso_(to) };

  var byMachine = {};
  evs.forEach(function (e) { (byMachine[e.machine] = byMachine[e.machine] || []).push(e); });

  var out = [];
  Object.keys(byMachine).forEach(function (name) {
    var list = byMachine[name];

    /* จุดเริ่มนับเป็นของ "แต่ละเครื่อง" ไม่ใช่ของทั้งโรงงาน
       เดิมใช้เหตุการณ์แรกของทั้งชีต เครื่องที่เพิ่งเริ่มบันทึกเดือนมิถุนายน
       จึงถูกนับว่าเดินปกติมาตั้งแต่มกราคม แล้วได้ Availability 99% ที่ไม่มีอะไรรองรับ */
    var mStart = list[0].at > from ? list[0].at : from;
    if (mStart >= to) return;                        // ไม่มีข้อมูลของเครื่องนี้ในหน้าต่างที่ขอ

    var stopMs = 0, planMs = 0, prodMs = 0, breakdowns = 0, cur = null, curAt = null;

    list.forEach(function (e) {
      if (cur && curAt && e.at > curAt) {
        var a = curAt < mStart ? mStart : curAt;
        var b = e.at > to ? to : e.at;
        if (b > a) {
          if (cur === MSTATUS_STOP) stopMs += b - a;
          else if (cur === MSTATUS_PLAN) planMs += b - a;
          else if (cur === MSTATUS_PROD) prodMs += b - a;
        }
      }
      /* นับเฉพาะการเสียที่เกิดในหน้าต่างนี้ — เดิมนับทุกเหตุการณ์ในชีต
         ดูเดือนเมษายนแล้วเครื่องที่เสียเดือนมีนาคมถูกนับด้วย ได้ MTTR = 0 ชม.
         ทั้งที่ในเดือนเมษายนเครื่องไม่ได้เสียเลยสักครั้ง */
      if (e.status === MSTATUS_STOP && cur !== MSTATUS_STOP &&
          e.at >= mStart && e.at <= to) breakdowns++;
      cur = e.status;
      curAt = e.at;
    });

    // ช่วงสุดท้ายยังค้างอยู่จนถึงปลายหน้าต่าง
    if (cur && curAt && to > curAt) {
      var a2 = curAt < mStart ? mStart : curAt;
      if (to > a2) {
        if (cur === MSTATUS_STOP) stopMs += to - a2;
        else if (cur === MSTATUS_PLAN) planMs += to - a2;
        else if (cur === MSTATUS_PROD) prodMs += to - a2;
      }
    }

    var spanMs = Math.max(0, to - mStart);
    var upMs = Math.max(0, spanMs - stopMs - planMs - prodMs);
    var h = function (ms) { return Math.round(ms / 36e5 * 10) / 10; };

    out.push({
      machine: name,
      days: Math.round(spanMs / 864e5 * 10) / 10,     // จำนวนวันของเครื่องนี้ ไม่ใช่ของทั้งโรงงาน
      hoursSpan: h(spanMs), hoursDown: h(stopMs),
      hoursPlanned: h(planMs), hoursProd: h(prodMs), hoursUp: h(upMs),
      breakdowns: breakdowns,
      /* Availability นับเฉพาะการหยุดที่ไม่ได้วางแผน ตามนิยามที่ใช้กันทั่วไป
         รวมการหยุดตามแผนเข้าไปด้วยจะได้ตัวเลขที่ลงโทษการทำ PM ซึ่งผิดวัตถุประสงค์ */
      availability: spanMs ? Math.round((spanMs - stopMs) / spanMs * 1000) / 10 : null,
      // MTBF จริง = ชั่วโมงที่เครื่องเดินได้ หารด้วยจำนวนครั้งที่เสียในหน้าต่างนี้
      mtbf: breakdowns ? Math.round(upMs / 36e5 / breakdowns * 10) / 10 : null,
      mttr: breakdowns ? Math.round(stopMs / 36e5 / breakdowns * 10) / 10 : null
    });
  });

  out.sort(function (a, b) { return b.hoursDown - a.hoursDown; });
  return {
    machines: out,
    days: out.reduce(function (mx, m) { return m.days > mx ? m.days : mx; }, 0),
    from: iso_(from), to: iso_(to)
  };
}

/** สถานะล่าสุดของทุกเครื่อง — ฝั่งจอเอาไปต่อกับทะเบียนและใบแจ้งซ่อมที่โหลดไว้แล้วเอง */
function apiMachineLog(token) {
  var user = requireAuth_(token, undefined, true);
  /* ส่งสถานีกลับไปด้วย ฝั่งจอจะได้รู้ว่าเครื่องไหนกดได้โดยไม่ต้องเดาจากชีต Users
     (เป็นแค่การซ่อนปุ่มให้ถูก ตัวกันจริงคือ canTouchMachine_ ที่ server) */
  return { statuses: machineStatus_(), options: MSTATUS_ALL, station: user.station || '' };
}

/* ═══════════ กระดานผังโรงงาน — อ่านอย่างเดียว ไม่ต้องล็อกอิน ═══════════
   หน้านี้ถูกเปิดค้างไว้บนจอหน้าโรงงาน จะให้คนเดินไปล็อกอินทุกเช้าไม่ไหว
   จึงเปิดให้อ่านได้โดยไม่มี token แต่ "ตัดของที่ไม่จำเป็นออกก่อนส่ง"
   ไม่ใช่ส่งชุดเดียวกับที่คนล็อกอินได้:

     ส่ง     — ชื่อเครื่อง ชื่อเดิม หมวด และสถานะเดิน/หยุดพร้อมเวลาที่เกิด
     ไม่ส่ง  — สาเหตุที่หยุด (มีรายละเอียดงานซ่อม) ผู้บันทึก รหัสเครื่อง ผู้ดูแล
               สองอย่างหลังเป็นชื่อพนักงาน ซึ่งไม่ควรหลุดให้คนที่มีแค่ลิงก์

   การเปลี่ยนสถานะยังต้องล็อกอินเหมือนเดิม — นี่คือทางอ่าน ไม่ใช่ทางเขียน
   แคชสั้น 30 วินาที กันคนเปิดค้างหลายจอแล้วยิงอ่านชีตทั้งใบทุกนาที
   (โควตารันไทม์เป็นของบัญชีเดียวที่แชร์กับระบบคลังอะไหล่) */
var CACHE_KEY_PLANT = 'plant_v1';
var CACHE_SEC_PLANT = 30;

function apiPlantBoard() {
  try {
    var hit = CacheService.getScriptCache().get(CACHE_KEY_PLANT);
    if (hit) return JSON.parse(hit);
  } catch (e) {}

  var all = machineStatus_(), lean = {};
  Object.keys(all).forEach(function (k) {
    lean[k] = { status: all[k].status, since: all[k].since };
  });

  var out = {
    machines: machines_().map(function (m) {
      return { name: m.name, group: m.group, aliases: m.aliases };
    }),
    statuses: lean,
    options: MSTATUS_ALL,
    webAppUrl: ScriptApp.getService().getUrl(),
    at: new Date().toISOString()
  };

  try {
    CacheService.getScriptCache().put(CACHE_KEY_PLANT, JSON.stringify(out), CACHE_SEC_PLANT);
  } catch (e) {}
  return out;
}

/* เขียนแถวสถานะหนึ่งแถว — ไม่ตรวจสิทธิ์ ผู้เรียกเป็นคนตัดสินว่าใครเรียกได้
   มีสามทางที่เรียกเข้ามา: สวิตช์บนการ์ด (หัวหน้า) · เปิดใบแจ้งซ่อม · ตรวจรับงาน
   สองทางหลังไม่ต้องล็อกอินโดยตั้งใจ เพราะคนที่ยืนอยู่หน้าเครื่องคือคนที่รู้จริง
   ทุกแถวจึงบังคับมี "ผู้บันทึก" และใบที่อ้างถึง เพื่อให้ตามย้อนได้ว่าใครสั่งหยุด */
function logMachineStatus_(name, status, note, by, since, heldLock) {
  /* heldLock = ผู้เรียกถือ script lock อยู่แล้ว (apiCreateTicket ถืออยู่ตอนเปิดใบ)
     เอกสารของ Apps Script ไม่ได้รับประกันว่า Lock เป็น reentrant
     ถ้าไม่ใช่ จะได้อย่างใดอย่างหนึ่ง: รอจนหมดเวลา 20 วินาทีแล้วเขียนไม่สำเร็จ
     หรือ releaseLock ข้างในไปปลดล็อกของข้างนอกก่อนเวลา ซึ่งอันหลังอันตรายกว่ามาก
     เพราะเปิดช่องให้สองคนได้เลขใบแจ้งซ่อมเดียวกัน — เลี่ยงทั้งสองทางด้วยการไม่ล็อกซ้อน */
  var lock = heldLock ? null : LockService.getScriptLock();
  if (lock) lock.waitLock(20000);
  try {
    var sh = mstatusSheet_(true);
    sh.appendRow([new Date(), deFormula_(name), status, since || new Date(),
                  deFormula_(truncate_(note || '')), deFormula_(truncate_(by || 'ระบบ'))]);
    SpreadsheetApp.flush();
  } finally {
    if (lock) lock.releaseLock();
  }
  writeAudit_('เปลี่ยนสถานะเครื่องจักร', name, [{
    field: 'สถานะเครื่อง', oldValue: '', newValue: status + (note ? ' — ' + note : '')
  }], by || 'ระบบ');
}

/** ยังมีใบอื่นที่ยังไม่จบ และระบุว่าเครื่องนี้หยุดเดิน อยู่อีกไหม (ไม่นับใบที่ส่งมา)
    ถ้ามี ห้ามปลดให้กลับมาเดิน — ปิดใบหนึ่งไม่ได้แปลว่าเรื่องที่ทำให้เครื่องหยุดจบทุกเรื่อง */
function isDownTicket_(t, machine, exceptId) {
  return t.machine_name === machine &&
         t.ticket_id !== exceptId &&
         t.machine_down === MACHINE_DOWN_YES &&
         t.status !== STATUS_DONE && t.status !== STATUS_CANCEL;
}

function otherDownTickets_(machine, exceptId) {
  return rowsToObjects_().filter(function (t) { return isDownTicket_(t, machine, exceptId); });
}

/** เครื่องนี้อยู่ในความดูแลของคนคนนี้ไหม
    ทะเบียนเครื่องจักรเก็บ "ชื่อสถานี" ไว้ในคอลัมน์ผู้ดูแล ฝั่งคนเก็บที่คอลัมน์สถานีประจำในชีต Users
    หัวหน้าขึ้นไปแตะได้ทุกเครื่อง ช่างแตะได้เฉพาะสถานีตัวเอง — เช็คที่ server ไม่ใช่แค่ซ่อนปุ่ม */
function canTouchMachine_(user, machine) {
  if ((RANK[user.role] || 0) >= RANK.LEAD) return true;
  var st = String(user.station || '').trim();
  if (!st) return false;
  if (st.toUpperCase() === 'ALL') return true;        // คำที่ใช้จริงในชีต แปลว่าดูแลทั้งโรงงาน
  var list = machines_();
  for (var i = 0; i < list.length; i++) {
    if (list[i].name === machine) return String(list[i].owner || '').trim() === st;
  }
  return false;
}

/** บันทึกว่าเครื่องหยุดหรือกลับมาเดิน — ช่างทำได้เฉพาะเครื่องในสถานีตัวเอง */
function apiSetMachineStatus(token, machine, payload) {
  var user = requireAuth_(token);
  payload = payload || {};

  var name = assertKnownMachine_(machine);        // กันชื่อแตก ใช้ตัวเดียวกับใบแจ้งซ่อม
  if (!canTouchMachine_(user, name)) {
    throw new Error('เครื่อง "' + name + '" ไม่ได้อยู่ในสถานีที่คุณดูแล — แจ้งหัวหน้างานแทน');
  }

  var status = String(payload.status || '').trim();
  if (MSTATUS_ALL.indexOf(status) === -1) {
    throw new Error('สถานะต้องเป็น: ' + MSTATUS_ALL.join(' · '));
  }

  /* หยุดเครื่องโดยไม่บอกว่าทำไม = แถวที่อ่านย้อนแล้วไม่ได้อะไร
     หยุดตามแผนก็ต้องบอก ว่าเป็น PM หัวข้อไหน ไม่งั้นแยกไม่ออกว่าหยุดคุ้มหรือเปล่า
     ตอนกลับมาเดินไม่บังคับ เพราะเหตุผลคือ "เสร็จแล้ว" ซึ่งรู้กันอยู่ */
  var note = String(payload.note || '').trim();
  if (status !== MSTATUS_RUN && !note) throw new Error('ระบุสาเหตุที่เครื่องหยุดด้วย');

  var since = toDate_(payload.since) || new Date();
  if (since > new Date(Date.now() + 5 * 60000)) throw new Error('เวลาที่เกิดจริงเป็นเวลาในอนาคต');
  /* ย้อนหลังได้ แต่ไม่ใช่ย้อนไปปี 2000 — ของจริงคือ "ลืมบันทึกเมื่อวาน" ไม่ใช่เมื่อปีที่แล้ว
     ไม่มีเพดาน แถวที่ใส่วันเก่ามาก ๆ จะไปยืดช่วงเวลาที่ใช้คิด Availability ของเครื่องนั้นทั้งก้อน */
  if (since < new Date(Date.now() - 60 * 864e5)) {
    throw new Error('ย้อนหลังได้ไม่เกิน 60 วัน — ถ้าต้องแก้ของเก่ากว่านั้น แก้ที่ชีตโดยตรง');
  }

  logMachineStatus_(name, status, note, user.name + ' (' + user.role + ')', since);
  return { ok: true, statuses: machineStatus_() };
}

/* ═══════════ ไทม์ไลน์ย้อนเหตุการณ์ ═══════════
   คำถามที่ระบบยังตอบไม่ได้คือ "เครื่องพังตอนบ่ายสามวันศุกร์ ก่อนหน้านั้นเกิดอะไรบ้าง"
   คำตอบกระจายอยู่สี่ที่ — ใบแจ้งซ่อม ตาราง PM เช็คชีตประจำวัน และบันทึกพารามิเตอร์
   ซึ่งไม่มีใครเปิดพร้อมกันสี่หน้าจอแล้วไล่เทียบเวลาเอง

   เอามาเรียงบนแกนเวลาเดียว แล้วรูปแบบที่มองไม่เห็นตอนแยกกันอยู่จะโผล่มาเอง
   เช่น ค่าอุณหภูมิไต่ขึ้นสามรอบติด แล้ววันรุ่งขึ้นเครื่องหยุด

   ทุกแหล่งถูกห่อ try/catch แยกกัน — ชีตพารามิเตอร์ยังไม่ได้ตั้งค่า
   ต้องไม่ทำให้ไทม์ไลน์ทั้งหน้าใช้ไม่ได้ แค่ขาดแถวของแหล่งนั้นไป */

function tlPush_(out, at, kind, title, detail, ref, bad) {
  if (!at) return;
  out.push({ at: at, kind: kind, title: title, detail: detail || '', ref: ref || '', bad: !!bad });
}

/** "16.00" -> "16:00" · "7.00" -> "07:00" — ต้นทางเก็บรอบเป็นข้อความแบบนี้ */
function tlRoundTime_(round) {
  var h = String(round || '').split('.')[0].trim();
  if (!h) return '00:00';
  return ('0' + h).slice(-2) + ':00';
}

/* สถานะเดิน/หยุดของเครื่องเดียวในช่วง [from, to] — คืนแถบช่วงเวลา + เหตุการณ์เปลี่ยนสถานะ + ตัวเลขสรุป
   ใช้เกณฑ์เดียวกับ apiMachineUptime (เรียงตามเวลาที่เกิดจริง · ทิ้งสถานะที่ไม่รู้จัก ·
   Availability นับเฉพาะ "หยุดเสีย") เพื่อให้หน้าไทม์ไลน์กับรายงาน Availability ไม่ขัดกัน
   ช่วงก่อนเหตุการณ์แรกของเครื่อง = ไม่รู้ ไม่ใช่ "เดิน" — ไม่วาดแถบ และไม่นับเข้าตัวหาร */
function tlStatus_(name, from, to) {
  var none = { bands: [], events: [], stats: null };
  if (!(to > from)) return none;
  var sh;
  try { sh = mstatusSheet_(false); } catch (e) { return none; }
  if (!sh || sh.getLastRow() < 2) return none;
  var vals = sh.getDataRange().getValues();
  var head = vals.shift().map(function (h) { return String(h || '').trim(); });
  var ix = {};
  head.forEach(function (h, i) { ix[h] = i; });
  var g = function (r, n) { return ix[n] === undefined ? '' : r[ix[n]]; };

  var evs = vals.map(function (r) {
    var raw = String(g(r, 'เครื่องจักร') || '').trim(), st = String(g(r, 'สถานะ') || '').trim();
    return {
      machine: canonical_(raw) || raw, status: MSTATUS_LEGACY[st] || st,
      at: toDate_(g(r, 'เวลาที่เกิดจริง')) || toDate_(g(r, 'เวลาบันทึก')),
      note: String(g(r, 'สาเหตุ/อาการ') || '').trim(), by: String(g(r, 'ผู้บันทึก') || '').trim()
    };
  }).filter(function (e) {
    return e.machine === name && e.at && MSTATUS_ALL.indexOf(e.status) > -1;
  }).sort(function (a, b) { return a.at - b.at; });
  if (!evs.length) return none;

  var bands = [], events = [], cur = null, curAt = null, breakdowns = 0;
  var clip = function (st, a0, b0) {
    var a = a0 < from ? from : a0, b = b0 > to ? to : b0;
    if (!(b > a)) return;
    var last = bands[bands.length - 1];
    if (last && last.status === st && last.e === a.getTime()) last.e = b.getTime();
    else bands.push({ s: a.getTime(), e: b.getTime(), status: st });
  };
  evs.forEach(function (e) {
    if (cur && e.at > curAt) clip(cur, curAt, e.at);
    if (e.at >= from && e.at <= to) {
      events.push(e);
      if (e.status === MSTATUS_STOP && cur !== MSTATUS_STOP) breakdowns++;
    }
    cur = e.status; curAt = e.at;
  });
  if (cur && to > curAt) clip(cur, curAt, to);

  var ms = {}, known = 0;
  bands.forEach(function (b) { ms[b.status] = (ms[b.status] || 0) + (b.e - b.s); known += b.e - b.s; });
  var h1 = function (x) { return Math.round((x || 0) / 36e5 * 10) / 10; };
  return {
    bands: bands, events: events,
    stats: {
      hoursKnown: h1(known), hoursWindow: h1(to - from),
      hoursDown: h1(ms[MSTATUS_STOP]), hoursPlan: h1(ms[MSTATUS_PLAN]), hoursProd: h1(ms[MSTATUS_PROD]),
      breakdowns: breakdowns,
      availability: known ? Math.round((known - (ms[MSTATUS_STOP] || 0)) / known * 1000) / 10 : null
    }
  };
}

/**
 * เหตุการณ์ทั้งหมดของเครื่องหนึ่งในช่วงวันที่กำหนด เรียงใหม่ -> เก่า
 * @param {string} machine ชื่อเครื่องในทะเบียน CMMS
 */
function apiTimeline(token, machine, fromYmd, toYmd) {
  requireAuth_(token, undefined, true);
  var name = canonical_(machine);
  if (!name) throw new Error('ต้องเลือกเครื่องจักรก่อน');

  var tz = Session.getScriptTimeZone();
  var to = /^\d{4}-\d{2}-\d{2}$/.test(String(toYmd || '')) ? toYmd : dayKey_(new Date());
  var from = /^\d{4}-\d{2}-\d{2}$/.test(String(fromYmd || '')) ? fromYmd : to;
  if (from > to) { var t = from; from = to; to = t; }

  var out = [];
  function stamp(v) {
    var d = toDate_(v);
    if (!d) return '';
    var key = Utilities.formatDate(d, tz, 'yyyy-MM-dd');
    return (key >= from && key <= to) ? Utilities.formatDate(d, tz, 'yyyy-MM-dd HH:mm') : '';
  }

  /* ── ใบแจ้งซ่อม ── ใบเดียวให้ได้หลายจุดบนแกนเวลา
     แจ้ง / เริ่มซ่อม / ซ่อมเสร็จ เป็นคนละเหตุการณ์กัน การยุบเป็นจุดเดียว
     จะทำให้มองไม่เห็นว่าใบที่แจ้งไว้สามวันเพิ่งมีคนเริ่มทำเมื่อวาน */
  try {
    rowsToObjects_().forEach(function (t) {
      if (canonical_(t.machine_name) !== name) return;
      tlPush_(out, stamp(t.created_at), 'ticket', 'แจ้งซ่อม ' + t.ticket_id,
        String(t.description || ''), t.ticket_id, t.priority === 'วิกฤต');
      tlPush_(out, stamp(t.started_at), 'ticket', 'เริ่มซ่อม ' + t.ticket_id,
        String(t.technician || t.assignee || ''), t.ticket_id, false);
      tlPush_(out, stamp(t.completed_at), 'ticket', 'ซ่อมเสร็จ ' + t.ticket_id,
        String(t.solution || ''), t.ticket_id, false);
    });
  } catch (e) {}

  /* ── งาน PM ── วันที่วางแผนกับวันที่ทำจริงเป็นคนละจุด
     ระยะห่างระหว่างสองจุดนี้คือสิ่งที่บอกว่าแผนถูกเลื่อนไปนานแค่ไหนก่อนเครื่องจะพัง */
  try {
    var pack = pmRows_(), i = pmIdx_(pack.head);
    pack.rows.forEach(function (r) {
      var o = pmObj_(r, i);
      if (canonical_(o.machine) !== name) return;
      if (o.planned >= from && o.planned <= to && o.status !== PM_DONE) {
        /* ยกเลิก/เลื่อนแสดงเหตุผลด้วย — ไม่งั้นแถวสีเดียวกันสามแถวติดกันดูเหมือนข้อมูลเพี้ยน */
        var why = (o.status === PM_SKIP || o.status === PM_MOVED) && o.reason ? ' · ' + o.reason : '';
        tlPush_(out, o.planned + ' 00:00', 'pm', 'PM ตามแผน: ' + o.task,
          o.status + (o.owner ? ' · ' + o.owner : '') + why, o.id, o.status === PM_MOVED);
      }
      /* เฉพาะแถวที่เสร็จแล้วจริง (pmObj_ คืน actual เฉพาะสถานะ "เสร็จแล้ว") · บอกวันที่วางแผนไว้ด้วยเมื่อทำคนละวัน
         ข้อมูล PM เก็บเป็นวัน ไม่มีเวลา — ปลายทางแสดง "ทั้งวัน" แทน 00:00 */
      if (o.actual && o.actual >= from && o.actual <= to) {
        tlPush_(out, o.actual + ' 00:00', 'pm', 'ทำ PM เสร็จ: ' + o.task,
          (o.owner || '') + (o.planned && o.planned !== o.actual ? (o.owner ? ' · ' : '') + 'วางแผนไว้ ' + o.planned : ''), o.id, false);
      }
    });
  } catch (e) {}

  /* ── เช็คชีตประจำวัน ── ค่าที่ช่างติ๊กว่าผิดปกติคือสัญญาณแรกสุดที่ระบบมี
     มักมาก่อนใบแจ้งซ่อมหลายวัน แต่ไม่เคยมีใครย้อนกลับไปดู */
  try {
    var colMachine = String(cfg_('คอลัมน์เครื่องจักร', 'เครื่องจักร'));
    var colBy      = String(cfg_('คอลัมน์ผู้ตรวจ', 'ผู้ตรวจ'));
    var colResult  = String(cfg_('คอลัมน์ผลการตรวจ', 'ผลการตรวจ'));
    var badWord    = String(cfg_('คำว่าผิดปกติ', 'ผิดปกติ'));
    readCheckRange_(from, to).forEach(function (r) {
      if (canonical_(r[colMachine]) !== name) return;
      var res = String(r[colResult] || '');
      tlPush_(out, Utilities.formatDate(r.__ts, tz, 'yyyy-MM-dd HH:mm'), 'check',
        'เช็คชีตประจำวัน', res + (r[colBy] ? ' · ' + r[colBy] : ''), '',
        res.indexOf(badWord) > -1);
    });
  } catch (e) {}

  /* ── บันทึกพารามิเตอร์ ── รอบที่ค่าหลุดมาตรฐานคือสัญญาณที่ละเอียดที่สุดในระบบ
     เพราะมันเป็นตัวเลข ไม่ใช่ความรู้สึกของคนที่เดินผ่าน */
  try {
    var defs = paramDefs_();
    var mine = {};
    Object.keys(defs).forEach(function (id) {
      if (paramCmmsName_(id, defs[id].name) === name) mine[id] = defs[id];
    });
    if (Object.keys(mine).length) {
      paramLogs_().forEach(function (x) {
        var d = mine[x.machine];
        if (!d || x.date < from || x.date > to) return;
        var bad = kvCheck_(x.values, d.std, d.tol);
        var lab = paramLabels_(d);
        tlPush_(out, x.date + ' ' + tlRoundTime_(x.round), 'param',
          'บันทึกพารามิเตอร์ รอบ ' + x.round + ' น.',
          (bad.length
            ? 'หลุด ' + bad.length + ' ค่า — ' + bad.slice(0, 3).map(function (a) {
                return (lab[a.key] ? lab[a.key].label : a.key) + ' ' + a.actual;
              }).join(' · ')
            : 'ค่าปกติ') + (x.operator ? ' · ' + x.operator : '') +
          (x.status ? ' · ' + x.status : ''),
          x.machine, bad.length > 0);
      });
    }
  } catch (e) {}

  /* ── สถานะเดิน/หยุด ── ทั้งเป็นเหตุการณ์บนแกนเวลา และเป็นแถบช่วงเวลาให้หน้าไทม์ไลน์วาด
     ปลายช่วงไม่เกิน "ตอนนี้" — วันนี้ยังไม่จบ ห้ามนับชั่วโมงในอนาคตเป็นเวลาเดิน */
  var bands = [], stats = null;
  try {
    var p = function (ymd, endOfDay) {
      var a = ymd.split('-');
      return endOfDay ? new Date(+a[0], +a[1] - 1, +a[2], 23, 59, 59, 999) : new Date(+a[0], +a[1] - 1, +a[2]);
    };
    var now = new Date(), end = p(to, true);
    var st = tlStatus_(name, p(from, false), end > now ? now : end);
    /* ส่งเป็นข้อความเวลาตามโซนของสคริปต์ (แบบเดียวกับ events) ไม่ใช่ epoch —
       เบราว์เซอร์ที่ตั้งโซนเวลาอื่นจะวาดแถบเหลื่อมจากเหตุการณ์ถ้าแปลงเอง */
    var wall = function (ms) { return Utilities.formatDate(new Date(ms), tz, 'yyyy-MM-dd HH:mm'); };
    bands = st.bands.map(function (b) { return { s: wall(b.s), e: wall(b.e), status: b.status }; });
    stats = st.stats;
    st.events.forEach(function (e) {
      tlPush_(out, stamp(e.at), 'status', 'สถานะเครื่อง: ' + e.status,
        (e.note || '') + (e.by ? (e.note ? ' · ' : '') + e.by : ''), '', e.status === MSTATUS_STOP);
    });
  } catch (e) {}

  out.sort(function (a, b) { return b.at.localeCompare(a.at); });
  return { machine: name, from: from, to: to, events: out, bands: bands, stats: stats };
}

/* ─────────── แจ้งเตือนอีเมล ─────────── */

function mailOn_() { return String(cfg_('เปิดแจ้งเตือน', 'ใช่')).trim() !== 'ไม่'; }

function sendMail_(to, subject, htmlBody) {
  if (!mailOn_()) return;
  to = String(to || '').trim();
  if (!to) return;
  try {
    MailApp.sendEmail({ to: to, subject: '[แจ้งซ่อม] ' + subject, htmlBody: htmlBody, name: String(cfg_('ชื่อระบบ', 'EngineerHub')) });
  } catch (err) {
    Logger.log('ส่งอีเมลไม่สำเร็จ: ' + err.message);   // โควตาเต็มก็ไม่ควรทำให้งานหลักพัง
  }
}

function ticketLink_() {
  try { return ScriptApp.getService().getUrl(); } catch (e) { return ''; }
}

function esc_(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/* ช่องผู้รับผิดชอบเก็บได้หลายชื่อ คั่นด้วยจุลภาค — หนึ่งงานมีช่างช่วยกันหลายคนได้
   เก็บในคอลัมน์เดิมไม่เปลี่ยนโครงชีต ใบเก่าที่มีชื่อเดียวจึงอ่านได้เหมือนเดิม

   ห้ามเทียบด้วย indexOf บนสตริงดิบเด็ดขาด — "ชล" จะไปแมตช์ "ช่างชล" ด้วย
   ต้องแตกเป็นรายชื่อก่อนแล้วเทียบตรงตัวเสมอ */
function nameList_(v) {
  return String(v == null ? '' : v).split(',')
    .map(function (x) { return x.trim(); })
    .filter(String);
}

/* ชื่อเก่า -> ชื่อมาตรฐาน ฝั่งคน (คู่แฝดของ aliasMap_ ที่ทำกับเครื่องจักร)
   ไม่รวมสองตารางเข้าด้วยกันโดยตั้งใจ — ชื่อช่างกับชื่อเครื่องอยู่คนละ namespace
   ถ้าบังเอิญซ้ำกันจะแปลงข้ามประเภทกันเงียบ ๆ ซึ่งหายากกว่าปัญหาที่กำลังแก้ */
var techAliasCache_ = null;
function techAlias_() {
  if (techAliasCache_) return techAliasCache_;
  var map = {};
  team_().forEach(function (u) {
    map[u.name.toLowerCase()] = u.name;
    (u.aliases || []).forEach(function (a) { map[a.toLowerCase()] = u.name; });
  });
  techAliasCache_ = map;
  return map;
}

/** แปลงรายชื่อ (คั่นจุลภาค) ให้เป็นชื่อมาตรฐาน ตัดชื่อซ้ำออก
    ชื่อที่ไม่รู้จักปล่อยผ่าน ไม่ throw — ใบเก่ามีทั้ง "Supplier" และชื่อคนที่ลาออกไปแล้ว
    ถ้าปฏิเสธจะแก้ใบเก่าไม่ได้เลย ซึ่งแย่กว่าปล่อยให้ชื่อแปลกค้างอยู่ */
function canonTech_(v) {
  var map = techAlias_(), seen = {}, out = [];
  nameList_(v).forEach(function (n) {
    var c = map[n.toLowerCase()] || n;
    if (!seen[c.toLowerCase()]) { seen[c.toLowerCase()] = 1; out.push(c); }
  });
  return out.join(', ');
}

/* ═══ ตรวจไฟล์ต้นทางหลังตั้ง Script Property ═══
   รันเองจากเมนู Apps Script หลังตั้ง PARAM_SHEET_ID / CHECK_SHEET_ID

   ต้องมีตัวนี้เพราะ "ใส่ id ผิดไฟล์" กับ "ใส่ถูกแต่ชื่อเครื่องไม่ตรงทะเบียน"
   หน้าตาบนหน้าจอเหมือนกันเป๊ะ — การ์ดว่าง ๆ ที่ไม่มี error ให้จับ
   อ่านอย่างเดียว ไม่แก้ไฟล์ไหนทั้งนั้น */
function sourceAudit() {
  ownerOnly_();
  var NL = '\n', out = [], reg = machines_();
  out.push('ทะเบียนเครื่องจักร: ' + reg.length + ' เครื่อง' +
    (reg.length ? '' : ' — ยังไม่ได้รัน setup() หรือชีตยังว่าง'));

  /* ชื่อที่ผูกทะเบียนไม่ติด = หน้าจอเห็นเครื่องนั้น แต่เปิดใบแจ้งซ่อมจากมันไม่ได้
     ใช้ตัวจับคู่ตัวเดียวกับที่หน้าจอใช้จริง ไม่งั้นรายงานผ่านแต่ของจริงไม่ผ่าน */
  var nameReport = function (names) {
    if (!reg.length) return '  (ข้ามการตรวจชื่อ — ยังไม่มีทะเบียนเครื่องจักร)';
    var hit = [], miss = [];
    names.forEach(function (n) { (paramCmmsName_(n, n) ? hit : miss).push(n); });
    var s = '  เครื่องที่เห็น ' + names.length +
      ' · ผูกทะเบียนติด ' + hit.length + ' · ไม่ติด ' + miss.length;
    if (miss.length) s += NL + miss.map(function (n) { return '    ✗ ' + n; }).join(NL);
    return s;
  };

  out.push('', '── พารามิเตอร์ · PARAM_SHEET_ID ' +
    (prop_('PARAM_SHEET_ID') ? 'ตั้งแล้ว' : 'ยังไม่ได้ตั้ง (ใช้ไฟล์ CMMS เอง)') + ' ──');
  try {
    out.push('  ไฟล์: ' + paramSS_().getName());
    out.push('  ชีตบันทึกที่ใช้: ' + paramLogSheets_().map(function (sh) {
      return sh.getName() + ' (' + Math.max(0, sh.getLastRow() - 1) + ' แถว)';
    }).join(' · '));
  } catch (e) { out.push('  ✗ เปิดไฟล์ไม่ได้: ' + e.message); }
  try {
    var cl = paramChecklist_(), ck = Object.keys(cl), nf = 0;
    ck.forEach(function (k) {
      cl[k].groups.forEach(function (g) { nf += g.fields.length; });
    });
    out.push('  เช็คลิสต์พารามิเตอร์: ' + ck.length + ' เครื่อง ' + nf + ' ช่อง' +
      (ck.length ? '' : ' — ยังไม่ได้วางชีต เครื่องที่ไม่เคยมีข้อมูลจะไม่ขึ้นบนหน้าจอ'));
  } catch (e) { out.push('  ✗ เช็คลิสต์: ' + e.message); }
  try {
    var defs = paramDefs_();
    out.push(nameReport(Object.keys(defs).map(function (k) { return defs[k].name || k; })));
  } catch (e) { out.push('  ✗ อ่านรายการเครื่องไม่ได้: ' + e.message); }

  out.push('', '── เช็คชีตประจำวัน · CHECK_SHEET_ID ' +
    (prop_(CHECK_PROP_ID) ? 'ตั้งแล้ว' : 'ยังไม่ได้ตั้ง (ใช้ชีต Daily Check ในไฟล์ CMMS)') + ' ──');
  try {
    out.push('  ไฟล์: ' + checkSS_().getName());
    var seen = {}, sheets = checkFormSheets_();
    if (!sheets.length)
      out.push('  ✗ ไม่เจอชีตคำตอบสักใบ — ชีตคำตอบต้องมีทั้งคอลัมน์เครื่องจักรและประทับเวลา');
    sheets.forEach(function (x) {
      var n = 0;
      x.head.forEach(function (h) { if (checkItemHead_(h)) n++; });
      out.push('  ' + x.sh.getName() + ' — ' + Math.max(0, x.sh.getLastRow() - 1) +
        ' แถว · ' + n + ' ข้อตรวจ · ผู้ตรวจ: ' +
        (x.meta.by > -1 ? String(x.head[x.meta.by]) : '✗ ไม่มีคอลัมน์'));
      x.sh.getRange(2, x.meta.machine + 1, x.sh.getLastRow() - 1, 1).getValues()
        .forEach(function (r) {
          var v = String(r[0] || '').trim();
          if (v) seen[v] = 1;
        });
    });
    out.push(nameReport(Object.keys(seen).sort()));
  } catch (e) { out.push('  ✗ เปิดไฟล์ไม่ได้: ' + e.message); }

  out.push('', 'ชื่อที่ขึ้น ✗ — เอาไปใส่ช่อง "ชื่อเดิมที่เคยใช้" ของเครื่องนั้นในชีต ' +
    SHEET_MACHINES + ' (คั่นหลายชื่อด้วย ,) แล้วรัน clearCache()');

  var msg = out.join(NL);
  Logger.log(msg);
  return msg;
}

/* รันเองจากเมนู Apps Script — กวาดชื่อในช่อง "ผู้เข้าซ่อม" ทั้งไฟล์ แล้วรายงานว่าเจอชื่ออะไรบ้าง

   ตัวนี้ไม่แก้ข้อมูล แค่รายงาน เพราะการชี้ว่า "ชล" คือคนเดียวกับ "ช่างชล" เป็นเรื่องที่หัวหน้าช่างรู้
   ระบบเดาแทนแล้วเดาผิด = เครดิตงานไปอยู่ผิดคน ซึ่งแก้ยากกว่าปล่อยให้คนตัดสินตั้งแต่แรก */
/* ═══ เติมผู้ดูแลให้เครื่องที่ยังว่าง ═══
   งานครั้งเดียว รันจบแล้วลบฟังก์ชันนี้ทิ้งได้

   ค่าในตารางมาจากหัวหน้า ไม่ใช่ระบบเดา — ผูกผิดสถานีแปลว่าช่างผิดคนไปตรวจ
   อ้างด้วยชื่อเครื่อง ไม่ใช่เลขแถว — แทรกแถวทีหนึ่งแล้วเลขแถวเลื่อนหมด
   และเติมเฉพาะช่องที่ยังว่าง — ของที่มีคนกรอกไว้แล้วห้ามทับ */
var OWNER_FILL = {
  'Powder mill': 'EXT',
  'Wpc crusher': 'EXT',
  'Arm saw': 'MT',
  'Drill press': 'MT',
  'Hot and cold mixer 1': 'EXT',
  'Exhaust fan-EX1': 'EXT',
  'Exhaust fan-EX2': 'EXT',
  'Exhaust fan-UV1': 'UV',
  'Exhaust fan-UV2': 'UV',
  'Blower 1': 'EXT',
  'Blower 2': 'EXT',
  'พัดลมอัดอากาศ Ext': 'EXT'
};

function fillMachineOwners() {
  ownerOnly_();
  var NL = String.fromCharCode(10);
  var sh = sheet_(SHEET_MACHINES);
  var vals = sh.getDataRange().getValues();
  var head = vals[0].map(function (h) { return String(h || '').trim(); });
  var cName = head.indexOf('ชื่อเครื่องจักร');
  var cOwn = head.indexOf('ผู้ดูแล');
  if (cName < 0 || cOwn < 0) {
    throw new Error('หาคอลัมน์ "ชื่อเครื่องจักร" หรือ "ผู้ดูแล" ไม่เจอ');
  }

  var done = [], skip = [], miss = {};
  Object.keys(OWNER_FILL).forEach(function (k) { miss[k] = 1; });

  for (var i = 1; i < vals.length; i++) {
    var name = String(vals[i][cName] || '').trim();
    var want = OWNER_FILL[name];
    if (!want) continue;
    delete miss[name];
    var cur = String(vals[i][cOwn] || '').trim();
    if (cur) { skip.push(name + ' — มีค่าอยู่แล้ว: ' + cur); continue; }
    sh.getRange(i + 1, cOwn + 1).setValue(want);
    done.push('แถว ' + (i + 1) + ' ' + name + ' → ' + want);
  }

  if (done.length) clearCache();   // ไม่ล้าง หน้าจอจะยังใช้ทะเบียนชุดเก่าไปอีก 5 นาที

  var left = Object.keys(miss);
  var msg = 'เติมแล้ว ' + done.length + ' · ข้าม ' + skip.length +
    ' · ไม่เจอชื่อนี้ในทะเบียน ' + left.length + NL +
    done.concat(skip).map(function (x) { return '  ' + x; }).join(NL) +
    (left.length ? NL + '  ✗ ' + left.join(NL + '  ✗ ') : '');
  Logger.log(msg);
  return msg;
}

function techAudit() {
  ownerOnly_();
  var map = techAlias_(), count = {}, rows = rowsToObjects_();
  rows.forEach(function (t) {
    nameList_(t.technician).forEach(function (n) { count[n] = (count[n] || 0) + 1; });
  });

  var known = [], unknown = [];
  Object.keys(count).sort(function (a, b) { return count[b] - count[a]; }).forEach(function (n) {
    var hit = map[n.toLowerCase()];
    (hit ? known : unknown).push('  ' + n + ' (' + count[n] + ' ใบ)' +
      (hit && hit !== n ? ' -> ' + hit : ''));
  });

  var NL = '\n';
  var msg = 'ใบทั้งหมด ' + rows.length + ' · ชื่อในช่อง "ผู้เข้าซ่อม" ' +
    Object.keys(count).length + ' แบบ' + NL + NL +
    'รู้จักแล้ว ' + known.length + ' แบบ:' + NL + (known.join(NL) || '  -') + NL + NL +
    'ยังไม่รู้จัก ' + unknown.length + ' แบบ:' + NL + (unknown.join(NL) || '  -') + NL + NL +
    (unknown.length
      ? 'ชื่อที่ยังไม่รู้จัก — ถ้าเป็นคนในทีม ใส่ลงช่อง "ชื่อเดิมที่เคยใช้" ของคนนั้นในชีต Users ' +
        '(คั่นหลายชื่อด้วย ,) แล้วรัน clearCache() · ถ้าเป็นร้านนอก ย้ายไปช่อง "ผู้รับซ่อมภายนอก"'
      : 'ชื่อครบทุกแบบแล้ว — สถิติรายคนเชื่อถือได้');
  Logger.log(msg);
  return msg;
}

/* ═══ ตรวจคุณภาพข้อมูล ═══
   รันเองจากเมนู Apps Script — อ่านอย่างเดียว ไม่แก้อะไรสักช่อง

   ของเดิม "เครื่องไหนยังไม่มีผู้ดูแล" ต้องมีคนนั่งไล่ดูเอง
   รายการที่คนต้องจำ คือรายการที่จะหลุด จึงให้ชีตตรวจตัวเองแทน

   ทุกข้อที่ขึ้นต้องบอกได้ว่า "ไปแก้ที่ไหน" ไม่ใช่แค่บอกว่าผิด */
function dataIssues() {
  ownerOnly_();
  var NL = String.fromCharCode(10), out = [], total = 0;

  /** หัวข้อหนึ่งกอง — ไม่มีปัญหาก็ยังพิมพ์ เพื่อให้รู้ว่าตรวจแล้วจริง */
  function sect(title, lines, how) {
    total += lines.length;
    out.push('', '── ' + title + ' · ' +
      (lines.length ? '⚠ ' + lines.length : '✓ ไม่มี') + ' ──');
    lines.slice(0, 30).forEach(function (x) { out.push('  ' + x); });
    if (lines.length > 30) out.push('  … อีก ' + (lines.length - 30) + ' รายการ');
    if (lines.length && how) out.push('  → ' + how);
  }

  /* กองหนึ่งล้มไม่ควรลากกองที่เหลือลงไปด้วย
     เช่น เปิดไฟล์พารามิเตอร์ไม่ได้ ก็ยังต้องรู้ว่าเครื่องไหนไม่มีผู้ดูแล */
  function safe(fn) {
    try { return fn(); } catch (e) { return ['✗ ตรวจไม่ได้: ' + e.message]; }
  }

  // ══ ทะเบียนเครื่องจักร ══
  sect('เครื่องจักรไม่มีผู้ดูแล', safe(function () {
    return machines_().filter(function (m) { return !m.owner; })
      .map(function (m) { return m.name + ' (' + m.group + ')'; });
  }), 'ชีต ' + SHEET_MACHINES + ' ช่อง "ผู้ดูแล" — ' +
      'เครื่องที่ว่างจะไม่ขึ้นในโหมด "เครื่องของฉัน" ของใครเลย');

  sect('ชื่อ/รหัสเครื่องซ้ำกัน', safe(function () {
    var byName = {}, byCode = {}, bad = [];
    machines_().forEach(function (m) {
      var n = m.name.toLowerCase();
      if (byName[n]) bad.push('ชื่อซ้ำ: ' + m.name);
      byName[n] = 1;
      if (m.code) {
        var c = m.code.toLowerCase();
        if (byCode[c]) bad.push('รหัสซ้ำ: ' + m.code + ' (' + m.name + ')');
        byCode[c] = 1;
      }
    });
    return bad;
  }), 'ชื่อซ้ำทำให้สถิติรายเครื่องแตกเป็นสองก้อน');

  // ══ ผู้ใช้ ══
  sect('ผู้ใช้ในชีต Users', safe(function () {
    var bad = [], seen = {}, ok = { ALL: 1 };
    /* เทียบกับสถานีที่มีเครื่องอยู่จริง — นี่คือสิ่งที่ตัวกรองเทียบ
       เทียบกับรายชื่อในโค้ดจะฟ้องทุกคนเวลาชื่อสถานีเปลี่ยน ทั้งที่ระบบยังทำงานถูก */
    stations_().forEach(function (x) { ok[x] = 1; });
    readSheet_(SHEET_USERS).forEach(function (u) {
      var mail = String(u['อีเมล'] || '').trim().toLowerCase();
      var name = String(u['ชื่อ-นามสกุล'] || '').trim();
      if (!name) return;
      if (!mail) bad.push(name + ' — ไม่มีอีเมล ล็อกอินไม่ได้');
      else if (seen[mail]) bad.push(name + ' — อีเมลซ้ำกับคนก่อน: ' + mail);
      seen[mail] = 1;
      var role = String(u['บทบาท'] || '').trim().toUpperCase();
      if (!knownRole_(role)) bad.push(name + ' — บทบาท "' + role + '" ไม่มีในระบบ (ได้สิทธิ์ต่ำกว่าช่าง)');
      var st = String(u['สถานีประจำ'] || '').trim();
      if (st && !ok[st]) bad.push(name + ' — สถานี "' + st + '" ไม่มีเครื่องสักเครื่องในทะเบียน');
    });
    return bad;
  }), 'ชีต ' + SHEET_USERS + ' — ห้ามสลับลำดับคอลัมน์ 1-9');

  // ══ เช็คลิสต์พารามิเตอร์ ══
  var cl = null;
  try { cl = paramChecklist_(); } catch (e) { cl = null; }

  sect('ช่องในเช็คลิสต์ที่ไม่มีชื่อหัวข้อ', safe(function () {
    if (!cl) throw new Error('อ่านเช็คลิสต์ไม่ได้');
    var bad = [];
    Object.keys(cl).forEach(function (mc) {
      var n = 0;
      cl[mc].groups.forEach(function (g) {
        g.fields.forEach(function (f) { if (!f.label) n++; });
      });
      if (n) bad.push(mc + ' — ' + n + ' ช่อง');
    });
    return bad;
  }), 'ช่องไม่มีป้ายจะถูกข้ามตอนสร้างฟอร์ม และช่างจะไม่เห็นข้อนั้นเลย');

  sect('ค่ามาตรฐานที่น่าสงสัย', safe(function () {
    if (!cl) throw new Error('อ่านเช็คลิสต์ไม่ได้');
    var bad = [];
    Object.keys(cl).forEach(function (mc) {
      cl[mc].groups.forEach(function (g) {
        g.fields.forEach(function (f) {
          if (f.type !== 'num' || f.std === '' || f.std === 0) return;
          /* พิกัดกว้างเกินครึ่งของค่ามาตรฐาน = วัดอะไรก็ผ่าน เท่ากับไม่ได้ตรวจ */
          if (f.tol !== '' && Math.abs(f.tol) >= Math.abs(f.std) * 0.3) {
            bad.push(mc + ' · ' + (f.label || f.key) + ' = ' + f.std +
              ' ±' + f.tol + (f.unit ? ' ' + f.unit : ''));
          }
        });
      });
    });
    return bad;
  }), 'ให้วิศวกรยืนยันค่าที่ถูก — ซอฟต์แวร์เดาแทนไม่ได้');

  // ══ เช็คชีตประจำวัน ══
  sect('ชื่อเครื่องในคำตอบเช็คชีตที่ไม่อยู่ในทะเบียน', safe(function () {
    var known = {}, bad = {};
    machines_().forEach(function (m) { known[m.name.toLowerCase()] = 1; });
    if (!machines_().length) return [];
    checkFormSheets_().forEach(function (x) {
      var n = x.sh.getLastRow() - 1;
      if (n < 1) return;
      x.sh.getRange(2, x.meta.machine + 1, n, 1).getValues().forEach(function (r) {
        var raw = String(r[0] || '').trim();
        if (!raw) return;
        if (!known[canonical_(raw).toLowerCase()]) {
          bad[raw] = (bad[raw] || 0) + 1;
        }
      });
    });
    return Object.keys(bad).map(function (k) {
      return '"' + k + '" ×' + bad[k] + ' แถว';
    });
  }), 'ถ้าเป็นชื่อเครื่องจริง ใส่ลงช่อง "ชื่อเดิมที่เคยใช้" · ' +
      'ถ้าเป็นแถวขยะ ให้กักไว้ อย่าลบเงียบ — ข้อมูลเป็น append-only');

  sect('ฟอร์มเช็คชีตที่ไม่มีช่องผู้ตรวจ', safe(function () {
    return checkFormSheets_().filter(function (x) { return x.meta.by < 0; })
      .map(function (x) { return x.sh.getName(); });
  }), 'ไม่รู้ว่าใครตรวจ = อ้างผู้บันทึกตาม ISO ไม่ได้');

  // ══ ใบแจ้งซ่อม ══
  var rows = null;
  try { rows = rowsToObjects_(); } catch (e) { rows = null; }

  sect('ใบแจ้งซ่อมที่เวลาไม่สมเหตุสมผล', safe(function () {
    if (!rows) throw new Error('อ่านใบแจ้งซ่อมไม่ได้');
    var bad = [];
    rows.forEach(function (t) {
      var a = toDate_(t.started_at), b = toDate_(t.completed_at);
      if (a && b && b.getTime() < a.getTime()) {
        bad.push(t.ticket_id + ' — ซ่อมจบก่อนเริ่มซ่อม');
      }
      var c = toDate_(t.created_at);
      if (c && a && a.getTime() < c.getTime()) {
        bad.push(t.ticket_id + ' — เริ่มซ่อมก่อนเวลาแจ้ง');
      }
    });
    return bad;
  }), 'MTTR คิดจากสองช่องนี้ ใบที่เวลากลับด้านทำให้ค่าเฉลี่ยเพี้ยน');

  sect('ปิดงานแล้วแต่ไม่ได้บันทึกสาเหตุ/การซ่อม', safe(function () {
    if (!rows) throw new Error('อ่านใบแจ้งซ่อมไม่ได้');
    return rows.filter(function (t) {
      return t.status === STATUS_DONE &&
        !String(t.cause || '').trim() && !String(t.repair_action || '').trim();
    }).map(function (t) { return t.ticket_id + ' — ' + t.machine_name; });
  }), 'ปิดงานโดยไม่ระบุสาเหตุ = วิเคราะห์เครื่องเสียซ้ำไม่ได้');

  // ══ Script Properties ══
  sect('Script Properties', safe(function () {
    var bad = [];
    ['SHEET_ID', 'DRIVE_FOLDER_ID', 'DASHBOARD_PASSWORD', 'AUTH_SECRET'].forEach(function (k) {
      if (!prop_(k)) bad.push(k + ' — ยังไม่ได้ตั้ง');
    });
    var pw = prop_('DASHBOARD_PASSWORD');
    /* ไม่พิมพ์ค่าออกมา — รายงานนี้ถูกก๊อปไปวางในแชทได้ */
    if (pw && (pw.length < 6 || /^(\d)\1*$/.test(pw) || pw === '123456')) {
      bad.push('DASHBOARD_PASSWORD — สั้นหรือเดาง่ายเกินไป');
    }
    ['SHEET_ID', 'DRIVE_FOLDER_ID', 'PARAM_SHEET_ID', CHECK_PROP_ID].forEach(function (k) {
      var v = prop_(k);
      /* driveId_() ตัดลิงก์ให้เองอยู่แล้ว จึงเป็นแค่ความรกรุงรัง ไม่ใช่ข้อผิดพลาด */
      if (v && driveId_(v) !== v.trim()) {
        bad.push(k + ' — วางลิงก์ไว้แทนรหัส (ระบบตัดให้เองได้ ไม่พัง แต่อ่านยาก)');
      }
    });
    return bad;
  }), 'แก้ที่ Project Settings › Script Properties — ห้ามเก็บในชีต ' + SHEET_CONFIG);

  var msg = 'ตรวจคุณภาพข้อมูล — พบ ' + total + ' รายการที่ควรดู' +
    NL + out.join(NL) + NL + NL +
    (total
      ? 'แก้ข้อมูลในชีตแล้วรัน clearCache() แล้วรัน dataIssues() ซ้ำ'
      : 'ข้อมูลหลักครบถ้วน — รายงานทุกหน้าเชื่อถือได้');
  Logger.log(msg);
  return msg;
}

/** อีเมลของคนในทีมตามชื่อ */
function emailOf_(name) {
  var hit = team_().filter(function (u) { return u.name === String(name || '').trim(); })[0];
  return hit ? hit.email : '';
}

function notifyAssigned_(ticketId, assignee) {
  var to = nameList_(assignee).map(emailOf_).filter(String).join(',');
  if (!to) return;
  var url = ticketLink_();
  sendMail_(to, ticketId + ' — คุณได้รับมอบหมายงานนี้',
    '<p>ใบ <b>' + esc_(ticketId) + '</b> ถูกมอบหมายให้คุณแล้ว</p>' +
    (url ? '<p><a href="' + url + '">เปิดระบบแจ้งซ่อม</a></p>' : ''));
}

/* ─────────── แจ้งเตือน LINE (Messaging API) ───────────
   ส่งเฉพาะใบ "วิกฤต/ด่วน" เข้ากลุ่มช่าง — โควตาข้อความฟรีมีจำกัด และใบปกติมีอีเมลอยู่แล้ว
   โทเคนและปลายทางอยู่ใน Script properties (LINE_TOKEN, LINE_TO) ไม่เก็บในชีตหรือโค้ด */
var LINE_PUSH_URL = 'https://api.line.me/v2/bot/message/push';
var LINE_PRIORITY = { 'วิกฤต': '🚨', 'ด่วน': '⚠️' };

function lineOn_() { return String(cfg_('เปิดแจ้งเตือน LINE', 'ไม่')).trim() === 'ใช่'; }

/** ส่งหนึ่งข้อความ คืนข้อความสรุปผล (ไม่โยนข้อผิดพลาด — โควตาเต็ม/เน็ตหลุดต้องไม่ทำให้บันทึกใบพัง) */
function linePush_(text) {
  var p = PropertiesService.getScriptProperties();
  var token = String(p.getProperty('LINE_TOKEN') || '').replace(/\s+/g, ''), to = String(p.getProperty('LINE_TO') || '').trim();   // วางจากหน้าเว็บมักติดช่องว่าง/ขึ้นบรรทัดใหม่มาด้วย
  if (!token || !to) return 'ยังไม่ได้ตั้ง LINE_TOKEN / LINE_TO ใน Script properties';
  try {
    var r = UrlFetchApp.fetch(LINE_PUSH_URL, {
      method: 'post', contentType: 'application/json', muteHttpExceptions: true,
      headers: { Authorization: 'Bearer ' + token },
      payload: JSON.stringify({ to: to, messages: [{ type: 'text', text: String(text).slice(0, 4500) }] })
    });
    var code = r.getResponseCode();
    if (code === 200) return 'ส่ง LINE สำเร็จ';
    Logger.log('LINE ไม่สำเร็จ ' + code + ' ' + r.getContentText());
    return 'LINE ตอบ ' + code + (code === 429 ? ' (โควตาข้อความเดือนนี้เต็ม?)' : '') + ' — ดูรายละเอียดใน Execution log';
  } catch (err) {
    Logger.log('LINE error: ' + err.message);
    return 'ส่ง LINE ไม่สำเร็จ: ' + err.message;
  }
}

function notifyNewTicketLine_(t) {
  var icon = LINE_PRIORITY[t.priority];
  if (!icon || !lineOn_()) return;
  var url = ticketLink_();
  var desc = String(t.description || '').replace(/\s+/g, ' ').trim();
  /* บรรทัดแรกคือสิ่งเดียวที่โชว์ในแจ้งเตือนบนหน้าจอ — ต้องบอกว่าด่วนแค่ไหน ใบไหน เครื่องอะไร */
  var down = t.machine_down === MACHINE_DOWN_YES ? '🛑 เครื่องหยุดเดิน'
           : t.machine_down === MACHINE_DOWN_NO ? '▶️ เครื่องเดินต่อได้' : '';
  linePush_(icon + ' งานซ่อม' + t.priority + ' ' + t.ticket_id + (t.machine_name ? ' · ' + t.machine_name : '') + '\n' +
    (down ? down + '\n' : '') +
    '🔧 อาการ: ' + (desc.length > 150 ? desc.slice(0, 150) + '…' : desc) + '\n' +
    '👤 ผู้แจ้ง: ' + (t.reporter || '-') + (t.department ? ' (' + t.department + ')' : '') + '\n' +
    '⏰ ปิดภายใน: ' + thDate_(t.due_at) +
    (url ? '\n🔗 ' + url : ''));
}

/** ทดสอบ LINE — เจ้าของรันจาก editor ครั้งเดียวหลังตั้ง Script properties (ยังเป็นการกดอนุญาตสิทธิ์เรียกบริการภายนอกด้วย) */
function testLine() {
  ownerOnly_();
  var msg = linePush_('✅ ทดสอบแจ้งเตือนจาก ' + cfg_('ชื่อระบบ', 'EngineerHub'));
  Logger.log(msg);
  return msg;
}

/* ═══ หน้าตั้งค่าระบบ (แอดมินเท่านั้น) ═══
   แก้ชีต "ตั้งค่า" จากหน้าเว็บ — server ตรวจชนิด/ช่วงค่าเอง (หน้าเว็บเชื่อไม่ได้) บันทึก Audit ทุกการแก้
   ไม่รับรหัสลับ: LINE_TOKEN/LINE_TO และคีย์ต่าง ๆ อยู่ Script Properties เท่านั้น
   ชื่อค่าที่เข้าข่ายรหัสลับถูกล็อกไม่ให้แก้ผ่านเว็บ แม้มีคนเผลอเอาไปใส่ในชีต */
var CFG_LOCKED_RE = /(^|[^a-z])(token|secret|password|pin|salt|hash)([^a-z]|$)|sheet_id|folder_id|api_?key/i;

function cfgShow_(v) {
  if (v === null || v === undefined) return '';
  if (typeof v === 'boolean') return v ? 'ใช่' : 'ไม่';
  if (Object.prototype.toString.call(v) === '[object Date]') {     // Sheets แปลง "07:30" เป็นเวลาเอง — ส่ง Date ออกหน้าเว็บไม่ได้ (ทั้งก้อนจะเป็น null)
    try { return Utilities.formatDate(v, 'Asia/Bangkok', 'HH:mm'); } catch (e) { return ''; }
  }
  return typeof v === 'number' ? v : String(v);
}

/** ค่าที่เลือกได้จากรายการเท่านั้น (หน้าตั้งค่าระบบวาดเป็น Dropdown) — [ค่าที่เก็บ, ชื่อที่โชว์] · ค่าที่เก็บตรงกับรหัสเทศกาลใน festival.html (เทสต์ตรวจ) */
var CFG_ENUMS = {
  'ธีมเทศกาลทดสอบ': [['', 'ตามวันจริง (ไม่บังคับ)'], ['cny', 'ตรุษจีน'], ['makha', 'วันมาฆบูชา'], ['visakha', 'วันวิสาขบูชา'], ['asahna', 'วันอาสาฬหบูชา / เข้าพรรษา'],
    ['loy', 'ลอยกระทง'], ['songkran', 'สงกรานต์'], ['newyear', 'ปีใหม่'], ['labour', 'วันแรงงาน'], ['mother', 'วันแม่'], ['piya', 'วันปิยมหาราช'],
    ['halloween', 'ฮาโลวีน'], ['father', 'วันพ่อ'], ['christmas', 'คริสต์มาส'], ['valentine', 'วาเลนไทน์']]
};

function cfgKind_(key, defVal, cur) {
  if (CFG_ENUMS[key]) return 'enum';
  var v = defVal !== undefined ? defVal : cur;
  if (typeof v === 'number') return 'num';
  if (v === 'ใช่' || v === 'ไม่') return 'yn';
  if (/^เวลาเริ่ม/.test(key)) return 'time';
  return 'text';
}

/** ช่วงค่าที่รับได้ของค่าตัวเลข — ค่าที่ระบบรู้จักห้ามเป็น 0 (SLA 0 ชม. = ทุกใบเลยกำหนดทันที) */
function cfgRange_(key, known) {
  if (/^SLA /.test(key)) return [1, 8760];
  if (key === 'วันค้างล็อกอิน') return [0, 90];
  if (/^น้ำหนัก /.test(key)) return [0, 100];
  return [known ? 1 : 0, 100000];
}

function cfgCheck_(it, raw) {
  var key = it.key;
  function bad(why) { throw new Error('"' + key + '": ' + why); }
  if (it.kind === 'num') {
    var s = String(raw == null ? '' : raw).trim().replace(/,/g, '');
    if (!/^\d+(\.\d+)?$/.test(s)) bad('ต้องเป็นตัวเลข');
    var n = Number(s);
    if (n < it.min || n > it.max) bad('ต้องอยู่ระหว่าง ' + it.min + ' ถึง ' + it.max);
    return n;
  }
  if (it.kind === 'yn') {
    if (raw !== 'ใช่' && raw !== 'ไม่') bad('ต้องเป็น "ใช่" หรือ "ไม่"');
    return raw;
  }
  if (it.kind === 'enum') {
    var ev = String(raw == null ? '' : raw);
    if (!(it.opts || CFG_ENUMS[key] || []).some(function (o) { return o[0] === ev; })) bad('ต้องเลือกจากรายการ');
    return ev;
  }
  var t = String(raw == null ? '' : raw).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').trim();
  if (t.length > 500) bad('ยาวเกิน 500 ตัวอักษร');
  if (it.kind === 'time') {
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(t)) bad('ต้องเป็นเวลา HH:mm เช่น 07:30');
    return t;
  }
  if (key.indexOf('อีเมล') === 0 && t) {
    var list = t.split(',').map(function (x) { return x.trim(); }).filter(String);
    list.forEach(function (x) { if (!/^[^\s@,]+@[^\s@,]+\.[^\s@,]+$/.test(x)) bad('อีเมล "' + x + '" ไม่ถูกต้อง'); });
    t = list.join(',');
  }
  if (key.indexOf('ลิงก์') === 0 && t && !/^https:\/\/\S+$/.test(t)) bad('ต้องเป็นลิงก์ที่ขึ้นต้นด้วย https:// หรือเว้นว่าง');
  return deFormula_(t);
}

/** ทุกค่าที่หน้าตั้งค่าแสดง: แถวในชีต (แถวซ้ำ = แถวหลังชนะ เหมือน cfg_) + ค่าที่ระบบรู้จักแต่ชีตเดิมยังไม่มีแถว */
function adminItems_() {
  var defs = {}, order = [];
  configDefaults_().forEach(function (r) { defs[r[0]] = r; order.push(r[0]); });
  var byKey = {}, keys = [];
  var sh = sheet_(SHEET_CONFIG);
  if (sh.getLastRow() >= 2) {
    sh.getRange(2, 1, sh.getLastRow() - 1, 3).getValues().forEach(function (r, i) {
      var k = String(r[0] == null ? '' : r[0]).trim();
      if (!k) return;
      if (!byKey[k]) keys.push(k);
      byKey[k] = { row: i + 2, value: r[1], desc: String(r[2] == null ? '' : r[2]) };
    });
  }
  function make(k, rec) {
    var d = defs[k], locked = CFG_LOCKED_RE.test(k);
    var cur = rec ? cfgShow_(rec.value) : (d ? d[1] : '');
    var kind = cfgKind_(k, d ? d[1] : undefined, cur), rg = cfgRange_(k, !!d);
    return { key: k, value: locked ? '' : cur, desc: d ? d[2] : (rec ? rec.desc : ''), kind: kind, opts: kind === 'enum' ? CFG_ENUMS[k] : undefined,
             min: rg[0], max: rg[1], missing: !rec, locked: locked, row: rec ? rec.row : 0, def: d ? d[1] : '' };
  }
  var items = keys.map(function (k) { return make(k, byKey[k]); });
  order.forEach(function (k) { if (!byKey[k]) items.push(make(k, null)); });
  return items;
}

function adminSettings_() {
  var p = PropertiesService.getScriptProperties();
  return {
    items: adminItems_().map(function (it) { var o = {}; for (var f in it) if (f !== 'row') o[f] = it[f]; return o; }),
    line: { token: !!p.getProperty('LINE_TOKEN'), to: !!p.getProperty('LINE_TO'), on: lineOn_() }   // บอกแค่ "ตั้งแล้วหรือยัง" ไม่ส่งค่าออกหน้าเว็บ
  };
}

function apiAdminGetSettings(token) {
  requireAuth_(token, 'ADMIN');
  return adminSettings_();
}

/** changes = [{key, value}] — ตรวจครบทุกรายการก่อน ผิดข้อเดียวไม่เขียนอะไรเลย */
function apiAdminSaveSettings(token, changes) {
  var user = requireAuth_(token, 'ADMIN');
  if (!Array.isArray(changes) || !changes.length) throw new Error('ไม่มีรายการที่แก้');
  if (changes.length > 60) throw new Error('แก้ได้ครั้งละไม่เกิน 60 ค่า');
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var items = adminItems_(), byKey = {};
    items.forEach(function (it) { byKey[it.key] = it; });
    var todo = [], seen = {};
    changes.forEach(function (ch) {
      var key = String(ch && ch.key == null ? '' : ch.key).trim(), it = byKey[key];
      if (!it) throw new Error('ไม่รู้จักค่า "' + key + '"');
      if (it.locked) throw new Error('"' + key + '" เป็นรหัสลับ — ตั้งที่ Project Settings › Script Properties เท่านั้น');
      if (seen[key]) throw new Error('"' + key + '" ซ้ำในรายการที่ส่งมา');
      seen[key] = 1;
      var v = cfgCheck_(it, ch.value);
      if (String(v) !== String(it.value)) todo.push({ it: it, value: v });
    });
    if (todo.length) {
      var sh = sheet_(SHEET_CONFIG), diffs = [];
      todo.forEach(function (x) {
        var it = x.it, row = it.row || sh.getLastRow() + 1;
        if (it.kind === 'text' || it.kind === 'time' || it.kind === 'enum') sh.getRange(row, 2).setNumberFormat('@');   // เบอร์โทร 08… ห้ามถูกแปลงเป็นตัวเลข
        if (it.row) sh.getRange(row, 2).setValue(x.value);
        else sh.getRange(row, 1, 1, 3).setValues([[it.key, x.value, it.desc]]);
        diffs.push({ field: it.key, oldValue: it.value, newValue: x.value });
      });
      cfgCache_ = null;
      clearCache();                                   // หน้าเว็บอื่นเห็นค่าใหม่ทันที ไม่ต้องรอแคชหมดอายุ
      writeAudit_('แก้ตั้งค่าระบบ', '', diffs, user.name);
    }
    var out = adminSettings_();
    out.saved = todo.length;
    return out;
  } finally {
    lock.releaseLock();
  }
}

/** ส่งข้อความทดสอบเข้ากลุ่ม LINE — กดรัว ๆ กินโควตาข้อความ จึงเว้น 30 วินาที */
function apiAdminLineTest(token) {
  var user = requireAuth_(token, 'ADMIN');
  var cache = CacheService.getScriptCache();
  if (cache.get('line_test_gate')) throw new Error('เพิ่งทดสอบไป — รอ 30 วินาทีก่อนกดใหม่ (กันเปลืองโควตาข้อความ)');
  cache.put('line_test_gate', '1', 30);
  var msg = linePush_('✅ ทดสอบแจ้งเตือนจาก ' + cfg_('ชื่อระบบ', 'EngineerHub') + ' · กดจากหน้าตั้งค่าโดย ' + user.name);
  return { ok: msg === 'ส่ง LINE สำเร็จ', msg: msg };
}

/* ═══ ผู้ใช้และสิทธิ์ (แอดมินเท่านั้น) ═══
   แก้ชีต Users จากหน้าเว็บ: เพิ่มผู้ใช้ · เปลี่ยนชื่อ/บทบาท/สถานี/สิทธิ์เสริม · เปิด-ปิดบัญชี (ไม่มีลบ — ปิดแทน เพราะชื่อผูกกับใบงานเก่า)
   จงใจไม่ทำ: ตั้ง/รีเซ็ต PIN ผ่านเว็บ (ADMIN จะเข้าบัญชีใครก็ได้) — PIN ใหม่ตั้งเองตอนล็อกอินครั้งแรก รีเซ็ตด้วย resetPin จาก editor
   คอลัมน์ PIN/SALT/FAILED/LOCKED ไม่ถูกอ่านค่าออกและไม่ถูกเขียนเลย (ส่งออกแค่ "ตั้ง PIN แล้วหรือยัง") */
var USER_ROLES = ['TECH', 'MT', 'LEAD', 'ENG', 'ADMIN', 'GM', 'DGM', 'DM', 'TV'];
var USER_PERMS = ['RD', 'RDVIEW', 'DCC'];   // เลือกได้ค่าเดียวต่อคน — DCC กับ RD/RDVIEW จึงไม่ปนกันที่หน้านี้

/** อ่านชีตด้วยชื่อหัวคอลัมน์ ไม่ผูกตำแหน่ง — ขาดคอลัมน์ที่ต้องใช้ = บอกให้รัน upgradeSheet แทนที่จะเขียนผิดช่อง */
function tableOf_(sheetName, required) {
  var sh = sheet_(sheetName);
  var vals = sh.getDataRange().getValues();
  var head = vals[0] || [], h = {};
  head.forEach(function (n, i) { n = String(n).trim(); if (n && h[n] === undefined) h[n] = i; });
  required.forEach(function (n) {
    if (h[n] === undefined) throw new Error('ชีต ' + sheetName + ' ไม่มีคอลัมน์ "' + n + '" — รัน upgradeSheet() ก่อน');
  });
  return { sh: sh, vals: vals, h: h, width: head.length };
}

function usersTable_() {
  return tableOf_(SHEET_USERS, ['อีเมล', 'ชื่อ-นามสกุล', 'บทบาท', 'ใช้งาน', 'PIN', 'ชื่อเดิมที่เคยใช้', 'สถานีประจำ', 'สิทธิ์เสริม']);
}

function userRows_(T) {
  var now = Date.now(), out = [], count = {};
  for (var i = 1; i < T.vals.length; i++) {
    var r = T.vals[i], mail = String(r[T.h['อีเมล']] || '').trim().toLowerCase();
    if (!mail) continue;
    count[mail] = (count[mail] || 0) + 1;
    var lk = T.h['LOCKED'] !== undefined ? r[T.h['LOCKED']] : '';
    out.push({
      row: i + 1, email: mail, name: String(r[T.h['ชื่อ-นามสกุล']] || '').trim(),
      role: roleOf_(r[T.h['บทบาท']]), active: isActive_(r[T.h['ใช้งาน']]), rawActive: r[T.h['ใช้งาน']],
      station: String(r[T.h['สถานีประจำ']] || '').trim(), perms: String(r[T.h['สิทธิ์เสริม']] || '').trim(),
      aliases: String(r[T.h['ชื่อเดิมที่เคยใช้']] || '').trim(),
      hasPin: !!String(r[T.h['PIN']] || ''),
      locked: Object.prototype.toString.call(lk) === '[object Date]' && lk.getTime() > now
    });
  }
  out.forEach(function (u) { u.dup = count[u.email] > 1; });
  return out;
}

function usersPayload_(T, myEmail) {
  return {
    users: userRows_(T).map(function (u) {
      return { email: u.email, name: u.name, role: u.role, active: u.active, station: u.station, perms: u.perms,
               aliases: u.aliases, hasPin: u.hasPin, locked: u.locked, dup: u.dup };
    }),
    stations: stations_(), roles: USER_ROLES, perms: USER_PERMS,
    me: String(myEmail || '').trim().toLowerCase()
  };
}

function apiAdminGetUsers(token) {
  var admin = requireAuth_(token, 'ADMIN');
  return usersPayload_(usersTable_(), admin.email);
}

/** p = {mode:'add'|'edit', email, name, role, active, station, perms} — ทีละคน ผิดข้อเดียวไม่เขียนอะไรเลย */
function apiAdminSaveUser(token, p) {
  var admin = requireAuth_(token, 'ADMIN');
  p = p || {};
  var mode = p.mode;
  if (mode !== 'add' && mode !== 'edit') throw new Error('คำสั่งไม่ถูกต้อง');
  var mail = String(p.email == null ? '' : p.email).trim().toLowerCase();
  if (mail.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) throw new Error('อีเมลไม่ถูกต้อง');
  var name = String(p.name == null ? '' : p.name).replace(/[\u0000-\u001F]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!name) throw new Error('ต้องใส่ชื่อ-นามสกุล');
  if (name.length > 80) throw new Error('ชื่อยาวเกิน 80 ตัวอักษร');
  var role = String(p.role == null ? '' : p.role).trim().toUpperCase();
  if (USER_ROLES.indexOf(role) < 0) throw new Error('บทบาทไม่ถูกต้อง');
  if (typeof p.active !== 'boolean') throw new Error('สถานะใช้งานไม่ถูกต้อง');
  var perm = String(p.perms == null ? '' : p.perms).trim().toUpperCase();
  if (perm && USER_PERMS.indexOf(perm) < 0) throw new Error('สิทธิ์เสริมไม่ถูกต้อง');
  var station = String(p.station == null ? '' : p.station).replace(/[\u0000-\u001F]/g, ' ').trim();
  var multi = role === 'DM';   // ผู้จัดการแผนก: แผนก = หลายสถานี คั่นด้วยจุลภาค

  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var T = usersTable_(), users = userRows_(T);
    var cur = users.filter(function (u) { return u.email === mail; })[0];
    if (mode === 'add' && cur) throw new Error('มีอีเมลนี้อยู่แล้ว');
    if (mode === 'edit' && !cur) throw new Error('ไม่พบผู้ใช้นี้');
    if (cur && cur.dup) throw new Error('อีเมลนี้ซ้ำในชีต Users — แก้ในชีตให้เหลือแถวเดียวก่อน');
    users.forEach(function (u) {
      if (u.email !== mail && u.name.toLowerCase() === name.toLowerCase()) {
        throw new Error('มีผู้ใช้ชื่อ "' + name + '" อยู่แล้ว — ชื่อใช้ระบุผู้รับผิดชอบงาน ต้องไม่ซ้ำ');
      }
    });
    if (multi) {
      station = station.split(/[,;，、]+/).map(function (x) { return x.trim(); }).filter(String).join(', ');
      station.split(', ').filter(String).forEach(function (st) {
        if (stations_().indexOf(st) < 0 && !(cur && cur.station.split(/[,;，、]+/).map(function (x) { return x.trim(); }).indexOf(st) > -1)) {
          throw new Error('สถานี "' + st + '" ไม่มีในทะเบียนเครื่องจักร');
        }
      });
    } else if (station && stations_().indexOf(station) < 0 && !(cur && cur.station === station && !/[,;，、]/.test(station))) {   // สถานีที่ถูกถอดจากทะเบียนแล้วคงไว้ได้ แต่ค่าหลายสถานีของ DM ต้องล้างเมื่อเปลี่ยนเป็นบทบาทอื่น
      throw new Error('สถานี "' + station + '" ไม่มีในทะเบียนเครื่องจักร');
    }
    /* กันล็อกตัวเองออก: ห้ามลดบทบาท/ปิดบัญชีของตัวเอง และต้องเหลือผู้ดูแลที่ใช้งานอยู่อย่างน้อย 1 คน */
    if (mail === String(admin.email || '').trim().toLowerCase() && ((RANK[role] || 0) < RANK.ADMIN || !p.active)) {
      throw new Error('แก้บทบาทหรือปิดบัญชีของตัวเองไม่ได้ — ให้ผู้ดูแลระบบคนอื่นทำ');
    }
    var admins = users.filter(function (u) { return u.email !== mail && (RANK[u.role] || 0) >= RANK.ADMIN && u.active; }).length +
                 ((RANK[role] || 0) >= RANK.ADMIN && p.active ? 1 : 0);
    if (admins < 1) throw new Error('ต้องมีผู้ดูแลระบบที่ใช้งานอยู่อย่างน้อย 1 คน');

    /* สิทธิ์เสริมที่หน้านี้ไม่รู้จักคงไว้ตามเดิม แก้เฉพาะ RD/RDVIEW/DCC */
    var keep = (cur ? cur.perms : '').split(/[\s,;]+/).filter(function (t) { return t && USER_PERMS.indexOf(t.toUpperCase()) < 0; });
    var perms = keep.concat(perm ? [perm] : []).join(',');
    var name2 = deFormula_(name), station2 = deFormula_(station);

    var diffs = [], who = admin.name;
    if (mode === 'add') {
      var row = [];
      for (var k = 0; k < T.width; k++) row.push('');
      function put(col, v) { if (T.h[col] !== undefined) row[T.h[col]] = v; }
      put('อีเมล', mail); put('ชื่อ-นามสกุล', name2); put('บทบาท', role); put('ใช้งาน', p.active ? 'ใช่' : 'ไม่');
      put('FAILED', 0); put('สถานีประจำ', station2); put('สิทธิ์เสริม', perms);    // PIN/SALT เว้นว่าง = ตั้งเองตอนล็อกอินครั้งแรก
      T.sh.getRange(T.sh.getLastRow() + 1, 1, 1, T.width).setValues([row]);
      diffs = [{ field: mail + ' · ชื่อ', oldValue: '', newValue: name2 }, { field: mail + ' · บทบาท', oldValue: '', newValue: role },
               { field: mail + ' · ใช้งาน', oldValue: '', newValue: p.active ? 'ใช่' : 'ไม่' }];
      if (station2) diffs.push({ field: mail + ' · สถานี', oldValue: '', newValue: station2 });
      if (perms) diffs.push({ field: mail + ' · สิทธิ์เสริม', oldValue: '', newValue: perms });
    } else {
      function set(col, label, oldV, newV, cellV) {
        if (String(oldV) === String(newV)) return;
        T.sh.getRange(cur.row, T.h[col] + 1).setValue(cellV === undefined ? newV : cellV);
        diffs.push({ field: mail + ' · ' + label, oldValue: oldV, newValue: newV });
      }
      set('ชื่อ-นามสกุล', 'ชื่อ', cur.name, name2);
      if (cur.name && cur.name !== name2) {       // ชื่อเก่ายังอยู่ในใบงานเดิม — เก็บเป็นชื่อเดิมที่เคยใช้ ไม่งั้นงานเก่าหลุดจากคนนี้
        var al = cur.aliases.split(',').map(function (x) { return x.trim(); }).filter(String);
        if (al.indexOf(cur.name) < 0) al.push(cur.name);
        set('ชื่อเดิมที่เคยใช้', 'ชื่อเดิมที่เคยใช้', cur.aliases, al.join(', '), deFormula_(al.join(', ')));
      }
      set('บทบาท', 'บทบาท', cur.role, role);
      if (cur.active !== p.active) {
        set('ใช้งาน', 'ใช้งาน', cur.active ? 'ใช่' : 'ไม่', p.active ? 'ใช่' : 'ไม่',
            typeof cur.rawActive === 'boolean' ? p.active : (p.active ? 'ใช่' : 'ไม่'));   // ช่องเป็นกล่องติ๊กอยู่ก็คงเป็นกล่องติ๊ก
      }
      set('สถานีประจำ', 'สถานี', cur.station, station2);
      set('สิทธิ์เสริม', 'สิทธิ์เสริม', cur.perms, perms);
    }
    if (diffs.length) {
      clearCache();                                // สิทธิ์/รายชื่อทีมมีผลทันที (requireAuth_ อ่านสดอยู่แล้ว)
      writeAudit_(mode === 'add' ? 'เพิ่มผู้ใช้' : 'แก้ผู้ใช้', '', diffs, who);
    }
    var out = usersPayload_(usersTable_(), admin.email);
    out.saved = diffs.length;
    return out;
  } finally {
    lock.releaseLock();
  }
}

/* ═══ ทะเบียนเครื่องจักร (แอดมินเท่านั้น) ═══
   เพิ่ม/แก้เครื่องจักรจากหน้าเว็บ — "ลบ" = ปิดใช้งาน (ช่อง ใช้งาน) ไม่ลบแถวจริง เพราะใบงาน/แผน PM/ประวัติเครื่องเก่าอ้างชื่อเครื่องนี้อยู่
   เครื่องที่ปิดแล้วหายจากรายการให้เลือกตอนแจ้งซ่อมใหม่ ใบเก่ายังเห็นชื่อตามเดิม และเปิดกลับได้ทุกเมื่อ
   เปลี่ยนชื่อ → ชื่อเก่าเข้า "ชื่อเดิมที่เคยใช้" อัตโนมัติ (สถิติรายเครื่องไม่แตก) · รหัสเครื่องแก้ไม่ได้หลังตั้งแล้ว */
var MACHINE_GROUPS_BASE = ['เครื่องจักรหลัก', 'เครื่องจักรรอง'];
var MACHINE_COLS = ['ชื่อเครื่องจักร', 'ประเภท', 'อาคาร', 'ยี่ห้อ/รุ่น', 'ผู้ให้บริการ', 'ผู้ดูแล', 'ชื่อเดิมที่เคยใช้', 'ใช้งาน'].concat(MACHINE_LINK_COLS);

/** ชีตทะเบียนเดิมยังไม่มีสองคอลัมน์ลิงก์ — เติมหัวคอลัมน์ให้เองตอนเปิดหน้านี้ครั้งแรก (ไม่ต้องรอใครรัน upgradeSheet) */
function machineLinkColsEnsure_() {
  var sh = sheet_(SHEET_MACHINES), last = sh.getLastColumn();
  var head = last ? sh.getRange(1, 1, 1, last).getValues()[0].map(function (x) { return String(x).trim(); }) : [];
  var add = MACHINE_LINK_COLS.concat([MACHINE_SCOPE_COL, MACHINE_RESP_COL, MACHINE_FORMULA_COL]).filter(function (c) { return head.indexOf(c) < 0; });
  add.forEach(function (c, i) { sh.getRange(1, last + 1 + i).setValue(c); });
  if (add.length) SpreadsheetApp.flush();
}

function machinesTable_() { machineLinkColsEnsure_(); return tableOf_(SHEET_MACHINES, ['รหัสเครื่อง'].concat(MACHINE_COLS)); }

function machineRows_(T) {
  var out = [], count = {};
  for (var i = 1; i < T.vals.length; i++) {
    var r = T.vals[i], name = String(r[T.h['ชื่อเครื่องจักร']] || '').trim();
    if (!name) continue;
    count[name.toLowerCase()] = (count[name.toLowerCase()] || 0) + 1;
    out.push({
      row: i + 1, code: String(r[T.h['รหัสเครื่อง']] || '').trim(), name: name,
      group: String(r[T.h['ประเภท']] || '').trim(), location: String(r[T.h['อาคาร']] || '').trim(),
      detail: String(r[T.h['ยี่ห้อ/รุ่น']] || '').trim(), provider: String(r[T.h['ผู้ให้บริการ']] || '').trim(),
      owner: String(r[T.h['ผู้ดูแล']] || '').trim(), aliases: String(r[T.h['ชื่อเดิมที่เคยใช้']] || '').trim(),
      active: isActive_(r[T.h['ใช้งาน']]), rawActive: r[T.h['ใช้งาน']],
      checkUrl: String(r[T.h[MACHINE_LINK_COLS[0]]] || '').trim(), paramUrl: String(r[T.h[MACHINE_LINK_COLS[1]]] || '').trim(),
      scope: machineScopeOf_(r[T.h[MACHINE_SCOPE_COL]]),
      responsible: String(r[T.h[MACHINE_RESP_COL]] || '').trim(),
      formulaUrl: String(r[T.h[MACHINE_FORMULA_COL]] || '').trim()
    });
  }
  out.forEach(function (m) { m.dup = count[m.name.toLowerCase()] > 1; });
  return out;
}

function machinesPayload_(T) {
  var rows = machineRows_(T), groups = MACHINE_GROUPS_BASE.slice(), owners = {}, people = {};
  rows.forEach(function (m) {
    if (m.group && groups.indexOf(m.group) < 0) groups.push(m.group);
    if (m.owner) owners[m.owner] = 1;
    String(m.responsible || '').split(',').forEach(function (x) { x = x.trim(); if (x) people[x] = 1; });   // หลายคนต่อเครื่อง — รายชื่อแนะนำแยกทีละคน
  });
  try { team_().forEach(function (t) { if (t.name) people[t.name] = 1; }); } catch (e) { /* ยังไม่มีชีตผู้ใช้ — ใช้เฉพาะชื่อที่เคยกรอก */ }
  return {
    machines: rows.map(function (m) { var o = {}; for (var f in m) if (f !== 'row' && f !== 'rawActive') o[f] = m[f]; return o; }),
    groups: groups, owners: Object.keys(owners).sort(), people: Object.keys(people).sort()
  };
}

function apiAdminGetMachines(token) {
  requireAuth_(token, 'ADMIN');
  return machinesPayload_(machinesTable_());
}

/** ตรวจรูปแบบอย่างเดียว ไม่แตะชีต — ใช้ร่วมกันทั้งเพิ่ม/แก้/นำเข้า (ข้อความ error เหมือนกันทุกทาง) */
function machineClean_(p) {
  function txt(v, label, max) {
    var s = String(v == null ? '' : v).replace(/[\u0000-\u001F]/g, ' ').replace(/\s+/g, ' ').trim();
    if (s.length > max) throw new Error(label + 'ยาวเกิน ' + max + ' ตัวอักษร');
    return s;
  }
  /* ลิงก์ฟอร์มรายเครื่อง: เว้นว่างได้ · ต้องเป็น https เท่านั้น (ลิงก์ Google Form หรือหน้าเว็บของระบบบันทึกพารามิเตอร์) */
  function link(v, label) {
    var s = String(v == null ? '' : v).trim();
    if (!s) return '';
    if (s.length > 500) throw new Error(label + 'ยาวเกิน 500 ตัวอักษร');
    if (!/^https:\/\/[^\s]+$/.test(s)) throw new Error(label + ' ต้องขึ้นต้นด้วย https:// (หรือเว้นว่าง)');
    return s;
  }
  var o = { name: txt(p.name, 'ชื่อเครื่อง', 80), code: txt(p.code, 'รหัสเครื่อง', 30), group: txt(p.group, 'ประเภท', 40),
            location: txt(p.location, 'อาคาร', 40), detail: txt(p.detail, 'ยี่ห้อ/รุ่น', 80), provider: txt(p.provider, 'ผู้ให้บริการ', 80),
            owner: txt(p.owner, 'ผู้ดูแล', 40), responsible: '', aliases: [],
            checkUrl: link(p.checkUrl, 'ลิงก์ฟอร์มเช็คชีต'), paramUrl: link(p.paramUrl, 'ลิงก์ฟอร์มพารามิเตอร์'), formulaUrl: link(p.formulaUrl, 'ลิงก์ฟอร์มเปลี่ยนสูตร'), scope: '' };
  /* ผู้รับผิดชอบเครื่อง: หลายคนได้ (ไลน์ผลิตหนึ่งมีช่างหลายคน) — คั่นด้วย , ; หรือขึ้นบรรทัดใหม่ · เก็บในช่องเดียวเป็น "ชื่อ1, ชื่อ2"
     ชื่อซ้ำ (ไม่สนตัวพิมพ์) ถูกยุบ · คนละไม่เกิน 40 ตัวอักษร · ไม่เกิน 12 คนต่อเครื่อง */
  var seenR = {}, resp = [];
  String(p.responsible == null ? '' : p.responsible).split(/[,;\n]/).forEach(function (x) {
    x = txt(x, 'ชื่อผู้รับผิดชอบ', 40);
    if (x && !seenR[x.toLowerCase()]) { seenR[x.toLowerCase()] = 1; resp.push(x); }
  });
  if (resp.length > 12) throw new Error('ผู้รับผิดชอบเครื่องใส่ได้ไม่เกิน 12 คน');
  o.responsible = resp.join(', ');
  var sc = String(p.scope == null ? '' : p.scope).trim();
  if (sc) {
    o.scope = machineScopeOf_(sc);
    if (!o.scope) throw new Error('ขอบเขตงานต้องเป็น Utility หรือ Facility (หรือเว้นว่าง)');
  }
  if (!o.name) throw new Error('ต้องใส่ชื่อเครื่องจักร');
  if (o.code && !/^[A-Za-z0-9][A-Za-z0-9._\/ -]*$/.test(o.code)) throw new Error('รหัสเครื่องใช้ได้เฉพาะ A-Z 0-9 และ . _ - /');
  var seen = {};
  String(p.aliases == null ? '' : p.aliases).split(',').forEach(function (x) {
    x = txt(x, 'ชื่อเดิม', 60);
    if (x && !seen[x.toLowerCase()]) { seen[x.toLowerCase()] = 1; o.aliases.push(x); }
  });
  if (o.aliases.length > 20) throw new Error('ชื่อเดิมที่เคยใช้ใส่ได้ไม่เกิน 20 ชื่อ');
  return o;
}

function machineGroupCheck_(group, groups) {
  if (!group) throw new Error('ต้องเลือกประเภท');
  if (groups.indexOf(group) < 0) throw new Error('ประเภท "' + group + '" ไม่มีในทะเบียน — เลือกจากรายการ (เพิ่มประเภทใหม่ทำในชีต)');
}

/** ชื่อ/รหัส/ชื่อเดิม ของทุกเครื่อง (รวมที่ปิดอยู่) → ชื่อเครื่องเจ้าของ — canonical_ แปลงชื่อตามสามอย่างนี้ ชนกันแล้วใบงานไปผิดเครื่อง */
function machineTaken_(rows, exceptRow) {
  var taken = {};
  rows.forEach(function (m) {
    if (exceptRow && m.row === exceptRow) return;
    [m.name, m.code].concat(m.aliases.split(',')).forEach(function (x) { x = String(x).trim().toLowerCase(); if (x) taken[x] = m.name; });
  });
  return taken;
}

function machineClash_(taken, o) {
  function clash(x, what) {
    var owner = taken[x.toLowerCase()];
    if (owner !== undefined) throw new Error(what + ' "' + x + '" ใช้กับเครื่อง "' + owner + '" อยู่แล้ว');
  }
  clash(o.name, 'ชื่อ');
  if (o.code) clash(o.code, 'รหัส');
  o.aliases.forEach(function (a) { clash(a, 'ชื่อเดิม'); });
  o.aliases = o.aliases.filter(function (a) { return a.toLowerCase() !== o.name.toLowerCase() && a.toLowerCase() !== o.code.toLowerCase(); });
}

function machineTake_(taken, o) {
  [o.name, o.code].concat(o.aliases).forEach(function (x) { if (x) taken[x.toLowerCase()] = o.name; });
}

function machineRowValues_(T, o, active) {
  var row = [];
  for (var k = 0; k < T.width; k++) row.push('');
  row[T.h['รหัสเครื่อง']] = deFormula_(o.code);
  row[T.h['ชื่อเครื่องจักร']] = deFormula_(o.name);
  row[T.h['ประเภท']] = o.group;
  row[T.h['อาคาร']] = deFormula_(o.location);
  row[T.h['ยี่ห้อ/รุ่น']] = deFormula_(o.detail);
  row[T.h['ผู้ให้บริการ']] = deFormula_(o.provider);
  row[T.h['ผู้ดูแล']] = deFormula_(o.owner);
  row[T.h['ชื่อเดิมที่เคยใช้']] = deFormula_(o.aliases.join(', '));
  row[T.h['ใช้งาน']] = active ? 'ใช่' : 'ไม่';
  row[T.h[MACHINE_LINK_COLS[0]]] = o.checkUrl || '';
  row[T.h[MACHINE_LINK_COLS[1]]] = o.paramUrl || '';
  row[T.h[MACHINE_SCOPE_COL]] = o.scope || '';
  row[T.h[MACHINE_RESP_COL]] = deFormula_(o.responsible || '');
  row[T.h[MACHINE_FORMULA_COL]] = o.formulaUrl || '';
  return row;
}

/** p = {mode:'add'|'edit', orig (ชื่อเดิม ตอนแก้), code, name, group, location, detail, provider, owner, responsible, aliases, active} */
function apiAdminSaveMachine(token, p) {
  var admin = requireAuth_(token, 'ADMIN');
  p = p || {};
  if (p.mode !== 'add' && p.mode !== 'edit') throw new Error('คำสั่งไม่ถูกต้อง');
  var o = machineClean_(p);
  if (typeof p.active !== 'boolean') throw new Error('สถานะใช้งานไม่ถูกต้อง');

  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var T = machinesTable_(), rows = machineRows_(T);
    var cur = null;
    if (p.mode === 'edit') {
      var hit = rows.filter(function (m) { return m.name.toLowerCase() === String(p.orig == null ? '' : p.orig).trim().toLowerCase(); });
      if (!hit.length) throw new Error('ไม่พบเครื่องจักรนี้');
      if (hit.length > 1) throw new Error('ชื่อเครื่องนี้ซ้ำในชีตทะเบียน — แก้ในชีตให้เหลือแถวเดียวก่อน');
      cur = hit[0];
      if (cur.code && o.code.toLowerCase() !== cur.code.toLowerCase()) throw new Error('รหัสเครื่องแก้ไม่ได้หลังตั้งแล้ว (ใช้อ้างอิงกับเอกสารและสติกเกอร์)');
    }
    machineGroupCheck_(o.group, machinesPayload_(T).groups);
    machineClash_(machineTaken_(rows, cur && cur.row), o);
    if (cur && cur.name !== o.name && o.aliases.map(function (a) { return a.toLowerCase(); }).indexOf(cur.name.toLowerCase()) < 0) {
      o.aliases.push(cur.name);                      // ชื่อเก่ายังอยู่ในใบงานเดิม — เก็บเป็นชื่อเดิมที่เคยใช้
    }
    var diffs = [];
    if (p.mode === 'add') {
      T.sh.getRange(T.sh.getLastRow() + 1, 1, 1, T.width).setValues([machineRowValues_(T, o, p.active)]);
      diffs = [{ field: deFormula_(o.name) + ' · เพิ่มเครื่อง', oldValue: '', newValue: (o.code ? o.code + ' · ' : '') + o.group }];
    } else {
      var v = machineRowValues_(T, o, p.active);
      var old = { 'ชื่อเครื่องจักร': cur.name, 'ประเภท': cur.group, 'อาคาร': cur.location, 'ยี่ห้อ/รุ่น': cur.detail,
                  'ผู้ให้บริการ': cur.provider, 'ผู้ดูแล': cur.owner, 'ชื่อเดิมที่เคยใช้': cur.aliases,
                  'ลิงก์ฟอร์มเช็คชีต': cur.checkUrl, 'ลิงก์ฟอร์มพารามิเตอร์': cur.paramUrl, 'ขอบเขตงาน': cur.scope, 'ผู้รับผิดชอบเครื่อง': cur.responsible, 'ลิงก์ฟอร์มเปลี่ยนสูตร': cur.formulaUrl };
      Object.keys(old).forEach(function (col) {
        var nv = v[T.h[col]];
        if (String(old[col]) === String(nv)) return;
        T.sh.getRange(cur.row, T.h[col] + 1).setValue(nv);
        diffs.push({ field: cur.name + ' · ' + col, oldValue: old[col], newValue: nv });
      });
      if (!cur.code && o.code) {                      // เครื่องที่ยังไม่มีรหัส เติมได้ครั้งเดียว
        T.sh.getRange(cur.row, T.h['รหัสเครื่อง'] + 1).setValue(deFormula_(o.code));
        diffs.push({ field: cur.name + ' · รหัสเครื่อง', oldValue: '', newValue: o.code });
      }
      if (cur.active !== p.active) {
        T.sh.getRange(cur.row, T.h['ใช้งาน'] + 1).setValue(typeof cur.rawActive === 'boolean' ? p.active : (p.active ? 'ใช่' : 'ไม่'));
        diffs.push({ field: cur.name + ' · ใช้งาน', oldValue: cur.active ? 'ใช่' : 'ไม่', newValue: p.active ? 'ใช่' : 'ไม่' });
      }
    }
    if (diffs.length) {
      clearCache();                                 // รายการเครื่องในหน้าแจ้งซ่อม/ชื่อเดิม มีผลทันที
      writeAudit_(p.mode === 'add' ? 'เพิ่มเครื่องจักร' : 'แก้เครื่องจักร', '', diffs, admin.name);
    }
    var out = machinesPayload_(machinesTable_());
    out.saved = diffs.length;
    return out;
  } finally {
    lock.releaseLock();
  }
}

/** จัดหมวด ขอบเขตงาน (Utility / Facility / ว่าง) ทีเดียวหลายเครื่อง — แอดมินเป็นคนกำหนดเองทั้งหมด ระบบไม่เดาให้
    changes = [{name, scope}] · ผิดข้อเดียว (ชื่อไม่พบ/ชื่อซ้ำในชีต/ค่านอกรายการ) = ไม่เขียนเลย เหมือนปุ่มนำเข้า
    เขียนเฉพาะเครื่องที่ค่าเปลี่ยนจริง ลง Audit ครั้งเดียวแยกบรรทัดต่อเครื่อง */
function apiAdminSetMachineScopes(token, changes) {
  var admin = requireAuth_(token, 'ADMIN');
  if (!Array.isArray(changes) || !changes.length) throw new Error('ไม่มีรายการให้จัดหมวด');
  if (changes.length > 500) throw new Error('จัดหมวดได้ครั้งละไม่เกิน 500 เครื่อง');
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var T = machinesTable_(), rows = machineRows_(T), byName = {};
    rows.forEach(function (m) { (byName[m.name.toLowerCase()] = byName[m.name.toLowerCase()] || []).push(m); });
    var plan = {};
    changes.forEach(function (c) {
      c = c || {};
      var key = String(c.name == null ? '' : c.name).replace(/\s+/g, ' ').trim().toLowerCase();
      var hit = byName[key];
      if (!hit) throw new Error('ไม่พบเครื่อง "' + String(c.name == null ? '' : c.name).trim() + '" ในทะเบียน');
      if (hit.length > 1) throw new Error('ชื่อเครื่อง "' + hit[0].name + '" ซ้ำในชีตทะเบียน — แก้ในชีตให้เหลือแถวเดียวก่อน');
      var raw = String(c.scope == null ? '' : c.scope).trim(), sc = machineScopeOf_(raw);
      if (raw && !sc) throw new Error('ขอบเขตงานของ "' + hit[0].name + '" ต้องเป็น Utility หรือ Facility (หรือเว้นว่าง)');
      plan[hit[0].row] = { m: hit[0], scope: sc };
    });
    var diffs = [];
    Object.keys(plan).forEach(function (r) {
      var x = plan[r];
      if (x.m.scope === x.scope) return;
      T.sh.getRange(x.m.row, T.h[MACHINE_SCOPE_COL] + 1).setValue(x.scope);
      diffs.push({ field: x.m.name + ' · ' + MACHINE_SCOPE_COL, oldValue: x.m.scope, newValue: x.scope });
    });
    if (diffs.length) {
      SpreadsheetApp.flush();
      clearCache();
      writeAudit_('จัดหมวดขอบเขตงานเครื่องจักร', diffs.length + ' เครื่อง', diffs, admin.name);
    }
    var out = machinesPayload_(machinesTable_());
    out.saved = diffs.length;
    return out;
  } finally {
    lock.releaseLock();
  }
}

/** นำเข้าหลายเครื่องจากที่วางมาจาก Excel — เพิ่มเครื่องใหม่อย่างเดียว (ไม่ทับ ไม่แก้ของเดิม)
    rows = [[รหัส, ชื่อ, ประเภท, อาคาร, ยี่ห้อ/รุ่น, ผู้ให้บริการ, ผู้ดูแล, ชื่อเดิม]] · opts = {defaultGroup, commit}
    commit=false ตรวจอย่างเดียว · commit=true เขียนก็ต่อเมื่อ "ทุกแถวผ่าน" (ผิดข้อเดียวไม่เขียนอะไร กันทะเบียนครึ่ง ๆ กลาง ๆ) */
function apiAdminImportMachines(token, rows, opts) {
  var admin = requireAuth_(token, 'ADMIN');
  opts = opts || {};
  if (!Array.isArray(rows) || !rows.length) throw new Error('ไม่มีแถวให้นำเข้า');
  if (rows.length > 300) throw new Error('นำเข้าได้ครั้งละไม่เกิน 300 แถว');
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var T = machinesTable_(), cur = machineRows_(T), groups = machinesPayload_(T).groups;
    var def = String(opts.defaultGroup == null ? '' : opts.defaultGroup).trim();
    var taken = machineTaken_(cur, 0), good = [], results = [];
    rows.forEach(function (r) {
      var res = { name: '', ok: false, msg: '' };
      try {
        if (!Array.isArray(r)) throw new Error('รูปแบบแถวไม่ถูกต้อง');
        if (r.length > 13) throw new Error('มี ' + r.length + ' คอลัมน์ (ต้องไม่เกิน 13: รหัส · ชื่อ · ประเภท · อาคาร · ยี่ห้อ/รุ่น · ผู้ให้บริการ · ผู้ดูแล · ชื่อเดิม · ลิงก์ฟอร์มเช็คชีต · ลิงก์ฟอร์มพารามิเตอร์ · ขอบเขตงาน · ผู้รับผิดชอบเครื่อง · ลิงก์ฟอร์มเปลี่ยนสูตร)');
        var o = machineClean_({ code: r[0], name: r[1], group: r[2] || def, location: r[3], detail: r[4], provider: r[5], owner: r[6], aliases: r[7], checkUrl: r[8], paramUrl: r[9], scope: r[10], responsible: r[11], formulaUrl: r[12] });
        res.name = o.name;
        machineGroupCheck_(o.group, groups);
        machineClash_(taken, o);
        machineTake_(taken, o);                      // แถวถัดไปที่ซ้ำกับแถวนี้ก็ต้องถูกจับ
        good.push(o);
        res.ok = true; res.msg = 'เพิ่มได้';
      } catch (e) { res.msg = e.message; }
      results.push(res);
    });
    var out = { results: results, okCount: good.length, errCount: results.length - good.length, committed: false };
    if (opts.commit === true && out.errCount === 0) {
      T.sh.getRange(T.sh.getLastRow() + 1, 1, good.length, T.width).setValues(good.map(function (o) { return machineRowValues_(T, o, true); }));
      clearCache();
      writeAudit_('นำเข้าเครื่องจักร', '', good.map(function (o) {
        return { field: deFormula_(o.name) + ' · เพิ่มเครื่อง', oldValue: '', newValue: (o.code ? o.code + ' · ' : '') + o.group };
      }), admin.name);
      out.committed = true;
      var fresh = machinesPayload_(machinesTable_());
      out.machines = fresh.machines; out.groups = fresh.groups; out.owners = fresh.owners;
    }
    return out;
  } finally {
    lock.releaseLock();
  }
}

/* ═══ งานวิศวกร — Track ติดตามงานและไทม์ไลน์ของวิศวกร ═══
   เข้าได้เฉพาะ ENG (วิศวกร) · LEAD (หัวหน้างาน/ผู้จัดการ) · ADMIN — ช่าง/จอ TV เข้าไม่ได้ (บังคับที่ server ไม่ใช่แค่ซ่อนเมนู)
   ทุกคนที่เข้าได้ "เห็นงานของทุกคน" · วิศวกรสร้าง/แก้ได้เฉพาะงานของตัวเอง · ผู้จัดการมอบงานให้ใครก็ได้และแก้ได้ทุกงาน · ทุกคนใส่ความเห็นได้
   ไม่มีลบ — เลิกทำ = สถานะ "ยกเลิก" พร้อมเหตุผล · ทุกการเปลี่ยนลง ENG-บันทึก (ไทม์ไลน์ของงาน) และ Audit
   ใช้ตัวช่วยของ R&D (rdUpsert_ rdText_ …) แต่เก็บคนละชีต (ENG-งาน / ENG-บันทึก) และไม่เขียน RD-Log */
var SHEET_ENG    = 'ENG-งาน';
var SHEET_ENGLOG = 'ENG-บันทึก';
var SHEET_ENGPROJ = 'ENG-โปรเจค';
var ENG_HEAD = ['รหัสงาน', 'ชื่องาน', 'ประเภท', 'เครื่องจักร', 'ผู้รับผิดชอบ', 'ความสำคัญ', 'สถานะ', 'วันเริ่ม', 'กำหนดเสร็จ',
                'ความคืบหน้า', 'ใบแจ้งซ่อมที่เกี่ยวข้อง', 'รายละเอียด', 'สร้างโดย', 'สร้างเมื่อ', 'เสร็จเมื่อ', 'รหัสโปรเจค', 'รอหลังจากงาน'];   // สองคอลัมน์ท้ายเติมทีหลัง — ชีตเดิมถูกเติมให้เองตอนบันทึก · งานที่รหัสโปรเจคว่าง = งานเดี่ยว
var ENGPROJ_HEAD = ['รหัสโปรเจค', 'ชื่อโปรเจค', 'ประเภท', 'เครื่องจักร', 'ผู้รับผิดชอบ', 'ความสำคัญ', 'สถานะ', 'วันเริ่ม', 'กำหนดเสร็จ',
                    'รายละเอียด', 'สร้างโดย', 'สร้างเมื่อ', 'เสร็จเมื่อ'];
var ENGLOG_HEAD = ['เวลา', 'รหัสงาน', 'ผู้บันทึก', 'ชนิด', 'ข้อความ'];
var ENG_OPTS = {
  types: ['ปรับปรุงเครื่องจักร', 'ติดตั้ง/ย้ายเครื่อง', 'เอกสาร/WI/มาตรฐาน', 'แก้ปัญหาซ้ำ (RCA)', 'แผน PM/ซ่อมบำรุง',
          'โครงการลงทุน/จัดซื้อ', 'ลดต้นทุน/ประหยัดพลังงาน', 'อื่น ๆ'],
  status: ['ยังไม่เริ่ม', 'กำลังทำ', 'รอผู้อื่น', 'ติดขัด', 'เสร็จ', 'ยกเลิก'],
  pstatus: ['วางแผน', 'กำลังทำ', 'พักไว้', 'เสร็จ', 'ยกเลิก']
};

function engLevel_(u) {
  var r = u && u.role;
  if (isDcc_(u)) return '';
  return (RANK[r] || 0) >= RANK.ADMIN || r === 'LEAD' ? 'manager' : r === 'ENG' ? 'engineer' : '';
}

function requireEng_(token) {
  var u = requireAuth_(token);                     // ไม่ส่ง readOnlyOk → บัญชี TV ถูกปฏิเสธที่นี่
  var lv = engLevel_(u);
  if (!lv) throw new Error('หน้านี้สำหรับวิศวกรและผู้จัดการขึ้นไปเท่านั้น');
  u.eng = lv;
  return u;
}

function engPeople_() {
  return team_().filter(function (m) { return m.role === 'ENG' || m.role === 'LEAD' || (RANK[m.role] || 0) >= RANK.ADMIN; })
                .map(function (m) { return m.name; });
}

/** เพิ่มเหตุการณ์ในไทม์ไลน์ของงาน — เขียนต่อท้ายอย่างเดียว ล้มเหลวต้องไม่ทำให้งานหลักล้ม */
function engLogAdd_(id, who, kind, text) {
  try {
    rdSheet_(SHEET_ENGLOG, ENGLOG_HEAD).appendRow([new Date().toISOString(), id, deFormula_(String(who || '')), kind, deFormula_(String(text || '').slice(0, 2000))]);
  } catch (e) { Logger.log('ENG-บันทึก: ' + e.message); }
}

function apiEngBoard(token) {
  var u = requireEng_(token);
  return {
    level: u.eng, me: u.name, today: rdToday_(), tasks: rdRead_(SHEET_ENG), projects: rdRead_(SHEET_ENGPROJ), people: engPeople_(),
    goals: rdRead_(SHEET_ENGGOAL), meas: rdRead_(SHEET_ENGMEAS), kz: kzBoard_(rdToday_()),
    kzDismissed: rdRead_(SHEET_ENGLOG).filter(function (l) { return l['ชนิด'] === 'ปฏิเสธข้อเสนอ'; }).length,
    opts: { types: ENG_OPTS.types, status: ENG_OPTS.status, pstatus: ENG_OPTS.pstatus, priorities: PRIORITIES.map(function (p) { return p.key; }),
            kz: { sources: KZ_SOURCES, dirs: KZ_DIRS, groups: KZ_GROUPS } }
  };
}

function apiEngLog(token, id) {
  requireEng_(token);
  id = rdText_(id, 40, 'รหัสงาน', true);
  return rdRead_(SHEET_ENGLOG).filter(function (o) { return String(o['รหัสงาน']) === id; })
    .sort(function (a, b) { return String(a['เวลา']).localeCompare(String(b['เวลา'])); });
}

function apiEngNote(token, id, text) {
  var u = requireEng_(token);
  id = rdText_(id, 40, 'รหัสงาน', true);
  var isProj = /^ENG-P-/.test(id);
  if (!rdRead_(isProj ? SHEET_ENGPROJ : SHEET_ENG).some(function (o) { return String(o[isProj ? 'รหัสโปรเจค' : 'รหัสงาน']) === id; })) throw new Error('ไม่พบ' + (isProj ? 'โปรเจค ' : 'งาน ') + id);
  var msg = rdText_(text, 500, 'ความเห็น', true, true);
  engLogAdd_(id, u.name || u.email, 'ความเห็น', msg);
  return { ok: true };
}

/** t = {id?, name, type, machine, owner, priority, status, start, due, pct, ticket, note, update?, reason?} */
function apiEngSaveTask(token, t) { return engSaveTask_(requireEng_(token), t); }

/** เนื้อของ apiEngSaveTask แยกออกมาให้ฟังก์ชันภายในเรียกได้ (เช่น สร้างงานย่อย "ทบทวนวิธีปรับปรุง") โดยใช้ผู้ใช้ที่ผ่าน requireEng_ แล้ว */
function engSaveTask_(u, t) {
  var who = u.name || u.email;
  t = t || {};
  var id = rdText_(t.id, 40, 'รหัสงาน');
  var cur = id ? rdRead_(SHEET_ENG).filter(function (o) { return String(o['รหัสงาน']) === id; })[0] : null;
  if (id && !cur) throw new Error('ไม่พบงาน ' + id);
  var f = {
    name: rdText_(t.name, 160, 'ชื่องาน', true), type: rdEnum_(t.type, ENG_OPTS.types, 'ประเภท'),
    machine: rdText_(t.machine, 80, 'เครื่องจักร'), owner: rdText_(t.owner, 80, 'ผู้รับผิดชอบ', true),
    priority: rdEnum_(t.priority || PRIORITY_DEFAULT, PRIORITIES.map(function (p) { return p.key; }), 'ความสำคัญ'),
    status: rdEnum_(t.status || 'ยังไม่เริ่ม', ENG_OPTS.status, 'สถานะ'),
    start: rdDate_(t.start, 'วันเริ่ม'), due: rdDate_(t.due, 'กำหนดเสร็จ'), pct: rdNum_(t.pct, 0, 100, 'ความคืบหน้า'),
    ticket: rdText_(t.ticket, 40, 'ใบแจ้งซ่อมที่เกี่ยวข้อง'), note: rdText_(t.note, 1000, 'รายละเอียด', false, true)
  };
  var upd = rdText_(t.update, 500, 'บันทึกความคืบหน้า', false, true), reason = rdText_(t.reason, 300, 'เหตุผล', false, true);
  if (f.start && f.due && f.due < f.start) throw new Error('กำหนดเสร็จต้องไม่ก่อนวันเริ่ม');

  engGuard_(u, cur, f, reason, 'งาน');
  if (f.machine) f.machine = assertKnownMachine_(f.machine);
  if (f.status === 'เสร็จ') f.pct = 100;
  /* โปรเจคกำหนดตอนสร้างงานแล้วเปลี่ยนไม่ได้ (งานอื่นอาจรอหลังงานนี้อยู่) · ว่าง = งานเดี่ยว */
  var pid = cur ? String(cur['รหัสโปรเจค'] || '') : rdText_(t.project, 40, 'รหัสโปรเจค');
  var proj = pid ? rdRead_(SHEET_ENGPROJ).filter(function (o) { return String(o['รหัสโปรเจค']) === pid; })[0] : null;
  if (pid && !proj) throw new Error('ไม่พบโปรเจค ' + pid);
  if (!cur && proj && proj['สถานะ'] === 'ยกเลิก') throw new Error('โปรเจค ' + pid + ' ยกเลิกแล้ว เพิ่มงานไม่ได้');
  f.after = rdText_(t.after, 40, 'รอหลังจากงาน');
  rdAfterCheck_(rdRead_(SHEET_ENG), pid, id, f.after);

  var before = null, yy = rdToday_().slice(2, 4);
  var out = rdUpsert_(SHEET_ENG, ENG_HEAD, id,
    function (objs) { return 'ENG-' + yy + '-' + rdPad_(rdNextSeq_(objs, 'รหัสงาน', 'ENG-' + yy + '-'), 3); },
    function (old) {
      before = old;
      var doneAt = f.status === 'เสร็จ' ? (old && old['สถานะ'] === 'เสร็จ' && old['เสร็จเมื่อ'] ? old['เสร็จเมื่อ'] : new Date().toISOString()) : '';
      return ['', f.name, f.type, f.machine, f.owner, f.priority, f.status, f.start, f.due, f.pct === '' ? 0 : f.pct, f.ticket, f.note,
              old ? old['สร้างโดย'] : who, old ? old['สร้างเมื่อ'] : new Date().toISOString(), doneAt, pid, f.after];
    }, who, 'งานวิศวกร', true);

  var key = out['รหัสงาน'];
  if (!before) {
    engLogAdd_(key, who, 'สร้างงาน', 'มอบให้ ' + f.owner + (pid ? ' · โปรเจค ' + pid : '') + (f.due ? ' · กำหนดเสร็จ ' + f.due : '') + ' · สถานะ ' + f.status);
  } else {
    engLogChange_(key, who, before, f, reason, [['ผู้รับผิดชอบ', 'ผู้รับผิดชอบ', f.owner, ''], ['สถานะ', 'สถานะ', f.status, ''], ['ความคืบหน้า', 'ความคืบหน้า', f.pct === '' ? 0 : f.pct, '%'],
      ['วันเริ่ม', 'วันเริ่ม', f.start, ''], ['กำหนดเสร็จ', 'กำหนดเสร็จ', f.due, ''], ['ความสำคัญ', 'ความสำคัญ', f.priority, ''], ['รอหลังจากงาน', 'รอหลังจากงาน', f.after, '']]);
  }
  if (upd) engLogAdd_(key, who, 'อัปเดต', upd);
  return out;
}

/** สิทธิ์เจ้าของ + เหตุผลยกเลิก ที่ใช้เหมือนกันทั้งงานและโปรเจค — วิศวกรสร้าง/แก้เฉพาะของตัวเอง มอบให้คนอื่นไม่ได้ · ผู้จัดการทำได้ทุกอย่าง · noun = 'งาน' | 'โปรเจค' */
function engGuard_(u, cur, f, reason, noun) {
  var who = u.name || u.email, curOwner = cur ? String(cur['ผู้รับผิดชอบ']) : '';
  if (u.eng === 'engineer') {
    if (!cur && f.owner !== who) throw new Error('วิศวกรสร้าง' + noun + 'ให้ตัวเองเท่านั้น — ให้ผู้จัดการมอบ' + noun + 'ให้คนอื่น');
    if (cur && curOwner !== who) throw new Error('แก้ได้เฉพาะ' + noun + 'ของตัวเอง (หรือผู้จัดการ) — ใส่ความเห็นได้');
    if (cur && f.owner !== curOwner) throw new Error('เปลี่ยนผู้รับผิดชอบได้เฉพาะผู้จัดการ');
  }
  if (engPeople_().indexOf(f.owner) < 0 && !(cur && curOwner === f.owner)) throw new Error('ผู้รับผิดชอบต้องเป็นวิศวกรหรือผู้จัดการที่ยังใช้งานอยู่ในระบบ');
  if (f.status === 'ยกเลิก' && (!cur || cur['สถานะ'] !== 'ยกเลิก') && reason.length < 3) throw new Error('ต้องระบุเหตุผลที่ยกเลิก');
  if (!cur && f.status === 'ยกเลิก') throw new Error('สร้าง' + noun + 'ใหม่เป็นสถานะยกเลิกไม่ได้');
}

/** ลงไทม์ไลน์เฉพาะค่าที่เปลี่ยนจริง — pairs = [[ป้าย, คอลัมน์, ค่าใหม่, หน่วย]] */
function engLogChange_(key, who, before, f, reason, pairs) {
  var ch = [];
  pairs.forEach(function (x) {
    var a = before[x[1]] == null ? '' : before[x[1]], b = x[2];
    if (String(a) !== String(b)) ch.push(x[0] + ': ' + (a === '' ? '-' : a + x[3]) + ' → ' + (b === '' ? '-' : b + x[3]));
  });
  if (!ch.length) return;
  var changed = before['สถานะ'] !== f.status;
  engLogAdd_(key, who, changed ? 'เปลี่ยนสถานะ' : 'แก้ไข', ch.join(' · ') + (f.status === 'ยกเลิก' && changed ? ' · เหตุผล: ' + reason : ''));
}

/** เปลี่ยนสถานะงานด่วนจากแถวในตาราง — แตะเฉพาะสถานะ (+ความคืบหน้า 100% เมื่อเสร็จ) ไม่ตรวจช่องอื่นซ้ำ งานเก่าที่เครื่องจักรถูกลบจากทะเบียนแล้วจึงไม่ติด
    สิทธิ์เดียวกับการแก้งาน (วิศวกร = เฉพาะของตัวเอง) · "ยกเลิก" ต้องมีเหตุผล จึงต้องผ่านฟอร์มแก้ ไม่ผ่านทางนี้ */
function apiEngSetStatus(token, id, status, pct) {
  var u = requireEng_(token), who = u.name || u.email;
  id = rdText_(id, 40, 'รหัสงาน', true);
  status = rdEnum_(status, ENG_OPTS.status.filter(function (s) { return s !== 'ยกเลิก'; }), 'สถานะ');
  var cur = rdRead_(SHEET_ENG).filter(function (o) { return String(o['รหัสงาน']) === id; })[0];
  if (!cur) throw new Error('ไม่พบงาน ' + id);
  if (cur['สถานะ'] === 'ยกเลิก') throw new Error('งานที่ยกเลิกแล้วเปลี่ยนสถานะด่วนไม่ได้ — เปิดฟอร์มแก้');
  engGuard_(u, cur, { owner: String(cur['ผู้รับผิดชอบ']), status: status }, '', 'งาน');
  /* pct ใช้ตอนกด "ย้อนกลับ" เท่านั้น — เปิดงานกลับจากเสร็จแล้วคืนความคืบหน้าเดิม (ไม่ส่ง = คงค่าปัจจุบัน) · สถานะเสร็จเป็น 100% เสมอ */
  var back = pct === undefined || pct === null || pct === '' ? '' : Number(rdNum_(pct, 0, 100, 'ความคืบหน้า'));
  var before = null, pctNew = status === 'เสร็จ' ? 100 : back !== '' ? back : Number(cur['ความคืบหน้า']) || 0;
  var out = rdUpsert_(SHEET_ENG, ENG_HEAD, id, null, function (old) {
    before = old;
    var row = ENG_HEAD.map(function (h) { return old[h] == null ? '' : old[h]; });
    row[ENG_HEAD.indexOf('สถานะ')] = status;
    row[ENG_HEAD.indexOf('ความคืบหน้า')] = pctNew;
    row[ENG_HEAD.indexOf('เสร็จเมื่อ')] = status === 'เสร็จ' ? (old['สถานะ'] === 'เสร็จ' && old['เสร็จเมื่อ'] ? old['เสร็จเมื่อ'] : new Date().toISOString()) : '';
    return row;
  }, who, 'งานวิศวกร', true);
  engLogChange_(id, who, before, { status: status }, '', [['สถานะ', 'สถานะ', status, ''], ['ความคืบหน้า', 'ความคืบหน้า', pctNew, '%']]);
  return out;
}

/** p = {id?, name, type, machine, owner, priority, status, start, due, note, update?, reason?} — โปรเจค = กลุ่มของงานย่อย (งานที่ส่ง project = รหัสโปรเจคนี้) */
function apiEngSaveProject(token, p) {
  var u = requireEng_(token), who = u.name || u.email;
  p = p || {};
  var id = rdText_(p.id, 40, 'รหัสโปรเจค');
  var cur = id ? rdRead_(SHEET_ENGPROJ).filter(function (o) { return String(o['รหัสโปรเจค']) === id; })[0] : null;
  if (id && !cur) throw new Error('ไม่พบโปรเจค ' + id);
  var f = {
    name: rdText_(p.name, 120, 'ชื่อโปรเจค', true), type: rdEnum_(p.type, ENG_OPTS.types, 'ประเภท'),
    machine: rdText_(p.machine, 80, 'เครื่องจักร'), owner: rdText_(p.owner, 80, 'ผู้รับผิดชอบ', true),
    priority: rdEnum_(p.priority || PRIORITY_DEFAULT, PRIORITIES.map(function (x) { return x.key; }), 'ความสำคัญ'),
    status: rdEnum_(p.status || 'วางแผน', ENG_OPTS.pstatus, 'สถานะ'),
    start: rdDate_(p.start, 'วันเริ่ม'), due: rdDate_(p.due, 'กำหนดเสร็จ'), note: rdText_(p.note, 1000, 'รายละเอียด', false, true)
  };
  var upd = rdText_(p.update, 500, 'บันทึกความคืบหน้า', false, true), reason = rdText_(p.reason, 300, 'เหตุผล', false, true);
  if (f.start && f.due && f.due < f.start) throw new Error('กำหนดเสร็จต้องไม่ก่อนวันเริ่ม');
  engGuard_(u, cur, f, reason, 'โปรเจค');
  if (f.machine) f.machine = assertKnownMachine_(f.machine);

  var before = null, yy = rdToday_().slice(2, 4);
  var out = rdUpsert_(SHEET_ENGPROJ, ENGPROJ_HEAD, id,
    function (objs) { return 'ENG-P-' + yy + '-' + rdPad_(rdNextSeq_(objs, 'รหัสโปรเจค', 'ENG-P-' + yy + '-'), 2); },
    function (old) {
      before = old;
      var doneAt = f.status === 'เสร็จ' ? (old && old['สถานะ'] === 'เสร็จ' && old['เสร็จเมื่อ'] ? old['เสร็จเมื่อ'] : new Date().toISOString()) : '';
      return ['', f.name, f.type, f.machine, f.owner, f.priority, f.status, f.start, f.due, f.note,
              old ? old['สร้างโดย'] : who, old ? old['สร้างเมื่อ'] : new Date().toISOString(), doneAt];
    }, who, 'โปรเจควิศวกร', true);

  var key = out['รหัสโปรเจค'];
  if (before && before['สถานะ'] === 'วางแผน' && f.status !== 'วางแผน' && f.status !== 'ยกเลิก') kzRestart_(key, who);
  if (!before) engLogAdd_(key, who, 'สร้างโปรเจค', 'ผู้รับผิดชอบ ' + f.owner + (f.due ? ' · กำหนดเสร็จ ' + f.due : '') + ' · สถานะ ' + f.status);
  else engLogChange_(key, who, before, f, reason, [['ผู้รับผิดชอบ', 'ผู้รับผิดชอบ', f.owner, ''], ['สถานะ', 'สถานะ', f.status, ''],
      ['วันเริ่ม', 'วันเริ่ม', f.start, ''], ['กำหนดเสร็จ', 'กำหนดเสร็จ', f.due, ''], ['ความสำคัญ', 'ความสำคัญ', f.priority, '']]);
  if (upd) engLogAdd_(key, who, 'อัปเดต', upd);
  return out;
}

/* ═══ รายงานผลงานวิศวกร (PDF + Excel) — ใช้ยื่นประกอบการประเมินผลงาน ═══
   สิทธิ์: วิศวกรออกได้เฉพาะของตัวเอง · ผู้จัดการ/แอดมินออกของใครหรือทั้งทีมก็ได้ (ใช้ requireEng_ เดิม — ช่าง/TV เข้าไม่ได้)
   ตัวเลขทุกตัวนิยามไว้ที่เดียว (engTaskFacts_ / engSummary_) และพิมพ์นิยามท้ายรายงานทุกฉบับ กันตีความคนละแบบเวลาประเมิน
   ข้อมูลมาจากระบบนี้ล้วน ๆ: "ตรงเวลา" นับได้เฉพาะงานที่ปิดในระบบแล้วมีทั้งวันที่ปิดงานและกำหนดเสร็จ
   PDF และ Excel ใช้ข้อมูลชุดเดียวกัน (engReportBuild_) — ตัวเลขในสองไฟล์จึงตรงกันเสมอ */
var ENG_REPORT_DEFS = [
  'ช่วงรายงาน: งานที่ช่วง "วันเริ่ม → วันที่ปิด/กำหนดเสร็จ" ซ้อนกับช่วงวันที่ที่เลือก (งานที่ยังไม่ปิดนับถึงวันที่ออกรายงาน) · วันเริ่มที่ว่างใช้วันที่สร้างงานแทน',
  'งานทั้งหมด: ไม่นับงานที่ยกเลิก (แสดงจำนวนยกเลิกแยก)',
  'เสร็จในช่วง: สถานะ "เสร็จ" และวันที่ปิดงานอยู่ในช่วงรายงาน',
  'ตรงเวลา: วันที่ปิดงาน ไม่เกินกำหนดเสร็จ · % ตรงเวลา = ตรงเวลา ÷ งานที่เสร็จในช่วงและมีกำหนดเสร็จ (งานที่ไม่มีกำหนดเสร็จไม่นำมาคิด)',
  'เลยกำหนด: งานที่ยังไม่ปิด และกำหนดเสร็จผ่านมาแล้ว ณ วันที่ออกรายงาน',
  'ความคืบหน้าเฉลี่ย: เฉลี่ยของงานที่ยังไม่ปิด · ความคืบหน้าโปรเจค = เฉลี่ยของงานย่อยที่แสดงในรายงาน (ไม่รวมที่ยกเลิก)',
  'งานที่ปิดก่อนระบบเริ่มบันทึกวันที่ปิดงาน ไม่มีวันที่ปิด จึงไม่ถูกนับในช่วงรายงานและไม่นำมาคิด % ตรงเวลา',
  'ผลลัพธ์ Kaizen: ก่อนทำ = ค่าก่อนทำของรอบ 1 · ล่าสุด = ผลวัดล่าสุดที่เดือนไม่เกินสิ้นช่วงรายงาน · เป้า = เป้าของรอบปัจจุบัน · "ถึงเป้าเดือน" = เดือนที่ผลวัดผ่านเป้าครั้งแรก (ไม่เปลี่ยนแม้โปรเจคถูกดึงกลับมาทบทวน) · ระยะ = สถานะ ณ วันที่ออกรายงาน'
];

/** วันที่ไทย (yyyy-mm-dd) จากค่าในชีต — รับทั้งวันที่ล้วนและเวลา ISO (UTC → +7) */
function engDay_(v) {
  var s = String(v == null ? '' : v).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  var t = Date.parse(s);
  return isNaN(t) ? '' : new Date(t + 7 * 36e5).toISOString().slice(0, 10);
}
function engDayDiff_(a, b) { return Math.round((Date.parse(b) - Date.parse(a)) / 864e5); }
function engDayAdd_(a, n) { return new Date(Date.parse(a) + n * 864e5).toISOString().slice(0, 10); }
function engThDay_(s) {
  var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || ''));
  return m ? (+m[3]) + '/' + (+m[2]) + '/' + (+m[1] + 543) : '-';
}

/** ข้อเท็จจริงของงานหรือโปรเจคหนึ่งรายการ (ใช้กับทั้งสองชีต — คอลัมน์ วันเริ่ม/กำหนดเสร็จ/สถานะ/เสร็จเมื่อ ชื่อเหมือนกัน) */
function engTaskFacts_(t, today) {
  var st = String(t['สถานะ']), due = String(t['กำหนดเสร็จ'] || ''), start = String(t['วันเริ่ม'] || '') || engDay_(t['สร้างเมื่อ']);
  var done = st === 'เสร็จ', cancel = st === 'ยกเลิก', open = !done && !cancel;
  var doneDay = done ? engDay_(t['เสร็จเมื่อ']) : '';
  var end = done ? (doneDay || due || start) : cancel ? (due || start) : (due && due > today ? due : today);
  var lateDays = done && due && doneDay && doneDay > due ? engDayDiff_(due, doneDay) : open && due && due < today ? engDayDiff_(due, today) : 0;
  var cls = done ? 'done' : cancel ? 'off' : lateDays ? 'late' : ['ติดขัด', 'รอผู้อื่น', 'พักไว้'].indexOf(st) >= 0 ? 'warn' : st === 'กำลังทำ' ? 'doing' : 'plan';
  var onTime = done && due && doneDay ? doneDay <= due : null;       // จุดเดียวที่ตัดสิน "ตรงเวลา" — ตัวเลขสรุปและข้อความผลใช้ค่านี้ร่วมกัน
  return { start: start, end: end, due: due, doneDay: doneDay, done: done, cancel: cancel, open: open, lateDays: lateDays, cls: cls, onTime: onTime,
           result: done ? (onTime === null ? '-' : onTime ? 'ตรงเวลา' : 'ช้า ' + lateDays + ' วัน') : open && lateDays ? 'เลยกำหนด ' + lateDays + ' วัน' : '-' };
}

function engSummary_(rows, o) {
  var live = rows.filter(function (r) { return !r.f.cancel; });
  var doneIn = live.filter(function (r) { return r.f.done && r.f.doneDay >= o.from && r.f.doneDay <= o.to; });
  var timed = doneIn.filter(function (r) { return r.f.onTime !== null; }), ontime = timed.filter(function (r) { return r.f.onTime; }).length;
  var open = live.filter(function (r) { return r.f.open; });
  return {
    tasks: live.length, cancelled: rows.length - live.length, done: doneIn.length, timed: timed.length, onTime: ontime,
    onTimePct: timed.length ? Math.round(ontime / timed.length * 100) : null,
    open: open.length, overdue: open.filter(function (r) { return r.f.lateDays > 0; }).length,
    avgProgressOpen: open.length ? Math.round(open.reduce(function (a, r) { return a + (Number(r.t['ความคืบหน้า']) || 0); }, 0) / open.length) : null
  };
}

/** ตรวจตัวเลือกรายงาน — วิศวกรถูกบังคับเป็นของตัวเองเสมอ */
function engReportOpts_(u, o) {
  o = o || {};
  var from = rdDate_(o.from, 'วันที่เริ่มรายงาน'), to = rdDate_(o.to, 'วันที่สิ้นสุดรายงาน');
  if (!from || !to) throw new Error('ต้องระบุช่วงวันที่ของรายงาน');
  if (to < from) throw new Error('วันที่สิ้นสุดต้องไม่ก่อนวันที่เริ่ม');
  if (engDayDiff_(from, to) > 800) throw new Error('ช่วงรายงานยาวเกิน 2 ปี — แบ่งเป็นหลายฉบับ');
  var who = rdText_(o.who, 80, 'ผู้รับผิดชอบ'), me = u.name || u.email;
  if (u.eng === 'engineer') {
    if (who && who !== me) throw new Error('วิศวกรออกรายงานได้เฉพาะของตัวเอง');
    who = me;
  }
  return { from: from, to: to, who: who, name: rdText_(o.name, 80, 'ชื่อวิศวกร'), position: rdText_(o.position, 80, 'ตำแหน่ง'),
           today: rdToday_(), gantt: o.gantt !== false, history: o.history !== false, by: me };
}

function engSlim_(r, projName) {
  var t = r.t, f = r.f;
  return { id: t['รหัสงาน'], name: t['ชื่องาน'], type: t['ประเภท'], machine: t['เครื่องจักร'], owner: t['ผู้รับผิดชอบ'], priority: t['ความสำคัญ'], status: t['สถานะ'],
           start: f.start, due: f.due, doneDay: f.doneDay, pct: Number(t['ความคืบหน้า']) || 0, after: t['รอหลังจากงาน'] || '', project: t['รหัสโปรเจค'] || '',
           projectName: projName || '', result: f.result, e: f.end, cls: f.cls };
}

function engReportBuild_(o) {
  var tasks = rdRead_(SHEET_ENG), projs = rdRead_(SHEET_ENGPROJ), logs = o.history ? rdRead_(SHEET_ENGLOG) : [];
  var mine = function (r) { return !o.who || String(r['ผู้รับผิดชอบ']) === o.who; };
  var inScope = function (f) { return f.start <= o.to && f.end >= o.from; };
  var rows = [];
  tasks.forEach(function (t) { if (mine(t)) { var f = engTaskFacts_(t, o.today); if (inScope(f)) rows.push({ t: t, f: f }); } });
  var byProj = {};
  rows.forEach(function (r) { var p = String(r.t['รหัสโปรเจค'] || ''); if (p) (byProj[p] = byProj[p] || []).push(r); });
  var byStart = function (a, b) { return String(a.f.start).localeCompare(String(b.f.start)) || String(a.t['รหัสงาน']).localeCompare(String(b.t['รหัสงาน'])); };
  var projOut = [], names = {};
  projs.forEach(function (p) {
    var pid = String(p['รหัสโปรเจค']), f = engTaskFacts_(p, o.today), own = mine(p);
    names[pid] = p['ชื่อโปรเจค'];
    if (!byProj[pid] && !(own && inScope(f))) return;
    var ts = (byProj[pid] || []).slice().sort(byStart), live = ts.filter(function (r) { return !r.f.cancel; });
    projOut.push({ id: pid, name: p['ชื่อโปรเจค'], type: p['ประเภท'], machine: p['เครื่องจักร'], owner: p['ผู้รับผิดชอบ'], priority: p['ความสำคัญ'], status: p['สถานะ'],
      start: f.start, due: f.due, doneDay: f.doneDay, own: own, e: f.end, cls: f.cls,
      pct: live.length ? Math.round(live.reduce(function (a, r) { return a + (Number(r.t['ความคืบหน้า']) || 0); }, 0) / live.length) : null,
      tasks: ts.map(function (r) { return engSlim_(r, p['ชื่อโปรเจค']); }) });
  });
  projOut.sort(function (a, b) { return String(a.start).localeCompare(String(b.start)) || a.id.localeCompare(b.id); });
  var standalone = rows.filter(function (r) { return !r.t['รหัสโปรเจค']; }).sort(byStart).map(function (r) { return engSlim_(r, ''); });

  var ids = {}, nameOf = {};
  rows.forEach(function (r) { ids[r.t['รหัสงาน']] = 1; nameOf[r.t['รหัสงาน']] = r.t['ชื่องาน']; });
  projOut.forEach(function (p) { ids[p.id] = 1; nameOf[p.id] = p.name; });
  var hist = [], more = {}, per = {};
  logs.forEach(function (l) {
    var id = String(l['รหัสงาน']), day = engDay_(l['เวลา']);
    if (!ids[id] || day < o.from || day > o.to) return;
    (per[id] = per[id] || []).push({ id: id, name: nameOf[id], day: day, time: String(l['เวลา']), by: l['ผู้บันทึก'], kind: l['ชนิด'], text: String(l['ข้อความ'] || '').slice(0, 300) });
  });
  Object.keys(per).sort().forEach(function (id) {
    var a = per[id].sort(function (x, y) { return x.time.localeCompare(y.time); });
    if (a.length > 15) { more[id] = a.length - 15; a = a.slice(-15); }
    hist = hist.concat(a);
  });

  /* ผลลัพธ์ Kaizen ต่อโปรเจค: ก่อนทำ = ค่าก่อนทำของรอบ 1 · ล่าสุด = ผลวัดล่าสุดที่เดือนไม่เกินสิ้นช่วงรายงาน · เป้า/ระยะ = ของรอบปัจจุบัน
     ถึงเป้าครั้งแรก = ถึงเป้าเดือนของรอบ 1 — ไม่ยุ่งกับสถานะ/วันที่จบของโปรเจค ตัวเลขเสร็จ/ตรงเวลาเดิมของรายงานจึงไม่เปลี่ยนเมื่อถูกดึงกลับทบทวน */
  var goals = rdRead_(SHEET_ENGGOAL), allMeas = rdRead_(SHEET_ENGMEAS), toMonth = o.to.slice(0, 7), fromMonth = o.from.slice(0, 7), kaizen = [];
  /* โปรเจคที่อยู่ในรายงานอยู่แล้ว + โปรเจคของคนที่ออกรายงานที่ปิดไปแล้วแต่ยังมีเป้า/ผลวัดในช่วงนี้ (Kaizen ต่อเนื่องหลังปิดโปรเจคคือผลงานของปีที่วัด) */
  var inOut = {}, pById = {};
  projOut.forEach(function (p) { inOut[p.id] = 1; });
  projs.forEach(function (p) { pById[String(p['รหัสโปรเจค'])] = p; });
  var activeKz = function (pid) {
    return allMeas.some(function (m) { return String(m['รหัสโปรเจค']) === pid && String(m['เดือน']) >= fromMonth && String(m['เดือน']) <= toMonth; }) ||
           goals.some(function (g) { return String(g['รหัสโปรเจค']) === pid && engDay_(g['ตั้งเมื่อ']) >= o.from && engDay_(g['ตั้งเมื่อ']) <= o.to; });
  };
  var cand = projOut.map(function (p) { return pById[p.id]; }).concat(projs.filter(function (p) {
    var pid = String(p['รหัสโปรเจค']); return !inOut[pid] && mine(p) && activeKz(pid);
  }).sort(function (a, b) { return String(a['รหัสโปรเจค']).localeCompare(String(b['รหัสโปรเจค'])); }));
  cand.forEach(function (p) {
    var pid = String(p['รหัสโปรเจค']);
    var gs = goals.filter(function (g) { return String(g['รหัสโปรเจค']) === pid && engDay_(g['ตั้งเมื่อ']) <= o.to; }).sort(function (a, b) { return Number(a['รอบ']) - Number(b['รอบ']); });
    if (!gs.length) return;
    var cur = gs[gs.length - 1], first = gs[0];
    var ms = allMeas.filter(function (m) { return String(m['รหัสโปรเจค']) === pid && String(m['เดือน']) <= toMonth; }).sort(function (a, b) { return String(a['เดือน']).localeCompare(String(b['เดือน'])); });
    var last = ms.length ? ms[ms.length - 1] : null;
    kaizen.push({ id: pid, name: p['ชื่อโปรเจค'], owner: String(p['ผู้รับผิดชอบ']), own: mine(p), metric: cur['ตัวชี้วัด'], unit: cur['หน่วย'], dir: cur['ทิศทาง'], source: cur['แหล่งค่า'], rounds: gs.length,
      baseline: Number(first['ค่าก่อนทำ']), latest: last ? Number(last['ค่า']) : null, latestMonth: last ? String(last['เดือน']) : '', target: Number(cur['เป้า']),
      firstReached: String(first['ถึงเป้าเดือน'] || ''), phase: cur['ระยะ'] });
  });

  var people = {};
  rows.forEach(function (r) { var w = String(r.t['ผู้รับผิดชอบ']); (people[w] = people[w] || []).push(r); });
  return {
    who: o.who, name: o.name, position: o.position, from: o.from, to: o.to, today: o.today, by: o.by, withGantt: o.gantt, withHistory: o.history,
    summary: engSummary_(rows, o), projectCount: projOut.length, projectDone: projOut.filter(function (p) { return p.status === 'เสร็จ'; }).length,
    byPerson: o.who ? [] : Object.keys(people).sort().map(function (n) { var s = engSummary_(people[n], o); s.name = n; return s; }),
    projects: projOut, standalone: standalone, history: hist, historyMore: more, kaizen: kaizen, defs: ENG_REPORT_DEFS
  };
}

function apiEngReportData(token, o) {
  var u = requireEng_(token), opts = engReportOpts_(u, o), d = engReportBuild_(opts);
  writeAudit_('ออกรายงานผลงานวิศวกร (Excel)', (opts.who || 'ทั้งทีม') + ' ' + opts.from + '..' + opts.to, [], u.name || u.email);
  return d;
}

function apiEngReportPdf(token, o) {
  var u = requireEng_(token), opts = engReportOpts_(u, o), d = engReportBuild_(opts);
  var fname = 'รายงานผลงานวิศวกร_' + (opts.who || 'ทั้งทีม') + '_' + opts.from + '_' + opts.to;
  var pdf = Utilities.newBlob(engReportHtml_(d), 'text/html', fname + '.html').getAs('application/pdf').setName(fname + '.pdf');
  writeAudit_('ออกรายงานผลงานวิศวกร (PDF)', (opts.who || 'ทั้งทีม') + ' ' + opts.from + '..' + opts.to, [], u.name || u.email);
  return { name: pdf.getName(), base64: Utilities.base64Encode(pdf.getBytes()) };
}

/** สรุปสั้นให้หน้าต่างออกรายงานแสดงสด ("จะรวม N โปรเจค · M งาน") — สิทธิ์/ตรวจช่วงวันที่เหมือนตัวจริง แต่ไม่ลง Audit เพราะยังไม่ได้ออกเอกสาร */
function apiEngReportPreview(token, o) {
  var u = requireEng_(token), opts = engReportOpts_(u, o);
  opts.history = false;
  var d = engReportBuild_(opts);
  return { projects: d.projectCount, tasks: d.summary.tasks, done: d.summary.done, timed: d.summary.timed, onTimePct: d.summary.onTimePct, overdue: d.summary.overdue };
}

var ENG_GANTT_COLOR = { done: '#16a34a', doing: '#2563eb', late: '#dc2626', warn: '#f59e0b', plan: '#cbd5e1' };

/** Gantt แบบตาราง (ช่องสีต่อช่วงเวลา) — แปลงเป็น PDF ได้ชัวร์กว่าแท่งที่วางด้วยเปอร์เซ็นต์ */
function engGanttHtml_(d) {
  var items = [];
  d.projects.forEach(function (p) {
    if (p.status !== 'ยกเลิก') items.push({ label: p.id + ' ' + p.name, sub: p.owner, s: p.start, e: p.e, cls: p.cls, head: true });
    p.tasks.forEach(function (t) { if (t.status !== 'ยกเลิก') items.push({ label: t.id + ' ' + t.name, sub: t.owner + ' · ' + t.status, s: t.start, e: t.e, cls: t.cls }); });
  });
  d.standalone.forEach(function (t) { if (t.status !== 'ยกเลิก') items.push({ label: t.id + ' ' + t.name, sub: t.owner + ' · ' + t.status, s: t.start, e: t.e, cls: t.cls }); });
  if (!items.length) return '<p class="sm">ไม่มีงานให้แสดง</p>';
  var days = engDayDiff_(d.from, d.to) + 1, nb = Math.min(24, days), size = Math.ceil(days / nb);
  nb = Math.ceil(days / size);
  var k = Math.max(1, Math.ceil(nb / 8)), head = '', cols = '';
  for (var i = 0; i < nb; i += k) {
    var ds = engDayAdd_(d.from, i * size), m = /^\d{4}-(\d{2})-(\d{2})$/.exec(ds);
    head += '<td colspan="' + Math.min(k, nb - i) + '" class="sm" style="background:#f3f4f6">' + (+m[2]) + '/' + (+m[1]) + '</td>';
  }
  for (var c = 0; c < nb; c++) cols += '<col style="width:' + (62 / nb).toFixed(3) + '%">';
  var rowsHtml = items.map(function (it) {
    var cells = '';
    for (var b = 0; b < nb; b++) {
      var bs = engDayAdd_(d.from, b * size), be = engDayAdd_(d.from, b * size + size - 1);
      var on = it.s && it.s <= be && it.e >= bs, tod = d.today >= bs && d.today <= be;
      cells += '<td style="padding:0;height:11px;border:1px solid #e5e7eb;' + (on ? 'background:' + (ENG_GANTT_COLOR[it.cls] || '#cbd5e1') + ';' : '') + (tod ? 'border-left:2px solid #dc2626;' : '') + '"></td>';
    }
    return '<tr><td style="width:38%"' + (it.head ? ' class="b"' : '') + '>' + esc_(it.label) + '<div class="sm">' + esc_(it.sub) + '</div></td>' + cells + '</tr>';
  }).join('');
  var legend = [['done', 'เสร็จ'], ['doing', 'กำลังทำ'], ['late', 'เลยกำหนด'], ['warn', 'ติดขัด/รอผู้อื่น/พักไว้'], ['plan', 'ยังไม่เริ่ม']].map(function (x) {
    return '<span style="display:inline-block;width:10px;height:8px;background:' + ENG_GANTT_COLOR[x[0]] + ';margin:0 3px 0 8px"></span>' + x[1];
  }).join('');
  return '<table style="table-layout:fixed"><colgroup><col style="width:38%">' + cols + '</colgroup><tr><td class="sm" style="background:#f3f4f6">งาน (แถวหนาคือโปรเจค)</td>' + head + '</tr>' + rowsHtml + '</table>' +
         '<div class="sm" style="margin-top:3px">สัญลักษณ์:' + legend + ' · เส้นแดงตั้ง = วันที่ออกรายงาน</div>';
}

function engReportHtml_(d) {
  var S = d.summary, n = function (v) { return v == null ? '-' : v; };
  var css = '@page{size:A4 portrait;margin:12mm}' +
    'body{font-family:"Sarabun","TH Sarabun New","Noto Sans Thai",sans-serif;color:#111;margin:0;font-size:11px;line-height:1.4}' +
    'h1{font-size:20px;margin:0}h2{font-size:14px;margin:14px 0 4px;border-bottom:2px solid #166534;padding-bottom:2px;color:#166534}h3{font-size:12px;margin:10px 0 2px}' +
    'table{border-collapse:collapse;width:100%}td,th{border:1px solid #999;padding:2px 4px;vertical-align:top;font-size:10px;word-wrap:break-word}th{background:#e5e7eb;text-align:left}' +
    '.k{text-align:center}.kn{font-size:18px;font-weight:700}.kl{font-size:9px;color:#444}.sm{font-size:9px;color:#555}.b{font-weight:700}.r{text-align:right}';
  var kpi = function (label, val, sub) { return '<td class="k"><div class="kn">' + esc_(val) + '</div><div class="kl">' + label + '</div><div class="sm">' + esc_(sub || '') + '</div></td>'; };
  var taskTable = function (ts) {
    return '<table><tr><th style="width:11%">รหัส</th><th>งาน</th><th style="width:12%">ผู้รับผิดชอบ</th><th style="width:9%">สถานะ</th><th style="width:9%">เริ่ม</th><th style="width:9%">กำหนด</th><th style="width:9%">ปิดงาน</th><th style="width:12%">ผล</th><th style="width:5%">%</th></tr>' +
      ts.map(function (t) {
        return '<tr><td>' + esc_(t.id) + '</td><td>' + esc_(t.name) + (t.machine ? '<div class="sm">เครื่อง: ' + esc_(t.machine) + '</div>' : '') + (t.after ? '<div class="sm">รอหลัง ' + esc_(t.after) + '</div>' : '') + '</td><td>' + esc_(t.owner) +
          '</td><td>' + esc_(t.status) + '</td><td>' + engThDay_(t.start) + '</td><td>' + engThDay_(t.due) + '</td><td>' + engThDay_(t.doneDay) + '</td><td>' + esc_(t.result) + '</td><td class="r">' + t.pct + '</td></tr>';
      }).join('') + '</table>';
  };
  var h = '<meta charset="utf-8"><style>' + css + '</style>' +
    '<table style="border:none"><tr><td style="border:none;width:70px"><img src="' + FORM_LOGO + '" style="height:34px"></td><td style="border:none"><h1>รายงานผลงานวิศวกร</h1>' +
    '<div>ชื่อ: <b>' + esc_(d.name || d.who || 'ทั้งทีมวิศวกร') + '</b>' + (d.position ? ' · ตำแหน่ง: ' + esc_(d.position) : '') + ' · ช่วงรายงาน ' + engThDay_(d.from) + ' – ' + engThDay_(d.to) + '</div></td></tr></table>' +

    '<h2>1. สรุปตัวเลข</h2><table><tr>' +
    kpi('โปรเจค', d.projectCount, 'เสร็จแล้ว ' + d.projectDone) + kpi('งานย่อย/งานทั้งหมด', S.tasks, 'ยกเลิก ' + S.cancelled) + kpi('เสร็จในช่วงรายงาน', S.done, 'มีกำหนดเสร็จ ' + S.timed) +
    kpi('ปิดงานตรงเวลา', S.onTimePct == null ? '-' : S.onTimePct + '%', S.onTime + ' จาก ' + S.timed + ' งาน') +
    '</tr><tr>' + kpi('ยังไม่ปิด', S.open, 'ณ ' + engThDay_(d.today)) + kpi('เลยกำหนด', S.overdue, 'ของงานที่ยังไม่ปิด') + kpi('ความคืบหน้าเฉลี่ย (งานที่ยังไม่ปิด)', S.avgProgressOpen == null ? '-' : S.avgProgressOpen + '%', '') + '<td style="border:none"></td></tr></table>';
  if (d.byPerson.length) {
    h += '<h3>แยกรายบุคคล</h3><table><tr><th>ชื่อ</th><th class="r">งาน</th><th class="r">เสร็จในช่วง</th><th class="r">ตรงเวลา</th><th class="r">% ตรงเวลา</th><th class="r">ยังไม่ปิด</th><th class="r">เลยกำหนด</th></tr>' +
      d.byPerson.map(function (p) {
        return '<tr><td>' + esc_(p.name) + '</td><td class="r">' + p.tasks + '</td><td class="r">' + p.done + '</td><td class="r">' + p.onTime + '/' + p.timed + '</td><td class="r">' + (p.onTimePct == null ? '-' : p.onTimePct + '%') + '</td><td class="r">' + p.open + '</td><td class="r">' + p.overdue + '</td></tr>';
      }).join('') + '</table>';
  }
  h += '<h2>2. โปรเจคและงานย่อย</h2>';
  if (!d.projects.length && !d.standalone.length) h += '<p class="sm">ไม่มีงานในช่วงรายงาน</p>';
  d.projects.forEach(function (p) {
    h += '<h3>' + esc_(p.id) + ' · ' + esc_(p.name) + '</h3><div class="sm">ผู้รับผิดชอบโปรเจค ' + esc_(p.owner) + ' · สถานะ ' + esc_(p.status) + ' · ' + engThDay_(p.start) + ' – ' + engThDay_(p.due) +
         (p.pct == null ? '' : ' · ความคืบหน้า ' + p.pct + '%') + (p.own || !d.who ? '' : ' · (งานของ ' + esc_(d.who) + ' ในโปรเจคที่ผู้อื่นรับผิดชอบ)') + '</div>' +
         (p.tasks.length ? taskTable(p.tasks) : '<p class="sm">ไม่มีงานย่อยในช่วงรายงาน</p>');
  });
  if (d.standalone.length) h += '<h3>งานเดี่ยว (ไม่อยู่ในโปรเจค)</h3>' + taskTable(d.standalone);
  if (d.withGantt) h += '<h2>3. ไทม์ไลน์ (Gantt)</h2>' + engGanttHtml_(d);
  if (d.withHistory) {
    h += '<h2>4. บันทึกความคืบหน้าและประวัติงาน</h2>';
    if (!d.history.length) h += '<p class="sm">ไม่มีบันทึกในช่วงรายงาน</p>';
    var last = '';
    d.history.forEach(function (x) {
      if (x.id !== last) { h += '<h3>' + esc_(x.id) + ' · ' + esc_(x.name) + (d.historyMore[x.id] ? ' <span class="sm">(แสดง 15 รายการล่าสุด — ยังมีก่อนหน้าอีก ' + d.historyMore[x.id] + ')</span>' : '') + '</h3>'; last = x.id; }
      h += '<div style="margin-left:8px"><b>' + engThDay_(x.day) + '</b> · ' + esc_(x.by) + ' · ' + esc_(x.kind) + ': ' + esc_(x.text) + '</div>';
    });
  }
  if (d.kaizen.length) {
    h += '<h2>5. ผลลัพธ์ Kaizen</h2><table><tr><th>โปรเจค</th><th>ตัวชี้วัด</th><th style="width:20%">ก่อนทำ → ล่าสุด → เป้า</th><th style="width:7%">รอบ</th><th style="width:13%">ถึงเป้าเดือน (ครั้งแรก)</th><th style="width:11%">ระยะ</th></tr>' +
      d.kaizen.map(function (k) {
        var u = k.unit ? ' ' + esc_(k.unit) : '';
        return '<tr><td>' + esc_(k.id) + ' · ' + esc_(k.name) + '<div class="sm">เจ้าของ ' + esc_(k.owner) + (k.own || !d.who ? '' : ' · โปรเจคของผู้อื่น') + '</div></td><td>' + esc_(k.metric) + '<div class="sm">' + (k.dir === 'ลด' ? 'ลด ≤ ' : 'เพิ่ม ≥ ') + k.target + u + ' · ' + esc_(k.source) + '</div></td><td>' + k.baseline + ' → ' +
          (k.latest === null ? '-' : k.latest) + ' → ' + k.target + u + (k.latestMonth ? '<div class="sm">ล่าสุดเดือน ' + esc_(k.latestMonth) + '</div>' : '') + '</td><td class="r">' + k.rounds + '</td><td>' + esc_(k.firstReached || '-') + '</td><td>' + esc_(k.phase) + '</td></tr>';
      }).join('') + '</table>';
  }
  h += '<h2>นิยามตัวเลข</h2><ul class="sm" style="margin:0;padding-left:16px">' + d.defs.map(function (x) { return '<li>' + esc_(x) + '</li>'; }).join('') + '</ul>' +
       '<div class="sm" style="margin-top:8px">ออกโดย ' + esc_(d.by) + ' เมื่อ ' + engThDay_(d.today) + ' · ข้อมูลจากระบบ EngineerHub (ชีต ENG-โปรเจค / ENG-งาน / ENG-บันทึก)</div>';
  return h;
}

/* ═══ วงจร PDCA + Kaizen ของโปรเจควิศวกร — เครื่องยนต์กติกา (ฟังก์ชันบริสุทธิ์ ไม่แตะชีต) ═══
   ดีไซน์: แผนการพัฒนาระบบ/2026-10-22-วงจร-PDCA-Kaizen-design.md
   ทุกการเปลี่ยนสถานะที่มาจากผลวัดเป็น "ข้อเสนอ" ที่วิศวกรกดยืนยันเอง — ฟังก์ชันนี้แค่บอกว่าตอนนี้ควรเสนออะไร */
function kzMonthAdd_(ym, n) {
  var y = +ym.slice(0, 4), m = +ym.slice(5, 7) - 1 + n;
  y += Math.floor(m / 12);
  m = ((m % 12) + 12) % 12;
  return y + '-' + (m < 9 ? '0' : '') + (m + 1);
}

function kzPass_(dir, value, target) { return dir === 'ลด' ? value <= target : value >= target; }

/** เป้าที่เข้มขึ้นไม่ได้อีก (ลดถึง 0 · เพิ่มถึง 100%) ไม่เสนอ "เป้าใหม่" — ไม่งั้นวิศวกรที่ดีที่สุดถูกนับว่าปฏิเสธข้อเสนอทุกเดือน */
function kzCanTighten_(g) {
  var t = Number(g['เป้า']);
  return g['ทิศทาง'] === 'ลด' ? !(t <= 0) : !(String(g['หน่วย'] || '').indexOf('%') >= 0 && t >= 100);
}

/** g = แถวรอบเป้าปัจจุบัน · meas = [{เดือน, ผ่าน}] ของรอบนี้ · today 'yyyy-mm-dd' · active = false เมื่อโปรเจควางแผน/ยกเลิก
    คืน { missing: เดือนที่ถึงกำหนดแต่ยังไม่วัด, overdue: มีเดือนที่พ้นกำหนด (วันที่ graceDay ของเดือนถัดไป), nextDue, proposal: null | {kind, month, reason} }
    เดือนที่ไม่มีค่า = ไม่ผ่านและไม่เกิน และตัดความ "ติดกัน" · ผลวัดก่อน นับตั้งแต่เดือน ถูกเมินในการตัดสินข้อเสนอ */
function kzEvaluate_(g, meas, today, graceDay, active) {
  var out = { missing: [], overdue: false, nextDue: today.slice(0, 7), proposal: null };
  if (!active) return out;
  var thisMonth = today.slice(0, 7), start = g['เริ่มวัดเดือน'] || thisMonth, byMonth = {};
  meas.forEach(function (m) { byMonth[m['เดือน']] = m['ผ่าน'] === true; });
  var dd = (graceDay < 10 ? '0' : '') + graceDay;
  for (var ym = start; ym < thisMonth; ym = kzMonthAdd_(ym, 1)) {
    if (byMonth[ym] !== undefined) continue;
    out.missing.push(ym);
    if (today > kzMonthAdd_(ym, 1) + '-' + dd) out.overdue = true;
  }
  if (out.missing.length) out.nextDue = out.missing[0];

  var phase = g['ระยะ'], from = g['นับตั้งแต่เดือน'] || '', dism = g['เลิกเสนอถึงเดือน'] || '';
  var months = Object.keys(byMonth).filter(function (m) { return m >= from; }).sort();
  var p = null;
  if (phase === 'กำลังปรับปรุง' || phase === 'ทบทวน') {
    var hit = months.filter(function (m) { return m > dism && byMonth[m]; })[0];
    if (hit) p = { kind: phase === 'ทบทวน' ? 'resume' : 'close', month: hit, reason: 'ผลวัดเดือน ' + hit + ' ผ่านเป้า' };
    else if (phase === 'กำลังปรับปรุง' && g['เป้าก่อนหน้า'] !== undefined && g['เป้าก่อนหน้า'] !== '' && months.length) {
      /* รอบ ≥ 2 ที่ยังไม่ถึงเป้าใหม่ — ยังไม่ถึงเป้าใหม่เป็นเรื่องปกติ แต่ถ้าผลย้อนแย่เกิน "เป้ารอบก่อน" 2 เดือนติด (หรือ 2 ใน 3 เดือน)
         = ถอยหลังจากที่เคยทำได้ → เสนอดึงกลับทบทวน (spec ข้อ 8 เกณฑ์รับข้อ 4: รอบ 2 ผล 11 แล้ว 15) */
      var bad = {};
      meas.forEach(function (m) { if (m['ค่า'] !== undefined && m['เดือน'] >= from) bad[m['เดือน']] = !kzPass_(g['ทิศทาง'], Number(m['ค่า']), Number(g['เป้าก่อนหน้า'])); });
      var Lr = months[months.length - 1], Lr1 = kzMonthAdd_(Lr, -1), Lr2 = kzMonthAdd_(Lr, -2);
      var nbad = [Lr2, Lr1, Lr].filter(function (m) { return bad[m] === true; }).length;
      if (bad[Lr] === true && bad[Lr1] === true) p = { kind: 'pullback', month: Lr, reason: 'ถอยหลัง: เกินเป้ารอบก่อน (' + g['เป้าก่อนหน้า'] + ') 2 เดือนติด (' + Lr1 + ', ' + Lr + ')' };
      else if (nbad >= 2) p = { kind: 'pullback', month: Lr, reason: 'ถอยหลัง: เกินเป้ารอบก่อน (' + g['เป้าก่อนหน้า'] + ') 2 ใน 3 เดือนล่าสุด (' + Lr2 + ' ถึง ' + Lr + ')' };
      if (p && p.month <= dism) p = null;
    }
  } else if (phase === 'ติดตามผล' && months.length) {
    var L = months[months.length - 1], L1 = kzMonthAdd_(L, -1), L2 = kzMonthAdd_(L, -2);
    var has = function (m) { return byMonth[m] !== undefined && m >= from; };
    var fails = [L2, L1, L].filter(function (m) { return has(m) && !byMonth[m]; }).length;
    if (has(L1) && !byMonth[L] && !byMonth[L1]) p = { kind: 'pullback', month: L, reason: 'เกินเป้า 2 เดือนติด (' + L1 + ', ' + L + ')' };
    else if (fails >= 2) p = { kind: 'pullback', month: L, reason: 'แกว่ง: เกินเป้า 2 ใน 3 เดือนล่าสุด (' + L2 + ' ถึง ' + L + ')' };
    else if (has(L2) && has(L1) && byMonth[L2] && byMonth[L1] && byMonth[L] && kzCanTighten_(g)) p = { kind: 'raise', month: L, reason: 'อยู่ในเป้า 3 เดือนติด (' + L2 + ' ถึง ' + L + ')' };
    if (p && p.month <= dism) p = null;
  }
  out.proposal = p;
  return out;
}

/* ── ข้อมูล: ชีต ENG-รอบเป้า (หนึ่งแถวต่อรอบ) และ ENG-ผลวัด (หนึ่งแถวต่อโปรเจคต่อเดือน) — สร้างเองตอนใช้ครั้งแรก ──
   ค่า "ผ่าน" เก็บเป็นข้อความ ผ่าน/ไม่ผ่าน (ชีตตั้งรูปแบบข้อความไว้ ค่าบูลีนไม่คงที่) */
var SHEET_ENGGOAL = 'ENG-รอบเป้า', SHEET_ENGMEAS = 'ENG-ผลวัด';
var ENGGOAL_HEAD = ['รหัสรอบ', 'รหัสโปรเจค', 'รอบ', 'ตัวชี้วัด', 'หน่วย', 'ทิศทาง', 'แหล่งค่า', 'กลุ่มเครื่อง', 'ค่าก่อนทำ', 'เป้า',
                    'เริ่มวัดเดือน', 'ถึงเป้าเดือน', 'ระยะ', 'นับตั้งแต่เดือน', 'เลิกเสนอถึงเดือน', 'ตั้งโดย', 'ตั้งเมื่อ'];   // รหัสรอบ = "<รหัสโปรเจค>#<รอบ>"
var ENGMEAS_HEAD = ['รหัสผลวัด', 'รหัสโปรเจค', 'รอบ', 'เดือน', 'ค่า', 'เป้า', 'ผ่าน', 'แหล่งค่า', 'หมายเหตุ', 'บันทึกโดย', 'บันทึกเมื่อ'];   // รหัสผลวัด = "<รหัสโปรเจค>|<yyyy-mm>"
var KZ_SOURCES = ['กรอกเอง', '%Breakdown ทั้งโรงงาน', '%Breakdown เครื่องที่ผูกโปรเจค', 'ชั่วโมงหยุดเครื่องที่ผูกโปรเจค', 'จำนวนครั้งที่เครื่องเสีย'];   // ลำดับ 2–4 ต้องมีเครื่องที่ผูกโปรเจค
var KZ_DIRS = ['ลด', 'เพิ่ม'], KZ_PHASES = ['กำลังปรับปรุง', 'ติดตามผล', 'ทบทวน', 'จบรอบ'], KZ_GROUPS = ['', 'เครื่องจักรหลัก', 'เครื่องจักรรอง'];

/** ตัวเลขล้วน ทศนิยมใช้จุด — ไม่ยอม "10%" / "9,5" / ว่าง / ตัวอักษร / ติดลบ (ผู้ใช้พิมพ์ผิดบ่อย ต้องบอกวิธีแก้ ไม่ใช่เงียบ) */
function kzNum_(v, label) {
  var s = String(v == null ? '' : v).trim();
  if (typeof v === 'object' || !/^\d+(\.\d+)?$/.test(s)) throw new Error(label + ' — ใส่ตัวเลขล้วน ใช้จุดเป็นทศนิยม เช่น 9.5 (ไม่ต้องใส่ %)');
  return Number(s);
}

/** วิศวกรแตะได้เฉพาะโปรเจคของตัวเอง · ผู้จัดการ/แอดมินได้ทุกโปรเจค */
function engOwn_(u, proj) {
  if (u.eng === 'engineer' && String(proj['ผู้รับผิดชอบ']) !== (u.name || u.email)) throw new Error('แก้ได้เฉพาะโปรเจคของตัวเอง (หรือผู้จัดการ)');
}

/** แถวรอบสูงสุดของโปรเจค = รอบปัจจุบัน */
function kzGoalOf_(goals, pid) {
  var mine = goals.filter(function (g) { return String(g['รหัสโปรเจค']) === pid; });
  mine.sort(function (a, b) { return Number(b['รอบ']) - Number(a['รอบ']); });
  return mine[0] || null;
}

/** สถานะ Kaizen ของทุกโปรเจคที่มีเป้า: { [pid]: {goal, rounds, last, ev, state} }
    state = รอยืนยัน (มีข้อเสนอ) · ค้างวัด · ไม่งั้นเท่ากับระยะของรอบ — โปรเจควางแผน/ยกเลิกไม่นับค้างวัด */
function kzBoard_(today) {
  var goals = rdRead_(SHEET_ENGGOAL), meas = rdRead_(SHEET_ENGMEAS), grace = Number(cfg_('วันครบกำหนดวัดผล', 5)) || 5, out = {};
  rdRead_(SHEET_ENGPROJ).forEach(function (p) {
    var pid = String(p['รหัสโปรเจค']), g = kzGoalOf_(goals, pid);
    if (!g) return;
    var round = Number(g['รอบ']);
    var ms = meas.filter(function (m) { return String(m['รหัสโปรเจค']) === pid && Number(m['รอบ']) === round; })
                 .sort(function (a, b) { return String(a['เดือน']).localeCompare(String(b['เดือน'])); });
    var active = p['สถานะ'] !== 'วางแผน' && p['สถานะ'] !== 'ยกเลิก';
    var prev = goals.filter(function (x) { return String(x['รหัสโปรเจค']) === pid && Number(x['รอบ']) === round - 1; })[0];
    var gEv = Object.assign({}, g, { 'เป้าก่อนหน้า': prev ? Number(prev['เป้า']) : '' });
    var ev = kzEvaluate_(gEv, ms.map(function (m) { return { 'เดือน': String(m['เดือน']), 'ค่า': Number(m['ค่า']), 'ผ่าน': m['ผ่าน'] === 'ผ่าน' }; }), today, grace, active);
    var last = ms.length ? ms[ms.length - 1] : null;
    out[pid] = {
      goal: g, rounds: goals.filter(function (x) { return String(x['รหัสโปรเจค']) === pid; }).length,
      last: last ? { 'เดือน': last['เดือน'], 'ค่า': last['ค่า'], 'ผ่าน': last['ผ่าน'] === 'ผ่าน' } : null,
      ev: ev, state: ev.proposal ? 'รอยืนยัน' : ev.overdue ? 'ค้างวัด' : g['ระยะ']
    };
  });
  return out;
}

/** โปรเจคเพิ่งออกจาก "วางแผน": เดือนเริ่มวัดย้ายไปเดือนเต็มถัดไป (ถ้ายังไม่มีผลวัด) — ไม่งั้นเดือนที่ยังวางแผนอยู่จะกลายเป็น "ค้างวัด" ย้อนหลัง */
function kzRestart_(pid, who) {
  var g = kzGoalOf_(rdRead_(SHEET_ENGGOAL), pid);
  if (!g || g['ระยะ'] !== 'กำลังปรับปรุง') return;
  var round = Number(g['รอบ']);
  if (rdRead_(SHEET_ENGMEAS).some(function (m) { return String(m['รหัสโปรเจค']) === pid && Number(m['รอบ']) === round; })) return;
  var start = kzMonthAdd_(rdToday_().slice(0, 7), 1);
  if (start === g['เริ่มวัดเดือน']) return;
  rdUpsert_(SHEET_ENGGOAL, ENGGOAL_HEAD, g['รหัสรอบ'], null, function (old) {
    var row = ENGGOAL_HEAD.map(function (h) { return old[h] == null ? '' : old[h]; });
    row[ENGGOAL_HEAD.indexOf('เริ่มวัดเดือน')] = start;
    return row;
  }, who, 'เป้า Kaizen', true);
  engLogAdd_(pid, who, 'แก้เป้า', 'เริ่มวัดผลเดือน ' + start + ' (โปรเจคเริ่มดำเนินการ)');
}

/** p = {project, metric, unit, dir, source, group, baseline, target} — โปรเจคที่ยังไม่มีเป้า = สร้างรอบ 1 · มีแล้ว = แก้รอบปัจจุบัน
    (แก้ทิศทาง/แหล่งค่าไม่ได้เมื่อมีผลวัดแล้ว · ผลวัดเก่าคง "เป้า/ผ่าน" ที่บันทึกไว้ ณ ตอนนั้น) */
function apiEngSaveGoal(token, p) {
  var u = requireEng_(token), who = u.name || u.email;
  p = p || {};
  var pid = rdText_(p.project, 40, 'รหัสโปรเจค', true);
  var proj = rdRead_(SHEET_ENGPROJ).filter(function (o) { return String(o['รหัสโปรเจค']) === pid; })[0];
  if (!proj) throw new Error('ไม่พบโปรเจค ' + pid);
  engOwn_(u, proj);
  if (proj['สถานะ'] === 'ยกเลิก') throw new Error('โปรเจค ' + pid + ' ยกเลิกแล้ว ตั้งเป้าไม่ได้');
  var f = {
    metric: rdText_(p.metric, 60, 'ตัวชี้วัด', true), unit: rdText_(p.unit, 20, 'หน่วย'), dir: rdEnum_(p.dir, KZ_DIRS, 'ทิศทาง'),
    source: rdEnum_(p.source, KZ_SOURCES, 'แหล่งค่า'), group: rdEnum_(p.group, KZ_GROUPS, 'กลุ่มเครื่อง'),
    baseline: kzNum_(p.baseline, 'ค่าก่อนทำ'), target: kzNum_(p.target, 'เป้า')
  };
  if (KZ_SOURCES.indexOf(f.source) >= 2 && !proj['เครื่องจักร']) throw new Error('แหล่งค่ารายเครื่องต้องผูกเครื่องจักรกับโปรเจคก่อน (แก้โปรเจค → เครื่องจักรที่เกี่ยวข้อง)');
  if (f.source !== KZ_SOURCES[1]) f.group = '';                            // กลุ่มเครื่องใช้เฉพาะ %Breakdown ทั้งโรงงาน
  var cur = kzGoalOf_(rdRead_(SHEET_ENGGOAL), pid);
  var round = cur ? Number(cur['รอบ']) : 1;
  var hasMeas = !!cur && rdRead_(SHEET_ENGMEAS).some(function (m) { return String(m['รหัสโปรเจค']) === pid && Number(m['รอบ']) === round; });
  if (cur && hasMeas && (cur['ทิศทาง'] !== f.dir || cur['แหล่งค่า'] !== f.source))
    throw new Error('มีผลวัดแล้ว แก้ทิศทางหรือแหล่งค่าไม่ได้ (แก้เป้า/หน่วย/ตัวชี้วัดได้)');
  /* ผ่อนเป้าเงียบ ๆ ทำให้ "ถึงเป้า" ไม่มีความหมาย — เมื่อมีผลวัดแล้ว หรือเป็นรอบ ≥ 2 วิศวกรทำให้เข้มขึ้นได้อย่างเดียว ผู้จัดการแก้ได้ทุกอย่าง (ลงไทม์ไลน์พร้อมชื่อผู้แก้) */
  if (cur && u.eng === 'engineer') {
    var oldT = Number(cur['เป้า']);
    if ((hasMeas || round >= 2) && (f.dir === 'ลด' ? f.target > oldT : f.target < oldT)) throw new Error('เป้าของรอบนี้ทำให้เข้มขึ้นได้เท่านั้น (ตอนนี้ ' + oldT + ') — ผ่อนเป้าต้องให้ผู้จัดการแก้');
    if (hasMeas && f.baseline !== Number(cur['ค่าก่อนทำ'])) throw new Error('มีผลวัดแล้ว ค่าก่อนทำแก้ไม่ได้ — ให้ผู้จัดการแก้');
  }
  var before = null;
  var out = rdUpsert_(SHEET_ENGGOAL, ENGGOAL_HEAD, cur ? cur['รหัสรอบ'] : '', function () { return pid + '#1'; }, function (old) {
    before = old;
    return ['', pid, round, f.metric, f.unit, f.dir, f.source, f.group, f.baseline, f.target,
            old ? old['เริ่มวัดเดือน'] : kzMonthAdd_(rdToday_().slice(0, 7), 1), old ? old['ถึงเป้าเดือน'] : '', old ? old['ระยะ'] : 'กำลังปรับปรุง',
            old ? old['นับตั้งแต่เดือน'] : '', old ? old['เลิกเสนอถึงเดือน'] : '', old ? old['ตั้งโดย'] : who, old ? old['ตั้งเมื่อ'] : new Date().toISOString()];
  }, who, 'เป้า Kaizen', true);
  if (!before) engLogAdd_(pid, who, 'ตั้งเป้า', 'รอบ 1 · ' + f.metric + ' (' + f.dir + ') ค่าก่อนทำ ' + f.baseline + ' → เป้า ' + f.target + (f.unit ? ' ' + f.unit : ''));
  else {
    var ch = [['ตัวชี้วัด', 'metric'], ['หน่วย', 'unit'], ['ค่าก่อนทำ', 'baseline'], ['เป้า', 'target'], ['กลุ่มเครื่อง', 'group']].map(function (x) {
      var a = before[x[0]] == null ? '' : before[x[0]];
      return String(a) !== String(f[x[1]]) ? (x[0] === 'เป้า' || x[0] === 'ค่าก่อนทำ' ? x[0] + ': ' + a + ' → ' + f[x[1]] : x[0] + ': ' + (a === '' ? '-' : a) + ' → ' + (f[x[1]] === '' ? '-' : f[x[1]])) : '';
    }).filter(String);
    if (ch.length) engLogAdd_(pid, who, 'แก้เป้า', 'รอบ ' + round + ' · ' + ch.join(' · '));
  }
  return out;
}

/** p = {project, month: 'yyyy-mm', value, source: 'KPI'|'กรอกเอง', note} — คืน {meas, kz} (kz = สถานะใหม่ของโปรเจคนี้ ให้หน้าเว็บวาดใหม่ได้ทันที)
    วัดได้เฉพาะเดือนที่จบแล้วและไม่ก่อน "เริ่มวัดเดือน" · เดือนซ้ำ = แก้ค่าเดิม (ลง Audit) · เก็บ "เป้า/ผ่าน" ณ ตอนบันทึก ไม่ตามเป้าที่แก้ทีหลัง
    บันทึกผลไม่เปลี่ยนสถานะอะไรเอง — แค่ทำให้เกิด "ข้อเสนอ" ที่ kzBoard_ คำนวณให้ (ผู้ใช้กำหนด: วิศวกรกดยืนยันเสมอ) */
function apiEngSaveMeasure(token, p) {
  var u = requireEng_(token), who = u.name || u.email;
  p = p || {};
  var pid = rdText_(p.project, 40, 'รหัสโปรเจค', true);
  var proj = rdRead_(SHEET_ENGPROJ).filter(function (o) { return String(o['รหัสโปรเจค']) === pid; })[0];
  if (!proj) throw new Error('ไม่พบโปรเจค ' + pid);
  engOwn_(u, proj);
  if (proj['สถานะ'] === 'ยกเลิก') throw new Error('โปรเจค ' + pid + ' ยกเลิกแล้ว บันทึกผลวัดไม่ได้');
  var g = kzGoalOf_(rdRead_(SHEET_ENGGOAL), pid);
  if (!g) throw new Error('โปรเจค ' + pid + ' ยังไม่มีเป้าหมาย — ตั้งเป้าก่อนบันทึกผลวัด');
  if (g['ระยะ'] === 'จบรอบ') throw new Error('รอบนี้จบแล้ว — บันทึกผลที่รอบปัจจุบัน');
  var month = rdText_(p.month, 7, 'เดือน', true);
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw new Error('เดือนต้องเป็นรูปแบบ ปปปป-ดด (ค.ศ.) เช่น 2026-11');
  if (month >= rdToday_().slice(0, 7)) throw new Error('เดือน ' + month + ' วัดได้หลังสิ้นเดือน — เลือกเดือนที่ผ่านมาแล้ว');
  if (month < g['เริ่มวัดเดือน']) throw new Error('เดือน ' + month + ' ก่อนเริ่มวัด (' + g['เริ่มวัดเดือน'] + ')');
  var value = kzNum_(p.value, 'ค่าที่วัด'), src = p.source === 'KPI' ? 'KPI' : 'กรอกเอง', note = rdText_(p.note, 300, 'หมายเหตุ', false, true);
  var round = Number(g['รอบ']), target = Number(g['เป้า']), ok = kzPass_(g['ทิศทาง'], value, target);
  var key = pid + '|' + month, before = null;
  var exists = rdRead_(SHEET_ENGMEAS).some(function (o) { return String(o['รหัสผลวัด']) === key; });
  var out = rdUpsert_(SHEET_ENGMEAS, ENGMEAS_HEAD, exists ? key : '', function () { return key; }, function (old) {
    before = old;
    return ['', pid, round, month, value, target, ok ? 'ผ่าน' : 'ไม่ผ่าน', src, note, who, new Date().toISOString()];
  }, who, 'ผลวัด Kaizen', true);
  engLogAdd_(pid, who, 'วัดผล', 'เดือน ' + month + ': ' + value + (g['หน่วย'] ? ' ' + g['หน่วย'] : '') + ' (เป้า ' + (g['ทิศทาง'] === 'ลด' ? '≤ ' : '≥ ') + target + ' · ' + (ok ? 'ผ่าน' : 'ไม่ผ่าน') + ')' +
    (before ? ' · แก้จากค่าเดิม ' + before['ค่า'] : '') + (note ? ' · ' + note : ''));
  return { meas: out, kz: kzBoard_(rdToday_())[pid] };
}

/** ตั้งสถานะโปรเจคตรง ๆ (ใช้ตอนยืนยันปิดจาก Kaizen) — เวลาจบตั้งเมื่อกลายเป็น "เสร็จ" ไม่เลื่อนเมื่อเป็นอยู่แล้ว ลงไทม์ไลน์ "เปลี่ยนสถานะ" */
function engProjSetStatus_(u, id, status) {
  var who = u.name || u.email, before = null;
  var out = rdUpsert_(SHEET_ENGPROJ, ENGPROJ_HEAD, id, null, function (old) {
    before = old;
    var row = ENGPROJ_HEAD.map(function (h) { return old[h] == null ? '' : old[h]; });
    row[ENGPROJ_HEAD.indexOf('สถานะ')] = status;
    row[ENGPROJ_HEAD.indexOf('เสร็จเมื่อ')] = status === 'เสร็จ' ? (old['สถานะ'] === 'เสร็จ' && old['เสร็จเมื่อ'] ? old['เสร็จเมื่อ'] : new Date().toISOString()) : '';
    return row;
  }, who, 'โปรเจควิศวกร', true);
  engLogChange_(id, who, before, { status: status }, '', [['สถานะ', 'สถานะ', status, '']]);
  return out;
}

/** แถวรอบในชีต ณ ตอนเขียน (ตรวจในล็อก) ต้องยังตรงกับที่ข้อเสนอคำนวณจาก — สองหน้าจอกดพร้อมกัน/ข้อเสนอเก่าจึงเขียนซ้ำไม่ได้ */
function kzFresh_(old, g) {
  ['ระยะ', 'นับตั้งแต่เดือน', 'เลิกเสนอถึงเดือน', 'เป้า'].forEach(function (k) {
    if (String(old[k] == null ? '' : old[k]) !== String(g[k] == null ? '' : g[k])) throw new Error('ข้อเสนอนี้ไม่เป็นปัจจุบันแล้ว — โหลดหน้าใหม่');
  });
}

function kzSetGoal_(g, set, who) {
  return rdUpsert_(SHEET_ENGGOAL, ENGGOAL_HEAD, g['รหัสรอบ'], null, function (old) {
    kzFresh_(old, g);
    var row = ENGGOAL_HEAD.map(function (h) { return old[h] == null ? '' : old[h]; });
    Object.keys(set).forEach(function (k) { row[ENGGOAL_HEAD.indexOf(k)] = set[k]; });
    return row;
  }, who, 'เป้า Kaizen', true);
}

var KZ_KIND_TH = { close: 'ปิดโปรเจค (ถึงเป้า)', resume: 'กลับสู่ติดตามผล', raise: 'ตั้งเป้าใหม่', pullback: 'ดึงกลับทบทวน' };

/** p = {project, kind: 'close'|'resume'|'raise'|'pullback', act: 'confirm'|'dismiss', target?, reason?}
    ทุกการเปลี่ยนจากผลวัดต้องวิศวกรกดยืนยัน (spec ข้อ 16) · ข้อเสนอต้องตรงกับที่ kzBoard_ คำนวณได้ ณ ตอนนี้ — ข้อเสนอเก่า/กดซ้ำถูกปฏิเสธ ไม่ทำซ้ำ
    ปฏิเสธข้อเสนอได้โดยต้องมีเหตุผล · สถานะโปรเจค (สถานะ/เสร็จเมื่อ) เปลี่ยนเฉพาะ "ยืนยันปิด รอบ 1" เท่านั้น */
function apiEngKzAct(token, p) {
  var u = requireEng_(token), who = u.name || u.email;
  p = p || {};
  var pid = rdText_(p.project, 40, 'รหัสโปรเจค', true);
  var proj = rdRead_(SHEET_ENGPROJ).filter(function (o) { return String(o['รหัสโปรเจค']) === pid; })[0];
  if (!proj) throw new Error('ไม่พบโปรเจค ' + pid);
  engOwn_(u, proj);
  var act = rdEnum_(p.act, ['confirm', 'dismiss'], 'การกระทำ'), kind = rdEnum_(p.kind, ['close', 'resume', 'raise', 'pullback'], 'ชนิดข้อเสนอ');
  var today = rdToday_(), st = kzBoard_(today)[pid], prop = st && st.ev.proposal;
  if (!prop || prop.kind !== kind) throw new Error('ข้อเสนอนี้ไม่เป็นปัจจุบันแล้ว — โหลดหน้าใหม่');
  var g = st.goal, round = Number(g['รอบ']);

  if (act === 'dismiss') {
    var why = rdText_(p.reason, 300, 'เหตุผล', false, true);
    if (why.length < 3) throw new Error('ต้องระบุเหตุผลที่ไม่ดำเนินการตามข้อเสนอ (อย่างน้อย 3 ตัวอักษร)');
    kzSetGoal_(g, { 'เลิกเสนอถึงเดือน': prop.month }, who);
    engLogAdd_(pid, who, 'ปฏิเสธข้อเสนอ', 'ไม่ดำเนินการตามข้อเสนอ ' + KZ_KIND_TH[kind] + ' (เดือน ' + prop.month + ') เหตุผล: ' + why);
    return { kz: kzBoard_(today)[pid] };
  }

  /* ลำดับการเขียน: ขั้นแรกคือ "ตรวจแล้วเขียนในล็อก" (kzFresh_ / รหัสรอบใหม่ซ้ำไม่ได้) — ขั้นหลังล้มได้แต่ต้องไม่ทำให้โปรเจคค้าง จึงจับ+ลงไทม์ไลน์ให้ผู้ใช้เห็น */
  if (kind === 'close') {
    kzSetGoal_(g, { 'ถึงเป้าเดือน': prop.month, 'ระยะ': 'ติดตามผล', 'นับตั้งแต่เดือน': prop.month }, who);
    engLogAdd_(pid, who, 'ถึงเป้า', 'ถึงเป้ารอบ ' + round + ' (' + prop.reason + ') — ยืนยันปิดและเริ่มติดตามผลรายเดือน');
    if (round === 1 && proj['สถานะ'] !== 'เสร็จ') {
      try { engProjSetStatus_(u, pid, 'เสร็จ'); }
      catch (e) { engLogAdd_(pid, who, 'ถึงเป้า', 'ตั้งสถานะโปรเจคเป็นเสร็จไม่สำเร็จ (' + e.message + ') — เปลี่ยนสถานะโปรเจคเป็น "เสร็จ" ด้วยตัวเอง'); }
    }
  } else if (kind === 'resume') {
    kzSetGoal_(g, { 'ระยะ': 'ติดตามผล', 'นับตั้งแต่เดือน': prop.month, 'ถึงเป้าเดือน': g['ถึงเป้าเดือน'] || prop.month }, who);
    engLogAdd_(pid, who, 'กลับสู่ติดตามผล', 'ทบทวนเสร็จ — ' + prop.reason + ' · กลับสู่ติดตามผลรอบ ' + round);
  } else if (kind === 'raise') {
    var target = kzNum_(p.target, 'เป้าใหม่'), old = Number(g['เป้า']);
    if (g['ทิศทาง'] === 'ลด' ? target >= old : target <= old) throw new Error('เป้าใหม่ต้องเข้มกว่าเป้าเดิม (ต้อง' + (g['ทิศทาง'] === 'ลด' ? 'ต่ำกว่า ' : 'สูงกว่า ') + old + ')');
    var nextKey = pid + '#' + (round + 1);
    rdUpsert_(SHEET_ENGGOAL, ENGGOAL_HEAD, '', function (objs) {                       // รอบใหม่ก่อน (รอบที่มีอยู่แล้ว = มีคนยืนยันไปก่อน → ล้ม) ค่อยปิดรอบเก่า
      var cur = objs.filter(function (o) { return String(o['รหัสรอบ']) === String(g['รหัสรอบ']); })[0];
      if (!cur || objs.some(function (o) { return String(o['รหัสรอบ']) === nextKey; })) throw new Error('ข้อเสนอนี้ไม่เป็นปัจจุบันแล้ว — โหลดหน้าใหม่');
      kzFresh_(cur, g);
      return nextKey;
    }, function () {
      return ['', pid, round + 1, g['ตัวชี้วัด'], g['หน่วย'], g['ทิศทาง'], g['แหล่งค่า'], g['กลุ่มเครื่อง'], st.last ? Number(st.last['ค่า']) : g['เป้า'], target,
              kzMonthAdd_(today.slice(0, 7), 1), '', 'กำลังปรับปรุง', '', '', who, new Date().toISOString()];
    }, who, 'เป้า Kaizen', true);
    engLogAdd_(pid, who, 'เป้าใหม่', 'รอบ ' + (round + 1) + ' · เป้า ' + old + ' → ' + target + (g['หน่วย'] ? ' ' + g['หน่วย'] : '') + ' (' + prop.reason + ')');
    try { kzSetGoal_(g, { 'ระยะ': 'จบรอบ' }, who); }
    catch (e) { engLogAdd_(pid, who, 'เป้าใหม่', 'ปิดรอบ ' + round + ' ในชีตไม่สำเร็จ (' + e.message + ') — ไม่กระทบรอบ ' + (round + 1) + ' ที่ใช้งานอยู่'); }
  } else {
    var mach = proj['เครื่องจักร'] || '';
    if (mach) { try { assertKnownMachine_(mach); } catch (e) { mach = ''; } }          // เครื่องที่ถูกลบจากทะเบียนทีหลัง ต้องไม่ขวางการดึงกลับ
    var name = 'ทบทวนวิธีปรับปรุง (รอบ ' + round + ')', owner = String(proj['ผู้รับผิดชอบ']), note = prop.reason;
    if (engPeople_().indexOf(owner) < 0) { note += ' · เจ้าของโปรเจค ' + owner + ' ไม่ได้ใช้งานแล้ว — มอบให้ผู้ยืนยัน (' + who + ')'; owner = who; }
    kzSetGoal_(g, { 'ระยะ': 'ทบทวน', 'นับตั้งแต่เดือน': kzMonthAdd_(st.last ? st.last['เดือน'] : prop.month, 1) }, who);
    try {
      engSaveTask_(u, { name: name, project: pid, type: proj['ประเภท'], owner: owner, machine: mach, priority: 'ด่วน', status: 'ยังไม่เริ่ม', start: today, note: note });
      engLogAdd_(pid, who, 'ดึงกลับทบทวน', prop.reason + ' · สร้างงานย่อย "' + name + '"');
    } catch (e) { engLogAdd_(pid, who, 'ดึงกลับทบทวน', prop.reason + ' · สร้างงานทบทวนไม่สำเร็จ (' + e.message + ') — สร้างงานทบทวนด้วยตัวเอง'); }
  }
  return { kz: kzBoard_(today)[pid] };
}

function notifyNewTicket_(t) {
  var url = ticketLink_();
  var to = cfg_('อีเมลช่าง', '');
  if (t.priority === 'วิกฤต') to = [to, cfg_('อีเมลหัวหน้า', '')].filter(String).join(',');
  sendMail_(to, '[' + t.priority + '] ' + t.ticket_id + ' ' + t.machine_name,
    '<h3>' + esc_(t.ticket_id) + '</h3>' +
    '<p><b>ระดับความสำคัญ:</b> ' + esc_(t.priority) + ' — ต้องปิดภายใน ' + thDate_(t.due_at) + '<br>' +
    '<b>เครื่องจักร:</b> ' + esc_(t.machine_name) + '<br>' +
    '<b>ผู้แจ้ง:</b> ' + esc_(t.reporter) + ' (' + esc_(t.department) + ')<br>' +
    '<b>อาการ:</b> ' + esc_(t.description) + '</p>' +
    (t.image_url ? '<p><a href="' + esc_(t.image_url) + '">ดูรูปที่แนบ</a></p>' : '') +
    (url ? '<p><a href="' + url + '">เปิดระบบแจ้งซ่อม</a></p>' : ''));
  notifyNewTicketLine_(t);
}

function notifyWaitVerify_(ticketId) {
  var url = ticketLink_();
  sendMail_(cfg_('อีเมลหัวหน้า', ''), ticketId + ' รอฝ่ายผลิตตรวจรับ',
    '<p>ใบ <b>' + esc_(ticketId) + '</b> ซ่อมเสร็จแล้ว รอฝ่ายผลิตตรวจรับงานตามมาตรฐาน ISO</p>' +
    (url ? '<p><a href="' + url + '">เปิดระบบเพื่อตรวจรับ</a></p>' : ''));
}

/** สรุปงานค้างส่งหัวหน้าทุกเช้า — ตั้งเวลาไว้ใน setupTriggers() */
/** เตือนช่างเป็นรายคนทุกเช้า — ต่างจาก dailyDigest() ที่ส่งสรุปให้หัวหน้าคนเดียว
    สรุปรวมบอกหัวหน้าว่ามีงานค้างกี่ใบ แต่ไม่มีใครรู้สึกว่าเป็นงานของตัวเอง
    ฉบับนี้ส่งถึงช่างแต่ละคนพร้อมรายการของเขาเอง จึงกดดันให้ขยับได้จริง

    งานที่ยังไม่มีผู้รับผิดชอบไม่มีใครให้เตือน จึงรวบส่งให้หัวหน้าไปจ่ายงาน */
function nudgeAssignees() {
  var hours = Number(cfg_('ชั่วโมงก่อนเตือนช่าง', 24)) || 24;
  var now = Date.now();
  var cut = hours * 36e5;

  var allRows = rowsToObjects_();
  var stuck = allRows.filter(function (t) {
    if (t.status === STATUS_DONE || t.status === STATUS_WAIT ||
        t.status === STATUS_CANCEL) return false;   // ปิดแล้ว/ยกเลิกแล้ว/รอคนอื่นตรวจ ไม่ใช่งานค้างที่ช่างขยับได้
    /* ของที่ส่งออกไปซ่อมข้างนอก "ค้าง" คนละความหมาย — ระหว่างรอของตามกำหนดถือว่าปกติ
       แต่พอเลยวันรับคืนแล้วยังไม่กลับมา ต้องมีคนโทรตาม ไม่งั้นของหายไปทั้งเดือนโดยไม่มีใครรู้
       ไม่ได้ใส่กำหนดรับคืนไว้ก็เตือน เพราะแปลว่าไม่มีใครถือกำหนดอยู่เลย */
    if (t.status === STATUS_OUT) {
      var back = toDate_(t.expect_back);
      return !back || back.getTime() < now;
    }
    var since = toDate_(t.started_at) || toDate_(t.created_at);
    return since && (now - since.getTime()) >= cut;
  });
  if (!stuck.length) { Logger.log('ไม่มีงานค้างเกิน ' + hours + ' ชม.'); return 'ไม่มีงานค้าง'; }

  var byPerson = {}, orphan = [];
  stuck.forEach(function (t) {
    var names = nameList_(t.assignee);          // ใบเดียวมอบหมายหลายคนได้ ต้องเตือนทุกคน
    if (!names.length) { orphan.push(t); return; }
    names.forEach(function (n) { (byPerson[n] = byPerson[n] || []).push(t); });
  });

  var url = ticketLink_();
  function listHtml(list) {
    return '<ul>' + list.map(function (t) {
      var since = toDate_(t.started_at) || toDate_(t.created_at);
      var hrs = Math.round((now - since.getTime()) / 36e5);
      var late = t.due_at && new Date(t.due_at).getTime() < now;
      return '<li><b>' + esc_(t.ticket_id) + '</b> — ' + esc_(t.machine_name) + '<br>' +
             esc_(t.description || t.cause || '-') +
             '<br><i>ค้างมา ' + hrs + ' ชม.' + (late ? ' · <span style="color:#b91c1c">เลยกำหนดแล้ว</span>' : '') +
             ' · สถานะ ' + esc_(t.status) + '</i></li>';
    }).join('') + '</ul>';
  }

  var sent = 0;
  Object.keys(byPerson).forEach(function (name) {
    var to = emailOf_(name);
    if (!to) return;                            // ไม่มีอีเมลในชีต Users ก็ส่งไม่ได้ ข้ามไป
    var list = byPerson[name];
    sendMail_(to, 'งานค้างของคุณ ' + list.length + ' ใบ',
      '<p>สวัสดีครับ ' + esc_(name) + ' — มีงานที่มอบหมายให้คุณและค้างเกิน ' + hours + ' ชั่วโมง</p>' +
      listHtml(list) +
      '<p>ถ้าติดปัญหาให้ใส่หมายเหตุไว้ในใบ หรือแจ้งหัวหน้าเพื่อเลื่อนกำหนด</p>' +
      (url ? '<p><a href="' + url + '">เปิดระบบแจ้งซ่อม</a></p>' : ''));
    sent++;
  });

  if (orphan.length) {
    sendMail_(cfg_('อีเมลหัวหน้า', ''), 'งานค้าง ' + orphan.length + ' ใบยังไม่มีผู้รับผิดชอบ',
      '<p>ค้างเกิน ' + hours + ' ชั่วโมงแล้วแต่ยังไม่ได้จ่ายงาน</p>' + listHtml(orphan) +
      (url ? '<p><a href="' + url + '">เปิดระบบแจ้งซ่อม</a></p>' : ''));
  }

  // อ่านชีตมาแล้วรอบหนึ่ง ส่งต่อให้เลยดีกว่าปล่อยให้ไปอ่านซ้ำอีกรอบ
  var escMsg = escalateOverdueRun_(allRows);

  var msg = 'เตือนช่าง ' + sent + ' คน · งานไม่มีผู้รับผิดชอบ ' + orphan.length + ' ใบ · ' + escMsg;
  Logger.log(msg);
  return msg;
}

/* ═══════════ ยกระดับเมื่อเลยกำหนดไปไกล ═══════════
   เดิมงานที่เลยกำหนดมี "ป้ายแดง" บนหน้าจออย่างเดียว ซึ่งแปลว่าถ้าไม่มีใครเปิดดูก็ไม่มีใครรู้
   SLA ต่อระดับความสำคัญมีอยู่แล้ว (วิกฤต 4 ชม. · ด่วน 24 · ปกติ 72) แค่ยังไม่มีอะไรเกิดขึ้นเมื่อเลย

   เกณฑ์คิดจาก "เลยกำหนดมาอีกกี่เท่าของเวลาที่ให้ไว้ตั้งแต่แรก" ไม่ใช่จำนวนชั่วโมงคงที่
   งานวิกฤตที่ให้ 4 ชม. เลยมา 8 ชม. ร้ายแรงกว่างานปกติที่ให้ 72 ชม. เลยมา 8 ชม. มาก
   ใช้ชั่วโมงคงที่เมื่อไหร่ งานปกติจะท่วมกล่องจดหมายจนงานวิกฤตจม */

/** ใบที่เลยกำหนดจนเกินเกณฑ์ — แยกเป็นฟังก์ชันของตัวเองเพื่อให้เทสต์ได้โดยไม่ต้องแตะชีต */
function escalateRows_(rows, now, mult) {
  return rows.filter(function (t) {
    if (t.status === STATUS_DONE || t.status === STATUS_CANCEL) return false;
    var created = toDate_(t.created_at);
    if (!created) return false;                 // ใบเก่าที่ไม่มีวันที่ ตัดสินไม่ได้ อย่าเดา
    var sla = slaHoursFor_(t.priority);
    // หัวหน้าเลื่อนกำหนดให้ใหม่แล้วต้องนับจากกำหนดใหม่ ไม่ใช่ย้อนไปนับจากวันแจ้งเหมือนเดิม
    var due = toDate_(t.due_at) || new Date(created.getTime() + sla * 36e5);
    return now >= due.getTime() + sla * (mult - 1) * 36e5;
  }).sort(function (a, b) { return slaHoursFor_(a.priority) - slaHoursFor_(b.priority); });
}

/** ส่งอีเมลยกระดับให้หัวหน้า — รันเองจาก editor ก็ได้ ปกติถูกเรียกท้าย nudgeAssignees() */
function escalateOverdue() { ownerOnly_(); return escalateOverdueRun_(); }   // รันเองจาก editor — ไม่รับข้อมูลจากภายนอก
function escalateOverdueRun_(rows) {
  var mult = Number(cfg_('เท่าของ SLA ก่อนแจ้งหัวหน้า', 2)) || 2;
  if (mult < 1) mult = 1;
  var list = escalateRows_(rows || rowsToObjects_(), Date.now(), mult);
  if (!list.length) { Logger.log('ไม่มีใบที่ต้องยกระดับ'); return 'ไม่มีใบที่ต้องยกระดับ'; }

  var to = String(cfg_('อีเมลหัวหน้า', '')).trim();
  if (!to) { Logger.log('ยังไม่ได้ตั้งอีเมลหัวหน้าในชีตตั้งค่า'); return 'ยังไม่ได้ตั้งอีเมลหัวหน้า'; }

  var url = ticketLink_();
  var now = Date.now();
  var body = '<p>ใบแจ้งซ่อม ' + list.length + ' ใบเลยกำหนดเสร็จมาเกิน ' + mult +
             ' เท่าของเวลาที่ให้ไว้ ต้องมีคนตัดสินใจ — เพิ่มคน เลื่อนกำหนด หรือส่งซ่อมภายนอก</p><ul>' +
    list.map(function (t) {
      var due = toDate_(t.due_at);
      var over = due ? Math.round((now - due.getTime()) / 36e5) : 0;
      return '<li><b>' + esc_(t.ticket_id) + '</b> · ' + esc_(t.priority || PRIORITY_DEFAULT) +
             ' — ' + esc_(t.machine_name) + '<br>' +
             esc_(t.description || t.cause || '-') +
             '<br><i>เลยกำหนดมา ' + over + ' ชม. · สถานะ ' + esc_(t.status) +
             ' · ผู้รับผิดชอบ ' + esc_(t.assignee || 'ยังไม่มอบหมาย') + '</i></li>';
    }).join('') + '</ul>' + (url ? '<p><a href="' + url + '">เปิดระบบแจ้งซ่อม</a></p>' : '');

  sendMail_(to, '⚠ ต้องตัดสินใจ — งานเลยกำหนดหนัก ' + list.length + ' ใบ', body);
  var msg = 'ยกระดับ ' + list.length + ' ใบให้หัวหน้า';
  Logger.log(msg);
  return msg;
}

function dailyDigest() {
  var now = Date.now();
  var open = rowsToObjects_().filter(function (t) {
    return t.status !== STATUS_DONE && t.status !== STATUS_CANCEL;
  });
  if (!open.length) return 'ไม่มีงานค้าง';

  function block(title, list) {
    if (!list.length) return '';
    return '<h3>' + title + ' (' + list.length + ')</h3><ul>' + list.map(function (t) {
      var hrs = t.created_at ? Math.round((now - new Date(t.created_at)) / 36e5) : 0;
      return '<li><b>[' + esc_(t.priority || '-') + '] ' + esc_(t.ticket_id) + '</b> — ' +
             esc_(t.machine_name) + ' — ' + esc_(t.description) +
             (t.assignee ? ' <i>(' + esc_(t.assignee) + ')</i>' : ' <i>(ยังไม่มีผู้รับผิดชอบ)</i>') +
             ' <i>ค้าง ' + hrs + ' ชม.</i></li>';
    }).join('') + '</ul>';
  }

  // เกินกำหนดดูจากวันกำหนดเสร็จของใบนั้น ไม่ใช่ SLA ค่าเดียวกันทุกใบ
  var overdue = open.filter(function (t) { return t.due_at && new Date(t.due_at).getTime() < now; });
  var critical = open.filter(function (t) { return t.priority === 'วิกฤต'; });
  var unassigned = open.filter(function (t) { return !t.assignee; });
  var waitVerify = open.filter(function (t) { return t.status === STATUS_WAIT; });
  /* ของที่ส่งออกไปซ่อมข้างนอกอยู่ในมือคนอื่น ไม่มีใครในโรงงานเห็นความคืบหน้าเอง
     nudgeAssignees() เตือนเฉพาะของที่เลยกำหนดรับคืนแล้ว ซึ่งสายไปแล้ว
     ฉบับนี้อ่านชื่อมันทุกเช้าตั้งแต่ยังไม่เลยกำหนด จะได้มีคนโทรตามก่อนของหาย */
  var outside = open.filter(function (t) { return t.status === STATUS_OUT; });
  var url = ticketLink_();

  function outBlock(list) {
    if (!list.length) return '';
    return '<h3>📦 ส่งซ่อมภายนอก (' + list.length + ')</h3><ul>' + list.map(function (t) {
      var back = toDate_(t.expect_back);
      var days = back ? Math.floor((now - back.getTime()) / 864e5) : null;
      var note = days === null
        ? '<span style="color:#b91c1c">ยังไม่ได้ใส่กำหนดรับคืน</span>'
        : days > 0 ? '<span style="color:#b91c1c">เลยกำหนดรับคืนมา ' + days + ' วัน</span>'
        : days === 0 ? '<b>ครบกำหนดรับคืนวันนี้</b>'
        : 'กำหนดรับคืน ' + thDate_(back).slice(0, 10) + ' (อีก ' + (-days) + ' วัน)';
      return '<li><b>' + esc_(t.ticket_id) + '</b> — ' + esc_(t.machine_name) + ' — ' +
             esc_(t.vendor || 'ยังไม่ได้ระบุผู้รับซ่อม') + '<br><i>' + note + '</i></li>';
    }).join('') + '</ul>';
  }

  sendMail_(cfg_('อีเมลหัวหน้า', ''), 'สรุปงานค้าง ' + thDate_(new Date()).slice(0, 10),
    '<p>งานที่ยังไม่ปิดทั้งหมด <b>' + open.length + '</b> ใบ</p>' +
    block('🚨 ระดับวิกฤต', critical) +
    block('⚠️ เลยกำหนดเสร็จ', overdue) +
    block('👤 ยังไม่มีผู้รับผิดชอบ', unassigned) +
    block('🔍 รอฝ่ายผลิตตรวจรับ', waitVerify) +
    outBlock(outside) +
    (url ? '<p><a href="' + url + '">เปิดระบบแจ้งซ่อม</a></p>' : ''));

  Logger.log('ส่งสรุปงานค้าง ' + open.length + ' ใบ');
  return 'ส่งสรุปแล้ว';
}

/* ─────────── เช็คชีตประจำวัน (Daily Check Sheet) ───────────
   คำตอบจาก Google Form ตกลงชีต Daily Check ในไฟล์เดียวกัน
   ระบบแค่อ่านมาเทียบกับทะเบียนเครื่องจักรว่าวันนี้เครื่องไหนตรวจแล้วบ้าง
   — ไม่ต้องเชื่อม API ข้ามระบบเหมือนตอนใช้ Microsoft Forms            */

function dayKey_(d) {
  return Utilities.formatDate(d, Session.getScriptTimeZone(), 'yyyy-MM-dd');
}

/* ═══ กะทำงาน ═══
   โรงงานมี 2 กะ รวมโอทีแล้ว: เช้า 07:30-19:30 · ดึก 19:30-07:30 (ข้ามเที่ยงคืน)
   เวลาเริ่มกะอยู่ในชีต ตั้งค่า ไม่ฝังโค้ด — กะที่เปลี่ยนในอนาคตหรือโรงงานอื่นแก้ที่ชีตได้เลย

   "วันของกะ" ของกะดึกคือวันที่กะนั้น "เริ่ม": ส่งฟอร์มตอน 02:00 เป็นของกะดึกที่เริ่มเมื่อวาน
   ไม่ใช่ของวันนี้ ไม่งั้นช่างกะดึกจะถูกนับว่าไม่ได้เช็คทั้งคืน แล้วไปปนกับกะเช้าของวันเดียวกัน
   Date.getHours() ใน Apps Script ใช้เขตเวลาของโปรเจค (Asia/Bangkok) จึงไม่ต้องแปลงเอง */

/** "07:30" -> 450 นาทีนับจากเที่ยงคืน · อ่านไม่ออกคืน fallback
    ช่องที่พิมพ์ 07:30 ในชีตมักถูก Sheets แปลงเป็นเวลา (Date) เอง จึงรับได้ทั้งสองแบบ */
function clockMin_(v, fallback) {
  if (Object.prototype.toString.call(v) === '[object Date]') {
    v = Utilities.formatDate(v, Session.getScriptTimeZone(), 'HH:mm');
  }
  var m = /^\s*(\d{1,2})[:.](\d{2})\s*$/.exec(String(v == null ? '' : v));
  if (!m) return fallback;
  var h = +m[1], n = +m[2];
  return (h > 23 || n > 59) ? fallback : h * 60 + n;
}

/** เป้าหมาย "เช็คเสร็จภายในกี่นาทีหลังเริ่มกะ" */
function readyTargetMin_() {
  var n = Number(cfg_('เป้าเช็คก่อนเดินเครื่อง (นาที)', 30));
  return n > 0 ? n : 30;
}

/** เวลาหนึ่งอยู่ในกะไหน — {key:'เช้า'|'ดึก', name, day:'yyyy-MM-dd' วันของกะ, since: นาทีนับจากเริ่มกะ} */
function shiftInfo_(d) {
  var a = clockMin_(cfg_('เวลาเริ่มกะเช้า', '07:30'), 450);
  var b = clockMin_(cfg_('เวลาเริ่มกะดึก', '19:30'), 1170);
  if (!(a < b)) { a = 450; b = 1170; }      // ตั้งสลับกันหรือซ้ำกัน = ใช้ค่ามาตรฐาน ดีกว่าคำนวณมั่ว
  var m = d.getHours() * 60 + d.getMinutes();
  var key, since, ref = d;
  if (m >= a && m < b) { key = 'เช้า'; since = m - a; }
  else if (m >= b)     { key = 'ดึก'; since = m - b; }
  else                 { key = 'ดึก'; since = m + 1440 - b; ref = new Date(d.getTime() - 86400000); }
  return { key: key, name: 'กะ' + key, day: dayKey_(ref), since: since };
}

/**
 * รายงานคุณภาพเช็คชีต 60 วันล่าสุด — รันเองจากเมนู Apps Script แล้วอ่าน Execution log
 * อ่านอย่างเดียว ไม่แก้ชีตไหนทั้งนั้น
 *
 * ทำไมต้องมีก่อนตั้งเป้า KPI รายคน: ตัวเลขที่จะเอาไปประเมินคนต้องรู้ก่อนว่า
 *   - แถวไหนระบบรู้ว่าใครตรวจ และแถวไหนไม่รู้ (ถ้าไม่รู้ ช่างจะโดนตัดคะแนนจากข้อมูลที่หาย)
 *   - ช่างส่งเช็คกี่โมงจริงเมื่อเทียบกับเวลาเริ่มกะ — เป้า 30 นาทีควรเทียบกับของจริงก่อนใช้
 */
function checkDataQuality() {
  ownerOnly_();
  var DAYS = 60, now = new Date(), L = [];
  var from = dayKey_(new Date(now.getTime() - DAYS * 86400000)), to = dayKey_(now);
  var target = readyTargetMin_();
  var BUCK = [15, 30, 45, 60, 120];

  L.push('══ คุณภาพเช็คชีต ' + from + ' ถึง ' + to + ' ══');
  L.push('กะที่ระบบเข้าใจ: เช้าเริ่ม ' + clockStr_(cfg_('เวลาเริ่มกะเช้า', '07:30')) +
         ' · ดึกเริ่ม ' + clockStr_(cfg_('เวลาเริ่มกะดึก', '19:30')) +
         ' · เป้า ' + target + ' นาที  (ถ้าเวลาไม่ตรงกับที่ตั้งไว้ แก้ในชีต ตั้งค่า ให้เป็นข้อความ HH:mm)');

  if (prop_(CHECK_PROP_ID)) {
    L.push('', '── หัวตารางของชีตคำตอบ ──');
    checkFormSheets_().forEach(function (x) {
      var seen = {}, dup = 0;
      x.head.forEach(function (h) {
        var t = String(h || '').trim().toLowerCase();
        if (!t) return;
        if (seen[t]) dup++; seen[t] = 1;
      });
      L.push('  ' + x.sh.getName() + ' · ' + x.head.length + ' คอลัมน์ · หัวซ้ำ ' + dup +
             ' · คอลัมน์ผู้ตรวจ ' + x.meta.all.by.length + ' · เครื่อง ' + x.meta.all.machine.length +
             ' · กะ ' + x.meta.all.shift.length);
      L.push('      ผู้ตรวจอ่านจากหัวตาราง: ' + (x.meta.all.by.map(function (i) {
        return '"' + String(x.head[i]).slice(0, 28) + '"';
      }).join(' · ') || '(ไม่มี)'));
    });

    /* แถวดิบ vs แถวที่ใช้ได้ — คำถามที่รายงานรอบแรกตอบไม่ได้: แถวน้อย เพราะ "ไม่มีคนกรอก"
       หรือเพราะ "ระบบทำแถวหาย" (ตอบแล้วแต่หมวดไม่ถูกจับคู่กับเครื่องในชีต เช็คชีต-เครื่องจักร) */
    L.push('', '── แถวดิบในชีตคำตอบ เทียบกับแถวที่ระบบนำไปใช้ได้ ──');
    checkFormSheets_().forEach(function (x) {
      var vals = x.sh.getDataRange().getValues(); vals.shift();
      var m = x.meta, raw = 0, ok = 0, empty = 0, unmapped = 0, withBy = 0, grp = {};
      var total = vals.length, badTs = 0, first = null, last = null;
      vals.forEach(function (r) {
        var ts = toDate_(checkCell_(r, m, 'ts'));
        if (!ts) { badTs++; return; }
        if (!first || ts < first) first = ts;
        if (!last || ts > last) last = ts;
        var key = dayKey_(ts);
        if (key < from || key > to) return;
        raw++;
        if (String(checkCell_(r, m, 'by')).trim()) withBy++;
        var colMachine = String(checkCell_(r, m, 'machine')).trim();
        var answered = 0, mapped = 0;
        x.head.forEach(function (h, i) {
          var def = checkItemHead_(h);
          if (!def || !checkAnswer_(r[i])) return;
          answered++;
          var name = x.rules.length ? checkMapMachine_(x.rules, def.group) : colMachine;
          if (name) mapped++; else grp[def.group] = (grp[def.group] || 0) + 1;
        });
        if (!answered) empty++; else if (!mapped) unmapped++; else ok++;
      });
      /* ชีตทั้งใบ ไม่จำกัดช่วง — เพื่อแยกว่า 0 แถวในช่วงนี้ = ไม่มีคนกรอกแล้ว หรืออ่านเวลาไม่ออก */
      L.push('  ' + x.sh.getName() + ' [ทั้งชีต ' + total + ' แถว · อ่านเวลาไม่ออก ' + badTs +
             ' · เก่าสุด ' + (first ? dayKey_(first) : '-') + ' · ล่าสุด ' + (last ? dayKey_(last) : '-') + ']');
      L.push('      ช่วงนี้: ดิบ ' + raw + ' · ใช้ได้ ' + ok + ' · ไม่มีข้อไหนตอบเลย ' + empty +
             ' · หมวดไม่ถูกจับคู่เครื่อง ' + unmapped + ' · มีชื่อผู้ตรวจ ' + withBy +
             (x.rules.length ? '' : ' · (ไม่มีกฎจับคู่ในชีต เช็คชีต-เครื่องจักร)'));
      var gk = Object.keys(grp);
      if (gk.length) {
        L.push('      หมวดที่ไม่ถูกจับคู่: ' + gk.slice(0, 6).map(function (k) {
          return k + ' (' + grp[k] + ')';
        }).join(' · '));
      }
    });
  }

  var rows = readCheckRange_(from, to);
  var regMachine = {};
  machines_().forEach(function (m) { regMachine[String(m.name).toLowerCase()] = 1; });
  var known = techAlias_();

  var noWho = 0, badMach = {}, badWho = {}, declared = 0, mismatch = 0;
  var hist = { 'เช้า': [0, 0, 0, 0, 0, 0], 'ดึก': [0, 0, 0, 0, 0, 0] };
  var bySheet = {}, sd = {};

  rows.forEach(function (r) {
    var sh = r.__sheet || '(Daily Check)';
    var bs = bySheet[sh] || (bySheet[sh] = { rows: 0, who: 0 });
    bs.rows++;

    var mach = String(canonical_(r['เครื่องจักร']) || '');
    if (!regMachine[mach.toLowerCase()]) { var mk = mach || '(ว่าง)'; badMach[mk] = (badMach[mk] || 0) + 1; }

    var who = canonTech_(r['ผู้ตรวจ']);
    if (!who) noWho++;
    else {
      bs.who++;
      if (!known[who.toLowerCase()]) badWho[who] = (badWho[who] || 0) + 1;
    }

    var s = shiftInfo_(r.__ts);
    var bi = BUCK.length;
    for (var i = 0; i < BUCK.length; i++) { if (s.since <= BUCK[i]) { bi = i; break; } }
    hist[s.key][bi]++;

    if (r.__shift) {
      declared++;
      if ((String(r.__shift).indexOf('ดึก') > -1) !== (s.key === 'ดึก')) mismatch++;
    }

    if (who) {
      var k = who + '|' + s.day + '|' + s.key;
      var o = sd[k] || (sd[k] = { who: who, n: 0, early: 0 });
      o.n++;
      if (s.since <= target) o.early++;
    }
  });

  L.push('', '── ภาพรวม ──');
  L.push('  แถวเช็ค (แยกเป็นรายเครื่องแล้ว) ' + rows.length);
  L.push('  รู้ว่าใครตรวจ ' + (rows.length - noWho) + ' · ไม่รู้ ' + noWho +
         (rows.length ? ' (' + Math.round(noWho * 100 / rows.length) + '%)' : '') +
         '   ← ถ้าเลขนี้สูง ห้ามเอาไปวัดคน');
  Object.keys(bySheet).forEach(function (sh) {
    L.push('    ' + sh + ': ' + bySheet[sh].rows + ' แถว · รู้ผู้ตรวจ ' + bySheet[sh].who);
  });
  var bm = Object.keys(badMach);
  L.push('  ชื่อเครื่องที่ไม่อยู่ในทะเบียน ' + bm.length + ' ชื่อ' +
         (bm.length ? ': ' + bm.slice(0, 8).map(function (k) { return k + ' (' + badMach[k] + ')'; }).join(' · ') : ''));
  var bw = Object.keys(badWho);
  L.push('  ชื่อผู้ตรวจที่ไม่ตรงกับ Users/ชื่อเดิม ' + bw.length + ' ชื่อ' +
         (bw.length ? ': ' + bw.slice(0, 8).map(function (k) { return k + ' (' + badWho[k] + ')'; }).join(' · ') : ''));
  L.push('  กะที่ช่างเลือกในฟอร์ม vs กะที่คำนวณจากเวลาส่ง: ไม่ตรงกัน ' + mismatch + ' จาก ' + declared + ' แถวที่ระบุกะ');

  L.push('', '── ช่างส่งเช็คหลังเริ่มกะกี่นาที (% ของแถวทั้งหมดในกะนั้น) ──');
  L.push('  กะ     ≤15    ≤30    ≤45    ≤60   ≤120   >120   (แถว)');
  ['เช้า', 'ดึก'].forEach(function (key) {
    var h = hist[key], tot = h.reduce(function (a, b) { return a + b; }, 0);
    L.push('  ' + key + '   ' + h.map(function (n) {
      var p = tot ? Math.round(n * 100 / tot) + '%' : '-';
      return ('      ' + p).slice(-5) + ' ';
    }).join('') + '  (' + tot + ')');
  });

  var per = {};
  Object.keys(sd).forEach(function (k) {
    var o = sd[k], p = per[o.who] || (per[o.who] = { shifts: 0, early: 0, n: 0, nEarly: 0 });
    p.shifts++; if (o.early) p.early++; p.n += o.n; p.nEarly += o.early;
  });
  L.push('', '── รายคน (ยังไม่ใช่ KPI — ไม่มีตัวหาร "ควรเช็คกี่เครื่อง") ──');
  L.push('  ช่าง · กะที่มีเช็ค · กะที่เช็คอย่างน้อย 1 เครื่องทันเป้า ' + target + ' นาที · เครื่องเฉลี่ย/กะ · ทันเป้าเฉลี่ย/กะ');
  Object.keys(per).sort().forEach(function (who) {
    var p = per[who];
    L.push('  ' + who + ' · ' + p.shifts + ' · ' + p.early + ' · ' +
           (p.n / p.shifts).toFixed(1) + ' · ' + (p.nEarly / p.shifts).toFixed(1));
  });

  Logger.log(L.join(String.fromCharCode(10)));
  return L.join(String.fromCharCode(10));
}

/** ค่าเวลาในชีตตั้งค่า (ข้อความหรือเวลา) แสดงเป็น HH:mm ให้คนตรวจสอบได้ว่าระบบอ่านถูกไหม */
function clockStr_(v) {
  var n = clockMin_(v, -1);
  if (n < 0) return '?? (อ่านไม่ออก ใช้ค่ามาตรฐาน)';
  return ('0' + Math.floor(n / 60)).slice(-2) + ':' + ('0' + (n % 60)).slice(-2);
}

/* ═══ เช็คชีตประจำวัน — ไฟล์คำตอบของจริง ═══
   โมดูลนี้เขียนไว้ตอนแรกสำหรับฟอร์มชีตเดียว 5 คอลัมน์
   (ประทับเวลา · เครื่องจักร · ผู้ตรวจ · ผลการตรวจ · หมายเหตุ)

   ของจริงชื่อ "ข้อมูล Daily Check Machine" เป็นคนละไฟล์ และหน้าตาคนละเรื่อง
     · 5 ชีตตามตระกูลเครื่อง — Cut-Slot · Slot Waste · Powder Mill · EXT · UV
     · 19 ถึง 120 คอลัมน์ หนึ่งคอลัมน์ = หนึ่งข้อตรวจ ชื่อหัวเป็น "กลุ่ม [หัวข้อ]"
     · หัวคอลัมน์ซ้ำกันได้ (Cut-Slot ซ้ำ 3 คู่ · EXT ซ้ำ 4 คู่) จึงอ้างด้วย index ไม่ใช่ชื่อ
     · คำตอบมีสองระบบปนกัน "ใช่/ไม่ใช่" กับ "ปกติ/ไม่ปกติ" เพราะฟอร์มถูกแก้กลางคัน
     · ไม่มีคอลัมน์ผู้ตรวจ — ยังไม่เคยถาม จึงไม่มีทางกู้ของเก่า แต่เสียบทีหลังได้ทันที
     · "วันที่ผลิต" ให้คนพิมพ์เอง พังไป 152 แถว (ปี พ.ศ. กลายเป็น 0068/0069)
       จึงใช้ "ประทับเวลา" ที่ Google ใส่ให้เองเป็นวันที่จริง

   แทนที่จะเขียนหน้าใหม่ทั้งหน้า แปลงแถวของจริงให้หน้าตาเหมือนรูปแบบเดิมตรงนี้ที่เดียว
   apiGetDailyCheck / apiCheckScore / หน้าไทม์ไลน์ จึงใช้ต่อได้โดยไม่ต้องแก้

   อ่านอย่างเดียวเหมือนโมดูลพารามิเตอร์ ช่างยังกรอกที่ Google Form เหมือนเดิม */
var CHECK_PROP_ID = 'CHECK_SHEET_ID';

/** ไฟล์คำตอบของฟอร์ม — ไม่ได้ตั้ง property ก็ใช้ชีตในไฟล์ CMMS แบบเดิม */
function checkSS_() {
  var id = prop_(CHECK_PROP_ID);
  return id ? SpreadsheetApp.openById(id) : ss_();
}

var CHECK_META = {
  ts:      ['ประทับเวลา', 'timestamp'],
  /* "เครื่องที่เข้าตรวจสอบ" คือชื่อที่ฟอร์มปั๊มลมใช้ ส่วนฟอร์มสายผลิตใช้ "เครื่องจักร" */
  machine: ['เครื่องจักร', 'เครื่องที่เข้าตรวจสอบ', 'machine'],
  /* ฟอร์มเครื่องจักรรองเรียกคนตรวจว่า "ช่างซ่อมบำรุง" ไม่ใช่ "ผู้ตรวจ" */
  by:      ['ผู้ตรวจ', 'ผู้บันทึก', 'ชื่อผู้ตรวจ', 'ช่างเทคนิค', 'ช่างซ่อมบำรุง', 'อีเมล', 'email', 'ที่อยู่อีเมล'],
  shift:   ['กะทำงาน', 'กะ', 'shift'],
  day:     ['วันที่ผลิต', 'วันที่'],
  photo:   ['เพิ่มรูป', 'รูป', 'หลักฐาน'],
  status:  ['status machine', 'สถานะเครื่องจักร']
};

/** หาคอลัมน์ประจำแถวจากหัวตาราง
    m[k]     = index ตัวแรกที่ชื่อมีคำที่รู้จัก (-1 = ไม่มี) ใช้ตัดสินว่าชีตนี้เป็นฟอร์มเช็คหรือเปล่า
    m.all[k] = index "ทุกตัว" ที่ตรง — ชีตเดียวเก็บฟอร์มสองรุ่นต่อกัน หัวตารางซ้ำกัน
               ("เครื่องจักร" ที่คอลัมน์ D รุ่นเก่า และที่ CB รุ่นใหม่) แถวของรุ่นใหม่ช่องแรกว่างทั้งแถว
               ถ้าอ่านแค่ตัวแรกจะได้เครื่อง/ผู้ตรวจ/กะ เป็นค่าว่าง แล้วแถวนั้นหลุดจาก KPI ของคนโดยไม่มีอะไรฟ้อง
               ค่าของแถวต้องอ่านผ่าน checkCell_ ซึ่งเลือกช่องแรกที่ "มีของ"
    ข้อตรวจทุกข้อมีวงเล็บเหลี่ยมเสมอ ("กลุ่ม [หัวข้อ]") จึงกันไม่ให้ถูกจับเป็นคอลัมน์ประจำแถว */
function checkMeta_(head) {
  var m = { all: {} };
  var low = head.map(function (h) { return String(h || '').trim().toLowerCase(); });
  Object.keys(CHECK_META).forEach(function (k) {
    m[k] = -1;
    m.all[k] = [];
    for (var i = 0; i < low.length; i++) {
      if (low[i].indexOf('[') > -1) continue;
      /* "สถานะเครื่องจักรอุปกรณ์" มีคำว่า "เครื่องจักร" อยู่ข้างใน ฟอร์มที่ไม่มีคอลัมน์
         ชื่อเครื่องจริงจึงเคยไปคว้าคอลัมน์สถานะมาเป็นชื่อเครื่อง แล้วหน้าจอขึ้นว่า
         เครื่องชื่อ "ปกติ" กับ "ผิดปกติ" — ไม่มีอะไรฟ้องเพราะมันก็อ่านได้ปกติทุกอย่าง */
      if (k === 'machine' && low[i].indexOf('สถานะ') > -1) continue;
      for (var j = 0; j < CHECK_META[k].length; j++) {
        if (low[i].indexOf(CHECK_META[k][j].toLowerCase()) > -1) {
          m.all[k].push(i);
          if (m[k] < 0) m[k] = i;
          break;
        }
      }
    }
  });
  return m;
}

/** ค่าของแถวสำหรับคอลัมน์ประจำแถว k — ช่องแรกที่ไม่ว่างในบรรดาคอลัมน์ชื่อซ้ำทั้งหมด ไม่มี = '' */
function checkCell_(row, m, k) {
  var cols = (m.all && m.all[k]) || (m[k] > -1 ? [m[k]] : []);
  for (var i = 0; i < cols.length; i++) {
    var v = row[cols[i]];
    if (v !== '' && v != null && String(v).trim() !== '') return v;
  }
  return '';
}

/** "กลุ่ม [หัวข้อ]" -> {group, label} · ไม่มีวงเล็บ = ไม่ใช่ข้อตรวจ */
function checkItemHead_(h) {
  var t = String(h || '').trim();
  var i = t.indexOf('[');
  if (i < 0 || t.charAt(t.length - 1) !== ']') return null;
  return { group: t.slice(0, i).trim() || 'ทั่วไป', label: t.slice(i + 1, -1).trim() };
}

/* "ใช่" กับ "ปกติ" คือผ่าน · "ไม่ใช่" กับ "ไม่ปกติ" คือไม่ผ่าน
   เช็ค "ไม่" ก่อนเสมอ เพราะ "ไม่ปกติ" มีคำว่า "ปกติ" อยู่ข้างใน
   ช่องว่าง = ข้อนั้นไม่ได้อยู่ในแบบฟอร์มของเครื่องนี้ ไม่ใช่ "ไม่ได้ตรวจ" */
function checkAnswer_(v) {
  var t = String(v == null ? '' : v).trim();
  if (!t) return '';
  if (t.indexOf('ไม่ปกติ') > -1 || t.indexOf('ไม่ใช่') > -1) return 'bad';
  if (t.indexOf('ปกติ') > -1 || t.indexOf('ใช่') > -1) return 'ok';
  return 'note';                       // ตัวเลข/ข้อความ เช่น น้ำหนักสีของ UV
}

/* ชีตคำตอบใบไหนเป็นเครื่องอะไร — คืน { 'ชื่อชีต': [{group, machine}] }
   แถวที่ยังไม่ได้ใส่ชื่อเครื่องถูกข้าม ตั้งค่าไม่ครบจึงเท่ากับยังไม่ได้ตั้ง
   ไม่ใช่กลายเป็นเครื่องชื่อว่างที่ไปโผล่ในรายงาน */
function checkMachineMap_() {
  var out = {};
  try {
    readSheet_(SHEET_CHECKMAP).forEach(function (r) {
      var sheet = String(r['ชีตคำตอบ'] || '').trim();
      var machine = String(r['ชื่อเครื่องในทะเบียน'] || '').trim();
      if (!sheet || !machine) return;
      var group = String(r['หัวข้อหมวด (เว้นว่าง = ทั้งชีต)'] || '').trim();
      (out[sheet] || (out[sheet] = [])).push({ group: group, machine: machine });
    });
  } catch (e) {
    /* ยังไม่ได้รัน setup = ยังไม่มีชีตนี้ ให้ทำงานแบบเดิมต่อไป ไม่ใช่ล้มทั้งหน้า */
  }
  return out;
}

/** หมวดนี้เป็นของเครื่องไหน — หมวดที่ระบุไว้ชนะกฎทั้งชีตเสมอ */
function checkMapMachine_(rules, group) {
  var g = String(group || '').toLowerCase();
  var wide = '';
  for (var i = 0; i < rules.length; i++) {
    if (!rules[i].group) { if (!wide) wide = rules[i].machine; continue; }
    if (g.indexOf(rules[i].group.toLowerCase()) > -1) return rules[i].machine;
  }
  return wide;
}

/** ชีตคำตอบทุกใบ — ต้องมีทั้งคอลัมน์เครื่องจักรและเวลา ไม่งั้นไม่ใช่ชีตคำตอบ */
function checkFormSheets_() {
  var out = [], map = checkMachineMap_();
  checkSS_().getSheets().forEach(function (sh) {
    if (sh.getLastRow() < 2 || sh.getLastColumn() < 3) return;
    var head = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0];
    var m = checkMeta_(head);
    /* ห้องอินเวอร์เตอร์ไม่มีคอลัมน์ชื่อเครื่องเลยสักคอลัมน์ ทั้งใบคืออุปกรณ์ตัวเดียว
       ชีตแบบนี้ผ่านได้ถ้ามีกฎในชีตตั้งค่า — กฎนั่นแหละคือชื่อเครื่องของมัน */
    var rules = map[sh.getName()] || [];
    if (m.ts > -1 && (m.machine > -1 || rules.length)) {
      out.push({ sh: sh, head: head, meta: m, rules: rules });
    }
  });
  return out;
}

/** อ่านไฟล์จริงทั้ง 5 ชีตแล้วแปลงเป็นรูปแบบเดิม — กรองด้วยวันของ "ประทับเวลา" */
function checkFormRows_(fromKey, toKey) {
  var out = [];
  checkFormSheets_().forEach(function (x) {
    var vals = x.sh.getDataRange().getValues();
    vals.shift();
    var m = x.meta, head = x.head;

    vals.forEach(function (r, idx) {
      var ts = toDate_(checkCell_(r, m, 'ts'));
      if (!ts) return;
      var key = dayKey_(ts);
      if (key < fromKey || key > toKey) return;

      /* ฟอร์มปั๊มลมกรอกใบเดียวครอบสามตัว ข้อตรวจของแต่ละตัวอยู่คนละหมวด
         จึงแยกข้อออกเป็นกองตามเครื่องก่อน แล้วค่อยสร้างรายการละหนึ่งเครื่อง
         ไม่มีกฎในชีตตั้งค่า = ทุกข้อไปกองเดียว ซึ่งคือพฤติกรรมเดิมทุกประการ */
      var byMachine = {}, order = [];
      var colMachine = String(checkCell_(r, m, 'machine')).trim();
      head.forEach(function (h, i) {
        var def = checkItemHead_(h);
        if (!def) return;
        var a = checkAnswer_(r[i]);
        if (!a) return;                 // ข้อที่ไม่ใช่ของเครื่องนี้
        var name = x.rules.length ? checkMapMachine_(x.rules, def.group) : colMachine;
        /* หมวดที่ยังไม่ได้จับคู่กับเครื่องไหนเลย ทิ้งไว้ก่อน ดีกว่าเอาไปรวมกับเครื่องอื่น
           แล้วคะแนนของเครื่องนั้นเพี้ยนโดยไม่มีใครรู้ว่าของใครปนเข้ามา */
        if (x.rules.length && !name) return;
        if (!byMachine[name]) { byMachine[name] = { items: [], bad: 0, done: 0 }; order.push(name); }
        var g = byMachine[name];
        g.done++;
        if (a === 'bad') g.bad++;
        g.items.push({ group: def.group, label: def.label, value: String(r[i]).trim(), state: a });
      });

      var status = String(checkCell_(r, m, 'status')).trim();
      order.forEach(function (name) {
        var g = byMachine[name];
        /* ช่างกรอกเฉพาะปั๊มที่เข้าตรวจจริง ตัวที่ไม่ได้แตะเลยต้องไม่โผล่เป็น
           "ตรวจแล้ว 0 ข้อ" ซึ่งจะไปนับเป็นใบตรวจของวันนั้นทั้งที่ไม่มีใครไปดู */
        if (!g.done) return;
        out.push({
          'ประทับเวลา': ts,
          'เครื่องจักร': name,
          /* ยังไม่มีคอลัมน์ผู้ตรวจในฟอร์ม — ปล่อยว่างไว้ ไม่เดา
             วันที่ฟอร์มเพิ่มคำถามนี้ โค้ดตรงนี้รับได้ทันทีโดยไม่ต้องแก้ */
          'ผู้ตรวจ': String(checkCell_(r, m, 'by')).trim(),
          'ผลการตรวจ': g.bad ? 'ผิดปกติ' : (status || 'ปกติ'),
          'หมายเหตุ': status,
          __ts: ts, __sheet: x.sh.getName(), __row: idx + 2,
          __bad: g.bad, __done: g.done, __items: g.items,
          __shift: String(checkCell_(r, m, 'shift')).trim(),
          __photo: String(checkCell_(r, m, 'photo')).trim()
        });
      });
    });
  });

  out.sort(function (a, b) { return a.__ts - b.__ts; });
  return out;
}

/**
 * อ่านเฉพาะแถวท้าย ๆ ของชีต Daily Check
 * Form เขียนต่อท้ายตามเวลาอยู่แล้ว จึงไล่จากล่างขึ้นบนแล้วหยุดเมื่อเจอวันเก่ากว่าเป้าหมาย
 * ปีนึงมี 35 เครื่อง × 365 วัน ≈ 12,000 แถว ถ้าอ่านทั้งชีตทุกครั้งจะช้าขึ้นเรื่อย ๆ
 */
function readCheckRowsFor_(target) { return readCheckRange_(target, target); }

/** เหมือนกัน แต่รับช่วงวัน — ไทม์ไลน์ต้องย้อนหลายวัน ไม่ใช่วันเดียว
    ยังไล่จากล่างขึ้นบนและหยุดเมื่อพ้นช่วงเหมือนเดิม จึงไม่ได้อ่านทั้งชีตอยู่ดี */
function readCheckRange_(fromKey, toKey) {
  /* ตั้ง CHECK_SHEET_ID เมื่อไร = ใช้ไฟล์คำตอบของจริง ไม่ได้ตั้งก็ใช้ชีตเดิมในไฟล์ CMMS
     แยกสองทางแทนที่จะบังคับให้ไฟล์เก่าย้ายมา เพราะชีตเดิมยังมีคนใช้อยู่ */
  if (prop_(CHECK_PROP_ID)) {
    try { return checkFormRows_(fromKey, toKey); } catch (e) { return []; }
  }
  var sh;
  try { sh = sheet_(SHEET_CHECK); } catch (e) { return []; }
  var lastRow = sh.getLastRow();
  if (lastRow < 2) return [];

  var lastCol = sh.getLastColumn();
  var head = sh.getRange(1, 1, 1, lastCol).getValues()[0];
  var CHUNK = 500;
  var out = [];
  var cursor = lastRow;

  while (cursor >= 2) {
    var startRow = Math.max(2, cursor - CHUNK + 1);
    var block = sh.getRange(startRow, 1, cursor - startRow + 1, lastCol).getValues();
    var reachedOlder = false;

    for (var i = block.length - 1; i >= 0; i--) {
      var o = {};
      head.forEach(function (h, j) { if (h) o[h] = block[i][j]; });

      // คอลัมน์แรกของ Google Form คือเวลาที่ส่ง ไม่ว่าจะชื่อ Timestamp หรือ ประทับเวลา
      var ts = toDate_(o['ประทับเวลา'] || o['Timestamp'] || block[i][0]);
      if (!ts) continue;
      var key = dayKey_(ts);
      if (key >= fromKey && key <= toKey) { o.__ts = ts; out.push(o); }
      else if (key < fromKey) { reachedOlder = true; break; }
    }
    if (reachedOlder) break;
    cursor = startRow - 1;
  }
  return out;
}

/**
 * @param {string} dateStr วันที่รูปแบบ yyyy-MM-dd (เว้นว่าง = วันนี้)
 */
/* ═══ เช็คชีตประจำวันรายคน — ใช้วัดผลงาน "ช่างเทคนิคควบคุมเครื่องจักร" ═══
   ตำแหน่งนี้ไม่ได้ซ่อมเครื่อง จึงวัดด้วยใบแจ้งซ่อมไม่ได้เลย งานจริงของเขาคือ
   เดินตรวจเครื่องทุกวันและจับความผิดปกติให้ได้ก่อนเครื่องพัง

   ของพวกนี้มีอยู่ในชีต "Daily Check" อยู่แล้ว (ฟอร์มเขียนเข้ามาเอง) แค่ยังไม่มีใครสรุป
   ใช้ readCheckRange_ ตัวเดิมที่หน้าไทม์ไลน์ใช้อยู่ ไม่ต้องอ่านชีตใหม่

   คืน "จำนวนครั้ง" ไม่ใช่เปอร์เซ็นต์ เพราะตัวหาร (ควรตรวจกี่ครั้ง) ขึ้นกับตารางเวรที่ระบบไม่มี
   ฝั่งหน้าเว็บจะเอาไปเทียบกับ จำนวนเครื่อง × จำนวนวัน เองเป็นค่าประมาณ และบอกไว้ว่าเป็นค่าประมาณ */
function apiCheckScore(token, fromKey, toKey) {
  requireAuth_(token, 'LEAD', true);
  var colBy     = String(cfg_('คอลัมน์ผู้ตรวจ', 'ผู้ตรวจ'));
  var colResult = String(cfg_('คอลัมน์ผลการตรวจ', 'ผลการตรวจ'));
  var colMach   = String(cfg_('คอลัมน์เครื่องจักร', 'เครื่องจักร'));
  var badWord   = String(cfg_('คำว่าผิดปกติ', 'ผิดปกติ'));

  var by = {}, days = {}, machines = {}, total = 0, unattributed = 0;
  readCheckRange_(fromKey, toKey).forEach(function (r) {
    total++;
    var who = canonTech_(r[colBy]);                 // ชื่อผู้ตรวจต้องผ่านตารางชื่อเดิมเหมือนช่องอื่น
    /* แถวที่ไม่รู้ว่าใครตรวจ ต้องไม่ถูกทิ้งเงียบ ๆ — ตัวเลขรายคนจะต่ำกว่าความจริงโดยไม่มีใครรู้ว่าทำไม
       คืนจำนวนที่ตกหล่นไปด้วยทุกครั้ง หน้าจอแสดงเคียงตัวเลข */
    if (!who) { unattributed++; return; }
    var rec = by[who] || (by[who] = { name: who, checks: 0, abnormal: 0, machines: {}, days: {} });
    rec.checks++;
    if (badWord && String(r[colResult] || '').indexOf(badWord) > -1) rec.abnormal++;
    var m = canonical_(r[colMach]); if (m) { rec.machines[m] = 1; machines[m] = 1; }
    var d = dayKey_(r.__ts);       if (d) { rec.days[d] = 1; days[d] = 1; }
  });

  return {
    from: fromKey, to: toKey,
    rows: total, unattributed: unattributed,
    machines: Object.keys(machines).length,
    days: Object.keys(days).length,
    people: Object.keys(by).map(function (n) {
      var r = by[n];
      return { name: r.name, checks: r.checks, abnormal: r.abnormal,
               machines: Object.keys(r.machines).length, days: Object.keys(r.days).length };
    })
  };
}

/* ═══ รายละเอียดการตรวจของเครื่องเดียว ═══
   การ์ดบอกได้แค่ "ตรวจแล้ว/ยังไม่ตรวจ/เจอผิดปกติ" ซึ่งไม่พอจะทำอะไรต่อ
   คนที่เห็นว่าเครื่องผิดปกติต้องรู้ว่า "ข้อไหน" ถึงจะตัดสินใจได้ว่าเปิดใบแจ้งซ่อมไหม */
function apiCheckDetail(token, machine, dateStr) {
  requireAuth_(token, undefined, true);
  var target = /^\d{4}-\d{2}-\d{2}$/.test(String(dateStr || '')) ? dateStr : dayKey_(new Date());
  var want = canonical_(machine);

  var rows = readCheckRange_(target, target).filter(function (r) {
    return canonical_(r['เครื่องจักร']) === want;
  });
  if (!rows.length) {
    return { machine: want, date: target, found: false, groups: [], bad: [] };
  }

  // รอบล่าสุดของวันนั้น — ตรวจซ้ำรอบบ่ายต้องทับรอบเช้า
  var r = rows[rows.length - 1];
  var items = r.__items || [];

  var order = [], byGroup = {};
  items.forEach(function (it) {
    if (!byGroup[it.group]) { byGroup[it.group] = { group: it.group, items: [] }; order.push(byGroup[it.group]); }
    byGroup[it.group].items.push({ label: it.label, value: it.value, state: it.state });
  });

  return {
    machine: want, raw: r['เครื่องจักร'], date: target, found: true,
    at: r.__ts ? r.__ts.toISOString() : '',
    by: r['ผู้ตรวจ'] || '', shift: r.__shift || '', status: r['หมายเหตุ'] || '',
    photo: r.__photo || '',
    sheet: r.__sheet || '', row: r.__row || 0,
    total: items.length, done: r.__done || 0, badCount: r.__bad || 0,
    groups: order,
    bad: items.filter(function (x) { return x.state === 'bad'; })
              .map(function (x) { return x.group + ' — ' + x.label; }),
    /* กี่รอบในวันเดียวกัน — เครื่องที่ตรวจสองกะต้องไม่ดูเหมือนตรวจรอบเดียว */
    rounds: rows.length
  };
}

/** เปิดใบแจ้งซ่อมจากข้อที่ไม่ผ่าน — คนกดเอง ไม่ใช่ระบบเปิดให้อัตโนมัติ
    "ไฟสถานะไม่ติด" บางครั้งคือหลอดขาดที่เปลี่ยนเองจบ ไม่ใช่งานซ่อม
    ใบที่เปิดทิ้งไว้เองทำให้สถิติงานเสียเพี้ยน และไม่มีใครกล้าปิด */
function apiCheckMakeTicket(token, machine, dateStr, payload) {
  var user = requireAuth_(token);
  payload = payload || {};
  var d = apiCheckDetail(token, machine, dateStr);
  if (!d.found) throw new Error('ยังไม่มีผลการตรวจของเครื่องนี้ในวันที่เลือก');
  if (!d.bad.length) throw new Error('การตรวจรอบล่าสุดของเครื่องนี้ไม่มีข้อที่ไม่ผ่าน');

  var name = assertKnownMachine_(d.machine);
  var lines = d.bad.map(function (x, i) { return (i + 1) + '. ' + x; }).join('\n');

  var res = apiCreateTicket({
    department: 'ฝ่ายซ่อมบำรุง',
    reporter: user.name,
    work_type: 'เครื่องจักร',
    machine_name: name,
    machine_down: MACHINE_DOWN_NO,    // เจอตอนเช็คชีตประจำวัน เครื่องเดินระหว่างผลิต
    description: 'พบจากเช็คชีตประจำวัน ' + thDate_(d.date) +
      (d.by ? ' โดย ' + d.by : '') + ' — ไม่ผ่าน ' + d.bad.length + ' ข้อ\n' + lines,
    cause: String(payload.cause || ''),
    action_needed: String(payload.action_needed || 'ต้องการเรียกช่างซ่อมบำรุง'),
    priority: PRIORITIES.filter(function (x) { return x.key === payload.priority; }).length
      ? payload.priority : PRIORITY_DEFAULT,
    source: 'เช็คชีตประจำวัน'
  });

  /* ISO: ต้องตามจากใบแจ้งซ่อมกลับไปหาแถวต้นทางได้ จึงเก็บชื่อชีตกับเลขแถวไว้ด้วย */
  writeAudit_('เปิดใบแจ้งซ่อมจากเช็คชีต',
    name + ' ' + d.date + ' (' + d.sheet + ' แถว ' + d.row + ') -> ' + res.ticket_id,
    [], user.name);
  return { ok: true, ticket_id: res.ticket_id };
}

/* หน้านี้อยู่ในรายการที่ต้องล็อกอิน แต่ API กลับไม่ขอ token
   ใครมีลิงก์ /exec ก็ดึงผลตรวจทั้งโรงงานได้ รวมถึงข้อที่ไม่ผ่านและชื่อคนตรวจ */
var CACHE_KEY_CHKFORM = 'chkform_v1';

/** ชื่อเครื่อง (ตัวเล็ก) -> ลิงก์กรอกฟอร์มของตระกูลนั้น

    ฟอร์มเช็คชีตมี 5 ใบแบ่งตามตระกูลเครื่อง ช่างที่เปิดการ์ด "Cut-Slot 2"
    ต้องไปโผล่ใบของ Cut-Slot ไม่ใช่ลิงก์กลาง ๆ ใบเดียวแล้วให้เดาเองว่าใบไหน

    เปิดฟอร์ม 5 ใบทุกครั้งที่โหลดหน้าแพงเกินไป จึงเก็บแคชไว้ 6 ชม.
    เปิดไม่ได้ (ไม่มีสิทธิ์แก้ฟอร์ม) ก็คืนค่าว่าง แล้วหน้าจอถอยไปใช้ลิงก์กลางจากชีตตั้งค่า */
var checkFormUrlCache_ = null;
function checkFormUrls_() {
  if (checkFormUrlCache_) return checkFormUrlCache_;
  /* แคชล่มไม่ใช่เหตุให้หน้าเช็คชีตตายทั้งหน้า อย่างมากก็แค่ช้าลง */
  var cache = null;
  try { cache = CacheService.getScriptCache(); } catch (e) {}
  if (cache) {
    var hit = cache.get(CACHE_KEY_CHKFORM);
    if (hit) { try { return (checkFormUrlCache_ = JSON.parse(hit)); } catch (e) {} }
  }

  var out = {};
  try {
    checkFormSheets_().forEach(function (x) {
      var n = x.sh.getLastRow() - 1;
      if (n < 1) return;
      var url;
      try { url = FormApp.openByUrl(x.sh.getFormUrl()).getPublishedUrl(); }
      catch (e) { return; }
      x.sh.getRange(2, x.meta.machine + 1, n, 1).getValues().forEach(function (r) {
        var v = canonical_(r[0]);
        if (v) out[v.toLowerCase()] = url;
      });
    });
  } catch (e) { return {}; }

  if (cache) { try { cache.put(CACHE_KEY_CHKFORM, JSON.stringify(out), CACHE_SEC_FORM); } catch (e) {} }
  return (checkFormUrlCache_ = out);
}

function apiGetDailyCheck(token, dateStr) {
  requireAuth_(token, undefined, true);
  var target = /^\d{4}-\d{2}-\d{2}$/.test(String(dateStr || '')) ? dateStr : dayKey_(new Date());
  var colMachine = String(cfg_('คอลัมน์เครื่องจักร', 'เครื่องจักร'));
  var colBy      = String(cfg_('คอลัมน์ผู้ตรวจ', 'ผู้ตรวจ'));
  var colResult  = String(cfg_('คอลัมน์ผลการตรวจ', 'ผลการตรวจ'));
  var badWord    = String(cfg_('คำว่าผิดปกติ', 'ผิดปกติ'));

  var done = {};
  readCheckRowsFor_(target).forEach(function (r) {
    var name = canonical_(r[colMachine]);
    if (!name) return;
    var result = String(r[colResult] || '');
    var prev = done[name];
    if (prev && new Date(prev.at) > r.__ts) return;     // เก็บผลล่าสุดของวันนั้น
    done[name] = {
      at: r.__ts.toISOString(),
      by: String(r[colBy] || ''),
      result: result,
      /* จำนวนข้อที่ไม่ผ่าน — ไฟล์เก่าไม่มีรายข้อ จึงเป็น 0 แล้วการ์ดถอยไปใช้ข้อความแทน */
      badCount: Number(r.__bad || 0),
      done: Number(r.__done || 0),
      shift: String(r.__shift || ''),
      abnormal: !!(badWord && result.indexOf(badWord) > -1)
    };
  });

  var urls = checkFormUrls_(), links = machineLinks_();
  var list = machines_().map(function (m) {
    var d = done[m.name];
    return {
      name: m.name, code: m.code, group: m.group, location: m.location,
      formUrl: ((links[String(m.name).toLowerCase()] || {}).check) || urls[String(m.name).toLowerCase()] || '',   // ลิงก์ที่ตั้งรายเครื่องมาก่อน · ไม่มีค่อยใช้ฟอร์มที่ผูกกับชีตคำตอบ
      checked: !!d, at: d ? d.at : '', by: d ? d.by : '',
      result: d ? d.result : '', abnormal: d ? d.abnormal : false,
      badCount: d ? d.badCount : 0, done: d ? d.done : 0, shift: d ? d.shift : ''
    };
  });

  return {
    date: target,
    formUrl: String(cfg_('ลิงก์ฟอร์มเช็คชีต', '')),
    /* ฟอร์มยังไม่ได้ถามว่าใครเป็นคนตรวจ — ต้องบอกไว้ ไม่ใช่โชว์ช่องว่างเปล่า ๆ
       แล้วปล่อยให้คนเข้าใจว่าช่างลืมกรอก */
    /* ดูเฉพาะเครื่องที่ตรวจแล้ว — วันที่ยังไม่มีใครตรวจ every() ของลิสต์ว่างเป็นจริงเสมอ จึงเตือนทั้งที่ฟอร์มมีช่องผู้ตรวจ */
    noWho: list.some(function (x) { return x.checked; }) && list.every(function (x) { return !x.checked || !x.by; }),
    external: !!prop_(CHECK_PROP_ID),
    machines: list,
    total: list.length,
    checked: list.filter(function (x) { return x.checked; }).length,
    abnormal: list.filter(function (x) { return x.abnormal; }).length
  };
}
function repairSeq_(rows, t) {
  if (!t.machine_name) return '';
  var n = 0;
  for (var i = 0; i < rows.length; i++) {
    if (rows[i].machine_name !== t.machine_name) continue;
    if (String(rows[i].created_at) <= String(t.created_at)) n++;
  }
  return n || '';
}

function fmDate_(v) {
  var d = toDate_(v);
  if (!d) return '';
  return Utilities.formatDate(d, Session.getScriptTimeZone(), 'd / M / ') + (d.getFullYear() + 543);
}

/** ปี พ.ศ. สองหลัก สำหรับช่องแคบ ๆ ในตารางระยะเวลาซ่อม */
function fmDateS_(v) {
  var d = toDate_(v);
  if (!d) return '';
  return Utilities.formatDate(d, Session.getScriptTimeZone(), 'd/M/') + String(d.getFullYear() + 543).slice(-2);
}

function fmTime_(v) {
  var d = toDate_(v);
  return d ? Utilities.formatDate(d, Session.getScriptTimeZone(), 'HH : mm') : '';
}

/** ตัดข้อความยาวลงบรรทัดประ ให้เต็มจำนวนบรรทัดที่ฟอร์มมี ไม่งั้นกรอบจะยุบ */
function fmLines_(text, perLine, total, prefix) {
  var words = String(text || '').replace(/\s+/g, ' ').trim();
  var out = [];
  if (prefix) words = prefix + words;
  while (words.length > perLine) {
    var cut = words.lastIndexOf(' ', perLine);
    if (cut < perLine * 0.5) cut = perLine;        // ภาษาไทยไม่มีเว้นวรรค ตัดตรง ๆ
    out.push(words.slice(0, cut));
    words = words.slice(cut).trim();
  }
  if (words) out.push(words);
  out = out.slice(0, total);
  while (out.length < total) out.push('&nbsp;');
  return out.map(function (l) { return '<div class="dt">' + l + '</div>'; }).join('');
}

function cbox_(on) {
  return '<span class="cb">' + (on ? '&#10004;' : '&nbsp;') + '</span>';
}

/* โลโก้บริษัทบนหัวฟอร์ม FM-MT-04 — ฝังเป็น data URI ไม่ใช่ลิงก์
   ตัวแปลง HTML เป็น PDF ของ Apps Script ดึงรูปจาก URL ภายนอกไม่ได้ทุกครั้ง
   ได้ฟอร์มที่โลโก้หายเป็นช่วง ๆ ซึ่งเอาไปให้ผู้ตรวจไม่ได้
   เปลี่ยนโลโก้ = แปลงไฟล์เป็น base64 แล้วทับบรรทัดล่าง (ต้นฉบับอยู่ assets/logo.jpg) */
/* ใส่โลโก้ของบริษัทคุณตรงนี้ — แปลงไฟล์รูปเป็น base64 แล้ววางทับทั้งบรรทัด
   เช่น  var FORM_LOGO = 'data:image/png;base64,iVBORw0KGgo...';
   ค่าตั้งต้นเป็นรูปโปร่งใส 1x1 จุด ฟอร์มจึงออกได้ตามปกติแม้ยังไม่ได้ใส่โลโก้
   (ของเดิมในเทมเพลตลบบรรทัดนี้ทิ้งไปเลย ฟอร์ม FM-MT-04 เลยพังด้วย
    FORM_LOGO is not defined ทุกครั้งที่กดออกเอกสาร) */
var FORM_LOGO = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';

/* รหัสแบบฟอร์มที่พิมพ์ไว้มุมล่างของ FM-MT-04 — ผู้ตรวจ ISO ตามจากบรรทัดนี้กลับไปหาต้นฉบับ
   FM-MT-05/06 ฝังสตริงนี้ไว้กลางก้อน HTML ของตัวเอง ที่นี่แยกเป็นค่าคงที่เพราะเลขแก้ไข
   ขยับทุกครั้งที่ฟอร์มถูกทบทวน จะได้แก้ที่เดียวไม่ต้องไล่หาในสตริงยาว ๆ */
var FORM_CODE = 'FM-MT-04/Rev.02, Effective date : 15 Aug 2024';

/* กล่อง "อุปกรณ์และอะไหล่" บน FM-MT-04 เคยพิมพ์เลข 1-10 เปล่าไว้ให้เขียนมือทุกใบ
   ใบไหนบันทึกรหัสไว้แล้วก็พิมพ์ลงไปเลย บรรทัดที่เหลือยังว่างให้เขียนเพิ่มได้เหมือนเดิม
   ใบเก่าที่ข้อความไม่ตรงรูปแบบต้องยังออกเอกสารได้ — ฟอร์มพังเพราะข้อมูลเก่าคือกับดัก */
function fmParts_(text) {
  var lines;
  try {
    lines = parseParts_(text).map(function (p) { return p.code + ' x ' + p.qty; });
  } catch (e) {
    /* เดิม catch แล้วตั้ง items = [] — บรรทัดเสียบรรทัดเดียวทำให้กล่องว่างทั้งกล่อง
       รวมบรรทัดที่ดีด้วย ซึ่งตรงข้ามกับเจตนาที่เขียนไว้ว่า "ใบเก่าต้องยังออกเอกสารได้"
       พิมพ์ข้อความดิบไปเลยดีกว่า คนอ่านฟอร์มยังเห็นว่าเปลี่ยนอะไรไป */
    lines = String(text == null ? '' : text).split(/[\r\n]+/)
      .map(function (s) { return s.trim(); })
      .filter(function (s) { return !!s; });
  }
  var out = '';
  for (var i = 0; i < 10; i++) {
    out += '<div class="dt">' + (i + 1) + '. ' + (lines[i] ? esc_(lines[i]) : '') + '</div>';
  }
  /* เกินสิบรายการต้องบอก ไม่ใช่ตัดทิ้งเงียบ ๆ — ฟอร์มที่ส่งให้ผู้ตรวจ ISO
     ต้องไม่ขัดกับข้อมูลในชีตและในไฟล์ Excel */
  if (lines.length > 10) {
    out += '<div class="dt" style="font-weight:bold">และอีก ' + (lines.length - 10) +
           ' รายการ — ดูในระบบ</div>';
  }
  return out;
}

function apiTicketPdf(token, ticketId) {
  var actor = requireAuth_(token);

  var rows = rowsToObjects_();
  var t = null;
  for (var i = 0; i < rows.length; i++) if (rows[i].ticket_id === ticketId) t = rows[i];
  if (!t) throw new Error('ไม่พบใบแจ้งซ่อม ' + ticketId);

  /* ดึงรหัสเครื่องและอาคารจากทะเบียน — ฟอร์มมีช่องนี้แต่ใบแจ้งซ่อมไม่ได้เก็บไว้ */
  var info = null;
  machines_().forEach(function (m) { if (m.name === t.machine_name) info = m; });

  var wt = String(t.work_type || '');
  var isBuild   = wt === 'งานสร้างใหม่';
  var isMachine = wt.indexOf('เครื่องจักร') > -1;
  var isEquip   = wt.indexOf('อุปกรณ์') > -1;
  var isRepair  = !isBuild;                       // ทุกอย่างที่ไม่ใช่งานสร้างใหม่ = งานซ่อม
  var other     = (!isBuild && !isMachine && !isEquip) ? wt : '';

  var vs = String(t.verification_status || '');
  var passed   = vs && vs.indexOf('ส่งกลับ') === -1;
  var rejected = vs.indexOf('ส่งกลับ') > -1;

  var mins = Number(t.repair_minutes) || 0;
  var days = mins ? Math.floor(mins / 1440) : '';
  var hrs  = mins ? Math.round((mins % 1440) / 60 * 100) / 100 : '';

  /* เคยเป็น [,และ/] ซึ่งเป็น character class — มันแยกทีละตัวอักษร ชื่อที่มี แ ล หรือ ะ
     จึงถูกหั่นกลางคำ "ช่างชล" ออกมาเป็น "ช่างช" บนฟอร์ม FM-MT-04 ที่ส่งให้ผู้ตรวจ */
  var techs = String(t.technician || '').split(/\s*(?:,|\/|และ)\s*/)
                .map(function (x) { return x.trim(); }).filter(String);
  var tech = function (n) { return techs[n] ? esc_(techs[n]) : ''; };

  /* ใบเก่ากรอกอาการไว้ในช่องสาเหตุ ต้องตกกลับเหมือนหน้าเว็บ ไม่งั้นช่องนี้ว่าง */
  var symptom = t.description || t.cause;
  var rootCause = (t.description && t.cause) ? t.cause : '';

  var remark = [];
  if (t.pr_no) remark.push('เลขที่ PR (ERP): ' + t.pr_no);
  if (Number(t.cost)) remark.push('ค่าใช้จ่ายรวม ' + Number(t.cost).toLocaleString('th-TH') + ' บาท');
  if (t.rejection_note) remark.push('ส่งกลับแก้ไขครั้งที่ ' + (Number(t.reject_count) || 1) + ': ' + t.rejection_note);
  if (t.source && t.source !== 'แจ้งซ่อม') remark.push('ที่มา: ' + t.source);
  if (t.image_url) remark.push('รูปประกอบ: ' + t.image_url);

  var html =
  '<meta charset="utf-8"><style>' +
  '@page{size:A4 portrait;margin:8mm}' +
  /* อย่าเปลี่ยนลำดับฟอนต์ชุดนี้ — TH SarabunPSK บางเครื่องเรนเดอร์เลขเป็นเลขไทย ๑๒๓
     ซึ่งฝ่ายบัญชีอ่านแล้วสับสน ชุดนี้ให้เลขอารบิกแน่นอน */
  'body{font-family:"Sarabun","TH Sarabun New","Noto Sans Thai",sans-serif;color:#000;margin:0}' +
  'table{border-collapse:collapse;width:100%;table-layout:fixed}' +
  'td{border:1px solid #000;padding:3px 5px;vertical-align:top;word-wrap:break-word;' +
     'font-size:11px;line-height:1.35}' +
  '.l{text-align:center;font-size:9px;line-height:1.25}' +
  '.ll{font-size:9px;line-height:1.25}' +
  '.c{text-align:center}' +
  '.v{height:17px;text-align:center;font-size:11.5px}' +
  '.g{background:#d9d9d9;font-weight:700;text-align:center;font-size:10px}' +
  '.n{border:none}.nt{border-top:none}.nb{border-bottom:none}' +
  '.cb{display:inline-block;width:11px;height:11px;border:1px solid #000;text-align:center;' +
      'line-height:11px;font-size:10px;vertical-align:-1px}' +
  '.dt{border-bottom:1px dotted #666;min-height:17px;font-size:11.5px;line-height:1.5}' +
  '.tg{border:1px solid #000;padding:1px 10px;font-size:9.5px;display:inline-block}' +
  '.sg{height:26px;text-align:center;font-size:11.5px}' +
  '</style>' +

  '<table><colgroup><col span="43" style="width:2.3255%"></colgroup>' +

  '<tr><td colspan="9" style="padding:5px 6px;vertical-align:middle">' +
  '<img src="' + FORM_LOGO + '" style="height:30px"></td>' +
  '<td colspan="34" style="text-align:center;vertical-align:middle;font-size:21px;font-weight:700">' +
  'ใบแจ้งซ่อม</td></tr>' +

  '<tr><td colspan="14" class="l">หมายเลขใบแจ้งซ่อม</td><td colspan="11" class="l">ซ่อมครั้งที่</td>' +
  '<td colspan="9" class="l">วันที่แจ้ง</td><td colspan="9" class="l">เวลาที่แจ้ง</td></tr>' +
  '<tr><td colspan="14" class="v">' + esc_(t.ticket_id) + '</td>' +
  '<td colspan="11" class="v">' + repairSeq_(rows, t) + '</td>' +
  '<td colspan="9" class="v">' + fmDate_(t.created_at) + '</td>' +
  '<td colspan="9" class="v">' + fmTime_(t.created_at) + '</td></tr>' +

  '<tr><td colspan="14" class="l">หน่วยงานที่แจ้งซ่อม</td>' +
  '<td colspan="11" class="v">' + esc_(t.department) + '</td>' +
  '<td colspan="9" class="l">วันที่ต้องการ</td>' +
  '<td colspan="9" class="v">' + fmDate_(t.due_at) + '</td></tr>' +

  '<tr><td colspan="9" rowspan="2" class="l" style="vertical-align:middle"><b>ลักษณะงาน</b> &#10132;</td>' +
  '<td colspan="2" class="c">' + cbox_(isRepair) + '</td><td colspan="4" class="ll n">งานซ่อม</td>' +
  '<td colspan="2" class="c">' + cbox_(isBuild) + '</td><td colspan="4" class="ll n">งานสร้าง</td>' +
  '<td colspan="2" class="c">' + cbox_(false) + '</td><td colspan="4" class="ll n">Jig</td>' +
  '<td colspan="2" class="c">' + cbox_(!!other) + '</td>' +
  '<td colspan="14" class="ll n">Other ' + (esc_(other) || '&#8230;&#8230;&#8230;&#8230;&#8230;&#8230;') + '</td></tr>' +
  '<tr><td colspan="2" class="c">' + cbox_(isEquip) + '</td><td colspan="4" class="ll n">อุปกรณ์</td>' +
  '<td colspan="6" class="n"></td>' +
  '<td colspan="2" class="c">' + cbox_(isMachine) + '</td><td colspan="20" class="ll n">เครื่องจักร</td></tr>' +

  '<tr><td colspan="9" class="ll">ชื่อเครื่องจักร/อุปกรณ์</td>' +
  '<td colspan="14" style="height:15px">' + esc_(t.machine_name) + '</td>' +
  '<td colspan="8" class="ll">หมายเลขเครื่องจักร/อุปกรณ์</td>' +
  '<td colspan="12">' + (info ? esc_(info.code) : '') + '</td></tr>' +
  '<tr><td colspan="9" class="ll">สถานที่ซ่อม</td>' +
  '<td colspan="14" style="height:15px">' + (info ? esc_(info.location) : '') + '</td>' +
  '<td colspan="8" class="ll">ปัญหาที่พบ</td>' +
  '<td colspan="12"></td></tr>' +

  '<tr><td colspan="43" class="ll nb"><u>อาการเสีย/ลักษณะงาน</u></td></tr>' +
  '<tr><td colspan="43" class="nt" style="padding:3px 5px">' +
  fmLines_(symptom, 110, 3, '') +
  fmLines_(t.action_needed, 110, 1, t.action_needed ? 'ความต้องการ: ' : '') + '</td></tr>' +

  '<tr><td colspan="9" class="l">ผู้แจ้งซ่อม</td><td colspan="9" class="l">หัวหน้างาน/ผู้จัดการ</td>' +
  '<td colspan="2" class="c n" style="vertical-align:middle">&#10132;</td>' +
  '<td colspan="8" class="l">ซ่อมบำรุงรับเรื่อง</td><td colspan="8" class="l">กำหนดการซ่อมบำรุง</td>' +
  '<td colspan="7" class="l">ผู้แจ้งซ่อมรับทราบ</td></tr>' +
  '<tr><td colspan="9" class="sg">' + esc_(t.reporter) + '</td><td colspan="9" class="sg"></td>' +
  '<td colspan="2" class="n"></td><td colspan="8" class="sg">' + esc_(t.assignee) + '</td>' +
  '<td colspan="8" class="sg">' + fmDate_(t.due_at) + '</td><td colspan="7" class="sg"></td></tr>' +

  '<tr><td colspan="43" class="g">สรุปผลการดำเนินการตรวจสอบและซ่อมอาการเสีย</td></tr>' +

  '<tr><td colspan="19" rowspan="3" style="padding:3px 5px">' +
  '<div class="ll" style="margin-bottom:4px">รายชื่อผู้ซ่อม</div>' +
  '<table style="border:none"><tr>' +
  '<td class="n dt" style="width:50%">1. ' + tech(0) + '</td><td class="n dt">3. ' + tech(2) + '</td></tr>' +
  '<tr><td class="n dt">2. ' + tech(1) + '</td><td class="n dt">4. ' + tech(3) + '</td></tr></table></td>' +
  '<td colspan="16" class="l nb">ระยะเวลาซ่อม</td><td colspan="2" class="n"></td>' +
  '<td colspan="6" class="l nb">รวมระยะเวลาซ่อมจริง</td></tr>' +
  '<tr><td colspan="4" class="l">วันที่เริ่ม</td><td colspan="4" class="l">เวลา</td>' +
  '<td colspan="4" class="l">วันที่เสร็จ</td><td colspan="4" class="l">เวลา</td>' +
  '<td colspan="2" class="c n" style="vertical-align:middle">&#10132;</td>' +
  '<td colspan="3" class="l">วัน</td><td colspan="3" class="l">ชั่วโมง</td></tr>' +
  '<tr><td colspan="4" class="v">' + fmDateS_(t.started_at) + '</td>' +
  '<td colspan="4" class="v">' + fmTime_(t.started_at) + '</td>' +
  '<td colspan="4" class="v">' + fmDateS_(t.completed_at) + '</td>' +
  '<td colspan="4" class="v">' + fmTime_(t.completed_at) + '</td>' +
  '<td colspan="2" class="n"></td><td colspan="3" class="v">' + days + '</td>' +
  '<td colspan="3" class="v">' + hrs + '</td></tr>' +

  '<tr><td colspan="31" class="c nb" style="padding-top:3px"><span class="tg">บันทึกผลการซ่อม</span></td>' +
  '<td colspan="12" class="c nb" style="padding-top:3px"><span class="tg">อุปกรณ์และอะไหล่</span></td></tr>' +
  '<tr><td colspan="31" class="nt" style="padding:3px 5px">' +
  fmLines_(rootCause, 68, 3, 'สาเหตุ&#8230; ') + fmLines_(t.repair_action, 68, 4, 'การแก้ไข&#8230; ') +
  '</td><td colspan="12" class="nt" style="padding:3px 5px">' + fmParts_(t.parts) + '</td></tr>' +

  '<tr><td colspan="9" class="g">การทดสอบ</td><td colspan="18" class="ll">วิธีทดสอบ</td>' +
  '<td colspan="7" class="l">ผู้ควบคุมงาน/ส่งมอบ</td><td colspan="5" class="l">วันที่ส่งมอบ</td>' +
  '<td colspan="4" class="l">เวลา</td></tr>' +
  '<tr><td colspan="9" class="ll">' + cbox_(passed) + ' ผ่าน</td>' +
  '<td colspan="18" rowspan="3" style="padding:3px 5px">' +
  '<div class="dt">&nbsp;</div><div class="dt">&nbsp;</div><div class="dt">&nbsp;</div></td>' +
  '<td colspan="7" class="sg">' + esc_(t.technician) + '</td>' +
  '<td colspan="5" class="sg">' + fmDateS_(t.completed_at) + '</td>' +
  '<td colspan="4" class="sg">' + fmTime_(t.completed_at) + '</td></tr>' +
  '<tr><td colspan="9" class="ll">' + cbox_(rejected) + ' ไม่ผ่าน</td>' +
  '<td colspan="7" class="l">ผู้รับมอบ</td><td colspan="5" class="l">วันที่รับมอบ</td>' +
  '<td colspan="4" class="l">เวลา</td></tr>' +
  '<tr><td colspan="9" class="ll">' + cbox_(!vs) + ' ไม่จำเป็น</td>' +
  '<td colspan="7" class="sg">' + esc_(t.verified_by) + '</td>' +
  '<td colspan="5" class="sg">' + fmDateS_(t.verified_at) + '</td>' +
  '<td colspan="4" class="sg">' + fmTime_(t.verified_at) + '</td></tr>' +
  '<tr><td colspan="9" class="n"></td><td colspan="18" class="n"></td>' +
  '<td colspan="7" class="l">ผู้อนุมัติ</td><td colspan="5" class="l">วันที่</td>' +
  '<td colspan="4" class="l"></td></tr>' +
  '<tr><td colspan="9" class="g">Remark</td><td colspan="18" class="n"></td>' +
  '<td colspan="7" class="sg"></td><td colspan="5" class="sg"></td><td colspan="4" class="sg"></td></tr>' +
  '<tr><td colspan="43" style="padding:3px 5px">' + fmLines_(remark.join('  |  '), 110, 3, '') + '</td></tr>' +
  '</table>' +
  '<div style="font-size:8.5px;margin-top:3px">' + FORM_CODE + '</div>';

  var fname = t.ticket_id.replace(/\//g, '-');
  var pdf = Utilities.newBlob(html, 'text/html', fname + '.html')
                     .getAs('application/pdf')
                     .setName('FM-MT-04 ' + fname + '.pdf');

  writeAudit_('ออกเอกสาร FM-MT-04', t.ticket_id, [], actor.name);
  return { name: pdf.getName(), base64: Utilities.base64Encode(pdf.getBytes()) };
}

/* ═══════════ ใบงาน PM (FM-MT-05) ═══════════
   ใบแจ้งซ่อม FM-MT-04 ตอบคำถาม "ของพังแล้วซ่อมยังไง" ซึ่งเป็นเอกสารหลังเกิดเหตุ
   งาน PM เป็นคนละเรื่อง — ช่างต้องถือกระดาษเข้าไปหน้าเครื่องแล้วไล่ตรวจทีละหัวข้อ
   เอกสารจึงต้องเป็น "รายการที่ต้องทำ" พร้อมช่องให้ติ๊ก ไม่ใช่ช่องเขียนบรรยายเปล่า ๆ

   ── หัวข้อตรวจเก็บที่ชีต "แผน PM" ที่เดียว ──
   ไม่ได้ก๊อปลงทุกแถวใน "ตาราง PM" ตอนกางแผน เพราะแก้หัวข้อทีเดียวต้องมีผลกับทุกครั้งที่ยังไม่ได้ทำ
   ไม่งั้นแก้แล้วต้องไปกางตารางใหม่ทั้งปี ซึ่งไม่มีใครทำ
   ผลข้างเคียงที่ยอมรับ — ใบที่พิมพ์ไปแล้วเมื่อเดือนก่อนกับที่พิมพ์วันนี้อาจมีหัวข้อไม่เท่ากัน
   ถ้าวันหนึ่งต้องการให้ใบเก่าคงหัวข้อ ณ วันที่ทำไว้ ค่อยเพิ่มคอลัมน์ในตาราง PM แล้วก๊อปตอนกาง

   ── รูปแบบที่กรอกในชีต ──
   บรรทัดละหัวข้อ · ใส่เกณฑ์ต่อท้ายด้วย |  เช่น
     วัดอุณหภูมิเสื้อเกียร์ | ไม่เกิน 70 °C
   ช่องเกณฑ์คือสิ่งที่ทำให้ใบนี้เป็น guideline จริง ไม่ใช่แค่รายการชื่อ */

/** แตกข้อความหลายบรรทัดเป็นรายการ {text, spec} — บรรทัดว่างถูกตัดทิ้ง */
function parseChecklist_(raw) {
  return String(raw || '').split(/\r?\n/)
    .map(function (line) { return String(line).trim(); })
    .filter(String)
    .map(function (line) {
      var i = line.indexOf('|');
      return i === -1
        ? { text: line, spec: '' }
        : { text: line.slice(0, i).trim(), spec: line.slice(i + 1).trim() };
    });
}

/** หัวข้อตรวจของงานหนึ่ง — จับคู่จากชีตแผนด้วยชื่อเครื่อง + ชื่องาน */
function pmChecklistOf_(machine, task) {
  var hit = null;
  readSheet_(SHEET_PMPLAN).forEach(function (r) {
    if (hit) return;
    if (canonical_(r['เครื่องจักร']) === machine && String(r['งาน PM']).trim() === String(task).trim()) {
      hit = r;
    }
  });
  return {
    items: parseChecklist_(hit && hit['หัวข้อตรวจ']),
    cycle: hit ? (Number(hit['รอบ (วัน)']) || 0) : 0
  };
}

/** หัวข้อตรวจของรายการ PM หนึ่งรายการ — ให้หน้าปฏิทินกดดูได้เลย ไม่ต้องพิมพ์ใบงานก่อน
    (อ่านอย่างเดียว แต่ไม่เปิดให้บัญชี TV — จอทีวีไม่มีหน้าต่างรายการ) */
function apiPmChecklist(token, id) {
  requireAuth_(token);
  var pack = pmRows_(), i = pmIdx_(pack.head);
  var o = pmObj_(pack.rows[pmFindRow_(pack, i, id) - 2], i);
  var cl = pmChecklistOf_(o.machine, o.task);
  return { id: o.id, machine: o.machine, task: o.task, cycle: cl.cycle, items: cl.items };
}

var PM_BLANK_LINES = 8;       // ไม่มีหัวข้อในแผน ก็ยังต้องมีที่ให้ช่างเขียนเอง

/**
 * ออกใบงาน PM เป็น PDF — ส่ง id เดียวหรือหลาย id (รวมเป็นไฟล์เดียว ขึ้นหน้าใหม่ทุกใบ)
 * @param {string|string[]} ids รหัสรายการใน "ตาราง PM"
 */
function apiPmWorkOrder(token, ids) {
  var actor = requireAuth_(token);
  var want = {};
  (Array.isArray(ids) ? ids : [ids]).forEach(function (x) {
    var id = String(x == null ? '' : x).trim();
    if (id) want[id] = true;
  });
  if (!Object.keys(want).length) throw new Error('ยังไม่ได้เลือกรายการ PM');
  if (Object.keys(want).length > 60) throw new Error('พิมพ์ได้ครั้งละไม่เกิน 60 ใบ');

  var pack = pmRows_(), i = pmIdx_(pack.head);
  var list = [];
  pack.rows.forEach(function (r) {
    var o = pmObj_(r, i);
    if (want[o.id]) list.push(o);
  });
  if (!list.length) throw new Error('ไม่พบรายการ PM ที่เลือก');
  list.sort(function (a, b) { return a.planned.localeCompare(b.planned) || a.machine.localeCompare(b.machine); });

  var company = String(cfg_('ชื่อบริษัท', 'YOUR COMPANY'));
  var reg = {};
  machines_().forEach(function (m) { reg[m.name] = m; });

  var css =
    '<meta charset="utf-8"><style>' +
    '@page{size:A4 portrait;margin:10mm}' +
    /* ชุดฟอนต์เดียวกับ FM-MT-04 ห้ามสลับลำดับ — บางเครื่องเรนเดอร์เลขเป็นเลขไทย ๑๒๓ */
    'body{font-family:"Sarabun","TH Sarabun New","Noto Sans Thai",sans-serif;color:#000;margin:0}' +
    'table{border-collapse:collapse;width:100%;table-layout:fixed}' +
    'td,th{border:1px solid #000;padding:4px 6px;vertical-align:top;font-size:12px;line-height:1.4;word-wrap:break-word}' +
    'th{background:#d9d9d9;font-weight:700;text-align:center;font-size:11px}' +
    '.no{border:none;padding:0}' +
    '.ttl{font-size:17px;font-weight:700;text-align:center}' +
    '.sub{font-size:11px;text-align:center}' +
    '.c{text-align:center}.r{text-align:right}' +
    '.lbl{background:#f2f2f2;font-weight:700;width:26%}' +
    '.box{font-size:15px;letter-spacing:2px}' +
    '.sign{height:56px;font-size:11px}' +
    '.pg{page-break-after:always}' +
    '</style>';

  var html = css + list.map(function (o, n) {
    var cl = pmChecklistOf_(o.machine, o.task);
    var info = reg[o.machine] || {};
    var rows = cl.items.length
      ? cl.items.map(function (it, k) {
          return '<tr><td class="c">' + (k + 1) + '</td><td>' + esc_(it.text) + '</td>' +
                 '<td>' + esc_(it.spec) + '</td>' +
                 '<td class="c box">☐</td><td class="c box">☐</td><td></td></tr>';
        }).join('')
      : (function () {
          var out = '';
          for (var k = 0; k < PM_BLANK_LINES; k++) {
            out += '<tr><td class="c">' + (k + 1) + '</td><td></td><td></td>' +
                   '<td class="c box">☐</td><td class="c box">☐</td><td></td></tr>';
          }
          return out;
        })();

    return '<div class="' + (n < list.length - 1 ? 'pg' : '') + '">' +
      '<table><tr>' +
        '<td class="lbl c" style="width:22%">' + esc_(company) + '</td>' +
        '<td><div class="ttl">ใบงานบำรุงรักษาเชิงป้องกัน</div>' +
            '<div class="sub">Preventive Maintenance Work Order</div></td>' +
        '<td style="width:22%" class="sub">เอกสารเลขที่ FM-MT-05<br>แก้ไขครั้งที่ 00<br>หน้า ' +
            (n + 1) + '/' + list.length + '</td>' +
      '</tr></table>' +

      '<table style="margin-top:4px">' +
      '<tr><td class="lbl">รหัสรายการ</td><td>' + esc_(o.id) + '</td>' +
          '<td class="lbl">วันที่ตามแผน</td><td>' + fmDate_(o.planned) + '</td></tr>' +
      '<tr><td class="lbl">เครื่องจักร / อุปกรณ์</td><td>' + esc_(o.machine) +
          (info.code ? ' (' + esc_(info.code) + ')' : '') + '</td>' +
          '<td class="lbl">สถานที่ติดตั้ง</td><td>' + esc_(info.location || '') + '</td></tr>' +
      '<tr><td class="lbl">ชื่องาน</td><td colspan="3">' + esc_(o.task) + '</td></tr>' +
      '<tr><td class="lbl">ประเภทงาน</td><td>' + esc_(o.kind) + '</td>' +
          '<td class="lbl">รอบการทำ</td><td>' + (cl.cycle ? cl.cycle + ' วัน' : '-') + '</td></tr>' +
      '<tr><td class="lbl">ผู้รับผิดชอบตามแผน</td><td>' + esc_(o.owner || '-') + '</td>' +
          '<td class="lbl">เวลาที่ประมาณไว้</td><td>' + (o.hours ? o.hours + ' ชั่วโมง' : '-') + '</td></tr>' +
      (o.movedFrom
        ? '<tr><td class="lbl">เลื่อนมาจากวันที่</td><td>' + fmDate_(o.movedFrom) + '</td>' +
          '<td class="lbl">เหตุผล</td><td>' + esc_(o.reason || '-') + '</td></tr>' : '') +
      '</table>' +

      '<table style="margin-top:6px">' +
      '<tr><th style="width:7%">ลำดับ</th><th style="width:34%">หัวข้อตรวจ / งานที่ต้องทำ</th>' +
          '<th style="width:21%">เกณฑ์ / ค่ามาตรฐาน</th>' +
          '<th style="width:9%">ปกติ</th><th style="width:9%">ผิดปกติ</th>' +
          '<th>ค่าที่วัดได้ / หมายเหตุ</th></tr>' +
      rows +
      '</table>' +

      '<table style="margin-top:6px">' +
      '<tr><td class="lbl">สรุปผล</td><td colspan="3">' +
          '<span class="box">☐</span> เสร็จสมบูรณ์ทุกหัวข้อ &nbsp;&nbsp;' +
          '<span class="box">☐</span> พบสิ่งผิดปกติ — ออกใบแจ้งซ่อมเลขที่ ______________ &nbsp;&nbsp;' +
          '<span class="box">☐</span> ทำไม่ครบ (ระบุเหตุผลด้านล่าง)</td></tr>' +
      '<tr><td class="lbl">เวลาเริ่ม – เวลาจบ</td><td>________ น. ถึง ________ น.</td>' +
          '<td class="lbl">รวมเวลาที่ใช้</td><td>________ ชั่วโมง</td></tr>' +
      '<tr><td class="lbl">อะไหล่ที่เปลี่ยน</td><td colspan="3" style="height:34px"></td></tr>' +
      '<tr><td class="lbl">หมายเหตุ / สิ่งที่พบ</td><td colspan="3" style="height:40px">' +
          esc_(o.note || '') + '</td></tr>' +
      '</table>' +

      '<table style="margin-top:6px">' +
      '<tr><th style="width:50%">ผู้ปฏิบัติงาน</th><th>ผู้ตรวจสอบ / หัวหน้างาน</th></tr>' +
      '<tr><td class="sign c">ลงชื่อ ............................................<br>วันที่ ......... / ......... / .........</td>' +
          '<td class="sign c">ลงชื่อ ............................................<br>วันที่ ......... / ......... / .........</td></tr>' +
      '</table></div>';
  }).join('');

  var fname = list.length === 1
    ? 'FM-MT-05 ' + list[0].id + ' ' + list[0].machine
    : 'FM-MT-05 ใบงาน PM ' + list.length + ' ใบ ' + list[0].planned.slice(0, 7);
  fname = fname.replace(/[\\\/:*?"<>|]/g, '-');

  var pdf = Utilities.newBlob(html, 'text/html', fname + '.html')
                     .getAs('application/pdf')
                     .setName(fname + '.pdf');

  writeAudit_('ออกใบงาน PM (FM-MT-05)', list.map(function (x) { return x.id; }).join(', '), [], actor.name);
  return { name: pdf.getName(), base64: Utilities.base64Encode(pdf.getBytes()), count: list.length };
}

/* ═══════════ รายงานสรุปงาน PM รายเดือน (FM-MT-06) ═══════════
   คนละใบกับ FM-MT-05 — ใบงานคือของที่ถือเข้าไปหน้าเครื่อง *ก่อน* ทำ
   รายงานคือของที่ส่งให้ผู้จัดการ *หลัง* จบเดือน ว่าทำไปกี่รายการ ตรงแผนกี่ %

   จงใจรับ items มาจากผู้เรียกไม่ใช่อ่านชีตเอง เพื่อให้พิมพ์ "ตามตัวกรองที่เห็นอยู่" ได้
   เหมือนใบงานทั้งเดือน ไม่งั้นกรองเฉพาะงานอาคารแล้วได้รายงานทั้งเดือนซึ่งไม่ตรงกับที่ดูอยู่ */

var TH_MONTHS_ = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.',
                  'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];

/** "2026-09" → "ก.ย. 2569" */
function thMonthLabel_(key) {
  var m = /^(\d{4})-(\d{2})$/.exec(String(key || ''));
  if (!m) return String(key || '');
  return TH_MONTHS_[Number(m[2]) - 1] + ' ' + (Number(m[1]) + 543);
}

/** สรุปตัวเลขของชุดรายการ — ใช้ทั้งรายงาน PDF และข้อความสำหรับไลน์ */
function pmSummarize_(items) {
  var today = dayKey_(new Date());
  var active = items.filter(function (x) { return x.status !== PM_SKIP; });
  var done = items.filter(function (x) { return x.status === PM_DONE; });
  var onTime = done.filter(function (x) { return x.actual && x.actual <= x.planned; });
  return {
    total: active.length,
    done: done.length,
    moved: items.filter(function (x) { return x.status === PM_MOVED; }).length,
    overdue: items.filter(function (x) {
      return x.status !== PM_DONE && x.status !== PM_SKIP && x.status !== PM_MOVED &&
             x.planned < today;
    }).length,
    hours: active.reduce(function (a, x) { return a + (x.hours || 0); }, 0),
    compliance: active.length ? Math.round((onTime.length / active.length) * 100) : null
  };
}

/**
 * รายงานสรุป PM เป็น PDF
 * @param {string} monthKey รูปแบบ yyyy-MM ใช้เป็นหัวเรื่อง
 * @param {string[]} ids    รหัสรายการที่จะใส่ในรายงาน (ตามตัวกรองที่หน้าเว็บแสดงอยู่)
 */
function apiPmReport(token, monthKey, ids) {
  var actor = requireAuth_(token, 'LEAD');
  var want = {};
  (ids || []).forEach(function (x) {
    var id = String(x == null ? '' : x).trim();
    if (id) want[id] = true;
  });
  if (!Object.keys(want).length) throw new Error('ไม่มีรายการ PM ให้ออกรายงาน');

  var pack = pmRows_(), i = pmIdx_(pack.head);
  var items = [];
  pack.rows.forEach(function (r) {
    var o = pmObj_(r, i);
    if (want[o.id]) items.push(o);
  });
  if (!items.length) throw new Error('ไม่พบรายการ PM ที่เลือก');
  items.sort(function (a, b) { return a.planned.localeCompare(b.planned) || a.machine.localeCompare(b.machine); });

  var sm = pmSummarize_(items);
  var label = thMonthLabel_(monthKey);
  var company = String(cfg_('ชื่อบริษัท', 'YOUR COMPANY'));
  var today = dayKey_(new Date());

  var css =
    '<meta charset="utf-8"><style>' +
    '@page{size:A4 landscape;margin:9mm}' +
    /* ชุดฟอนต์เดียวกับเอกสารอื่น ห้ามสลับลำดับ */
    'body{font-family:"Sarabun","TH Sarabun New","Noto Sans Thai",sans-serif;color:#000;margin:0}' +
    'table{border-collapse:collapse;width:100%;table-layout:fixed}' +
    'td,th{border:1px solid #000;padding:3px 5px;vertical-align:top;font-size:11px;line-height:1.35;word-wrap:break-word}' +
    'th{background:#d9d9d9;font-weight:700;text-align:center;font-size:10.5px}' +
    '.ttl{font-size:16px;font-weight:700;text-align:center}' +
    '.sub{font-size:10px;text-align:center}' +
    '.c{text-align:center}.r{text-align:right}' +
    '.lbl{background:#f2f2f2;font-weight:700}' +
    '.big{font-size:15px;font-weight:700;text-align:center}' +
    'thead{display:table-header-group}' +          /* หัวตารางซ้ำทุกหน้าเวลาพิมพ์หลายหน้า */
    '</style>';

  var html = css +
    '<table><tr>' +
      '<td class="lbl c" style="width:18%">' + esc_(company) + '</td>' +
      '<td><div class="ttl">รายงานสรุปงานบำรุงรักษาเชิงป้องกัน — ' + esc_(label) + '</div>' +
          '<div class="sub">Preventive Maintenance Monthly Report</div></td>' +
      '<td style="width:18%" class="sub">เอกสารเลขที่ FM-MT-06<br>พิมพ์เมื่อ ' + fmDate_(today) + '<br>โดย ' + esc_(actor.name) + '</td>' +
    '</tr></table>' +

    '<table style="margin-top:4px"><tr>' +
      '<td class="lbl c">รายการทั้งหมด</td><td class="lbl c">ทำเสร็จแล้ว</td>' +
      '<td class="lbl c">ยังไม่เสร็จ</td><td class="lbl c">เลยกำหนด</td>' +
      '<td class="lbl c">เลื่อนแผน</td><td class="lbl c">ชั่วโมงที่วางแผน</td>' +
      '<td class="lbl c">PM Compliance</td>' +
    '</tr><tr>' +
      '<td class="big">' + sm.total + '</td>' +
      '<td class="big">' + sm.done + '</td>' +
      '<td class="big">' + (sm.total - sm.done) + '</td>' +
      '<td class="big">' + sm.overdue + '</td>' +
      '<td class="big">' + sm.moved + '</td>' +
      '<td class="big">' + sm.hours + '</td>' +
      '<td class="big">' + (sm.compliance === null ? '-' : sm.compliance + '%') + '</td>' +
    '</tr></table>' +

    '<table style="margin-top:6px"><thead><tr>' +
      '<th style="width:7%">วันที่ตามแผน</th><th style="width:9%">ประเภทงาน</th>' +
      '<th style="width:14%">เครื่องจักร</th><th>งานที่ต้องทำ</th>' +
      '<th style="width:10%">ผู้รับผิดชอบ</th><th style="width:5%">ชม.</th>' +
      '<th style="width:9%">สถานะ</th><th style="width:7%">วันที่ทำจริง</th>' +
      '<th style="width:16%">หมายเหตุ / เหตุผลที่เลื่อน</th>' +
    '</tr></thead><tbody>' +
    items.map(function (o) {
      var late = o.status !== PM_DONE && o.status !== PM_SKIP && o.status !== PM_MOVED &&
                 o.planned < today;
      return '<tr>' +
        '<td class="c">' + fmDateS_(o.planned) + '</td>' +
        '<td>' + esc_(o.kind) + '</td>' +
        '<td>' + esc_(o.machine) + '</td>' +
        '<td>' + esc_(o.task) + '</td>' +
        '<td>' + esc_(o.owner || '-') + '</td>' +
        '<td class="c">' + (o.hours || '-') + '</td>' +
        '<td class="c">' + esc_(late ? 'เลยกำหนด' : o.status) + '</td>' +
        '<td class="c">' + (o.actual ? fmDateS_(o.actual) : '-') + '</td>' +
        '<td>' + esc_([o.reason, o.note, o.ticketId ? 'เปิดใบแจ้งซ่อม ' + o.ticketId : '']
                        .filter(String).join(' · ')) + '</td>' +
      '</tr>';
    }).join('') +
    '</tbody></table>' +

    '<table style="margin-top:8px"><tr>' +
      '<th style="width:50%">ผู้จัดทำ</th><th>ผู้อนุมัติ</th></tr>' +
      '<tr><td class="c" style="height:52px">ลงชื่อ ............................................<br>' +
          'วันที่ ......... / ......... / .........</td>' +
          '<td class="c" style="height:52px">ลงชื่อ ............................................<br>' +
          'วันที่ ......... / ......... / .........</td></tr>' +
    '</table>';

  var fname = ('FM-MT-06 รายงาน PM ' + label).replace(/[\\\/:*?"<>|]/g, '-');
  var pdf = Utilities.newBlob(html, 'text/html', fname + '.html')
                     .getAs('application/pdf')
                     .setName(fname + '.pdf');

  writeAudit_('ออกรายงาน PM (FM-MT-06)', label + ' · ' + items.length + ' รายการ', [], actor.name);
  return { name: pdf.getName(), base64: Utilities.base64Encode(pdf.getBytes()), count: items.length };
}

/* ═══════════ นำเข้าข้อมูลเก่าจาก Excel (รันครั้งเดียว) ═══════════
   1) เปิด Google Sheet ของระบบ → ไฟล์ → นำเข้า → อัปโหลด แจ้งซ่อม.xlsx
      เลือก "แทรกชีตใหม่" แล้วเปลี่ยนชื่อแท็บที่ได้เป็น  ข้อมูลเก่า
   2) รัน importLegacy()       → โหมดซ้อม อ่านอย่างเดียว ดูผลที่ Execution log
   3) รัน importLegacyApply()  → เขียนจริง
   รันซ้ำได้ ใบที่มีอยู่แล้วจะถูกข้าม                                        */

var LEGACY_SHEET = 'ข้อมูลเก่า';

function importLegacy()      { ownerOnly_(); return importLegacy_(false); }
function importLegacyApply() { ownerOnly_(); return importLegacy_(true); }

/** ของเดิมเก็บ "เวลาซ่อมจบ" เป็นเวลานาฬิกาล้วน (15:30) ไม่มีวันที่
    เขียนลงไปตรง ๆ จะกลายเป็นปี 1899 แล้วสถิติเวลาซ่อมเพี้ยนทั้งระบบ
    จึงเอาวันที่ของใบแจ้งมาประกบ และถ้าได้เวลาก่อนเวลาแจ้ง แปลว่าซ่อมข้ามเที่ยงคืน */
function legacyEnd_(created, raw) {
  if (!created || raw === '' || raw == null) return '';
  var h, m;
  var d0 = toDate_(raw);
  if (d0 && d0.getFullYear() > 1900) return d0;      // บางแถวเก็บมาเป็นวันเวลาเต็มอยู่แล้ว
  if (d0) { h = d0.getHours(); m = d0.getMinutes(); }
  else {
    var t = /^(\d{1,2}):(\d{2})/.exec(String(raw).trim());   // บางแถวเป็นข้อความ '17:41'
    if (!t) return '';
    h = Number(t[1]); m = Number(t[2]);
  }
  var d = new Date(created.getTime());
  d.setHours(h, m, 0, 0);
  if (d < created) d.setDate(d.getDate() + 1);
  return d;
}

function importLegacy_(apply) {
  var src = ss_().getSheetByName(LEGACY_SHEET);
  if (!src) throw new Error('ไม่พบชีต "' + LEGACY_SHEET + '" — นำเข้าไฟล์ Excel เป็นแท็บใหม่แล้วตั้งชื่อนี้ก่อน');
  if (src.getLastRow() < 2) throw new Error('ชีต "' + LEGACY_SHEET + '" ไม่มีข้อมูล');

  var rows = src.getDataRange().getValues();
  var head = rows.shift().map(function (h) { return String(h == null ? '' : h).trim(); });
  if (head.indexOf('หมายเลขแจ้งซ่อม') === -1) {
    throw new Error('ไม่พบคอลัมน์ "หมายเลขแจ้งซ่อม" — ตรวจว่าแท็บนี้คือ Sheet1 ของไฟล์เก่า');
  }

  /* จับคู่ด้วย "ชื่อหัวคอลัมน์" ไม่ใช่ตำแหน่ง ไฟล์เก่ามีคอลัมน์แปลกปลอมคั่นอยู่หลายช่อง */
  var at  = function (r, name) { var i = head.indexOf(name); return i === -1 ? '' : r[i]; };
  var str = function (v) { return String(v == null ? '' : v).trim(); };

  var main = sheet_(SHEET_MAIN);
  var mainHead = main.getRange(1, 1, 1, main.getLastColumn()).getValues()[0];

  var seen = {};
  if (main.getLastRow() > 1) {
    var c = mainHead.indexOf(FIELD_MAP.ticket_id) + 1;
    main.getRange(2, c, main.getLastRow() - 1, 1).getValues().forEach(function (v) {
      seen[str(v[0])] = 'มีอยู่ในระบบแล้ว';
    });
  }

  var reg = {};
  machines_().forEach(function (m) { reg[m.name] = true; });

  var ready = [], skipped = [], unknown = {}, noDate = 0;

  rows.forEach(function (r) {
    var id = str(at(r, 'หมายเลขแจ้งซ่อม'));
    if (!id) return;                               // แถวว่างหรือแถวสรุปท้ายตาราง
    if (seen[id]) { skipped.push(id + ' — ' + seen[id]); return; }
    seen[id] = 'ซ้ำกันเองในไฟล์เก่า';

    var created = toDate_(at(r, 'เวลาแจ้ง')) || toDate_(at(r, 'วันที่แจ้ง'));
    if (!created) noDate++;

    var raw = str(at(r, 'เครื่องจักร'));
    var machine = canonical_(raw);
    if (raw && !reg[machine]) unknown[raw] = (unknown[raw] || 0) + 1;

    var done = str(at(r, 'สถานะ')).indexOf('ซ่อมแล้ว') > -1;

    ready.push({
      ticket_id: id,
      created_at: created || '',
      department: str(at(r, 'ฝ่าย')),
      reporter: str(at(r, 'ผู้แจ้ง')),
      work_type: str(at(r, 'ลักษณะงาน')),
      machine_name: machine,
      description: str(at(r, 'ระบุรายละเอียด')),
      cause: str(at(r, 'สาเหตุ')),
      action_needed: str(at(r, 'ระบุความต้องการ')),
      cost: Number(at(r, 'ค่าใช้จ่าย')) || 0,
      status_legacy: done ? 'ซ่อมแล้ว' : 'รอซ่อม',
      status: done ? STATUS_DONE : STATUS_OPEN,
      priority: PRIORITY_DEFAULT,
      due_at: '',           /* ตั้งใจเว้นว่าง ไม่งั้นใบเก่า 300 ใบโผล่ใน "เลยกำหนด" ทุกเช้า */
      assignee: '',
      started_at: '',
      completed_at: done ? legacyEnd_(created, at(r, 'เวลาซ่อมจบ')) : '',
      technician: str(at(r, 'ผู้เข้าซ่อม')),
      repair_action: str(at(r, 'การซ่อม')),
      repair_minutes: Number(at(r, 'ใช้เวลา')) || '',
      verified_by: '', verified_at: '', verification_status: '',
      rejection_note: '', reject_count: 0,
      source: 'ข้อมูลเก่า', image_url: ''
    });
  });

  var unknownList = Object.keys(unknown).map(function (k) { return k + ' (' + unknown[k] + ' ใบ)'; });
  var report = [
    'อ่านจากชีต "' + LEGACY_SHEET + '" ได้ ' + rows.length + ' แถว',
    'นำเข้าได้ ' + ready.length + ' ใบ',
    'ข้าม ' + skipped.length + ' ใบ' + (skipped.length ? ': ' + skipped.join(', ') : ''),
    'ไม่มีวันที่แจ้ง ' + noDate + ' ใบ',
    'ชื่อเครื่องที่ยังไม่ตรงทะเบียน ' + unknownList.length + ' ชื่อ' +
      (unknownList.length ? ' — เพิ่มในช่อง "ชื่อเดิมที่เคยใช้" ของชีตทะเบียนแล้วรันใหม่: ' +
       unknownList.join(', ') : '')
  ];

  if (!apply) {
    report.unshift('🔎 โหมดซ้อม ยังไม่เขียนอะไรลงชีต — ตรวจผลแล้วค่อยรัน importLegacyApply()');
    Logger.log(report.join('\n'));
    return report.join('\n');
  }
  if (!ready.length) { Logger.log('ไม่มีอะไรให้นำเข้า'); return 'ไม่มีอะไรให้นำเข้า'; }

  var keyOf = {};
  Object.keys(FIELD_MAP).forEach(function (k) { keyOf[FIELD_MAP[k]] = k; });

  var startSeq = main.getLastRow();
  var out = ready.map(function (t, i) {
    return mainHead.map(function (h) {
      if (h === 'ลำดับ') return startSeq + i;
      if (h === 'วันที่แจ้ง') return t.created_at;
      var k = keyOf[h];
      return k && t[k] !== undefined ? t[k] : '';
    });
  });

  /* เขียนทีเดียวทั้งก้อน — ถ้า appendRow ทีละแถว 300 กว่ารอบจะชนลิมิต 6 นาทีของ GAS */
  main.getRange(main.getLastRow() + 1, 1, out.length, mainHead.length).setValues(out);
  SpreadsheetApp.flush();
  writeAudit_('นำเข้าข้อมูลเก่า', ready.length + ' ใบ', [], 'ระบบ');

  report.unshift('✅ เขียนลงชีตเรียบร้อย');
  Logger.log(report.join('\n'));
  return report.join('\n');
}

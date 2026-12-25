// ตัวกลางกีฬา (ES5) ใช้ร่วมกันทั้งบอล ESPN และบอลไทย · ลำดับโหลด: config.js → data.js → sport.js → ui.js → football.js → thai-sport.js
// ตอนนี้มีเฉพาะ "คิวแจ้งเตือน" (sportAlertEngine) ตัวแสดงผลและแหล่งข้อมูลยังอยู่ในไฟล์เดิม
// แต่ละหน้าส่งฟังก์ชันของตัวเองเข้ามาผ่าน cfg จึงไม่ผูกกับหน้าใดหน้าหนึ่ง

/* ⚠ แจ้งเตือนคู่กัน: football.js (ESPN) ซึ่งยังใช้คิวของตัวเอง ดีไซน์เดียวกัน (คิว เวลา การกระพริบ การแสดงผล)
   แก้ตรงนี้ต้องแก้ football.js (ESPN) ซึ่งยังใช้คิวของตัวเอง ด้วย และเลขเวอร์ชันต้องเพิ่มเหมือนกัน · ดูตารางใน README หัวข้อ "แจ้งเตือนคู่กัน" */
/* สร้างตัวจัดการคิวแจ้งเตือน 1 ชุด
   cfg = {
     eventMs()  เวลาแสดงประตู/เหตุการณ์ (มิลลิวินาที)
     splitMs()  เวลาแสดงเริ่ม/พัก/จบ (มิลลิวินาที)
     paint(c, flashOn)  ทาสีแถบของรายการที่แสดงอยู่ (flashOn สลับทุกครึ่งวินาทีตอนประตู)
     show(c)    วาดแถบใหม่
     hide()     ซ่อนแถบ
     sound(kind) เล่นเสียง (ไม่บังคับ)
     max        จำนวนสูงสุดในคิว (ค่าเริ่มต้น 15)
   }
   รายการ item = { kind: 'goal' | 'kickoff' | 'half' | 'full' | ..., ...ข้อมูลของหน้านั้น }
   ประตูได้คิวนำหน้าประเภทอื่นเสมอ (เหมือนหน้า ESPN เดิม) */
function sportAlertEngine(cfg) {
  var st = { queue: [], cur: null, max: cfg.max || 15 };

  function push(item) {
    var i = 0;
    if (item.kind === 'goal') {
      while (i < st.queue.length && st.queue[i].kind === 'goal') { i++; }
      st.queue.splice(i, 0, item);
    } else {
      st.queue.push(item);
    }
    if (st.queue.length > st.max) { st.queue.length = st.max; }
  }

  /* เรียกทุก 0.5 วินาที: ประตูกระพริบสีทีมก่อน แล้วเปลี่ยนรายการเมื่อครบเวลา */
  function tick() {
    var now = Date.now(), c = st.cur, age, lim;
    if (c) {
      age = now - c.start;
      if (c.item.kind === 'goal' && !c.steady) {
        c.flip = age < cfg.eventMs() && !c.flip;
        cfg.paint(c, c.flip);
        if (age >= cfg.eventMs()) { c.steady = true; cfg.paint(c, false); }
      }
      lim = c.item.kind === 'goal' ? cfg.eventMs() : cfg.splitMs();
      if (age < lim) { return; }
    }
    if (!st.queue.length) {
      if (c) { st.cur = null; cfg.hide(); }
      return;
    }
    c = { item: st.queue.shift(), start: now, steady: false, flip: false };
    st.cur = c;
    cfg.show(c);
    if (cfg.sound) { cfg.sound(c.item.kind); }
  }

  /* ล้างคิวและรายการที่แสดงอยู่ (ใช้ตอนรีเฟรชข้อมูลหรือปิดแจ้งเตือน) */
  function reset() {
    st.queue = [];
    st.cur = null;
  }

  return { push: push, tick: tick, reset: reset, state: st };
}

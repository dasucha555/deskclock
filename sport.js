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

/* ===================== การแสดงผลการแข่งขัน (ใช้ร่วมกันทั้งผล ESPN และผลบอลไทย) =====================
   ต้นแบบคือ ESPN: ฟังก์ชันพวกนี้เป็นเพียงการประกอบ HTML จากชิ้นส่วนที่ผู้เรียกเตรียมไว้แล้ว
   (ชื่อทีม ข้อความที่ escape แล้ว โลโก้พร้อมอันดับ) จึงไม่รู้จักข้อมูลของหน้าใดหน้าหนึ่ง */

/* บรรทัดทีม: เหย้าซ้าย เยือนขวา สกอร์กลาง
   home / away = { name: ชื่อที่ escape แล้ว, logo: โลโก้พร้อมอันดับ (เหย้า = โลโก้แล้วอันดับ, เยือน = อันดับแล้วโลโก้) }
   score = ข้อความกลาง เช่น "2 - 1" หรือ "vs" */
function sportLineHtml(home, away, score, stk) {
    if (stk) {   /* หลายคอลัมน์: โลโก้อยู่บน ชื่อทีมอยู่ใต้โลโก้ */
        return '<table class="fb-line fb-stk"><tr><td class="fb-sh">' + home.logo + '<div class="fb-nm">' + home.name + '</div></td><td class="fb-s">' + score +
               '</td><td class="fb-sa">' + away.logo + '<div class="fb-nm">' + away.name + "</div></td></tr></table>";
    }
    return '<table class="fb-line"><tr><td class="fb-h">' + home.name + '</td><td class="fb-lr h">' + home.logo + '</td><td class="fb-s">' + score +
           '</td><td class="fb-lr">' + away.logo + '</td><td class="fb-a">' + away.name + "</td></tr></table>";
}

/* การ์ดหนึ่งแมตช์ (ทุกชิ้นส่วนที่เป็น HTML ต้องถูกเตรียมมาแล้ว)
   p = { homeColor, awayColor, onclick, line, sub, before, after, more }
   before/after = ส่วนเสริมก่อน/หลังบรรทัดย่อย (สถิติ เหตุการณ์ ฯลฯ) · more = onclick ของปุ่ม "รายละเอียด" (ไม่ใส่ = ไม่มีปุ่ม) */
function sportCardHtml(p) {
    var html = '<div class="card fb-match' + (p.bg ? ' fb-bg-' + p.bg : '') + '" style="border-left-color:' + p.homeColor + " !important;border-right-color:" + p.awayColor + ' !important;" onclick="' + p.onclick + '">' +
               p.line + '<div class="fb-sub mu">' + p.sub + "</div>" + (p.before || "") + (p.after || "");
    if (p.more) { html += '<div class="fb-more-btn" onclick="' + p.more + '">รายละเอียด \u203A</div>'; }
    return html + "</div>";
}

/* ตารางการ์ดหลายคอลัมน์: เรียงซ้ายไปขวาตามลำดับ เติมช่องว่างท้ายแถวให้ครบ */
function sportGridHtml(items, cols) {
    if (cols < 2) { return items.join(""); }
    var html = '<table class="fb-grid"><tr>', i, w = Math.floor(100 / cols) + "%";
    for (i = 0; i < items.length; i++) {
        if (i && i % cols === 0) { html += "</tr><tr>"; }
        html += '<td style="width:' + w + ';">' + items[i] + "</td>";
    }
    while (i % cols) { html += '<td style="width:' + w + ';"></td>'; i++; }
    return html + "</tr></table>";
}

/* หลายหมวด (สด / โปรแกรม / ผล ...): sections = [{ title, items: [การ์ดที่ประกอบแล้ว] }] · ข้ามหมวดที่ไม่มีรายการ */
function sportSectionsHtml(sections, cols) {
    var html = "", i;
    for (i = 0; i < sections.length; i++) {
        if (!sections[i].items.length) { continue; }
        html += '<div class="fb-head">' + sections[i].title + "</div>" + sportGridHtml(sections[i].items, cols);
    }
    return html;
}

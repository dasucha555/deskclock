// ผลบอลไทย (ES5) วาดได้ 2 ที่: หน้าหลัก (pg9 ผ่าน thaiSportMount) และหน้า thai-sport.html
// ใช้คลาสและธีมชุดเดียวกับหน้ากีฬา (style.css) · ไม่เริ่มทำงานเอง ต้องเรียก thaiSportMount(elRoot)
// ข้อมูล: live.json (แมตช์ + แจ้งเตือน) · standings.json (ตาราง) · detail/{id}.json (เหตุการณ์) จาก branch thai-football-data
// สีเสื้อทีม: thai-team-colors.json (ในโฟลเดอร์เดียวกับหน้านี้)
var TS_BASE = 'https://raw.githubusercontent.com/dasucha555/deskclock/thai-football-data/';
var TS_REFRESH_MS = 60000;
var TS_ALERT_TTL_MIN = 30;
var TS_BANNER_MS = 20000;
var TS_FLASH_MS = 8000;
var TS_MAX_BANNERS = 4;
var TS_LIVE = { 'First half': 1, 'Second half': 1, 'Half time': 1, 'Extra time': 1, 'Break time': 1, 'Penalties': 1, 'In progress': 1 };
var TS_KIND = { kickoff: '🟢 เริ่มแข่ง', half: '⏸️ พักครึ่ง', score: '⚽ สกอร์', full: '🏁 หมดเวลา' };
var TS = { root: null, timer: null, colors: null, seen: {}, seenList: [], alertBox: null, body: null, meta: null, btn: null };

try {
  TS.seenList = JSON.parse(localStorage.getItem('thaiSportSeen') || '[]');
  for (var tsI = 0; tsI < TS.seenList.length; tsI++) { TS.seen[TS.seenList[tsI]] = true; }
} catch (e) {}

function tsGet(url, cb) {
  var xhr = new XMLHttpRequest();
  xhr.open('GET', url + (url.indexOf('?') === -1 ? '?t=' : '&t=') + new Date().getTime(), true);
  xhr.onreadystatechange = function () {
    if (xhr.readyState !== 4) { return; }
    if (xhr.status !== 200) { cb(null); return; }
    try { cb(JSON.parse(xhr.responseText)); } catch (e) { cb(null); }
  };
  xhr.send();
}
function tsEl(parent, tag, text, cls) {
  var e = document.createElement(tag);
  if (text !== undefined && text !== null) { e.appendChild(document.createTextNode(String(text))); }
  if (cls) { e.className = cls; }
  if (parent) { parent.appendChild(e); }
  return e;
}
function tsImg(parent, url, size) {
  if (!url) {   /* ไม่มีโลโก้ ใช้ธงแทน */
    var f = document.createElement('span');
    f.appendChild(document.createTextNode('\uD83C\uDDF9\uD83C\uDDED'));
    f.style.fontSize = (size * 0.9) + 'rem';
    f.style.marginRight = '0.25rem';
    f.style.verticalAlign = 'middle';
    parent.appendChild(f);
    return f;
  }
  var i = document.createElement('img');
  i.src = url;
  i.setAttribute('alt', '');
  i.style.width = size + 'rem';
  i.style.height = size + 'rem';
  i.style.verticalAlign = 'middle';
  i.style.marginRight = '0.25rem';
  parent.appendChild(i);
  return i;
}
function tsIsOn() {
  try { return localStorage.getItem('thaiFootballOn') !== '0'; } catch (e) { return true; }
}
function tsHHMM(iso) {
  var d = new Date(iso), h = d.getHours(), m = d.getMinutes();
  return (h < 10 ? '0' : '') + h + ':' + (m < 10 ? '0' : '') + m;
}
function tsHex(c) { return String(c || '607d8b').replace('#', '').toLowerCase(); }
function tsInk(hex) {
  var h = tsHex(hex), v = (parseInt(h.substr(0, 2), 16) * 299 + parseInt(h.substr(2, 2), 16) * 587 + parseInt(h.substr(4, 2), 16) * 114) / 1000;
  return v > 150 ? '#111111' : '#ffffff';
}
/* คืน [สีหลัก, สีรอง] ของทีม: away=false ชุดเหย้า · away=true ชุดเยือน จับชื่อแบบตรงก่อน แล้วค่อยจับแบบมีคำตรงกัน */
function tsTeam(name, away) {
  var n = String(name || '').toLowerCase(), k, kl, best = null, list = TS.colors, pick = away ? 'w' : 'h', e = null;
  if (!list) { return ['607d8b', 'ffffff']; }
  for (k in list) {
    if (k.charAt(0) === '_') { continue; }
    kl = k.toLowerCase();
    if (kl === n) { e = list[k]; break; }
    if (!best && n && (kl.indexOf(n) !== -1 || n.indexOf(kl) !== -1)) { best = list[k]; }
  }
  e = e || best;
  return (e && e[pick]) || ['607d8b', 'ffffff'];
}
function tsLoadColors(cb) {
  if (TS.colors) { cb(); return; }
  tsGet('thai-team-colors.json', function (d) { TS.colors = d || {}; cb(); });
}
function tsSaveSeen() {
  try { localStorage.setItem('thaiSportSeen', JSON.stringify(TS.seenList.slice(-300))); } catch (e) {}
}

/* ---------- แจ้งเตือน: แถบเดียวกับผลบอล ลีกหน้าสุด · ทีมเหย้าซ้าย เยือนขวา · ประตูกะพริบสีทีมที่ยิง ---------- */
function tsAlertCell(tr, bg, ink) {
  var td = tr.insertCell(-1);
  td.style.background = bg;
  td.style.color = ink;
  td.style.padding = '0.35rem 0.4rem';
  td.style.textAlign = 'center';
  td.style.verticalAlign = 'middle';
  return td;
}
function tsShowAlert(a) {
  var box = TS.alertBox, wrap, t, tr, c, hc, ac, label, flashCell = null, sideColor, flashTo, flashInk, flashOn = false, n = 0, timer;
  if (!box) { return; }
  wrap = tsEl(box, 'div', '', 'card np-item ts-alert');
  wrap.style.padding = '0';
  wrap.style.overflow = 'hidden';
  wrap.style.cursor = 'pointer';
  if (!a.home) { tsEl(wrap, 'div', a.text, 'np-title'); } else {
    hc = tsTeam(a.home, false);
    ac = tsTeam(a.away, true);
    t = document.createElement('table');
    t.style.width = '100%';
    t.style.borderCollapse = 'collapse';
    tr = t.insertRow(-1);
    /* ช่องแรก: ลีก (โลโก้อยู่หน้าสุด) */
    c = tsAlertCell(tr, '#ffffff', '#111111');
    c.style.width = '22%';
    c.style.fontSize = '0.8rem';
    c.style.textAlign = 'left';
    if (a.league_logo) { tsImg(c, a.league_logo, 1.6); }
    c.appendChild(document.createTextNode(a.league || ''));
    /* เหย้า */
    c = tsAlertCell(tr, '#' + tsHex(hc[0]), tsInk(hc[0]));
    c.style.textAlign = 'left';
    c.style.fontWeight = '800';
    c.style.fontSize = '1.05rem';
    tsImg(c, a.home_logo, 2.2);
    c.appendChild(document.createTextNode(a.home));
    /* สกอร์ */
    c = tsAlertCell(tr, '#111111', '#ffffff');
    c.style.fontWeight = '900';
    c.style.fontSize = '1.3rem';
    c.style.whiteSpace = 'nowrap';
    c.appendChild(document.createTextNode(a.score || ''));
    /* เยือน */
    c = tsAlertCell(tr, '#' + tsHex(ac[0]), tsInk(ac[0]));
    c.style.textAlign = 'right';
    c.style.fontWeight = '800';
    c.style.fontSize = '1.05rem';
    c.appendChild(document.createTextNode(a.away));
    tsImg(c, a.away_logo, 2.2);
    wrap.appendChild(t);
    label = TS_KIND[a.kind] || '';
    if (label) { tsEl(wrap, 'div', label, 'mu').style.padding = '0 0.5rem 0.3rem'; }
    if (a.kind === 'score' && (a.side === 'home' || a.side === 'away')) {
      flashCell = a.side === 'home' ? t.rows[0].cells[1] : t.rows[0].cells[3];
      sideColor = a.side === 'home' ? '#' + tsHex(hc[0]) : '#' + tsHex(ac[0]);
      /* กะพริบสลับกับสีตรงข้าม: สีอ่อนสลับกับดำ สีเข้มสลับกับขาว */
      flashTo = tsInk(sideColor) === '#111111' ? '#111111' : '#ffffff';
      flashInk = tsInk(flashTo);
    }
    if (flashCell) {
      timer = setInterval(function () {
        flashOn = !flashOn;
        n++;
        if (flashOn) { flashCell.style.background = flashTo; flashCell.style.color = flashInk; }
        else { flashCell.style.background = sideColor; flashCell.style.color = tsInk(sideColor); }
        if (n >= TS_FLASH_MS / 400) { clearInterval(timer); flashCell.style.background = sideColor; flashCell.style.color = tsInk(sideColor); }
      }, 400);
    }
  }
  var remove = function () { if (timer) { clearInterval(timer); } if (wrap.parentNode) { wrap.parentNode.removeChild(wrap); } };
  wrap.onclick = remove;
  setTimeout(remove, TS_BANNER_MS);
  while (box.children.length > TS_MAX_BANNERS) { box.removeChild(box.firstChild); }
}
function tsCheckAlerts(d) {
  var list = (d && d.alerts) || [], j, a;
  if (!tsIsOn()) { return; }
  for (j = 0; j < list.length; j++) {
    a = list[j];
    if (TS.seen[a.id]) { continue; }
    TS.seen[a.id] = true;
    TS.seenList.push(a.id);
    if (new Date().getTime() - Date.parse(a.at) > TS_ALERT_TTL_MIN * 60000) { continue; }
    tsShowAlert(a);
  }
  tsSaveSeen();
}

/* ---------- แมตช์: จัดกลุ่มเหมือนหน้ากีฬา (แถบหัวสี + การ์ด) ---------- */
function tsHead(parent, text, g) {
  return tsEl(parent, 'div', text, 'np-gh np-h' + g);
}
function tsMatchCard(parent, m) {
  var hc = tsTeam(m.home, false), ac = tsTeam(m.away, true), card, t, tr, c, live = !!TS_LIVE[m.status], card2 = null;
  card = tsEl(parent, 'div', '', 'card np-item');
  card.style.borderLeftWidth = '0.45rem';
  card.style.borderRightWidth = '0.45rem';
  card.style.borderLeftColor = '#' + tsHex(hc[0]);
  card.style.borderRightColor = '#' + tsHex(ac[0]);
  c = tsEl(card, 'div', '', 'mu');
  c.style.fontSize = '0.8rem';
  if (m.league_logo) { tsImg(c, m.league_logo, 1.2); }
  c.appendChild(document.createTextNode(m.league || ''));
  t = document.createElement('table');
  t.style.width = '100%';
  t.style.borderCollapse = 'collapse';
  tr = t.insertRow(-1);
  c = tr.insertCell(-1); c.style.textAlign = 'left'; c.style.verticalAlign = 'middle';
  tsImg(c, m.home_logo, 2.2);
  tsEl(c, 'span', m.home, 'np-title');
  c = tr.insertCell(-1); c.style.textAlign = 'center'; c.style.fontWeight = '900'; c.style.fontSize = '1.2rem'; c.style.whiteSpace = 'nowrap';
  c.appendChild(document.createTextNode(m.status === 'Not started' ? 'vs' : (m.score || '')));
  c = tr.insertCell(-1); c.style.textAlign = 'right'; c.style.verticalAlign = 'middle';
  tsEl(c, 'span', m.away, 'np-title');
  tsImg(c, m.away_logo, 2.2);
  card.appendChild(t);
  tsEl(card, 'div', tsHHMM(m.date) + ' · ' + m.status + (live ? ' 🔴' : ''), 'np-meta');
  if (m.status && m.status.indexOf('Finished') === 0 && m.id) {
    card2 = tsEl(card, 'div', '', '');
    card.onclick = function () {
      if (card2.getAttribute('data-open')) { card2.innerHTML = ''; card2.removeAttribute('data-open'); return; }
      card2.setAttribute('data-open', '1');
      tsEl(card2, 'div', 'กำลังโหลดเหตุการณ์...', 'mu');
      tsGet(TS_BASE + 'detail/' + m.id + '.json', function (d) {
        card2.innerHTML = '';
        if (!d || !d.events) { tsEl(card2, 'div', 'ไม่มีข้อมูลเหตุการณ์', 'mu'); return; }
        if (!d.events.length) { tsEl(card2, 'div', 'ไม่มีเหตุการณ์', 'mu'); return; }
        for (var j = 0; j < d.events.length; j++) {
          var e = d.events[j];
          tsEl(card2, 'div', e.time + "' " + e.type + ' ' + (e.player || '') + ' (' + (e.team || '') + ')', 'ev');
        }
      });
    };
  }
}
function tsRenderMatches(d) {
  var list = (d && d.matches) || [], live = [], soon = [], done = [], i, body = TS.body;
  for (i = 0; i < list.length; i++) {
    if (TS_LIVE[list[i].status]) { live.push(list[i]); }
    else if (list[i].status === 'Not started') { soon.push(list[i]); }
    else { done.push(list[i]); }
  }
  if (!list.length) { tsEl(body, 'div', 'ไม่มีคู่วันนี้', 'card'); return; }
  if (live.length) { tsHead(body, '🔴 กำลังแข่ง', 0); for (i = 0; i < live.length; i++) { tsMatchCard(body, live[i]); } }
  if (soon.length) { tsHead(body, '⏰ ยังไม่เตะ', 1); for (i = 0; i < soon.length; i++) { tsMatchCard(body, soon[i]); } }
  if (done.length) { tsHead(body, '🏁 จบแล้ว', 2); for (i = 0; i < done.length; i++) { tsMatchCard(body, done[i]); } }
}
function tsRenderTable(d) {
  var box = TS.tableBox, t, row, c, i, j, r, vals, cols = ['ทีม', 'แข่ง', 'ชนะ', 'เสมอ', 'แพ้', 'ได้-เสีย', 'แต้ม'];
  if (!box) { return; }
  box.innerHTML = '';
  if (!d || !d.table || !d.table.length) { tsEl(box, 'div', 'ยังไม่มีตารางคะแนน', 'mu'); return; }
  t = document.createElement('table');
  t.style.width = '100%';
  t.style.borderCollapse = 'collapse';
  t.style.fontSize = '0.95rem';
  row = t.insertRow(-1);
  for (i = 0; i < cols.length; i++) { tsEl(row, 'th', cols[i]).style.textAlign = i === 0 ? 'left' : 'right'; }
  for (j = 0; j < d.table.length; j++) {
    r = d.table[j];
    row = t.insertRow(-1);
    c = row.insertCell(-1);
    c.style.textAlign = 'left';
    tsImg(c, r.logo, 1.4);
    c.appendChild(document.createTextNode((j + 1) + '. ' + r.team));
    vals = [r.played, r.won, r.drawn, r.lost, (r.gd > 0 ? '+' : '') + r.gd, r.points];
    for (i = 0; i < vals.length; i++) {
      c = row.insertCell(-1);
      c.style.textAlign = 'right';
      c.appendChild(document.createTextNode(String(vals[i])));
    }
  }
  box.appendChild(t);
}

function tsLoadAll() {
  if (!TS.root) { return; }
  tsGet(TS_BASE + 'live.json', function (d) {
    if (!TS.root) { return; }
    TS.body.innerHTML = '';
    TS.meta.textContent = d ? 'ข้อมูลเมื่อ ' + tsHHMM(d.updated_at) : 'โหลดข้อมูลไม่สำเร็จ';
    tsRenderMatches(d);
    tsCheckAlerts(d);
  });
  tsGet(TS_BASE + 'standings.json', function (d) { if (TS.root) { tsRenderTable(d); } });
}

/* เรียกตอนเปิดหน้า (pg9 หรือ thai-sport.html) */
function thaiSportMount(root) {
  thaiSportStop();
  if (!root) { return; }
  TS.root = root;
  root.innerHTML = '';
  TS.btn = tsEl(root, 'button', '', 'tg');
  TS.btn.type = 'button';
  var paint = function () {
    TS.btn.textContent = tsIsOn() ? 'แจ้งเตือนเปิดอยู่' : 'แจ้งเตือนปิดอยู่';
    TS.btn.style.cssText = 'font-size:0.9rem;padding:0.3rem 0.7rem;border:0;border-radius:0.6rem;margin:0 0 0.5rem 0;color:#fff;background:' + (tsIsOn() ? '#16a34a' : '#64748b');
  };
  TS.btn.onclick = function () {
    try { localStorage.setItem('thaiFootballOn', tsIsOn() ? '0' : '1'); } catch (e) {}
    paint();
  };
  paint();
  TS.alertBox = tsEl(root, 'div', '', 'ts-alerts');
  TS.meta = tsEl(root, 'small', 'กำลังโหลด...', 'mu');
  TS.body = tsEl(root, 'div', '');
  tsHead(root, '📊 ตารางคะแนน', 3);
  TS.tableBox = tsEl(root, 'div', 'กำลังโหลด...', 'card');
  tsLoadColors(function () { tsLoadAll(); });
  TS.timer = setInterval(tsLoadAll, TS_REFRESH_MS);
}
function thaiSportStop() {
  if (TS.timer) { clearInterval(TS.timer); TS.timer = null; }
  if (TS.root) { TS.root.innerHTML = ''; }
  TS.root = null;
  TS.alertBox = null;
  TS.body = null;
  TS.meta = null;
  TS.tableBox = null;
  TS.btn = null;
}

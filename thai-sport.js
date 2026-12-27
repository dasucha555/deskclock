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
var TS = { dt: null, tbl: null, queue: [], cur: null, audio: null, sound: false, vol: 60, atick: null, root: null, timer: null, colors: null, seen: {}, seenList: [], alertBox: null, body: null, meta: null, btn: null, tabBox: null, tableBox: null, tblBtn: null, tab: 'all', cols: 1, tblHide: false, live: null, standings: null, hist: {}, byId: {} };
var TS_TABS = [['all', 'ทั้งหมด'], ['in', 'สด'], ['pre', 'โปรแกรม'], ['post', 'ผล'], ['tv', '📺 ถ่ายทอดสด']];
var TS_TV_LINKS = [['📺 ตารางถ่ายทอดสดฟุตบอล · Goal Thailand', 'https://www.goal.com/th/ข่าว/โปรแกรมถ่ายทอดสดฟุตบอล-พรีเมียร์ลีก-ไทยลีก-ลาลีกา-บุนเดสลีกา-แชมเปี้ยนส์ลีก-ฯลฯ/1avl5byctg48z1tjl9y0cu9ro2'], ['🔎 ค้นโปรแกรมกีฬา/ถ่ายทอดสดวันนี้ (Google)', 'https://www.google.com/search?q=' + encodeURIComponent('โปรแกรมถ่ายทอดสดกีฬาวันนี้')]];

try {
  TS.seenList = JSON.parse(localStorage.getItem('thaiSportSeen') || '[]');
  for (var tsI = 0; tsI < TS.seenList.length; tsI++) { TS.seen[TS.seenList[tsI]] = true; }
} catch (e) {}

function tsGet(url, cb) {
  if (typeof appState !== 'undefined' && appState.netOff) { cb(null); return; }   /* Net Off: ไม่เรียกเครือข่าย */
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
function tsPad(n) { return (n < 10 ? '0' : '') + n; }
var TS_THAI_MONTHS_SHORT = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
function tsDayKey(d) { return d.getFullYear() + '-' + tsPad(d.getMonth() + 1) + '-' + tsPad(d.getDate()); }
/* วัน+เวลาเริ่มแข่ง เหมือน fbWhen ของ ESPN (วันนี้ / พรุ่งนี้ / วันที่) */
function tsWhen(iso) {
  var d = new Date(iso), k = tsDayKey(d), day;
  if (k === tsDayKey(new Date())) { day = 'วันนี้'; }
  else if (k === tsDayKey(new Date(Date.now() + 86400000))) { day = 'พรุ่งนี้'; }
  else { day = d.getDate() + ' ' + TS_THAI_MONTHS_SHORT[d.getMonth()]; }
  return day + ' ' + tsPad(d.getHours()) + ':' + tsPad(d.getMinutes());
}
/* นับถอยหลัง เหมือน fbCountdown ของ ESPN: แสดงเมื่อเหลือไม่เกิน 24 ชม. */
function tsCountdown(iso) {
  var left = Math.round((Date.parse(iso) - Date.now()) / 60000);
  if (!(left > 0) || left >= 24 * 60) { return ''; }
  return ' · อีก ' + (left >= 60 ? Math.floor(left / 60) + ' ชม. ' : '') + (left % 60) + ' นาที';
}
var TS_STATUS_TH = { 'Finished': 'จบแล้ว', 'Finished after extra time': 'จบแล้ว (ต่อเวลา)', 'Finished after penalties': 'จบแล้ว (จุดโทษ)', 'Postponed': 'เลื่อน', 'Cancelled': 'ยกเลิก', 'Awarded': 'ให้ผล' };
/* ข้อความสถานะบรรทัดล่างการ์ด: ยังไม่แข่ง = วัน/เวลา + นับถอยหลัง · กำลังแข่ง = ● นาที */
function tsStatusText(m) {
  if (m.status === 'Not started') { return tsWhen(m.date) + tsCountdown(m.date); }
  if (m.status === 'Half time') { return 'พักครึ่ง'; }
  if (TS_LIVE[m.status]) { return '● ' + (m.clock != null ? m.clock + "'" : 'กำลังแข่ง'); }
  return TS_STATUS_TH[m.status] || m.status;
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
/* ---------- เสียงเอฟเฟกต์ (เหมือนหน้ากีฬา: ปลุกเสียงเมื่อกดบนจอ) ---------- */
function tsLoadSound() {
  try {
    TS.sound = localStorage.getItem('thaiSportSound') === '1';
    var v = parseInt(localStorage.getItem('thaiSportVol'), 10);
    TS.vol = isNaN(v) ? 60 : v;
  } catch (e) {}
}
/* ปลดล็อกเสียงของเบราว์เซอร์ตอนแตะจอ (เหมือนหน้ากีฬา) */
function tsUnlockIfOn() { if (TS.sound) { tsUnlock(); } }
document.addEventListener('touchend', tsUnlockIfOn, false);
document.addEventListener('click', tsUnlockIfOn, false);
function tsSaveSound() {
  try { localStorage.setItem('thaiSportSound', TS.sound ? '1' : '0'); localStorage.setItem('thaiSportVol', String(TS.vol)); } catch (e) {}
}
function tsUnlock() {
  var C = window.AudioContext || window.webkitAudioContext, s;
  if (!C) { return; }
  try {
    if (!TS.audio) { TS.audio = new C(); }
    if (TS.audio.state === 'suspended' && TS.audio.resume) { TS.audio.resume(); }
    s = TS.audio.createBufferSource();
    s.buffer = TS.audio.createBuffer(1, 1, 22050);
    s.connect(TS.audio.destination);
    if (s.start) { s.start(0); } else { s.noteOn(0); }
  } catch (e) {}
}
function tsGain(at, dur, level) {
  var A = TS.audio, g = A.createGain ? A.createGain() : A.createGainNode(), v = Math.max(0.0001, level * TS.vol / 100);
  g.gain.setValueAtTime(0.0001, at);
  g.gain.linearRampToValueAtTime(v, at + Math.min(0.04, dur / 3));
  g.gain.setValueAtTime(v, at + dur * 0.7);
  g.gain.linearRampToValueAtTime(0.0001, at + dur);
  g.connect(A.destination);
  return g;
}
function tsPlayNode(node, at, dur) {
  if (node.start) { node.start(at); node.stop(at + dur); } else { node.noteOn(at); node.noteOff(at + dur); }
}
function tsTone(freq, at, dur, level, type) {
  var o = TS.audio.createOscillator();
  o.type = type || 'sine';
  o.frequency.value = freq;
  o.connect(tsGain(at, dur, level));
  tsPlayNode(o, at, dur);
}
function tsWhistle(at, dur) { tsTone(2750, at, dur, 0.35); tsTone(2900, at, dur, 0.35); }
function tsCrowd(at, dur) {
  var A = TS.audio, len = Math.floor(A.sampleRate * dur), buf = A.createBuffer(1, len, A.sampleRate), data = buf.getChannelData(0), i, last = 0, s;
  for (i = 0; i < len; i++) { last = last * 0.85 + (Math.random() * 2 - 1) * 0.15; data[i] = last * 4; }
  s = A.createBufferSource();
  s.buffer = buf;
  s.connect(tsGain(at, dur, 0.7));
  tsPlayNode(s, at, dur);
}
function tsSound(kind) {
  if (!TS.sound || !TS.audio || !TS.vol) { return; }
  try {
    var t = TS.audio.currentTime + 0.05;
    if (kind === 'kickoff') { tsWhistle(t, 0.7); }
    else if (kind === 'half') { tsWhistle(t, 0.35); tsWhistle(t + 0.5, 0.7); }
    else if (kind === 'full') { tsWhistle(t, 0.3); tsWhistle(t + 0.45, 0.3); tsWhistle(t + 0.9, 1.1); }
    else if (kind === 'goal') {
      tsCrowd(t, 3);
      tsTone(523, t, 0.18, 0.3, 'square'); tsTone(659, t + 0.2, 0.18, 0.3, 'square'); tsTone(784, t + 0.4, 0.5, 0.3, 'square');
    }
  } catch (e) {}
}

/* ---------- แจ้งเตือน: แถบเดียวบนสุด เรียงคิวทีละอัน (เหมือน #fb-page-alert) ---------- */
function tsAlertEvent() { return (typeof CFG !== 'undefined' && CFG.alertEventSec) || 8; }
function tsAlertSplit() { return (typeof CFG !== 'undefined' && CFG.alertSplitSec) || 10; }
/* ⚠ แจ้งเตือนคู่กัน: football.js fbAlertTick (คิวแบบเดียวกันใน sport.js) ดีไซน์เดียวกัน (คิว เวลา การกระพริบ การแสดงผล)
   แก้ตรงนี้ต้องแก้ football.js fbAlertTick (คิวแบบเดียวกันใน sport.js) ด้วย และเลขเวอร์ชันต้องเพิ่มเหมือนกัน · ดูตารางใน README หัวข้อ "แจ้งเตือนคู่กัน" */
var TS_ENGINE = sportAlertEngine({
  eventMs: function () { return tsAlertEvent() * 1000; },
  splitMs: function () { return tsAlertSplit() * 1000; },
  paint: function (c, flashOn) { tsPaintBar(c, flashOn); },
  show: function (c) { tsShowBar(c); },
  hide: function () { tsHideBar(); },
  sound: function (kind) { tsSound(kind); }
});
function tsEnqueue(a) {
  TS_ENGINE.push({ kind: a.kind === 'score' ? 'goal' : a.kind, a: a });
}
function tsCheckAlerts(d) {
  var list = (d && d.alerts) || [], j, a;
  if (!tsIsOn()) { return; }
  for (j = 0; j < list.length; j++) {
    a = list[j];
    if (TS.seen[a.id]) { continue; }
    TS.seen[a.id] = true;
    TS.seenList.push(a.id);
    var at = Date.parse(a.at);
    if (isNaN(at) || new Date().getTime() - at > TS_ALERT_TTL_MIN * 60000) { continue; }
    tsEnqueue(a);
  }
  tsSaveSeen();
}
/* ⚠ แจ้งเตือนคู่กัน: football.js fbBarHtml ดีไซน์เดียวกัน (คิว เวลา การกระพริบ การแสดงผล)
   แก้ตรงนี้ต้องแก้ football.js fbBarHtml ด้วย และเลขเวอร์ชันต้องเพิ่มเหมือนกัน · ดูตารางใน README หัวข้อ "แจ้งเตือนคู่กัน" */
function tsBarHtml(it) {
  var a = it.a, hc = tsTeam(a.home, false), ac = tsTeam(a.away, true), mark, side, lg = '<div class="fb-sub mu">' + tsEsc(a.league || '') + '</div>';
  if (it.kind !== 'goal') {
    mark = it.kind === 'kickoff' ? '\u25B6' : (it.kind === 'half' ? '\u23F8' : '\uD83C\uDFC1');
    return '<table class="fb-row fb-split"><tr>' +
      '<td class="fb-half l" style="background:#' + tsHex(hc[0]) + ';">' + tsLogoHtml(a.home_logo, a.home, hc[0]) + '</td>' +
      '<td class="fb-mid"><span class="fb-ico">' + mark + '</span> <span class="fb-num">' + tsEsc(a.score) + '</span></td>' +
      '<td class="fb-half r" style="background:#' + tsHex(ac[0]) + ';">' + tsLogoHtml(a.away_logo, a.away, ac[0]) + '</td></tr></table>' + lg;
  }
  side = a.side === 'away' ? a.away : a.home;
  return '<table class="fb-row"><tr><td class="fb-ico">\u26BD</td><td class="fb-who"><div>ประตู · ' + tsEsc(side) + '</div></td>' +
    '<td class="fb-num">' + tsEsc(a.score) + '</td></tr></table>' + lg;
}
/* ⚠ แจ้งเตือนคู่กัน: football.js fbPaint ดีไซน์เดียวกัน (คิว เวลา การกระพริบ การแสดงผล)
   แก้ตรงนี้ต้องแก้ football.js fbPaint ด้วย และเลขเวอร์ชันต้องเพิ่มเหมือนกัน · ดูตารางใน README หัวข้อ "แจ้งเตือนคู่กัน" */
function tsPaintBar(c, flashOn) {
  var a = c.item.a, el = TS.alertBox, hc, ac, goal = c.item.kind === 'goal', homeSide = a.side !== 'away', bg = '', flash, sideCol;
  if (!el) { return; }
  hc = tsTeam(a.home, false); ac = tsTeam(a.away, true);
  sideCol = '#' + tsHex(homeSide ? hc[0] : ac[0]);
  flash = tsInk(sideCol) === '#ffffff' ? '#111111' : '#ffffff';   /* ชุดขาวกระพริบกับสีดำ */
  if (goal) { bg = flashOn ? flash : sideCol; }
  el.className = 'fb-bar big-panel fb-one' + (goal ? ' fb-goal' : ' fb-plain') + (goal ? '' : ' fb-full');
  el.style.backgroundColor = bg;
  el.style.color = goal ? tsInk(bg) : '';
  el.style.borderLeftColor = goal && homeSide ? '#' + tsHex(hc[0]) : 'transparent';
  el.style.borderRightColor = goal && !homeSide ? '#' + tsHex(ac[0]) : 'transparent';
}
function tsShowBar(c) {
  if (!TS.alertBox) { return; }
  TS.alertBox.innerHTML = tsBarHtml(c.item);
  TS.alertBox.style.display = 'block';
  tsPaintBar(c, false);
  TS.alertBox.onclick = function () { tsHideBar(); };
}
function tsHideBar() {
  TS_ENGINE.state.cur = null;
  if (TS.alertBox) { TS.alertBox.style.display = 'none'; TS.alertBox.innerHTML = ''; }
}
/* ทุก 0.5 วินาที: ประตูกระพริบสีทีม แล้วเปลี่ยนแถบตามเวลาที่ตั้งไว้ */
/* เรียกทุก 0.5 วินาที (ดูตัวจัดการคิวใน sport.js) */
function tsAlertTick() {
  TS_ENGINE.tick();
}
function tsTest(kind) {
  if (!TS.sound) { TS.sound = true; tsSaveSound(); }
  tsUnlock();
  tsEnqueue({ id: 'test' + Date.now(), at: new Date().toISOString(), kind: kind, home: 'ทดสอบ เหย้า', away: 'ทดสอบ เยือน',
              home_logo: '', away_logo: '', score: '1-0', side: 'home', league: 'ทดสอบ' });
  if (TS_ENGINE.state.cur) { TS_ENGINE.state.cur.start = 0; TS_ENGINE.state.cur.steady = true; }   /* ให้แสดงทันที */
  tsPaintSettings();
}
/* แผงตั้งค่า (เหมือนหน้ากีฬา): แจ้งเตือน เสียง ระดับเสียง และปุ่มลองเสียง */
function tsPaintSettings() {
  var box = TS.setBox, row, i, inp, pairs;
  if (!box) { return; }
  box.innerHTML = '';
  function opt(label, checked, fn) {
    var l = tsEl(box, 'label', '', 'fb-opt'), c = document.createElement('input');
    c.type = 'checkbox'; c.checked = checked; c.onclick = fn;
    l.appendChild(c); l.appendChild(document.createTextNode(label));
  }
  opt('แสดงแจ้งเตือนบอลไทย', tsIsOn(), function () {
    try { localStorage.setItem('thaiFootballOn', tsIsOn() ? '0' : '1'); } catch (e) {}
    if (TS.btn) { TS.btn.textContent = tsIsOn() ? 'แจ้งเตือนเปิดอยู่' : 'แจ้งเตือนปิดอยู่'; TS.btn.className = 'btn' + (tsIsOn() ? ' btn-p' : ''); }
    tsPaintSettings();
  });
  tsEl(box, 'div', 'เสียงเอฟเฟกต์ (เริ่มเกม · จบครึ่ง · หมดเวลา · ประตู)', 'fb-head');
  opt('เปิดเสียง', TS.sound, function () { TS.sound = !TS.sound; tsSaveSound(); tsUnlock(); tsPaintSettings(); });
  row = tsEl(box, 'div', 'ระดับเสียง ', 'fb-vol');
  inp = document.createElement('input');
  inp.type = 'range'; inp.min = '0'; inp.max = '100'; inp.step = '10'; inp.value = String(TS.vol);
  inp.onchange = function () { TS.vol = parseInt(inp.value, 10) || 0; tsSaveSound(); tsPaintSettings(); };
  row.appendChild(inp);
  tsEl(row, 'b', TS.vol + '%');
  row = tsEl(box, 'div', '', 'actions');
  pairs = [['kickoff', 'ลองเริ่มเกม'], ['half', 'ลองจบครึ่ง'], ['full', 'ลองหมดเวลา'], ['goal', 'ลองประตู']];
  for (i = 0; i < pairs.length; i++) {
    (function (pr) {
      var b = tsEl(row, 'button', pr[1], 'btn');
      b.type = 'button';
      b.onclick = function () { tsTest(pr[0]); };
    })(pairs[i]);
  }
}

/* ---------- แมตช์: จัดกลุ่มเหมือนหน้ากีฬา (แถบหัวสี + การ์ด) ---------- */
function tsHead(parent, text, g) {
  return tsEl(parent, 'div', text, 'fb-head');
}
/* ปุ่มเลือก: ไฮไลต์ตัวที่เลือก */
function tsBtn(parent, label, on, fn) {
  var b = tsEl(parent, 'button', label);
  b.type = 'button';
  b.className = 'btn' + (on ? ' btn-p' : '');
  b.onclick = fn;
  return b;
}
function tsSaveView() {
  try {
    localStorage.setItem('thaiSportTab', TS.tab);
    localStorage.setItem('thaiSportCols', String(TS.cols));
    localStorage.setItem('thaiSportTblHide', TS.tblHide ? '1' : '0');
  } catch (e) {}
}
function tsLoadView() {
  try {
    var t = localStorage.getItem('thaiSportTab'), c = localStorage.getItem('thaiSportCols'), h = localStorage.getItem('thaiSportTblHide');
    if (t) { TS.tab = t; }
    if (c) { TS.cols = Number(c) || 1; }
    TS.tblHide = h === '1';
  } catch (e) {}
}
function tsPaintTabs() {
  var i, box = TS.tabBox, row, b;
  if (!box) { return; }
  box.innerHTML = '';
  box.className = 'fb-tabs';
  for (i = 0; i < TS_TABS.length; i++) {
    (function (t) {
      b = tsEl(box, 'button', t[1], 'btn' + (TS.tab === t[0] ? ' btn-p' : ''));
      b.type = 'button';
      b.onclick = function () { TS.tab = t[0]; tsSaveView(); tsPaintTabs(); tsPaintBody(); };
    })(TS_TABS[i]);
  }
  row = tsEl(box, 'span', '', 'fb-colbtns');
  row.appendChild(document.createTextNode('คอลัมน์ '));
  for (i = 1; i <= 3; i++) {
    (function (n) {
      b = tsEl(row, 'button', String(n), 'btn' + (TS.cols === n ? ' btn-p' : ''));
      b.type = 'button';
      b.onclick = function () { TS.cols = n; tsSaveView(); tsPaintTabs(); tsPaintBody(); };
    })(i);
  }
}
/* ลำดับในตารางคะแนน (จากไฟล์เดิม ไม่เรียก API เพิ่ม) · กดเลขลำดับเพื่อเปิดตาราง */
/* โซนตามอันดับ (สีเดียวกับหน้ากีฬา): z1 แชมป์ · z3 ตกชั้น · z0 ไม่มีผล (ส้ม) · ปรับจำนวนได้ที่นี่ */
var TS_ZONE_TOP = 1;      /* อันดับต้นตารางที่เป็นโซนแชมป์ */
var TS_ZONE_BOTTOM = 2;   /* อันดับท้ายตารางที่เป็นโซนตกชั้น */
function tsRankOf(name) {
  var rows = TS.standings && TS.standings.table, n = String(name || '').toLowerCase(), i;
  if (!rows) { return 0; }
  for (i = 0; i < rows.length; i++) { if (String(rows[i].team || '').toLowerCase() === n) { return i + 1; } }
  return 0;
}
function tsZoneOf(rank) {
  var total = TS.standings && TS.standings.table ? TS.standings.table.length : 0;
  if (!rank || !total) { return 'z0'; }
  if (rank <= TS_ZONE_TOP) { return 'z1'; }
  if (rank > total - TS_ZONE_BOTTOM) { return 'z3'; }
  return 'z0';
}
function tsShowTable() {
  var el = TS.tbl;
  if (!el) {
    el = document.createElement('div');
    el.style.cssText = 'display:none;position:fixed;left:0;right:0;bottom:0;max-height:75%;overflow-y:auto;-webkit-overflow-scrolling:touch;z-index:35;padding:0.6rem;box-sizing:border-box;';
    document.body.appendChild(el);
    TS.tbl = el;
  }
  el.style.background = getComputedStyle(document.body).backgroundColor;
  el.style.display = 'block';
  tsPaintTable();
}
function tsHideTable() { if (TS.tbl) { TS.tbl.style.display = 'none'; } }
/* ตารางคะแนนแบบ overlay (เหมือน #fb-table ของหน้ากีฬา) */
function tsPaintTable() {
  var el = TS.tbl, rows = (TS.standings && TS.standings.table) || [], head, cb, t, tr, td, i, r, hdr = ['#', 'ทีม', 'แข่ง', 'ได้-เสีย', 'แต้ม'];
  if (!el || el.style.display !== 'block') { return; }
  el.innerHTML = '';
  head = tsEl(el, 'div', '', 'fb-table-head');
  cb = tsEl(head, 'button', 'ปิด', 'btn');
  cb.type = 'button';
  cb.onclick = tsHideTable;
  tsEl(head, 'b', ' ตารางคะแนน · ลีก 1 ไทย');
  if (!rows.length) { tsEl(el, 'div', 'ยังไม่มีตารางคะแนน', 'mu'); return; }
  t = document.createElement('table');
  t.style.width = '100%';
  t.style.borderCollapse = 'collapse';
  tr = t.insertRow(-1);
  for (i = 0; i < hdr.length; i++) {
    td = tsEl(tr, 'th', hdr[i]);
    td.style.cssText = 'padding:0.3rem 0.25rem;text-align:' + (i === 1 ? 'left' : 'center') + ';border-bottom:1px solid rgba(128,128,128,0.25);white-space:nowrap;';
  }
  for (i = 0; i < rows.length; i++) {
    r = rows[i];
    tr = t.insertRow(-1);
    td = tr.insertCell(-1);
    td.className = tsZoneOf(i + 1);
    td.textContent = String(i + 1);
    td.style.cssText = 'padding:0.3rem 0.25rem;text-align:center;border-bottom:1px solid rgba(128,128,128,0.25);white-space:nowrap;';
    td = tr.insertCell(-1);
    td.style.cssText = 'padding:0.3rem 0.25rem;text-align:left;border-bottom:1px solid rgba(128,128,128,0.25);white-space:nowrap;';
    td.innerHTML = tsLogoHtml(r.logo, r.team, tsTeam(r.team, false)[0]) + ' ' + tsEsc(r.team);
    [r.played, (r.gd > 0 ? '+' : '') + r.gd, r.points].forEach(function (v, k) {
      td = tr.insertCell(-1);
      td.style.cssText = 'padding:0.3rem 0.25rem;text-align:center;border-bottom:1px solid rgba(128,128,128,0.25);white-space:nowrap;';
      if (k === 2) { td.innerHTML = '<b>' + tsEsc(v) + '</b>'; } else { td.textContent = String(v); }
    });
  }
  el.appendChild(t);
}
/* ป้ายอันดับบนโลโก้ (HTML) · ไม่มีอันดับ = ไม่แสดง */
function tsRankHtml(name) {
  var r = tsRankOf(name);
  if (!r) { return ''; }
  return '<b class="fb-rank ' + tsZoneOf(r) + '" onclick="event.stopPropagation();tsShowTable()">' + r + '</b>';
}
/* แถวเหตุการณ์แบบเดียวกับหน้ากีฬา: ฝั่งเหย้าชิดซ้าย เยือนชิดขวา สีขอบตามทีม ไอคอนประตู/การ์ด และบรรทัดผู้จ่ายบอล (ใช้ข้อมูลที่มีอยู่แล้ว ไม่ดึงเพิ่ม) */
function tsGap(a, b) {
  function v(c, i) { return parseInt(c.substr(i, 2), 16); }
  var rm = (v(a, 0) + v(b, 0)) / 2, r = v(a, 0) - v(b, 0), g = v(a, 2) - v(b, 2), bl = v(a, 4) - v(b, 4);
  return Math.sqrt((2 + rm / 256) * r * r + 4 * g * g + (2 + (255 - rm) / 256) * bl * bl);
}
/* ถ้าสีเยือนใกล้สีเหย้าเกินไป ใช้สีรองของทีมเยือน หรือสีสำรอง (เหมือน fbFixColors ของหน้ากีฬา) */
function tsPair(hc, ac) {
  var cands = [ac, [ac[1], ac[0]], ['263238', 'ffffff'], ['fdd835', '111111'], ['1565c0', 'ffffff']], i;
  for (i = 0; i < cands.length; i++) { if (tsGap(hc[0], cands[i][0]) >= 150) { return cands[i]; } }
  return ac;
}
function tsEvRow(parent, e, m) {
  var type = String(e.type || '').toLowerCase(), isAway = !!(e.team && m.away && e.team === m.away),
      side = isAway ? tsTeam(m.away, true) : tsTeam(m.home, false), icon, cells, wrap,
      isGoal = type === 'goal' || type.indexOf('goal') === 0,
      assist = isGoal && e.assist ? e.assist : '',
      logo = tsLogoHtml(isAway ? m.away_logo : m.home_logo, isAway ? m.away : m.home, side[0]);
  if (isGoal) { icon = '\u26BD'; }
  else if (type.indexOf('yellow') !== -1) { icon = '<span class="fb-card y"></span>'; }
  else if (type.indexOf('red') !== -1) { icon = '<span class="fb-card r"></span>'; }
  else if (type.indexOf('substitution') !== -1) { icon = '\uD83D\uDD04'; }
  else if (type.indexOf('miss') !== -1) { icon = '\u274C'; }
  else { icon = '\u2022'; }
  cells = ['<td class="fb-min">' + tsEsc(e.time ? e.time + "'" : '') + '</td>',
           '<td class="fb-lg">' + logo + '</td>',
           '<td class="fb-ico">' + icon + '</td>',
           '<td class="fb-who"><div>' + tsEsc(e.player || '') + '</div>' +
           (assist ? '<div class="fb-ast">\u2190 ' + tsEsc(assist) + '</div>' : '') + '</td>'];
  if (isAway) { cells.reverse(); }
  wrap = tsEl(parent, 'div', '', 'fb-ev');
  wrap.innerHTML = '<table class="fb-row' + (isAway ? ' fb-away' : '') + '"><tr>' + cells.join('') + '</tr></table>';
}

/* ---------- รูปแบบการแสดงผลเดียวกับหน้ากีฬา (คลาส fb-* จาก style.css) ---------- */
function tsEsc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
/* โลโก้: วงสีทีม + ตัวย่อ แล้วทับด้วยรูปโลโก้ (เหมือน fbLogo ของหน้ากีฬา) */
function tsLogoHtml(url, name, color) {
  var c = '#' + tsHex(color), ab = String(name || '?').replace(/[^A-Za-z0-9\u0E00-\u0E7F]/g, '').substr(0, 3).toUpperCase();
  var img = url ? '<img alt="" src="' + tsEsc(url) + '" onerror="this.style.display=\'none\'">' : '';
  return '<span class="fb-logo" style="background:' + c + ';color:' + tsInk(color) + ';"><i>' + tsEsc(ab) + '</i>' + img + '</span>';
}
/* บรรทัดทีม: เหย้าซ้าย เยือนขวา สกอร์กลาง (เหมือน fbLineHtml) */
/* บรรทัดทีม: ใช้ตัวประกอบกลางของ sport.js (เหย้า = โลโก้แล้วอันดับ · เยือน = อันดับแล้วโลโก้) */
function tsLineHtml(m, hc, ac, stk) {
  var sc = m.status === 'Not started' ? 'vs' : (m.score || '');
  return sportLineHtml(
    { name: tsEsc(m.home), logo: tsLogoHtml(m.home_logo, m.home, hc[0]) + tsRankHtml(m.home) },
    { name: tsEsc(m.away), logo: tsRankHtml(m.away) + tsLogoHtml(m.away_logo, m.away, ac[0]) },
    tsEsc(sc), stk);
}
function tsGridHtml(items, cols) { return sportGridHtml(items, cols); }
/* หน้ารายละเอียดแมตช์ (เหมือน #fb-detail ของหน้ากีฬา): ซ้อนเต็มจอ ลอยอยู่บน body */
function tsEnsureDetail() {
  if (TS.dt) { return TS.dt; }
  var d = document.createElement('div');
  d.style.cssText = 'display:none;position:fixed;left:0;top:0;right:0;bottom:0;z-index:34;overflow-y:auto;-webkit-overflow-scrolling:touch;padding:0.6rem;box-sizing:border-box;';
  document.body.appendChild(d);
  TS.dt = d;
  return d;
}
function tsCloseDetail() {
  if (TS.dt) { TS.dt.style.display = 'none'; TS.dt.innerHTML = ''; }
}
function tsOpenDetail(m) {
  var d = tsEnsureDetail(), bar, b, hc, ac, head, body;
  d.style.background = getComputedStyle(document.body).backgroundColor;
  d.innerHTML = '';
  bar = tsEl(d, 'div', '', 'fbd-bar');
  b = tsEl(bar, 'button', '\u2039 กลับหน้าผลบอล', 'btn btn-p');
  b.type = 'button';
  b.onclick = tsCloseDetail;
  hc = tsTeam(m.home, false);
  ac = tsPair(hc, tsTeam(m.away, true));
  head = tsEl(d, 'div', '', 'card fb-match');
  head.style.setProperty('border-left-color', '#' + tsHex(hc[0]), 'important');
  head.style.setProperty('border-right-color', '#' + tsHex(ac[0]), 'important');
  head.innerHTML = tsLineHtml(m, hc, ac, false) + '<div class="fb-sub mu">' + tsEsc(m.status + ' · ' + (m.league || '')) + '</div>';
  body = tsEl(d, 'div', '');
  if (m.status === 'Not started') {
    tsEl(body, 'div', 'ยังไม่มีเหตุการณ์', 'card fb-match mu');
  } else {
    tsEl(body, 'div', 'กำลังโหลดเหตุการณ์...', 'mu');
    tsGet(TS_BASE + 'detail/' + m.id + '.json', function (x) {
      body.innerHTML = '';
      tsDetailBody(body, x, m);
    });
  }
  d.style.display = 'block';
  d.scrollTop = 0;
}
/* ---------- รายละเอียดคู่แบบบรรยายเกม: ไฮไลต์ประตู แล้วลำดับเหตุการณ์ทั้งเกม (สีทีม) ---------- */
function tsMinNum(t) {
  var p = String(t == null ? '' : t).split('+');
  return (parseInt(p[0], 10) || 0) + (p[1] ? (parseInt(p[1], 10) || 0) / 100 : 0);
}
function tsEvKind(e) {
  var type = String(e.type || '').toLowerCase();
  if (type.indexOf('goal') === 0 || type.indexOf('penalty scored') !== -1) { return 'goal'; }
  if (type.indexOf('yellow') !== -1) { return 'yellow'; }
  if (type.indexOf('red') !== -1) { return 'red'; }
  if (type.indexOf('substitution') !== -1) { return 'sub'; }
  if (type.indexOf('miss') !== -1) { return 'miss'; }
  return 'other';
}
function tsEvIcon(kind) {
  if (kind === 'goal') { return '\u26BD'; }
  if (kind === 'yellow') { return '<span class="fb-card y"></span>'; }
  if (kind === 'red') { return '<span class="fb-card r"></span>'; }
  if (kind === 'sub') { return '\uD83D\uDD04'; }
  if (kind === 'miss') { return '\u274C'; }
  return '\u2022';
}
function tsEvSide(e, m) {
  var isAway = !!(e.team && m.away && e.team === m.away);
  return { away: isAway, color: (isAway ? tsTeam(m.away, true) : tsTeam(m.home, false))[0], logo: isAway ? m.away_logo : m.home_logo, name: isAway ? m.away : m.home };
}
function tsDetailBody(body, x, m) {
  var ev = ((x && x.events) || []).slice(), i, e, s, goals = [], row, when;
  body.innerHTML = '';
  if (!ev.length) {
    tsEl(body, 'div', TS_LIVE[m.status] ? 'ยังไม่มีเหตุการณ์ · อัปเดตทุก 15 นาที' : 'ไม่มีเหตุการณ์', 'mu');
    return;
  }
  ev.sort(function (a, b) { return tsMinNum(a.time) - tsMinNum(b.time); });
  for (i = 0; i < ev.length; i++) { if (tsEvKind(ev[i]) === 'goal') { goals.push(ev[i]); } }
  if (goals.length) {
    tsHead(body, 'ไฮไลต์ประตู', 0);
    for (i = 0; i < goals.length; i++) {
      e = goals[i]; s = tsEvSide(e, m);
      row = tsEl(body, 'div', '', 'ts-ev-row ts-ev-goal' + (s.away ? ' away' : ''));
      row.style.borderColor = '#' + tsHex(s.color);
      row.innerHTML = '<span class="ts-min">' + tsEsc((e.time || '') + "'") + '</span>' + tsLogoHtml(s.logo, s.name, s.color) +
        '<span class="ts-txt"><b>\u26BD ' + tsEsc(e.player || '') + '</b>' +
        (e.assist ? '<br><small>\u2190 ' + tsEsc(e.assist) + '</small>' : '') + '</span>';
    }
  }
  tsHead(body, 'บรรยายเกม', 0);
  for (i = 0; i < ev.length; i++) {
    e = ev[i]; s = tsEvSide(e, m);
    row = tsEl(body, 'div', '', 'ts-ev-row' + (s.away ? ' away' : '') + (tsEvKind(e) === 'goal' ? ' ts-ev-goal' : ''));
    row.style.borderColor = '#' + tsHex(s.color);
    row.innerHTML = '<span class="ts-min">' + tsEsc((e.time || '') + "'") + '</span>' + '<span class="ts-lg">' + tsLogoHtml(s.logo, s.name, s.color) + '</span>' + '<span class="ts-ico">' + tsEvIcon(tsEvKind(e)) + '</span>' +
      '<span class="ts-txt">' + tsEsc(e.player || '') + (e.type && tsEvKind(e) === 'other' ? ' · ' + tsEsc(e.type) : '') + '</span>';
  }
  when = x && x.updated_at ? 'อัปเดตเมื่อ ' + tsHHMM(x.updated_at) + (x.live ? ' · ดึงซ้ำทุก 15 นาที' : '') : '';
  if (when) { tsEl(body, 'small', when, 'mu'); }
}
/* การ์ดแมตช์ของหน้าบอลไทย (HTML): ประกอบด้วยตัวเดียวกับ ESPN ใน sport.js · แตะเพื่อเปิดรายละเอียด */
function tsMatchHtml(m) {
  var hc = tsTeam(m.home, false), ac = tsPair(hc, tsTeam(m.away, true)), id = String(m.id || '');
  if (id) { TS.byId[id] = m; }
  var ev = m.status === 'Not started' ? '' : tsEventsHtml(m);
  return sportCardHtml({
    homeColor: '#' + tsHex(hc[0]), awayColor: '#' + tsHex(ac[0]), after: ev,
    onclick: id ? "tsOpenById('" + id + "')" : '',
    line: tsLineHtml(m, hc, ac, TS.cols > 1),
    sub: tsEsc(tsStatusText(m) + ' · ' + (m.league || '')),
    more: id ? "tsOpenById('" + id + "')" : null
  });
}
function tsOpenById(id) { if (TS.byId[id]) { tsOpenDetail(TS.byId[id]); } }
/* แสดงรายการแข่งตามแท็บและจำนวนคอลัมน์ */
function tsPaintBody() {
  var body = TS.body, list = (TS.live && TS.live.matches) || [], shown = [], live = [], soon = [], done = [], i, g, hkeys, hk, hcount = 0, k, sections;
  if (!body) { return; }
  body.innerHTML = '';
  if (TS.tab === 'tv') {
    for (i = 0; i < TS_TV_LINKS.length; i++) {
      (function (l) {
        var a = tsEl(body, 'a', l[0], 'card fb-match');
        a.href = l[1]; a.target = '_blank'; a.rel = 'noopener';
        a.style.display = 'block'; a.style.textDecoration = 'none'; a.style.color = 'inherit';
      })(TS_TV_LINKS[i]);
    }
    return;
  }
  for (i = 0; i < list.length; i++) {
    if (TS.tab === 'in' && !TS_LIVE[list[i].status]) { continue; }
    if (TS.tab === 'pre' && list[i].status !== 'Not started') { continue; }
    if (TS.tab === 'post' && (TS_LIVE[list[i].status] || list[i].status === 'Not started')) { continue; }
    shown.push(list[i]);
  }
  hkeys = tsHistKeys();
  for (k = 0; k < hkeys.length; k++) { hcount += (TS.hist[hkeys[k]] || []).length; }
  body.className = 'sport-list fb-c' + TS.cols;
  if (!shown.length && !(hcount && (TS.tab === 'all' || TS.tab === 'post'))) {
    tsEl(body, 'div', list.length ? 'ไม่มีคู่ในหมวดนี้' : 'ไม่มีคู่วันนี้', 'card fb-match mu');
    return;
  }
  for (i = 0; i < shown.length; i++) {
    if (TS_LIVE[shown[i].status]) { live.push(shown[i]); }
    else if (shown[i].status === 'Not started') { soon.push(shown[i]); }
    else { done.push(shown[i]); }
  }
  TS.byId = {};
  sections = [{ title: 'กำลังแข่ง', items: live.map(tsMatchHtml) }, { title: 'โปรแกรมถัดไป', items: soon.map(tsMatchHtml) }, { title: 'ผลการแข่งขัน', items: done.map(tsMatchHtml) }];
  if (TS.tab === 'all' || TS.tab === 'post') {
    for (g = 0; g < hkeys.length; g++) {
      hk = TS.hist[hkeys[g]] || [];
      sections.push({ title: 'ย้อนหลัง \u00B7 ' + hkeys[g], items: hk.map(tsMatchHtml) });
    }
  }
  body.innerHTML = sportSectionsHtml(sections, TS.cols);
}
/* วางการ์ดลงตารางตามจำนวนคอลัมน์ (เหมือน fbGridHtml ของหน้ากีฬา) */
/* วันย้อนหลัง 3 วัน ตามเวลาไทย (ไม่รวมวันนี้) ใกล้สุดก่อน */
function tsHistKeys() {
  var out = [], k, d, p;
  for (k = 1; k <= 3; k++) {
    d = new Date(Date.now() + 7 * 3600000 - k * 86400000);
    p = function (n) { return (n < 10 ? '0' : '') + n; };
    out.push(d.getUTCFullYear() + '-' + p(d.getUTCMonth() + 1) + '-' + p(d.getUTCDate()));
  }
  return out;
}
function tsRenderTable(d) { tsPaintTable(); }
/* เหตุการณ์ของแมตช์ที่กำลังแข่งหรือจบแล้ว (จาก detail/{id}.json) ใช้แสดงในการ์ดเหมือนหน้า ESPN */
function tsLoadEvents() {
  var list = (TS.live && TS.live.matches) || [], i, m, todo = [];
  TS.details = TS.details || {};
  for (i = 0; i < list.length; i++) {
    m = list[i];
    if (m.status === 'Not started' || !m.id) { continue; }
    if (m.status === 'Finished' || m.status === 'Finished after extra time' || m.status === 'Finished after penalties') {
      if (TS.details[m.id] && TS.details[m.id].final) { continue; }   /* จบแล้วดึงครั้งเดียว */
    }
    todo.push(m);
  }
  if (!todo.length) { return; }
  var left = todo.length;
  todo.forEach(function (m) {
    tsGet(TS_BASE + 'detail/' + m.id + '.json', function (x) {
      if (x && x.events) { TS.details[m.id] = { events: x.events, final: m.status.indexOf('Finished') === 0 }; }
      if (--left === 0 && TS.root) { tsPaintBody(); }
    });
  });
}
function tsEventsHtml(m) {
  var det = TS.details && TS.details[m.id], list = det && det.events, html = '', i, e, sd, kind, who;
  if (!list || !list.length) { return ''; }
  for (i = 0; i < list.length; i++) {
    e = list[i];
    if (!e.team) { continue; }
    sd = tsEvSide(e, m);
    kind = tsEvKind(e);
    who = tsEsc(kind === 'goal' ? tsSurname(e.player || sd.name) : (e.player || sd.name));
    if (e.assist && kind === 'goal') { who += ' <small class="mu">(' + tsEsc(tsSurname(e.assist)) + ')</small>'; }
    html += '<div class="' + (sd.away ? 'ev-away' : 'ev-home') + '" style="border-color:#' + tsHex(sd.color) + ';">' +
            tsEsc((e.time || '') + "'") + ' <span class="fb-ico">' + tsEvIcon(kind) + '</span> ' + who + '</div>';
  }
  return html ? '<div class="fb-ev">' + html + '</div>' : '';
}
function tsSurname(n) { var s = String(n || '').trim(), i = s.indexOf(' '); return i < 0 ? s : s.substr(i + 1); }
function tsLoadAll() {
  if (!TS.root) { return; }
  tsGet(TS_BASE + 'live.json', function (d) {
    if (!TS.root) { return; }
    TS.live = d;
    TS.meta.textContent = d ? 'ข้อมูลเมื่อ ' + tsHHMM(d.updated_at) : 'โหลดข้อมูลไม่สำเร็จ';
    tsPaintBody();
    tsCheckAlerts(d);
  });
  tsGet(TS_BASE + 'standings.json', function (d) {
    if (!TS.root) { return; }
    TS.standings = d;
    tsRenderTable(d);
  });
  tsLoadEvents();
  var keys = tsHistKeys(), j;
  for (j = 0; j < keys.length; j++) {
    (function (key) {
      tsGet(TS_BASE + 'days/' + key + '.json', function (d) {
        if (!TS.root) { return; }
        TS.hist[key] = d || [];
        tsPaintBody();
      });
    })(keys[j]);
  }
}

/* เรียกตอนเปิดหน้า (pg9 หรือ thai-sport.html) */
function thaiSportMount(root) {
  thaiSportStop();
  if (!root) { return; }
  TS.root = root;
  root.innerHTML = '';
  TS_ENGINE.reset();
  tsLoadView();
  tsLoadSound();
  var bar = tsEl(root, 'div', '', 'fb-tabs');
  TS.btn = tsEl(bar, 'button', '', 'btn');
  TS.btn.type = 'button';
  TS.btn.onclick = function () {
    try { localStorage.setItem('thaiFootballOn', tsIsOn() ? '0' : '1'); } catch (e) {}
    TS.btn.textContent = tsIsOn() ? 'แจ้งเตือนเปิดอยู่' : 'แจ้งเตือนปิดอยู่';
    TS.btn.className = 'btn' + (tsIsOn() ? ' btn-p' : '');
    tsPaintSettings();
  };
  TS.btn.textContent = tsIsOn() ? 'แจ้งเตือนเปิดอยู่' : 'แจ้งเตือนปิดอยู่';
  TS.btn.className = 'btn' + (tsIsOn() ? ' btn-p' : '');
  TS.tblBtn = tsEl(bar, 'button', 'ตารางคะแนน', 'btn');
  TS.tblBtn.type = 'button';
  TS.tblBtn.onclick = function () { tsShowTable(); };
  TS.setBtn = tsEl(bar, 'button', '\u2699 ตั้งค่า', 'btn');
  TS.setBtn.type = 'button';
  TS.setBtn.onclick = function () { TS.setBox.style.display = TS.setBox.style.display === 'block' ? 'none' : 'block'; };
  TS.alertBox = tsEl(root, 'div', '');
  TS.alertBox.style.display = 'none';
  TS.tabBox = tsEl(root, 'div', '', 'fb-tabs sport-tabs');
  TS.setBox = tsEl(root, 'div', '', 'card');
  TS.setBox.style.display = 'none';
  TS.meta = tsEl(root, 'small', 'กำลังโหลด...', 'mu');
  TS.body = tsEl(root, 'div', '');
  tsPaintTabs();
  tsPaintSettings();
  tsLoadColors(function () { tsLoadAll(); });
  TS.timer = setInterval(tsLoadAll, TS_REFRESH_MS);
  TS.atick = setInterval(tsAlertTick, 500);
}
function thaiSportStop() {
  if (TS.timer) { clearInterval(TS.timer); TS.timer = null; }
  if (TS.atick) { clearInterval(TS.atick); TS.atick = null; }
  if (TS.dt && TS.dt.parentNode) { TS.dt.parentNode.removeChild(TS.dt); }
  TS.dt = null;
  if (TS.tbl && TS.tbl.parentNode) { TS.tbl.parentNode.removeChild(TS.tbl); }
  TS.tbl = null;
  if (TS.root) { TS.root.innerHTML = ''; }
  TS.root = null;
  TS.alertBox = null;
  TS.body = null;
  TS.meta = null;
  TS.tabBox = null;
  TS.setBox = null;
  TS.setBtn = null;
  TS.tblBtn = null;
  TS.btn = null;
  TS.live = null;
  TS.standings = null;
  TS_ENGINE.reset();
}

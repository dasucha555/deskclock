// หน้าแจ้งเตือนบอลไทย (ES5) อ่าน live.json จาก branch thai-football-data
// ==== ตั้งค่า (แก้ตรงนี้) ====
var DATA_URL = 'https://raw.githubusercontent.com/dasucha555/deskclock/thai-football-data/live.json';
var REFRESH_MS = 60000;      // โหลดข้อมูลใหม่ทุกกี่มิลลิวินาที (60000 = 1 นาที)
var ALERT_TTL_MIN = 30;      // แจ้งเตือนที่เก่ากว่ากี่นาทีจะไม่แสดง
var BANNER_MS = 20000;       // แถบแจ้งเตือนค้างกี่มิลลิวินาที
var MAX_BANNERS = 4;         // แสดงแถบแจ้งเตือนพร้อมกันสูงสุด
// ==========================
var toggleBtn = document.getElementById('toggle');
var enabled = true;
try { enabled = localStorage.getItem('thaiFootballOn') !== '0'; } catch (e) {}
function paintToggle() {
  toggleBtn.textContent = enabled ? 'เปิดอยู่' : 'ปิดอยู่';
  toggleBtn.className = enabled ? 'tg' : 'tg off';
}
toggleBtn.onclick = function () {
  enabled = !enabled;
  try { localStorage.setItem('thaiFootballOn', enabled ? '1' : '0'); } catch (e) {}
  paintToggle();
  if (enabled) load(); else meta.textContent = 'ปิดแจ้งเตือนอยู่';
};
paintToggle();
var seen = {};
var seenList = [];
var meta = document.getElementById('meta');
var list = document.getElementById('list');
var banners = document.getElementById('banners');

try {
  seenList = JSON.parse(localStorage.getItem('thaiFootballSeen') || '[]');
  for (var i = 0; i < seenList.length; i++) seen[seenList[i]] = true;
} catch (e) {}

function add(parent, tag, text, cls) {
  var el = document.createElement(tag);
  el.textContent = text;
  if (cls) el.className = cls;
  parent.appendChild(el);
  return el;
}

function fmtTime(iso) {
  var d = new Date(iso);
  var h = d.getHours();
  var m = d.getMinutes();
  return (h < 10 ? '0' : '') + h + ':' + (m < 10 ? '0' : '') + m;
}

function showAlert(a) {
  var b = add(banners, 'div', a.text, 'banner');
  b.onclick = function () { if (b.parentNode) b.parentNode.removeChild(b); };
  setTimeout(function () { if (b.parentNode) b.parentNode.removeChild(b); }, BANNER_MS);
  while (banners.children.length > MAX_BANNERS) banners.removeChild(banners.firstChild);
}

function render(d) {
  meta.textContent = 'ข้อมูลเมื่อ ' + fmtTime(d.updated_at);
  while (list.firstChild) list.removeChild(list.firstChild);
  if (!d.matches.length) add(list, 'div', 'ไม่มีคู่แข่งขันวันนี้', 'card');
  for (var i = 0; i < d.matches.length; i++) {
    var m = d.matches[i];
    var card = add(list, 'div', '', 'card');
    add(card, 'div', m.home + ' ' + (m.status === 'Not started' ? 'vs' : m.score) + ' ' + m.away);
    add(card, 'small', fmtTime(m.date) + ' · ' + m.league + ' · ' + m.status);
  }
  for (var j = 0; j < d.alerts.length; j++) {
    var a = d.alerts[j];
    if (seen[a.id]) continue;
    seen[a.id] = true;
    seenList.push(a.id);
    if (new Date().getTime() - Date.parse(a.at) > ALERT_TTL_MIN * 60000) continue;
    showAlert(a);
  }
  try {
    localStorage.setItem('thaiFootballSeen', JSON.stringify(seenList.slice(-300)));
  } catch (e) {}
}

function load() {
  if (!enabled) return;
  var xhr = new XMLHttpRequest();
  xhr.open('GET', DATA_URL + '?t=' + new Date().getTime(), true);
  xhr.onreadystatechange = function () {
    if (xhr.readyState !== 4) return;
    if (xhr.status !== 200) { meta.textContent = 'โหลดข้อมูลไม่สำเร็จ'; return; }
    try {
      render(JSON.parse(xhr.responseText));
    } catch (e) {
      meta.textContent = 'โหลดข้อมูลไม่สำเร็จ';
    }
  };
  xhr.send();
}

load();
setInterval(load, REFRESH_MS);

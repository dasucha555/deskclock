// หน้าผลบอลไทย (ES5) อ่านไฟล์ standings.json, live.json และ detail/{id}.json จาก branch thai-football-data
var BASE = 'https://raw.githubusercontent.com/dasucha555/deskclock/thai-football-data/';
var meta = document.getElementById('meta');
var tableBox = document.getElementById('table');
var matchesBox = document.getElementById('matches');
var toggleBtn = document.getElementById('toggle');
var alertsOn = true;
try { alertsOn = localStorage.getItem('thaiFootballOn') !== '0'; } catch (e) {}
function paintToggle() {
  toggleBtn.textContent = alertsOn ? 'แจ้งเตือนเปิดอยู่' : 'แจ้งเตือนปิดอยู่';
  toggleBtn.className = alertsOn ? 'tg' : 'tg off';
}
toggleBtn.onclick = function () {
  alertsOn = !alertsOn;
  try { localStorage.setItem('thaiFootballOn', alertsOn ? '1' : '0'); } catch (e) {}
  paintToggle();
};
paintToggle();

function getJson(url, cb) {
  var xhr = new XMLHttpRequest();
  xhr.open('GET', url + '?t=' + new Date().getTime(), true);
  xhr.onreadystatechange = function () {
    if (xhr.readyState !== 4) { return; }
    if (xhr.status !== 200) { cb(null); return; }
    try { cb(JSON.parse(xhr.responseText)); } catch (e) { cb(null); }
  };
  xhr.send();
}

function el(parent, tag, text, cls) {
  var e = document.createElement(tag);
  e.textContent = text;
  if (cls) { e.className = cls; }
  parent.appendChild(e);
  return e;
}

function logo(parent, url) {
  if (!url) { return; }
  var i = document.createElement('img');
  i.className = 'lg';
  i.src = url;
  parent.appendChild(i);
}

function renderTable(d) {
  tableBox.innerHTML = '';
  if (!d || !d.table || !d.table.length) { el(tableBox, 'div', 'ยังไม่มีตารางคะแนน'); return; }
  var t = document.createElement('table');
  var head = t.insertRow(-1);
  var cols = ['ทีม', 'แข่ง', 'ชนะ', 'เสมอ', 'แพ้', 'ได้-เสีย', 'แต้ม'];
  for (var i = 0; i < cols.length; i++) { el(head, 'th', cols[i]); }
  for (var j = 0; j < d.table.length; j++) {
    var r = d.table[j];
    var row = t.insertRow(-1);
    var c0 = row.insertCell(-1);
    c0.className = 't';
    logo(c0, r.logo);
    c0.appendChild(document.createTextNode((j + 1) + '. ' + r.team));
    var vals = [r.played, r.won, r.drawn, r.lost, (r.gd > 0 ? '+' : '') + r.gd, r.points];
    for (var k = 0; k < vals.length; k++) { row.insertCell(-1).appendChild(document.createTextNode(String(vals[k]))); }
  }
  tableBox.appendChild(t);
}

function renderMatches(live) {
  matchesBox.innerHTML = '';
  var list = (live && live.matches) || [];
  if (!list.length) { el(matchesBox, 'div', 'ไม่มีคู่วันนี้', 'card'); return; }
  for (var i = 0; i < list.length; i++) {
    (function (m) {
      var card = el(matchesBox, 'div', '', 'card');
      var head = el(card, 'div', '');
      logo(head, m.home_logo);
      head.appendChild(document.createTextNode(' ' + m.home + ' ' + (m.status === 'Not started' ? 'vs' : m.score) + ' ' + m.away + ' '));
      logo(head, m.away_logo);
      el(card, 'small', m.league + ' · ' + m.status);
      var box = el(card, 'div', '');
      if (m.status && m.status.indexOf('Finished') === 0 && m.id) {
        getJson(BASE + 'detail/' + m.id + '.json', function (d) {
          if (!d || !d.events) { return; }
          if (!d.events.length) { el(box, 'div', 'ไม่มีเหตุการณ์'); return; }
          for (var j = 0; j < d.events.length; j++) {
            var e = d.events[j];
            el(box, 'div', e.time + "' " + e.type + ' ' + (e.player || '') + ' (' + (e.team || '') + ')', 'ev');
          }
        });
      }
    })(list[i]);
  }
}

getJson(BASE + 'standings.json', renderTable);
getJson(BASE + 'live.json', function (d) {
  renderMatches(d);
  meta.textContent = d ? 'ข้อมูลเมื่อ ' + new Date(d.updated_at).toLocaleTimeString('th-TH') : 'โหลดข้อมูลไม่สำเร็จ';
});

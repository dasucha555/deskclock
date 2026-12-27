// แจ้งเตือนบอลไทยบนหน้าแรก (ES5) ทำงานแยกจากระบบเดิม อ่าน live.json ทุก 5 นาที
// ปิดได้จากหน้า บอลไทย (ปุ่มเปิด/ปิด) ค่า thaiFootballOn = "0" คือปิด
(function () {
  var DATA_URL = 'https://raw.githubusercontent.com/dasucha555/deskclock/thai-football-data/live.json';
  var REFRESH_MS = 300000;   /* ข้อมูลบอลไทยอัปเดตทุก 5 นาที */
  var ALERT_TTL_MIN = 30;
  var BANNER_MS = 20000;
  var MAX_BANNERS = 3;
  var seen = {};
  var seenList = [];
  var box = null;
  var liveNow = false;   /* มีแมตช์บอลไทยกำลังแข่งตาม live.json */
  var LIVE_STATUS = { 'First half': 1, 'Second half': 1, 'Half time': 1, 'Extra time': 1, 'Break time': 1, 'Penalties': 1, 'In progress': 1 };

  window.thaiFbLiveNow = function () { return liveNow; };

  try {
    seenList = JSON.parse(localStorage.getItem('thaiHomeAlertSeen') || '[]');
    for (var i = 0; i < seenList.length; i++) { seen[seenList[i]] = true; }
  } catch (e) {}

  function isOn() {
    /* v80: ต้องเปิดหน้าบอลไทย (deskclock_thfb_on) และเปิดในหน้านั้น (thaiFootballOn) */
    try { return localStorage.getItem('deskclock_thfb_on') === '1' && localStorage.getItem('thaiFootballOn') !== '0'; } catch (e) { return false; }
  }

  function getBox() {
    if (box) { return box; }
    box = document.createElement('div');
    box.setAttribute('style', 'position:fixed;left:8px;right:8px;bottom:8px;z-index:50;max-width:720px;margin:auto');
    document.body.appendChild(box);
    return box;
  }

  function show(text) {
    var b = document.createElement('div');
    b.textContent = text;
    b.setAttribute('style', 'background:#16a34a;color:#fff;font-weight:700;border-radius:10px;padding:10px 12px;margin-top:6px;box-shadow:0 4px 12px #0008;cursor:pointer;font-size:15px');
    var host = getBox();
    host.appendChild(b);
    b.onclick = function () { if (b.parentNode) { b.parentNode.removeChild(b); } };
    setTimeout(function () { if (b.parentNode) { b.parentNode.removeChild(b); } }, BANNER_MS);
    while (host.children.length > MAX_BANNERS) { host.removeChild(host.firstChild); }
  }

  function load() {
    if (!isOn()) { liveNow = false; return; }
    var xhr = new XMLHttpRequest();
    xhr.open('GET', DATA_URL + '?t=' + new Date().getTime(), true);
    xhr.onreadystatechange = function () {
      if (xhr.readyState !== 4 || xhr.status !== 200) { return; }
      var d;
      try { d = JSON.parse(xhr.responseText); } catch (e) { return; }
      var ms = d.matches || [], k;
      liveNow = false;
      for (k = 0; k < ms.length; k++) { if (LIVE_STATUS[ms[k].status]) { liveNow = true; } }
      /* ถ้าหน้าบอลไทยถูกเปิดอยู่ (thai-sport.js ดูแลแจ้งเตือนเอง) ไม่แจ้งซ้ำจากตัวนี้ */
      if (window.TS && TS.root) { return; }
      var alerts = d.alerts || [];
      for (var j = 0; j < alerts.length; j++) {
        var a = alerts[j];
        if (seen[a.id]) { continue; }
        seen[a.id] = true;
        seenList.push(a.id);
        var at = Date.parse(a.at);
        if (isNaN(at) || new Date().getTime() - at > ALERT_TTL_MIN * 60000) { continue; }
        /* ส่งเข้าคิวแจ้งเตือนกีฬาเดียวกับ ESPN (แถบใหญ่) ถ้าไม่มีให้ใช้กล่องเดิม */
        if (typeof fbPushThai === 'function') {
          fbPushThai(/goal|ประตู|\u26BD/i.test(a.id + ' ' + a.text) ? 'tgoal' : 'thai', a.text);
        } else { show(a.text); }
      }
      try { localStorage.setItem('thaiHomeAlertSeen', JSON.stringify(seenList.slice(-300))); } catch (e) {}
    };
    xhr.send();
  }

  /* ตัววนแสดงแถบใหญ่ (ตัวเดียวกับ ESPN) วิ่งเฉพาะตอนมีรายการค้างอยู่ */
  function tick() {
    if (typeof fbAlertTick === 'function' && typeof fb !== 'undefined' && (fb.queue.length || fb.current)) { fbAlertTick(); }
  }
  load();
  setInterval(load, REFRESH_MS);
  setInterval(tick, 500);
})();

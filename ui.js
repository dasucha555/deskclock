/* ui.js — การทำงานทั้งหมดของหน้าเว็บ (ยกเว้นฟุตบอล อยู่ใน football.js)
   ค้นหาหัวข้อด้วย ===== เช่น Helpers, Layout, Full Clock, Clock & date, Big calendar, Pages,
   Month calendar, Weather, news, Radio, Settings, GPS, clock icons, rain notice, radio timer, Init */
/* Strict ES5: var, function(){}, XMLHttpRequest only */
var KEY_PREFIX = "deskclock_";
var STORAGE_KEYS = {
    radioId: KEY_PREFIX + "radio", radioVol: KEY_PREFIX + "radio_vol", radioOn: KEY_PREFIX + "radio_on", linkMode: KEY_PREFIX + "link_mode", customRadioUrl: KEY_PREFIX + "custom_url", locationId: KEY_PREFIX + "location",
    gpsCoords: KEY_PREFIX + "gps", gpsAuto: KEY_PREFIX + "gps_auto", theme: KEY_PREFIX + "theme", dayColor: KEY_PREFIX + "daycolor",
    page: KEY_PREFIX + "page", mode: KEY_PREFIX + "mode", fullClock: KEY_PREFIX + "fullclock", bgOpacity: KEY_PREFIX + "bg_opacity", reloadDay: KEY_PREFIX + "reload_day", shift: KEY_PREFIX + "shift", brightness: KEY_PREFIX + "brightness", weatherCache: KEY_PREFIX + "wx_cache", pmCache: KEY_PREFIX + "pm_cache"
};
var OLD_KEYS = ["ipad2_dash_radio_id_v2", "ipad2_dash_custom_radio_url_v2", "ipad2_dash_location_id_v3", "ipad2_dash_theme_v2", "ipad2_dash_gps_coords_v1"];

var DARK_THEMES = { dark: 1, black: 1 };




var THAI_LOCATIONS = [];
var MAX_LOCATION_OPTIONS = 250;

var appState = {
    radioId: "coolfahrenheit", linkMode: "auto", testSeq: 0, customRadioUrl: "", locationId: DEFAULT_LOCATION_ID, theme: "light",
    dayColor: true, shift: false, page: 0, mode: "all", fullClock: false, bgOpacity: 5, lastHourKey: "", loadedAt: 0,
    radioMode: "idle", isPlaying: false, usingBackup: false, reconnectCount: 0,
    checkTimer: null, reconnectTimer: null, weatherRetryTimer: null, newsRetryTimer: null,
    lastMinuteKey: "", lastDayKey: "", gpsLocation: null, newsPool: {},
    calY: 0, calM: 0, calPicked: "", calReturnTimer: null, wxData: null, dailyWx: {}, stripKey: "",
    sunRise: null, sunSet: null, nextRise: null, scale: 1, narrow: false
};

/* ===================== Helpers ===================== */
var UA = navigator.userAgent || "";
var IS_ANDROID = /Android/i.test(UA);

function loadPref(key, fallback) {
    try { if (window.localStorage) { var v = window.localStorage.getItem(key); if (v !== null && v !== undefined) { return v; } } } catch (e) {}
    return fallback;
}
function savePref(key, value) { try { if (window.localStorage) { window.localStorage.setItem(key, String(value)); } } catch (e) {} }
/* ===================== ค่าปรับได้ (config.js) ===================== */
var CFG_KEY = KEY_PREFIX + "cfg";   /* เก็บเฉพาะค่าที่เครื่องนี้แก้ต่างจาก default */
var CFG = {};
function cfgItem(key) { var i; for (i = 0; i < CFG_ITEMS.length; i++) { if (CFG_ITEMS[i].key === key) { return CFG_ITEMS[i]; } } return null; }
function cfgSaved() { try { var o = JSON.parse(loadPref(CFG_KEY, "{}")); return o && typeof o === "object" ? o : {}; } catch (e) { return {}; } }
function cfgLoad() {
    var saved = cfgSaved(), i, it;
    for (i = 0; i < CFG_ITEMS.length; i++) {
        it = CFG_ITEMS[i];
        if (it.key) { CFG[it.key] = it.list.indexOf(saved[it.key]) !== -1 ? saved[it.key] : it.def; }
    }
}
cfgLoad();
function cfgSet(key, value) {
    var saved = cfgSaved(), it = cfgItem(key);
    if (value === it.def) { delete saved[key]; } else { saved[key] = value; }
    savePref(CFG_KEY, JSON.stringify(saved));
    CFG[key] = value;   /* ใช้ได้ทันทีแม้เครื่องบันทึกค่าไม่ได้ */
    cfgApplied();
}
function cfgStep(key, dir) {
    var it = cfgItem(key), i = it.list.indexOf(CFG[key]) + dir;
    if (i >= 0 && i < it.list.length) { cfgSet(key, it.list[i]); }
}
function cfgReset(key) { cfgSet(key, cfgItem(key).def); }
function cfgResetAll() {
    var i;
    if (!window.confirm("คืนค่าตั้งค่าทั้งหมดเป็นค่าเดิม?")) { return; }
    savePref(CFG_KEY, "{}");
    for (i = 0; i < CFG_ITEMS.length; i++) { if (CFG_ITEMS[i].key) { CFG[CFG_ITEMS[i].key] = CFG_ITEMS[i].def; } }
    cfgApplied();
}
function cfgText(it, v) {
    if (it.unit === "clock") { return padZero(Math.floor(v / 60)) + ":" + padZero(v % 60); }
    return v + " " + it.unit;
}
function cfgRender() {
    var html = "", i, it, v, at;
    for (i = 0; i < CFG_ITEMS.length; i++) {
        it = CFG_ITEMS[i];
        if (!it.key) { html += '<div class="cfg-group">' + it.group + "</div>"; continue; }
        v = CFG[it.key]; at = it.list.indexOf(v);
        html += '<div class="card cfg-row' + (v !== it.def ? " changed" : "") + '"><div class="cfg-label">' + it.label +
            '<small class="mu">ค่าเดิม ' + cfgText(it, it.def) + "</small></div>" +
            '<div class="cfg-ctl"><button type="button" class="btn" onclick="cfgStep(\'' + it.key + '\',-1)"' + (at <= 0 ? " disabled" : "") + ">\u2212</button>" +
            "<b>" + cfgText(it, v) + "</b>" +
            '<button type="button" class="btn" onclick="cfgStep(\'' + it.key + '\',1)"' + (at >= it.list.length - 1 ? " disabled" : "") + ">+</button>" +
            '<button type="button" class="btn" onclick="cfgReset(\'' + it.key + '\')"' + (v === it.def ? " disabled" : "") + ' aria-label="คืนค่าเดิม">\u21BA</button></div></div>';
    }
    setHtml("cfg-list", html);
}
/* เรียกหลังค่าเปลี่ยนและตอนเปิดเว็บ */
function cfgApplied() {
    setText("reload-time", cfgText(cfgItem("reloadAt"), CFG.reloadAt));
    startWeatherTimer();
    if ($("cfg-pop").style.display === "block") { cfgRender(); }
}
/* หน้าต่างจากเมนู: เปิดทับหน้าเดิม กด ✕ แล้วกลับที่เดิม */
function openPop(id) {
    if (id === "pop-info") { updateDeviceInfo(); }
    $(id).style.display = "block";
    $(id).scrollTop = 0;
}
function closePop(id) {
    if (document.activeElement && document.activeElement.blur) { try { document.activeElement.blur(); } catch (e) {} }
    $(id).style.display = "none";
}
function openSettings() { $("cfg-pop").style.display = "block"; cfgRender(); $("cfg-pop").scrollTop = 0; }
function closeSettings() { $("cfg-pop").style.display = "none"; }
var weatherTimer = null, weatherEvery = 0;
function startWeatherTimer() {
    if (weatherEvery === CFG.weatherMin) { return; }   /* ไม่เริ่มนับใหม่ถ้าค่าอากาศไม่เปลี่ยน */
    if (weatherTimer) { clearInterval(weatherTimer); }
    weatherEvery = CFG.weatherMin;
    weatherTimer = setInterval(fetchWeather, weatherEvery * 60 * 1000);
}

function padZero(n) { return n < 10 ? "0" + n : String(n); }
function escHtml(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }
function $(id) { return document.getElementById(id); }
function setText(id, text) { var el = $(id); if (el) { el.innerHTML = escHtml(text); } }
function setHtml(id, html) { var el = $(id); if (el) { el.innerHTML = html; } }
function normalizeText(s) { return String(s || "").toLowerCase().replace(/[\s\.\-\(\)]/g, ""); }
function dateKey(d) { return d.getFullYear() + "-" + padZero(d.getMonth() + 1) + "-" + padZero(d.getDate()); }
function ymdKey(y, m, d) { return y + "-" + padZero(m) + "-" + padZero(d); }

/* ===================== Locations & search ===================== */
function buildFullLocationsList() {
    var list = [], i, parts, prov, isBkk, prefix, item;
    for (i = 0; i < EXTRA_LOCATIONS.length; i++) {
        item = EXTRA_LOCATIONS[i];
        item.search = normalizeText("ตำบล " + item.district + " " + item.province + " " + item.districtEn + " " + item.provinceEn + " " + item.label);
        list.push(item);
    }
    var rows = DISTRICT_DATA.split(";");
    for (i = 0; i < rows.length; i++) {
        parts = rows[i].split("|");
        if (parts.length < 6) { continue; }
        prov = PROVINCES[parseInt(parts[1], 10)];
        isBkk = (prov[0] === "กรุงเทพมหานคร");
        prefix = isBkk ? "เขต" : "อ.";
        item = {
            id: "amp_" + parts[0], district: parts[2], districtEn: parts[3], province: prov[0], provinceEn: prov[1],
            label: prefix + parts[2] + " " + (isBkk ? "กรุงเทพฯ" : "จ." + prov[0]),
            shortLabel: prefix + parts[2] + " " + (isBkk ? "กรุงเทพฯ" : "จ." + prov[0]),
            lat: parseFloat(parts[4]), lon: parseFloat(parts[5])
        };
        item.search = normalizeText(item.district + " " + item.province + " " + item.districtEn + " " + item.provinceEn + (isBkk ? " กรุงเทพ bkk" : ""));
        list.push(item);
    }
    THAI_LOCATIONS = list;
}
function cleanQueryToken(tok) {
    var prefixes = ["อำเภอ", "จังหวัด", "ตำบล", "เขต", "อ.", "จ.", "ต.", "amphoe", "khet", "changwat"];
    var t = String(tok).toLowerCase(), i, changed = true;
    for (i = 0; i < prefixes.length; i++) { if (t === prefixes[i]) { return ""; } }
    while (changed) {
        changed = false;
        for (i = 0; i < prefixes.length; i++) {
            if (t.indexOf(prefixes[i]) === 0 && t.length > prefixes[i].length) { t = t.substring(prefixes[i].length); changed = true; }
        }
    }
    return normalizeText(t);
}
function getQueryTokens(query) {
    var raw = String(query || "").replace(/^\s+|\s+$/g, "").split(/\s+/), out = [], i, t;
    for (i = 0; i < raw.length; i++) { t = cleanQueryToken(raw[i]); if (t) { out.push(t); } }
    return out;
}
function getLocationById(id) {
    var i;
    if (id === "gps" && appState.gpsLocation) { return appState.gpsLocation; }
    for (i = 0; i < THAI_LOCATIONS.length; i++) { if (THAI_LOCATIONS[i].id === id) { return THAI_LOCATIONS[i]; } }
    return THAI_LOCATIONS[0];
}

/* ===================== Thai lunar calendar & holidays ===================== */
var LUNAR_TABLE = [];
var HOLIDAYS = {};
function dayNum(y, m, d) { return Math.round(Date.UTC(y, m - 1, d) / 86400000); }
function parseIsoDayNum(s) { var p = s.split("-"); return dayNum(parseInt(p[0], 10), parseInt(p[1], 10), parseInt(p[2], 10)); }

function initCalendarData() {
    var rows = LUNAR_YEARS.split(";"), i, p;
    for (i = 0; i < rows.length; i++) {
        p = rows[i].split(",");
        LUNAR_TABLE.push({ year: parseInt(p[0], 10), start: parseIsoDayNum(p[1]), flag: parseInt(p[2], 10) });
    }
    var hs = HOLIDAY_DATA.split(";"), k;
    for (i = 0; i < hs.length; i++) {
        p = hs[i].split("|");
        if (p.length < 2) { continue; }
        k = p[0].substr(0, 4) + "-" + p[0].substr(4, 2) + "-" + p[0].substr(6, 2);
        HOLIDAYS[k] = HOLIDAYS[k] ? HOLIDAYS[k] + " / " + p[1] : p[1];
    }
    applyHolidayData(savedHolidays());   /* newer copy downloaded earlier */
}

/* Returns { text: "ขึ้น 8 ค่ำ เดือน 12", phra: true/false } or null */
var lunarCache = {};
function lunarInfo(y, m, d) {
    var key = ymdKey(y, m, d);
    if (lunarCache.hasOwnProperty(key)) { return lunarCache[key]; }
    var n = dayNum(y, m, d), i, row = null, res = null;
    for (i = 0; i < LUNAR_TABLE.length - 1; i++) {
        if (n >= LUNAR_TABLE[i].start && n < LUNAR_TABLE[i + 1].start) { row = LUNAR_TABLE[i]; break; }
    }
    if (row) {
        var off = n - row.start, mo, len, name, label;
        var months = [];
        for (mo = 1; mo <= 12; mo++) {
            len = (mo % 2 === 1) ? 29 : 30;
            if (mo === 7 && row.flag === 2) { len += 1; }
            name = mo === 1 ? "อ้าย" : (mo === 2 ? "ยี่" : String(mo));
            months.push({ label: "เดือน" + (mo <= 2 ? "" : " ") + name, len: len });
            if (mo === 8 && row.flag === 1) { months.push({ label: "เดือน 8 หลัง", len: 30 }); }
        }
        for (i = 0; i < months.length; i++) {
            if (off < months[i].len) {
                label = months[i].label;
                res = {
                    text: (off < 15 ? "ขึ้น " + (off + 1) : "แรม " + (off - 14)) + " ค่ำ " + label,
                    phra: (off === 7 || off === 14 || off === 22 || off === months[i].len - 1),
                    moon: off === 14 ? "f" : ((off === 7 || off === 22) ? "h" : (off === months[i].len - 1 ? "n" : ""))
                };
                break;
            }
            off -= months[i].len;
        }
    }
    lunarCache[key] = res;
    return res;
}
function holidayOf(y, m, d) { return HOLIDAYS[ymdKey(y, m, d)] || ""; }

/* ===================== Holiday & web updates ===================== */
var WEB_VERSION = 101;   /* เพิ่มเลขนี้และ "web" ใน version.json เมื่อแก้โค้ด เครื่องที่เปิดค้างจะรีโหลดเอง */
var HOL_KEY = KEY_PREFIX + "holidays", HOL_INFO_KEY = KEY_PREFIX + "holinfo", WEB_TRIED_KEY = KEY_PREFIX + "webtried";
var upd = { okDay: "", lastTry: 0, reloadTo: 0 };

/* replaces HOLIDAYS only when the data looks complete and safe */
function applyHolidayData(data) {
    var next = {}, k, n = 0;
    if (!data || typeof data.days !== "object" || !data.version) { return false; }
    for (k in data.days) {
        if (!/^\d{8}$/.test(k) || typeof data.days[k] !== "string" || /[<>]/.test(data.days[k])) { return false; }
        next[k.substr(0, 4) + "-" + k.substr(4, 2) + "-" + k.substr(6, 2)] = data.days[k];
        n++;
    }
    if (n < 200) { return false; }
    HOLIDAYS = next;
    return true;
}
function savedHolidays() {
    try { return JSON.parse(loadPref(HOL_KEY, "null")); } catch (e) { return null; }
}
function showHolidayStatus() {
    var info = loadPref(HOL_INFO_KEY, "").split(",");
    function th(s) { var p = String(s).split("-"); return p.length === 3 ? parseInt(p[2], 10) + " " + THAI_MONTHS[parseInt(p[1], 10) - 1] + " " + (parseInt(p[0], 10) + 543) : "-"; }
    setText("hol-status", info.length === 2 ? "ปฏิทินวันหยุดอัปเดตล่าสุด: " + th(info[0]) + " • ระบบตรวจเมื่อ: " + th(info[1]) : "ปฏิทินวันหยุด: ใช้ชุดที่ติดมากับเว็บ");
}
function checkHolidays() {
    var t = new Date().getTime();
    upd.lastTry = t;
    xhrGet(DATA_BASE + "version.json?t=" + t, 15000, function (v) {
        function done() {
            var now = new Date();
            if (now.getHours() >= 1) { upd.okDay = dateKey(now); }
            savePref(HOL_INFO_KEY, v.updated + "," + v.checked);
            showHolidayStatus();
        }
        var have = savedHolidays();
        if (have && have.version === v.holidays) { done(); return; }
        xhrGet(DATA_BASE + "holidays.json?t=" + t, 20000, function (data, text) {
            if (data.version !== v.holidays || !applyHolidayData(data)) { return; }   /* try again later */
            savePref(HOL_KEY, text);
            appState.lastDayKey = "";   /* redraws the date line, chips and calendar on the next tick */
            done();
        }, function () {});
    }, function () {});
}
/* new web code: read from the site itself, so it only counts once the site has really been published */
function checkWebVersion() {
    xhrGet("version.json?t=" + new Date().getTime(), 15000, function (v) {
        if (Number(v.web) > WEB_VERSION && loadPref(WEB_TRIED_KEY, "") !== String(v.web)) { upd.reloadTo = v.web; }
    }, function () {});
}
function updateTick() {
    var now = new Date();
    if (upd.reloadTo && !appState.netOff && !appState.isPlaying && appState.radioMode === "idle") {   /* wait until the radio is off */
        savePref(WEB_TRIED_KEY, upd.reloadTo);
        window.location.reload();
        return;
    }
    if (now.getHours() >= 1 && upd.okDay !== dateKey(now) && now.getTime() - upd.lastTry >= 30 * 60 * 1000) {
        checkHolidays(); checkWebVersion();
    }
}
function initUpdates() {
    showHolidayStatus();
    setTimeout(function () { checkHolidays(); checkWebVersion(); }, 3000);
    setInterval(updateTick, 60 * 1000);
}
function dateAdd(d, n) { return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, 12, 0, 0); }

/* ===================== Layout & scaling ===================== */
function detectDevice() {
    var dev = "คอมพิวเตอร์ / อื่นๆ", m;
    if (/iPad/.test(UA)) { m = UA.match(/OS (\d+)_(\d+)/); dev = "iPad (iOS " + (m ? m[1] + "." + m[2] : "?") + ")"; }
    else if (/iPhone/.test(UA)) { m = UA.match(/OS (\d+)_(\d+)/); dev = "iPhone (iOS " + (m ? m[1] + "." + m[2] : "?") + ")"; }
    else if (IS_ANDROID) { m = UA.match(/Android ([\d\.]+)/); dev = "Android " + (m ? m[1] : "") + (/Mobile/.test(UA) ? " (มือถือ)" : " (แท็บเล็ต)"); }
    else if (/Macintosh/.test(UA)) { dev = (navigator.maxTouchPoints > 1) ? "iPad (iPadOS)" : "Mac"; }
    else if (/Windows/.test(UA)) { dev = "Windows PC"; }
    else if (/Linux/.test(UA)) { dev = "Linux"; }
    var br = "เบราว์เซอร์อื่น";
    if (/Firefox\/(\d+)/.test(UA)) { br = "Firefox " + UA.match(/Firefox\/(\d+)/)[1]; }
    else if (/Edg\/(\d+)/.test(UA)) { br = "Edge " + UA.match(/Edg\/(\d+)/)[1]; }
    else if (/Chrome\/(\d+)/.test(UA)) { br = "Chrome " + UA.match(/Chrome\/(\d+)/)[1]; }
    else if (/Version\/([\d\.]+).*Safari/.test(UA)) { br = "Safari " + UA.match(/Version\/([\d\.]+)/)[1]; }
    else if (IS_ANDROID) { br = "Android Browser"; }
    return { device: dev, browser: br };
}

function updateDeviceInfo() {
    var info = detectDevice();
    var w = window.innerWidth, h = window.innerHeight;
    var html = "<b>อุปกรณ์</b> " + escHtml(info.device) + "<br>" +
        "<b>เบราว์เซอร์</b> " + escHtml(info.browser) + "<br>" +
        "<b>หน้าจอ</b> " + screen.width + " × " + screen.height + " (ความคมชัด ×" + (window.devicePixelRatio || 1) + ")<br>" +
        "<b>พื้นที่หน้าเว็บ</b> " + w + " × " + h + " (" + (w >= h ? "แนวนอน" : "แนวตั้ง") + ")<br>" +
        "<b>รูปแบบ</b> " + (appState.narrow ? "เรียงลงล่าง (จอแคบ/แนวตั้ง)" : "เต็มจอ ซ้าย-ขวา") + " · ขยายตัวอักษร ×" + (Math.round(appState.scale * 100) / 100) + "<br>" +
        "<b>บันทึกค่าในเครื่อง</b> " + (storageWorks() ? "ใช้ได้" : "ใช้ไม่ได้ (โหมดส่วนตัว?)");
    setHtml("dev-info", html);
}
function storageWorks() { try { window.localStorage.setItem(KEY_PREFIX + "t", "1"); window.localStorage.removeItem(KEY_PREFIX + "t"); return true; } catch (e) { return false; } }

function layoutPage() {
    var w = window.innerWidth, h = window.innerHeight;
    var narrow = (w < 700) || (w / h < 1.15);
    var scale;
    if (narrow) { scale = Math.max(0.78, Math.min(1.6, w / 760)); }
    else { scale = Math.max(0.72, Math.min(2.4, Math.min(w / 1024, h / 768))); }
    appState.narrow = narrow;
    appState.scale = scale;
    document.documentElement.style.fontSize = (16 * scale).toFixed(2) + "px";
    var cls = bodyClass();
    if (document.body.className !== cls) { document.body.className = cls; renderCalendar(); }
    layoutPager(w, h);

    var screenEl = $("screen"), mainEl = $("main"), left = $("left");
    var rem = 16 * scale;
    var topH = $("topbar").offsetHeight;
    var botH = $("bottom").offsetHeight;
    var padV = rem * 1.1;
    var mainH;
    if (!narrow) {
        mainH = Math.max(200, h - topH - botH - padV);
        mainEl.style.height = mainH + "px";
        left.style.height = mainH + "px";
        screenEl.style.height = h + "px";
    } else {
        mainEl.style.height = "auto";
        left.style.height = "auto";
        screenEl.style.height = "auto";
        mainH = 0;
    }
    fitClock(mainH);
    layoutCalendar(mainH);
    layoutFullClock();
    layoutBigClock();
    layoutBigCal();
    updateDeviceInfo();
}

function bodyClass() {
    return "theme-" + appState.theme + (appState.narrow ? " narrow" : "") + (appState.homeMerged ? " home-merged" : "");
}

/* ===================== Full Clock view ===================== */
/* v80: มีแจ้งเตือนกีฬา (alert) → นาฬิกากับแถบกีฬาแบ่งครึ่งจอ 50/50 · ไม่มี → นาฬิกาเต็มพื้นที่เหมือนเดิม */
function layoutFullClock() {
    var h = window.innerHeight, w = window.innerWidth, rem = 16 * appState.scale;
    var fc = $("fullclock"), el = $("fc-clock"), mid = $("fc-mid"), sw = $("fc-slots-wrap"), big = $("fc-big");
    var split = !!appState.bigAlertOn;
    sw.style.height = ""; big.style.height = "";
    fc.style.height = h + "px";
    var other = $("fc-top").offsetHeight + $("fc-extra").offsetHeight + $("fc-wx").offsetHeight + $("fc-news").offsetHeight + $("fc-sync").offsetHeight + $("fc-hint").offsetHeight + rem * 1.6;
    if (!split) { other += sw.offsetHeight; }
    var availH = Math.max(100, h - other);
    var half = split ? Math.floor(availH / 2) : availH;
    if (split) { sw.style.height = (availH - half) + "px"; big.style.height = (availH - half) + "px"; }
    var availW = w - rem * 2.2;
    el.style.fontSize = "100px";
    var w100 = el.offsetWidth || 280;
    var size = Math.floor(Math.min(100 * availW / w100, half / (0.86 + 0.2)));
    size = Math.max(40, size);
    el.style.fontSize = size + "px";
    mid.style.height = half + "px";
    mid.style.paddingTop = Math.max(0, Math.floor((half - el.offsetHeight) / 2)) + "px";
}
/* เทียบกับข้อความที่ใส่ครั้งก่อน ไม่เทียบกับ innerHTML (เบราว์เซอร์แปลงรูปแบบ และ onload เปลี่ยน style ทำให้ไม่เคยตรง → โลโก้กระพริบ) */
function setIfChanged(id, html) { var el = $(id); if (el && el.lastHtml !== html) { el.lastHtml = html; el.innerHTML = html; return true; } return false; }
/* ส่วนหัวบรรทัดเดียวบนหน้าปฏิทิน ข่าว ผลบอล: (สีวัน) วันศุกร์ที่ 18 ธ.ค. 2569 [07:32] และถ้าจอกว้างมีปุ่มวิทยุ/Net ทางขวา
   ปุ่มคัดลอกจากต้นฉบับใน Full Clock โดยใช้ id ซ้ำตั้งใจ: CSS ใช้ร่วมกันได้ ส่วนโค้ดที่หาด้วย getElementById ได้ต้นฉบับใน pg0 ซึ่งอยู่ก่อนเสมอ
   ไม่เช็กทุกวินาที: เรียกจาก syncFullClock (ทุกนาที/เมื่อข้อมูลมา) และตอนสถานะวิทยุ/เน็ตเปลี่ยน */
var GH_IDS = ["gh2", "gh8", "gh6"];
function syncHeaders() {
    var i, el, now = new Date(), dot = $("fc-dot"), rg = $("fc-rg"), net = $("fc-net"), html;
    html = '<span class="ghr">' + modeButtonHtml() + (net ? net.outerHTML : "") + (rg ? rg.outerHTML : "") + "</span>" +
           '<span class="ghd"><span class="ghdot" style="background-color:' + (dot ? dot.style.backgroundColor : "#999") + ';"></span>' +
           THAI_DAYS[now.getDay()].name + "ที่ " + now.getDate() + " " + THAI_MONTHS_SHORT[now.getMonth()] + " " + (now.getFullYear() + 543) +
           ' <b class="ghtime">' + padZero(now.getHours()) + ":" + padZero(now.getMinutes()) + "</b></span>";
    if (appState.ghKey === html) { return; }
    appState.ghKey = html;
    for (i = 0; i < GH_IDS.length; i++) { el = $(GH_IDS[i]); if (el) { el.innerHTML = html; } }
}
function syncFullClock() {
    var chg = false;
    var sub = $("sub-info").innerHTML.replace(/ id="[^"]*"/g, "");
    chg = setIfChanged("fc-lunar", '<b class="fc-time">' + padZero(new Date().getHours()) + ":" + padZero(new Date().getMinutes()) + "</b>" + $("lunar-text").innerHTML + $("lunar-tags").innerHTML + '<span class="sub">' + sub + "</span>") || chg;
    setText("fc-sun-left", $("sun-left").innerHTML.replace(/&amp;/g, "&"));
    setText("fc-sun-right", $("sun-right").innerHTML.replace(/&amp;/g, "&"));
    if ($("fc-sunbar").className !== $("sunbar").className) { $("fc-sunbar").className = $("sunbar").className; }
    $("fc-sunfill").style.width = $("sunfill").style.width;
    chg = setIfChanged("fc-slots", $("slots").innerHTML) || chg;
    chg = setIfChanged("fc-sync", $("sync").innerHTML.replace(/ id="[^"]*"/g, "")) || chg;
    var wx = '<span id="fc-wx-icon">' + $("now-icon").innerHTML + "</span><b>" + escHtml($("now-temp").innerHTML.replace(/&amp;/g, "&")) + "</b> " +
             $("now-cond").innerHTML + '<span class="sep mu">|</span><span class="mu">ฝน</span> <b>' + $("now-rain").innerHTML + "</b>" +
             '<span class="sep mu">|</span><span class="mu">PM2.5</span> <b>' + $("now-pm").innerHTML + "</b> " +
             '<span class="pm" style="background-color:' + ($("now-pm-badge").style.backgroundColor || "#9aa0a6") + '">' + $("now-pm-badge").innerHTML + "</span>" +
             '<span class="sep mu">|</span><span class="mu">สูงสุด</span> <b>' + $("tmax").innerHTML + "</b> " + $("tmax-t").innerHTML +
             '<span class="sep mu">|</span><span class="mu">UV</span> <b>' + $("uv-max").innerHTML + "</b> " + $("uv-level").innerHTML + " " + $("uv-t").innerHTML;
    chg = setIfChanged("fc-wx", wx) || chg;
    refreshClockIcons();   /* อุณหภูมิและไอคอนอากาศอยู่กลางนาฬิกา (ทั้งสองหน้า) */
    var extra = "";
    if ($("rain-alert").style.display !== "none") { extra += '<div class="alert warn">' + $("rain-alert").innerHTML + "</div>"; }
    var ex = $("fc-extra"), changed = ex.innerHTML !== extra;
    ex.innerHTML = extra;
    if (changed || chg) { layoutFullClock(); }
    syncHeaders();
    syncBigClock();
    layoutWatch();   /* ความสูงเปลี่ยนจริงเท่านั้นถึงจัดใหม่ · เรียกเมื่อมีข้อมูลมา/ทุกนาที ไม่ใช่ทุกวินาที */
}
function fitClock(mainH) {
    var el = $("clock"), left = $("left");
    if (!el || !left) { return; }
    var rem = 16 * appState.scale;
    var availW = left.clientWidth - rem * 0.6;
    el.style.fontSize = "100px";
    var w100 = el.offsetWidth || 280;
    var size = Math.floor(100 * availW / w100);
    if (!appState.narrow) {
        var chipsH = $("chips").offsetHeight;
        var subH = rem * 0.3;
        var lb = $("left-bottom").offsetHeight;
        var availH = mainH - chipsH - subH - lb - rem * 0.6;
        size = Math.min(size, Math.floor(availH / 0.86));
        el.style.fontSize = Math.max(40, size) + "px";
        // centre the clock block vertically in the free space
        var wrap = $("clock-wrap");
        var used = el.offsetHeight + subH;
        var free = mainH - chipsH - lb - used;
        wrap.style.marginTop = Math.max(0, Math.floor(free / 2 - rem * 0.3)) + "px";
    } else {
        size = Math.min(size, Math.floor(window.innerHeight * 0.32));
        el.style.fontSize = Math.max(40, size) + "px";
        $("clock-wrap").style.marginTop = "0px";
    }
}

/* ===================== Clock & date ===================== */
function applyClockColor() {
    var dObj = THAI_DAYS[new Date().getDay()];
    var c = DARK_THEMES[appState.theme] ? dObj.light : dObj.dark;   /* สีนาฬิกาตามวันเสมอ */
    var a = $("clock"), b = $("fc-clock");
    if (a) { a.style.color = c; }
    if (b) { b.style.color = c; }
}

/* Reload once a day at CFG.reloadAt, default 04:30 (fresh photo, memory, newest version) — skipped while the radio is on
   (ย้ายจาก 05:00 มา 04:30 ไม่ให้ชนกับช่วงวิทยุปลุกเช้า) */
function checkDailyReload(now) {
    if (appState.netOff) { return; }
    var late = now.getHours() * 60 + now.getMinutes() - CFG.reloadAt;
    if (late < 0 || late > 10) { return; }   /* มี reloadDay กันรีโหลดซ้ำ */
    if (new Date().getTime() - appState.loadedAt < 5 * 60 * 1000) { return; }
    if (appState.isPlaying || appState.radioMode !== "idle") { return; }
    if (timerBlocksReload()) { return; }   /* โหมดตั้งเวลาและมีช่วงที่เปิดอยู่: ไม่รีโหลด เพื่อให้เสียงปลุกไม่ต้องรอแตะจอ */
    var dk = dateKey(now);
    if (loadPref(STORAGE_KEYS.reloadDay, "") === dk) { return; }
    savePref(STORAGE_KEYS.reloadDay, dk);
    savePref(STORAGE_KEYS.page, 0);
    window.location.reload();
}

/* Faint full-screen photo, new one every hour */
function loadBackgroundPhoto() {
    var bg = $("bgphoto");
    if (!bg || appState.netOff) { return; }
    if (!appState.bgOpacity) { bg.style.display = "none"; bg.style.backgroundImage = "none"; return; }
    var img = new Image();
    img.onload = function () {
        bg.style.backgroundImage = "url(" + img.src + ")";
        bg.style.display = "block";
        setTimeout(function () { bg.style.opacity = String(appState.bgOpacity / 100); }, 30);
    };
    img.onerror = function () {};   // keep the theme colour if the photo fails
    img.src = photoUrl();
}
function showBgValue() {
    setText("bg-val", appState.bgOpacity + "%");
}
function stepBg(step) { setBg(Math.round((appState.bgOpacity + step) / 5) * 5); }   /* snap to 5% */
function applyBgInput() {
    var inp = $("bg-input"), v = parseInt(String(inp.value).replace(/[^\d]/g, ""), 10);
    if (!isNaN(v)) { setBg(v); inp.value = ""; inp.blur(); }
}
function setBg(v) {
    v = Math.round(Number(v));
    if (isNaN(v)) { return; }
    appState.bgOpacity = Math.max(0, Math.min(100, v));
    savePref(STORAGE_KEYS.bgOpacity, appState.bgOpacity);
    showBgValue();
    var bg = $("bgphoto");
    if (appState.bgOpacity && bg.style.backgroundImage && bg.style.backgroundImage !== "none") {
        bg.style.display = "block"; bg.style.opacity = String(appState.bgOpacity / 100);
    } else { loadBackgroundPhoto(); }
}

function updateClockAndDate() {
    var now = new Date();
    if (appState.newsPool.news) { if (appState.newsSlot !== newsSlotKey(now) + ":" + now.getHours()) { updateNewsVisibility(now); } }
    var minuteKey = now.getHours() + ":" + now.getMinutes() + ":" + now.getDate();
    if (minuteKey === appState.lastMinuteKey) { return; }
    appState.lastMinuteKey = minuteKey;
    var hhmm = padZero(now.getHours()) + ":" + padZero(now.getMinutes());
    setText("clock", hhmm);
    setText("fc-clock", hhmm);
    refreshClockIcons();

    var dayObj = THAI_DAYS[now.getDay()];
    var circle = $("day-circle");
    if (circle) { circle.style.backgroundColor = dayObj.color; }
    setText("thai-date", dayObj.name + "ที่ " + now.getDate() + " " + THAI_MONTHS[now.getMonth()] + " " + (now.getFullYear() + 543));
    setText("fc-date-text", dayObj.name + "ที่ " + now.getDate() + " " + THAI_MONTHS[now.getMonth()] + " " + (now.getFullYear() + 543));
    setText("bcx-date", dayObj.name + "ที่ " + now.getDate() + " " + THAI_MONTHS[now.getMonth()] + " " + (now.getFullYear() + 543));
    var fcDot = $("fc-dot");
    if (fcDot) { fcDot.style.backgroundColor = dayObj.color; }
    applyClockColor();

    var dk = dateKey(now);
    if (dk !== appState.lastDayKey) {
        appState.lastDayKey = dk;
        updateLunarLine(now);
        updateChips(now);
        appState.calY = now.getFullYear(); appState.calM = now.getMonth() + 1; appState.calPicked = "";
        renderCalendar();
        layoutPage();
    }
    var hourKey = dk + "-" + now.getHours();
    if (hourKey !== appState.lastHourKey) { appState.lastHourKey = hourKey; loadBackgroundPhoto(); }
    if (now.getMinutes() % 30 === 28) { fetchNews(); }   /* fresh just before the news window */
    updateNewsVisibility(now);
    updateSunBar(now);
    checkDailyReload(now);
    renderStrip(now);
    syncFullClock();
    if (appState.shift && now.getMinutes() % 5 === 0) { applyPixelShift(); }
}

function updateLunarLine(now) {
    var y = now.getFullYear(), m = now.getMonth() + 1, d = now.getDate();
    var li = lunarInfo(y, m, d), tm = dateAdd(now, 1);
    var liT = lunarInfo(tm.getFullYear(), tm.getMonth() + 1, tm.getDate());
    var tags = "";
    setText("lunar-text", li ? li.text : "");
    if (li && li.phra) { tags += '<span class="tag tag-phra">วันพระ</span>'; }
    else if (liT && liT.phra) { tags += '<span class="tag tag-phra" style="opacity:0.75;">พรุ่งนี้วันพระ</span>'; }
    var hol = holidayOf(y, m, d);
    if (hol) { tags += '<span class="tag tag-hol">' + escHtml(hol) + '</span>'; }
    setHtml("lunar-tags", tags);
}

function updateChips(now) {
    var html = "", i, d, li, hol, foundPhra = false, foundHol = false;
    for (i = 1; i <= 45 && !(foundPhra && foundHol); i++) {
        d = dateAdd(now, i);
        if (!foundPhra && i <= 15) {
            li = lunarInfo(d.getFullYear(), d.getMonth() + 1, d.getDate());
            if (li && li.phra) {
                foundPhra = true;
                html += '<span class="chip card">🔔 วันพระถัดไป <b>' + d.getDate() + " " + THAI_MONTHS_SHORT[d.getMonth()] + "</b> " +
                        (i === 1 ? "(พรุ่งนี้)" : "(อีก " + i + " วัน)") + "</span>";
            }
        }
        if (!foundHol) {
            hol = holidayOf(d.getFullYear(), d.getMonth() + 1, d.getDate());
            if (hol) {
                foundHol = true;
                html += '<span class="chip card">🎉 ' + escHtml(hol) + " <b>" + (i === 1 ? "พรุ่งนี้" : "อีก " + i + " วัน") + "</b></span>";
            }
        }
    }
    setHtml("chips", html);
}

var SHIFT_OFFSETS = [[0, 0], [3, 2], [5, -2], [2, 3], [4, -1], [1, 2]];
var shiftIndex = 0;
function applyPixelShift() {
    var wrap = $("clock-wrap");
    if (!wrap) { return; }
    if (!appState.shift) { wrap.style.left = "0px"; wrap.style.top = "0px"; return; }
    shiftIndex = (shiftIndex + 1) % SHIFT_OFFSETS.length;
    wrap.style.left = SHIFT_OFFSETS[shiftIndex][0] + "px";
    wrap.style.top = SHIFT_OFFSETS[shiftIndex][1] + "px";
}

/* ===================== Big calendar page ===================== */
var EN_MONTHS = ["JANUARY", "FEBRUARY", "MARCH", "APRIL", "MAY", "JUNE", "JULY", "AUGUST", "SEPTEMBER", "OCTOBER", "NOVEMBER", "DECEMBER"];
var BC_DAYS = ["อาทิตย์", "จันทร์", "อังคาร", "พุธ", "พฤหัส", "ศุกร์", "เสาร์"];
var BC_LOTUS = '<svg class="blot" viewBox="0 0 32 32"><g fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 6c4 4 4 11 0 16c-4-5-4-12 0-16z"/><path d="M16 22c-6 0-10-4-11-9c5 0 9 3 11 9z"/><path d="M16 22c6 0 10-4 11-9c-5 0-9 3-11 9z"/><path d="M5 26h22"/></g></svg>';
function bcMoon(t) {
    var s = '<svg class="bmo" viewBox="0 0 20 20">';
    if (t === "f") { s += '<circle class="mo-f" cx="10" cy="10" r="8.5"/>'; }
    else if (t === "h") { s += '<circle class="mo-o" cx="10" cy="10" r="8.5"/><path class="mo-h" d="M10 1.5a8.5 8.5 0 0 1 0 17z"/>'; }
    else { s += '<circle class="mo-n" cx="10" cy="10" r="8.5"/>'; }
    return s + "</svg>";
}
/* ซ้าย: ไอคอนอากาศ + ต่ำสุด(บน) สูงสุด(ล่าง) + ฝน%  ·  ขวา: วันพระ + พระจันทร์ */
function bcWeather(k) {
    var w = appState.dailyWx[k];
    if (!w) { return ""; }
    var rainNum = typeof w.rain === "number";
    var icon = (rainNum && w.rain > 0) ? '<svg viewBox="0 0 64 64">' + svgCloud("#78909C", -6) + SVG_DROPS + "</svg>" : '<svg viewBox="0 0 64 64">' + SVG_SUN + "</svg>";
    return '<span class="bwl">' + icon + '<span class="bwt"><span class="bwmin">' + w.min + "°</span><span class=\"bwmax\">" + w.max + "°</span>" +
           (rainNum ? '<span class="bwrn">' + w.rain + "%</span>" : "") + "</span></span>";
}
function bcRight(li) {
    if (!li || (!li.phra && !li.moon)) { return ""; }
    return '<span class="bwr">' + (li.phra ? BC_LOTUS : "") + (li.moon ? bcMoon(li.moon) : "") + "</span>";
}
function renderBigCal() {
    var tbl = $("bigcal");
    if (!tbl) { return; }
    if (!appState.calY) { var n0 = new Date(); appState.calY = n0.getFullYear(); appState.calM = n0.getMonth() + 1; }
    var y = appState.calY, m = appState.calM, todayKey = dateKey(new Date());
    var first = new Date(y, m - 1, 1, 12, 0, 0).getDay();
    var days = new Date(y, m, 0, 12, 0, 0).getDate();
    var html = "<tr>", i, d, k, li, hol, cls, cell = 0, inner;
    for (i = 0; i < 7; i++) { html += "<th>" + BC_DAYS[i] + "</th>"; }
    html += "</tr><tr>";
    for (i = 0; i < first; i++) { html += '<td class="e"><div class="bc"></div></td>'; cell++; }
    for (d = 1; d <= days; d++) {
        k = ymdKey(y, m, d);
        li = lunarInfo(y, m, d);
        hol = holidayOf(y, m, d);
        cls = "bc w" + (cell % 7) + (hol ? " hol" : "") + (k === todayKey ? " today" : "");
        inner = '<span class="bn">' + d + "</span>" + bcWeather(k) + bcRight(li) +
                (hol ? '<span class="bh">' + escHtml(hol) + "</span>" : "");
        html += '<td onclick="calPick(' + d + ')"><div class="' + cls + '">' + inner + "</div></td>";
        cell++;
        if (cell % 7 === 0 && d < days) { html += "</tr><tr>"; }
    }
    while (cell % 7 !== 0) { html += '<td class="e"><div class="bc"></div></td>'; cell++; }
    html += "</tr>";
    tbl.innerHTML = html;
    appState.calRows = cell / 7;
    var pm = m === 1 ? 12 : m - 1, nm = m === 12 ? 1 : m + 1;
    setText("bc-th", THAI_MONTHS[m - 1] + " " + (y + 543));
    setText("bc-num", String(m));
    setText("bc-en", EN_MONTHS[m - 1] + " " + y);
    setText("bc-prev-b", "‹ " + THAI_MONTHS_SHORT[pm - 1]);
    setText("bc-next-b", THAI_MONTHS_SHORT[nm - 1] + " ›");
    renderBcTip();
    layoutBigCal();
}
function renderBcTip() {
    var tip = $("bc-tip");
    if (!tip) { return; }
    var pk = appState.calPicked;
    if (!pk) { tip.style.display = "none"; return; }
    var p = pk.split("-"), y = parseInt(p[0], 10), m = parseInt(p[1], 10), d = parseInt(p[2], 10);
    if (y !== appState.calY || m !== appState.calM) { tip.style.display = "none"; return; }
    var li = lunarInfo(y, m, d), hol = holidayOf(y, m, d), dw = appState.dailyWx[pk];
    var dow = new Date(y, m - 1, d, 12, 0, 0).getDay();
    var html = "<b>" + THAI_DAYS[dow].name + "ที่ " + d + " " + THAI_MONTHS_SHORT[m - 1] + "</b>" + (li ? " · " + escHtml(li.text) : "") +
               (li && li.phra ? ' · <b style="color:#F9A825;">วันพระ</b>' : "") + (hol ? ' · <b style="color:#E53935;">' + escHtml(hol) + "</b>" : "");
    if (dw) { html += "<br>" + weatherIcon(dw.code, 1) + " <b>" + dw.max + "°</b>/" + dw.min + "° · ฝน " + dw.rain + "%"; }
    tip.innerHTML = html;
    tip.style.display = "block";
}
function layoutBigCal() {
    var page = $("calpage"), tbl = $("bigcal");
    if (!page || !tbl) { return; }
    var w = window.innerWidth, h = window.innerHeight, rem = 16 * appState.scale;
    page.style.height = h + "px";
    var rows = appState.calRows || 6;
    var avail = h - rem * 0.5 - ($("gh2").offsetHeight > 0 ? $("gh2").offsetHeight + rem * 0.3 : rem * 2.8) - $("bc-head").offsetHeight - rem * 1.8 - rem * 1.7 - 2;   /* 2.8rem = ส่วนหัวบรรทัดเดียวด้านบน */
    var cellH = Math.max(rem * 2.5, Math.floor(avail / rows));
    var cellW = (w - rem * 2) / 7;
    tbl.style.fontSize = Math.floor(Math.min(cellH * 0.62, cellW * 0.55)) + "px";
    var bcs = tbl.getElementsByTagName("div"), i;
    for (i = 0; i < bcs.length; i++) { bcs[i].style.height = cellH + "px"; }
    var hs = tbl.getElementsByClassName("bh"), hf = Math.max(11, Math.floor(Math.min(cellH * 0.13, cellW * 0.16)));
    for (i = 0; i < hs.length; i++) { hs[i].style.fontSize = hf + "px"; }
}

/* ===================== CLOCK page (นาฬิกาใหญ่สุด) ===================== */
/* ใช้ข้อมูลชุดเดียวกับหน้าแรก: เวลา/อุณหภูมิ/ดวงอาทิตย์ (refreshClockIcons) อากาศ (#fc-wx) ข่าว (updateNewsVisibility) */
function syncBigClock() {
    if (setIfChanged("bcx-wx", $("fc-wx").innerHTML.replace(/ id="[^"]*"/g, ""))) { layoutBigClock(); }
}
function layoutBigClock() {
    var page = $("bigclk"), el = $("bcx-clock"), mid = $("bcx-mid");
    if (!page || !el || !mid) { return; }
    var h = window.innerHeight, w = window.innerWidth, rem = 16 * appState.scale;
    page.style.height = h + "px";
    var other = $("bcx-top").offsetHeight + $("bcx-wx").offsetHeight + $("bcx-news").offsetHeight + rem * 2.4;   /* 2.4rem = ที่ของจุดเลื่อนหน้าด้านล่าง */
    var availH = Math.max(100, h - other);
    var availW = w - rem * 2;
    el.style.fontSize = "100px";
    var w100 = el.offsetWidth || 280;
    var size = Math.max(40, Math.floor(Math.min(100 * availW / w100, availH / 0.86)));
    el.style.fontSize = size + "px";
    if (el.offsetWidth > availW) { size = Math.max(40, Math.floor(size * availW / el.offsetWidth)); el.style.fontSize = size + "px"; }   /* วัดซ้ำ: ถ้ายังล้นให้ย่อตามสัดส่วนจริง */
    mid.style.height = availH + "px";
    mid.style.paddingTop = Math.max(0, Math.floor((availH - el.offsetHeight) / 2)) + "px";
}

/* ===================== Pages: Full Clock · Home · Calendar · Menu ===================== */
/* Normal mode: Home + (news) + (football) + 4 menu pages (last: 9 = วิทยุ, 3, 4, 5). Full Clock mode: Full Clock + Full calendar first. */
/* 3 โหมดสลับด้วยปุ่มเดียว: ALL = หน้ารวม · FULL = Full Clock + ปฏิทินเต็ม · CLOCK = นาฬิกาใหญ่ + ปฏิทินเต็ม (แยกหน้า เหมาะจอเล็ก) */
var MODE_ORDER = ["all", "full", "clock"];
var MODE_NAME = { all: "ALL", full: "FULL", clock: "CLOCK" };
function modePages() { return appState.mode === "clock" ? [7, 2] : (appState.mode === "full" ? [0, 2] : [1]); }
function activePages() { return modePages().concat(appState.newsOn ? [8] : [], appState.fbOn ? [6] : [], [5]); }
function modeLabel() { return "โหมด: " + MODE_NAME[appState.mode]; }
function modeButtonHtml() { return '<button type="button" class="btn" onclick="cycleMode()">' + escHtml(modeLabel()) + "</button>"; }
function refreshModeLabels() {
    var t = modeLabel();
    setText("btn-full-top", t); setText("fc-btn", t); setText("sw-full", t); setText("bcx-mode", t); setText("mode-menu", t);
}
/* ตอนเปิด/ปิดข่าวหรือบอล ลำดับหน้าเลื่อน: ให้อยู่หน้าเดิมต่อ */
function stayOnPage(change) {
    var cur = activePages()[appState.page], n;
    change();
    n = activePages().indexOf(cur);
    appState.page = n < 0 ? 0 : n;
    savePref(STORAGE_KEYS.page, appState.page);
}
function pageCount() { return activePages().length; }
function setTrack(px, animate) {
    var tr = $("track");
    if (!tr) { return; }
    var t = "translate3d(" + px + "px,0,0)";
    tr.style.webkitTransition = animate ? "-webkit-transform 0.35s ease" : "none";
    tr.style.transition = animate ? "transform 0.35s ease" : "none";
    tr.style.webkitTransform = t;
    tr.style.transform = t;
}
/* คำนวณขนาดหน้าจอใหม่เมื่อ "ความสูงของส่วนที่วัดไว้เปลี่ยน" (ส่วนหัวเพิ่งโหลดเสร็จ ข้อความขึ้นบรรทัดใหม่ ข้อมูลอากาศมาถึง ฯลฯ)
   ไม่ใช่แค่ตอนหมุนจอ/ย่อขยาย: เรียกทุกวินาที ถ้าค่าที่วัดไม่เปลี่ยนก็ไม่ทำอะไร */
var LAYOUT_WATCH = ["topbar", "bottom", "chips", "left-bottom", "fc-top", "gh2", "fc-extra", "fc-wx", "fc-news", "fc-slots-wrap", "fc-sync", "fc-hint", "bc-head", "bcx-top", "bcx-wx", "bcx-news"];
function layoutWatch() {
    var sig = window.innerWidth + "x" + window.innerHeight, i, el;
    for (i = 0; i < LAYOUT_WATCH.length; i++) { el = $(LAYOUT_WATCH[i]); sig += "," + (el ? el.offsetHeight : 0); }
    if (sig === appState.laySig) { return; }
    var first = !appState.laySig;
    appState.laySig = sig;
    if (!first) { layoutPage(); appState.laySig = null; layoutWatch(); }   /* วัดซ้ำหลังจัดใหม่ เก็บค่าที่นิ่งแล้ว */
}
function layoutPager(w, h) {
    var pg = $("pager"), tr = $("track"), i, el, act = activePages(), on, j;
    if (!pg || !tr) { return; }
    if (appState.page >= act.length) { appState.page = 0; }
    pg.style.height = h + "px";
    tr.style.width = (w * act.length) + "px";
    tr.style.height = h + "px";
    for (i = 0; i < 10; i++) {
        el = $("pg" + i); on = false;
        if (!el) { continue; }
        for (j = 0; j < act.length; j++) { if (act[j] === i) { on = true; } }
        el.style.display = on ? "block" : "none";
        el.style.width = w + "px"; el.style.height = h + "px";
    }
    setTrack(-appState.page * w, false);
    updateDots();
}
function updateDots() {
    var d = $("dots"), i, spans, n = pageCount(), pv = $("nav-prev"), nx = $("nav-next"), hm = $("nav-home");
    if (hm) { hm.style.opacity = appState.page > 0 ? "1" : "0.3"; hm.disabled = appState.page <= 0; }
    if (pv) { pv.style.opacity = appState.page > 0 ? "1" : "0.25"; pv.disabled = appState.page <= 0; }   /* ปุ่ม < > มุมบน เลื่อนหน้า */
    if (nx) { nx.style.opacity = appState.page < n - 1 ? "1" : "0.25"; nx.disabled = appState.page >= n - 1; }
    if (!d) { return; }
    spans = d.getElementsByTagName("span");
    for (i = 0; i < spans.length; i++) {
        spans[i].style.display = i < n ? "inline-block" : "none";
        spans[i].className = "pdot" + (i === appState.page ? " on" : "");
    }
}
function goPage(n, instant) {
    n = Math.max(0, Math.min(pageCount() - 1, n));
    if (n !== appState.page && document.activeElement && document.activeElement.blur) { try { document.activeElement.blur(); } catch (e) {} }
    appState.page = n;
    savePref(STORAGE_KEYS.page, n);
    setTrack(-n * window.innerWidth, !instant);
    updateDots();
    if (onNewsPage()) { showNewsPage(false); }
}
function goMenu() { goPage(activePages().indexOf(5)); }
function cycleMode() {
    var i = MODE_ORDER.indexOf(appState.mode);
    appState.mode = MODE_ORDER[(i + 1) % MODE_ORDER.length];
    appState.fullClock = appState.mode !== "all";
    savePref(STORAGE_KEYS.mode, appState.mode);
    savePref(STORAGE_KEYS.fullClock, appState.fullClock ? "1" : "0");
    appState.page = 0;
    savePref(STORAGE_KEYS.page, 0);
    refreshModeLabels();
    syncHeaders();
    appState.lastMinuteKey = "";
    updateClockAndDate();
    syncFullClock();
    renderCalendar();
    layoutPage();
}
function toggleFullClock() { cycleMode(); }
var swipe = { on: false, lock: "", x0: 0, y0: 0, dx: 0 };
function isFormTag(t) {
    var tag = t && t.tagName ? t.tagName.toLowerCase() : "";
    return tag === "input" || tag === "select" || tag === "textarea" || tag === "option";
}
function onSwipeStart(e) {
    if (!e.touches || e.touches.length !== 1 || isFormTag(e.target)) { swipe.on = false; return; }
    swipe.on = true; swipe.lock = ""; swipe.dx = 0;
    swipe.x0 = e.touches[0].pageX; swipe.y0 = e.touches[0].pageY;
}
function onSwipeMove(e) {
    if (!swipe.on || !e.touches || !e.touches.length) { return; }
    var dx = e.touches[0].pageX - swipe.x0, dy = e.touches[0].pageY - swipe.y0;
    if (!swipe.lock) {
        if (Math.abs(dx) < 8 && Math.abs(dy) < 8) { return; }
        swipe.lock = Math.abs(dx) > Math.abs(dy) * 1.3 ? "h" : "v";
    }
    if (swipe.lock !== "h") { return; }
    if (e.preventDefault) { e.preventDefault(); }
    var p = appState.page;
    if ((p === 0 && dx > 0) || (p === pageCount() - 1 && dx < 0)) { dx = dx / 3; }
    swipe.dx = dx;
    setTrack(-p * window.innerWidth + dx, false);
}
function onSwipeEnd() {
    if (!swipe.on) { return; }
    swipe.on = false;
    if (swipe.lock !== "h") { return; }
    var w = window.innerWidth, th = Math.min(w * 0.15, 80), p = appState.page;
    if (swipe.dx < -th) { p++; } else if (swipe.dx > th) { p--; }
    goPage(p);
}
function onPageKey(e) {
    if (isFormTag(e.target)) { return; }
    if (e.keyCode === 37) { goPage(appState.page - 1); }
    else if (e.keyCode === 39) { goPage(appState.page + 1); }
}
function initPager() {
    var pg = $("pager");
    pg.addEventListener("touchstart", onSwipeStart, false);
    pg.addEventListener("touchmove", onSwipeMove, false);
    pg.addEventListener("touchend", onSwipeEnd, false);
    pg.addEventListener("touchcancel", onSwipeEnd, false);
    pg.addEventListener("scroll", function () { if (pg.scrollLeft) { pg.scrollLeft = 0; } }, false);
    document.addEventListener("keydown", onPageKey, false);
    var n = parseInt(loadPref(STORAGE_KEYS.page, "0"), 10);
    appState.page = (isNaN(n) || n < 0 || n >= pageCount()) ? 0 : n;
    updateDots();
}

/* ===================== Month calendar ===================== */
function renderCalendar() {
    if (!appState.calY) { var n0 = new Date(); appState.calY = n0.getFullYear(); appState.calM = n0.getMonth() + 1; }
    var y = appState.calY, m = appState.calM;
    var now = new Date();
    var todayKey = dateKey(now);
    var first = new Date(y, m - 1, 1, 12, 0, 0).getDay();
    var days = new Date(y, m, 0, 12, 0, 0).getDate();
    var heads = ["อา", "จ", "อ", "พ", "พฤ", "ศ", "ส"];
    var html = "<tr>", i, d, cls, li, hol, k, cell = 0;
    for (i = 0; i < 7; i++) { html += '<th class="mu' + (i === 0 ? " sun" : "") + '">' + heads[i] + "</th>"; }
    html += "</tr><tr>";
    for (i = 0; i < first; i++) { html += '<td class="e"></td>'; cell++; }
    var monthHols = [];
    for (d = 1; d <= days; d++) {
        k = ymdKey(y, m, d);
        li = lunarInfo(y, m, d);
        hol = holidayOf(y, m, d);
        cls = "card";
        if (cell % 7 === 0 || hol) { cls += " red"; }
        if (k === todayKey) { cls += " today"; }
        if (k === appState.calPicked) { cls += " picked"; }
        if (hol) { monthHols.push(d + " " + hol); }
        html += '<td class="' + cls + '" onclick="calPick(' + d + ')">' + d + (li && li.phra ? '<i class="dot"></i>' : "") + "</td>";
        cell++;
        if (cell % 7 === 0 && d < days) { html += "</tr><tr>"; }
    }
    while (cell % 7 !== 0) { html += '<td class="e"></td>'; cell++; }
    html += "</tr>";
    $("cal").innerHTML = html;
    appState.calRows = cell / 7;
    setText("cal-title", (appState.narrow ? THAI_MONTHS[m - 1] : THAI_MONTHS_SHORT[m - 1]) + " " + (y + 543));
    renderCalInfo(monthHols);
    renderBigCal();
}

function renderCalInfo(monthHols) {
    var html = "";
    if (appState.calPicked) {
        var p = appState.calPicked.split("-"), y = parseInt(p[0], 10), m = parseInt(p[1], 10), d = parseInt(p[2], 10);
        var li = lunarInfo(y, m, d), hol = holidayOf(y, m, d);
        var dow = new Date(y, m - 1, d, 12, 0, 0).getDay();
        html += "<b>" + THAI_DAYS[dow].name + "ที่ " + d + " " + THAI_MONTHS_SHORT[m - 1] + "</b><br>" + (li ? escHtml(li.text) : "") +
                (li && li.phra ? ' <span style="color:#F9A825;font-weight:700;">วันพระ</span>' : "") +
                (hol ? '<br><span class="r">' + escHtml(hol) + "</span>" : "");
    } else {
        html += "<i></i>วันพระ · <span class=\"r\">แดง</span>=อาทิตย์/วันหยุด";
        var i;
        for (i = 0; i < monthHols.length; i++) { html += "<br>" + escHtml(monthHols[i]); }
    }
    setHtml("cal-info", html);
}

function layoutCalendar(mainH) {
    var rows = appState.calRows || 6;
    var rem = 16 * appState.scale;
    var cellH;
    if (!appState.narrow) {
        var infoMin = rem * 4.2;
        cellH = Math.floor((mainH - rem * 1.9 - rem * 1.5 - infoMin - rows * 2) / rows);
        cellH = Math.max(rem * 1.6, Math.min(cellH, rem * 4.4));
    } else {
        cellH = Math.max(rem * 2.2, Math.min(window.innerHeight * 0.065, rem * 3.4));
    }
    var tds = $("cal").getElementsByTagName("td"), i;
    for (i = 0; i < tds.length; i++) { tds[i].style.height = cellH + "px"; }
    var fs = Math.min(cellH * 0.42, $("right").clientWidth / 7 * 0.5);
    $("cal").style.fontSize = Math.max(11, fs) + "px";
    var info = $("cal-info");
    if (!appState.narrow) {
        info.style.maxHeight = Math.max(rem * 2, mainH - rem * 1.9 - rem * 1.5 - rows * (cellH + 2) - rem * 0.6) + "px";
    } else { info.style.maxHeight = "none"; }
}

function calPick(d) {
    var k = ymdKey(appState.calY, appState.calM, d);
    appState.calPicked = (appState.calPicked === k) ? "" : k;
    renderCalendar();
    renderStrip(new Date());
    layoutCalendar(parseFloat($("main").style.height) || 0);
    armCalReturn();
}
function calClearPick() {
    appState.calPicked = "";
    renderCalendar();
    renderStrip(new Date());
    layoutCalendar(parseFloat($("main").style.height) || 0);
}
function calToday() {
    var now = new Date();
    appState.calY = now.getFullYear(); appState.calM = now.getMonth() + 1; appState.calPicked = "";
    renderCalendar(); renderStrip(now); layoutPage();
}
function calMove(step) {
    var m = appState.calM + step, y = appState.calY;
    if (m < 1) { m = 12; y--; }
    if (m > 12) { m = 1; y++; }
    appState.calM = m; appState.calY = y; appState.calPicked = "";
    renderCalendar();
    layoutPage();
    armCalReturn();
}
function armCalReturn() {
    if (appState.calReturnTimer) { clearTimeout(appState.calReturnTimer); }
    appState.calReturnTimer = setTimeout(function () {
        var now = new Date();
        appState.calY = now.getFullYear(); appState.calM = now.getMonth() + 1; appState.calPicked = "";
        renderCalendar(); renderStrip(now); layoutPage();
    }, 60000);
}

/* ===================== Weather icons (inline SVG, 64x64) ===================== */
var SVG_SUN = '<circle cx="32" cy="32" r="12" fill="#FFB300"/><g stroke="#FFB300" stroke-width="4" stroke-linecap="round"><path d="M32 6v8M32 50v8M6 32h8M50 32h8M13.6 13.6l5.7 5.7M44.7 44.7l5.7 5.7M13.6 50.4l5.7-5.7M44.7 19.3l5.7-5.7"/></g>';
var SVG_MOON = '<path d="M40 10a22 22 0 1 0 14 34A18 18 0 0 1 40 10z" fill="#FBC02D"/>';
var SVG_SUN_S = '<g transform="translate(-6,-8) scale(.8)">' + SVG_SUN + '</g>';
var SVG_MOON_S = '<g transform="translate(-4,-6) scale(.75)">' + SVG_MOON + '</g>';
function svgCloud(c, dy) { return '<path transform="translate(0,' + dy + ')" d="M18 46h30a10 10 0 0 0 0-20 14 14 0 0 0-27-3A11 11 0 0 0 18 46z" fill="' + c + '"/>'; }
var SVG_DROPS = '<g stroke="#1E88E5" stroke-width="4" stroke-linecap="round"><path d="M22 50l-3 7M32 50l-3 7M42 50l-3 7"/></g>';
var SVG_DRIZ = '<g fill="#42A5F5"><circle cx="22" cy="53" r="2.5"/><circle cx="32" cy="56" r="2.5"/><circle cx="42" cy="53" r="2.5"/></g>';
var SVG_HEAVY = '<g stroke="#1565C0" stroke-width="4" stroke-linecap="round"><path d="M18 49l-4 9M27 49l-4 9M36 49l-4 9M45 49l-4 9"/></g>';
var SVG_BOLT = '<path d="M34 42l-8 12h7l-3 9 11-14h-7l4-7z" fill="#FFD600" stroke="#F57F17" stroke-width="1.5" stroke-linejoin="round"/>';
var SVG_FOG = '<g stroke="#90A4AE" stroke-width="4" stroke-linecap="round"><path d="M12 50h40M16 57h32"/></g>';

function weatherIcon(code, isDay) {
    var body, night = (isDay === 0);
    if (code === 0) { body = night ? SVG_MOON : SVG_SUN; }
    else if (code === 1 || code === 2) { body = (night ? SVG_MOON_S : SVG_SUN_S) + svgCloud("#CFD8DC", 4); }
    else if (code === 3) { body = svgCloud("#90A4AE", 0); }
    else if (code === 45 || code === 48) { body = svgCloud("#B0BEC5", -6) + SVG_FOG; }
    else if (code >= 51 && code <= 57) { body = svgCloud("#90A4AE", -6) + SVG_DRIZ; }
    else if (code === 61 || code === 66 || code === 63) { body = svgCloud("#78909C", -6) + SVG_DROPS; }
    else if (code === 65 || code === 67 || code === 82) { body = svgCloud("#546E7A", -6) + SVG_HEAVY; }
    else if (code === 80 || code === 81) { body = (night ? SVG_MOON_S : SVG_SUN_S) + svgCloud("#90A4AE", -2) + SVG_DROPS; }
    else if (code >= 95) { body = svgCloud("#455A64", -8) + SVG_BOLT; }
    else { body = svgCloud("#B0BEC5", 0); }
    return '<svg class="wico" viewBox="0 0 64 64">' + body + "</svg>";
}
function describeWeatherCode(code, isDay) {
    if (code === 0) return isDay === 0 ? "ฟ้าใส" : "ท้องฟ้าแจ่มใส";
    if (code === 1 || code === 2) return "มีเมฆบางส่วน";
    if (code === 3) return "มีเมฆมาก";
    if (code === 45 || code === 48) return "มีหมอก";
    if (code >= 51 && code <= 57) return "ฝนปรอย";
    if (code === 65 || code === 67 || code === 82) return "ฝนตกหนัก";
    if (code >= 61 && code <= 67) return "ฝนตก";
    if (code === 80 || code === 81) return "ฝนเป็นช่วงๆ";
    if (code >= 95) return "พายุฝนฟ้าคะนอง";
    return "อากาศทั่วไป";
}
function getPm25Level(v) {
    if (typeof v !== "number" || isNaN(v)) { return { text: "--", color: "#9aa0a6" }; }
    if (v <= 15) return { text: "ดีมาก", color: "#1E88E5" };
    if (v <= 25) return { text: "ดี", color: "#43A047" };
    if (v <= 37.5) return { text: "ปานกลาง", color: "#F9A825" };
    if (v <= 75) return { text: "เริ่มมีผลกระทบ", color: "#FB8C00" };
    return { text: "มีผลต่อสุขภาพ", color: "#E53935" };
}
function uvLevelText(uv) {
    if (uv < 3) return "ต่ำ"; if (uv < 6) return "ปานกลาง"; if (uv < 8) return "สูง"; if (uv < 11) return "สูงมาก"; return "อันตราย";
}
function timeFromIso(iso) { var m = String(iso || "").match(/T(\d{2}):(\d{2})/); return m ? m[1] + ":" + m[2] : "--:--"; }
function isoToDate(iso) {
    var m = String(iso || "").match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
    return m ? new Date(parseInt(m[1], 10), parseInt(m[2], 10) - 1, parseInt(m[3], 10), parseInt(m[4], 10), parseInt(m[5], 10), 0) : null;
}

/* ===================== Weather fetch (cached on device) ===================== */
function scheduleWeatherRetry() {
    if (appState.weatherRetryTimer) { return; }
    appState.weatherRetryTimer = setTimeout(function () { appState.weatherRetryTimer = null; fetchWeather(); }, 90 * 1000);
}
function xhrGet(url, timeout, ok, fail) {
    if (appState.netOff) { setTimeout(function () { fail("offline"); }, 0); return; }   /* Net Off: ไม่เรียกเครือข่ายเลย */
    try {
        var xhr = new XMLHttpRequest();
        var done = false;
        xhr.open("GET", url, true);
        xhr.timeout = timeout;
        xhr.ontimeout = function () { if (!done) { done = true; fail("timeout"); } };
        xhr.onreadystatechange = function () {
            if (xhr.readyState !== 4 || done) { return; }
            done = true;
            if (xhr.status === 200 && xhr.responseText) {
                var data = null;
                try { data = JSON.parse(xhr.responseText); } catch (e) { fail("parse"); return; }
                ok(data, xhr.responseText);
            } else { fail("status " + xhr.status); }
        };
        xhr.send(null);
    } catch (e) { fail("network"); }
}

function fetchWeather() {
    var loc = getLocationById(appState.locationId);
    setText("location-label", "📍 " + loc.shortLabel);
    setText("loc-coord", "ตำแหน่งที่ใช้: " + loc.label + " (" + loc.lat + ", " + loc.lon + ")");
    var url = "https://api.open-meteo.com/v1/forecast?latitude=" + loc.lat + "&longitude=" + loc.lon +
        "&current=temperature_2m,precipitation,weather_code,is_day" +
        "&hourly=temperature_2m,precipitation_probability,weather_code,is_day,uv_index" +
        "&daily=sunrise,sunset,uv_index_max,weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max" +
        "&timezone=Asia%2FBangkok&forecast_days=16";
    xhrGet(url, 15000, function (data, raw) {
        try {
            renderWeather(data, false);
            savePref(STORAGE_KEYS.weatherCache, JSON.stringify({ loc: appState.locationId, t: new Date().getTime(), d: data }));
        } catch (e) { setText("sync-text", "อ่านข้อมูลอากาศไม่สำเร็จ — จะลองใหม่"); scheduleWeatherRetry(); }
    }, function () {
        setText("sync-text", "เชื่อมต่ออากาศไม่ได้ — แสดงข้อมูลล่าสุดที่จำไว้ จะลองใหม่ใน 1–2 นาที");
        scheduleWeatherRetry();
    });
    var aq = "https://air-quality-api.open-meteo.com/v1/air-quality?latitude=" + loc.lat + "&longitude=" + loc.lon + "&current=pm2_5&timezone=Asia%2FBangkok";
    xhrGet(aq, 15000, function (data) {
        var v = (data.current && typeof data.current.pm2_5 === "number") ? Math.round(data.current.pm2_5 * 10) / 10 : null;
        renderPm(v);
        if (v !== null) { savePref(STORAGE_KEYS.pmCache, JSON.stringify({ loc: appState.locationId, v: v })); }
    }, function () {});
}

function renderPm(v) {
    var lvl = getPm25Level(v);
    setText("now-pm", v !== null ? String(v) : "--");
    setText("now-pm-badge", lvl.text);
    var b = $("now-pm-badge");
    if (b) { b.style.backgroundColor = lvl.color; }
    syncFullClock();
}

function loadCachedWeather() {
    try {
        var c = JSON.parse(loadPref(STORAGE_KEYS.weatherCache, "null"));
        if (c && c.loc === appState.locationId && c.d) { renderWeather(c.d, c.t); }
        var p = JSON.parse(loadPref(STORAGE_KEYS.pmCache, "null"));
        if (p && p.loc === appState.locationId) { renderPm(p.v); }
    } catch (e) {}
}

function renderWeather(data, cachedTime) {
    var cur = data.current || {}, hourly = data.hourly || {}, daily = data.daily || {};
    var times = hourly.time || [], temps = hourly.temperature_2m || [], rains = hourly.precipitation_probability || [];
    var codes = hourly.weather_code || hourly.weathercode || [], isDays = hourly.is_day || [];
    var now = new Date();
    var nowKey = dateKey(now) + "T" + padZero(now.getHours()) + ":00";
    var nowIdx = -1, i;
    for (i = 0; i < times.length; i++) { if (times[i] === nowKey) { nowIdx = i; break; } }

    var code = typeof cur.weather_code === "number" ? cur.weather_code : (nowIdx >= 0 ? codes[nowIdx] : 2);
    var isDay = typeof cur.is_day === "number" ? cur.is_day : (nowIdx >= 0 ? isDays[nowIdx] : 1);
    var temp = typeof cur.temperature_2m === "number" ? cur.temperature_2m : (nowIdx >= 0 ? temps[nowIdx] : null);
    if (cachedTime) { // cached data: use the hourly row for the current time
        if (nowIdx >= 0) { code = codes[nowIdx]; isDay = isDays[nowIdx]; temp = temps[nowIdx]; }
    }
    setHtml("now-icon", weatherIcon(code, isDay));
    setText("now-temp", temp !== null && temp !== undefined ? Math.round(temp) + "°C" : "--°C");
    setText("now-cond", describeWeatherCode(code, isDay));
    setText("now-rain", nowIdx >= 0 && typeof rains[nowIdx] === "number" ? Math.round(rains[nowIdx]) + "%" : "--%");

    var uv = daily.uv_index_max || [], uvH = hourly.uv_index || [], dmaxT = daily.temperature_2m_max || [];
    var tKey = dateKey(now), hiT = -1, hiTv = -999, hiU = -1, hiUv = -1;
    for (i = 0; i < times.length; i++) {
        if (String(times[i]).substr(0, 10) !== tKey) { continue; }
        if (typeof temps[i] === "number" && temps[i] > hiTv) { hiTv = temps[i]; hiT = i; }
        if (typeof uvH[i] === "number" && uvH[i] > hiUv) { hiUv = uvH[i]; hiU = i; }
    }
    if (hiT >= 0) { setText("tmax", Math.round(hiTv) + "°"); setText("tmax-t", timeFromIso(times[hiT]) + " น."); }
    else if (typeof dmaxT[0] === "number") { setText("tmax", Math.round(dmaxT[0]) + "°"); setText("tmax-t", ""); }
    if (hiU >= 0) {
        setText("uv-max", String(Math.round(hiUv))); setText("uv-level", "(" + uvLevelText(hiUv) + ")");
        setText("uv-t", hiUv >= 0.5 ? timeFromIso(times[hiU]) + " น." : "");
    } else if (typeof uv[0] === "number") {
        setText("uv-max", String(Math.round(uv[0]))); setText("uv-level", "(" + uvLevelText(uv[0]) + ")"); setText("uv-t", "");
    }

    var rises = daily.sunrise || [], sets = daily.sunset || [];
    appState.sunRise = isoToDate(rises[0]); appState.sunSet = isoToDate(sets[0]); appState.nextRise = isoToDate(rises[1]);
    appState.prevSet = null;
    updateSunBar(now);

    // daily summary (for the 7-day strip and calendar icons)
    var dd = daily.time || [], dc = daily.weather_code || [], dmax = daily.temperature_2m_max || [], dmin = daily.temperature_2m_min || [],
        drain = daily.precipitation_probability_max || [];
    appState.dailyWx = {};
    for (i = 0; i < dd.length; i++) {
        if (typeof dmax[i] === "number" && typeof dmin[i] === "number") {
            appState.dailyWx[dd[i]] = { code: dc[i], max: Math.round(dmax[i]), min: Math.round(dmin[i]), rain: typeof drain[i] === "number" ? Math.round(drain[i]) : "--" };
        }
    }
    appState.wxData = data;
    if (appState.calY) { renderBigCal(); }
    appState.sky = { code: code, isDay: isDay, hour: nowKey };
    refreshClockIcons();
    appState.stripKey = "";
    renderStrip(now);
    renderBcTip();
    updateRainAlert(times, rains, codes, nowIdx);

    var stamp = cachedTime ? new Date(cachedTime) : now;
    setText("sync-text", (cachedTime ? "ข้อมูลที่จำไว้ " : "อัปเดตอากาศ ") + padZero(stamp.getHours()) + ":" + padZero(stamp.getMinutes()) +
            (cachedTime ? " (กำลังโหลดใหม่...)" : "") + " · " + getLocationById(appState.locationId).shortLabel);
    if (!appState.narrow) { layoutPage(); }
    syncFullClock();
}

/* Bottom strip: picked calendar day (1 min) > :00-:30 7-day > :31-:59 today every 3 h */
function stripMode(now) {
    if (appState.calPicked) { return "day:" + appState.calPicked; }
    return now.getMinutes() <= 30 ? "week" : "today";
}
/* พื้นหลังกล่องพยากรณ์ตามสีของวัน (จางประมาณ 14%) เฉพาะตอนเปิดสวิตช์ "นาฬิกาสีตามวัน" */
function dayBgStyle(dow) {
    if (!appState.dayColor) { return ""; }
    var n = parseInt(THAI_DAYS[dow].color.substr(1), 16);
    return "background:rgba(" + (n >> 16) + "," + ((n >> 8) & 255) + "," + (n & 255) + ",0.14);";
}
function slotHtml(label, icon, main, rainVal, extraCls, style) {
    return '<div class="slot card' + (extraCls || "") + '"' + (style ? ' style="' + style + '"' : "") + '><span class="si">' + icon + '</span><span class="sx"><span class="t">' + label +
           '</span><span class="tp">' + main + '</span><span class="' + (rainVal >= 60 ? "hi" : "mu") + '">ฝน ' + rainVal + "%</span></span></div>";
}
/* แจ้งเตือนฝนเข้าคิว (priority สูงสุด: แทรกหน้ารายการฝนอื่น ก่อนผลกีฬา) · หนึ่งครั้งต่อรอบ 30 นาที */
function pushRainAlert(html, now) {
    var minute = Math.floor(now.getTime() / 60000), key = appState.rainStart + ":" + Math.floor((minute - appState.rainStart) / 30);
    if (key === appState.rainPushed || typeof fbPushRain !== "function") { return; }
    appState.rainPushed = key;
    fbPushRain(html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").replace(/^\s*[\u2614\u26C8\uFE0F]+\s*/, "").trim());
}
function renderStrip(now) {
    var data = appState.wxData;
    if (!data) { return; }
    var mode = stripMode(now), rain = mode.substr(0, 4) === "day:" ? "" : rainNotice(now);
    appState.rainOn = !!rain;
    syncHomeMerge();
    var key = mode + "|" + now.getHours() + "|" + dateKey(now) + "|" + rain + "|" + appState.dayColor;
    if (rain) { pushRainAlert(rain, now); }   /* v81: ฝนเข้าคิวแถบเดียวกับกีฬา */
    if (key === appState.stripKey) { return; }
    appState.stripKey = key;
    var hourly = data.hourly || {}, times = hourly.time || [], temps = hourly.temperature_2m || [], rains = hourly.precipitation_probability || [];
    var codes = hourly.weather_code || hourly.weathercode || [], isDays = hourly.is_day || [];
    var html = "", i, n = 0, r, label = "";
    if (mode === "week") {
        label = "พยากรณ์ 7 วัน";
        var d, k, w, dow, col, dark = DARK_THEMES[appState.theme];
        for (i = 0; i < 7; i++) {
            d = dateAdd(now, i); k = dateKey(d); w = appState.dailyWx[k];
            if (!w) { continue; }
            dow = d.getDay();
            col = dark ? THAI_DAYS[dow].light : THAI_DAYS[dow].dark;
            html += '<div class="slot card" style="border-top:0.3rem solid ' + THAI_DAYS[dow].color + ';' + dayBgStyle(dow) + '"><span class="si">' + weatherIcon(w.code, 1) + '</span><span class="sx"><span class="t" style="color:' + col + ';">' +
                    (i === 0 ? "วันนี้" : (i === 1 ? "พรุ่งนี้" : ["อาทิตย์", "จันทร์", "อังคาร", "พุธ", "พฤหัสฯ", "ศุกร์", "เสาร์"][dow] + " " + d.getDate())) +
                    '</span><span class="tp">' + w.max + '°<span class="mu" style="font-size:0.8em;">/' + w.min +
                    '°</span></span><span class="' + (w.rain >= 60 ? "hi" : "mu") + '">ฝน ' + w.rain + "%</span></span></div>";
            n++;
        }
    } else {
        var nowKey = dateKey(now) + "T" + padZero(now.getHours()) + ":00", start = -1, prefix = "", dt, lab;
        if (mode === "today") {
            label = "วันนี้ ทุก 3 ชม.";
            for (i = 0; i < times.length; i++) { if (times[i] === nowKey) { start = i + 1; break; } }
            if (start < 0) { start = 0; }
        } else {
            var pk = mode.substr(4), pp = pk.split("-");
            var pdow = new Date(parseInt(pp[0], 10), parseInt(pp[1], 10) - 1, parseInt(pp[2], 10), 12, 0, 0).getDay();
            label = "พยากรณ์ " + THAI_DAYS[pdow].name + "ที่ " + parseInt(pp[2], 10) + " " + THAI_MONTHS_SHORT[parseInt(pp[1], 10) - 1];
            for (i = 0; i < times.length; i++) { if (times[i] === pk + "T00:00") { start = i; break; } }
        }
        for (i = start; start >= 0 && i < times.length && n < 8; i += 3) {
            if (mode !== "today" && times[i].substr(0, 10) !== mode.substr(4)) { break; }
            dt = isoToDate(times[i]);
            r = typeof rains[i] === "number" ? Math.round(rains[i]) : "--";
            lab = timeFromIso(times[i]);
            var sdow = dt ? dt.getDay() : now.getDay();
            html += slotHtml(lab, weatherIcon(codes[i], isDays[i]), typeof temps[i] === "number" ? Math.round(temps[i]) + "°" : "--", r, "", dayBgStyle(sdow) + "border-bottom:0.3rem solid " + THAI_DAYS[sdow].color + ";");
            n++;
        }
        if (n === 0) {
            html = '<div class="slot card" style="padding:0.9rem;">ยังไม่มีพยากรณ์ของวันนี้ (มีล่วงหน้าประมาณ 16 วัน และไม่มีของวันที่ผ่านมาแล้ว)</div>';
        }
    }
    setHtml("slots", html);
    setText("strip-label", label);
    syncFullClock();
}

function updateRainAlert(times, rains, codes, nowIdx) {
    var box = $("rain-alert");
    if (!box) { return; }
    var maxP = -1, i, from = -1, to = -1, thunder = false;
    if (nowIdx >= 0) {
        for (i = nowIdx; i <= nowIdx + 3 && i < rains.length; i++) {
            if (typeof rains[i] === "number" && rains[i] >= 60) {
                if (from < 0) { from = i; }
                to = i;
                if (rains[i] > maxP) { maxP = rains[i]; }
                if (codes[i] >= 95) { thunder = true; }
            }
        }
    }
    if (maxP >= 60) {
        var txt = "ระวังฝน " + (from === nowIdx ? "ตอนนี้" : timeFromIso(times[from])) +
                  (to > from ? "–" + timeFromIso(times[to + 1] || times[to]) : "") + " โอกาส " + Math.round(maxP) + "%" + (thunder ? " มีพายุฝนฟ้าคะนอง" : "");
        box.innerHTML = msgHtml({ time: newsTimeLabel(new Date()), icons: thunder ? "\u2614\u26C8\uFE0F" : "\u2614", tag: "เตือนฝน", cls: " news-warn", pri: "\u26A0\uFE0F", text: txt });
        box.style.display = "block";
    } else { box.style.display = "none"; }
}

function updateSunBar(now) {
    var fill = $("sunfill"), bar = $("sunbar");
    if (!fill || !appState.sunRise || !appState.sunSet) { return; }
    var t = now.getTime(), rise = appState.sunRise.getTime(), set = appState.sunSet.getTime(), pct;
    if (t >= rise && t <= set) {
        bar.className = "";
        pct = (t - rise) / (set - rise);
        setText("sun-left", "☀ ขึ้น " + padZero(appState.sunRise.getHours()) + ":" + padZero(appState.sunRise.getMinutes()));
        setText("sun-right", "ตก " + padZero(appState.sunSet.getHours()) + ":" + padZero(appState.sunSet.getMinutes()) + " 🌇");
    } else {
        bar.className = "night";
        var nr = (t > set && appState.nextRise) ? appState.nextRise.getTime() : rise;
        var ps = (t > set) ? set : set - 86400000;
        pct = (t - ps) / (nr - ps);
        var nrD = new Date(nr), psD = new Date(ps);
        setText("sun-left", "🌙 ตก " + padZero(psD.getHours()) + ":" + padZero(psD.getMinutes()));
        setText("sun-right", "ขึ้น " + padZero(nrD.getHours()) + ":" + padZero(nrD.getMinutes()) + " 🌅");
    }
    pct = Math.max(0, Math.min(1, pct));
    fill.style.width = Math.round(pct * 1000) / 10 + "%";
}

/* ===================== News: :00-:04 and :30-:34, shown in place of the current weather ===================== */
function scheduleNewsRetry() {
    if (appState.newsRetryTimer) { return; }
    appState.newsRetryTimer = setTimeout(function () { appState.newsRetryTimer = null; fetchNews(); }, 3 * 60 * 1000);
}
/* ---------- พื้นที่ข่าว: อ./จ. → จังหวัดใกล้เคียง → ภูมิภาค ---------- */
/* ชื่อจังหวัดที่เป็นคำทั่วไป ต้องมี "จ." หรือ "จังหวัด" นำหน้าจึงนับ */
var NEWS_PLAIN_WORDS = { "เลย": 1, "ตาก": 1, "แพร่": 1, "น่าน": 1 };
var NEWS_TTL = 10 * 60 * 1000;
var nearCache = {};
function provinceWords(p) {
    if (NEWS_PLAIN_WORDS[p]) { return ["จ." + p, "จ. " + p, "จังหวัด" + p, "เมือง" + p]; }
    return p === "กรุงเทพมหานคร" ? [p, "กรุงเทพ", "กทม"] : [p];
}
function districtWords(d) { return d.length <= 3 ? ["อ." + d, "อำเภอ" + d] : [d]; }
function locationNames(loc) { return districtWords(loc.district).concat(provinceWords(loc.province)); }
/* 4 จังหวัดที่ใกล้ที่สุด คิดจากพิกัดเฉลี่ยของอำเภอในแต่ละจังหวัด */
function nearProvinces(prov) {
    if (nearCache[prov]) { return nearCache[prov]; }
    var sum = {}, i, loc, s, p, list = [];
    for (i = 0; i < THAI_LOCATIONS.length; i++) {
        loc = THAI_LOCATIONS[i];
        if (loc.id.indexOf("amp_") !== 0) { continue; }
        s = sum[loc.province] || (sum[loc.province] = { lat: 0, lon: 0, n: 0 });
        s.lat += loc.lat; s.lon += loc.lon; s.n++;
    }
    if (!sum[prov]) { return []; }
    var lat = sum[prov].lat / sum[prov].n, lon = sum[prov].lon / sum[prov].n;
    for (p in sum) {
        if (p === prov) { continue; }
        var dy = sum[p].lat / sum[p].n - lat, dx = (sum[p].lon / sum[p].n - lon) * 0.97;
        list.push({ p: p, d: dx * dx + dy * dy });
    }
    list.sort(function (a, b) { return a.d - b.d; });
    var out = [];
    for (i = 0; i < 4 && i < list.length; i++) { out.push(list[i].p); }
    nearCache[prov] = out;
    return out;
}
function regionOf(prov) {
    var i;
    for (i = 0; i < NEWS_REGIONS.length; i++) {
        if (("|" + NEWS_REGIONS[i].provinces + "|").indexOf("|" + prov + "|") !== -1) { return NEWS_REGIONS[i]; }
    }
    return NEWS_REGIONS[0];
}
/* ---------- ตัดข่าวเรื่องเดียวกันจากคนละสำนัก ---------- */
function titleGrams(title, skip) {
    var t = String(title).toLowerCase(), i, set = {}, n = 0, g;
    for (i = 0; skip && i < skip.length; i++) { t = t.split(skip[i]).join(""); }
    t = t.replace(/[\s\.,:;!\?'"“”‘’\(\)\[\]\-–—|\/…ฯๆ#]/g, "");
    for (i = 0; i + 3 <= t.length; i++) {
        g = t.substr(i, 3);
        if (!set.hasOwnProperty(g)) { set[g] = 1; n++; }
    }
    return { set: set, n: n };
}
function sameStory(a, b) {
    if (!a.n || !b.n) { return false; }
    var k, common = 0;
    for (k in a.set) { if (a.set.hasOwnProperty(k) && b.set.hasOwnProperty(k)) { common++; } }
    return 2 * common / (a.n + b.n) >= 0.5 || common / Math.min(a.n, b.n) >= 0.8;
}
/* list เรียงใหม่ไปเก่าแล้ว: เก็บข่าวใหม่สุดของแต่ละเรื่อง */
function dedupeNews(list) {
    var out = [], grams = [], i, j, g, dup, loc = getLocationById(appState.locationId);
    var skip = [loc.province, loc.district, "จังหวัด"];
    for (i = 0; i < list.length; i++) {
        g = titleGrams(list[i].title, skip); dup = false;
        for (j = 0; j < grams.length && !dup; j++) { dup = sameStory(g, grams[j]); }
        if (!dup) { out.push(list[i]); grams.push(g); }
    }
    return out;
}
/* ---------- ไฟล์ข่าวที่ GitHub Actions ดึงเก็บไว้ (scripts/update_news.py) ---------- */
var NEWS_BASE = ghRaw("news-data") + "news/";
var newsFiles = {};
/* done(data) · ดึงไม่ได้จะคืนไฟล์ที่เคยได้ หรือ null */
function loadNewsFile(name, force, done) {
    var hit = newsFiles[name], now = new Date().getTime();
    if (!force && hit && now - hit.at < NEWS_TTL) { done(hit.data); return; }
    xhrGet(NEWS_BASE + name + ".json?t=" + Math.floor(now / NEWS_TTL), 20000, function (data) {
        if (!data || !data.items) { done(hit ? hit.data : null); return; }
        newsFiles[name] = { at: new Date().getTime(), data: data };
        done(data);
    }, function () { done(hit ? hit.data : null); });
}
/* โหลดหลายไฟล์ แล้วกรองตามอายุและคำในหัวข้อ
   parts = [{file, words, tag}] · done(list, updated) หรือ done(null) เมื่อดึงไม่ได้เลย */
function loadNews(parts, hours, force, done) {
    var results = [], left = parts.length;
    function finish() {
        var list = [], seen = {}, updated = 0, got = 0, i, j, p, data, it, d, age, k, ok;
        var now = new Date().getTime();
        for (i = 0; i < parts.length; i++) {
            p = parts[i]; data = results[i];
            if (!data) { continue; }
            got++;
            if (data.updated > updated) { updated = data.updated; }
            for (j = 0; j < data.items.length; j++) {
                it = data.items[j]; d = new Date(it[2] * 1000); age = (now - d.getTime()) / 3600000;
                if (!it[0] || seen[it[0]] || age > hours || age < -1) { continue; }
                ok = !p.words;
                for (k = 0; p.words && !ok && k < p.words.length; k++) { ok = it[0].indexOf(p.words[k]) !== -1; }
                if (!ok) { continue; }
                seen[it[0]] = 1;
                list.push({ title: it[0], src: it[1], time: d, link: /^https?:\/\//.test(it[3] || "") ? it[3] : "", tag: p.tag });
            }
        }
        list.sort(function (a, b) { return b.time.getTime() - a.time.getTime(); });
        done(got ? dedupeNews(list.slice(0, 150)) : null, updated);
    }
    function one(n) {
        loadNewsFile(parts[n].file, force, function (data) { results[n] = data; left--; if (!left) { finish(); } });
    }
    var n;
    for (n = 0; n < parts.length; n++) { one(n); }
}
function provinceIndex(name) {
    var i;
    for (i = 0; i < PROVINCES.length; i++) { if (PROVINCES[i][0] === name) { return i; } }
    return -1;
}
/* ไฟล์ของแต่ละกลุ่ม และคำที่หัวข้อข่าวต้องมี */
function newsParts(tier) {
    var loc = getLocationById(appState.locationId), parts = [], list, i, k, reg;
    function add(file, words, tag) { parts.push({ file: file, words: words, tag: tag }); }
    if (tier === "local" && provinceIndex(loc.province) >= 0) {
        add("p" + provinceIndex(loc.province), locationNames(loc), loc.province);
    } else if (tier === "near") {
        list = nearProvinces(loc.province);
        for (i = 0; i < list.length; i++) { add("p" + provinceIndex(list[i]), provinceWords(list[i]), list[i]); }
    } else if (tier === "region") {
        reg = regionOf(loc.province); list = reg.provinces.split("|");
        var words = reg.words.slice(0);
        for (k = 0; k < list.length; k++) { words = words.concat(provinceWords(list[k])); }
        for (i = 0; i < NEWS_REGIONS.length; i++) { if (NEWS_REGIONS[i] === reg) { add("r" + i, words, reg.name); } }
    } else if (tier === "all") {
        parts = newsParts("local").concat(newsParts("near"), newsParts("region"));
        add("top", null, "ทั่วไป");
    } else if (tier === "sport") {
        add("sport", null, "กีฬา");
    } else if (tier === "tv") {
        add("tv", ["ถ่ายทอด"], "ถ่ายทอดสด");
    }
    return parts;
}

/* ---------- แถบข่าวหน้าแรก: นาทีแรกของทุกครึ่งชั่วโมง (เวลาต่าง ๆ ปรับได้ใน config.js) ----------
   ลำดับ: ข่าว อ./จ. ที่ตั้งทั้งหมด → ผลสลากฯ → ราคาทอง → จังหวัดใกล้เคียง → ภูมิภาค → ทั้งหมด (ข่าวที่ซ้ำกับที่แสดงไปแล้วถูกตัดออก) */
function fetchNews() {
    var asked = appState.locationId, groups = [null, null, null, null], gold = null, lotto = null, tiers = ["local", "near", "region", "all"];
    function finish() {
        if (asked !== appState.locationId) { return; }
        var got = gold !== null || lotto !== null, seq = [], i, j, k;
        for (i = 0; i < groups.length; i++) {
            if (!groups[i]) { continue; }
            got = true;
            for (j = 0; j < groups[i].length; j++) { groups[i][j].grp = i; groups[i][j].kind = "news"; seq.push(groups[i][j]); }
        }
        if (!got) { scheduleNewsRetry(); return; }
        var d = getLocationById(appState.locationId).district, it;
        for (k = 0; k < seq.length; k++) {   /* พื้นที่ของข่าว (สีเดียวกับหน้าข่าว): 0 อ. · 1 จ. · 2 ใกล้เคียง · 3 ภูมิภาค · -1 ทั่วไป */
            it = seq[k];
            if (it.grp === 0) {
                it.area = d && it.title.indexOf(d) !== -1 ? 0 : 1;
                it.tag = (it.area === 0 ? districtPrefix(it.tag === d ? getLocationById(appState.locationId).province : it.tag) + d : "จ." + it.tag);
            } else if (it.grp === 1) { it.area = 2; it.tag = "ใกล้เคียง · " + it.tag; }
            else { it.area = it.grp === 2 ? 3 : -1; }
        }
        seq = dedupeNews(notSport(seq));   /* เรียงตามกลุ่มแล้ว: ข่าวซ้ำเก็บตัวแรก (กลุ่มที่ใกล้กว่า) */
        for (k = 0; gold && k < gold.length; k++) { gold[k].kind = "gold"; }
        for (k = 0; lotto && k < lotto.length; k++) { lotto[k].kind = "lotto"; }
        appState.newsPool = { news: seq, gold: gold || [], lotto: lotto || [] };
        updateNewsVisibility(new Date());
    }
    function area(n) {   /* ทีละกลุ่ม ไฟล์เดียวกันใช้แคชซ้ำ ไม่ดึงซ้ำ */
        if (n >= tiers.length) {
            loadNews([{ file: "gold", words: ["ทอง"], tag: "" }], CFG.newsAreaHours, false, function (list) {
                gold = list;
                loadNews([{ file: "lotto", words: ["รางวัลที่ 1"], tag: "" }], CFG.newsLottoHours, false, function (l2) { lotto = l2; finish(); });
            });
            return;
        }
        var parts = newsParts(tiers[n]);
        if (!parts.length) { area(n + 1); return; }
        loadNews(parts, CFG.newsAreaHours, false, function (list) {
            var i, d = getLocationById(appState.locationId).district;
            if (list && tiers[n] === "local") {
                for (i = 0; i < list.length; i++) { if (list[i].title.indexOf(d) !== -1) { list[i].tag = d; } }
            }
            groups[n] = list;
            area(n + 1);
        });
    }
    area(0);
}
function districtPrefix(province) { return province === "กรุงเทพมหานคร" ? "เขต" : "อ."; }
function newsTimeLabel(d) { return padZero(d.getHours()) + ":" + padZero(d.getMinutes()) + " น."; }
function newsPick(now) {
    var today = dateKey(now), pool = appState.newsPool;
    function recent(list, hours) {
        var out = [], i;
        for (i = 0; list && i < list.length; i++) { if (now.getTime() - list[i].time.getTime() <= hours * 3600000) { out.push(list[i]); } }
        return out;
    }
    var news = recent(pool.news, CFG.newsAreaHours).filter(function (n) { return n.area >= 0; }), gold = recent(pool.gold, CFG.newsAreaHours), lotto = recent(pool.lotto, CFG.newsLottoHours);
    var max = CFG.newsWindowMin * 60 / CFG.newsSlotSec;
    if (lotto.length && dateKey(lotto[0].time) !== today) { lotto = []; }
    var extra = lotto.slice(0, 1).concat(gold.slice(0, 1)), own = [], rest = [], i;
    for (i = 0; i < news.length; i++) { (news[i].grp === 0 ? own : rest).push(news[i]); }
    return own.slice(0, max - extra.length).concat(extra, rest).slice(0, max);
}
/* รูปแบบข้อความเดียวของแถบข่าว/แจ้งเตือน: [เวลา ไอคอน · แตะอ่าน] ป้าย **ข้อความ** (หน้าข่าวใช้ฟอนต์/มุม/ระยะเดียวกัน ดู .msg ใน style.css) */
function msgHtml(m) {
    return '<span class="news-meta mu">' + escHtml(m.time + (m.icons ? " " + m.icons : "") + (m.link ? " \u00B7 แตะอ่าน \u203A" : "")) + '</span><span class="news-tag' + (m.cls || "") + '">' +
           escHtml(m.tag) + "</span> <b>" + (m.pri ? m.pri + " " : "") + escHtml(m.text) + "</b>";
}
/* v79: ไม่รวมแถบแล้ว แถบ 1 (อากาศ/ข่าว) กับแถบ 2 (พยากรณ์ + แจ้งเตือนกีฬา/ฝน) ทำงานแยกกัน */
function setNewsLine(el, base, html, link, areaCls) {
    var show = !!html;
    el.className = "card news-line" + (areaCls || "");
    el.style.display = show ? "block" : "none";
    base.style.display = show ? "none" : "";
    setIfChanged(el.id, html);
    if (link) { el.setAttribute("href", link); } else { el.removeAttribute("href"); }
}
/* เลขช่องข่าวในช่วงต้นของทุกครึ่งชั่วโมง · -1 = นอกช่วง */
function newsSlotKey(now) {
    var m = now.getMinutes() % 30;
    return m < CFG.newsWindowMin ? m * (60 / CFG.newsSlotSec) + Math.floor(now.getSeconds() / CFG.newsSlotSec) : -1;
}
function updateNewsVisibility(now) {
    var slot = newsSlotKey(now), html = "", link = "", areaCls = "", picks = slot >= 0 ? newsPick(now) : [];
    appState.newsSlot = slot + ":" + now.getHours();
    if (picks.length) {   /* v79: ข่าวแถบ 1 ไม่ซ่อนตอนบอลเตะ */
        var i = slot % picks.length, it = picks[i];
        var tag = it.kind === "gold" ? "ราคาทอง" : (it.kind === "lotto" ? "ผลสลากฯ" : "ข่าว • " + it.tag);
        var cls = it.kind === "gold" ? " news-gold" : (it.kind === "lotto" ? " news-lotto" : "");
        link = it.link;
        if (it.kind === "news" && it.area >= 0) { areaCls = " np-g" + it.area; }
        html = msgHtml({ time: newsTimeLabel(it.time), icons: newsIcons(it.title, 5), link: link, tag: tag, cls: cls, pri: newsPriority(it.title), text: it.title });
    }
    var wasShown = $("fc-news").style.display !== "none";
    setNewsLine($("news-line"), $("now-line"), html, link, areaCls);
    setNewsLine($("fc-news"), $("fc-wx"), html, link, areaCls);
    setNewsLine($("bcx-news"), $("bcx-wx"), html, link, areaCls);
    if (wasShown !== !!html) { layoutPage(); layoutFullClock(); }
}
/* มีบอลกำลังเตะ (ESPN หรือบอลไทย) */
function sportLiveNow() {
    return !!((appState.fbOn && typeof fbLiveNow === "function" && fbLiveNow()) ||
              (typeof false));
}
/* รวมแถบอากาศ/ข่าว/พยากรณ์เป็นแถบใหญ่: ปิดแล้วตั้งแต่ v79 เหลือไว้ให้ค่า homeMerged เป็น false เสมอ */
function syncHomeMerge() {
    var merged = false;   /* v79: ปิดการรวมแถบ (เดิมรวมตอนมีแจ้งเตือนกีฬาหรือฝน) */
    if (!!appState.homeMerged === merged) { return; }
    appState.homeMerged = merged;
    if (merged) { document.body.classList.add("home-merged"); } else { document.body.classList.remove("home-merged"); }
    updateNewsVisibility(new Date());
    layoutPage();
    layoutFullClock();
}
function resetNews() {
    appState.newsPool = {};
    if (onNewsPage()) { showNewsPage(false); }
}

/* ===================== หน้า นสพ. (เมนูข้อ 8) โหลดเฉพาะตอนเปิดหน้านี้ ===================== */
var NEWS_ON_KEY = KEY_PREFIX + "news_on";
var NEWS_TABS = [["area", "\uD83D\uDCCD อ./จ./ใกล้เคียง/ภาค"], ["all", "ทั้งหมด"], ["sport", "\u26BD กีฬา"], ["tech", "\uD83D\uDCBB เทคโนโลยี"], ["ent", "\uD83C\uDFAC บันเทิง"]];
/* หมวดข่าวที่คัดจากคำในหัวข้อ (ฟีดกีฬามาจาก Google อยู่แล้ว) · ป้ายสีและไอคอนแยกตามหมวด */
var NEWS_TOPICS = {
    sport: { icon: "\u26BD", label: "กีฬา" },
    tech: { icon: "\uD83D\uDCBB", label: "เทคโนโลยี", re: /\bAI\b|เอไอ|ปัญญาประดิษฐ์|ชิป|NVIDIA|ไอโฟน|iPhone|มือถือ|สมาร์ทโฟน|แอปพลิเคชัน|ซอฟต์แวร์|โน้ตบุ๊ก|แล็ปท็อป|OLED|Intel|AMD|Google|Microsoft|Samsung|OPPO|vivo|UGREEN|Xiaomi|กล้องดิจิทัล|Camp Snap|Micro|แฮก|ไซเบอร์|ดิจิทัล|smartwatch|แท็บเล็ต|Anthropic|OpenAI|ChatGPT|Claude|เกม|Epic|Steam|PlayStation|Nintendo|เทคโนโลยี/i },
    ent: { icon: "\uD83C\uDFAC", label: "บันเทิง", re: /ศิลปิน|นักแสดง|ซีรีส์|ละคร|เพลง|ภาพยนตร์|คอนเสิร์ต|ดารา|ไอดอล|อัลบั้ม|\bMV\b|ยูทูบ|YouTuber|ซุปตาร์|นางแบบ|เคานต์ดาวน์|เคาท์ดาวน์|แหวนแต่งงาน|เดบิวต์|ยศวรรธน์|สรรวัชญ์|กรรชัย|ผังรายการ/i }
};
/* หัวข้อ 150 ตัวแรกเท่านั้น (บางข่าวมีเนื้อหาต่อท้ายที่ไม่เกี่ยว) */
/* ข่าวกีฬา = หัวข้อที่มีไอคอนกีฬา (SPORT_ICONS) หรือคำไทยของกีฬา · ใช้ตัดออกจากข่าวทั่วไป และจัดเข้าแท็บกีฬา */
function isSportTitle(title) {
    var t = String(title).slice(0, 150), d = sportData(), i;
    if (d.thai.test(t)) { return true; }
    for (i = 0; i < d.icons.length; i++) { if (d.icons[i][0].test(t)) { return true; } }
    return false;
}
function notSport(list) { return list ? list.filter(function (it) { return !isSportTitle(it.title); }) : list; }
function topicOf(title) {
    var t = String(title).slice(0, 150);
    if (isSportTitle(t)) { return "sport"; }
    if (NEWS_TOPICS.tech.re.test(t)) { return "tech"; }
    if (NEWS_TOPICS.ent.re.test(t)) { return "ent"; }
    return "";
}
var newsView = { tier: "area", hours: 12, seq: 0, icon: "" };
function onNewsPage() { return !!appState.newsOn && activePages()[appState.page] === 8; }
function toggleNews() {
    stayOnPage(function () { appState.newsOn = !appState.newsOn; });
    savePref(NEWS_ON_KEY, appState.newsOn ? "1" : "0");
    $("sw-news").className = "sw" + (appState.newsOn ? " on" : "");
    if (!appState.newsOn) { newsView.seq++; setHtml("np-list", ""); }
    layoutPager(window.innerWidth, window.innerHeight);
}
function setNewsTier(tier) { newsView.tier = tier; showNewsPage(false); $("pg8").scrollTop = 0; }
function setNewsHours(hours) { newsView.hours = hours; showNewsPage(false); $("pg8").scrollTop = 0; }
/* ไอคอนท้ายเวลา: ทุกกฎใน NEWS_ICONS + SPORT_ICONS + ธง · ตรงหลายคำ เรียงตามตำแหน่งในหัวข้อ · ซ้ำตัดออก */
var newsIconTab = null;
function newsIconRules() {
    if (newsIconTab) { return newsIconTab; }
    var t = [], i, f = sportData().flags;
    for (i = 0; i < NEWS_ICONS.length; i++) { t.push([new RegExp(NEWS_ICONS[i][0], "i"), NEWS_ICONS[i][1]]); }
    for (i = 0; i < PLACE_ICONS.length; i++) { t.push([new RegExp(PLACE_ICONS[i][0], "i"), PLACE_ICONS[i][1]]); }
    for (i = 0; i < SPORT_ICONS.length; i++) { t.push([new RegExp(SPORT_ICONS[i][0], "i"), SPORT_ICONS[i][1]]); }
    for (i = 0; i < f.length; i++) { t.push([f[i][0], f[i][1]]); }
    newsIconTab = t;
    return t;
}
/* 📍 = หัวข้อมีชื่อ อ./จ. ที่ตั้งปัจจุบัน */
var newsLoc = { id: null, re: null };
function newsLocRe() {
    if (newsLoc.id !== appState.locationId) {
        var words = locationNames(getLocationById(appState.locationId)), i, esc = [];
        for (i = 0; i < words.length; i++) { if (words[i]) { esc.push(String(words[i]).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")); } }
        newsLoc.id = appState.locationId;
        newsLoc.re = esc.length ? new RegExp(esc.join("|")) : null;
    }
    return newsLoc.re;
}
/* ระดับความสำคัญ: "\uD83D\uDEA8" ด่วน/อันตราย · "\u26A0\uFE0F" เตือน/ประกาศ · "" ปกติ */
var newsPri = null;
function newsPriority(title) {
    var i;
    if (!newsPri) { newsPri = []; for (i = 0; i < NEWS_PRIORITY.length; i++) { newsPri.push([new RegExp(NEWS_PRIORITY[i][0]), NEWS_PRIORITY[i][1]]); } }
    for (i = 0; i < newsPri.length; i++) { if (newsPri[i][0].test(title)) { return newsPri[i][1]; } }
    return "";
}
function newsIconList(title, max) {
    var t = newsIconRules(), hits = [], i, at, out = [], seen = {}, loc = newsLocRe();
    for (i = 0; i < t.length; i++) {
        at = title.search(t[i][0]);
        if (at >= 0) { hits.push([at, i, t[i][1]]); }
    }
    at = loc ? title.search(loc) : -1;
    if (at >= 0) { hits.push([at, -1, "\uD83D\uDCCD"]); }
    hits.sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; });
    for (i = 0; i < hits.length && out.length < max; i++) {
        if (seen[hits[i][2]]) { continue; }
        seen[hits[i][2]] = 1; out.push(hits[i][2]);
    }
    return out;
}
function newsIcons(title, max) { return newsIconList(title, max).join(""); }
/* แตะไอคอนในการ์ด = กรองข่าวเฉพาะหมวดนั้น · แตะซ้ำ/กดปุ่มกรอง = ยกเลิก */
function setNewsIcon(el, ev) {
    if (ev) { if (ev.preventDefault) { ev.preventDefault(); } if (ev.stopPropagation) { ev.stopPropagation(); } }
    var e = typeof el === "string" ? el : el.getAttribute("data-e");
    newsView.icon = newsView.icon === e ? "" : e;
    showNewsPage(false);
    $("pg8").scrollTop = 0;
    return false;
}
function newsItemHtml(it, topic) {
    var day = dateKey(it.time) === dateKey(new Date()) ? "" : "เมื่อวาน ";
    var list = newsIconList(it.title, 12), i, icons = it.logo || "", pri = newsPriority(it.title), ic;
    for (i = 0; i < list.length; i++) { icons += '<span class="np-i" data-e="' + list[i] + '" onclick="return setNewsIcon(this,event)">' + list[i] + "</span>"; }
    ic = icons ? ' <span class="np-ic">' + icons + "</span>" : "";
    var cls = "card np-item" + (topic ? " np-t np-t-" + topic : (it.grp !== undefined && it.grp !== null ? " np-g" + it.grp : ""));
    var badge = topic ? '<span class="np-topic np-topic-' + topic + '">' + NEWS_TOPICS[topic].icon + " " + NEWS_TOPICS[topic].label + "</span> " : "";
    return (it.link ? '<a class="' + cls + '" target="_blank" rel="noopener" href="' + escHtml(it.link) + '">' : '<div class="' + cls + '">') +
           '<div class="np-title">' + badge + (pri ? '<span class="np-pri">' + pri + "</span> " : "") + escHtml(it.title) + '</div><div class="np-meta mu">' + (it.src ? escHtml(it.src) + " · " : "") + day + newsTimeLabel(it.time) + ic +
           ' · <span class="news-tag">' + escHtml(it.tag) + "</span>" + (it.link ? " แตะอ่าน ›" : "") + "</div>" + (it.link ? "</a>" : "</div>");
}
function renderNewsHead() {
    var i, html = "", note = "ย้อนหลัง " + newsView.hours + " ชม. · ใหม่ → เก่า";
    for (i = 0; i < NEWS_TABS.length; i++) {
        html += '<button type="button" class="btn' + (newsView.tier === NEWS_TABS[i][0] ? " btn-p" : "") + '" onclick="setNewsTier(\'' + NEWS_TABS[i][0] + '\')">' + NEWS_TABS[i][1] + "</button>";
    }
    html += '<span class="np-hours"><button type="button" class="btn' + (newsView.hours === 12 ? " btn-p" : "") + '" onclick="setNewsHours(12)">12 ชม.</button>' +
            '<button type="button" class="btn' + (newsView.hours === 24 ? " btn-p" : "") + '" onclick="setNewsHours(24)">24 ชม.</button>' +
            '<button type="button" class="btn' + (newsView.hours === 48 ? " btn-p" : "") + '" onclick="setNewsHours(48)">48 ชม.</button></span>';
    if (newsView.icon) { html += '<span class="np-hours"><button type="button" class="btn btn-p" onclick="setNewsIcon(\'\')">กรอง ' + newsView.icon + " \u2715</button></span>"; }
    setHtml("np-tabs", html);
    var loc = getLocationById(appState.locationId);
    if (newsView.tier === "tv") { note = "ตารางถ่ายทอดสด · แตะการ์ดเพื่อเปิดเว็บ"; }
    if (newsView.tier === "area") { note = "ย้อนหลัง " + newsView.hours + " ชม. · อ. → จ. → จังหวัดใกล้เคียง → ภูมิภาค · ใหม่ → เก่า"; }
    setText("np-note", note);
    setText("np-place", loc.province);
}
/* ---------- ข่าวกีฬา: ทีมโปรด → ทีมชาติ/สโมสรไทย → อื่น ๆ + ไอคอนกีฬา ธง โลโก้ทีม ---------- */
var sportTab = null;
function sportData() {
    if (sportTab) { return sportTab; }
    var i, j, a, b, t = { icons: [], flags: [], clubs: [], thai: new RegExp(SPORT_THAI_WORDS) };
    for (i = 0; i < SPORT_ICONS.length; i++) { t.icons.push([new RegExp(SPORT_ICONS[i][0], "i"), SPORT_ICONS[i][1]]); }
    a = SPORT_FLAGS.split(";");
    for (i = 0; i < a.length; i++) {
        b = a[i].split(":");
        t.flags.push([new RegExp(b[0]), String.fromCharCode(0xD83C, 0xDDE6 + b[1].charCodeAt(0) - 65, 0xD83C, 0xDDE6 + b[1].charCodeAt(1) - 65), b[1]]);
    }
    a = SPORT_CLUBS.split(";");
    for (i = 0; i < a.length; i++) {
        b = a[i].split("|");
        t.clubs.push({ en: b[0].replace("*", ""), thai: b[0].charAt(0) === "*", words: b[1].split(",") });
    }
    sportTab = t;
    return t;
}
function sportClubLogo(en) {
    var slug, list, i, k = en.toLowerCase(), n;
    if (typeof fbLogo !== "function" || typeof fb === "undefined") { return ""; }
    for (slug in fb.teams) {
        list = (fb.teams[slug] && fb.teams[slug].list) || [];
        for (i = 0; i < list.length; i++) {
            n = String(list[i].name).toLowerCase();
            if (n === k || (k.length >= 6 && n.indexOf(k) !== -1)) { return fbLogo(list[i]); }
        }
    }
    return "";
}
function sportFavHit(title, club) {
    var id, f, n, low = title.toLowerCase();
    if (typeof fbCfg === "undefined") { return false; }
    for (id in fbCfg.fav) {
        f = fbCfg.fav[id];
        if (id === "tha") { if (/ทีมชาติไทย|ช้างศึก/.test(title)) { return true; } continue; }
        n = String(f.name).toLowerCase();
        if (low.indexOf(n) !== -1 || (club && (club.en.toLowerCase() === n || (club.en.length >= 5 && n.indexOf(club.en.toLowerCase()) !== -1)))) { return true; }
    }
    return false;
}
/* คืน { grp: 0 ทีมโปรด | 1 ไทย | 2 อื่น ๆ, ic: html ไอคอน } */
function sportDecorate(title) {
    var t = sportData(), i, j, ic = "", flags = [], clubs = [], thai = t.thai.test(title), fav = false, c, w, logos = "";
    for (i = 0; i < t.icons.length; i++) { if (t.icons[i][0].test(title)) { ic = t.icons[i][1]; break; } }
    for (i = 0; i < t.clubs.length && clubs.length < 2; i++) {
        c = t.clubs[i];
        for (j = 0; j < c.words.length; j++) { if (title.indexOf(c.words[j]) !== -1) { clubs.push(c); if (c.thai) { thai = true; } break; } }
    }
    if (!ic && clubs.length) { ic = "\u26BD"; }
    fav = sportFavHit(title, null);
    for (i = 0; i < clubs.length; i++) { if (sportFavHit(title, clubs[i])) { fav = true; } logos += sportClubLogo(clubs[i].en); }
    if (!logos) {
        for (i = 0; i < t.flags.length && flags.length < 2; i++) { if (t.flags[i][0].test(title)) { flags.push(t.flags[i][1]); } }
    }
    return { grp: fav ? 0 : (thai ? 1 : 2), logo: logos };
}
function loadNewsSport(hours, force, done) {
    loadNews(newsParts("sport"), hours, force, function (list, updated) {
        if (list === null) { done(null, updated); return; }
        var by = [[], [], []], i, d, out = [];
        for (i = 0; i < list.length; i++) { d = sportDecorate(list[i].title); list[i].grp = d.grp; list[i].logo = d.logo; by[d.grp].push(list[i]); }
        done(out.concat(by[0], by[1], by[2]), updated);
    });
}
/* tab ถ่ายทอดสด: ลิงก์เว็บตารางถ่ายทอดสด (ลิงก์ตรง ไม่ต้องดึงเนื้อหา) + ข่าวตารางถ่ายทอดจาก tv.json */
var TV_LINKS = [
    ["\uD83D\uDCFA ตารางถ่ายทอดสดฟุตบอล · Goal Thailand", "https://www.goal.com/th/ข่าว/โปรแกรมถ่ายทอดสดฟุตบอล-พรีเมียร์ลีก-ไทยลีก-ลาลีกา-บุนเดสลีกา-แชมเปี้ยนส์ลีก-ฯลฯ/1avl5byctg48z1tjl9y0cu9ro2"],
    ["\uD83D\uDD0E ค้นโปรแกรมกีฬา/ถ่ายทอดสดวันนี้ (Google)", "https://www.google.com/search?q=" + encodeURIComponent("โปรแกรมถ่ายทอดสดกีฬาวันนี้")]
];
function tvLinksHtml() {
    var i, html = "";
    for (i = 0; i < TV_LINKS.length; i++) {
        html += '<a class="card np-item np-g1" target="_blank" rel="noopener" href="' + escHtml(encodeURI(TV_LINKS[i][1])) + '"><div class="np-title">' + escHtml(TV_LINKS[i][0]) + ' ›</div></a>';
    }
    return html + '<div class="np-gh np-h3">ข่าวตารางถ่ายทอดสด (ย้อนหลัง 24 ชม.)</div>';
}
function loadNewsTv(force, done) {
    loadNews(newsParts("tv"), 24, force, function (list, updated) {
        var i;
        for (i = 0; list && i < list.length; i++) { list[i].grp = 3; }
        done(list, updated);
    });
}
/* tab รวมพื้นที่: 0 = อ. · 1 = จ. · 2 = จังหวัดใกล้เคียง · 3 = ภูมิภาค (ข่าวซ้ำเก็บกลุ่มที่ใกล้กว่า) */
function loadNewsAreas(hours, force, done) {
    var tiers = ["local", "near", "region"], got = [], updated = 0, any = false, loc = getLocationById(appState.locationId);
    function finish() {
        var seq = [], g, i, it, d = loc.district, byGrp = [[], [], [], []];
        for (i = 0; got[0] && i < got[0].length; i++) { it = got[0][i]; it.grp = d && it.title.indexOf(d) !== -1 ? 0 : 1; byGrp[it.grp].push(it); }
        for (i = 0; got[1] && i < got[1].length; i++) { got[1][i].grp = 2; byGrp[2].push(got[1][i]); }
        for (i = 0; got[2] && i < got[2].length; i++) { got[2][i].grp = 3; byGrp[3].push(got[2][i]); }
        for (g = 0; g < 4; g++) { seq = seq.concat(byGrp[g]); }
        done(any ? dedupeNews(notSport(seq)) : null, updated);
    }
    function step(n) {
        if (n >= tiers.length) { finish(); return; }
        var parts = newsParts(tiers[n]);
        if (!parts.length) { got[n] = null; step(n + 1); return; }
        loadNews(parts, hours, force, function (list, upd) {
            got[n] = list;
            if (list !== null) { any = true; }
            if (upd > updated) { updated = upd; }
            step(n + 1);
        });
    }
    step(0);
}
function newsAreaHead(g, tier) {
    if (tier === "sport") { return '<div class="np-gh np-h' + g + '">' + ["\u2B50 ทีมโปรดของคุณ", "\uD83C\uDDF9\uD83C\uDDED ทีมชาติ / สโมสรไทย", "ข่าวกีฬาอื่น ๆ"][g] + "</div>"; }
    var loc = getLocationById(appState.locationId), names = ["อ." + (loc.district || ""), "จ." + loc.province, "จังหวัดใกล้เคียง · " + nearProvinces(loc.province).join(", "), "ภูมิภาค · " + regionOf(loc.province).name];
    return '<div class="np-gh np-h' + g + '">' + escHtml(names[g]) + "</div>";
}
function showNewsPage(force) {
    var tier = newsView.tier, hours = newsView.hours, seq = ++newsView.seq;
    renderNewsHead();
    var pre = tier === "tv" ? tvLinksHtml() : "";
    setHtml("np-list", '<div class="card np-item mu">กำลังโหลดข่าว...</div>');
    var loader = tier === "area" ? function (cb) { loadNewsAreas(hours, force, cb); } : tier === "sport" ? function (cb) { loadNewsSport(hours, force, cb); } : tier === "tv" ? function (cb) { loadNewsTv(force, cb); } : tier === "tech" || tier === "ent" ? function (cb) { loadNews(newsParts("all"), hours, force, function (list, updated) { cb(list ? list.filter(function (it) { return topicOf(it.title) === tier; }) : null, updated); }); } : tier === "all" ? function (cb) { loadNews(newsParts(tier), hours, force, function (list, updated) { cb(notSport(list), updated); }); } : function (cb) { loadNews(newsParts(tier), hours, force, cb); };
    loader(function (list, updated) {
        if (seq !== newsView.seq) { return; }
        if (list === null) { setHtml("np-list", (tier === "tv" ? tvLinksHtml() : "") + '<div class="card np-item mu">ดึงไฟล์ข่าวไม่ได้ กด ↻ เพื่อลองใหม่ (ถ้าเพิ่งเพิ่มหมวดนี้ รอตัวดึงข่าวรอบถัดไป)</div>'); return; }
        if (updated) {
            var at = new Date(updated * 1000), old = new Date().getTime() - at.getTime() > 3 * 3600000;
            setText("np-note", $("np-note").textContent + " · ข้อมูลเมื่อ " + (dateKey(at) === dateKey(new Date()) ? "" : "เมื่อวาน ") + newsTimeLabel(at) + (old ? " (ตัวดึงข่าวล่าช้า)" : ""));
        }
        var i, html = "", lastGrp = -1;
        if (newsView.icon) {
            var kept = [];
            for (i = 0; i < list.length; i++) { if (newsIconList(list[i].title, 40).indexOf(newsView.icon) !== -1) { kept.push(list[i]); } }
            list = kept;
        }
        html = pre;
        for (i = 0; i < list.length && i < 80; i++) {
            if ((tier === "area" || tier === "sport") && list[i].grp !== lastGrp) { lastGrp = list[i].grp; html += newsAreaHead(lastGrp, tier); }
            html += newsItemHtml(list[i], tier === "sport" ? "sport" : (tier === "tech" || tier === "ent" ? tier : ""));
        }
        setHtml("np-list", html && html !== pre ? html : pre + '<div class="card np-item mu">ไม่มีข่าว' + (newsView.icon ? " " + newsView.icon : "") + "ในช่วง " + hours + " ชม. ลองกด 48 ชม. ขยายพื้นที่ หรือยกเลิกตัวกรอง</div>");
    });
}

/* ===================== Background photo URL (Picsum) ===================== */
function photoUrl() {
    var now = new Date(), r = Math.min(2, window.devicePixelRatio || 1);
    var w = Math.min(1600, Math.round(window.innerWidth * r)), h = Math.min(1600, Math.round(window.innerHeight * r));
    return "https://picsum.photos/seed/desk" + dateKey(now).replace(/-/g, "") + padZero(now.getHours()) + "/" + w + "/" + h;
}

/* ===================== Radio ===================== */
function getAudio() { return $("radio-audio"); }
function getStationById(id) {
    var i;
    for (i = 0; i < RADIO_STATIONS.length; i++) { if (RADIO_STATIONS[i].id === id) { return RADIO_STATIONS[i]; } }
    return RADIO_STATIONS[0];
}
/* Android 4.x cannot play HLS (.m3u8) or AAC reliably -> prefer the MP3 link */
function preferredUrls(st) {
    var main = st.id === "custom_stream" ? appState.customRadioUrl : st.url, backup = st.backupUrl, list, out = [], i;
    /* โหมดลิงก์: http = เครื่องเก่า (ไม่ลอง https) · https = เครื่องใหม่ (ไม่ลอง http) · auto = เหมือนเดิม
       ถ้าสถานีไม่มีลิงก์ตรงโหมดเลย ใช้ลิงก์ที่มีแทน จะได้ไม่เงียบ */
    if (appState.linkMode === "http" || appState.linkMode === "https") {
        list = [main, backup];
        for (i = 0; i < list.length; i++) { if (list[i] && linkMatchesMode(list[i])) { out.push(list[i]); } }
        if (out.length) { main = out[0]; backup = out[1] || ""; }
    }
    if (IS_ANDROID && backup && (st.aacMain || /\.m3u8|aac/i.test(main))) { return [backup, main]; }
    return [main, backup];
}
function linkMatchesMode(u) {
    if (appState.linkMode === "http") { return /^http:/i.test(u); }
    if (appState.linkMode === "https") { return /^https:/i.test(u); }
    return true;
}
function linkModeLabel() {
    if (appState.linkMode === "http") { return "ลิงก์: http (เครื่องเก่า)"; }
    if (appState.linkMode === "https") { return "ลิงก์: https (เครื่องใหม่)"; }
    return "ลิงก์: อัตโนมัติ";
}
function updateLinkModeButton() { var b = $("btn-linkmode"); if (b) { b.innerHTML = escHtml(linkModeLabel()); } }
/* กดวน: อัตโนมัติ → http → https → อัตโนมัติ · จำค่าไว้ · ถ้ากำลังเล่นอยู่ เชื่อมต่อใหม่ด้วยลิงก์ตามโหมด */
function cycleLinkMode() {
    var modes = ["auto", "http", "https"], n = 0, i;
    for (i = 0; i < modes.length; i++) { if (modes[i] === appState.linkMode) { n = i; } }
    appState.linkMode = modes[(n + 1) % modes.length];
    savePref(STORAGE_KEYS.linkMode, appState.linkMode);
    updateLinkModeButton();
    if (appState.isPlaying) { startStation(false); }
    else { setRadioStatusUI("#9aa0a6", "พร้อม", "สถานะคลื่น: ตั้ง " + linkModeLabel() + " แล้ว — กดเล่น หรือ ทดสอบ"); }
}
/* ครั้งแรกที่เปิด: Android ต่ำกว่า 5 ใช้ http ไปเลย (เครื่องเก่าเล่น https ไม่ได้) นอกนั้น auto */
function defaultLinkMode() {
    var m = /Android\s+(\d+)/i.exec(UA);
    return (m && parseInt(m[1], 10) < 5) ? "http" : "auto";
}
function getActiveStreamUrl() { return preferredUrls(getStationById(appState.radioId))[0]; }
function updateOfficialLinks() {
    var st = getStationById(appState.radioId), el = $("btn-official");
    if (el) { el.href = st.officialUrl || "https://www.coolism.net/"; }
}
function setRadioStatusUI(dotColor, shortText, detailText) {
    var dot = $("status-dot");
    if (dot) { dot.style.backgroundColor = dotColor; }
    setText("mini-status", shortText);
    if (detailText) { setText("radio-detail", detailText); }
}
function stationNo() { var i; for (i = 0; i < RADIO_STATIONS.length; i++) { if (RADIO_STATIONS[i].id === appState.radioId) { return i; } } return 0; }
function updateStationLabels() {
    var n = appState.radioWanted ? " " + (stationNo() + 1) + "/" + RADIO_STATIONS.length : "";
    setText("station-label", "♪ " + getStationById(appState.radioId).short + n); updateOfficialLinks();
    volMarkPlaying();
}
function updatePlayButtonLabel() {
    var b = $("btn-play"), f = $("fc-radio"), on = appState.isPlaying;
    if (b) { b.innerHTML = on ? "หยุดวิทยุ" : "เล่นวิทยุ"; }
    var nav = $("radio-nav"), chk = $("btn-check"), wanted = !!appState.radioWanted, fnav = $("fc-nav"), ids = ["radio-nav", "radio-nav2", "fc-nav", "fc-nav2"], k;
    for (k = 0; k < ids.length; k++) { if ($(ids[k])) { $(ids[k]).style.display = wanted ? "inline" : "none"; } }
    if (chk) { chk.style.display = wanted ? "none" : ""; }
    updateStationLabels();
    if (f) { f.innerHTML = on ? "♪ วิทยุ: เปิด" : "♪ วิทยุ: ปิด"; f.className = on ? "btn on" : "btn"; }
    syncHeaders();
}
/* Remember whether the radio is on, and turn it back on when the page opens again.
   Browsers (iOS always) block sound until the first touch, so if the automatic start is blocked
   a tip asks for one tap anywhere and the radio starts on that tap. */
function setRadioIntent(on) { if (!on) { radioRetryReset(); } appState.radioWanted = on; savePref(STORAGE_KEYS.radioOn, on ? "1" : "0"); updatePlayButtonLabel(); }
function showResumeTip(show) {
    var t = $("resume-tip");
    if (show) { setText("resume-name", "♪ " + getStationById(appState.radioId).name); }
    if (t) { t.style.display = show ? "block" : "none"; }
}
function onResumeGesture() {
    document.removeEventListener("touchend", onResumeGesture, false);
    document.removeEventListener("mousedown", onResumeGesture, false);
    document.removeEventListener("keydown", onResumeGesture, false);
    showResumeTip(false);
    if (!appState.resumePending) { return; }
    appState.resumePending = false;
    if (appState.isPlaying || !appState.radioWanted) { return; }
    appState.resumeAt = new Date().getTime();
    startStation(false);
}
function armResumeGesture() {
    document.addEventListener("touchend", onResumeGesture, false);
    document.addEventListener("mousedown", onResumeGesture, false);
    document.addEventListener("keydown", onResumeGesture, false);
}
function onAutoplayBlocked() {
    if (!appState.autoResume || appState.isPlaying) { return; }
    appState.autoResume = false;
    if (appState.autoTimer) { clearTimeout(appState.autoTimer); appState.autoTimer = null; }
    clearRadioTimers(); appState.radioMode = "idle"; appState.isPlaying = false;
    stopAudioElement(); updatePlayButtonLabel();
    setRadioStatusUI("#039BE5", "แตะจอเพื่อฟัง", "สถานะคลื่น: เบราว์เซอร์ต้องให้แตะจอ 1 ครั้งก่อนเปิดเสียง — แตะที่ใดก็ได้");
    if (appState.resumePending) { showResumeTip(true); }
}
function autoResumeRadio() {
    if (!appState.radioWanted) { return; }
    var st = getStationById(appState.radioId);
    if (!preferredUrls(st)[0]) { return; }
    appState.resumePending = true;
    armResumeGesture();
    appState.autoResume = true;
    startStation(false);
    /* Old Safari/Android give no signal when sound is blocked: if nothing plays within 6 s, ask for a tap */
    if (!appState.playGivesPromise && !appState.audioUnlocked) {   /* เล่นสำเร็จแล้วครั้งหนึ่ง = ปลดล็อกแล้ว ไม่ต้องเดาว่าโดนบล็อก */
        appState.autoTimer = setTimeout(function () { appState.autoTimer = null; onAutoplayBlocked(); }, 6000);
    }
}
function endAutoResume() {
    appState.autoResume = false; appState.resumePending = false;
    if (appState.autoTimer) { clearTimeout(appState.autoTimer); appState.autoTimer = null; }
    showResumeTip(false);
}
function clearRadioTimers() {
    if (appState.checkTimer) { clearTimeout(appState.checkTimer); appState.checkTimer = null; }
    if (appState.reconnectTimer) { clearTimeout(appState.reconnectTimer); appState.reconnectTimer = null; }
}
function safePlay(audio) {
    try {
        var p = audio.play();
        appState.playGivesPromise = !!(p && typeof p["catch"] === "function");
        if (appState.playGivesPromise) {
            p["catch"](function (err) { if (err && err.name === "NotAllowedError") { onAutoplayBlocked(); } });
        }
    } catch (e) {}
}
function loadAndPlay(url) {
    var audio = getAudio();
    if (!audio) { return; }
    applyRadioVolume();   /* ระดับเสียงรายคลื่น (ตารางปรับเสียง) */
    audio.src = url; audio.load(); safePlay(audio);
    if (appState.checkTimer) { clearTimeout(appState.checkTimer); }
    appState.checkTimer = setTimeout(function () { onStreamFailed("ไม่ตอบสนองภายใน 12 วินาที"); }, 12000);
}
function stopAudioElement() {
    var audio = getAudio();
    if (!audio) { return; }
    try { audio.pause(); audio.removeAttribute("src"); audio.load(); } catch (e) {}
    audio.muted = false;
}
function startStation(isCheckOnly) {
    var st = getStationById(appState.radioId), url = getActiveStreamUrl(), audio = getAudio();
    if (!audio) { return; }
    if (appState.netOff) { setRadioStatusUI("#E53935", "ปิดเน็ตอยู่", "สถานะคลื่น: โหมด Net Off — กดปุ่ม Net เพื่อเปิดเน็ตก่อน"); return; }
    clearRadioTimers();
    if (!url) {
        appState.radioMode = "idle"; appState.isPlaying = false; updatePlayButtonLabel();
        setRadioStatusUI("#FB8C00", "ฟังผ่านเว็บ", "สถานะคลื่น: " + st.note);
        return;
    }
    appState.radioMode = isCheckOnly ? "checking" : "connecting";
    appState.usingBackup = false; appState.reconnectCount = 0;
    audio.muted = !!isCheckOnly;
    setRadioStatusUI("#FB8C00", isCheckOnly ? "กำลังเช็ก..." : "กำลังเชื่อมต่อ...", "สถานะคลื่น: กำลังเชื่อมต่อ " + st.name + " ...");
    loadAndPlay(url);
}
/* คลื่นหลุดเพราะเน็ตหรือเซิร์ฟเวอร์: ถ้ายังอยากฟังอยู่ ลองใหม่เองห่างขึ้นเรื่อย ๆ (30 วิ ถึง 10 นาที) จนกว่าจะติด */
function radioRetryReset() {
    if (appState.retryTimer) { clearTimeout(appState.retryTimer); appState.retryTimer = null; }
    appState.retryCount = 0;
}
function radioRetrySchedule() {
    var waits = [30, 60, 120, 300, 600], n = appState.retryCount || 0;
    if (appState.retryTimer || !appState.radioWanted || appState.netOff) { return; }
    appState.retryTimer = setTimeout(function () {
        appState.retryTimer = null;
        if (!appState.radioWanted || appState.netOff || appState.isPlaying || appState.radioMode !== "idle") { return; }
        appState.retryCount = n + 1;
        autoResumeRadio();
    }, waits[Math.min(n, waits.length - 1)] * 1000);
}
function onNetOnline() {
    if (appState.netOff || !appState.radioWanted) { return; }
    if (appState.isPlaying && appState.radioMode === "playing") { radioWatchNudge(); return; }   /* ค้างที่ "กำลังเล่น": ให้ตัวเฝ้าเสียงต่อใหม่เร็วขึ้นถ้าเสียงไม่ขยับ */
    if (appState.isPlaying || appState.radioMode !== "idle") { return; }
    radioRetryReset();
    autoResumeRadio();
}
/* ปุ่ม Net: On (เขียว) = ปกติ · Off (แดง) = ไม่เรียกข้อมูลเลย แสดงข้อมูลที่จำไว้ · เปิดหน้าใหม่เริ่มที่ On เสมอ */
function updateNetButtons() {
    var ids = ["btn-net", "fc-net"], i, b, off = !!appState.netOff;
    for (i = 0; i < ids.length; i++) {
        b = $(ids[i]);
        if (b) { b.innerHTML = off ? "Net Off" : "Net On"; b.className = "btn " + (off ? "net-off" : "net-on"); }
    }
    syncHeaders();
}
function toggleNet() {
    var audio;
    if (!appState.netOff) {
        appState.netOff = true;
        radioRetryReset(); endAutoResume(); clearRadioTimers();
        appState.radioMode = "idle"; appState.isPlaying = false;
        stopAudioElement(); updatePlayButtonLabel();   /* ความตั้งใจฟังวิทยุยังจำไว้ ไว้เล่นต่อเมื่อเปิดเน็ต */
        setRadioStatusUI("#E53935", "ปิดเน็ตอยู่", "สถานะคลื่น: โหมด Net Off — ไม่เรียกข้อมูลใด ๆ");
        updateNetButtons();
        return;
    }
    appState.netOff = false;
    updateNetButtons();
    setRadioStatusUI("#9aa0a6", "พร้อม", "สถานะคลื่น: เปิดเน็ตแล้ว");
    fetchWeather(); fetchNews(); loadBackgroundPhoto();
    if (typeof fbRefreshNow === "function") { fbRefreshNow(); }
    checkHolidays(); checkWebVersion();
    if (appState.radioWanted && !appState.isPlaying) { autoResumeRadio(); }
   
}
function onAudioPlaying() {
    appState.retryCount = 0;
    var st = getStationById(appState.radioId), audio = getAudio();
    if (appState.checkTimer) { clearTimeout(appState.checkTimer); appState.checkTimer = null; }
    var via = appState.usingBackup ? " (ลิงก์สำรอง)" : "";
    if (appState.radioMode === "checking") {
        appState.radioMode = "idle"; stopAudioElement();
        setRadioStatusUI("#43A047", "คลื่นใช้ได้", "สถานะคลื่น: ใช้งานได้ ✓ " + st.name + via + " — " + st.note);
        return;
    }
    if (appState.radioMode === "connecting" || appState.radioMode === "playing") {
        appState.radioMode = "playing"; appState.isPlaying = true; appState.reconnectCount = 0;
        appState.audioUnlocked = true; radioWatchReset();
        endAutoResume();
        if (audio) { audio.muted = false; }
        muteApplyNow();   /* โหมด mute dj: ถ้ายังอยู่ในช่วง ปิดเสียงซ้ำทันที */
        updatePlayButtonLabel();
        setRadioStatusUI("#039BE5", "กำลังฟัง", "สถานะคลื่น: กำลังเล่น " + st.name + via);
    }
}
function onStreamFailed(reason) {
    var st = getStationById(appState.radioId), urls = preferredUrls(st);
    if (appState.radioMode === "idle") { return; }
    if ((appState.radioMode === "connecting" || appState.radioMode === "checking") && !appState.usingBackup && urls[1] && st.id !== "custom_stream") {
        appState.usingBackup = true;
        setRadioStatusUI("#FB8C00", "ลองลิงก์สำรอง...", "สถานะคลื่น: ลิงก์หลักไม่ตอบ กำลังลองลิงก์สำรอง");
        loadAndPlay(urls[1]);
        return;
    }
    if (appState.radioMode === "playing" && appState.reconnectCount < 3) {
        appState.reconnectCount++;
        if (appState.checkTimer) { clearTimeout(appState.checkTimer); appState.checkTimer = null; }
        setRadioStatusUI("#FB8C00", "เชื่อมต่อใหม่...", "สถานะคลื่น: สัญญาณหลุด กำลังเชื่อมต่อใหม่ครั้งที่ " + appState.reconnectCount);
        appState.reconnectTimer = setTimeout(function () {
            appState.reconnectTimer = null;
            loadAndPlay(appState.usingBackup && urls[1] ? urls[1] : urls[0]);
        }, 5000);
        return;
    }
    clearRadioTimers();
    endAutoResume();
    appState.radioMode = "idle"; appState.isPlaying = false;
    stopAudioElement(); updatePlayButtonLabel();
    radioRetrySchedule();
    setRadioStatusUI("#E53935", "คลื่นไม่พร้อม", "สถานะคลื่น: เล่นไม่ได้ (" + reason + ")" + (appState.radioWanted && !appState.netOff ? " จะลองใหม่เอง" : "") + " — " + st.name + " ลองเปิดเว็บสถานี หรือเลือกคลื่นอื่น");
}
function onAudioError() { onStreamFailed("โหลดสตรีมไม่ได้"); }
function onAudioDropped() { if (appState.radioMode === "playing") { onStreamFailed("สัญญาณหลุด"); } }
function toggleRadioPlay() {
    if (appState.netOff) { setRadioStatusUI("#E53935", "ปิดเน็ตอยู่", "สถานะคลื่น: โหมด Net Off — กดปุ่ม Net เพื่อเปิดเน็ตก่อน"); return; }
    /* the tap that resumed the radio also lands on this button: don't let it switch the radio straight off */
    if (appState.resumeAt && new Date().getTime() - appState.resumeAt < 1500) { appState.resumeAt = 0; return; }
    endAutoResume();
    if (appState.isPlaying || appState.radioMode === "connecting") {
        clearRadioTimers(); appState.radioMode = "idle"; appState.isPlaying = false;
        stopAudioElement(); updatePlayButtonLabel();
        setRadioIntent(false);
        setRadioStatusUI("#9aa0a6", "หยุดแล้ว", "สถานะคลื่น: หยุดเล่น");
    } else { setRadioIntent(true); startStation(false); }
}
/* ทดสอบคลื่นนี้: ลองทุกลิงก์ของคลื่น (หลัก + สำรอง) ทีละลิงก์ แบบปิดเสียง แล้วแสดง ✓ ใช้ได้ / ✗ เสีย
   ไม่สนโหมดลิงก์ เพื่อให้เห็นครบว่าลิงก์ไหนใช้ได้บนเครื่องนี้ */
function testOneLink(url, done) {
    var a = document.createElement("audio"), finished = false, timer = null, p;
    function fin(ok, why) {
        if (finished) { return; }
        finished = true;
        if (timer) { clearTimeout(timer); }
        try { a.pause(); a.removeAttribute("src"); a.load(); } catch (e) {}
        done(ok, why);
    }
    try { a.muted = true; } catch (e0) {}
    a.addEventListener("playing", function () { fin(true, ""); }, false);
    a.addEventListener("canplay", function () { fin(true, ""); }, false);
    a.addEventListener("error", function () { fin(false, "โหลดไม่ได้"); }, false);
    timer = setTimeout(function () { fin(false, "ไม่ตอบภายใน 10 วินาที"); }, 10000);
    try {
        a.src = url; a.load(); p = a.play();
        if (p && typeof p["catch"] === "function") { p["catch"](function () {}); }
    } catch (e1) { fin(false, "โหลดไม่ได้"); }
}
function renderLinkTest(name, rows) {
    var el = $("radio-test-result"), h, i, r, mark, color;
    if (!el) { return; }
    h = "<div><b>ผลทดสอบ " + escHtml(name) + "</b></div>";
    for (i = 0; i < rows.length; i++) {
        r = rows[i];
        mark = r.ok === true ? "✓" : (r.ok === false ? "✗" : "…");
        color = r.ok === true ? "#2E7D32" : (r.ok === false ? "#C62828" : "#9aa0a6");
        h += "<div style=\"color:" + color + ";word-break:break-all;margin-top:4px;\">" + mark + " " + escHtml(r.label) + " " + escHtml(r.url) + (r.note ? " — " + escHtml(r.note) : "") + "</div>";
    }
    el.innerHTML = h; el.style.display = "block";
}
function checkCurrentStream() {
    var st = getStationById(appState.radioId), rows = [], seq, activeUrl = "", okCount = 0, i, urls, main, backup, list;
    if (appState.netOff) { setRadioStatusUI("#E53935", "ปิดเน็ตอยู่", "สถานะคลื่น: โหมด Net Off — กดปุ่ม Net เพื่อเปิดเน็ตก่อน"); return; }
    main = st.id === "custom_stream" ? appState.customRadioUrl : st.url; backup = st.backupUrl;
    list = [{ url: main, label: "ลิงก์หลัก" }, { url: backup, label: "ลิงก์สำรอง" }];
    for (i = 0; i < list.length; i++) { if (list[i].url) { rows.push({ url: list[i].url, label: list[i].label, ok: null, note: "" }); } }
    if (!rows.length) { startStation(true); return; }
    if (appState.isPlaying) {
        /* กำลังเล่นอยู่: ไม่เปิดเสียงที่สองซ้อน เครื่องเก่าอาจตัดเสียงที่ฟังอยู่ */
        urls = preferredUrls(st); activeUrl = appState.usingBackup && urls[1] ? urls[1] : urls[0];
        for (i = 0; i < rows.length; i++) {
            if (rows[i].url === activeUrl) { rows[i].ok = true; rows[i].note = "กำลังเล่นอยู่"; }
            else { rows[i].note = "ยังไม่ได้ทดสอบ (กดหยุดก่อนจึงทดสอบได้)"; }
        }
        renderLinkTest(st.name, rows);
        setRadioStatusUI("#039BE5", "กำลังฟัง", "สถานะคลื่น: กำลังเล่นอยู่ ใช้งานได้ ✓");
        return;
    }
    seq = ++appState.testSeq;
    setRadioStatusUI("#FB8C00", "กำลังเช็ก...", "สถานะคลื่น: กำลังทดสอบ " + rows.length + " ลิงก์ของ " + st.name + " ...");
    renderLinkTest(st.name, rows);
    function next(k) {
        if (seq !== appState.testSeq) { return; }
        if (k >= rows.length) {
            for (i = 0; i < rows.length; i++) { if (rows[i].ok) { okCount++; } }
            renderLinkTest(st.name, rows);
            if (okCount > 0) { setRadioStatusUI("#43A047", "คลื่นใช้ได้", "สถานะคลื่น: ใช้ได้ " + okCount + " จาก " + rows.length + " ลิงก์ ✓ " + st.name); }
            else { setRadioStatusUI("#E53935", "คลื่นไม่พร้อม", "สถานะคลื่น: ทุกลิงก์เสีย ✗ " + st.name + " ลองเปิดเว็บสถานี หรือเลือกคลื่นอื่น"); }
            return;
        }
        testOneLink(rows[k].url, function (ok, why) {
            if (seq !== appState.testSeq) { return; }
            rows[k].ok = ok; rows[k].note = ok ? "" : why;
            renderLinkTest(st.name, rows);
            next(k + 1);
        });
    }
    next(0);
}
function applyCustomStreamUrl() {
    var input = $("custom-url"), url = input ? input.value.replace(/^\s+|\s+$/g, "") : "";
    if (url && url.indexOf("https://") !== 0 && url.indexOf("http://") !== 0) {
        setRadioStatusUI("#E53935", "ลิงก์ไม่ถูกต้อง", "สถานะคลื่น: ลิงก์ต้องขึ้นต้นด้วย http:// หรือ https://");
        return;
    }
    appState.customRadioUrl = url; savePref(STORAGE_KEYS.customRadioUrl, url);
    appState.radioId = "custom_stream"; savePref(STORAGE_KEYS.radioId, "custom_stream");
    $("radio-search").value = "";
    populateRadioSelect("");
    updateStationLabels();
    if (appState.isPlaying) { toggleRadioPlay(); }
    startStation(true);
}

/* ===================== Settings UI ===================== */
function populateRadioSelect(query) {
    var sel = $("radio-select"), q = normalizeText(query), html = "", any = false, i, st;
    if (!sel) { return; }
    for (i = 0; i < RADIO_STATIONS.length; i++) {
        st = RADIO_STATIONS[i];
        if (!q || normalizeText(st.name).indexOf(q) !== -1) {
            html += '<option value="' + st.id + '"' + (st.id === appState.radioId ? ' selected="selected"' : "") + ">" + escHtml(st.name) + "</option>";
            any = true;
        }
    }
    if (!any) { html = '<option value="">-- ไม่พบสถานี --</option>'; }
    sel.innerHTML = html;
}
/* ปุ่มบนหน้าแรก: dir 0 = คลื่นแรกสุด, -1 = ก่อนหน้า, 1 = ถัดไป (วนรอบ ข้ามช่อง "ลิงก์ของฉัน" ถ้ายังไม่ตั้ง) */
function stepStation(dir) {
    var n = RADIO_STATIONS.length, i = dir === 0 ? 0 : stationNo(), tries = 0;
    do {
        if (dir !== 0) { i = (i + dir + n) % n; }
        tries++;
    } while (tries <= n && RADIO_STATIONS[i].id === "custom_stream" && !appState.customRadioUrl);
    selectStation(RADIO_STATIONS[i].id, !!appState.radioWanted);
    $("radio-search").value = "";
    populateRadioSelect("");
}
function onRadioDropdownChange() {
    var sel = $("radio-select");
    if (!sel || !sel.value) { return; }
    selectStation(sel.value, appState.isPlaying);
}
function selectStation(id, wasPlaying) {
    loopNoteStation(id);
    appState.radioId = id; savePref(STORAGE_KEYS.radioId, appState.radioId);
    updateStationLabels();
    if (wasPlaying) { startStation(false); }
    else { setRadioStatusUI("#9aa0a6", "พร้อม", "สถานะคลื่น: เลือก " + getStationById(appState.radioId).name + " แล้ว — กดเล่น หรือ ทดสอบ"); }
}
/* ---------- ปรับเสียงรายคลื่น ----------
   เก็บ % ของแต่ละคลื่น (ค่าเริ่มต้น 50) ในเครื่อง แล้วตั้งให้ audio.volume ทุกครั้งที่เริ่มเล่น/สลับคลื่น (รวมโหมด switch และวนลูป)
   คลื่นแรกใน RADIO_STATIONS เป็นตัวอ้างอิง: ปรับค่าคลื่นแรก = ทุกคลื่นขยับตามสัดส่วนเดิม (ไม่เกิน 100%)
   หมายเหตุ: iPad/iPhone ไม่ยอมให้เว็บตั้ง audio.volume จึงไม่มีผลบนเครื่องเหล่านั้น */
var radioVolMap = null;
function volLoad() {
    var o = {}, k;
    if (radioVolMap) { return; }
    radioVolMap = {};
    try { o = JSON.parse(loadPref(STORAGE_KEYS.radioVol, "{}")) || {}; } catch (e) { o = {}; }
    for (k in o) { if (o.hasOwnProperty(k) && typeof o[k] === "number" && o[k] >= 0.5 && o[k] <= 100) { radioVolMap[k] = o[k]; } }
}
function volSave() { try { savePref(STORAGE_KEYS.radioVol, JSON.stringify(radioVolMap)); } catch (e) {} }
function radioVolOf(id) { volLoad(); return radioVolMap.hasOwnProperty(id) ? radioVolMap[id] : 50; }
function applyRadioVolume() {
    var a = getAudio();
    if (!a) { return; }
    try { a.volume = radioVolOf(appState.radioId) / 100; } catch (e) {}
}
/* ลำดับคลื่นที่แสดงในตาราง (ซ่อน "ลิงก์ของฉัน" ถ้ายังไม่ได้ตั้ง) */
function volIndexes() {
    var out = [], i;
    for (i = 0; i < RADIO_STATIONS.length; i++) {
        if (RADIO_STATIONS[i].id === "custom_stream" && !appState.customRadioUrl) { continue; }
        out.push(i);
    }
    return out;
}
function volSyncRows() {
    var list = volIndexes(), j, v, r, n;
    for (j = 0; j < list.length; j++) {
        v = String(Math.round(radioVolOf(RADIO_STATIONS[list[j]].id)));
        r = $("vr-" + list[j]); n = $("vn-" + list[j]);
        if (r && r.value !== v) { r.value = v; }
        if (n && n.value !== v) { n.value = v; }
    }
}
function volSet(i, val) {
    var st = RADIO_STATIONS[i], v = parseFloat(val), list, j, id, x, mx = 0, mn = 100, old, f, lo, hi;
    volLoad();
    if (!st) { return; }
    if (isNaN(v)) { volSyncRows(); return; }
    if (i === 0) {
        /* คลื่นอ้างอิง: คูณทุกคลื่นด้วยสัดส่วนใหม่/เก่า โดยไม่ให้คลื่นไหนเกิน 100% หรือต่ำกว่า 1% */
        old = radioVolOf(st.id); list = volIndexes();
        for (j = 0; j < list.length; j++) {
            if (list[j] === 0) { continue; }
            x = radioVolOf(RADIO_STATIONS[list[j]].id);
            if (x > mx) { mx = x; }
            if (x < mn) { mn = x; }
        }
        hi = mx > 0 ? Math.min(100, old * 100 / mx) : 100;
        lo = mx > 0 ? Math.max(1, old / mn) : 1;
        v = Math.min(hi, Math.max(lo, v));
        f = v / old;
        for (j = 0; j < list.length; j++) {
            if (list[j] === 0) { continue; }
            id = RADIO_STATIONS[list[j]].id;
            radioVolMap[id] = Math.min(100, Math.max(1, radioVolOf(id) * f));
        }
        radioVolMap[st.id] = v;
    } else {
        radioVolMap[st.id] = Math.min(100, Math.max(1, v));
    }
    volSave(); applyRadioVolume(); volSyncRows();
}
/* ปุ่ม ▶ ในตาราง: กดเล่นคลื่นนั้นทันที (กดซ้ำตอนกำลังเล่นคลื่นนั้น = หยุด) */
function volRowPlay(i) {
    var st = RADIO_STATIONS[i];
    if (!st) { return; }
    if (st.id === appState.radioId && (appState.isPlaying || appState.radioMode === "connecting")) { toggleRadioPlay(); volMarkPlaying(); return; }
    endAutoResume();
    setRadioIntent(true);
    selectStation(st.id, true);
    if ($("radio-search")) { $("radio-search").value = ""; }
    populateRadioSelect("");
    volMarkPlaying();
}
function volMarkPlaying() {
    var list, j, i, on, b, row;
    if (!$("vp-0")) { return; }
    list = volIndexes();
    for (j = 0; j < list.length; j++) {
        i = list[j];
        on = RADIO_STATIONS[i].id === appState.radioId && (appState.isPlaying || appState.radioMode === "connecting");
        b = $("vp-" + i); row = $("vrow-" + i);
        if (b) { b.innerHTML = on ? "■" : "▶"; }
        if (row) { row.className = "vol-row" + (on ? " vol-on" : ""); }
    }
}
function volRender() {
    var list = volIndexes(), h = "", j, i, st, v;
    volLoad();
    for (j = 0; j < list.length; j++) {
        i = list[j]; st = RADIO_STATIONS[i]; v = Math.round(radioVolOf(st.id));
        h += '<div class="vol-row" id="vrow-' + i + '">' +
            '<button type="button" class="btn vol-play" id="vp-' + i + '" onclick="volRowPlay(' + i + ')">▶</button>' +
            '<span class="vol-name">' + escHtml(st.short || st.name) + (i === 0 ? ' <small>(อ้างอิง)</small>' : "") + "</span>" +
            '<input type="range" class="vol-range" min="1" max="100" step="1" id="vr-' + i + '" value="' + v + '" oninput="volSet(' + i + ',this.value)" onchange="volSet(' + i + ',this.value)">' +
            '<input type="text" class="vol-num" inputmode="numeric" id="vn-' + i + '" value="' + v + '" onchange="volSet(' + i + ',this.value)"><span class="vol-pct">%</span></div>';
    }
    setHtml("vol-list", h);
    volMarkPlaying();
}
function toggleVolPanel() {
    var b = $("vol-body"), btn = $("btn-vol"), open;
    if (!b) { return; }
    open = b.style.display !== "block";
    b.style.display = open ? "block" : "none";
    if (btn) { btn.innerHTML = open ? "ปรับเสียงวิทยุทุกคลื่น ▲" : "ปรับเสียงวิทยุทุกคลื่น ▼"; }
    if (open) { volRender(); }
}
function locationMatches(loc, tokens) {
    var i;
    for (i = 0; i < tokens.length; i++) { if (loc.search.indexOf(tokens[i]) === -1) { return false; } }
    return true;
}
function populateLocationSelect(query) {
    var sel = $("loc-select");
    if (!sel) { return; }
    var tokens = getQueryTokens(query), html = "", shown = 0, total = 0, i, loc, s, selectedShown = false;
    var current = getLocationById(appState.locationId);
    for (i = 0; i < THAI_LOCATIONS.length; i++) {
        loc = THAI_LOCATIONS[i];
        if (tokens.length === 0 || locationMatches(loc, tokens)) {
            total++;
            if (shown < MAX_LOCATION_OPTIONS) {
                s = (loc.id === appState.locationId) ? ' selected="selected"' : "";
                if (s) { selectedShown = true; }
                html += '<option value="' + loc.id + '"' + s + ">" + escHtml(loc.label) + "</option>";
                shown++;
            }
        }
    }
    if (total === 0) { html = '<option value="">-- ไม่พบ ลองพิมพ์ให้สั้นลง --</option>'; }
    else if (!selectedShown && appState.locationId === "gps" && current && tokens.length === 0) {
        html = '<option value="gps" selected="selected">' + escHtml(current.label) + "</option>" + html;
    } else if (!selectedShown) {
        html = '<option value="" selected="selected">▼ แตะเพื่อเลือกจากผลค้นหา (พบ ' + total + " แห่ง)</option>" + html;
    }
    sel.innerHTML = html;
    if (tokens.length === 0) { setText("loc-result", "ทั้งหมด " + THAI_LOCATIONS.length + " แห่ง — พิมพ์ชื่อเพื่อค้นหา"); }
    else if (total > shown) { setText("loc-result", "พบ " + total + " แห่ง (แสดง " + shown + " แห่งแรก)"); }
    else { setText("loc-result", "พบ " + total + " แห่ง — แตะรายการด้านบนเพื่อเลือก"); }
}
function onLocationDropdownChange() {
    var sel = $("loc-select");
    if (!sel || !sel.value || sel.value === appState.locationId) { return; }
    rememberLocation(appState.locationId, sel.value);
    if (sel.value !== "gps") { appState.gpsAuto = false; savePref(STORAGE_KEYS.gpsAuto, "0"); refreshSwitches(); }
    appState.locationId = sel.value; savePref(STORAGE_KEYS.locationId, appState.locationId);
    resetNews();
    fetchWeather(); fetchNews();
}
function watchSearchInput(inputId, onChange) {
    var input = $(inputId);
    if (!input) { return; }
    var last = input.value, poll = null;
    function check() { if (input.value !== last) { last = input.value; onChange(input.value); } }
    input.addEventListener("input", check, false);
    input.addEventListener("keyup", check, false);
    input.addEventListener("change", check, false);
    input.addEventListener("compositionend", check, false);
    input.addEventListener("focus", function () { if (!poll) { poll = setInterval(check, 400); } }, false);
    input.addEventListener("blur", function () { check(); if (poll) { clearInterval(poll); poll = null; } }, false);
}
function applyTheme(name) {
    var valid = { light: 1, cream: 1, sky: 1, dark: 1, black: 1 };
    appState.theme = valid[name] ? name : "light";
    savePref(STORAGE_KEYS.theme, appState.theme);
    var sel = $("theme-select");
    if (sel) { sel.value = appState.theme; }
    document.body.className = bodyClass();
    applyClockColor();
}
function onThemeChange() { applyTheme($("theme-select").value); }
function refreshSwitches() {
    $("sw-daycolor").className = "sw" + (appState.dayColor ? " on" : "");
    $("sw-shift").className = "sw" + (appState.shift ? " on" : "");
    refreshModeLabels();
    $("sw-gps").className = "sw" + (appState.gpsAuto ? " on" : "");
    var nb = $("gps-near");
    if (nb) { nb.style.display = (!appState.gpsAuto && nb.innerHTML) ? "block" : "none"; }
}
function toggleSetting(name) {
    appState[name] = !appState[name];
    savePref(STORAGE_KEYS[name], appState[name] ? "1" : "0");
    refreshSwitches();
    if (name === "dayColor") { applyClockColor(); }
    if (name === "shift") { applyPixelShift(); }

}
/* Brightness: a black layer on top; 100% = no layer, 10% = 90% black */
/* ปรับด้วยมือ: เขียนทับตารางความสว่าง จนกว่าจะถึงขอบช่วงถัดไป */
function setBrightness(v) {
    v = Math.round(Number(v));
    if (isNaN(v)) { return; }
    v = Math.max(10, Math.min(100, v));
    appState.brightness = v;
    savePref(STORAGE_KEYS.brightness, v);
    applyDimmer(v);
}
/* วาดชั้นมืดตามค่าที่ใช้อยู่จริง (ไม่บันทึก) */
function applyDimmer(v) {
    appState.shownBright = v;
    var d = $("dimmer");
    if (d) { d.style.opacity = String((100 - v) / 100); d.style.display = v >= 100 ? "none" : "block"; }
    setText("bright-val", v + "%");
    var inp = $("bright-input");
    if (inp && document.activeElement !== inp) { inp.value = ""; }
}
function stepBrightness(step) {
    var cur = appState.shownBright || 100;
    var next = Math.round((cur + step) / 5) * 5;   // snap to 5%
    if (next === cur) { next = cur + step; }
    setBrightness(next);
}
function applyBrightnessInput() {
    var inp = $("bright-input");
    if (!inp) { return; }
    var v = parseInt(String(inp.value).replace(/[^\d]/g, ""), 10);
    if (!isNaN(v)) { setBrightness(v); inp.value = ""; inp.blur(); }
}
function clearSavedData() {
    var typed = window.prompt("ล้างค่าที่บันทึกไว้ทั้งหมดในเครื่องนี้\nพิมพ์ 1 เพื่อยืนยัน", "");
    if (typed === null || String(typed).replace(/\s/g, "") !== "1") { return; }
    try {
        var ls = window.localStorage, keys = [], i, k;
        for (i = 0; i < ls.length; i++) { k = ls.key(i); if (k && (k.indexOf(KEY_PREFIX) === 0 || k.indexOf("ipad2_dash_") === 0)) { keys.push(k); } }
        for (i = 0; i < keys.length; i++) { ls.removeItem(keys[i]); }
    } catch (e) {}
    window.location.reload();
}

/* ===================== หน้าต่างเลือก จ. → อ. (แตะ 📍 บนหน้าแรก) ===================== */
var LOC_RECENT_KEY = KEY_PREFIX + "loc_recent";
function recentLocations() {
    var ids = loadPref(LOC_RECENT_KEY, "").split(","), out = [], i, loc;
    for (i = 0; i < ids.length; i++) {
        loc = ids[i] ? getLocationById(ids[i]) : null;
        if (loc && loc.id === ids[i] && loc.id !== "gps") { out.push(loc); }
    }
    return out;
}
function rememberLocation(oldId, newId) {
    var ids = [newId, oldId].concat(loadPref(LOC_RECENT_KEY, "").split(",")), out = [], seen = {}, i;
    for (i = 0; i < ids.length && out.length < 4; i++) {
        if (ids[i] && ids[i] !== "gps" && !seen[ids[i]]) { seen[ids[i]] = 1; out.push(ids[i]); }
    }
    savePref(LOC_RECENT_KEY, out.join(","));
}
/* เรียงตามพยัญชนะ: ย้ายสระหน้า (เ แ โ ใ ไ) ไปหลังพยัญชนะก่อนเทียบ */
function thaiSortKey(s) { return String(s).replace(/([\u0E40-\u0E44])(.)/g, "$2$1"); }
function thaiSort(a, b) { var x = thaiSortKey(a), y = thaiSortKey(b); return x < y ? -1 : (x > y ? 1 : 0); }
function locButton(action, text, on) {
    return '<button type="button" class="btn' + (on ? " btn-p" : "") + '" onclick="' + action + '">' + escHtml(text) + "</button>";
}
function openLocPop() {
    showProvinceList();
    $("loc-pop").style.display = "block";
}
function closeLocPop() { $("loc-pop").style.display = "none"; }
function showProvinceList() {
    var cur = getLocationById(appState.locationId), recent = recentLocations(), names = [], html = "", i, n = 0;
    for (i = 0; i < recent.length && n < 3; i++) {
        if (recent[i].id === appState.locationId) { continue; }
        html += locButton("chooseLocation('" + recent[i].id + "')", recent[i].shortLabel); n++;
    }
    if (html) { html = '<div class="mu loc-h">ใช้ล่าสุด</div>' + html; }
    html += '<div class="mu loc-h">เลือกจังหวัด</div>';
    for (i = 0; i < PROVINCES.length; i++) { names.push(PROVINCES[i][0]); }
    names.sort(thaiSort);
    for (i = 0; i < names.length; i++) {
        html += locButton("showDistrictList(" + provinceIndex(names[i]) + ")", names[i], names[i] === cur.province);
    }
    setText("loc-pop-title", "📍 " + cur.shortLabel);
    $("loc-pop-back").style.display = "none";
    setHtml("loc-pop-list", html);
    $("loc-pop").scrollTop = 0;
}
function showDistrictList(index) {
    var province = PROVINCES[index][0], list = [], html = "", i, loc, name;
    for (i = 0; i < THAI_LOCATIONS.length; i++) {
        loc = THAI_LOCATIONS[i];
        if (loc.province !== province) { continue; }
        name = loc.id.indexOf("amp_") === 0 ? loc.district : loc.shortLabel;
        list.push({ id: loc.id, name: name });
    }
    list.sort(function (a, b) { return thaiSort(a.name, b.name); });
    for (i = 0; i < list.length; i++) {
        html += locButton("chooseLocation('" + list[i].id + "')", list[i].name, list[i].id === appState.locationId);
    }
    setText("loc-pop-title", (province === "กรุงเทพมหานคร" ? "" : "จ.") + province + " · เลือกอำเภอ/เขต");
    $("loc-pop-back").style.display = "";
    setHtml("loc-pop-list", html);
    $("loc-pop").scrollTop = 0;
}
function chooseLocation(id) {
    closeLocPop();
    if (id !== appState.locationId) { pickDistrict(id); }
}
function locPopGps() {
    closeLocPop();
    openPop("pop-loc");
    useCurrentPosition();
}

/* ===================== GPS ===================== */
function findNearestDistrict(lat, lon) {
    var best = null, bestDist = 1e9, cosLat = Math.cos(lat * Math.PI / 180), i, loc, dx, dy, dist;
    for (i = 0; i < THAI_LOCATIONS.length; i++) {
        loc = THAI_LOCATIONS[i];
        if (loc.id.indexOf("amp_") !== 0) { continue; }
        dx = (loc.lon - lon) * cosLat; dy = loc.lat - lat; dist = dx * dx + dy * dy;
        if (dist < bestDist) { bestDist = dist; best = loc; }
    }
    return best;
}
function nearestDistricts(lat, lon, n) {
    var cosLat = Math.cos(lat * Math.PI / 180), list = [], i, loc, dx, dy;
    for (i = 0; i < THAI_LOCATIONS.length; i++) {
        loc = THAI_LOCATIONS[i];
        if (loc.id.indexOf("amp_") !== 0) { continue; }
        dx = (loc.lon - lon) * cosLat; dy = loc.lat - lat;
        list.push({ loc: loc, d: dx * dx + dy * dy });
    }
    list.sort(function (a, b) { return a.d - b.d; });
    return list.slice(0, n);
}
function showNearDistricts(lat, lon) {
    var box = $("gps-near"), near = nearestDistricts(lat, lon, 5), html = "", i, km;
    if (!box) { return; }
    html = '<div class="mu" style="font-size:13px;margin:8px 0 4px;">อำเภอใกล้ตำแหน่งนี้ 5 แห่ง แตะเพื่อเลือก (ระยะถึงจุดกลางอำเภอ)</div><div class="actions" style="margin-top:0;">';
    for (i = 0; i < near.length; i++) {
        km = Math.round(Math.sqrt(near[i].d) * 111);
        html += '<button type="button" class="btn" onclick="pickDistrict(\'' + near[i].loc.id + '\')">' + escHtml(near[i].loc.shortLabel) + ' · ' + km + ' กม.</button>';
    }
    box.innerHTML = html + "</div>";
    box.style.display = appState.gpsAuto ? "none" : "block";
}
function pickDistrict(id) {
    appState.gpsAuto = false; savePref(STORAGE_KEYS.gpsAuto, "0"); refreshSwitches();
    rememberLocation(appState.locationId, id);
    appState.locationId = id; savePref(STORAGE_KEYS.locationId, id);
    setText("gps-status", "เลือกแล้ว: " + getLocationById(id).label);
    $("loc-search").value = "";
    populateLocationSelect("");
    resetNews();
    fetchWeather(); fetchNews();
}
function buildGpsLocation(lat, lon) {
    var near = findNearestDistrict(lat, lon) || THAI_LOCATIONS[0];
    return { id: "gps", district: near.district, districtEn: near.districtEn, province: near.province, provinceEn: near.provinceEn,
             label: "📍 ตำแหน่งปัจจุบัน (ใกล้ " + near.label + ")", shortLabel: "ใกล้ " + near.shortLabel,
             lat: Math.round(lat * 10000) / 10000, lon: Math.round(lon * 10000) / 10000, search: "" };
}
function toggleGps() {
    if (appState.gpsAuto) {
        appState.gpsAuto = false; savePref(STORAGE_KEYS.gpsAuto, "0");
        refreshSwitches();
        setText("gps-status", "ปิดอัพเดทอัตโนมัติแล้ว (ใช้อำเภอ/พิกัดล่าสุดต่อไป)");
    } else {
        requestGps(false);
    }
}
function useCurrentPosition() { requestGps(false); }
/* อัพเดท GPS อัตโนมัติ (ตอนเปิดเว็บ / ทุก 1 ชม.) — ทำงานเฉพาะเมื่อผู้ใช้เปิดโหมดนี้ไว้ และไม่แสดง error */
function autoGpsUpdate() {
    if (!appState.gpsAuto || !appState.gpsLocation) { return; }
    requestGps(true);
}
function requestGps(silent) {
    if (!navigator.geolocation) { if (!silent) { setText("gps-status", "เครื่องนี้ไม่รองรับการหาตำแหน่ง"); } return; }
    if (!silent) { setText("gps-status", "กำลังหาตำแหน่ง... (ถ้ามีหน้าต่างถาม ให้กด อนุญาต)"); $("sw-gps").className = "sw pending"; }
    navigator.geolocation.getCurrentPosition(function (pos) {
        var prev = appState.gpsLocation, g = buildGpsLocation(pos.coords.latitude, pos.coords.longitude);
        var changed = !prev || prev.district !== g.district || prev.province !== g.province;
        appState.gpsLocation = g;
        appState.lastGpsAt = new Date().getTime();
        savePref(STORAGE_KEYS.gpsCoords, g.lat + "," + g.lon);
        if (silent) {
            /* อัพเดทเงียบ: ไม่เปลี่ยนโหมด ไม่เปลี่ยนอำเภอที่ผู้ใช้เลือกเอง */
            if (appState.locationId === "gps" && changed) { resetNews(); fetchWeather(); fetchNews(); }
            return;
        }
        appState.gpsAuto = true; savePref(STORAGE_KEYS.gpsAuto, "1");
        appState.locationId = "gps"; savePref(STORAGE_KEYS.locationId, "gps");
        refreshSwitches();
        var acc = pos.coords.accuracy ? " (คลาดเคลื่อนประมาณ " + Math.round(pos.coords.accuracy) + " ม.)" : "";
        setText("gps-status", "ได้ตำแหน่งแล้ว: " + g.label + acc);
        $("loc-search").value = "";
        populateLocationSelect("");
        showNearDistricts(g.lat, g.lon);
        resetNews();
        fetchWeather(); fetchNews();
    }, function (err) {
        /* อัพเดทเงียบ: ถ้าขอไม่ได้ (เช่น ผู้ใช้เคยปฏิเสธ) คงพิกัดและอำเภอเดิมไว้ */
        if (silent) { return; }
        refreshSwitches();
        /* กดเอง: ไม่เปลี่ยนอำเภอที่เลือกอยู่ แค่แจ้งสาเหตุ */
        var msg = "หาตำแหน่งไม่สำเร็จ (คงอำเภอเดิมไว้)";
        if (err && err.code === 1) { msg = "ไม่ได้รับอนุญาต — เปิดสิทธิ์ตำแหน่งให้เบราว์เซอร์ในการตั้งค่าเครื่อง แล้วลองใหม่ (คงอำเภอเดิมไว้)"; }
        else if (err && err.code === 2) { msg = "หาตำแหน่งไม่ได้ — ตรวจว่าเปิด Wi-Fi และบริการตำแหน่งแล้ว (คงอำเภอเดิมไว้)"; }
        else if (err && err.code === 3) { msg = "หมดเวลาหาตำแหน่ง — ลองกดใหม่ (คงอำเภอเดิมไว้)"; }
        setText("gps-status", msg);
    }, { enableHighAccuracy: false, timeout: 20000, maximumAge: 10 * 60 * 1000 });
}

/* ===================== Added: clock icons (sky / moon) ===================== */
/* Lit fraction of the cycle: 0 = new moon, 0.5 = full moon */
function moonPhase(d) {
    var p = ((d.getTime() - Date.UTC(2000, 0, 6, 18, 14)) / 86400000) / 29.530588853;
    return p - Math.floor(p);
}
function moonShape(p) {
    var waning = p > 0.5, q = waning ? 1 - p : p;
    var base = '<circle cx="32" cy="32" r="26" fill="#4b5366" stroke="#8a93a6" stroke-width="3"/>';
    if (q < 0.03) { return base; }
    if (q > 0.47) { return '<circle cx="32" cy="32" r="27" fill="#FBC02D"/>'; }
    var rx = Math.max(0.1, Math.round(260 * Math.abs(Math.cos(2 * Math.PI * q))) / 10);
    var lit = '<path d="M32 6A26 26 0 0 1 32 58A' + rx + ' 26 0 0 ' + (q < 0.25 ? 0 : 1) + ' 32 6z" fill="#FBC02D"/>';
    return base + (waning ? '<g transform="translate(64,0) scale(-1,1)">' + lit + "</g>" : lit);
}
function skyNow(now) {
    var key = dateKey(now) + "T" + padZero(now.getHours()) + ":00";
    if (appState.sky && appState.sky.hour === key) { return appState.sky; }
    var h = appState.wxData && appState.wxData.hourly, i;
    if (h && h.time) {
        var codes = h.weather_code || h.weathercode || [], isDays = h.is_day || [];
        for (i = 0; i < h.time.length; i++) { if (h.time[i] === key) { return { code: codes[i], isDay: isDays[i] }; } }
    }
    return { code: 0, isDay: (now.getHours() >= 6 && now.getHours() < 18) ? 1 : 0 };
}
function clockIcon(now) {
    var sky = skyNow(now), code = sky.code, night = sky.isDay === 0, body;
    if (night && code === 0) { body = moonShape(moonPhase(now)); }
    else if (night && (code === 1 || code === 2)) { body = '<g transform="translate(-4,-6) scale(.8)">' + moonShape(moonPhase(now)) + "</g>" + svgCloud("#CFD8DC", 6); }
    else { return weatherIcon(code, sky.isDay); }
    return '<svg viewBox="0 0 64 64">' + body + "</svg>";
}
/* พระอาทิตย์ (กลางวัน) หรือพระจันทร์ตามข้างขึ้นข้างแรม (กลางคืน) */
function sunMoonIcon(now) {
    if (skyNow(now).isDay === 0) { return '<svg viewBox="0 0 64 64">' + moonShape(moonPhase(now)) + "</svg>"; }
    return weatherIcon(0, 1);
}
/* นาฬิกาทั้ง Full Clock และหน้ารวมใช้ HTML ชุดเดียวกันนี้: ชม. · [ไอคอนอากาศ / อุณหภูมิ / พระอาทิตย์-จันทร์] · นาที */
function refreshClockIcons() {
    var now = new Date(), temp = $("now-temp") ? $("now-temp").innerHTML : "--", haveWx = temp.indexOf("--") === -1;
    var tv = parseFloat(temp), wcls = "";
    if (haveWx && !isNaN(tv)) { wcls = tv < 20 ? "wx-cold" : (tv > 32 ? "wx-hot" : "wx-cool"); }
    var tp = haveWx ? escHtml(temp.replace(/&amp;/g, "&").replace("C", "")) : "--°";
    var html = padZero(now.getHours()) + '<span class="ci"><b class="wxt ' + wcls + '">' + tp + '</b><i>' + sunMoonIcon(now) + '</i></span>' + padZero(now.getMinutes());
    if (html === appState.clockHtml && $("clock").innerHTML.indexOf("ci") !== -1) { return; }
    appState.clockHtml = html;
    setHtml("clock", html);
    setHtml("fc-clock", html);
    setHtml("bcx-clock", html);
}

/* ===================== Added: rain notice over the bottom forecast ===================== */
/* Chance >= 60% within the next 3 hours: show for 5 minutes, again every 30 minutes */
function rainNotice(now) {
    var h = appState.wxData && appState.wxData.hourly;
    if (!h || !h.time) { return ""; }
    var times = h.time, rains = h.precipitation_probability || [], codes = h.weather_code || h.weathercode || [];
    var key = dateKey(now) + "T" + padZero(now.getHours()) + ":00", idx = -1, i, from = -1, to = -1, maxP = -1, thunder = false;
    for (i = 0; i < times.length; i++) { if (times[i] === key) { idx = i; break; } }
    for (i = idx; idx >= 0 && i <= idx + 3 && i < rains.length; i++) {
        if (typeof rains[i] === "number" && rains[i] >= 60) {
            if (from < 0) { from = i; }
            to = i;
            if (rains[i] > maxP) { maxP = rains[i]; }
            if (codes[i] >= 95) { thunder = true; }
        }
    }
    if (from < 0) { appState.rainStart = 0; return ""; }
    var minute = Math.floor(now.getTime() / 60000);
    if (!appState.rainStart) { appState.rainStart = minute; }
    if ((minute - appState.rainStart) % 30 >= 5) { return ""; }
    var end = times[to + 1] || times[to];
    return '<div class="slot card rainslot"><b>' + (thunder ? "\u26C8" : "\u2614") + " โอกาสฝนตก " + Math.round(maxP) + "%" + (thunder ? " มีฟ้าร้องฟ้าผ่า" : "") +
           "</b><span>ช่วงเวลา " + (from === idx ? "ตอนนี้" : timeFromIso(times[from])) + " – " + timeFromIso(end) + " น.</span></div>";
}

/* ===================== Radio automation: 4 modes + silence watchdog (saved on this device) ===================== */
/* เลือกได้ทีละโหมด (กดปุ่มที่เลือกอยู่ซ้ำ = ยกเลิก = เล่นปกติ):
   onoff  = ตั้งเวลาเปิด-ปิด 5 รายการ (เวลาเริ่ม–จบ) ใช้คลื่นที่เลือกอยู่ตอนนี้
   switch = ตั้งเวลา 5 ช่วง แต่ละช่วงมี เวลาเริ่ม–จบ + คลื่นของช่วง · ข้ามเที่ยงคืนได้ · เวลาทับกัน ใช้ช่วงบนก่อน
            (onoff กับ switch ทำงานแบบ "ตอนนี้อยู่ในช่วงไหน" ไม่ใช่จับเวลาเปิด/ปิดแยกกัน จึงไม่ชนกันเมื่อช่วงต่อกันพอดี)
   loop   = ขณะวิทยุกำลังเล่น สลับคลื่นไปตามรายการ (10 ช่อง ว่างได้) ทุก N นาที (ขั้นต่ำ 30) · ไม่เปิดวิทยุเอง
   mute   = mute dj: ปิดเสียง (mute) ตามช่วงนาทีของทุกชั่วโมง 3 ช่วง ภายในวันที่เลือก · สตรีมยังวิ่งอยู่ คืนเสียงแล้วเป็นเพลงสดทันที
   ปุ่ม "ปิดวิทยุในอีก X นาที" ใช้ได้ทุกโหมด · ค่าของโหมดที่ไม่ได้เลือกยังเก็บไว้ */
var TIMER_KEY = KEY_PREFIX + "timer";
var TIMER_DAY_NAMES = ["อา", "จ", "อ", "พ", "พฤ", "ศ", "ส"];
var TIMER_SLOTS = 5;
var LOOP_SLOTS = 10;
var MUTE_WINS = 3;
var LOOP_MIN_MINUTES = 30;
var LOOP_MAX_MINUTES = 1440;
var RADIO_MODES = ["normal", "onoff", "switch", "loop"];   /* mute ไม่ใช่โหมด: เป็นสวิตช์แยก timerCfg.muteOn */
var TIMER_DEFAULT_TIMES = [["05:00", "06:00"], ["09:00", "22:00"], ["22:00", "04:00"], ["12:00", "13:00"], ["18:00", "19:00"]];
var TIMER_DEFAULT_STATIONS = [1, 3, 0, 2, 4];   /* ตำแหน่งในรายชื่อสถานี (นับจาก 0) */
var MUTE_DEFAULT_WINS = [[0, 5, true], [30, 32, false], [55, 58, false]];   /* [นาทีเริ่ม, นาทีจบ, เปิดใช้] */
var timerCfg = {
    mode: "normal", muteOn: false, slots: [], oo: [], days: "1111111", sleepAt: 0, act: -1,
    loop: { min: 60, list: [] },
    mute: { win: [], days: "1111111" }
};
var tmMsg = "";
var tmLoopAt = 0;     /* เวลา (ms) ที่เริ่มนับรอบวนลูปล่าสุด — ไม่บันทึก */
var tmLoopIdx = -1;   /* ตำแหน่งในรายการวนลูปที่เล่นอยู่ล่าสุด — ไม่บันทึก */
var tmMuted = false;  /* ตอนนี้เราเป็นคนปิดเสียงอยู่ไหม — ไม่บันทึก */

function saveTimer() { savePref(TIMER_KEY, JSON.stringify(timerCfg)); }
/* "6:30", "6.30", "630", "0630" -> "06:30"; anything else -> "" */
function parseTime(text) {
    var m = String(text || "").replace(/\s/g, "").match(/^(\d{1,2})[:.]?(\d{2})$/);
    if (!m) { return ""; }
    var h = parseInt(m[1], 10), n = parseInt(m[2], 10);
    return (h < 24 && n < 60) ? padZero(h) + ":" + padZero(n) : "";
}
function toMinutes(t) { var p = t.split(":"); return parseInt(p[0], 10) * 60 + parseInt(p[1], 10); }
/* ใช้เลือกคลื่นให้ช่วง/วนลูปได้: ต้องมีในรายชื่อ และไม่ใช่ "ลิงก์ของฉัน" */
function timerStationOk(id) {
    var i;
    if (id === "custom_stream") { return false; }
    for (i = 0; i < RADIO_STATIONS.length; i++) { if (RADIO_STATIONS[i].id === id) { return true; } }
    return false;
}
function timerDefaultSlot(k) {
    var st = RADIO_STATIONS[TIMER_DEFAULT_STATIONS[k]];
    return { en: false, from: TIMER_DEFAULT_TIMES[k][0], to: TIMER_DEFAULT_TIMES[k][1], st: st ? st.id : RADIO_STATIONS[0].id };
}
function timerDefaultOo(k) { return { en: false, from: TIMER_DEFAULT_TIMES[k][0], to: TIMER_DEFAULT_TIMES[k][1] }; }
/* รายการช่วงของโหมดที่เลือกอยู่ (onoff / switch) หรือ null */
function timerSlotList() {
    if (timerCfg.mode === "switch") { return timerCfg.slots; }
    if (timerCfg.mode === "onoff") { return timerCfg.oo; }
    return null;
}
function timerHasEnabledSlot() {
    var L = timerSlotList(), i;
    if (!L) { return false; }
    for (i = 0; i < L.length; i++) { if (L[i].en && L[i].from !== L[i].to) { return true; } }
    return false;
}
/* โหมดตั้งเวลา (on/off หรือ switch) และมีช่วงที่เปิดอยู่: ไม่รีโหลดหน้ารายวัน เพื่อไม่ให้เสียงปลุกต้องรอแตะจอใหม่ */
function timerBlocksReload() { return timerHasEnabledSlot(); }

/* ---------- ช่วงเวลา (ใช้ร่วมกันของ on/off, และ switch) ---------- */
/* now อยู่ในช่วง from–to ในวันที่ days เปิดอยู่ไหม: ช่วงข้ามเที่ยงคืน ส่วนหลังเที่ยงคืนนับเป็นของวันที่เริ่ม (วันก่อนหน้า) */
function inTimeRange(from, to, days, now) {
    var cur = now.getHours() * 60 + now.getMinutes(), f = toMinutes(from), t = toMinutes(to), day = now.getDay();
    if (f < t) { return cur >= f && cur < t && days.charAt(day) === "1"; }
    if (cur >= f) { return days.charAt(day) === "1"; }
    return cur < t && days.charAt((day + 6) % 7) === "1";
}
function timerSlotActive(s, now) {
    if (!s.en || s.from === s.to) { return false; }
    return inTimeRange(s.from, s.to, timerCfg.days, now);
}
function timerActiveIndex(now) {
    var L = timerSlotList(), i;
    if (!L) { return -1; }
    for (i = 0; i < L.length; i++) { if (timerSlotActive(L[i], now)) { return i; } }
    return -1;
}
function nextSlotEvent(now) {
    var L = timerSlotList();
    if (!L) { return ""; }
    var cur = now.getHours() * 60 + now.getMinutes(), best = -1, label = "", i, k, s, f, t, day;
    function consider(at, word, time) {
        if (at <= cur || (best >= 0 && at >= best)) { return; }
        best = at;
        var d = Math.floor(at / 1440);
        label = word + " " + time + (d === 0 ? "" : (d === 1 ? " พรุ่งนี้" : " " + TIMER_DAY_NAMES[(now.getDay() + d) % 7]));
    }
    for (i = -1; i <= 7; i++) {   /* -1 = วันก่อนหน้า: ช่วงข้ามเที่ยงคืนที่เริ่มเมื่อวาน ยังมีเวลาจบเป็นของวันนี้ */
        day = (now.getDay() + i + 7) % 7;
        if (timerCfg.days.charAt(day) !== "1") { continue; }
        for (k = 0; k < L.length; k++) {
            s = L[k];
            if (!s.en || s.from === s.to) { continue; }
            f = toMinutes(s.from); t = toMinutes(s.to);
            consider(i * 1440 + f, "เปิด", s.from);
            consider(i * 1440 + t + (t < f ? 1440 : 0), "ปิด", s.to);
        }
    }
    return label;
}
function sleepLabel() {
    if (!timerCfg.sleepAt) { return ""; }
    var sl = new Date(timerCfg.sleepAt);
    return "ปิด " + padZero(sl.getHours()) + ":" + padZero(sl.getMinutes());
}
function nextTimerEvent(now) { return sleepLabel() || nextSlotEvent(now); }

/* ---------- โหมด "วนลูป" ---------- */
function loopPlaying() { return !!(appState.isPlaying && appState.radioMode === "playing"); }
/* คลื่นถัดไปในรายการ (ข้ามช่องว่างและคลื่นที่กำลังเล่นอยู่) หรือ null ถ้าไม่มีคลื่นให้สลับ */
function loopNextId() {
    var L = timerCfg.loop.list, n = L.length, j, i, id;
    for (j = 1; j <= n; j++) {
        i = (tmLoopIdx + j + n * 2) % n;
        id = L[i];
        if (id && timerStationOk(id) && id !== appState.radioId) { return { i: i, id: id }; }
    }
    return null;
}
/* เรียกทุกครั้งที่เปลี่ยนคลื่น (รวมที่กดเองและที่ระบบสลับ): เริ่มนับรอบใหม่ และจำตำแหน่งในรายการ */
function loopNoteStation(id) {
    var L = timerCfg.loop.list, i;
    tmLoopAt = new Date().getTime();
    for (i = 0; i < L.length; i++) { if (L[i] === id) { tmLoopIdx = i; return; } }
}
/* คืน true ถ้ามีการสลับคลื่น */
function loopTick(now) {
    if (timerCfg.mode !== "loop") { return false; }
    var t = now.getTime(), nx;
    if (!loopPlaying()) { tmLoopAt = t; return false; }   /* นับเมื่อวิทยุเล่นอยู่เท่านั้น */
    if (t - tmLoopAt < timerCfg.loop.min * 60000) { return false; }
    tmLoopAt = t;
    nx = loopNextId();
    if (!nx) { return false; }
    tmLoopIdx = nx.i;
    selectStation(nx.id, true);
    return true;
}
function loopStatusText() {
    var nx = loopNextId(), left;
    if (!nx) { return "วนลูป: เลือกคลื่นในรายการอย่างน้อย 2 คลื่น (คนละคลื่น)"; }
    if (!loopPlaying()) { return "วนลูป: กดเล่นวิทยุ แล้วจะสลับคลื่นทุก " + timerCfg.loop.min + " นาที"; }
    left = Math.max(0, Math.ceil((tmLoopAt + timerCfg.loop.min * 60000 - new Date().getTime()) / 60000));
    return "วนลูป: อีก " + left + " นาที สลับไป " + getStationById(nx.id).short;
}

/* ---------- โหมด "mute dj" ---------- */
function muteHasEnabledWin() {
    var W = timerCfg.mute.win, i;
    for (i = 0; i < W.length; i++) { if (W[i].en && W[i].from !== W[i].to) { return true; } }
    return false;
}
/* เวลา d ควรปิดเสียงไหม: อยู่ในวันที่ใช้งาน และนาทีตรงช่วงใดช่วงหนึ่ง (นาทีจบไม่รวม · เริ่ม > จบ = ข้ามชั่วโมง เช่น 55–05) */
function muteShouldAt(d) {
    var m = timerCfg.mute, W = m.win, mi = d.getMinutes(), i, a, b;
    if (m.days.charAt(d.getDay()) !== "1") { return false; }
    for (i = 0; i < W.length; i++) {
        if (!W[i].en) { continue; }
        a = W[i].from; b = W[i].to;
        if (a === b) { continue; }
        if (a < b ? (mi >= a && mi < b) : (mi >= a || mi < b)) { return true; }
    }
    return false;
}
/* เวลาที่สถานะปิดเสียงจะเปลี่ยนครั้งถัดไป (สแกนทีละนาที ไม่เกิน 2 วัน) หรือ null */
function muteNextChange(now) {
    var cur = muteShouldAt(now), base = now.getTime() - now.getSeconds() * 1000 - now.getMilliseconds(), k, d;
    for (k = 1; k <= 2880; k++) {
        d = new Date(base + k * 60000);
        if (muteShouldAt(d) !== cur) { return d; }
    }
    return null;
}
function muteStatusText() {
    var now = new Date(), ch, cur, label, days;
    if (!muteHasEnabledWin()) { return "mute dj: ยังไม่ได้เปิดช่วงนาทีใดเลย"; }
    ch = muteNextChange(now);
    if (!ch) { return "mute dj: ไม่มีช่วงที่ตรงกับวันที่เลือก"; }
    cur = muteShouldAt(now);
    days = Math.round((new Date(ch.getFullYear(), ch.getMonth(), ch.getDate()).getTime() - new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()) / 86400000);
    label = padZero(ch.getHours()) + ":" + padZero(ch.getMinutes()) + (days === 0 ? "" : (days === 1 ? " พรุ่งนี้" : " " + TIMER_DAY_NAMES[ch.getDay()]));
    return "mute dj: " + (cur ? (loopPlaying() ? "กำลังปิดเสียง · เสียงกลับ " : "ถึงช่วงปิดเสียง · เสียงกลับ ") : "ครั้งถัดไปปิดเสียง ") + label + (loopPlaying() ? "" : " (ทำงานตอนวิทยุเล่นอยู่)");
}
/* ปิด/คืนเสียงตามช่วง: ทำงานทุกวินาที เพื่อให้ถ้าสตรีมต่อใหม่กลางช่วง เสียงยังถูกปิดอยู่ · คืน true ถ้าสถานะเปลี่ยน */
function muteTick(now) {
    var audio = getAudio(), want = false;
    if (!audio) { return false; }
    if (timerCfg.muteOn && loopPlaying()) { want = muteShouldAt(now); }
    if (want) {
        if (!audio.muted) { audio.muted = true; }
        if (!tmMuted) { tmMuted = true; return true; }
    } else if (tmMuted) {
        tmMuted = false;
        if (audio.muted) { audio.muted = false; }
        return true;
    }
    return false;
}
/* หลังสตรีมเริ่มเล่น (โค้ดวิทยุเปิดเสียงเอง): ปิดเสียงซ้ำทันทีถ้ายังอยู่ในช่วง ไม่ให้เสียงหลุดมา */
function muteApplyNow() { try { muteTick(new Date()); } catch (e) {} }

/* ---------- วาดหน้าตั้งค่า ---------- */
function daysHtml(days, fn) {
    var i, html = "";
    for (i = 0; i < 7; i++) {
        html += '<button type="button" class="btn' + (days.charAt(i) === "1" ? " btn-p" : "") + '" onclick="' + fn + "(" + i + ')">' + TIMER_DAY_NAMES[i] + "</button>";
    }
    return html;
}
function setVal(id, v) { var el = $(id); if (document.activeElement !== el) { el.value = v; } }
function renderTimer(message) {
    var i, now = new Date(), next = nextTimerEvent(now), s, m = timerCfg.mode, st, panels = RADIO_MODES, btns = ["onoff", "switch", "loop"], w;
    if (message !== undefined) { tmMsg = message; }
    for (i = 0; i < btns.length; i++) { $("md-btn-" + btns[i]).className = "btn" + (m === btns[i] ? " btn-p" : ""); }
    for (i = 0; i < panels.length; i++) { $("md-" + panels[i]).style.display = (m === panels[i]) ? "block" : "none"; }
    if (m === "onoff") {
        setIfChanged("tm-days-oo", daysHtml(timerCfg.days, "toggleTimerDay"));
        for (i = 0; i < TIMER_SLOTS; i++) {
            s = timerCfg.oo[i];
            $("sw-oo" + i).className = "sw" + (s.en ? " on" : "");
            setVal("oo-from-" + i, s.from); setVal("oo-to-" + i, s.to);
        }
    } else if (m === "switch") {
        setIfChanged("tm-days", daysHtml(timerCfg.days, "toggleTimerDay"));
        for (i = 0; i < TIMER_SLOTS; i++) {
            s = timerCfg.slots[i];
            $("sw-ts" + i).className = "sw" + (s.en ? " on" : "");
            setVal("ts-from-" + i, s.from); setVal("ts-to-" + i, s.to); setVal("ts-st-" + i, s.st);
        }
    } else if (m === "loop") {
        setVal("lp-min", String(timerCfg.loop.min));
        for (i = 0; i < LOOP_SLOTS; i++) { setVal("lp-st-" + i, timerCfg.loop.list[i]); }
    }
    $("md-btn-mute").className = "btn" + (timerCfg.muteOn ? " mute-on" : "");
    setText("md-btn-mute", timerCfg.muteOn ? "🔇 mute dj: เปิด" : "mute dj: ปิด");
    $("md-mute").style.display = timerCfg.muteOn ? "block" : "none";
    if (timerCfg.muteOn) {
        setIfChanged("mu-days", daysHtml(timerCfg.mute.days, "toggleMuteDay"));
        for (i = 0; i < MUTE_WINS; i++) {
            w = timerCfg.mute.win[i];
            $("sw-mu" + i).className = "sw" + (w.en ? " on" : "");
            setVal("mu-from-" + i, padZero(w.from)); setVal("mu-to-" + i, padZero(w.to));
        }
    }
    if (m === "onoff" || m === "switch") {
        st = (timerCfg.act >= 0 ? "ตอนนี้อยู่ในช่วง " + (timerCfg.act + 1) + " · " : "") + (nextSlotEvent(now) ? "ครั้งถัดไป: " + nextSlotEvent(now) : "ยังไม่ได้ตั้งเวลา");
    } else if (m === "loop") { st = loopStatusText(); }
    else { st = timerCfg.muteOn ? muteStatusText() : "ไม่ได้เลือกโหมด — เล่นปกติ ไม่มีการเปิด-ปิด เปลี่ยนคลื่น หรือปิดเสียงอัตโนมัติ"; }
    if (timerCfg.muteOn && m !== "normal") { st += " · " + muteStatusText(); }
    if (timerCfg.sleepAt) { st = sleepLabel() + " · " + st; }
    setText("tm-status", tmMsg || st);
    var badge = next ? " \u00a0|\u00a0 \u23F0 " + next : "";
    if (badge !== appState.timerBadge) {
        appState.timerBadge = badge;
        setText("sched-badge", badge);
        syncFullClock();
    }
}
/* หลังแก้ค่าใดๆ: บันทึก แล้วเช็กทันทีว่าช่วงเปลี่ยนไหม (k = ช่วงที่เพิ่งแก้ ใช้เตือนถ้าเวลาเริ่ม = เวลาจบ) */
function timerChanged(k) {
    var L = timerSlotList(), s = (k >= 0 && L) ? L[k] : null;
    tmMsg = (s && s.en && s.from === s.to) ? "ช่วง " + (k + 1) + ": เวลาเริ่มกับเวลาจบเท่ากัน ช่วงนี้จึงยังไม่ทำงาน" : "";
    saveTimer();
    timerTick(true);
}
/* กดปุ่มโหมด: กดโหมดที่เลือกอยู่ซ้ำ = ยกเลิก (กลับเป็นเล่นปกติ) */
function onModeButton(m) {
    if (m === "mute") { toggleMuteOn(); return; }
    setRadioMode(m === timerCfg.mode ? "normal" : m);
}
/* mute dj เป็นสวิตช์อิสระ: เปิด/ปิดได้ในทุกโหมด ไม่ยกเลิกโหมดที่เลือกอยู่ */
function toggleMuteOn() { timerCfg.muteOn = !timerCfg.muteOn; tmMsg = ""; saveTimer(); timerTick(true); }
function setRadioMode(m) {
    var i, ok = false;
    for (i = 0; i < RADIO_MODES.length; i++) { if (RADIO_MODES[i] === m) { ok = true; } }
    if (!ok || m === timerCfg.mode) { return; }
    timerCfg.mode = m;
    timerCfg.act = -1;   /* ออกจากโหมดตั้งเวลา: ปล่อยวิทยุเล่นต่อ ไม่ปิดให้ · เข้าโหมดตั้งเวลา: ถ้าอยู่ในช่วงจะเริ่มทันที */
    tmLoopAt = new Date().getTime();
    tmMsg = "";
    saveTimer();
    timerTick(true);   /* ออกจากโหมด mute: muteTick คืนเสียงให้เอง */
}
/* แก้เวลาของช่วงใน list (id นำหน้า ts = switch, oo = on/off) */
function editSlotTime(list, prefix, k, field) {
    var id = prefix + "-" + field + "-" + k, v = parseTime($(id).value), s = list[k];
    if (!v) { $(id).value = s[field]; renderTimer("เวลาไม่ถูกต้อง — พิมพ์เช่น 06:30"); return; }
    if (v !== s[field]) { s[field] = v; s.en = true; }
    $(id).value = v;
    timerChanged(k);
}
function onSlotTime(k, field) { editSlotTime(timerCfg.slots, "ts", k, field); }
function onOoTime(k, field) { editSlotTime(timerCfg.oo, "oo", k, field); }
function toggleSlot(k) { timerCfg.slots[k].en = !timerCfg.slots[k].en; timerChanged(k); }
function toggleOo(k) { timerCfg.oo[k].en = !timerCfg.oo[k].en; timerChanged(k); }
function onSlotStation(k) {
    var v = $("ts-st-" + k).value;
    if (!timerStationOk(v)) { return; }
    timerCfg.slots[k].st = v;
    timerChanged(k);
    if (timerCfg.mode === "switch" && timerCfg.act === k) { timerSwitchTo(k); }   /* ช่วงนี้กำลังทำงานอยู่: เปลี่ยนคลื่นให้ทันที */
}
function onLoopMinutes() {
    var raw = $("lp-min").value.replace(/\s/g, ""), n = /^\d{1,4}$/.test(raw) ? parseInt(raw, 10) : 0, msg = "";
    if (!n) { $("lp-min").value = String(timerCfg.loop.min); renderTimer("ใส่จำนวนนาทีเป็นตัวเลข เช่น 60"); return; }
    if (n < LOOP_MIN_MINUTES) { n = LOOP_MIN_MINUTES; msg = "ขั้นต่ำ " + LOOP_MIN_MINUTES + " นาที — ปรับให้แล้ว"; }
    if (n > LOOP_MAX_MINUTES) { n = LOOP_MAX_MINUTES; msg = "สูงสุด " + LOOP_MAX_MINUTES + " นาที — ปรับให้แล้ว"; }
    timerCfg.loop.min = n;
    $("lp-min").value = String(n);
    tmLoopAt = new Date().getTime();
    saveTimer();
    tmMsg = msg;
    timerTick(true);
}
function onLoopStation(k) {
    var v = $("lp-st-" + k).value;
    timerCfg.loop.list[k] = (v && timerStationOk(v)) ? v : "";
    tmMsg = "";
    saveTimer();
    timerTick(true);
}
/* mute dj: แก้ช่วงนาที / วัน */
function muteChanged(k) {
    var w = k >= 0 ? timerCfg.mute.win[k] : null;
    tmMsg = (w && w.en && w.from === w.to) ? "ช่วง " + (k + 1) + ": นาทีเริ่มกับนาทีจบเท่ากัน ช่วงนี้จึงยังไม่ทำงาน" : "";
    saveTimer();
    timerTick(true);
}
function onMuteWin(k, field) {
    var id = "mu-" + field + "-" + k, raw = $(id).value.replace(/\s/g, ""), n = /^\d{1,2}$/.test(raw) ? parseInt(raw, 10) : -1, w = timerCfg.mute.win[k];
    if (n < 0 || n > 59) { $(id).value = padZero(w[field]); renderTimer("นาทีต้องเป็นเลข 0–59"); return; }
    if (n !== w[field]) { w[field] = n; w.en = true; }
    $(id).value = padZero(n);
    muteChanged(k);
}
function toggleMuteWin(k) { timerCfg.mute.win[k].en = !timerCfg.mute.win[k].en; muteChanged(k); }
function setMuteDays(days) { timerCfg.mute.days = days; muteChanged(-1); }
function toggleMuteDay(i) {
    var d = timerCfg.mute.days;
    setMuteDays(d.substr(0, i) + (d.charAt(i) === "1" ? "0" : "1") + d.substr(i + 1));
}
function setTimerDays(days) { timerCfg.days = days; timerChanged(-1); }
function toggleTimerDay(i) {
    var d = timerCfg.days;
    setTimerDays(d.substr(0, i) + (d.charAt(i) === "1" ? "0" : "1") + d.substr(i + 1));
}
function setSleep(minutes) {
    timerCfg.sleepAt = minutes ? new Date().getTime() + minutes * 60000 : 0;
    timerChanged(-1);
}
function timerStopRadio() {
    endAutoResume(); clearRadioTimers();
    appState.radioMode = "idle"; appState.isPlaying = false;
    stopAudioElement(); updatePlayButtonLabel(); setRadioIntent(false);
    setRadioStatusUI("#9aa0a6", "หยุดแล้ว", "สถานะคลื่น: ปิดตามเวลาที่ตั้งไว้");
}
function timerStartRadio() {
    if (appState.isPlaying || appState.radioMode === "connecting" || appState.radioMode === "playing") { return; }
    setRadioIntent(true);
    autoResumeRadio();   /* if the browser blocks sound, it asks for one tap */
}
/* เริ่มช่วง k ของโหมด switch: เลือกคลื่นของช่วงนั้น แล้วเปิด (ถ้ากำลังเล่นคลื่นอื่นอยู่ เปลี่ยนคลื่นแล้วเล่นต่อทันที) */
function timerSwitchTo(k) {
    var id = timerCfg.slots[k].st, playing = appState.isPlaying || appState.radioMode === "connecting" || appState.radioMode === "playing";
    if (!timerStationOk(id)) { id = appState.radioId; }
    if (id !== appState.radioId) { selectStation(id, playing); }
    $("radio-search").value = "";
    populateRadioSelect("");
    if (!playing) { timerStartRadio(); }
}
/* ช่วงเปลี่ยน: prev = ช่วงเดิม, a = ช่วงใหม่ (-1 = ไม่มี) · switch เปลี่ยนคลื่นตามช่วง · onoff เปิด/ปิดด้วยคลื่นที่เลือกอยู่ */
function timerApply(prev, a) {
    if (a >= 0) {
        if (timerCfg.mode === "switch") { timerSwitchTo(a); } else { timerStartRadio(); }
    } else if (prev >= 0) { timerStopRadio(); }
}
var tmLastMin = -1;
function timerTick(force) {
    var now = new Date(), cur = now.getHours() * 60 + now.getMinutes(), changed = !!force, a = timerSlotList() ? timerActiveIndex(now) : -1;
    if (a !== timerCfg.act) { timerApply(timerCfg.act, a); timerCfg.act = a; saveTimer(); changed = true; }
    if (loopTick(now)) { changed = true; }
    if (muteTick(now)) { changed = true; }
    if (timerCfg.sleepAt && now.getTime() >= timerCfg.sleepAt) { timerCfg.sleepAt = 0; saveTimer(); timerStopRadio(); changed = true; }
    if (cur !== tmLastMin) { tmLastMin = cur; changed = true; }   /* วาดหน้าตั้งเวลาใหม่เฉพาะตอนเปลี่ยนนาที ไม่ใช่ทุกวินาที */
    if (changed) { renderTimer(); }
}

/* ---------- ตัวเฝ้าเสียงเงียบ ----------
   สตรีมที่ค้างเงียบ ๆ เบราว์เซอร์มักไม่ส่ง error/ended ให้ สถานะจึงยังเป็น "กำลังฟัง" ทั้งที่ไม่มีเสียง
   เช็กทุกวินาที: ถ้าเวลาเล่น (currentTime) ไม่ขยับเกิน 15 วินาที ให้โหลดสตรีมใหม่เอง (เหมือนกด < >)
   ตอนเสียงปกติไม่ทำอะไร จึงไม่สะดุด (การปิดเสียงของ mute dj ไม่ทำให้ currentTime หยุดเดิน) */
var radioWatch = { t: -1, at: 0 };
function radioWatchReset() { radioWatch.t = -1; radioWatch.at = new Date().getTime(); }
/* เน็ตเพิ่งกลับมา: ถ้าเสียงยังไม่ขยับ ให้ต่อใหม่เร็วขึ้น (ภายใน ~3 วินาที) */
function radioWatchNudge() { radioWatch.at = Math.min(radioWatch.at, new Date().getTime() - (CFG.radioSilentSec * 1000 - 3000)); }
function radioWatchTick() {
    var audio = getAudio(), now = new Date().getTime(), ct;
    if (!audio || appState.netOff || appState.radioMode !== "playing" || !appState.isPlaying) { radioWatch.t = -1; radioWatch.at = now; return; }
    ct = audio.currentTime;
    if (typeof ct !== "number" || ct !== ct || ct === Infinity) { radioWatch.at = now; return; }   /* อ่านเวลาเล่นไม่ได้ = ตัดสินไม่ได้ */
    if (Math.abs(ct - radioWatch.t) > 0.05) { radioWatch.t = ct; radioWatch.at = now; return; }
    if (now - radioWatch.at >= CFG.radioSilentSec * 1000) { radioWatch.at = now; startStation(false); }
}

function buildSlotStationOptions() {
    var i, k, html = "", loopHtml = '<option value="">— ไม่ใช้ —</option>';
    for (i = 0; i < RADIO_STATIONS.length; i++) {
        if (RADIO_STATIONS[i].id !== "custom_stream") {
            html += '<option value="' + RADIO_STATIONS[i].id + '">' + (i + 1) + ". " + escHtml(RADIO_STATIONS[i].name) + "</option>";
        }
    }
    loopHtml += html;
    for (k = 0; k < TIMER_SLOTS; k++) { $("ts-st-" + k).innerHTML = html; }
    for (k = 0; k < LOOP_SLOTS; k++) { $("lp-st-" + k).innerHTML = loopHtml; }
}
function wireSlot(k) {
    $("ts-from-" + k).addEventListener("change", function () { onSlotTime(k, "from"); }, false);
    $("ts-to-" + k).addEventListener("change", function () { onSlotTime(k, "to"); }, false);
    $("oo-from-" + k).addEventListener("change", function () { onOoTime(k, "from"); }, false);
    $("oo-to-" + k).addEventListener("change", function () { onOoTime(k, "to"); }, false);
}
function wireMute(k) {
    $("mu-from-" + k).addEventListener("change", function () { onMuteWin(k, "from"); }, false);
    $("mu-to-" + k).addEventListener("change", function () { onMuteWin(k, "to"); }, false);
}
function loadTimeRows(list, saved, withStation) {
    var i, cs, s, any = false;
    for (i = 0; i < list.length; i++) {
        cs = saved[i]; s = list[i];
        if (!cs) { continue; }
        if (parseTime(cs.from)) { s.from = parseTime(cs.from); }
        if (parseTime(cs.to)) { s.to = parseTime(cs.to); }
        if (withStation && timerStationOk(cs.st)) { s.st = cs.st; }
        s.en = cs.en === true;
        if (s.en) { any = true; }
    }
    return any;
}
function initTimer() {
    var i, c, s, migrated = false, anyOn = false, lp, mu, w, cw;
    for (i = 0; i < TIMER_SLOTS; i++) { timerCfg.slots.push(timerDefaultSlot(i)); timerCfg.oo.push(timerDefaultOo(i)); }
    for (i = 0; i < LOOP_SLOTS; i++) { timerCfg.loop.list.push(""); }
    for (i = 0; i < MUTE_WINS; i++) { timerCfg.mute.win.push({ en: MUTE_DEFAULT_WINS[i][2], from: MUTE_DEFAULT_WINS[i][0], to: MUTE_DEFAULT_WINS[i][1] }); }
    buildSlotStationOptions();
    try {
        c = JSON.parse(loadPref(TIMER_KEY, "null"));
        if (c && typeof c === "object") {
            if (typeof c.days === "string" && /^[01]{7}$/.test(c.days)) { timerCfg.days = c.days; }
            if (typeof c.sleepAt === "number") { timerCfg.sleepAt = c.sleepAt; }
            if (c.slots && c.slots.length) {
                anyOn = loadTimeRows(timerCfg.slots, c.slots, true);
                if (typeof c.act === "number" && c.act >= -1 && c.act < TIMER_SLOTS && c.act % 1 === 0) { timerCfg.act = c.act; }
                /* ค่ารุ่นก่อน (ยังไม่มีโหมด): ถ้ามีช่วงที่เปิดอยู่ ให้เป็นโหมด switch ไม่ให้ที่ตั้งไว้หาย */
                if (!c.mode) { timerCfg.mode = anyOn ? "switch" : "normal"; migrated = true; }
            } else if (c.on || c.off) {
                /* ค่าเก่า (เปิดเวลา/ปิดเวลา อย่างละช่อง) -> แปลงเป็นช่วงที่ 1 ครั้งเดียว: ใช้ได้เมื่อเปิดทั้งสองช่อง */
                s = timerCfg.slots[0];
                if (parseTime(c.on)) { s.from = parseTime(c.on); }
                if (parseTime(c.off)) { s.to = parseTime(c.off); }
                if (timerStationOk(appState.radioId)) { s.st = appState.radioId; }
                s.en = c.onEn === true && c.offEn === true;
                timerCfg.mode = s.en ? "switch" : "normal";
                migrated = true;
            }
            if (c.mode === "timer") { c.mode = "switch"; migrated = true; }   /* รุ่น 3 โหมดเรียก "ตั้งเวลา" -> ตอนนี้ชื่อ switch */
            if (c.mode) {
                for (i = 0; i < RADIO_MODES.length; i++) { if (RADIO_MODES[i] === c.mode) { timerCfg.mode = c.mode; } }
            }
            if (c.muteOn === true || c.mode === "mute") { timerCfg.muteOn = true; migrated = c.mode === "mute" ? true : migrated; }   /* รุ่นก่อนเก็บ mute เป็นโหมด */
            if (c.oo && c.oo.length) { loadTimeRows(timerCfg.oo, c.oo, false); }
            lp = c.loop;
            if (lp && typeof lp === "object") {
                if (typeof lp.min === "number" && lp.min >= LOOP_MIN_MINUTES && lp.min <= LOOP_MAX_MINUTES && lp.min % 1 === 0) { timerCfg.loop.min = lp.min; }
                if (lp.list && lp.list.length) {
                    for (i = 0; i < LOOP_SLOTS; i++) { if (timerStationOk(lp.list[i])) { timerCfg.loop.list[i] = lp.list[i]; } }
                }
            }
            mu = c.mute;
            if (mu && typeof mu === "object") {
                if (typeof mu.days === "string" && /^[01]{7}$/.test(mu.days)) { timerCfg.mute.days = mu.days; }
                if (mu.win && mu.win.length) {
                    for (i = 0; i < MUTE_WINS; i++) {
                        cw = mu.win[i]; w = timerCfg.mute.win[i];
                        if (!cw) { continue; }
                        if (typeof cw.from === "number" && cw.from >= 0 && cw.from <= 59 && cw.from % 1 === 0) { w.from = cw.from; }
                        if (typeof cw.to === "number" && cw.to >= 0 && cw.to <= 59 && cw.to % 1 === 0) { w.to = cw.to; }
                        w.en = cw.en === true;
                    }
                }
            }
        }
    } catch (e) {}
    for (i = 0; i < TIMER_SLOTS; i++) { wireSlot(i); }
    for (i = 0; i < MUTE_WINS; i++) { wireMute(i); }
    $("lp-min").addEventListener("change", onLoopMinutes, false);
    tmLoopAt = new Date().getTime();
    if (migrated) { saveTimer(); }   /* บันทึกเป็นรูปแบบใหม่ ค่าเก่าหายไปเอง */
    /* a sleep timer that ran out while the page was closed: keep the radio off */
    if (timerCfg.sleepAt && new Date().getTime() >= timerCfg.sleepAt) { timerCfg.sleepAt = 0; saveTimer(); timerStopRadio(); }
    timerTick(true);
}

/* ===================== Added: hourly chime (generated sound, own volume and hours) ===================== */
var CHIME_KEY = KEY_PREFIX + "chime";
var chimeCfg = { on: false, from: "06:00", to: "22:00", vol: 60, tone: "bowl", muteFb: false, last: "" };

function saveChime() { savePref(CHIME_KEY, JSON.stringify(chimeCfg)); }
/* true from "from" up to (not including) "to"; may cross midnight; same time = all day */
function chimeInHours(now) {
    var cur = now.getHours() * 60 + now.getMinutes(), a = toMinutes(chimeCfg.from), b = toMinutes(chimeCfg.to);
    if (a === b) { return true; }
    return a < b ? (cur >= a && cur < b) : (cur >= a || cur < b);
}
var CHIME_TONES = ["bell", "bowl", "marimba", "pad", "harp"];
function playChime() {
    if (!chimeCfg.vol) { return; }
    var tone = CHIME_TONES.indexOf(chimeCfg.tone) < 0 ? "bowl" : chimeCfg.tone;
    SOUND_KIT.play("chime-" + tone, chimeCfg.vol);
}
function renderChime() {
    $("sw-chime").className = "sw" + (chimeCfg.on ? " on" : "");
    $("sw-chime-fb").className = "sw" + (chimeCfg.muteFb ? " on" : "");
    if (document.activeElement !== $("ch-from")) { $("ch-from").value = chimeCfg.from; }
    if (document.activeElement !== $("ch-to")) { $("ch-to").value = chimeCfg.to; }
    if (CHIME_TONES.indexOf(chimeCfg.tone) < 0) { chimeCfg.tone = "bowl"; }
    $("ch-tone").value = chimeCfg.tone;
    setText("ch-vol", chimeCfg.vol + "%");
    setText("ch-status", !chimeCfg.on ? "ปิดอยู่" : (chimeInHours(new Date()) ? "เปิดอยู่ · จะดังตอนต้นชั่วโมง" : "เปิดอยู่ · ตอนนี้นอกช่วงเวลา (เงียบ)"));
}
function toggleChime() { chimeCfg.on = !chimeCfg.on; saveChime(); fbUnlock(); renderChime(); }
function toggleChimeFb() { chimeCfg.muteFb = !chimeCfg.muteFb; saveChime(); renderChime(); }
function onChimeTone() { chimeCfg.tone = $("ch-tone").value; saveChime(); testChime(); }
function stepChimeVol(step) { chimeCfg.vol = Math.max(0, Math.min(100, chimeCfg.vol + step)); saveChime(); testChime(); renderChime(); }
function testChime() { fbUnlock(true); playChime(); }
function onChimeTime(id, field) {
    var v = parseTime($(id).value);
    if (!v) { $(id).value = chimeCfg[field]; setText("ch-status", "เวลาไม่ถูกต้อง — พิมพ์เช่น 06:00"); return; }
    chimeCfg[field] = v; saveChime(); $(id).value = v; renderChime();
}
var chimeLastMin = -1;
function chimeTick() {
    var now = new Date(), stamp = dateKey(now) + " " + now.getHours();
    if (now.getMinutes() === 0 && chimeCfg.on && chimeCfg.last !== stamp && chimeInHours(now)) {
        chimeCfg.last = stamp; saveChime(); playChime();
    }
    if (now.getMinutes() !== chimeLastMin) { chimeLastMin = now.getMinutes(); renderChime(); }
}
function initChime() {
    try {
        var c = JSON.parse(loadPref(CHIME_KEY, "null")), k;
        if (c) { for (k in chimeCfg) { if (c.hasOwnProperty(k)) { chimeCfg[k] = c[k]; } } }
    } catch (e) {}
    $("ch-from").addEventListener("change", function () { onChimeTime("ch-from", "from"); }, false);
    $("ch-to").addEventListener("change", function () { onChimeTime("ch-to", "to"); }, false);
    renderChime();
}

/* ===================== Init ===================== */
function migrateOldKeys() {
    var map = [[OLD_KEYS[0], STORAGE_KEYS.radioId], [OLD_KEYS[1], STORAGE_KEYS.customRadioUrl], [OLD_KEYS[2], STORAGE_KEYS.locationId],
               [OLD_KEYS[3], STORAGE_KEYS.theme], [OLD_KEYS[4], STORAGE_KEYS.gpsCoords]], i, v;
    for (i = 0; i < map.length; i++) {
        v = loadPref(map[i][0], null);
        if (v !== null && loadPref(map[i][1], null) === null) { savePref(map[i][1], v); }
    }
}

var resizeTimer = null;
function onResize() {
    if (resizeTimer) { clearTimeout(resizeTimer); }
    resizeTimer = setTimeout(function () { renderCalendar(); layoutPage(); }, 200);
}

function initDashboard() {
    setText("ver-line", "เวอร์ชัน " + WEB_VERSION);
    buildFullLocationsList();
    initCalendarData();
    migrateOldKeys();

    appState.radioId = loadPref(STORAGE_KEYS.radioId, "coolfahrenheit");
    appState.customRadioUrl = loadPref(STORAGE_KEYS.customRadioUrl, "");
    appState.linkMode = loadPref(STORAGE_KEYS.linkMode, defaultLinkMode());
    if (appState.linkMode !== "auto" && appState.linkMode !== "http" && appState.linkMode !== "https") { appState.linkMode = "auto"; }
    updateLinkModeButton();
    appState.radioWanted = loadPref(STORAGE_KEYS.radioOn, "0") === "1";
    appState.locationId = loadPref(STORAGE_KEYS.locationId, DEFAULT_LOCATION_ID);
    appState.theme = loadPref(STORAGE_KEYS.theme, "light");
    appState.dayColor = loadPref(STORAGE_KEYS.dayColor, "1") === "1";
    appState.shift = loadPref(STORAGE_KEYS.shift, "0") === "1";
    var savedMode = loadPref(STORAGE_KEYS.mode, "");
    appState.mode = MODE_NAME[savedMode] ? savedMode : (loadPref(STORAGE_KEYS.fullClock, "0") === "1" ? "full" : "all");
    appState.fullClock = appState.mode !== "all";
    appState.bgOpacity = parseInt(loadPref(STORAGE_KEYS.bgOpacity, "5"), 10);
    if (isNaN(appState.bgOpacity)) { appState.bgOpacity = 5; }
    appState.loadedAt = new Date().getTime();

    var i, found = false;
    for (i = 0; i < RADIO_STATIONS.length; i++) { if (RADIO_STATIONS[i].id === appState.radioId) { found = true; } }
    if (!found) { appState.radioId = "coolfahrenheit"; }
    var gps = loadPref(STORAGE_KEYS.gpsCoords, "");
    if (gps && gps.indexOf(",") > 0) { var gp = gps.split(","); appState.gpsLocation = buildGpsLocation(parseFloat(gp[0]), parseFloat(gp[1])); }
    appState.gpsAuto = loadPref(STORAGE_KEYS.gpsAuto, "0") === "1";
    found = (appState.locationId === "gps" && appState.gpsLocation) ? true : false;
    for (i = 0; i < THAI_LOCATIONS.length && !found; i++) { if (THAI_LOCATIONS[i].id === appState.locationId) { found = true; } }
    if (!found) { appState.locationId = DEFAULT_LOCATION_ID; }
    if (appState.customRadioUrl) { $("custom-url").value = appState.customRadioUrl; }

    updateNetButtons();
    if (window.addEventListener) { window.addEventListener("online", onNetOnline, false); }
    var audio = getAudio();
    if (audio) {
        audio.addEventListener("playing", onAudioPlaying, false);
        audio.addEventListener("error", onAudioError, false);
        audio.addEventListener("ended", onAudioDropped, false);
    }
    watchSearchInput("radio-search", populateRadioSelect);
    watchSearchInput("loc-search", populateLocationSelect);

    applyTheme(appState.theme);
    refreshSwitches();
    document.body.className = bodyClass();
    setBrightness(parseInt(loadPref(STORAGE_KEYS.brightness, "100"), 10) || 100);
    brightLoad();
    brightTick(true);
    showBgValue();
    var bgi = $("bg-input");
    if (bgi) { bgi.addEventListener("keyup", function (e) { if (e.keyCode === 13) { applyBgInput(); } }, false); }
    var bi = $("bright-input");
    if (bi) { bi.addEventListener("keyup", function (e) { if (e.keyCode === 13) { applyBrightnessInput(); } }, false); }
    populateRadioSelect("");
    populateLocationSelect("");
    updateStationLabels();
    updatePlayButtonLabel();
    autoResumeRadio();
    initTimer();
    initChime();
    setText("location-label", "📍 " + getLocationById(appState.locationId).shortLabel);
    appState.newsOn = loadPref(NEWS_ON_KEY, "0") === "1";
    $("sw-news").className = "sw" + (appState.newsOn ? " on" : "");
    initFootball();
    initPager();
    layoutPage();
    if (onNewsPage()) { showNewsPage(false); }
    updateClockAndDate();
    loadCachedWeather();
    fetchWeather();
    fetchNews();

    autoGpsUpdate();
    setInterval(autoGpsUpdate, 60 * 60 * 1000);
    document.addEventListener("visibilitychange", function () {
        if (!document.hidden && new Date().getTime() - (appState.lastGpsAt || 0) > 60 * 60 * 1000) { autoGpsUpdate(); }
    }, false);
    window.addEventListener("resize", onResize, false);
    window.addEventListener("orientationchange", function () { setTimeout(onResize, 300); }, false);
    setInterval(mainTick, 1000);   /* ตัวจับเวลา 1 วินาทีตัวเดียว: นาฬิกา + ตั้งเวลาวิทยุ + ออดชั่วโมง */
    cfgApplied();
    initUpdates();
}
/* รวมงานรายวินาที: ครอบ try แยก ถ้าตัวหนึ่งพังตัวอื่นยังทำงานต่อ */
/* ---------- ตารางความสว่าง (แยกจากตารางวิทยุ) ----------
   10 ช่อง: เปิด/ปิด, เวลาเริ่ม–จบ, วันที่ใช้ได้, ความสว่าง 10–100%
   ช่องที่ทับกัน: ช่องที่เริ่มหลังสุดชนะ · ช่องที่ปิดไว้ข้าม · ไม่มีช่องไหนอยู่ = ใช้ค่าปรับด้วยมือ */
var BRIGHT_SCHED_KEY = KEY_PREFIX + "bright_sched";
var BRIGHT_SLOTS = 10;
var brightCfg = { slots: [] };
var brightAct = -2;   /* ช่องที่ใช้อยู่ตอนนี้ (-1 = ไม่มี) — ไม่บันทึก */
function clampPct(n) { return Math.max(10, Math.min(100, n)); }
function brightDefaultSlot() { return { en: false, from: "08:00", to: "22:00", pct: 100, days: "1111111" }; }
function brightLoad() {
    var c = null, i, s, o, n, out = [];
    try { c = JSON.parse(loadPref(BRIGHT_SCHED_KEY, "null")); } catch (e) { c = null; }
    for (i = 0; i < BRIGHT_SLOTS; i++) {
        s = brightDefaultSlot();
        o = c && c.slots ? c.slots[i] : null;
        if (o && typeof o === "object") {
            s.en = !!o.en;
            s.from = parseTime(o.from) || s.from;
            s.to = parseTime(o.to) || s.to;
            n = Math.round(Number(o.pct));
            if (!isNaN(n)) { s.pct = clampPct(n); }
            if (typeof o.days === "string" && /^[01]{7}$/.test(o.days)) { s.days = o.days; }
        }
        out.push(s);
    }
    brightCfg.slots = out;
}
function brightSave() { try { savePref(BRIGHT_SCHED_KEY, JSON.stringify(brightCfg)); } catch (e) {} }
/* ช่องที่ใช้อยู่ตอนนี้: ในช่วงและเปิดอยู่ ช่องที่เริ่มล่าสุดชนะ (-1 = ไม่มี) */
function brightActiveIndex(now) {
    var cur = now.getHours() * 60 + now.getMinutes(), best = -1, bestAge = 1e9, i, s, age;
    for (i = 0; i < BRIGHT_SLOTS; i++) {
        s = brightCfg.slots[i];
        if (!s.en || s.from === s.to || !inTimeRange(s.from, s.to, s.days, now)) { continue; }
        age = (cur - toMinutes(s.from) + 1440) % 1440;
        if (age < bestAge) { bestAge = age; best = i; }
    }
    return best;
}
/* เรียกทุกวินาที: เปลี่ยนค่าเฉพาะตอนถึงขอบช่วง (ค่ามือจึงถูกเขียนทับได้จนถึงตอนนั้น) */
function brightTick(force) {
    var a = brightActiveIndex(new Date());
    if (!force && a === brightAct) { return; }
    brightAct = a;
    applyDimmer(a >= 0 ? brightCfg.slots[a].pct : (appState.brightness || 100));
}
function brightChanged() {
    brightSave();
    brightTick(true);
    brightRender();
}
function brightToggle(i) { brightCfg.slots[i].en = !brightCfg.slots[i].en; brightChanged(); }
function brightDay(i, d) {
    var s = brightCfg.slots[i], a = s.days.split("");
    a[d] = a[d] === "1" ? "0" : "1";
    s.days = a.join("");
    brightChanged();
}
function brightTime(i, field, text) {
    var t = parseTime(text);
    if (!t) { brightRender(); return; }
    brightCfg.slots[i][field] = t;
    brightChanged();
}
function brightPct(i, text) {
    var n = parseInt(String(text).replace(/[^\d]/g, ""), 10);
    if (isNaN(n)) { brightRender(); return; }
    brightCfg.slots[i].pct = clampPct(n);
    brightChanged();
}
function brightRender() {
    var h = "", i, s, d, b, now = "";
    if (brightAct >= 0) { now = "ตอนนี้: ช่อง " + (brightAct + 1) + " · " + brightCfg.slots[brightAct].pct + "%"; }
    else { now = "ตอนนี้: ใช้ค่าปรับด้วยมือ " + (appState.brightness || 100) + "%"; }
    setText("bright-sched-now", now);
    for (i = 0; i < BRIGHT_SLOTS; i++) {
        s = brightCfg.slots[i];
        d = "";
        for (b = 0; b < 7; b++) {
            d += '<button type="button" class="btn' + (s.days.charAt(b) === "1" ? " btn-p" : "") + '" onclick="brightDay(' + i + ',' + b + ')">' + TIMER_DAY_NAMES[b] + "</button>";
        }
        h += '<div class="bs-row' + (brightAct === i ? " bs-now" : "") + '">' +
            '<button type="button" class="btn' + (s.en ? " btn-p" : "") + '" onclick="brightToggle(' + i + ')">' + (i + 1) + (s.en ? " เปิด" : " ปิด") + "</button>" +
            '<input type="text" inputmode="numeric" value="' + s.from + '" onchange="brightTime(' + i + ',\'from\',this.value)">' +
            "<span>–</span>" +
            '<input type="text" inputmode="numeric" value="' + s.to + '" onchange="brightTime(' + i + ',\'to\',this.value)">' +
            '<input type="text" inputmode="numeric" value="' + s.pct + '" onchange="brightPct(' + i + ',this.value)"><span class="vol-pct">%</span>' +
            '<span class="bs-days">' + d + "</span></div>";
    }
    setHtml("bright-sched-list", h);
}
function toggleBrightPanel() {
    var b = $("bright-sched-body"), btn = $("btn-bright-sched"), open;
    if (!b) { return; }
    open = b.style.display !== "block";
    b.style.display = open ? "block" : "none";
    if (btn) { btn.innerHTML = open ? "ตารางความสว่าง ▲" : "ตารางความสว่าง ▼"; }
    if (open) { brightRender(); }
}
function mainTick() {
    try { updateClockAndDate(); } catch (e1) {}
    try { brightTick(false); } catch (e5) {}
    try { timerTick(false); } catch (e2) {}
    try { radioWatchTick(); } catch (e4) {}
    try { chimeTick(); } catch (e3) {}
}
window.onload = initDashboard;

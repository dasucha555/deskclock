/* thai-feed.js — ผลบอลไทย (Highlightly, branch thai-football-data) แปลงให้มีรูปแบบเหมือนผล ESPN
   แล้วส่งเข้า fb.matches ของ football.js · ใช้การแสดงผล การ์ด และการแจ้งเตือนของหน้า ESPN เดิมทั้งหมด
   เฉพาะข้อมูลที่บอลไทยมี: ไม่มีรายชื่อตัวจริง ดาวซัลโว ราคาต่อรอง ไม่มีการเปลี่ยนตัว (ไม่มีคนออก)
   ES5 · ลำดับโหลด: ... football.js → thai-feed.js (ฟังก์ชันถูกเรียกจาก fbTick ตอนทำงาน)
   ตั้งค่าได้: ถ้า ESPN มีลีกไทยเมื่อไหร่ ให้ปิดกลุ่ม "thl" ใน FB_GROUPS (data.js) หรือปิดในเมนูกลุ่มของหน้า ESPN */

var TF_BASE = "https://raw.githubusercontent.com/dasucha555/deskclock/thai-football-data/";
var TF_GROUP = "thl";           /* กลุ่มใน FB_GROUPS ของบอลไทย (local: true = ไม่ดึงจาก ESPN) */
var TF_SLUG = "thai.hl";
var TF_LIVE_MS = 60000;         /* ดึงผลสดทุก 1 นาที (ไฟล์ของบอลไทยอัปเดตทุก 5 นาที) */
var TF_DAYS_MS = 300000;        /* ผลย้อนหลังดึงทุก 5 นาที */
var TF_DETAIL_MS = 60000;       /* เหตุการณ์คู่กำลังแข่งดึงซ้ำทุก 1 นาที · คู่จบแล้วดึงครั้งเดียว */
var TF_LIVE = { "First half": 1, "Second half": 1, "Extra time": 1, "Break time": 1, "Penalties": 1, "In progress": 1, "Half time": 1 };
var TF_TH = { "Postponed": "เลื่อน", "Cancelled": "ยกเลิก", "Awarded": "ให้ผล", "Finished after extra time": "จบแล้ว (ต่อเวลา)", "Finished after penalties": "จบแล้ว (จุดโทษ)", "Finished": "จบแล้ว" };
var TF = { next: 0, busy: false, colors: null, days: {}, daysAt: 0, det: {}, detAt: {} };
var TF_LOGOS = null;            /* logos/index.json: ลิงก์โลโก้เดิม → ไฟล์ที่เก็บไว้ใน GitHub */

/* ---------- ตัวช่วย ---------- */
function tfHex(c, d) { var h = String(c || "").replace("#", "").toLowerCase(); return /^[0-9a-f]{6}$/.test(h) ? h : d; }
function tfKey(name) { return "T:" + String(name || "").toLowerCase(); }
function tfAbbr(name) { return String(name || "?").replace(/[^A-Za-z0-9]/g, "").substr(0, 3).toUpperCase() || "?"; }
/* สีทีมจาก thai-team-colors.json: [สีหลัก, สีรอง] ชุดเหย้า / เยือน (เหมือน tsTeam ของหน้าบอลไทย) */
function tfColorOf(name, away) {
    var n = String(name || "").toLowerCase(), k, kl, best = null, list = TF.colors || {}, e = null, pick = away ? "w" : "h";
    for (k in list) {
        if (k.charAt(0) === "_") { continue; }
        kl = k.toLowerCase();
        if (kl === n) { e = list[k]; break; }
        if (!best && n && (kl.indexOf(n) !== -1 || n.indexOf(kl) !== -1)) { best = list[k]; }
    }
    e = e || best;
    return (e && e[pick]) || ["607d8b", "ffffff"];
}
/* สถานะของ Highlightly → state/status ของ ESPN */
function tfStatus(st) {
    if (st === "Not started") { return { state: "pre", status: "STATUS_SCHEDULED", note: "" }; }
    if (st === "Half time") { return { state: "in", status: "STATUS_HALFTIME", note: "พักครึ่ง" }; }
    if (TF_LIVE[st]) { return { state: "in", status: "STATUS_IN_PROGRESS", note: "" }; }
    if (st === "Finished" || st === "Finished after extra time" || st === "Finished after penalties") { return { state: "post", status: "STATUS_FULL_TIME", note: "" }; }
    return { state: "post", status: "STATUS_CANCELED", note: TF_TH[st] || st };
}
/* เหตุการณ์ของ Highlightly → รูปแบบ details ของ ESPN (เฉพาะประตู ใบเหลือง ใบแดง) */
function tfDetails(list, sideId, homeName, awayName) {
    var out = [], i, e, t, goal, red, yellow, id;
    for (i = 0; list && i < list.length; i++) {
        e = list[i];
        t = String(e.type || "").toLowerCase();
        goal = t.indexOf("goal") === 0 || t.indexOf("penalty scored") !== -1;
        red = t.indexOf("red") !== -1;
        yellow = !red && t.indexOf("yellow") !== -1;
        if (!goal && !red && !yellow) { continue; }
        id = e.team === awayName ? sideId.away : sideId.home;
        out.push({
            type: { text: e.type || "" }, clock: { displayValue: String(e.time || "") + "'" }, team: { id: id },
            scoringPlay: goal, yellowCard: yellow, redCard: red,
            ownGoal: goal && t.indexOf("own") !== -1, penaltyKick: goal && t.indexOf("penalty") !== -1,
            athletesInvolved: [{ displayName: e.player || "", id: "" }]
        });
    }
    return out;
}
function tfTeam(name, logo, pair) {
    return { id: tfKey(name), displayName: name || "?", shortDisplayName: name || "?", abbreviation: tfAbbr(name), color: pair[0], alternateColor: pair[1], logo: logo || "" };
}
/* แมตช์ของ Highlightly → รูปแบบ event ของ ESPN แล้วให้ fbParseMatch อ่านต่อ (ได้ทั้งการแสดงผลและการแจ้งเตือนเดิม) */
function tfEvent(m, det) {
    var st = tfStatus(m.status), sc = String(m.score || "").split(/\s*-\s*/), hp = tfColorOf(m.home, false), ap = tfColorOf(m.away, true), t = Date.parse(m.date), clock = m.clock != null && st.state === "in" ? m.clock + "'" : "";
    var home = { homeAway: "home", team: tfTeam(m.home, tfLogoUrl(m.home_logo), hp) }, away = { homeAway: "away", team: tfTeam(m.away, tfLogoUrl(m.away_logo), ap) };
    if (st.state !== "pre" && sc.length === 2) { home.score = String(parseInt(sc[0], 10) || 0); away.score = String(parseInt(sc[1], 10) || 0); }
    else { home.score = "0"; away.score = "0"; }
    return {
        tfSlug: /AFC|ASEAN/i.test(String(m.league || "")) ? "thai.asia" : TF_SLUG,
        id: "t" + m.id, date: isNaN(t) ? "" : new Date(t).toISOString(),
        status: { type: { state: st.state, name: st.status, shortDetail: st.note || clock || TF_TH[m.status] || "" }, displayClock: clock },
        competitions: [{ competitors: [home, away], details: tfDetails(det && det.events, { home: tfKey(m.home), away: tfKey(m.away) }, m.home, m.away) }]
    };
}

/* ---------- โหลด ---------- */
function tfGet(url, ok, fail) { xhrGet(url, 15000, function (d) { ok(d); }, function () { fail(); }); }
function tfMerge(list) {
    var seen = {}, i, m, old, id, live = {};
    for (i = 0; i < list.length; i++) {
        m = fbParseMatch(list[i], list[i].tfSlug || TF_SLUG);
        if (!m) { continue; }
        m.local = true;
        id = m.id;
        seen[id] = 1;
        old = fb.matches[id];
        fbMomentum(m, old);
        fbCompare(m, old);
        if (old) { m.gpBase = old.gpBase; if (!m.venue) { m.venue = old.venue; } if (!m.odds) { m.odds = old.odds; } }
        fbBase(m);
        fb.matches[id] = m;
    }
    for (id in fb.matches) { if (fb.matches[id].local && !seen[id]) { delete fb.matches[id]; } }
    tfTeams();
}
/* รายชื่อทีมไทยลีก 1 (จากคู่ที่มี) ใช้เลือกทีมโปรด */
function tfTeams() {
    var list = [], seen = {}, id, m, sides = ["home", "away"], k, t;
    for (id in fb.matches) {
        m = fb.matches[id];
        if (!m.local || m.slug !== TF_SLUG) { continue; }
        for (k = 0; k < 2; k++) {
            t = m[sides[k]];
            if (!seen[t.id]) { seen[t.id] = 1; list.push({ id: t.id, name: t.name, abbr: t.abbr, color: t.color, alt: t.alt, logo: t.logo }); }
        }
    }
    fb.teams[TF_SLUG] = { list: list, next: 0, tried: true, file: "" };
}
/* เรียกจาก fbTick: true = กำลังโหลด ให้ fbTick รอรอบหน้า */
function tfTick() {
    if (!fbCfg.groups[TF_GROUP] || appState.netOff || TF.busy || fbNow() < TF.next) { return false; }
    TF.busy = true;
    TF.next = fbNow() + TF_LIVE_MS;
    tfLoad();
    return true;
}
/* โลโก้: ถ้ามีในที่เก็บของ GitHub ใช้ไฟล์นั้น ไม่มีก็ใช้ลิงก์เดิม */
function tfLogoUrl(u) { var n = TF_LOGOS && u && TF_LOGOS[u]; return n ? TF_BASE + "logos/" + n : (u || ""); }
function tfLoadLogos(done) {
    tfGet("logos/index.json?t=" + Math.floor(fbNow() / 300000), function (d) { TF_LOGOS = d || {}; done(); }, function () { TF_LOGOS = TF_LOGOS || {}; done(); });
}
function tfLoad() {
    if (!TF_LOGOS) { tfLoadLogos(tfLoad); return; }
    if (!TF.colors) {
        tfGet("thai-team-colors.json", function (d) { TF.colors = d || {}; tfLoadMatches(); }, function () { TF.colors = {}; tfLoadMatches(); });
        return;
    }
    tfLoadMatches();
}
function tfLoadMatches() {
    var now = fbNow(), keys = [], k, d, p, pending = 1, live = [];
    function finish() {
        var src = [], seen = {}, i, key, list;
        for (i = 0; i < live.length; i++) { seen[live[i].id] = 1; src.push(live[i]); }
        for (key in TF.days) {
            if (!TF.days.hasOwnProperty(key)) { continue; }
            list = TF.days[key] || [];
            for (i = 0; i < list.length; i++) { if (!seen[list[i].id]) { seen[list[i].id] = 1; src.push(list[i]); } }
        }
        tfFetchDetails(src);
    }
    function step() { if (--pending === 0) { finish(); } }
    tfGet(TF_BASE + "live.json?t=" + now, function (d) { live = (d && d.matches) || []; step(); }, function () { step(); });
    if (now - TF.daysAt > TF_DAYS_MS) {
        p = function (n) { return (n < 10 ? "0" : "") + n; };
        for (k = 1; k <= 3; k++) {
            d = new Date(now + 7 * 3600000 - k * 86400000);
            keys.push(d.getUTCFullYear() + "-" + p(d.getUTCMonth() + 1) + "-" + p(d.getUTCDate()));
        }
        TF.daysAt = now;
        pending += keys.length;
        keys.forEach(function (key) {
            tfGet(TF_BASE + "days/" + key + ".json?t=" + now, function (x) { TF.days[key] = x || []; step(); }, function () { step(); });
        });
    }
}
/* เหตุการณ์ของคู่: กำลังแข่งดึงซ้ำตามรอบ · จบแล้วดึงครั้งเดียว · ยังไม่เริ่มไม่ดึง */
function tfFetchDetails(src) {
    var todo = [], i, m, id, need, final, now = fbNow();
    for (i = 0; i < src.length; i++) {
        m = src[i];
        id = String(m.id);
        if (m.status === "Not started") { continue; }
        final = /^Finished|^Postponed|^Cancelled|^Awarded/.test(m.status);
        if (TF.det[id] && TF.det[id].final) { continue; }
        if (!final && TF.detAt[id] && now - TF.detAt[id] < TF_DETAIL_MS) { continue; }
        todo.push(m);
    }
    need = todo.length;
    if (!need) { tfBuild(src); return; }
    todo.forEach(function (m) {
        var id = String(m.id), final = /^Finished|^Postponed|^Cancelled|^Awarded/.test(m.status);
        TF.detAt[id] = now;
        tfGet(TF_BASE + "detail/" + id + ".json?t=" + now, function (x) {
            if (x && x.events) { TF.det[id] = { events: x.events, final: final }; }
            if (--need === 0) { tfBuild(src); }
        }, function () { if (--need === 0) { tfBuild(src); } });
    });
}
/* ประกอบทุกคู่แล้วส่งเข้า ESPN เดิม */
function tfBuild(src) {
    var list = [], i, m, det;
    for (i = 0; i < src.length; i++) {
        m = src[i];
        det = TF.det[String(m.id)] || null;
        list.push(tfEvent(m, det));
    }
    tfMerge(list);
    TF.busy = false;
    fbSaveCache();
    fbRender();
}

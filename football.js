/* football.js — ผลบอลและการแจ้งเตือน (รายชื่อลีกอยู่ใน data.js ส่วนที่ 2) */
/* ===================== Added: football (ESPN public JSON, unofficial) ===================== */
/* Strict ES5, same as the rest of the page */
var FB_KEY = KEY_PREFIX + "fb", FB_CACHE_KEY = KEY_PREFIX + "fb_cache";
var FB_API = "https://site.api.espn.com/apis/site/v2/sports/soccer/";
var fbCfg = { on: false, groups: { eng: true, ger: false, ita: false, esp: false, fra: false, eur: true, tha: true, thc: true, tennis: true }, yellow: true, subs: true, sound: false, vol: 60, fav: {}, cols: 0 };
var fb = { matches: {}, src: {}, seen: {}, sum: {}, queue: [], current: null, busy: false, timer: null, filter: "all", open: {}, gen: 0,
    table: {}, teams: {}, detail: {}, favNext: {}, pick: {}, shown: "", minute: -1, view: "", viewNext: 0, extra: {}, scorers: {} };
var FB_SCORERS_KEY = KEY_PREFIX + "fb_scorers";
var FB_TABLE_KEY = KEY_PREFIX + "fb_table", FB_TEAMS_KEY = KEY_PREFIX + "fb_teams";
var FB_TABLE_API = "https://site.api.espn.com/apis/v2/sports/soccer/";
/* ลีกที่มีตารางคะแนน (ทีมชาติไม่มีอันดับ) */
var FB_RANKED = { "eng.1": 1, "ger.1": 1, "ita.1": 1, "esp.1": 1, "fra.1": 1 };

function fbNow() { return new Date().getTime(); }
/* old iOS cannot parse "2026-12-12T15:00Z" with new Date() */
function fbTime(iso) {
    var m = String(iso || "").match(/^(\d{4})-(\d\d)-(\d\d)T(\d\d):(\d\d)/);
    return m ? Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) : 0;
}
function fbHex(c, d) { return /^[0-9a-f]{6}$/i.test(c || "") ? "#" + c : d; }
function fbLight(c) { return (parseInt(c.substr(1, 2), 16) * 299 + parseInt(c.substr(3, 2), 16) * 587 + parseInt(c.substr(5, 2), 16) * 114) / 1000 > 150; }
function fbInk(c) { return fbLight(c) ? "#111111" : "#ffffff"; }
function fbTeam(c) {
    var t = c.team || {}, col = fbHex(t.color, "#607D8B"), alt = fbHex(t.alternateColor, "#ffffff");
    if (col.toLowerCase() === "#ffffff" && alt.toLowerCase() !== "#ffffff") { var x = col; col = alt; alt = x; }
    return { id: String(t.id), name: t.shortDisplayName || t.displayName || "?", full: t.displayName || "", abbr: t.abbreviation || "?",
             color: col, alt: alt, logo: t.logo || (t.logos && t.logos[0] && t.logos[0].href) || "", form: String(c.form || ""), score: parseInt(c.score, 10) || 0,
             pens: c.shootoutScore === undefined || c.shootoutScore === null ? null : parseInt(c.shootoutScore, 10) || 0, stats: fbStats(c.statistics) };
}
/* A logo is always shown: club colour + short name sits under the image in case it is missing */
var fbImgSeen = {};   /* รูปที่เคยโหลดสำเร็จแล้ว: วาดซ้ำแล้วแสดงทันที ไม่ซ่อนก่อน (กันโลโก้กะพริบเวลารายการถูกวาดใหม่) */
function fbImgLoaded(img) { fbImgSeen[img.getAttribute("src")] = 1; img.style.visibility = "visible"; }
function fbLogo(t) {
    var img = "";
    if (t.logo && !appState.netOff) {
        var small = t.logo.replace(/^https:\/\/a\.espncdn\.com(\/i\/.*)$/, "https://a.espncdn.com/combiner/i?img=$1&w=96&h=96");
        /* hidden until it has loaded, so the colour circle and short name stay readable */
        img = '<img alt="" ' + (fbImgSeen[small] ? "" : 'style="visibility:hidden" ') + 'onload="fbImgLoaded(this)" onerror="fbImgError(this)" src="' +
              escHtml(small) + '" data-full="' + escHtml(t.logo) + '">';
    }
    return '<span class="fb-logo" style="background:' + t.color + ";color:" + fbInk(t.color) + ';"><i>' + escHtml(t.abbr) + "</i>" + img + "</span>";
}
/* small ESPN copy -> full ESPN image -> club colour and short name */
function fbImgError(img) {
    var full = img.getAttribute("data-full");
    if (full && img.getAttribute("src") !== full) { img.removeAttribute("data-full"); img.src = full; }
    else if (img.parentNode) { img.parentNode.removeChild(img); }
}
/* รูปหน้านักเตะ: โหลดเมื่อมีการแสดงเท่านั้น ไม่มีรูปก็ซ่อน */
var fbNoPic = {};
function fbPid(p) { var a = p && (p.athlete || p); return a && a.id ? String(a.id).replace(/\D/g, "") : ""; }
function fbFace(pid) {
    if (!pid) { return ""; }
    if (fbNoPic[pid]) { return '<span class="fb-face none"></span>'; }
    var src = "https://a.espncdn.com/combiner/i?img=/i/headshots/soccer/players/full/" + pid + ".png&w=130&h=96";
    return '<span class="fb-face"><img alt="" ' + (fbImgSeen[src] ? "" : 'style="visibility:hidden" ') + 'onload="fbImgLoaded(this)" onerror="fbFaceError(this,\'' + pid + '\')" ' +
           'src="' + src.replace(/&/g, "&amp;") + '"></span>';
}
function fbFaceError(img, pid) {
    fbNoPic[pid] = 1;
    if (img.parentNode) { img.parentNode.className = "fb-face none"; }
}
/* โลโก้ของทีมจากรหัสหรือชื่อ (ตาราง ดาวซัลโว H2H) ไม่พบใช้วงกลมชื่อย่อ */
function fbTeamById(slug, id, name) {
    var list = (fb.teams[slug] && fb.teams[slug].list) || [], i, k, m;
    for (i = 0; i < list.length; i++) { if (list[i].id === id || (!id && list[i].name === name)) { return list[i]; } }
    for (k in fb.matches) {
        m = fb.matches[k];
        if (m.home.id === id || (!id && m.home.name === name)) { return m.home; }
        if (m.away.id === id || (!id && m.away.name === name)) { return m.away; }
    }
    return { color: "#607D8B", abbr: String(name || "?").substr(0, 3).toUpperCase(), logo: "" };
}
function fbLogoBy(slug, id, name) { return fbLogo(fbTeamById(slug, id, name)); }
function fbEventFrom(d) {
    var type = (d.type && d.type.text) || "", who = d.athletesInvolved && d.athletesInvolved[0], kind = "";
    if (d.redCard) { kind = "red"; } else if (d.yellowCard) { kind = "yellow"; } else if (d.scoringPlay) { kind = "goal"; }
    if (!kind || d.shootout) { return null; }
    return { kind: kind, team: String(d.team && d.team.id), min: (d.clock && d.clock.displayValue) || "", who: who ? who.displayName : "", pid: fbPid(who), num: fbJersey(who),
             note: d.ownGoal ? "เข้าประตูตัวเอง" : (d.penaltyKick && kind === "goal" ? "จุดโทษ" : "") };
}
/* distance between two "#rrggbb" colours (0 = same) */
function fbColorGap(a, b) {
    function v(c, i) { return parseInt(c.substr(i, 2), 16); }
    var rm = (v(a, 1) + v(b, 1)) / 2, r = v(a, 1) - v(b, 1), g = v(a, 3) - v(b, 3), bl = v(a, 5) - v(b, 5);
    return Math.sqrt((2 + rm / 256) * r * r + 4 * g * g + (2 + (255 - rm) / 256) * bl * bl);
}
/* if the away colour looks like the home colour, use the away team's second colour (or a spare one) */
function fbFixColors(m) {
    var home = m.home.color, list = [m.away.color, m.away.alt, "#263238", "#FDD835", "#1565C0"], i, old = m.away.color;
    for (i = 0; i < list.length; i++) {
        if (fbColorGap(home, list[i]) >= 150 && (i === 0 || fbColorGap("#ffffff", list[i]) >= 100)) { break; }
    }
    if (i > 0 && i < list.length) { m.away.color = list[i]; m.away.alt = old; }
    return m;
}
function fbParseMatch(ev, slug) {
    var c = ev.competitions && ev.competitions[0];
    if (!c || !c.competitors || c.competitors.length < 2) { return null; }
    var a = c.competitors[0], b = c.competitors[1], st = ev.status || c.status || {}, type = st.type || {};
    if (a.homeAway === "away") { var x = a; a = b; b = x; }
    var list = c.details || [], events = [], i, e;
    for (i = 0; i < list.length; i++) { e = fbEventFrom(list[i]); if (e) { events.push(e); } }
    return fbFixColors({ id: String(ev.id), slug: slug, time: fbTime(ev.date), state: type.state || "pre", status: type.name || "", clock: st.displayClock || "",
             note: type.shortDetail || "", home: fbTeam(a), away: fbTeam(b), events: events, venue: (c.venue && c.venue.fullName) || (ev.venue && ev.venue.fullName) || "", odds: fbOdds(c.odds), at: fbNow() });
}
function fbSide(m, teamId) { return m.away.id === teamId ? m.away : m.home; }
function fbHalfScore(m) {
    var i, e, h = 0, a = 0;
    for (i = 0; i < m.events.length; i++) {
        e = m.events[i];
        if (e.kind === "goal" && parseInt(e.min, 10) <= 45) { if (e.team === m.home.id) { h++; } else { a++; } }
    }
    return h + "-" + a;
}

/* ---------- alerts ---------- */
function fbPush(kind, m, ev) {
    if ((kind === "yellow" && !fbCfg.yellow) || (kind === "sub" && !fbCfg.subs)) { return; }
    var item = { kind: kind, m: m, ev: ev || null };
    if (kind === "goal" && m && m.id) { var ss = fb.sum[m.id] || (fb.sum[m.id] = { next: 0, seen: null }); ss.next = 0; }   /* ขอหน้าสรุปทันที เพื่อให้รู้คนจ่าย */
    if (kind === "goal") {   /* goals jump ahead of cards and substitutions */
        var i = 0;
        while (i < fb.queue.length && fb.queue[i].kind === "goal") { i++; }
        fb.queue.splice(i, 0, item);
    } else { fb.queue.push(item); }
    if (fb.queue.length > 15) { fb.queue.length = 15; }
}
function fbEventKey(e) { return e.kind + "|" + e.team + "|" + e.min + "|" + e.who; }
/* ⚠ แจ้งเตือนคู่กัน: thai-sport.js (ตรวจสถานะ/สกอร์ฝั่งเซิร์ฟเวอร์ใน alerts.json) ดีไซน์เดียวกัน (คิว เวลา การกระพริบ การแสดงผล)
   แก้ตรงนี้ต้องแก้ thai-sport.js (ตรวจสถานะ/สกอร์ฝั่งเซิร์ฟเวอร์ใน alerts.json) ด้วย และเลขเวอร์ชันต้องเพิ่มเหมือนกัน · ดูตารางใน README หัวข้อ "แจ้งเตือนคู่กัน" */
/* first sight of a match only records what already happened; later additions raise an alert */
function fbCompare(m, old) {
    var seen = fb.seen[m.id], fresh = !seen, i, k, count = {};
    if (fresh) { seen = fb.seen[m.id] = {}; }
    for (i = 0; i < m.events.length; i++) {
        k = fbEventKey(m.events[i]);
        count[k] = (count[k] || 0) + 1;
        k += "#" + count[k];
        if (!seen[k]) { seen[k] = 1; if (!fresh) { fbPush(m.events[i].kind, m, m.events[i]); } }
    }
    if (old && old.status !== m.status && fbNow() - old.at < 15 * 60000) {   /* not for stale cached data */
        if (old.state === "pre" && m.state === "in") { fbPush("kickoff", m); }
        else if (m.status === "STATUS_HALFTIME") { fbPush("half", m); }
        else if (m.state === "post" && old.state === "in") { fbPush("full", m); }
    }
}
/* one row of a table; "cells" read left to right for the home side and are mirrored for the away side */
function fbRow(cells, away) {
    if (away) { cells.reverse(); }
    return '<table class="fb-row' + (away ? " fb-away" : "") + '"><tr>' + cells.join("") + "</tr></table>";
}
function fbCell(cls, html) { return '<td class="' + cls + '">' + html + "</td>"; }
function fbScore(m) { return m.home.score + " - " + m.away.score; }
/* kickoff / half / full time / live: half home colour, half away colour, score in the middle */
function fbSplitHtml(m, mid) {
    function half(t, cls) { return '<td class="fb-half ' + cls + '" style="background:' + t.color + ';">' + fbLogoRank(m, t, cls === "r") + "</td>"; }
    return '<table class="fb-row fb-split"><tr>' + half(m.home, "l") + fbCell("fb-mid", mid) + half(m.away, "r") + "</tr></table>";
}
function fbSurname(n) { var i = n.indexOf(" "); return i < 0 ? n : n.substr(i + 1); }
function fbIsSplit(kind) { return kind === "kickoff" || kind === "half" || kind === "full"; }
/* ⚠ แจ้งเตือนคู่กัน: thai-sport.js tsBarHtml ดีไซน์เดียวกัน (คิว เวลา การกระพริบ การแสดงผล)
   แก้ตรงนี้ต้องแก้ thai-sport.js tsBarHtml ด้วย และเลขเวอร์ชันต้องเพิ่มเหมือนกัน · ดูตารางใน README หัวข้อ "แจ้งเตือนคู่กัน" */
function fbBarHtml(item) {
    if (item.ext) { return '<table class="fb-row fb-ext"><tr>' + fbCell("fb-ico", item.kind === "tgoal" ? "\u26BD" : (item.kind === "rain" ? "\u2614" : "\u25CF")) + fbCell("fb-who", "<div>" + escHtml(item.text) + "</div>") + "</tr></table>"; }   /* บอลไทย: ข้อความจาก alerts.json */
    var m = item.m, e = item.ev;
    if (item.kind === "set" || item.kind === "tfull") { return tnBarHtml(item); }
    if (fbIsSplit(item.kind)) {
        var mark = item.kind === "kickoff" ? "\u25B6" : (item.kind === "half" ? "\u23F8" : "\uD83C\uDFC1");
        return fbSplitHtml(m, '<span class="fb-ico">' + mark + '</span> <span class="fb-num">' + fbScore(m) + "</span>");
    }
    var side = fbSide(m, e.team), away = side === m.away;
    var icon = item.kind === "yellow" ? '<span class="fb-card y"></span>' : (item.kind === "red" ? '<span class="fb-card r"></span>' :
               (item.kind === "goal" ? "\u26BD" : (item.kind === "miss" ? "\u274C" : "\uD83D\uDD04")));
    if (item.kind === "yellow" || item.kind === "red" || item.kind === "sub") { icon = '<span class="fb-blink">' + icon + "</span>"; }   /* icon กระพริบ 8 วิ */
    var who = escHtml(e.who || side.name);
    if (item.kind === "sub" && e.off) {   /* two names on one line: surnames only, shirt number before each */
        var nIn = e.num || fbNumOf(m, e.who, e.pid), nOut = fbNumOf(m, e.off, "");
        who = '<span class="fb-in">\u25B2' + (nIn ? fbShirt(side.color, nIn) : "") + escHtml(fbSurname(e.who || side.name)) + '</span> <span class="fb-out">\u25BC' + (nOut ? fbShirt(side.color, nOut) : "") + escHtml(fbSurname(e.off)) + "</span>";
    }
    if (item.kind === "goal") { who = escHtml(fbSurname(e.who || side.name)); }   /* สองโลโก้แล้ว ใช้นามสกุลพอ */
    if (item.kind === "goal" && e.note) { who += " <small>(" + escHtml(e.note === "เข้าประตูตัวเอง" ? "เข้าตัวเอง" : e.note) + ")</small>"; }
    var assist = item.kind === "goal" ? fbAssistOf(m, e) : "";   /* คนจ่าย: อีกบรรทัดใต้ชื่อคนยิง */
    var num = e.num || fbNumOf(m, e.who, e.pid), akey = assist ? (fbAssistKey(m, e) || {}) : {};
    var cells = [fbCell("fb-min", escHtml(e.min)), fbCell("fb-lg", fbLogoRank(m, side, away)), fbCell("fb-ico", icon), fbCell("fb-pic", fbMark(m, side, e.who, e.pid, num)),
                 fbCell("fb-who", "<div>" + who + "</div>" + (assist ? '<div class="fb-ast"><svg viewBox="0 0 24 24">' + FB_ACTS.assist[2] + "</svg> " + fbMark(m, side, assist, akey.opid, "") + " " + escHtml(fbSurname(assist)) + "</div>" : ""))];
    if (!num && (!e.pid || fbNoPic[e.pid])) { cells.splice(3, 1); }
    if (item.kind === "goal") {   /* คู่แข่งอยู่อีกฝั่ง: เจ้าบ้านซ้ายเสมอ ทีมเยือนขวาเสมอ */
        cells.push(fbCell("fb-num", fbScore(m)), fbCell("fb-lg fb-opp", fbLogoRank(m, away ? m.home : m.away, !away)));
    }
    return fbRow(cells, away);
}
/* ⚠ แจ้งเตือนคู่กัน: thai-sport.js tsPaintBar ดีไซน์เดียวกัน (คิว เวลา การกระพริบ การแสดงผล)
   แก้ตรงนี้ต้องแก้ thai-sport.js tsPaintBar ด้วย และเลขเวอร์ชันต้องเพิ่มเหมือนกัน · ดูตารางใน README หัวข้อ "แจ้งเตือนคู่กัน" */
function fbPaint(item, flashOn) {
    var m = item.m, side = item.ev && m.home ? fbSide(m, item.ev.team) : null, goal = item.kind === "goal";
    var flash = fbColorGap(side ? side.color : "#000000", "#ffffff") < 100 ? "#111111" : "#ffffff";   /* white kits flash against black */
    var bg = goal ? (flashOn ? flash : side.color) : "";
    var els = [$("big-panel"), $("fc-big"), $("fb-page-alert"), $("fbd-alert")], i, s;
    for (i = 0; i < els.length; i++) {
        s = els[i].style;
        els[i].className = "fb-bar big-panel fb-one" + (goal ? " fb-goal" : " fb-plain") + (fbIsSplit(item.kind) ? " fb-full" : "");
        s.backgroundColor = bg;
        s.color = goal ? fbInk(bg) : "";
        /* stripe only on the side of the team concerned */
        s.borderLeftColor = side && side === m.home ? side.color : "transparent";
        s.borderRightColor = side && side === m.away ? side.color : "transparent";
    }
}
function fbHideAlert() {
    fb.current = null;
    $("fb-page-alert").style.display = "none";
    $("fbd-alert").style.display = "none";
    bigRender();
}
/* ⚠ แจ้งเตือนคู่กัน: sport.js sportAlertEngine (ผ่าน thai-sport.js TS_ENGINE) ดีไซน์เดียวกัน (คิว เวลา การกระพริบ การแสดงผล)
   แก้ตรงนี้ต้องแก้ sport.js sportAlertEngine (ผ่าน thai-sport.js TS_ENGINE) ด้วย และเลขเวอร์ชันต้องเพิ่มเหมือนกัน · ดูตารางใน README หัวข้อ "แจ้งเตือนคู่กัน" */
function fbAlertTick() {
    var now = fbNow(), c = fb.current;
    if (c) {
        var age = now - c.start;
        if (c.item.kind === "goal" && !c.steady) {
            c.flip = age < CFG.alertEventSec * 1000 && !c.flip;   /* team colour <-> white every half second */
            fbPaint(c.item, c.flip);
            if (age >= CFG.alertEventSec * 1000) { c.steady = true; }
        }
        if (c.item.kind === "goal" && !c.assist && fbAssistOf(c.item.m, c.item.ev)) {   /* คนจ่ายมาทีหลัง: เติมบรรทัดที่สอง */
            c.assist = true;
            var h2 = fbBarHtml(c.item);
            $("fb-page-alert").innerHTML = h2; $("fbd-alert").innerHTML = h2;
            appState.bigHtml = ""; bigRender();
        }
        if (age < (fbIsSplit(c.item.kind) ? CFG.alertSplitSec : CFG.alertEventSec) * 1000) { return; }
    }
    if (!fb.queue.length) { if (c) { fbHideAlert(); } return; }
    var item = fb.queue.shift(), html = fbBarHtml(item);
    fb.current = { item: item, start: now, steady: false, assist: item.kind === "goal" && !!fbAssistOf(item.m, item.ev) };
    $("fb-page-alert").innerHTML = html; $("fb-page-alert").style.display = "block";
    $("fbd-alert").innerHTML = html; $("fbd-alert").style.display = "block";
    bigRender();
    fbPaint(item, false);
    fbSound(item.kind, item.test);
}

/* ---------- loading ---------- */
function fbActiveSources() {
    var i, j, g, out = [];
    for (i = 0; i < FB_GROUPS.length; i++) {
        g = FB_GROUPS[i];
        if (!fbCfg.groups[g.id]) { continue; }
        var tops = g.clubs ? fbClubTops() : (g.top ? [g.top] : []);
        if (g.clubs && !tops.length) { continue; }   /* ไม่ได้เลือกประเทศไหนเลย */
        for (j = 0; j < g.slugs.length; j++) { out.push({ slug: g.slugs[j], only: g.only || "", tops: g.slugs[j] === g.top ? [] : tops }); }
    }
    return out;
}
/* บอลถ้วย: เอาเฉพาะคู่ที่มีทีมจากลีกสูงสุดอย่างน้อยหนึ่งฝั่ง */
function fbClubTops() {
    var i, out = [];
    for (i = 0; i < FB_GROUPS.length; i++) { if (FB_GROUPS[i].top && fbCfg.groups[FB_GROUPS[i].id]) { out.push(FB_GROUPS[i].top); } }
    return out;
}
function fbTopReady(tops) {
    var i;
    for (i = 0; i < tops.length; i++) { if (!fb.teams[tops[i]] || (!fb.teams[tops[i]].list.length && !fb.teams[tops[i]].tried)) { return false; } }
    return true;
}
function fbHasTopTeam(m, tops) {
    var i, list;
    for (i = 0; i < tops.length; i++) {
        list = fb.teams[tops[i]].list;   /* ลีกที่ดึงรายชื่อไม่ได้จะว่าง */
        if (fbRowOf(list, m.home.id) || fbRowOf(list, m.away.id)) { return true; }
    }
    return false;
}
/* CFG.footballLiveMin while a match is on or about to start, otherwise CFG.footballIdleHour (waking just before kick-off) */
function fbInterval(slug) {
    var id, m, now = fbNow(), wait = CFG.footballIdleHour * 3600000;
    for (id in fb.matches) {
        m = fb.matches[id];
        if (m.slug === slug && (m.state === "in" || (m.state === "pre" && m.time - now <= 2 * 60000 && now - m.time < 3 * 3600000))) { return CFG.footballLiveMin * 60000; }
        if (m.slug === slug && m.state === "pre" && m.time > now) { wait = Math.min(wait, Math.max(60000, m.time - now - 2 * 60000)); }
    }
    return wait;
}
/* ESPN scoreboard: no dates= gives only the latest matchday and a range (a-b) is refused (400), so ask one day at a time.
   live: today only · otherwise yesterday .. +3 days (UTC). The mirror file already has all those days merged. */
function fbDayStr(ms) { var d = new Date(ms); return d.getUTCFullYear() + padZero(d.getUTCMonth() + 1) + padZero(d.getUTCDate()); }
function fbDaysGet(slug, days, ok, fail) {
    var merged = { events: [] }, seen = {}, i = 0, got = 0;
    function next() {
        if (i >= days.length) { if (got) { ok(merged); } else { fail(); } return; }
        xhrGet(FB_API + slug + "/scoreboard?dates=" + days[i++], 20000, function (d) {
            var ev = (d && d.events) || [], k;
            got++;
            for (k = 0; k < ev.length; k++) { if (!seen[ev[k].id]) { seen[ev[k].id] = 1; merged.events.push(ev[k]); } }
            next();
        }, next);
    }
    next();
}
/* เพิ่มผลย้อนหลัง 3 วันจากไฟล์ hist/ (สะสมจากตัวดึงผลทุกรอบ) รวมกับไฟล์ของรอบนี้ ไม่มีไฟล์ hist ก็ใช้ไฟล์หลักอย่างเดียว */
function fbWithHist(path, data, ok, now) {
    xhrGet(SCORES_BASE + "hist/" + path + "?t=" + Math.floor(now / 300000), 15000, function (h) {
        var seen = {}, out = { events: [] }, k, i, list;
        function add(arr) { for (i = 0; i < arr.length; i++) { if (arr[i] && !seen[arr[i].id]) { seen[arr[i].id] = 1; out.events.push(arr[i]); } } }
        add((data && data.events) || []);
        if (h && h.days) { for (k in h.days) { list = h.days[k] || []; add(list); } }
        ok(out);
    }, function () { ok(data); });
}
function fbBoardGet(slug, live, ok, fail) {
    var now = fbNow(), days = live ? [fbDayStr(now)] : [fbDayStr(now), fbDayStr(now - 86400000), fbDayStr(now + 86400000), fbDayStr(now + 2 * 86400000), fbDayStr(now + 3 * 86400000)];
    function direct() { fbDaysGet(slug, days, ok, fail); }
    if (live) { direct(); return; }
    xhrGet(SCORES_BASE + "sb/" + slug + ".json?t=" + Math.floor(now / 300000), 15000, function (data) {
        if (data && data.mirroredAt && now - data.mirroredAt * 1000 < 45 * 60000) { fbWithHist("sb/" + slug + ".json", data, ok, now); } else { direct(); }
    }, direct);
}
function fbLoadBoard(source) {
    var gen = fb.gen, s = fb.src[source.slug] || (fb.src[source.slug] = { next: 0, text: "" });
    fb.busy = true;
    fbBoardGet(source.slug, fbInterval(source.slug) <= CFG.footballLiveMin * 60000, function (data) {
        fb.busy = false;
        if (gen !== fb.gen) { return; }
        var list = (data && data.events) || [], i, m, t, n = 0, old;
        try {
            for (i = 0; i < list.length; i++) {
                m = fbParseMatch(list[i], source.slug);
                if (!m) { continue; }
                t = source.only;
                if (t && m.home.full.indexOf(t) === -1 && m.away.full.indexOf(t) === -1) { continue; }
                if (source.tops.length && !fbHasTopTeam(m, source.tops)) { continue; }
                old = fb.matches[m.id];
                fbMomentum(m, old);
                fbCompare(m, old);
                if (old) { m.gpBase = old.gpBase; if (!m.venue) { m.venue = old.venue; } if (!m.odds) { m.odds = old.odds; } }
                fbBase(m);
                fb.matches[m.id] = m;
                n++;
            }
            s.text = n ? n + " คู่" : "ยังไม่มีคู่แข่ง";
        } catch (e) { s.text = "อ่านข้อมูลไม่ได้"; }
        s.next = fbNow() + fbInterval(source.slug);
        fbSaveCache(); fbRender();
    }, function () {
        fb.busy = false;
        s.text = "ดึงข้อมูลไม่ได้"; s.next = fbNow() + 2 * 60000;
        if (gen === fb.gen) { fbRender(); }
    });
}
/* Substitutions and missed penalties are only in the per-match summary: live matches, once a minute */
function fbLoadSummary(m) {
    var gen = fb.gen, s = fb.sum[m.id];
    fb.busy = true;
    xhrGet(FB_API + m.slug + "/summary?event=" + m.id, 20000, function (data, text) {
        fb.busy = false;
        if (gen !== fb.gen) { return; }
        if (s.raw === text) { return; }   /* ข้อความเดิมทุกตัวอักษร: ไม่ต้องอ่านและวาดใหม่ */
        s.raw = text;
        try { fbReadDetail(fb.matches[m.id] || m, data); fbReadSummary(fb.matches[m.id] || m, data, s); fbRender(); } catch (e) {}
    }, function () { fb.busy = false; });
}
function fbReadSummary(m, data, s) {
    var list = (data && data.keyEvents) || [], i, k, type, kind, p, ev, key, fresh = !s.seen;
    if (fresh) { s.seen = {}; }
    for (i = 0; i < list.length; i++) {
        k = list[i];
        type = ((k.type && (k.type.text || k.type.type)) || "").toLowerCase();
        kind = type.indexOf("substitution") !== -1 ? "sub" : (type.indexOf("penalty") !== -1 && /miss|saved/.test(type) ? "miss" : "");
        if (!kind || !k.team) { continue; }
        p = k.participants || k.athletesInvolved || [];
        ev = { kind: kind, team: String(k.team.id), min: (k.clock && k.clock.displayValue) || "", who: fbName(p[0]), pid: fbPid(p[0]), num: fbJersey(p[0]), off: kind === "sub" ? fbName(p[1]) : "", note: "" };
        key = String(k.id || fbEventKey(ev));
        if (s.seen[key]) { continue; }
        s.seen[key] = 1;
        if (!fresh) { fbPush(kind, m, ev); }
    }
}
function fbName(p) { if (!p) { return ""; } var a = p.athlete || p; return a.displayName || ""; }
function fbJersey(p) { var a = p && (p.athlete || p), n = a && (a.jersey || p.jersey); return n ? String(n).replace(/[^0-9]/g, "") : ""; }
/* เบอร์เสื้อ: จากรายชื่อนักเตะของคู่นั้น (หน้าสรุป ESPN) หาด้วยรหัสหรือชื่อ */
function fbNumOf(m, name, pid) {
    var ex = fb.extra[m.id], id, list, i;
    if (!ex || !ex.teams) { return ""; }
    for (id in ex.teams) {
        list = ex.teams[id].start.concat(ex.teams[id].bench);
        for (i = 0; i < list.length; i++) { if (list[i].num && ((pid && list[i].pid === pid) || (name && list[i].name === name))) { return list[i].num; } }
    }
    return "";
}
/* เสื้อสีทีมมีเบอร์ ถ้าไม่รู้เบอร์ใช้รูปหน้าแทน (ถ้ามี) */
function fbMark(m, side, name, pid, num) {
    var n = num || fbNumOf(m, name, pid);
    return n ? fbShirt(side.color, n) : fbFace(pid);
}
function fbTick() {
    if (!fbCfg.on || appState.netOff) { return; }
    fbAlertTick();
    bigRender();
    var minute = Math.floor(fbNow() / 60000);
    if (minute !== fb.minute) { fb.minute = minute; fbRender(); }   /* countdown */
    if (fb.busy) { return; }
    var now = fbNow(), list = fbActiveSources(), i, id, m, s;
    if (fbViewTick()) { return; }
    for (i = 0; i < list.length; i++) {
        if (!fbTopReady(list[i].tops)) { continue; }   /* รอรายชื่อทีมลีกสูงสุดก่อน */
        s = fb.src[list[i].slug];
        if (!s || now >= s.next) { fbLoadBoard(list[i]); return; }
    }
    if (fbExtraTick(list)) { return; }
    if (tnTick()) { return; }
    for (id in fb.matches) {
        m = fb.matches[id];
        if (m.state !== "in") { continue; }
        s = fb.sum[id] || (fb.sum[id] = { next: 0, seen: null });
        if (now >= s.next) { s.next = now + 60000; fbLoadSummary(m); return; }
    }
}

/* ---------- เทนนิส: เฉพาะนักกีฬาไทย (ATP + WTA) ---------- */
var TN_API = "https://site.api.espn.com/apis/site/v2/sports/tennis/", TN_TOURS = ["atp", "wta"];
function tnReset() { fb.tn = { m: {}, seen: {}, next: {}, failed: {} }; }
tnReset();
function tnPlayers(c) { return c.roster ? (c.roster.athletes || []) : (c.athlete ? [c.athlete] : []); }
function tnSide(c) {
    var list = tnPlayers(c), i, f, thai = false, sets = c.linescores || [], out = [];
    for (i = 0; i < list.length; i++) {
        f = list[i].flag || {};
        if (f.alt === "Thailand" || /\/tha\.png/i.test(f.href || "")) { thai = true; }
    }
    for (i = 0; i < sets.length; i++) { out.push({ games: Number(sets[i].value) || 0, won: sets[i].winner === true }); }
    return { name: (c.roster ? c.roster.shortDisplayName : c.athlete && c.athlete.shortName) || "?", thai: thai, winner: c.winner === true, sets: out };
}
function tnParse(comp, ev, tour) {
    var list = comp.competitors || [], type = (comp.status && comp.status.type) || {}, a, b;
    if (list.length < 2) { return null; }
    a = tnSide(list[0]); b = tnSide(list[1]);
    if (!a.thai && !b.thai) { return null; }
    if (b.thai && !a.thai) { var x = a; a = b; b = x; }   /* คนไทยอยู่บน */
    return { id: String(comp.id), slug: tour, time: fbTime(comp.date), state: type.state || "pre", event: ev.shortName || ev.name || "",
             round: (comp.round && comp.round.displayName) || "", type: (comp.type && comp.type.text) || "", sides: [a, b] };
}
/* สกอร์เซตที่ n โดยให้ฝั่ง s อยู่หน้า */
function tnSet(m, s, n) {
    var o = m.sides[1 - s].sets[n];
    return m.sides[s].sets[n].games + "-" + (o ? o.games : 0);
}
function tnSetWinner(m, n) {
    var s;
    for (s = 0; s < 2; s++) { if (m.sides[s].sets[n] && m.sides[s].sets[n].won) { return s; } }
    return -1;
}
/* พบครั้งแรกแค่จำไว้ หลังจากนั้นแจ้งเมื่อจบเซตและจบแมตช์ */
function tnCompare(m, old) {
    var seen = fb.tn.seen[m.id], fresh = !seen, n, s;
    if (fresh) { seen = fb.tn.seen[m.id] = {}; }
    var ended = old && old.state !== "post" && m.state === "post";
    for (n = 0; n < m.sides[0].sets.length; n++) {
        s = tnSetWinner(m, n);
        if (s < 0 || seen[n]) { continue; }
        seen[n] = 1;
        if (!fresh && !ended) { fbPush("set", m, { set: n, side: s }); }
    }
    if (ended) { fbPush("tfull", m, { side: m.sides[1].winner ? 1 : 0 }); }
}
function tnRead(data, tour) {
    var events = (data && data.events) || [], i, j, k, groups, comps, m, now = fbNow(), found = {}, id;
    for (i = 0; i < events.length; i++) {
        groups = events[i].groupings || [];
        for (j = 0; j < groups.length; j++) {
            comps = groups[j].competitions || [];
            for (k = 0; k < comps.length; k++) {
                m = tnParse(comps[k], events[i], tour);
                if (!m) { continue; }
                /* ข้อมูลมาทั้งสายการแข่ง: เก็บที่กำลังแข่ง, จะแข่งใน 7 วัน, จบไม่เกิน 2 วัน */
                if (m.state !== "in" && (m.state === "pre" ? (m.time - now > 7 * 86400000 || now - m.time > 86400000) : now - m.time > 3 * 86400000)) { continue; }
                tnCompare(m, fb.tn.m[m.id]);
                fb.tn.m[m.id] = m; found[m.id] = 1;
            }
        }
    }
    for (id in fb.tn.m) { if (fb.tn.m[id].slug === tour && !found[id]) { delete fb.tn.m[id]; } }
}
/* กำลังแข่งหรือถึงเวลาแข่ง: ทุก CFG.sportLiveMin นาที · ไม่มี: ทุก 2 ชม. แต่ตื่นตามเวลาเริ่ม */
function tnInterval(tour) {
    var id, m, now = fbNow(), wait = 2 * 3600000;
    for (id in fb.tn.m) {
        m = fb.tn.m[id];
        if (m.slug !== tour || m.state === "post") { continue; }
        if (m.state === "in" || m.time <= now) { return CFG.sportLiveMin * 60000; }
        wait = Math.min(wait, Math.max(60000, m.time - now));
    }
    return wait;
}
function tnTick() {
    var i, tour;
    if (!fbCfg.groups.tennis) { return false; }
    for (i = 0; i < TN_TOURS.length; i++) {
        tour = TN_TOURS[i];
        if (fbNow() >= (fb.tn.next[tour] || 0)) { tnLoad(tour); return true; }
    }
    return false;
}
function tnLoad(tour) {
    fb.tn.next[tour] = fbNow() + 5 * 60000;
    fbGet(TN_API + tour + "/scoreboard", function (data) {
        fb.tn.failed[tour] = false;
        tnRead(data, tour);
        fb.tn.next[tour] = fbNow() + tnInterval(tour);
    }, function () { fb.tn.failed[tour] = true; fbRender(); }, "tn/" + tour + ".json", tnInterval(tour) <= CFG.sportLiveMin * 60000);
}
function tnBarHtml(item) {
    var m = item.m, e = item.ev, s = e.side, i, score = [], end = item.kind === "tfull";
    if (end) { for (i = 0; i < m.sides[s].sets.length; i++) { score.push(tnSet(m, s, i)); } }
    else { score.push(tnSet(m, s, e.set)); }
    return fbRow([fbCell("fb-ico", end ? "\uD83C\uDFC1" : "\uD83C\uDFBE"),
                  fbCell("fb-who", "<div>" + (m.sides[s].thai ? "\uD83C\uDDF9\uD83C\uDDED " : "") + escHtml(fbSurname(m.sides[s].name)) + " " + (end ? "ชนะ" : "ได้เซต " + (e.set + 1)) + "</div>"),
                  fbCell("fb-num", score.join(" "))], false);
}
function tnCardHtml(m) {
    var s, i, rows = "", side, status = m.state === "pre" ? fbWhen(m.time) + fbCountdown(m.time) : (m.state === "in" ? "● กำลังแข่ง" : "จบแล้ว");
    for (s = 0; s < 2; s++) {
        side = m.sides[s];
        rows += '<tr><td class="l">' + (side.thai ? "\uD83C\uDDF9\uD83C\uDDED " : "") + (side.winner ? "<b>" + escHtml(side.name) + " \u2713</b>" : escHtml(side.name)) + '</td><td class="r">';
        for (i = 0; i < side.sets.length; i++) { rows += " &nbsp;" + (side.sets[i].won ? "<b>" + side.sets[i].games + "</b>" : side.sets[i].games); }
        rows += "</td></tr>";
    }
    return '<div class="card fb-match" style="border-left-color:#2D2A4A !important;border-right-color:#2D2A4A !important;"><table class="fb-pair">' + rows + "</table>" +
           '<div class="fb-sub mu">' + escHtml([status, m.event, m.type, m.round].join(" · ")) + "</div></div>";
}
function tnListHtml() {
    var id, list = [], i, html = "";
    if (!fbCfg.groups.tennis) { return ""; }
    for (id in fb.tn.m) { if (fb.filter === "all" || fb.filter === fb.tn.m[id].state) { list.push(fb.tn.m[id]); } }
    if (!list.length) { return ""; }
    var order = { "in": 0, pre: 1, post: 2 };
    list.sort(function (a, b) { return (order[a.state] - order[b.state]) || (a.state === "post" ? b.time - a.time : a.time - b.time); });
    for (i = 0; i < list.length; i++) { html += tnCardHtml(list[i]); }
    return '<div class="fb-head">\uD83C\uDFBE เทนนิส · นักกีฬาไทย</div>' + html;
}
function fbToggleTennis() {
    var q = [], i;
    fbCfg.groups.tennis = !fbCfg.groups.tennis; fbSave();
    for (i = 0; i < fb.queue.length; i++) { if (fb.queue[i].kind !== "set" && fb.queue[i].kind !== "tfull") { q.push(fb.queue[i]); } }
    fb.queue = q;
    tnReset(); fbRender();
}

/* ---------- cache: keeps results for 3 days ---------- */
function fbSaveCache() {
    var id, m, now = fbNow();
    for (id in fb.matches) {
        m = fb.matches[id];
        if ((m.state === "post" && now - m.time > 72 * 3600000) || (m.state !== "post" && now - m.at > 24 * 3600000) ||
            (m.state === "in" && now - m.at > 3 * 3600000)) { delete fb.matches[id]; delete fb.seen[id]; delete fb.sum[id]; delete fb.extra[id]; }
    }
    savePref(FB_CACHE_KEY, JSON.stringify(fb.matches));
}

/* ---------- score page ---------- */
function fbGroupOf(slug) {
    var i, j;
    for (i = 0; i < FB_GROUPS.length; i++) {
        for (j = 0; j < FB_GROUPS[i].slugs.length; j++) { if (FB_GROUPS[i].slugs[j] === slug) { return FB_GROUPS[i]; } }
    }
    return null;
}
function fbCompName(slug) {
    var g = fbGroupOf(slug);
    return FB_CUP_NAMES[slug] || (g ? g.name.split(" (")[0] : "");
}
/* สกอร์ดวลจุดโทษ (บอลถ้วย) */
function fbPens(m) { return m.home.pens === null || m.away.pens === null || m.home.pens === undefined || m.away.pens === undefined ? "" : " · จุดโทษ " + m.home.pens + "-" + m.away.pens; }
function fbWhen(t) {
    var d = new Date(t), today = dateKey(new Date()), k = dateKey(d);
    var day = k === today ? "วันนี้" : (k === dateKey(dateAdd(new Date(), 1)) ? "พรุ่งนี้" : d.getDate() + " " + THAI_MONTHS_SHORT[d.getMonth()]);
    return day + " " + padZero(d.getHours()) + ":" + padZero(d.getMinutes());
}
function fbLineHtml(m, stk) {
    if (stk) {   /* หลายคอลัมน์: โลโก้อยู่บน ชื่อทีมอยู่ใต้โลโก้ (ช่องแคบ ชื่อเต็มไม่พอ) */
        return '<table class="fb-line fb-stk"><tr><td class="fb-sh">' + fbLogoRank(m, m.home, false) + '<div class="fb-nm">' + escHtml(m.home.name) + '</div></td><td class="fb-s">' +
               (m.state === "pre" ? "vs" : m.home.score + " - " + m.away.score) + '</td><td class="fb-sa">' + fbLogoRank(m, m.away, true) + '<div class="fb-nm">' + escHtml(m.away.name) + "</div></td></tr></table>";
    }
    return '<table class="fb-line"><tr><td class="fb-h">' + escHtml(m.home.name) + '</td><td class="fb-lr h">' + fbLogoRank(m, m.home, false) + '</td><td class="fb-s">' +
           (m.state === "pre" ? "vs" : m.home.score + " - " + m.away.score) + '</td><td class="fb-lr">' + fbLogoRank(m, m.away, true) + '</td><td class="fb-a">' + escHtml(m.away.name) + "</td></tr></table>";
}
function fbMatchHtml(m) {
    var pre = m.state === "pre", live = m.state === "in", ev = "", id = m.id.replace(/\D/g, "");
    var status = pre ? fbWhen(m.time) + fbCountdown(m.time) : (live ? (m.status === "STATUS_HALFTIME" ? "พักครึ่ง" : "● " + m.clock) : (m.status === "STATUS_FULL_TIME" ? "จบแล้ว · ครึ่งแรก " + fbHalfScore(m) : m.note));
    if (!pre && fb.open[m.id] !== false) { ev = fbEventsHtml(m); }   /* ทั้งกำลังแข่งและจบแล้ว: แสดงค้างไว้ จนกว่าจะกดซ่อน */
    if (live || (m.state === "post" && fb.open[m.id] !== false && m.mom && m.mom.length)) { ev = fbMomentumHtml(m) + ev; }
    var sub = escHtml(status + fbPens(m)) + " · " + escHtml(fbCompName(m.slug)) +
              (m.state !== "post" && m.venue ? " · \uD83C\uDFDF " + escHtml(m.venue) : "");
    var open = "fbOpenDetail('" + id + "', event)";
    return '<div class="card fb-match" style="border-left-color:' + m.home.color + " !important;border-right-color:" + m.away.color + ' !important;" onclick="' +
           (pre ? open : "fbToggleMatch('" + id + "')") + '">' + fbLineHtml(m, fb.cols > 1) +
           '<div class="fb-sub mu">' + sub + "</div>" + fbStatsHtml(m) + ev + '<div class="fb-more-btn" onclick="' + open + '">รายละเอียด \u203A</div></div>';
}
/* ลำดับ: กำลังแข่ง (ทีมโปรดก่อน) > นัดถัดไปของทีมโปรด > โปรแกรมถัดไป > ผลการแข่งขัน */
function fbRender() {
    fb.liveCache = {};
    try { fbRenderAll(); } finally { fb.liveCache = null; }
}
function fbRenderAll() {
    var all = [], id, m, g, i, j, html = "", tabs = "", cols = fb.cols = fbCols();
    for (id in fb.matches) { m = fb.matches[id]; g = fbGroupOf(m.slug); if (g && fbCfg.groups[g.id]) { all.push(m); } }
    var T = [["all", "ทั้งหมด"], ["in", "สด"], ["pre", "โปรแกรม"], ["post", "ผล"], ["tv", "\uD83D\uDCFA ถ่ายทอดสด"]];
    for (i = 0; i < T.length; i++) { tabs += '<button type="button" class="btn' + (fb.filter === T[i][0] ? " btn-p" : "") + '" onclick="fbSetFilter(\'' + T[i][0] + '\')">' + T[i][1] + "</button>"; }
    tabs += '<span class="fb-colbtns">คอลัมน์ ';
    for (i = 1; i <= 3; i++) { tabs += '<button type="button" class="btn' + (cols === i ? " btn-p" : "") + '" onclick="fbSetCols(' + i + ')">' + i + "</button>"; }
    tabs += "</span>";
    all.sort(function (a, b) { return a.time - b.time; });
    var favNext = {}, used = {};   /* first coming match of each favourite team */
    for (i = 0; i < all.length; i++) {
        m = all[i];
        if (m.state !== "pre") { continue; }
        var h = fbFavKey(m.home), a = fbFavKey(m.away);
        if ((h && !used[h]) || (a && !used[a])) { favNext[m.id] = 1; if (h) { used[h] = 1; } if (a) { used[a] = 1; } }
    }
    function isFav(x) { return fbFavKey(x.home) || fbFavKey(x.away) ? 1 : 0; }
    var S = [["in", "กำลังแข่ง", "in"], ["fav", "\u2B50 ทีมโปรด · นัดถัดไป", "pre"], ["pre", "โปรแกรมถัดไป", "pre"], ["post", "ผลการแข่งขัน", "post"]];
    for (i = 0; i < S.length; i++) {
        if (fb.filter !== "all" && fb.filter !== S[i][2]) { continue; }
        var rows = [];
        for (j = 0; j < all.length; j++) {
            m = all[j];
            if (m.state === S[i][2] && !(S[i][0] === "fav" && !favNext[m.id]) && !(S[i][0] === "pre" && favNext[m.id])) { rows.push(m); }
        }
        if (!rows.length) { continue; }
        if (S[i][0] === "post") { rows.reverse(); }
        if (S[i][0] === "in") { rows.sort(function (x, y) { return (isFav(y) - isFav(x)) || (x.time - y.time); }); }
        html += '<div class="fb-head">' + S[i][1] + "</div>";
        var cards = [];
        for (j = 0; j < rows.length; j++) { cards.push(fbMatchHtml(rows[j])); }
        html += fbGridHtml(cards, cols);
    }
    var tennis = tnListHtml();
    if (!html && !tennis) { html = '<div class="card fb-match mu" style="border-left-color:#9aa0a6 !important;border-right-color:#9aa0a6 !important;">ยังไม่มีข้อมูลในหมวดนี้</div>'; }
    else if (html) { html += '<div class="fb-legend mu">เลขหลังโลโก้ = อันดับสด (กดดูตาราง) · <b class="z1">แชมเปียนส์ลีก</b> <b class="z2">ยูโรปา/คอนเฟอเรนซ์</b> <b class="z0">ไม่มีผล</b> <b class="z3">ตกชั้น</b> · \u25B2\u25BC เปลี่ยนจากผลที่กำลังแข่ง</div>'; }
    html = tennis + html;
    if (fb.tabsHtml !== tabs) { fb.tabsHtml = tabs; setHtml("fb-tabs", tabs); }
    if (fb.filter === "tv") { fbRenderTv(); return; }   /* ตารางถ่ายทอดสด: ใช้ข้อมูลเดียวกับหน้าข่าว */
    $("fb-list").className = "fb-c" + cols;
    if (fb.listHtml !== html) { fb.listHtml = html; setHtml("fb-list", html); }   /* avoid reloading logos */
    fbRenderSettings();
    if (fb.shown) { fbPaintTable(); }
    if (fb.view) { fbPaintDetail(); }
}
function fbSetFilter(f) { fb.filter = f; fbRender(); }
function fbRenderTv() {
    fb.listHtml = "";
    $("fb-list").className = "fb-c1";
    setHtml("fb-list", '<div class="card fb-match mu">กำลังโหลดตารางถ่ายทอดสด...</div>');
    loadNewsTv(false, function (list) {
        if (fb.filter !== "tv") { return; }
        var html = tvLinksHtml(), i;
        for (i = 0; list && i < list.length && i < 80; i++) { html += newsItemHtml(list[i], ""); }
        setHtml("fb-list", html || '<div class="card fb-match mu">ยังไม่มีตารางถ่ายทอดสดวันนี้</div>');
    });
}
/* จำนวนคอลัมน์ของรายการ: เลือกเอง 1-3 · ยังไม่เลือก = จอกว้างแนวนอน 2 คอลัมน์ นอกนั้น 1 */
function fbCols() { return fbCfg.cols >= 1 && fbCfg.cols <= 3 ? fbCfg.cols : (!appState.narrow && window.innerWidth >= 900 ? 2 : 1); }
function fbSetCols(n) { fbCfg.cols = n; fbSave(); fb.listHtml = ""; fbRender(); }
/* ตารางไม่มีเส้น: เรียงซ้ายไปขวาตามลำดับเวลา เติมช่องว่างท้ายแถวให้ครบ */
function fbGridHtml(items, cols) {
    if (cols < 2) { return items.join(""); }
    var html = '<table class="fb-grid"><tr>', i, w = Math.floor(100 / cols) + "%";
    for (i = 0; i < items.length; i++) {
        if (i && i % cols === 0) { html += "</tr><tr>"; }
        html += '<td style="width:' + w + ';">' + items[i] + "</td>";
    }
    while (i % cols) { html += '<td style="width:' + w + ';"></td>'; i++; }
    return html + "</tr></table>";
}
function fbToggleMatch(id) {
    var m = fb.matches[id];
    if (!m) { return; }
    fb.open[id] = fb.open[id] === false;   /* กดสลับ แสดง/ซ่อน (ค่าเริ่มต้น = แสดง) */
    fbRender();
}

/* ---------- ตารางคะแนน และอันดับสด ---------- */
function fbStat(list, name) {
    var i;
    for (i = 0; list && i < list.length; i++) { if (list[i].name === name) { return Number(list[i].value) || 0; } }
    return 0;
}
function fbZone(note) {
    var d = String((note && note.description) || "").toLowerCase();
    if (d.indexOf("champions") !== -1) { return "z1"; }
    if (d.indexOf("europa") !== -1 || d.indexOf("conference") !== -1) { return "z2"; }
    if (d.indexOf("relegat") !== -1) { return "z3"; }
    return "";
}
function fbReadTable(data) {
    var node = data && data.children && data.children[0] ? data.children[0] : data;
    var list = (node && node.standings && node.standings.entries) || [], out = [], i, x, t;
    for (i = 0; i < list.length; i++) {
        x = list[i].stats; t = list[i].team || {};
        out.push({ id: String(t.id), name: t.shortDisplayName || t.displayName || "?", rank: fbStat(x, "rank") || i + 1, pts: fbStat(x, "points"),
                   gp: fbStat(x, "gamesPlayed"), w: fbStat(x, "wins"), d: fbStat(x, "ties"), l: fbStat(x, "losses"),
                   gf: fbStat(x, "pointsFor"), ga: fbStat(x, "pointsAgainst"), zone: fbZone(list[i].note) });
    }
    out.sort(function (a, b) { return a.rank - b.rank; });
    return out;
}
function fbRowOf(rows, id) {
    var i;
    for (i = 0; rows && i < rows.length; i++) { if (rows[i].id === id) { return rows[i]; } }
    return null;
}
/* จำจำนวนนัดของทั้งสองทีมไว้ก่อนเตะ เพื่อไม่ให้นับผลซ้ำเมื่อตารางอัปเดตแล้ว */
function fbBase(m) {
    var t = fb.table[m.slug], h, a;
    if (!t || (m.state !== "pre" && !(m.state === "in" && !m.gpBase))) { return; }
    h = fbRowOf(t.rows, m.home.id); a = fbRowOf(t.rows, m.away.id);
    if (h && a && m.state === "pre") { m.gpBase = [h.gp, a.gp]; }
}
/* ตารางสด = ตารางจากแหล่งข้อมูล + ผลคู่ที่กำลังแข่ง (และคู่ที่จบแล้วแต่ตารางยังไม่นับ) */
function fbLiveTable(slug) {
    var t = fb.table[slug], rows = [], i, k, id, m, r, changed = false;
    if (!t || !t.rows.length) { return rows; }
    for (i = 0; i < t.rows.length; i++) {
        r = {};
        for (k in t.rows[i]) { r[k] = t.rows[i][k]; }
        r.live = false; rows.push(r);
    }
    function add(team, base, own, other, live) {
        var row = fbRowOf(rows, team.id), src = fbRowOf(t.rows, team.id);
        if (!row || (base === null ? !live : src.gp !== base)) { return; }
        row.gp++; row.gf += own; row.ga += other; row.live = live; changed = true;
        if (own > other) { row.w++; row.pts += 3; } else if (own === other) { row.d++; row.pts++; } else { row.l++; }
    }
    for (id in fb.matches) {
        m = fb.matches[id];
        if (m.slug !== slug || (m.state !== "in" && !(m.state === "post" && m.status === "STATUS_FULL_TIME"))) { continue; }
        add(m.home, m.gpBase ? m.gpBase[0] : null, m.home.score, m.away.score, m.state === "in");
        add(m.away, m.gpBase ? m.gpBase[1] : null, m.away.score, m.home.score, m.state === "in");
    }
    if (changed) { rows.sort(function (a, b) { return (b.pts - a.pts) || ((b.gf - b.ga) - (a.gf - a.ga)) || (b.gf - a.gf) || (a.rank - b.rank); }); }
    for (i = 0; i < rows.length; i++) {
        rows[i].now = changed ? i + 1 : rows[i].rank;
        rows[i].move = rows[i].rank - rows[i].now;
        rows[i].zone = t.rows[i].zone;   /* โซนผูกกับอันดับ ไม่ใช่กับทีม */
    }
    return rows;
}
function fbArrow(move) { return move > 0 ? '<small class="up">▲</small>' : (move < 0 ? '<small class="dn">▼</small>' : ""); }
/* ระหว่างวาดหน้า fbRender คิดตารางสดครั้งเดียวต่อลีก (นอกช่วงนั้นคิดใหม่ทุกครั้งเหมือนเดิม) */
function fbRankRows(slug) {
    if (!fb.liveCache) { return fbLiveTable(slug); }
    return fb.liveCache[slug] || (fb.liveCache[slug] = fbLiveTable(slug));
}
function fbRankTag(m, team) {
    var r = fbRowOf(fbRankRows(m.slug), team.id);
    if (team.testRank) { return '<b class="fb-rank">' + team.testRank + "</b>"; }
    if (!r) { return ""; }
    return '<b class="fb-rank ' + (r.zone || "z0") + '" onclick="fbShowTable(\'' + escHtml(m.slug) + '\', event)">' + r.now + fbArrow(r.move) + "</b>";
}
/* เจ้าบ้าน: โลโก้แล้วเลข · ทีมเยือน: เลขแล้วโลโก้ */
function fbLogoRank(m, team, away) { return away ? fbRankTag(m, team) + fbLogo(team) : fbLogo(team) + fbRankTag(m, team); }
function fbShowTable(slug, e) {
    if (e && e.stopPropagation) { e.stopPropagation(); }
    fb.shown = slug;
    fbPaintTable();
}
function fbCloseTable() {
    var el = $("fb-table");
    fb.shown = "";
    if (el) { el.style.display = "none"; }
}
function fbPaintTable() {
    var el = $("fb-table"), rows = fbLiveTable(fb.shown), i, r, html, g = fbGroupOf(fb.shown);
    if (!el) { el = document.createElement("div"); el.id = "fb-table"; el.className = "card"; document.body.appendChild(el); }
    html = '<div class="fb-table-head"><button type="button" class="btn" onclick="fbCloseTable()">ปิด</button><b>ตารางคะแนนสด · ' + escHtml(g ? g.name : "") +
           "</b></div><table><tr><th>#</th><th class=\"l\">ทีม</th><th>แข่ง</th><th>ได้-เสีย</th><th>แต้ม</th></tr>";
    for (i = 0; i < rows.length; i++) {
        r = rows[i];
        html += "<tr" + (fbCfg.fav[r.id] ? ' class="fav"' : "") + '><td class="' + (r.zone || "z0") + '">' + r.now + fbArrow(r.move) + '</td><td class="l">' + fbLogoBy(fb.shown, r.id, r.name) + " " + escHtml(r.name) +
                (r.live ? " ●" : "") + "</td><td>" + r.gp + "</td><td>" + (r.gf - r.ga > 0 ? "+" : "") + (r.gf - r.ga) + "</td><td><b>" + r.pts + "</b></td></tr>";
    }
    html += "</table>";
    el.style.display = "block";
    if (el.fbHtml !== html) { el.fbHtml = html; el.innerHTML = html; }
}

/* ---------- ทีมโปรด ---------- */
function fbFavKey(team) {
    if (fbCfg.fav[team.id]) { return team.id; }
    return fbCfg.fav.tha && fbCfg.groups.tha && /^Thailand/.test(team.full) ? "tha" : "";
}
function fbFavSummary() {
    var id, names = [], g, html;
    for (id in fbCfg.fav) {
        g = fbCfg.fav[id];
        var list = fb.teams[g.slug], gone = list && list.list.length && !fbRowOf(list.list, id);
        names.push('<span class="fb-chip" onclick="fbToggleFav(\'' + id.replace(/\W/g, "") + '\')">' + (id === "tha" ? "" : fbLogoBy(g.slug, id, g.name) + " ") + escHtml(g.name) + (gone ? " (ไม่อยู่ในลีกนี้แล้ว)" : "") + " ✕</span>");
    }
    html = names.length ? names.join(" ") : "ยังไม่ได้เลือก";
    return '<div class="fb-favs"><b>⭐ ทีมโปรด:</b> ' + html + "</div>";
}
function fbPickHtml(g) {
    var slug = g.slugs[0], html, list, i, t;
    if (!fbCfg.groups[g.id]) { return ""; }
    if (g.id === "tha") { return '<div class="fb-teams">' + fbOption(!!fbCfg.fav.tha, "fbToggleFav('tha')", "⭐ ให้ทีมชาติไทยเป็นทีมโปรด") + "</div>"; }
    if (!FB_RANKED[slug]) { return ""; }
    html = '<div class="fb-more-btn" onclick="fbTogglePick(\'' + g.id + '\')">' + (fb.pick[g.id] ? "▲ ซ่อนรายชื่อทีม" : "▼ ⭐ เลือกทีมโปรด") + "</div>";
    if (!fb.pick[g.id]) { return html; }
    list = (fb.teams[slug] && fb.teams[slug].list) || [];
    if (!list.length) { return html + '<div class="fb-teams mu">กำลังโหลดรายชื่อทีม... (ถ้าไม่ขึ้น ตรวจอินเทอร์เน็ต)</div>'; }
    html += '<div class="fb-teams">';
    for (i = 0; i < list.length; i++) {
        t = list[i];
        html += '<label class="fb-team"><input type="checkbox"' + (fbCfg.fav[t.id] ? ' checked="checked"' : "") + ' onclick="fbToggleFav(\'' + t.id.replace(/\D/g, "") + '\')">' +
                fbLogo(t) + escHtml(t.name) + "</label>";
    }
    return html + "</div>";
}
function fbTogglePick(id) { fb.pick[id] = !fb.pick[id]; fbRender(); }
function fbToggleFav(id) {
    var slug, t, i, found = null;
    if (fbCfg.fav[id]) { delete fbCfg.fav[id]; }
    else if (id === "tha") { fbCfg.fav.tha = { name: "ไทย", slug: "" }; }
    else {
        for (slug in fb.teams) { t = fbRowOf(fb.teams[slug].list, id); if (t) { found = { name: t.name, slug: slug }; } }
        if (found) { fbCfg.fav[id] = found; }
    }
    delete fb.favNext[id];
    fbSave(); fbRender();
}
function fbReadTeams(data) {
    var s = data && data.sports && data.sports[0], lg = s && s.leagues && s.leagues[0], list = (lg && lg.teams) || [], out = [], i, t;
    for (i = 0; i < list.length; i++) {
        t = fbTeam({ team: list[i].team });
        out.push({ id: t.id, name: t.name, abbr: t.abbr, color: t.color, logo: t.logo });
    }
    out.sort(function (a, b) { return a.name < b.name ? -1 : 1; });
    return out;
}

/* ---------- โหลดข้อมูลเสริม (ครั้งละหนึ่งคำขอ) ---------- */
/* ข้อมูลกีฬา: ตอนไม่มีนัดสดหรือใกล้เตะ อ่านไฟล์ที่ GitHub เตรียมไว้ก่อน (ไม่ยิง ESPN) ถ้าไฟล์เก่ากว่า 45 นาทีหรืออ่านไม่ได้ ค่อยถอยไป ESPN ตรง
   path เช่น "sb/eng.1.json" · live = true ใช้ ESPN ตรงทันที (ต้องการข้อมูลสดทุกนาที) */
function fbMirrorGet(path, url, live, ok, fail) {
    function direct() { xhrGet(url, 20000, ok, fail); }
    if (live || !path) { direct(); return; }
    xhrGet(SCORES_BASE + path + "?t=" + Math.floor(fbNow() / 300000), 15000, function (data) {
        if (data && data.mirroredAt && fbNow() - data.mirroredAt * 1000 < 45 * 60000) { fbWithHist(path, data, ok, fbNow()); } else { direct(); }
    }, direct);
}
function fbGet(url, ok, fail, mirrorPath, live) {
    var gen = fb.gen;
    fb.busy = true;
    fbMirrorGet(mirrorPath, url, live, function (data) {
        fb.busy = false;
        if (gen !== fb.gen) { return; }
        try { ok(data); } catch (e) { if (fail) { fail(); } }
        fbRender();
    }, function () { fb.busy = false; if (fail && gen === fb.gen) { fail(); } });
}
function fbHasLive(slug) {
    var id;
    for (id in fb.matches) { if (fb.matches[id].slug === slug && fb.matches[id].state === "in") { return true; } }
    return false;
}
function fbLoadTable(slug) {
    var t = fb.table[slug] || (fb.table[slug] = { rows: [], next: 0 });
    t.next = fbNow() + 2 * 60000;
    fbGet(FB_TABLE_API + slug + "/standings", function (data) {
        var rows = fbReadTable(data), id;
        if (!rows.length) { return; }
        t.rows = rows; t.next = fbNow() + (fbHasLive(slug) ? 5 : 30) * 60000;
        for (id in fb.matches) { if (fb.matches[id].slug === slug) { fbBase(fb.matches[id]); } }
        savePref(FB_TABLE_KEY, JSON.stringify(fb.table));
    }, null, "st/" + slug + ".json", fbHasLive(slug));
}
/* รายชื่อทีม: อ่านจาก teams.json ใน GitHub ก่อน (เร็ว, อัปเดตโดย Actions) ถ้าไม่ได้ค่อยถอยไปดึงจาก ESPN */
function fbApplyTeamsFile(data) {
    var slug, lg, list, t, n = 0, i, sources, first;
    for (slug in (data && data.leagues) || {}) {
        lg = data.leagues[slug];
        list = fbReadTeams({ sports: [{ leagues: [{ teams: (lg && lg.teams || []).map(function (x) { return { team: x }; }) }] }] });
        if (!list.length) { continue; }
        t = fb.teams[slug] || (fb.teams[slug] = { list: [], next: 0 });
        first = !t.list.length;
        t.list = list; t.tried = true; t.next = fbNow() + 24 * 3600000; t.file = data.updated || ""; n++;
        sources = first ? fbActiveSources() : [];
        for (i = 0; i < sources.length; i++) {
            if (sources[i].tops.indexOf(slug) !== -1 && fb.src[sources[i].slug]) { fb.src[sources[i].slug].next = 0; }
        }
    }
    if (n) { savePref(FB_TEAMS_KEY, JSON.stringify(fb.teams)); }
    return n;
}
function fbLoadTeamsFile(done) {
    fb.fileBusy = true;
    xhrGet(DATA_BASE + "teams.json?t=" + fbNow(), 20000, function (data) {
        fb.fileBusy = false; fb.fileAt = fbNow();
        var n = 0;
        try { n = fbApplyTeamsFile(data); } catch (e) { n = 0; }
        fbRender();
        if (done) { done(n); }
    }, function () { fb.fileBusy = false; fb.fileAt = fbNow(); if (done) { done(0); } });
}
function fbUpdateTeams() {
    var slug;
    if (fb.fileBusy) { return; }
    setText("fb-teams-status", "กำลังอัปเดต...");
    fbLoadTeamsFile(function (n) {
        var latest = "", s;
        for (s in fb.teams) { if (fb.teams[s].file > latest) { latest = fb.teams[s].file; } }
        setText("fb-teams-status", n ? "อัปเดตแล้ว (ข้อมูลวันที่ " + latest + ")" : "ดึงไม่ได้ ลองใหม่ภายหลัง");
    });
}
function fbLoadTeams(slug) {
    var t = fb.teams[slug] || (fb.teams[slug] = { list: [], next: 0 });
    if (fb.fileBusy) { return; }
    if (!fb.fileAt || fbNow() - fb.fileAt > 24 * 3600000) {
        fbLoadTeamsFile(function () { if (!t.list.length) { t.next = 0; } });   /* ลีกที่ไม่อยู่ในไฟล์ จะดึงจาก ESPN ในรอบถัดไป */
        return;
    }
    t.next = fbNow() + 5 * 60000;
    fbGet(FB_API + slug + "/teams", function (data) {
        var list = fbReadTeams(data), sources, i, first = !t.list.length;
        t.tried = true;
        if (!list.length) { return; }
        t.list = list; t.next = fbNow() + 24 * 3600000;
        sources = first ? fbActiveSources() : [];   /* เพิ่งได้รายชื่อ: กรองบอลถ้วยใหม่ */
        for (i = 0; i < sources.length; i++) {
            if (sources[i].tops.indexOf(slug) !== -1 && fb.src[sources[i].slug]) { fb.src[sources[i].slug].next = 0; }
        }
        savePref(FB_TEAMS_KEY, JSON.stringify(fb.teams));
    }, function () { t.tried = true; });
}
/* นัดถัดไปของทีมโปรดที่ยังไม่อยู่ในรายการของวันนี้ */
function fbLoadNext(id, slug) {
    fb.favNext[id] = fbNow() + 6 * 3600000;
    fbGet(FB_API + slug + "/teams/" + id, function (data) {
        var ev = data && data.team && data.team.nextEvent && data.team.nextEvent[0], m;
        if (!ev || (ev.league && ev.league.slug && ev.league.slug !== slug)) { return; }
        m = fbParseMatch(ev, slug);
        if (m && m.state === "pre" && m.time > fbNow() && !fb.matches[m.id]) { fbBase(m); fb.matches[m.id] = m; fbSaveCache(); }
    }, function () { fb.favNext[id] = fbNow() + 5 * 60000; });
}
function fbExtraTick(sources) {
    var now = fbNow(), i, slug, id, mid, m, has, g;
    for (i = 0; i < sources.length; i++) {
        slug = sources[i].slug;
        if (!FB_RANKED[slug]) { continue; }
        if (!fb.table[slug] || now >= fb.table[slug].next) { fbLoadTable(slug); return true; }
        if (!fb.teams[slug] || now >= fb.teams[slug].next) { fbLoadTeams(slug); return true; }
    }
    for (i = 0; i < sources.length; i++) {
        for (mid = 0; mid < sources[i].tops.length; mid++) {
            slug = sources[i].tops[mid];
            if (!fb.teams[slug] || now >= fb.teams[slug].next) { fbLoadTeams(slug); return true; }
        }
    }
    for (id in fbCfg.fav) {
        slug = fbCfg.fav[id].slug; g = slug && fbGroupOf(slug);
        if (!g || !fbCfg.groups[g.id] || (fb.favNext[id] && now < fb.favNext[id])) { continue; }
        has = false;
        for (mid in fb.matches) {
            m = fb.matches[mid];
            if (m.state !== "post" && (m.home.id === id || m.away.id === id)) { has = true; }
        }
        if (!has) { fbLoadNext(id, slug); return true; }
    }
    return false;
}

/* ---------- ส่วนขยาย: ฟอร์ม สถิติ head to head อัตราต่อรอง โอกาสชนะ ---------- */
function fbDecimal(v) {
    if (v && typeof v === "object") { v = v.odds !== undefined ? v.odds : v.moneyLine; }
    if (String(v).toUpperCase() === "EVEN") { return 2; }
    var n = parseFloat(v);
    if (!n || Math.abs(n) < 100) { return 0; }
    return n > 0 ? 1 + n / 100 : 1 - 100 / n;
}
function fbOddsSide(o, key, name) {
    var v = o[key] && o[key].moneyLine, x = o.moneyline && o.moneyline[name];
    return fbDecimal(v !== undefined && v !== null ? v : x && (x.close || x.open || x));
}
function fbOdds(list) {
    var i, o, h, d, a;
    for (i = 0; list && i < list.length; i++) {
        o = list[i];
        if (!o) { continue; }
        h = fbOddsSide(o, "homeTeamOdds", "home"); d = fbOddsSide(o, "drawOdds", "draw"); a = fbOddsSide(o, "awayTeamOdds", "away");
        if (h && d && a) { return { h: h, d: d, a: a, by: (o.provider && o.provider.name) || "" }; }
    }
    return null;
}
function fbFormOf(data, id) {
    var list = (data.boxscore && data.boxscore.form) || data.lastFiveGames || [], i, j, ev, out = [];
    for (i = 0; i < list.length; i++) {
        if (!list[i].team || String(list[i].team.id) !== id) { continue; }
        ev = (list[i].events || []).slice(0);
        ev.sort(function (a, b) { return fbTime(a.gameDate) - fbTime(b.gameDate); });
        for (j = Math.max(0, ev.length - 5); j < ev.length; j++) { if (ev[j].gameResult) { out.push(String(ev[j].gameResult).charAt(0).toUpperCase()); } }
    }
    return out.join("");
}
function fbH2h(data, m) {
    var list = data.headToHeadGames || [], out = [], i, ev, me, x, home, names = {};
    names[m.home.id] = m.home.name; names[m.away.id] = m.away.name;
    if (!list[0] || !list[0].team) { return out; }
    me = String(list[0].team.id);
    ev = (list[0].events || []).slice(0);
    ev.sort(function (a, b) { return fbTime(b.gameDate) - fbTime(a.gameDate); });
    for (i = 0; i < ev.length && out.length < 5; i++) {
        x = ev[i];
        if (x.homeTeamScore === undefined || x.awayTeamScore === undefined) { continue; }
        home = String(x.homeTeamId);
        if (!names[home] || !names[String(x.awayTeamId)]) {
            var opp = x.opponent || {};
            names[String(opp.id)] = opp.shortDisplayName || opp.displayName || "?";
        }
        if (!names[me]) { continue; }
        out.push({ when: fbTime(x.gameDate), hid: home, aid: String(x.awayTeamId), hn: names[home] || "?", an: names[String(x.awayTeamId)] || "?", hs: x.homeTeamScore, as: x.awayTeamScore, text: (names[home] || "?") + " " + x.homeTeamScore + " - " + x.awayTeamScore + " " + (names[String(x.awayTeamId)] || "?") });
    }
    return out;
}
function fbReadDetail(m, data) {
    if (!data) { return; }
    var v = data.gameInfo && data.gameInfo.venue, odds = fbOdds(data.pickcenter) || fbOdds(data.odds);
    if (v && v.fullName) { m.venue = v.fullName; }
    if (odds) { m.odds = odds; }
    fb.detail[m.id] = { done: true, next: fbNow() + 10 * 60000, form: [fbFormOf(data, m.home.id), fbFormOf(data, m.away.id)], h2h: fbH2h(data, m) };
    if (m.state === "in" || fb.view === m.id) { try { fb.extra[m.id] = fbReadExtra(m, data); } catch (e) {} }
}
/* ---------- สถิติบนการ์ด: คู่ที่กำลังแข่งและจบแล้ว ---------- */
var FB_STAT_ROWS = [["possessionPct", "ครองบอล", "%"], ["totalShots", "ยิง", ""], ["shotsOnTarget", "ยิงเข้ากรอบ", ""], ["wonCorners", "เตะมุม", ""]];
function fbStatsHtml(m) {
    if (m.state === "pre") { return ""; }
    var h = m.home.stats || {}, a = m.away.stats || {}, i, k, x, y, sum, html = "";
    for (i = 0; i < FB_STAT_ROWS.length; i++) {
        k = FB_STAT_ROWS[i][0];
        if (h[k] === undefined && a[k] === undefined) { continue; }
        x = h[k] || 0; y = a[k] || 0; sum = x + y;
        html += '<tr><td class="v">' + x + FB_STAT_ROWS[i][2] + '</td><td class="bar h"><i style="width:' + (sum ? Math.round(x * 100 / sum) : 0) + "%;background:" + m.home.color + ';"></i></td>' +
                '<td class="n mu">' + FB_STAT_ROWS[i][1] + '</td><td class="bar"><i style="width:' + (sum ? Math.round(y * 100 / sum) : 0) + "%;background:" + m.away.color + ';"></i></td><td class="v">' + y + FB_STAT_ROWS[i][2] + "</td></tr>";
    }
    return html ? '<table class="fb-stats">' + html + "</table>" : "";
}
/* ผู้จ่ายอยู่ในหน้าสรุปของ ESPN (fb.extra) ไม่ได้อยู่ใน scoreboard · จับคู่ด้วยชื่อคนยิง หรือนาทีเดียวกัน */
function fbAssistKey(m, e) {
    var keys = (fb.extra[m.id] && fb.extra[m.id].keys) || [], i, k;
    for (i = 0; i < keys.length; i++) {
        k = keys[i];
        if (k.kind === "goal" && k.team === e.team && k.min === e.min && (!k.who || !e.who || k.who === e.who)) { return k; }
    }
    return null;
}
function fbAssistOf(m, e) { var k = fbAssistKey(m, e); return k ? k.other || "" : ""; }
function fbEventsHtml(m) {
    var i, e, side, ev = "";
    for (i = 0; i < m.events.length; i++) {
        e = m.events[i]; side = fbSide(m, e.team);
        var parts = [escHtml(e.min), fbLogo(side), e.kind === "goal" ? "\u26BD" : '<span class="fb-card ' + (e.kind === "red" ? "r" : "y") + '"></span>',
                     (e.num || fbNumOf(m, e.who, e.pid) ? fbShirt(side.color, e.num || fbNumOf(m, e.who, e.pid)) + " " : "") + escHtml(e.who + (e.note ? " (" + e.note + ")" : ""))];
        var assist = e.kind === "goal" ? fbAssistOf(m, e) : "";
        if (assist) {   /* บรรทัดที่สองใต้ชื่อคนทำประตู */
            parts[3] = '<span class="ev-who">' + parts[3] + '<br><span class="ev-assist"><svg viewBox="0 0 24 24">' + FB_ACTS.assist[2] + "</svg> " + escHtml(assist) + "</span></span>";
        }
        if (side === m.away) { parts.reverse(); }
        ev += '<div class="' + (side === m.away ? "ev-away" : "ev-home") + '" style="border-color:' + side.color + ';">' + parts.join(" ") + "</div>";
    }
    return '<div class="fb-ev">' + (ev || "ยังไม่มีเหตุการณ์") + "</div>";
}

/* ---------- หน้ารายละเอียด (ทีละคู่) ---------- */
/* รายชื่อ เปลี่ยนตัว และบรรยาย จากหน้าสรุปของ ESPN (ไม่มีก็ไม่แสดง) */
/* เหตุการณ์สำคัญทั้งเกม: ประตู ใบเหลือง/แดง พลาดจุดโทษ เปลี่ยนตัว */
function fbKeyEvents(data) {
    var list = (data && data.keyEvents) || [], out = [], i, k, type, kind, p;
    for (i = 0; i < list.length; i++) {
        k = list[i];
        type = ((k.type && (k.type.text || k.type.type)) || "").toLowerCase().replace(/-+/g, " ");
        if (!k.team || k.shootout) { continue; }
        if (type.indexOf("substitution") !== -1) { kind = "sub"; }
        else if (type.indexOf("penalty") !== -1 && /miss|saved/.test(type)) { kind = "miss"; }
        else if (type.indexOf("red card") !== -1) { kind = "red"; }
        else if (type.indexOf("yellow card") !== -1) { kind = "yellow"; }
        else if (k.scoringPlay || /^goal|own goal|penalty scored/.test(type)) { kind = "goal"; }
        else { continue; }
        p = k.participants || k.athletesInvolved || [];
        out.push({ kind: kind, team: String(k.team.id), min: (k.clock && k.clock.displayValue) || "", who: fbName(p[0]), pid: fbPid(p[0]), num: fbJersey(p[0]),
                   own: type.indexOf("own goal") !== -1, pen: type.indexOf("penalty") !== -1,
                   other: kind === "sub" || (kind === "goal" && type.indexOf("own") === -1 && type.indexOf("penalty") === -1) ? fbName(p[1]) : "",
                   opid: kind === "goal" && type.indexOf("own") === -1 && type.indexOf("penalty") === -1 ? fbPid(p[1]) : "" });
    }
    return out;
}
function fbKeysHtml(m, x) {
    var i, e, side, away, h = 0, a = 0, scores = [], html = "", icon, text, cells;
    for (i = 0; i < x.keys.length; i++) {
        e = x.keys[i];
        if (e.kind === "goal") { if (e.team === m.home.id) { h++; } else { a++; } }
        scores.push(h + "-" + a);
    }
    var exact = h === m.home.score && a === m.away.score;   /* ไม่ตรงกับสกอร์จริง ไม่แสดงสกอร์ระหว่างทาง */
    for (i = x.keys.length - 1; i >= 0; i--) {
        e = x.keys[i]; side = fbSide(m, e.team); away = side === m.away;
        icon = e.kind === "yellow" ? '<span class="fb-card y"></span>' : (e.kind === "red" ? '<span class="fb-card r"></span>' :
               (e.kind === "goal" ? "\u26BD" : (e.kind === "miss" ? "\u274C" : "\uD83D\uDD04")));
        if (e.kind === "sub") { text = '<span class="fb-in">\u25B2' + escHtml(e.who) + '</span> <span class="fb-out">\u25BC' + escHtml(e.other) + "</span>"; }
        else if (e.kind === "goal") {
            text = "<b>" + escHtml(e.who || side.name) + "</b>" + (e.own ? " (เข้าตัวเอง)" : (e.pen ? " (จุดโทษ)" : "")) + (exact ? " <b>" + scores[i] + "</b>" : "") +
                   (e.other ? ' <span class="mu">\uD83D\uDC5F ' + escHtml(e.other) + "</span>" : "");
        } else { text = escHtml(e.who || side.name) + (e.kind === "miss" ? ' <span class="mu">(พลาดจุดโทษ)</span>' : ""); }
        cells = ['<b class="mn" style="background:' + side.color + ";color:" + fbInk(side.color) + ';">' + escHtml(e.min) + "</b>", fbLogo(side), icon, fbMark(m, side, e.who, e.pid, e.num), text];   /* สีเลขเวลา = สีเสื้อทีม */
        if (away) { cells.reverse(); }
        html += '<div class="fb-comm' + (away ? " away" : "") + (e.kind === "goal" ? " goal" : (e.kind === "red" ? " red" : (e.kind === "yellow" ? " yellow" : ""))) + '">' + cells.join(" ") + "</div>";
    }
    return html ? '<div class="fb-t">เหตุการณ์สำคัญ <span class="mu">(ทั้งเกม · ใหม่อยู่บน)</span></div>' + html : "";
}
function fbReadExtra(m, data) {
    var x = { state: m.state, teams: {}, keys: fbKeyEvents(data), subIn: {}, subOut: {} }, i, j, r, p, t, k, list, who;
    var rosters = data.rosters || [];
    function flag(v) { return v === true || !!(v && v.didSub); }
    for (i = 0; i < rosters.length; i++) {
        r = rosters[i];
        if (!r || !r.team || !r.roster) { continue; }
        t = x.teams[String(r.team.id)] = { formation: r.formation || "", start: [], bench: [] };
        for (j = 0; j < r.roster.length; j++) {
            p = r.roster[j];
            if (!fbName(p)) { continue; }
            (p.starter ? t.start : t.bench).push({ name: fbName(p), pid: fbPid(p), goals: fbStat(p.stats, "totalGoals"), assists: fbStat(p.stats, "goalAssists"), num: p.jersey || "", pos: (p.position && p.position.abbreviation) || "", inn: flag(p.subbedIn), out: flag(p.subbedOut) });
        }
    }
    list = data.keyEvents || [];
    for (i = 0; i < list.length; i++) {
        k = list[i];
        if (((k.type && (k.type.text || k.type.type)) || "").toLowerCase().indexOf("substitution") === -1) { continue; }
        who = k.participants || k.athletesInvolved || [];
        p = (k.clock && k.clock.displayValue) || "";
        if (fbName(who[0])) { x.subIn[fbName(who[0])] = p; }
        if (fbName(who[1])) { x.subOut[fbName(who[1])] = p; }
    }
    x.talk = fbReadTalk(data, true); x.talkAll = true;   /* ทั้งเกมตั้งแต่นาทีแรก ทั้งตอนสดและจบเกม */
    return x;
}
/* คำบรรยายเกมจาก ESPN (ภาษาอังกฤษตามต้นฉบับ) เก็บ 10 รายการล่าสุด ใหม่อยู่บน */
function fbReadTalk(data, all) {
    var list = (data && data.commentary) || [], out = [], i, c, p, text;
    for (i = 0; i < list.length; i++) {
        c = list[i] || {}; p = c.play || {};
        text = c.text || p.text;
        if (!text) { continue; }
        out.push({ n: Number(c.sequence) || 0, i: i, min: (c.time && c.time.displayValue) || (p.clock && p.clock.displayValue) || "", text: String(text),
                   team: (p.team && p.team.displayName) || "" });
    }
    out.sort(function (a, b) { return (b.n - a.n) || (b.i - a.i); });
    return all ? out.slice(0, 600) : out.slice(0, 10);   /* จบเกมแล้ว: ทั้งเกม ระหว่างแข่ง: 10 รายการล่าสุด */
}
/* ---------- ไอคอนของคำบรรยาย: จับคำจากประโยคภาษาอังกฤษ (วาดเอง ใช้ได้กับเครื่องเก่า) ---------- */
function fbPath(d, color) { return '<path d="' + d + '" fill="' + color + '"/>'; }
function fbLine(d, color, width) { return '<path d="' + d + '" fill="none" stroke="' + (color || "#222") + '" stroke-width="' + (width || 2.2) + '" stroke-linecap="round" stroke-linejoin="round"/>'; }
function fbDot(x, y, r, fill, stroke) { return '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="' + fill + '"' + (stroke ? ' stroke="' + stroke + '" stroke-width="2"' : "") + "/>"; }
function fbCardSvg(x, color, turn) { return '<rect x="' + x + '" y="4" width="11" height="16" rx="2" fill="' + color + '" transform="rotate(' + (turn || 0) + ' 12 12)"/>'; }
function fbBallSvg(c) {
    return fbDot(12, 12, 9.5, "#fff", c) + fbPath("M12 8l3.8 2.8-1.45 4.5h-4.7L8.2 10.8z", c) +
           fbLine("M12 8V3M15.8 10.8l4.8-1.5M14.3 15.3l3 4M9.7 15.3l-3 4M8.2 10.8L3.4 9.3", c, 1.4);
}
function fbWhistleSvg(c) { return fbPath("M2 9h13a6 6 0 1 1-6 6v-2H2z", c) + fbDot(15, 15, 2, "#fff"); }
function fbFoulSvg(c) { return fbPath("M2 10h11a6 6 0 1 1-6 6v-2H2z", c) + fbDot(13, 16, 2, "#fff") + fbLine("M13 6V2M18 7l3-3", c); }
var FB_HAND = "M6 21l-2-7a1.5 1.5 0 0 1 3-.8l1 2V6a1.5 1.5 0 0 1 3 0v5-6.5a1.5 1.5 0 0 1 3 0V11 6a1.5 1.5 0 0 1 3 0v6-3a1.5 1.5 0 0 1 3 0v6c0 4-2 6-5 6z";
var FB_GOALMOUTH = "M3 20V4h18v16";
/* ชนิด: [คำไทย, สี, รูป] */
var FB_ACTS = {
    goal: ["ประตู", "#2e9e4f", fbBallSvg("#222")],
    own: ["เข้าตัวเอง", "#d32f2f", fbBallSvg("#d32f2f")],
    pengoal: ["จุดโทษเข้า", "#2e9e4f", fbBallSvg("#222")],
    assist: ["แอสซิสต์", "#1565c0", fbPath("M3 8l6-1 3 4 7 2c2 .6 2.5 2 2.5 4H4c-1 0-1.5-.5-1.5-1.5z", "#1565c0") + fbLine("M5 20h1M10 20h1M15 20h1M19 20h1", "#1565c0")],
    keypass: ["สร้างโอกาส", "#1565c0", fbLine("M3 18L18 6M10 5h9v9", "#1565c0", 2.8)],
    yellow: ["ใบเหลือง", "#b58900", fbCardSvg(6.5, "#FDD835")],
    second: ["เหลืองที่ 2", "#d32f2f", fbCardSvg(4, "#FDD835", -12) + fbCardSvg(10, "#d32f2f", 10)],
    red: ["ใบแดง", "#d32f2f", fbCardSvg(6.5, "#d32f2f")],
    penalty: ["ได้จุดโทษ", "#6a1b9a", fbLine(FB_GOALMOUTH, "#222", 2) + fbDot(12, 16, 3, "#6a1b9a")],
    pengiven: ["เสียจุดโทษ", "#d32f2f", fbLine(FB_GOALMOUTH, "#222", 2) + fbDot(12, 16, 3, "#d32f2f")],
    miss: ["พลาดจุดโทษ", "#d32f2f", fbLine(FB_GOALMOUTH, "#222", 2) + fbLine("M8 10l8 8M16 10l-8 8", "#d32f2f", 2.8)],
    pensaved: ["เซฟจุดโทษ", "#00838f", fbLine(FB_GOALMOUTH, "#222", 2) + fbPath("M8 19v-7a1.2 1.2 0 0 1 2.4 0V9a1.2 1.2 0 0 1 2.4 0v1a1.2 1.2 0 0 1 2.4 0v2a1.2 1.2 0 0 1 2.4 0v4l-2 3z", "#00838f")],
    foul: ["ฟาวล์", "#e65100", fbFoulSvg("#e65100")],
    fouled: ["ถูกฟาวล์", "#1565c0", fbFoulSvg("#1565c0")],
    handball: ["แฮนด์บอล", "#e65100", fbPath(FB_HAND, "#e65100")],
    freekick: ["ฟรีคิก", "#1565c0", fbDot(6, 17, 4, "#1565c0") + fbLine("M10 13c3-8 8-9 11-6M17 5l4 2-2 4", "#1565c0")],
    offside: ["ล้ำหน้า", "#5d4037", fbLine("M5 22V3") + fbPath("M6 3h14v11H6z", "#FDD835") + fbPath("M6 3h7v5.5H6zM13 8.5h7V14h-7z", "#e65100")],
    corner: ["เตะมุม", "#00695c", fbLine("M5 21V3M5 21h16M13 21a8 8 0 0 0-8-8", "#222", 1.8) + fbPath("M6 3l11 4-11 4z", "#00695c")],
    saved: ["ถูกเซฟ", "#00838f", fbPath(FB_HAND, "#00838f")],
    off: ["ยิงพลาด", "#757575", fbLine("M3 20V8h13v12", "#757575") + fbDot(19, 6, 3.5, "#757575") + fbLine("M11 14l4-4", "#757575")],
    block: ["ถูกบล็อก", "#455a64", fbPath("M12 2l8 3v7c0 5-3.5 8.5-8 10-4.5-1.5-8-5-8-10V5z", "#455a64")],
    post: ["ชนเสา/คาน", "#8d6e63", fbLine("M4 22V4h17", "#8d6e63", 3.5) + fbDot(12, 11, 4, "#222") + fbLine("M16 7h3M14 16l2 3")],
    injury: ["บาดเจ็บ", "#d32f2f", '<rect x="3" y="3" width="18" height="18" rx="4" fill="#fff" stroke="#d32f2f" stroke-width="2"/>' + fbPath("M10 6.5h4V10h3.5v4H14v3.5h-4V14H6.5v-4H10z", "#d32f2f")],
    sub: ["เปลี่ยนตัว", "#222", fbPath("M8 3l5 6h-3v9H6V9H3z", "#2e9e4f") + fbPath("M16 21l-5-6h3V6h4v9h3z", "#d32f2f")],
    "var": ["VAR", "#283593", '<rect x="1" y="5" width="22" height="14" rx="3" fill="#283593"/><text x="12" y="15.5" text-anchor="middle" font-size="9" font-weight="700" fill="#fff">VAR</text>'],
    nogoal: ["ไม่ได้ประตู", "#d32f2f", fbBallSvg("#222") + fbLine("M4 4l16 16", "#d32f2f", 3.5)],
    kick: ["เริ่มเกม", "#2e9e4f", fbWhistleSvg("#2e9e4f")],
    half: ["จบครึ่ง", "#455a64", fbWhistleSvg("#455a64")],
    full: ["หมดเวลา", "#455a64", fbWhistleSvg("#455a64")],
    time: ["ทดเวลา", "#e65100", fbDot(12, 13, 8.5, "none", "#e65100") + fbLine("M12 8v5l4 2M9 2h6", "#e65100")],
    pause: ["หยุดเกม", "#757575", fbPath("M6 4h4v16H6zM14 4h4v16h-4z", "#757575")],
    play: ["เล่นต่อ", "#2e9e4f", fbPath("M7 4l13 8-13 8z", "#2e9e4f")]
};
/* ประโยคเดียวมีได้หลายอย่าง ไม่รู้จักคืนรายการว่าง */
function fbActs(text) {
    var t = String(text).toLowerCase(), a = [];
    function has(re) { return re.test(t); }
    function add(k) { a.push(k); }
    if (has(/^var\b|var decision|video review/)) { add("var"); if (has(/no goal|goal (disallowed|cancelled|ruled out)/)) { add("nogoal"); } return a; }
    if (has(/^own goal/)) { add("own"); }
    else if (has(/^goal\b/)) { add(has(/converts the penalty/) ? "pengoal" : "goal"); if (has(/assisted by/)) { add("assist"); } }
    else if (has(/^penalty saved/)) { add("pensaved"); }
    else if (has(/^penalty missed/)) { add("miss"); }
    else if (has(/^penalty conceded/)) { add("pengiven"); add("foul"); }
    else if (has(/^penalty\b/)) { add("penalty"); if (has(/draws a foul/)) { add("fouled"); } }
    else if (has(/^attempt (saved|missed|blocked)/)) {
        add(has(/^attempt saved/) ? "saved" : (has(/^attempt blocked/) ? "block" : "off"));
        if (has(/assisted by/)) { add("keypass"); }
    }
    else if (has(/hits the .*(post|bar|crossbar)/)) { add("post"); if (has(/assisted by/)) { add("keypass"); } }
    else if (has(/^substitution/)) { add("sub"); if (has(/injury/)) { add("injury"); } }
    else if (has(/^delay over|^delay .*over\b/)) { add("play"); }
    else if (has(/delay in match|^delay\b/)) { if (has(/injury/)) { add("injury"); } add("pause"); }
    else if (has(/^match ends/)) { add("full"); }
    else if (has(/half ends/)) { add("half"); }
    else if (has(/half begins/)) { add("kick"); }
    else if (has(/added time/)) { add("time"); }
    else {
        if (has(/second yellow/)) { add("second"); } else if (has(/yellow card/)) { add("yellow"); } else if (has(/red card/)) { add("red"); }
        if (has(/^foul by|bad foul|for a foul/)) { add("foul"); }
        if (has(/wins a free kick/)) { add("freekick"); }
        if (has(/hand ?ball/)) { add("handball"); }
        if (has(/^offside|caught offside/)) { add("offside"); }
        if (has(/^corner/)) { add("corner"); }
    }
    return a;
}
function fbPlain(s) { return String(s || "").toLowerCase().replace(/&/g, "and").replace(/[\s\.\-']/g, ""); }
function fbTeamNamed(m, name) {
    var n = fbPlain(name), list = [m.home, m.away], i, full, short_;
    if (!n) { return null; }
    for (i = 0; i < 2; i++) { if (n === fbPlain(list[i].full) || n === fbPlain(list[i].name)) { return list[i]; } }
    for (i = 0; i < 2; i++) {
        full = fbPlain(list[i].full); short_ = fbPlain(list[i].name);
        if ((full && (full.indexOf(n) !== -1 || n.indexOf(full) !== -1)) || (short_ && n.indexOf(short_) !== -1)) { return list[i]; }
    }
    return null;
}
/* ทีมของคนที่ทำ: ชื่อในวงเล็บ หรือ "Corner, ทีม." · เหตุการณ์กลางคืน null */
function fbTalkTeam(m, c, acts) {
    var re = /\(([^)]+)\)/g, hit, team = null, text = c.text;
    if (/^(match ends|lineups)|half (ends|begins)|^delay over|^var\b|var decision/i.test(text)) { return null; }
    while (!team && (hit = re.exec(text))) { team = fbTeamNamed(m, hit[1]); }
    if (!team) { hit = text.match(/^(?:corner|offside|substitution|own goal by [^,]+),\s*([^.]+)\./i) || text.match(/^penalty ([^.!]+)\./i); team = hit && fbTeamNamed(m, hit[1]); }
    if (!team) { team = fbTeamNamed(m, c.team); }
    /* "Penalty saved! คนยิง (ทีม)" : คนเซฟคืออีกทีม */
    if (team && acts[0] === "pensaved") { team = team === m.home ? m.away : m.home; }
    return team;
}
function fbActHtml(k) {
    var a = FB_ACTS[k];
    return '<span class="fb-act" style="color:' + a[1] + ";border-color:" + a[1] + ';"><svg viewBox="0 0 24 24">' + a[2] + "</svg>" + a[0] + "</span> ";
}
/* เสื้อทีมมีเบอร์ (SVG) สีตามสีทีม */
function fbShirt(color, num) {
    var n = String(num).replace(/[^0-9]/g, "").substr(0, 2);
    return '<svg class="fb-shirt" viewBox="0 0 24 24"><path d="M8 3L2.5 6.5 5 11l2.5-1.2V21h9V9.8L19 11l2.5-4.5L16 3c-.8 2-2.4 3-4 3S8.8 5 8 3z" fill="' + color +
           '" stroke="rgba(0,0,0,0.45)" stroke-width="1" stroke-linejoin="round"/><text x="12" y="17" text-anchor="middle" font-size="' + (n.length > 1 ? 8 : 10) +
           '" font-weight="800" font-family="sans-serif" fill="' + fbInk(color) + '">' + n + "</text></svg>";
}
/* ข้อความบรรยาย: โลโก้หน้าชื่อทีม + เสื้อมีเบอร์หน้าชื่อนักเตะ (จับจากชื่อเต็มในประโยค ไม่เจอก็แสดงข้อความเดิม) */
function fbTalkCtx(m, x) {
    var map = {}, names = [], sides = [m.home, m.away], i, j, t, r, p, key, list;
    function add(str, html) { if (str && str.length >= 3 && !map[str]) { map[str] = html; names.push(str); } }
    for (i = 0; i < 2; i++) {
        t = sides[i]; r = x.teams && x.teams[t.id];
        if (r) {
            list = r.start.concat(r.bench);
            for (j = 0; j < list.length; j++) { p = list[j]; if (p.num) { add(p.name, fbShirt(t.color, p.num) + " " + escHtml(p.name)); } }
        }
    }
    for (i = 0; i < 2; i++) { t = sides[i]; add(t.full, fbLogo(t) + " " + escHtml(t.full)); add(t.name, fbLogo(t) + " " + escHtml(t.name)); }
    names.sort(function (a, b) { return b.length - a.length; });   /* ชื่อยาวก่อน: "Newcastle United" ก่อน "Newcastle" */
    for (i = 0; i < names.length; i++) { names[i] = names[i].replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }
    return { map: map, re: names.length ? new RegExp(names.join("|"), "g") : null };
}
function fbTalkText(ctx, text) {
    if (!ctx.re) { return escHtml(text); }
    var out = "", last = 0, hit;
    ctx.re.lastIndex = 0;
    while ((hit = ctx.re.exec(text))) {
        out += escHtml(text.substring(last, hit.index)) + (ctx.map[hit[0]] || escHtml(hit[0]));
        last = hit.index + hit[0].length;
    }
    return out + escHtml(text.substring(last));
}
function fbTalkHtml(m, x) {
    var i, j, c, acts, team, chips, goal, card, tmStyle, list = x.talk || [], html = "", ctx = fbTalkCtx(m, x);
    for (i = 0; i < list.length; i++) {
        c = list[i]; acts = fbActs(c.text); team = fbTalkTeam(m, c, acts); chips = ""; goal = false; card = "";
        for (j = 0; j < acts.length; j++) {
            chips += fbActHtml(acts[j]);
            if (acts[j] === "goal" || acts[j] === "own" || acts[j] === "pengoal") { goal = true; }
            else if (acts[j] === "red" || acts[j] === "second") { card = " red"; }   /* ใบเหลืองใบที่สองนับเป็นแดง */
            else if (acts[j] === "yellow" && !card) { card = " yellow"; }
        }
        tmStyle = team ? ' style="background:' + team.color + ";color:" + fbInk(team.color) + ';"' : "";   /* สีเลขเวลา = สีเสื้อทีมที่ทำ */
        html += '<table class="fb-talk' + (goal ? " goal" : card) + '"><tr><td class="tm"' + tmStyle + ">" + escHtml(c.min) + '</td><td class="lg">' + (team ? fbLogo(team) : "") +
                '</td><td class="tx">' + chips + fbTalkText(ctx, c.text) + "</td></tr></table>";
    }
    return html ? '<div class="fb-t">บรรยายเกม <span class="mu">(' + (x.talkAll ? "ทั้งเกม" : "10 รายการล่าสุด") + ' · ใหม่อยู่บน)</span></div>' + html : "";
}
/* icon หลังชื่อ: ประตู ใบเหลือง ใบแดง เปลี่ยนตัว */
function fbIcons(m, x, p) {
    var i, e, html = "", goals = 0, assists = 0, own = false;
    for (i = 0; i < m.events.length; i++) {
        e = m.events[i];
        if (e.who !== p.name) { continue; }
        if (e.kind !== "goal") { html += ' <span class="fb-card ' + (e.kind === "red" ? "r" : "y") + '"></span>'; }
        else if (e.note === "เข้าประตูตัวเอง") { own = true; }
        else { goals++; }
    }
    for (i = 0; i < x.keys.length; i++) { if (x.keys[i].kind === "goal" && x.keys[i].other === p.name) { assists++; } }
    goals = Math.max(goals, p.goals || 0); assists = Math.max(assists, p.assists || 0);
    if (assists) { html = " \uD83D\uDC5F" + assists + html; }
    if (goals) { html = " \u26BD" + goals + html; }
    if (own) { html += ' \u26BD<small class="mu">(เข้าตัวเอง)</small>'; }
    if (p.inn || x.subIn[p.name] !== undefined) { html += ' \uD83D\uDD04<small class="fb-in">\u25B2' + escHtml(x.subIn[p.name] || "") + "</small>"; }
    if (p.out || x.subOut[p.name] !== undefined) { html += ' \uD83D\uDD04<small class="fb-out">\u25BC' + escHtml(x.subOut[p.name] || "") + "</small>"; }
    return html;
}
function fbSquadHtml(m, x, team) {
    var t = x.teams[team.id], i;
    function rows(list) {
        var html = "", p;
        for (i = 0; i < list.length; i++) {
            p = list[i];
            html += '<div class="fb-pl">' + (p.num ? fbShirt(team.color, p.num) : fbFace(p.pid) + ' <b class="num"></b>') + " " + escHtml(p.name) + fbIcons(m, x, p) + "</div>";
        }
        return html;
    }
    if (!t || !t.start.length) { return ""; }
    return '<div class="fb-squad" style="border-color:' + team.color + ';"><div class="fb-t">' + fbLogo(team) + " " + escHtml(team.name) + (t.formation ? ' <span class="mu">' + escHtml(t.formation) + "</span>" : "") + "</div>" +
           rows(t.start) + (t.bench.length ? '<div class="fb-t mu">ตัวสำรอง</div>' + rows(t.bench) : "") + "</div>";
}
function fbLineupHtml(m, x) {
    var h = fbSquadHtml(m, x, m.home), a = fbSquadHtml(m, x, m.away);
    return h || a ? '<div class="fb-t">รายชื่อนักเตะ</div><div class="fb-squads">' + h + a + "</div>" : "";
}
/* ดาวซัลโว: ดึงตอนเปิดหน้ารายละเอียด จำไว้ 6 ชม. */
function fbReadScorers(data) {
    var groups = (data && data.stats) || [], out = [], i, j, g, l, a;
    for (i = 0; i < groups.length; i++) {
        g = groups[i];
        if (String(g.name || "").toLowerCase().indexOf("goal") === -1) { continue; }
        l = g.leaders || [];
        for (j = 0; j < l.length && out.length < 10; j++) {
            a = l[j].athlete || {};
            if (a.displayName) { out.push({ num: fbJersey(a), name: a.displayName, tid: a.team && a.team.id ? String(a.team.id) : "", team: (a.team && (a.team.shortDisplayName || a.team.displayName)) || "", n: Number(l[j].value) || 0 }); }
        }
        break;
    }
    return out;
}
function fbLoadScorers(slug) {
    var t = fb.scorers[slug] || (fb.scorers[slug] = { list: [], next: 0 });
    t.next = fbNow() + 5 * 60000;
    fbGet(FB_API + slug + "/statistics", function (data) {
        var list = fbReadScorers(data);
        t.next = fbNow() + 6 * 3600000;
        if (list.length) { t.list = list; }
        savePref(FB_SCORERS_KEY, JSON.stringify(fb.scorers));
    });
}
function fbScorersHtml(slug) {
    var t = fb.scorers[slug], i, tm, html = "";
    for (i = 0; t && i < t.list.length; i++) {
        tm = fbTeamById(slug, t.list[i].tid || "", t.list[i].team);
        html += '<tr><td class="mu">' + (i + 1) + '</td><td class="l">' + fbLogo(tm) + " " + (t.list[i].num ? fbShirt(tm.color, t.list[i].num) + " " : "") + escHtml(t.list[i].name) + ' <span class="mu">' + escHtml(t.list[i].team) + "</span></td><td><b>" + t.list[i].n + "</b></td></tr>";
    }
    return html ? '<div class="fb-t">ดาวซัลโว</div><table class="fb-pair fb-top">' + html + "</table>" : "";
}

function fbMatchByNum(num) {
    var id;
    for (id in fb.matches) { if (id.replace(/\D/g, "") === num) { return fb.matches[id]; } }
    return null;
}
function fbOpenDetail(num, e) {
    if (e && e.stopPropagation) { e.stopPropagation(); }
    var m = fbMatchByNum(num);
    if (!m) { return; }
    fb.view = m.id; fb.viewNext = 0;
    $("fb-detail").style.display = "block";
    $("fb-detail").scrollTop = 0;
    fbPaintDetail();
}
function fbCloseDetail() {
    fb.view = "";
    fbCloseTable();
    $("fb-detail").style.display = "none";
}
function fbPaintDetail() {
    var m = fb.matches[fb.view];
    if (!m) { fbCloseDetail(); return; }
    var pre = m.state === "pre", live = m.state === "in", x = fb.extra[m.id], d = fb.detail[m.id];
    var status = pre ? fbWhen(m.time) + fbCountdown(m.time) : (live ? (m.status === "STATUS_HALFTIME" ? "พักครึ่ง" : "● " + m.clock) : (m.status === "STATUS_FULL_TIME" ? "จบแล้ว · ครึ่งแรก " + fbHalfScore(m) : m.note));
    setIfChanged("fbd-head", '<div class="card fb-match" style="border-left-color:' + m.home.color + " !important;border-right-color:" + m.away.color + ' !important;">' +
        fbLineHtml(m) + '<div class="fb-sub mu">' + escHtml(status + fbPens(m)) + (m.venue ? " · \uD83C\uDFDF " + escHtml(m.venue) : "") + "</div></div>");
    setIfChanged("fbd-game", pre ? "" : fbStatsHtml(m) + (live || (m.mom && m.mom.length) ? fbMomentumHtml(m) : "") + (x && (x.keys.length || (x.talk && x.talk.length)) ? "" : fbEventsHtml(m)));
    setIfChanged("fbd-more", m.state === "post" ? "" : fbMoreHtml(m));
    var extra = "";
    if (!pre) {
        if (x) { extra = (fbTalkHtml(m, x) || fbKeysHtml(m, x)) + fbLineupHtml(m, x); if (!extra) { extra = '<div class="mu fb-t">ไม่มีรายชื่อและเหตุการณ์ของคู่นี้</div>'; } }
        else { extra = '<div class="mu fb-t">' + (d && d.failed ? "ดึงรายละเอียดไม่ได้ จะลองใหม่" : "กำลังโหลดรายชื่อ...") + "</div>"; }
    }
    setIfChanged("fbd-extra", extra);
    setIfChanged("fbd-top", fbScorersHtml(m.slug));
}
/* คำขอของหน้ารายละเอียด: true = เพิ่งส่งคำขอไป */
function fbViewTick() {
    var m = fb.view && fb.matches[fb.view], now = fbNow(), x, d, t, need, s;
    if (!m) { return false; }
    x = fb.extra[m.id]; d = fb.detail[m.id];
    if (m.state === "in" && x && now >= fb.viewNext) {   /* คู่ที่เปิดดูอยู่: อัปเดตทุก 15 วินาที ไม่ต้องรอคิวคู่อื่น */
        fb.viewNext = now + 15000;
        s = fb.sum[m.id] || (fb.sum[m.id] = { next: 0, seen: null });
        s.next = now + 15000;
        fbLoadSummary(m);
        return true;
    }
    need = m.state === "pre" ? (!d || !d.done || now >= d.next) : (!x || (m.state === "post" && x.state !== "post"));
    if (need && now >= fb.viewNext) { fb.viewNext = now + 60000; fbLoadDetail(m); return true; }
    t = fb.scorers[m.slug];
    if (FB_RANKED[m.slug] && (!t || now >= t.next)) { fbLoadScorers(m.slug); return true; }
    return false;
}

function fbLoadDetail(m) {
    var old = fb.detail[m.id];
    fb.detail[m.id] = { done: !!(old && old.done), next: fbNow() + 60000, form: (old && old.form) || ["", ""], h2h: (old && old.h2h) || [] };
    fbGet(FB_API + m.slug + "/summary?event=" + m.id, function (data) { fbReadDetail(fb.matches[m.id] || m, data); }, function () {
        if (fb.detail[m.id]) { fb.detail[m.id].failed = true; fbRender(); }
    });
}
/* โอกาสชนะโดยประมาณ: ราคาก่อนแข่ง (ถ้ามี) + สกอร์ + เวลาที่เหลือ (แบบจำลอง Poisson ไม่คิดใบแดง) */
function fbPoisson(l) {
    var out = [Math.exp(-l)], k;
    for (k = 1; k <= 8; k++) { out[k] = out[k - 1] * l / k; }
    return out;
}
function fbOutcome(lh, la, diff) {
    var h = fbPoisson(lh), a = fbPoisson(la), i, j, p, w = 0, d = 0, l = 0;
    for (i = 0; i < h.length; i++) {
        for (j = 0; j < a.length; j++) {
            p = h[i] * a[j];
            if (diff + i - j > 0) { w += p; } else if (diff + i - j < 0) { l += p; } else { d += p; }
        }
    }
    return [w / (w + d + l), d / (w + d + l), l / (w + d + l)];
}
function fbChance(m) {
    var total = 2.7, share = 0.54, o = m.odds, sum, target, s, r, gap, best = 99, i;
    if (o) {
        sum = 1 / o.h + 1 / o.d + 1 / o.a;
        target = (1 / o.h - 1 / o.a) / sum;
        for (i = 10; i <= 90; i++) {
            s = i / 100; r = fbOutcome(total * s, total * (1 - s), 0); gap = Math.abs(r[0] - r[2] - target);
            if (gap < best) { best = gap; share = s; }
        }
        if (m.state === "pre") { return [1 / o.h / sum, 1 / o.d / sum, 1 / o.a / sum]; }
    }
    var min = m.status === "STATUS_HALFTIME" ? 45 : (parseInt(m.clock, 10) || 0), left = Math.max(2, 95 - min) / 95;
    return fbOutcome(total * share * left, total * (1 - share) * left, m.home.score - m.away.score);
}
function fbFormHtml(s) {
    var i, c, html = "";
    for (i = 0; i < s.length; i++) {
        c = s.charAt(i);
        html += '<i class="fb-f ' + (c === "W" ? "w" : (c === "L" ? "l" : "d")) + '">' + (c === "W" ? "ช" : (c === "L" ? "พ" : "ส")) + "</i>";
    }
    return html || '<span class="mu">ไม่มีข้อมูล</span>';
}
function fbPair(label, a, b) { return '<tr><td class="l"><b>' + a + '</b></td><td class="mu">' + label + '</td><td class="r"><b>' + b + "</b></td></tr>"; }
function fbMoreHtml(m) {
    var html = "", o = m.odds, d = fb.detail[m.id], p, h, a, i, form, t, x, y;
    if (m.state === "in") {
        p = fbChance(m); h = Math.round(p[0] * 100); a = Math.round(p[2] * 100);
        html += '<div class="fb-t">โอกาสชนะ <span class="mu">(ประเมินจาก' + (o ? "ราคาก่อนแข่ง + " : "") + 'สกอร์และเวลา)</span></div>' +
                '<div class="fb-prob"><i style="width:' + h + "%;background:" + m.home.color + ';"></i><i style="width:' + (100 - h - a) + '%;background:#b8bec7;"></i><i style="width:' + a + "%;background:" + m.away.color + ';"></i></div>' +
                '<table class="fb-pair">' + '<tr><td class="l">' + fbLogo(m.home) + " " + escHtml(m.home.name) + " " + h + '%</td><td>เสมอ ' + (100 - h - a) + '%</td><td class="r">' + fbLogo(m.away) + " " + escHtml(m.away.name) + " " + a + "%</td></tr></table>";
    }
    html += '<div class="fb-t">อัตราต่อรอง <span class="mu">(ทศนิยม' + (m.state === "in" ? " · อาจเป็นราคาก่อนแข่ง" : "") + (o && o.by ? " · " + escHtml(o.by) : "") + ")</span></div>";
    html += o ? '<table class="fb-odds"><tr><td>เหย้าชนะ<br><b>' + o.h.toFixed(2) + "</b></td><td>เสมอ<br><b>" + o.d.toFixed(2) + "</b></td><td>เยือนชนะ<br><b>" + o.a.toFixed(2) + "</b></td></tr></table>" :
                '<div class="mu">ยังไม่มีข้อมูล</div>';
    if (m.state !== "pre") { return html; }
    if (!d || !d.done) { html += '<div class="mu fb-t">' + (d && d.failed ? "ดึงฟอร์มและ H2H ไม่ได้ จะลองใหม่" : "กำลังโหลดฟอร์มและ H2H...") + "</div>"; }
    form = d && d.done ? d.form : ["", ""];
    x = form[0] || m.home.form.slice(-5); y = form[1] || m.away.form.slice(-5);
    html += '<div class="fb-t">ฟอร์ม 5 นัดหลังสุด <span class="mu">(ช ชนะ · ส เสมอ · พ แพ้' + (form[0] && form[1] ? " · ใหม่สุดอยู่ขวา" : "") + ')</span></div>' +
            '<table class="fb-pair"><tr><td class="l">' + fbFormHtml(x) + '</td><td class="r">' + fbFormHtml(y) + "</td></tr></table>";
    t = fbLiveTable(m.slug); x = fbRowOf(t, m.home.id); y = fbRowOf(t, m.away.id);
    if (x && y) {
        html += '<div class="fb-t">สถิติรวมฤดูกาลนี้</div><table class="fb-pair">' +
                fbPair("ชนะ-เสมอ-แพ้", x.w + "-" + x.d + "-" + x.l, y.w + "-" + y.d + "-" + y.l) +
                fbPair("คะแนน", x.pts, y.pts) + fbPair("ประตูได้", x.gf, y.gf) + fbPair("ประตูเสีย", x.ga, y.ga) + "</table>";
    }
    html += '<div class="fb-t">Head to head (เจอกันล่าสุด)</div>';
    if (d && d.done && d.h2h.length) {
        for (i = 0; i < d.h2h.length; i++) {
            var when = new Date(d.h2h[i].when);
            html += '<div class="fb-h2h"><span class="mu">' + when.getDate() + " " + THAI_MONTHS_SHORT[when.getMonth()] + " " + (when.getFullYear() + 543) + "</span> " + fbLogoBy(m.slug, d.h2h[i].hid, d.h2h[i].hn) + " " + escHtml(d.h2h[i].hn) + " " + escHtml(d.h2h[i].hs) + " - " + escHtml(d.h2h[i].as) + " " +
                    escHtml(d.h2h[i].an) + " " + fbLogoBy(m.slug, d.h2h[i].aid, d.h2h[i].an) + "</div>";
        }
    } else { html += '<div class="mu">' + (d && d.done ? "ไม่มีข้อมูล" : "-") + "</div>"; }
    return html;
}
function fbCountdown(t) {
    var left = Math.round((t - fbNow()) / 60000);
    if (left <= 0 || left >= 24 * 60) { return ""; }
    return " · อีก " + (left >= 60 ? Math.floor(left / 60) + " ชม. " : "") + (left % 60) + " นาที";
}

/* ---------- settings ---------- */
function fbOption(checked, click, label, extra) {
    return '<label class="fb-opt"><input type="checkbox"' + (checked ? ' checked="checked"' : "") + ' onclick="' + click + '">' + escHtml(label) +
           (extra ? ' <span class="mu" style="font-size:0.8rem;">· ' + escHtml(extra) + "</span>" : "") + "</label>";
}
function fbRenderSettings() {
    var i, j, g, s, text, html = "";
    for (i = 0; i < FB_GROUPS.length; i++) {
        g = FB_GROUPS[i]; text = "";
        if (fbCfg.groups[g.id]) {
            var total = 0, failed = 0, loaded = 0;
            for (j = 0; j < g.slugs.length; j++) {
                s = fb.src[g.slugs[j]];
                if (s && s.text) { loaded++; if (s.text.indexOf("ไม่ได้") !== -1) { failed++; } else { total += parseInt(s.text, 10) || 0; } }
            }
            text = !loaded ? "กำลังโหลด..." : (failed === loaded ? "ดึงข้อมูลไม่ได้" : (total ? total + " คู่" : "ยังไม่มีคู่แข่ง"));
        }
        html += fbOption(fbCfg.groups[g.id], "fbToggleGroup('" + g.id + "')", g.name, text) + fbPickHtml(g);
    }
    html += fbOption(fbCfg.groups.tennis, "fbToggleTennis()", "\uD83C\uDFBE เทนนิส · นักกีฬาไทย", fbCfg.groups.tennis && (fb.tn.failed.atp && fb.tn.failed.wta) ? "ดึงข้อมูลไม่ได้" : "");
    html = fbFavSummary() + html;
    html += '<div class="fb-head">แจ้งเตือนเพิ่มเติม</div>' + fbOption(fbCfg.yellow, "fbToggleOpt('yellow')", "ใบเหลือง") + fbOption(fbCfg.subs, "fbToggleOpt('subs')", "เปลี่ยนตัว");
    html += '<div class="fb-head">เสียงเอฟเฟกต์ (เริ่มเกม · จบครึ่ง · หมดเวลา · ประตู)</div>' + fbOption(fbCfg.sound, "fbToggleSound()", "เปิดเสียง") +
            '<div class="fb-vol">ระดับเสียง <input type="range" min="0" max="100" step="10" value="' + fbCfg.vol + '" onchange="fbSetVolume(this.value)"> <b>' + fbCfg.vol + '%</b></div>' +
            '<div class="actions"><button type="button" class="btn" onclick="fbTest(\'kickoff\')">ลองเริ่มเกม</button><button type="button" class="btn" onclick="fbTest(\'half\')">ลองจบครึ่ง</button>' +
            '<button type="button" class="btn" onclick="fbTest(\'full\')">ลองหมดเวลา</button><button type="button" class="btn" onclick="fbTest(\'goal\')">ลองประตู</button></div>';
    if (fb.setHtml !== html) { fb.setHtml = html; setHtml("fb-leagues", html); }
}
function fbSave() { savePref(FB_KEY, JSON.stringify(fbCfg)); }
function fbToggleGroup(id) {
    fbCfg.groups[id] = !fbCfg.groups[id]; fbSave();
    var i, q = [];
    for (i = 0; i < fb.queue.length; i++) { if (fb.queue[i].ext || (fbGroupOf(fb.queue[i].m.slug) && fbCfg.groups[fbGroupOf(fb.queue[i].m.slug).id])) { q.push(fb.queue[i]); } }
    fb.queue = q;
    /* a re-selected league starts from a clean slate so old events are not replayed */
    var g, j, k, mid;
    for (j = 0; j < FB_GROUPS.length; j++) { if (FB_GROUPS[j].id === id) { g = FB_GROUPS[j]; } }
    fb.favNext = {};
    for (j = 0; j < FB_GROUPS.length; j++) {   /* เลือกประเทศใหม่ ถ้วยยุโรปต้องกรองใหม่ด้วย */
        if (FB_GROUPS[j] !== g && !(g.top && FB_GROUPS[j].clubs)) { continue; }
        for (k = 0; k < FB_GROUPS[j].slugs.length; k++) { delete fb.src[FB_GROUPS[j].slugs[k]]; }
        for (mid in fb.matches) { if (fbGroupOf(fb.matches[mid].slug) === FB_GROUPS[j]) { delete fb.matches[mid]; delete fb.seen[mid]; delete fb.sum[mid]; } }
    }
    fbRender();
}
function fbToggleOpt(name) { fbCfg[name] = !fbCfg[name]; fbSave(); fbRender(); }
/* เปิดเน็ตกลับมา: ให้ดึงทุกอย่างใหม่ทันทีรอบเดียว (ข้อมูลเก่าที่จำไว้ยังแสดงอยู่) */
function fbRefreshNow() {
    var k;
    if (!fbCfg.on) { return; }
    for (k in fb.src) { fb.src[k].next = 0; }
    for (k in fb.table) { fb.table[k].next = 0; }
    for (k in fb.tn.next) { fb.tn.next[k] = 0; }
    fb.fileAt = 0; fb.favNext = {}; fb.busy = false;
}
function fbStart() {
    fb.gen++; fb.src = {}; fb.seen = {}; fb.sum = {}; fb.queue = []; fb.busy = false; fb.detail = {}; fb.extra = {}; fb.favNext = {};
    tnReset();
    var slug;
    for (slug in fb.table) { fb.table[slug].next = 0; }
    if (!fb.timer) { fb.timer = setInterval(fbTick, 500); }
}
function fbStop() {
    fb.gen++; fb.queue = [];
    fbCloseDetail();
    if (fb.timer) { clearInterval(fb.timer); fb.timer = null; }
    fbHideAlert();
}
function toggleFootball() {
    stayOnPage(function () { fbCfg.on = !fbCfg.on; appState.fbOn = fbCfg.on; });
    fbSave();
    $("sw-fb").className = "sw" + (fbCfg.on ? " on" : "");
    if (fbCfg.on) { fbStart(); fbRender(); } else { fbStop(); }
    layoutPager(window.innerWidth, window.innerHeight);
    sportsSync();
}
/* หน้าต่างเลือกกีฬา: เปิดจากเมนูและหน้าผลบอล · ปิดแล้วอยู่หน้าเดิม */
function sportsSync() {
    $("sw-sports").className = "sw" + (fbCfg.on ? " on" : "");
    $("sports-body").style.display = fbCfg.on ? "block" : "none";
}
function openSports() {
    sportsSync();
    fbRender();
    $("sports-pop").style.display = "block";
    $("sports-pop").scrollTop = 0;
}
function closeSports() { $("sports-pop").style.display = "none"; }
function initFootball() {
    try {
        var c = JSON.parse(loadPref(FB_KEY, "null")), k;
        if (c) {
            fbCfg.on = !!c.on; fbCfg.sound = !!c.sound; if (typeof c.vol === "number") { fbCfg.vol = c.vol; } fbCfg.yellow = c.yellow !== false; fbCfg.subs = c.subs !== false;
            for (k in fbCfg.groups) { if (c.groups && typeof c.groups[k] === "boolean") { fbCfg.groups[k] = c.groups[k]; } }
            if (c.fav && typeof c.fav === "object") { fbCfg.fav = c.fav; }
            if (c.cols >= 1 && c.cols <= 3) { fbCfg.cols = c.cols; }
        }
        fb.matches = JSON.parse(loadPref(FB_CACHE_KEY, "null")) || {};
        for (k in fb.matches) { fbFixColors(fb.matches[k]); }
    } catch (e) { fb.matches = {}; }
    try { fb.table = JSON.parse(loadPref(FB_TABLE_KEY, "null")) || {}; fb.teams = JSON.parse(loadPref(FB_TEAMS_KEY, "null")) || {}; }
    catch (e2) { fb.table = {}; fb.teams = {}; }
    try { fb.scorers = JSON.parse(loadPref(FB_SCORERS_KEY, "null")) || {}; } catch (e3) { fb.scorers = {}; }
    appState.fbOn = fbCfg.on;
    $("sw-fb").className = "sw" + (fbCfg.on ? " on" : "");
    if (fbCfg.on) { fbStart(); fbRender(); }
}

/* ---------- momentum: estimated from what changed between refreshes ---------- */
function fbStats(list) {
    var out = {}, i;
    for (i = 0; list && i < list.length; i++) { out[list[i].name] = parseFloat(list[i].displayValue) || 0; }
    return out;
}
function fbMomentum(m, old) {
    m.mom = (old && old.mom) || [];
    if (!old || old.state !== "in" || m.state !== "in" || m.status === "STATUS_HALFTIME" || !old.home.stats) { return; }
    function gain(side, name) { return Math.max(0, (m[side].stats[name] || 0) - (old[side].stats[name] || 0)); }
    function push(side) { return gain(side, "totalShots") * 2 + gain(side, "shotsOnTarget") * 2 + gain(side, "wonCorners") * 1.5; }
    var poss = m.home.stats.possessionPct, v = (push("home") - push("away")) / 5 + (poss ? (poss - 50) / 100 : 0);
    var min = parseInt(m.clock, 10), last = m.mom[m.mom.length - 1];
    if (!min) { return; }
    v = Math.round(Math.max(-1, Math.min(1, v)) * 100) / 100;
    if (last && last[0] === min) { if (Math.abs(v) > Math.abs(last[1])) { last[1] = v; } }
    else { m.mom.push([min, v]); }
    if (m.mom.length > 130) { m.mom.shift(); }
}
/* FM style strip: bars above the line = home side on top, below = away side */
function fbMomentumHtml(m) {
    var list = m.mom || [], i, v, h, span = 90, bars = "", recent = 0, n = 0, text;
    if (list.length && list[list.length - 1][0] > 90) { span = 120; }
    for (i = 0; i < list.length; i++) {
        v = list[i][1]; h = Math.max(4, Math.round(Math.abs(v) * 48));
        bars += '<i style="left:' + ((list[i][0] - 1) * 100 / span).toFixed(2) + "%;width:" + (100 / span).toFixed(2) + "%;height:" + h + "%;" +
                (v >= 0 ? "bottom:50%;background:" + m.home.color : "top:50%;background:" + m.away.color) + ';"></i>';
    }
    for (i = Math.max(0, list.length - 8); i < list.length; i++) { recent += list[i][1]; n++; }
    if (!n) { text = "กำลังเก็บข้อมูลโมเมนตัม..."; }
    else if (Math.abs(recent / n) < 0.12) { text = "ช่วงล่าสุด: สูสี"; }
    else { text = "ช่วงล่าสุด: " + fbLogo(recent > 0 ? m.home : m.away) + " " + escHtml((recent > 0 ? m.home : m.away).name) + " ได้เปรียบ"; }
    return '<div class="fb-mom">' + bars + '<u></u></div><div class="fb-sub">' + text + ' <span class="mu">(ประเมิน)</span></div>';
}

/* ---------- big panel where the forecast strip is: football alert > rain > live score ---------- */
function bigLive() {
    var d = new Date(), id, m, g, list = [];
    if (!appState.fbOn || d.getMinutes() % CFG.liveScoreEveryMin !== 3 % CFG.liveScoreEveryMin || d.getSeconds() >= 10) { return ""; }
    for (id in fb.matches) { m = fb.matches[id]; g = fbGroupOf(m.slug); if (m.state === "in" && g && fbCfg.groups[g.id]) { list.push(m); } }
    if (!list.length) { return ""; }
    list.sort(function (a, b) { return a.id < b.id ? -1 : 1; });
    m = list[Math.floor(d.getMinutes() / CFG.liveScoreEveryMin) % list.length];
    fb.liveColors = [m.home.color, m.away.color];
    return fbRow([fbCell("fb-lg", fbLogoRank(m, m.home, false)), fbCell("fb-mid", '<span class="fb-num">' + fbScore(m) + '</span> <span class="fb-clk">' +
           escHtml(m.status === "STATUS_HALFTIME" ? "พักครึ่ง" : m.clock) + "</span>"), fbCell("fb-lg", fbLogoRank(m, m.away, true))], false) + fbMomentumHtml(m);
}
function bigLiveDue() {
    var d = new Date();
    return appState.fbOn && d.getMinutes() % CFG.liveScoreEveryMin === 3 % CFG.liveScoreEveryMin && d.getSeconds() < 10;
}
/* มีแมตช์ ESPN ที่กำลังแข่งในกลุ่มที่เปิดอยู่ */
function fbLiveNow() {
    var id, m, g;
    for (id in fb.matches) {
        m = fb.matches[id];
        g = fbGroupOf(m.slug);
        if (m.state === "in" && g && fbCfg.groups[g.id]) { return true; }
    }
    return false;
}
/* แจ้งเตือนบอลไทยเข้าคิวเดียวกับ ESPN: แสดงในแถบใหญ่เดียวกัน (ext = ข้อความจากบอลไทย) */
function fbPushThai(kind, text) {
    var item = { kind: kind, m: null, ev: null, ext: true, text: text }, i = 0;
    if (kind === "tgoal") {
        while (i < fb.queue.length && (fb.queue[i].kind === "goal" || fb.queue[i].kind === "tgoal")) { i++; }
        fb.queue.splice(i, 0, item);
    } else { fb.queue.push(item); }
    if (fb.queue.length > 15) { fb.queue.length = 15; }
}
/* แจ้งเตือนฝนเข้าคิวแถบเดียวกับกีฬา: priority แรก (อยู่หน้าผลกีฬาทุกตัว) */
function fbPushRain(text) {
    var item = { kind: "rain", m: null, ev: null, ext: true, text: text }, i = 0;
    while (i < fb.queue.length && fb.queue[i].kind === "rain") { i++; }
    fb.queue.splice(i, 0, item);
    if (fb.queue.length > 15) { fb.queue.length = 15; }
}
function bigRender() {
    var html = "", kind = "", live;
    appState.bigAlertOn = !!fb.current;
    syncHomeMerge();
    if (fb.current) { kind = "alert"; html = fbBarHtml(fb.current.item); }
    else if (bigLiveDue() && $("slots").innerHTML.indexOf("rainslot") === -1) {   /* เช็กเวลาก่อน ไม่อ่าน DOM ทุก 0.5 วิ */
        live = bigLive(); if (live) { kind = "live"; html = live; }
    }
    if (html === (appState.bigHtml || "")) { return; }
    appState.bigHtml = html;
    var ids = [["big-panel", "slots"], ["fc-big", "fc-slots"]], i, el;
    for (i = 0; i < 2; i++) {
        el = $(ids[i][0]);
        el.innerHTML = html;
        el.style.display = html ? "block" : "none";
        $(ids[i][1]).style.display = html ? "none" : "";
        if (kind !== "alert") { el.className = "card big-panel fb-bar fb-one fb-live"; el.removeAttribute("style"); el.style.display = html ? "block" : "none"; }
        if (kind === "live") { el.style.borderLeftColor = fb.liveColors[0]; el.style.borderRightColor = fb.liveColors[1]; }
    }
    fbRelayout();
    if (kind === "alert") { fbPaint(fb.current.item, false); }
}
/* size the clock for the widest digits, so a later minute never gets clipped */
function fbRelayout() {
    var a = $("clock"), b = $("fc-clock"), ha = a.innerHTML, hb = b.innerHTML;
    function wide(h) { return h.replace(/^\d\d/, "00").replace(/\d\d$/, "00"); }
    a.innerHTML = wide(ha); b.innerHTML = wide(hb);
    layoutPage();
    if (appState.fullClock) { layoutFullClock(); }   /* v80: แบ่งจอครึ่งต่อครึ่งตอนมีแจ้งเตือนกีฬา */
    a.innerHTML = ha; b.innerHTML = hb;
}

/* ---------- sound effects (generated, no files) ---------- */
var fbAudio = null;
function fbUnlock(force) {
    if (force !== true && !fbCfg.sound && !chimeCfg.on) { return; }
    var C = window.AudioContext || window.webkitAudioContext;
    if (!C) { return; }
    try {
        if (!fbAudio) { fbAudio = new C(); }
        if (fbAudio.state === "suspended" && fbAudio.resume) { fbAudio.resume(); }
        var s = fbAudio.createBufferSource();
        s.buffer = fbAudio.createBuffer(1, 1, 22050);
        s.connect(fbAudio.destination);
        if (s.start) { s.start(0); } else { s.noteOn(0); }
    } catch (e) {}
}
/* vol: 0-100, ถ้าไม่ส่งมาใช้ระดับเสียงบอล */
function fbGain(at, dur, level, vol) {
    var g = fbAudio.createGain ? fbAudio.createGain() : fbAudio.createGainNode(), v = Math.max(0.0001, level * (vol === undefined ? fbCfg.vol : vol) / 100);
    g.gain.setValueAtTime(0.0001, at);
    g.gain.linearRampToValueAtTime(v, at + Math.min(0.04, dur / 3));
    g.gain.setValueAtTime(v, at + dur * 0.7);
    g.gain.linearRampToValueAtTime(0.0001, at + dur);
    g.connect(fbAudio.destination);
    return g;
}
function fbPlay(node, at, dur) {
    if (node.start) { node.start(at); node.stop(at + dur); } else { node.noteOn(at); node.noteOff(at + dur); }
}
function fbTone(freq, at, dur, level, type, vol) {
    var o = fbAudio.createOscillator();
    o.type = type || "sine";
    o.frequency.value = freq;
    o.connect(fbGain(at, dur, level, vol));
    fbPlay(o, at, dur);
}
function fbWhistle(at, dur) { fbTone(2750, at, dur, 0.35); fbTone(2900, at, dur, 0.35); }
function fbCrowd(at, dur) {
    var len = Math.floor(fbAudio.sampleRate * dur), buf = fbAudio.createBuffer(1, len, fbAudio.sampleRate), data = buf.getChannelData(0), i, last = 0;
    for (i = 0; i < len; i++) { last = last * 0.85 + (Math.random() * 2 - 1) * 0.15; data[i] = last * 4; }
    var s = fbAudio.createBufferSource();
    s.buffer = buf;
    s.connect(fbGain(at, dur, 0.7));
    fbPlay(s, at, dur);
}
function fbSound(kind, test) {
    if (kind === "tgoal") { kind = "goal"; }   /* บอลไทยประตู ใช้เสียงเดียวกับ ESPN */
    if (!fbCfg.sound || !fbAudio || !fbCfg.vol) { return; }
    if (!test && chimeCfg.muteFb && !chimeInHours(new Date())) { return; }
    try {
        var t = fbAudio.currentTime + 0.05;
        if (kind === "kickoff") { fbWhistle(t, 0.7); }
        else if (kind === "half") { fbWhistle(t, 0.35); fbWhistle(t + 0.5, 0.7); }
        else if (kind === "full") { fbWhistle(t, 0.3); fbWhistle(t + 0.45, 0.3); fbWhistle(t + 0.9, 1.1); }
        else if (kind === "goal") {
            fbCrowd(t, 3);
            fbTone(523, t, 0.18, 0.3, "square"); fbTone(659, t + 0.2, 0.18, 0.3, "square"); fbTone(784, t + 0.4, 0.5, 0.3, "square");
        }
    } catch (e) {}
}
function fbToggleSound() { fbCfg.sound = !fbCfg.sound; fbSave(); fbUnlock(); fbRender(); }
function fbSetVolume(v) { fbCfg.vol = parseInt(v, 10) || 0; fbSave(); fbRender(); }
function fbTest(kind) {
    if (!fbCfg.sound) { fbCfg.sound = true; fbSave(); fbRender(); }
    fbUnlock();
    if (!fbCfg.on) { fbSound(kind, true); return; }   /* alerts are switched off: sound only */
    var team = function (id, name, color) { return { id: id, name: name, full: name, abbr: name.substr(0, 3).toUpperCase(), color: color, alt: "#ffffff", logo: "", score: 0, stats: {} }; };
    var m = { id: "test", slug: "test", home: team("1", "Home", "#C62828"), away: team("2", "Away", "#1565C0"), events: [] };
    m.home.score = 1; m.home.testRank = 1; m.away.testRank = 5;
    fb.queue.unshift({ kind: kind, m: m, test: true, ev: kind === "goal" ? { kind: kind, team: "1", min: "23'", who: "ทดสอบ ประตู", note: "" } : null });
    if (fb.current) { fb.current.start = 0; fb.current.steady = true; }   /* show it now */
}
/* browsers only allow sound after a touch */
document.addEventListener("touchend", fbUnlock, false);
document.addEventListener("click", fbUnlock, false);

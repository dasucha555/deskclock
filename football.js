/* football.js — ผลบอลและการแจ้งเตือน (รายชื่อลีกอยู่ใน data.js ส่วนที่ 2) */
/* ===================== Added: football (ESPN public JSON, unofficial) ===================== */
/* Strict ES5, same as the rest of the page */
var FB_KEY = KEY_PREFIX + "fb", FB_CACHE_KEY = KEY_PREFIX + "fb_cache";
var FB_API = "https://site.api.espn.com/apis/site/v2/sports/soccer/";
var fbCfg = { on: false, groups: { eng: true, ger: false, ita: false, esp: false, tha: true }, yellow: true, subs: true, sound: false, vol: 60 };
var fb = { matches: {}, src: {}, seen: {}, sum: {}, queue: [], current: null, busy: false, timer: null, filter: "all", open: {}, gen: 0 };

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
             color: col, alt: alt, logo: t.logo || "", score: parseInt(c.score, 10) || 0, stats: fbStats(c.statistics) };
}
/* A logo is always shown: club colour + short name sits under the image in case it is missing */
function fbLogo(t) {
    var img = "";
    if (t.logo) {
        var small = t.logo.replace(/^https:\/\/a\.espncdn\.com(\/i\/.*)$/, "https://a.espncdn.com/combiner/i?img=$1&w=96&h=96");
        img = '<img alt="" src="' + escHtml(small) + '" data-full="' + escHtml(t.logo) + '" onerror="fbImgError(this)">';
    }
    return '<span class="fb-logo" style="background:' + t.color + ";color:" + fbInk(t.color) + ';"><i>' + escHtml(t.abbr) + "</i>" + img + "</span>";
}
function fbImgError(img) {
    var full = img.getAttribute("data-full");
    if (full && img.src !== full) { img.removeAttribute("data-full"); img.src = full; }
    else if (img.parentNode) { img.parentNode.removeChild(img); }
}
function fbEventFrom(d) {
    var type = (d.type && d.type.text) || "", who = d.athletesInvolved && d.athletesInvolved[0], kind = "";
    if (d.redCard) { kind = "red"; } else if (d.yellowCard) { kind = "yellow"; } else if (d.scoringPlay) { kind = "goal"; }
    if (!kind || d.shootout) { return null; }
    return { kind: kind, team: String(d.team && d.team.id), min: (d.clock && d.clock.displayValue) || "", who: who ? who.displayName : "",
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
             note: type.shortDetail || "", home: fbTeam(a), away: fbTeam(b), events: events, at: fbNow() });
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
    if (kind === "goal") {   /* goals jump ahead of cards and substitutions */
        var i = 0;
        while (i < fb.queue.length && fb.queue[i].kind === "goal") { i++; }
        fb.queue.splice(i, 0, item);
    } else { fb.queue.push(item); }
    if (fb.queue.length > 15) { fb.queue.length = 15; }
}
function fbEventKey(e) { return e.kind + "|" + e.team + "|" + e.min + "|" + e.who; }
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
    function half(t, cls) { return '<td class="fb-half ' + cls + '" style="background:' + t.color + ';">' + fbLogo(t) + "</td>"; }
    return '<table class="fb-row fb-split"><tr>' + half(m.home, "l") + fbCell("fb-mid", mid) + half(m.away, "r") + "</tr></table>";
}
function fbSurname(n) { var i = n.indexOf(" "); return i < 0 ? n : n.substr(i + 1); }
function fbIsSplit(kind) { return kind === "kickoff" || kind === "half" || kind === "full"; }
function fbBarHtml(item) {
    var m = item.m, e = item.ev;
    if (fbIsSplit(item.kind)) {
        var mark = item.kind === "kickoff" ? "\u25B6" : (item.kind === "half" ? "\u23F8" : "\uD83C\uDFC1");
        return fbSplitHtml(m, '<span class="fb-ico">' + mark + '</span> <span class="fb-num">' + fbScore(m) + "</span>");
    }
    var side = fbSide(m, e.team), away = side === m.away;
    var icon = item.kind === "yellow" ? '<span class="fb-card y"></span>' : (item.kind === "red" ? '<span class="fb-card r"></span>' :
               (item.kind === "goal" ? "\u26BD" : (item.kind === "miss" ? "\u274C" : "\uD83D\uDD04")));
    var who = escHtml(e.who || side.name);
    if (item.kind === "sub" && e.off) {   /* two names on one line: surnames only */
        who = '<span class="fb-in">\u25B2' + escHtml(fbSurname(e.who || side.name)) + '</span> <span class="fb-out">\u25BC' + escHtml(fbSurname(e.off)) + "</span>";
    }
    if (item.kind === "goal" && e.note) { who += " <small>(" + escHtml(e.note === "เข้าประตูตัวเอง" ? "เข้าตัวเอง" : e.note) + ")</small>"; }
    var cells = [fbCell("fb-min", escHtml(e.min)), fbCell("fb-lg", fbLogo(side)), fbCell("fb-ico", icon), fbCell("fb-who", "<div>" + who + "</div>")];
    if (item.kind === "goal") { cells.push(fbCell("fb-num", fbScore(m))); }
    return fbRow(cells, away);
}
function fbPaint(item, flashOn) {
    var m = item.m, side = item.ev ? fbSide(m, item.ev.team) : null, goal = item.kind === "goal";
    var flash = fbColorGap(side ? side.color : "#000000", "#ffffff") < 100 ? "#111111" : "#ffffff";   /* white kits flash against black */
    var bg = goal ? (flashOn ? flash : side.color) : "";
    var els = [$("big-panel"), $("fc-big"), $("fb-page-alert")], i, s;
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
    bigRender();
}
function fbAlertTick() {
    var now = fbNow(), c = fb.current;
    if (c) {
        var age = now - c.start;
        if (c.item.kind === "goal" && !c.steady) {
            c.flip = age < 8000 && !c.flip;   /* team colour <-> white every half second for 8 s */
            fbPaint(c.item, c.flip);
            if (age >= 8000) { c.steady = true; }
        }
        if (age < (fb.queue.length ? 10000 : 30000)) { return; }
    }
    if (!fb.queue.length) { if (c) { fbHideAlert(); } return; }
    var item = fb.queue.shift(), html = fbBarHtml(item);
    fb.current = { item: item, start: now, steady: false };
    $("fb-page-alert").innerHTML = html; $("fb-page-alert").style.display = "block";
    bigRender();
    fbPaint(item, false);
    fbSound(item.kind);
}

/* ---------- loading ---------- */
function fbActiveSources() {
    var i, j, g, out = [];
    for (i = 0; i < FB_GROUPS.length; i++) {
        g = FB_GROUPS[i];
        if (!fbCfg.groups[g.id]) { continue; }
        for (j = 0; j < g.slugs.length; j++) { out.push({ slug: g.slugs[j], only: g.only || "" }); }
    }
    return out;
}
/* every 30 s while a match is on or about to start, otherwise every 10 minutes */
function fbInterval(slug) {
    var id, m, now = fbNow(), wait = 10 * 60000;
    for (id in fb.matches) {
        m = fb.matches[id];
        if (m.slug === slug && (m.state === "in" || (m.state === "pre" && m.time - now < 60000 && now - m.time < 3 * 3600000))) { return 30000; }
        if (m.slug === slug && m.state === "pre" && m.time > now) { wait = Math.min(wait, Math.max(30000, m.time - now)); }
    }
    return wait;
}
function fbLoadBoard(source) {
    var gen = fb.gen, s = fb.src[source.slug] || (fb.src[source.slug] = { next: 0, text: "" });
    fb.busy = true;
    xhrGet(FB_API + source.slug + "/scoreboard", 20000, function (data) {
        fb.busy = false;
        if (gen !== fb.gen) { return; }
        var list = (data && data.events) || [], i, m, t, n = 0, old;
        try {
            for (i = 0; i < list.length; i++) {
                m = fbParseMatch(list[i], source.slug);
                if (!m) { continue; }
                t = source.only;
                if (t && m.home.full.indexOf(t) === -1 && m.away.full.indexOf(t) === -1) { continue; }
                old = fb.matches[m.id];
                fbMomentum(m, old);
                fbCompare(m, old);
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
    xhrGet(FB_API + m.slug + "/summary?event=" + m.id, 20000, function (data) {
        fb.busy = false;
        if (gen !== fb.gen) { return; }
        try { fbReadSummary(fb.matches[m.id] || m, data, s); } catch (e) {}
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
        ev = { kind: kind, team: String(k.team.id), min: (k.clock && k.clock.displayValue) || "", who: fbName(p[0]), off: kind === "sub" ? fbName(p[1]) : "", note: "" };
        key = String(k.id || fbEventKey(ev));
        if (s.seen[key]) { continue; }
        s.seen[key] = 1;
        if (!fresh) { fbPush(kind, m, ev); }
    }
}
function fbName(p) { if (!p) { return ""; } var a = p.athlete || p; return a.displayName || ""; }
function fbTick() {
    if (!fbCfg.on) { return; }
    fbAlertTick();
    bigRender();
    if (fb.busy) { return; }
    var now = fbNow(), list = fbActiveSources(), i, id, m, s;
    for (i = 0; i < list.length; i++) {
        s = fb.src[list[i].slug];
        if (!s || now >= s.next) { fbLoadBoard(list[i]); return; }
    }
    for (id in fb.matches) {
        m = fb.matches[id];
        if (m.state !== "in") { continue; }
        s = fb.sum[id] || (fb.sum[id] = { next: 0, seen: null });
        if (now >= s.next) { s.next = now + 60000; fbLoadSummary(m); return; }
    }
}

/* ---------- cache: keeps results for 2 days ---------- */
function fbSaveCache() {
    var id, m, now = fbNow();
    for (id in fb.matches) {
        m = fb.matches[id];
        if ((m.state === "post" && now - m.time > 48 * 3600000) || (m.state !== "post" && now - m.at > 24 * 3600000) ||
            (m.state === "in" && now - m.at > 3 * 3600000)) { delete fb.matches[id]; delete fb.seen[id]; delete fb.sum[id]; }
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
function fbWhen(t) {
    var d = new Date(t), today = dateKey(new Date()), k = dateKey(d);
    var day = k === today ? "วันนี้" : (k === dateKey(dateAdd(new Date(), 1)) ? "พรุ่งนี้" : d.getDate() + " " + THAI_MONTHS_SHORT[d.getMonth()]);
    return day + " " + padZero(d.getHours()) + ":" + padZero(d.getMinutes());
}
function fbMatchHtml(m) {
    var pre = m.state === "pre", live = m.state === "in", i, e, side, ev = "";
    var status = pre ? fbWhen(m.time) : (live ? (m.status === "STATUS_HALFTIME" ? "พักครึ่ง" : "● " + m.clock) : (m.status === "STATUS_FULL_TIME" ? "จบแล้ว · ครึ่งแรก " + fbHalfScore(m) : m.note));
    if (fb.open[m.id] === true || (live && fb.open[m.id] !== false)) {
        for (i = 0; i < m.events.length; i++) {
            e = m.events[i]; side = fbSide(m, e.team);
            var parts = [escHtml(e.min), fbLogo(side), e.kind === "goal" ? "\u26BD" : '<span class="fb-card ' + (e.kind === "red" ? "r" : "y") + '"></span>',
                         escHtml(e.who + (e.note ? " (" + e.note + ")" : ""))];
            if (side === m.away) { parts.reverse(); }
            ev += '<div class="' + (side === m.away ? "ev-away" : "ev-home") + '" style="border-color:' + side.color + ';">' + parts.join(" ") + "</div>";
        }
        ev = '<div class="fb-ev">' + (ev || "ยังไม่มีเหตุการณ์") + "</div>";
    }
    if (live || (m.state === "post" && fb.open[m.id] === true)) { ev = fbMomentumHtml(m) + ev; }
    return '<div class="card fb-match" style="border-left-color:' + m.home.color + " !important;border-right-color:" + m.away.color + ' !important;" onclick="fbToggleMatch(\'' + m.id.replace(/\D/g, "") + '\')">' +
           '<div class="fb-line"><span class="fb-h">' + escHtml(m.home.name) + fbLogo(m.home) + '</span><span class="fb-s">' +
           (pre ? "vs" : m.home.score + " - " + m.away.score) + "</span><span>" + fbLogo(m.away) + escHtml(m.away.name) + "</span></div>" +
           '<div class="fb-sub mu">' + escHtml(status) + " · " + escHtml(fbGroupOf(m.slug) ? fbGroupOf(m.slug).name.split(" (")[0] : "") + "</div>" + ev + "</div>";
}
function fbRender() {
    var all = [], id, m, g, i, j, html = "", tabs = "";
    for (id in fb.matches) { m = fb.matches[id]; g = fbGroupOf(m.slug); if (g && fbCfg.groups[g.id]) { all.push(m); } }
    var T = [["all", "ทั้งหมด"], ["in", "สด"], ["post", "ผล"], ["pre", "โปรแกรม"]];
    for (i = 0; i < T.length; i++) { tabs += '<button type="button" class="btn' + (fb.filter === T[i][0] ? " btn-p" : "") + '" onclick="fbSetFilter(\'' + T[i][0] + '\')">' + T[i][1] + "</button>"; }
    var S = [["in", "กำลังแข่ง"], ["post", "ผลการแข่งขัน"], ["pre", "โปรแกรมถัดไป"]];
    for (i = 0; i < S.length; i++) {
        if (fb.filter !== "all" && fb.filter !== S[i][0]) { continue; }
        var rows = [];
        for (j = 0; j < all.length; j++) { if (all[j].state === S[i][0]) { rows.push(all[j]); } }
        if (!rows.length) { continue; }
        rows.sort(S[i][0] === "post" ? function (a, b) { return b.time - a.time; } : function (a, b) { return a.time - b.time; });
        html += '<div class="fb-head">' + S[i][1] + "</div>";
        for (j = 0; j < rows.length; j++) { html += fbMatchHtml(rows[j]); }
    }
    if (!html) { html = '<div class="card fb-match mu" style="border-left-color:#9aa0a6 !important;border-right-color:#9aa0a6 !important;">ยังไม่มีข้อมูลในหมวดนี้</div>'; }
    if (fb.tabsHtml !== tabs) { fb.tabsHtml = tabs; setHtml("fb-tabs", tabs); }
    if (fb.listHtml !== html) { fb.listHtml = html; setHtml("fb-list", html); }   /* avoid reloading logos */
    fbRenderSettings();
}
function fbSetFilter(f) { fb.filter = f; fbRender(); }
function fbToggleMatch(id) {
    var m = fb.matches[id];
    if (!m) { return; }
    fb.open[id] = !(fb.open[id] === true || (m.state === "in" && fb.open[id] !== false));
    fbRender();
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
        html += fbOption(fbCfg.groups[g.id], "fbToggleGroup('" + g.id + "')", g.name, text);
    }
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
    for (i = 0; i < fb.queue.length; i++) { if (fbGroupOf(fb.queue[i].m.slug) && fbCfg.groups[fbGroupOf(fb.queue[i].m.slug).id]) { q.push(fb.queue[i]); } }
    fb.queue = q;
    /* a re-selected league starts from a clean slate so old events are not replayed */
    var g, j, mid;
    for (j = 0; j < FB_GROUPS.length; j++) { if (FB_GROUPS[j].id === id) { g = FB_GROUPS[j]; } }
    for (j = 0; j < g.slugs.length; j++) { delete fb.src[g.slugs[j]]; }
    for (mid in fb.matches) { if (fbGroupOf(fb.matches[mid].slug) === g) { delete fb.matches[mid]; delete fb.seen[mid]; delete fb.sum[mid]; } }
    fbRender();
}
function fbToggleOpt(name) { fbCfg[name] = !fbCfg[name]; fbSave(); fbRender(); }
function fbStart() {
    fb.gen++; fb.src = {}; fb.seen = {}; fb.sum = {}; fb.queue = []; fb.busy = false;
    if (!fb.timer) { fb.timer = setInterval(fbTick, 500); }
}
function fbStop() {
    fb.gen++; fb.queue = [];
    if (fb.timer) { clearInterval(fb.timer); fb.timer = null; }
    fbHideAlert();
}
function toggleFootball() {
    fbCfg.on = !fbCfg.on; fbSave();
    appState.fbOn = fbCfg.on;
    $("sw-fb").className = "sw" + (fbCfg.on ? " on" : "");
    if (fbCfg.on) { fbStart(); fbRender(); } else { fbStop(); }
    layoutPager(window.innerWidth, window.innerHeight);
}
function initFootball() {
    try {
        var c = JSON.parse(loadPref(FB_KEY, "null")), k;
        if (c) {
            fbCfg.on = !!c.on; fbCfg.sound = !!c.sound; if (typeof c.vol === "number") { fbCfg.vol = c.vol; } fbCfg.yellow = c.yellow !== false; fbCfg.subs = c.subs !== false;
            for (k in fbCfg.groups) { if (c.groups && typeof c.groups[k] === "boolean") { fbCfg.groups[k] = c.groups[k]; } }
        }
        fb.matches = JSON.parse(loadPref(FB_CACHE_KEY, "null")) || {};
        for (k in fb.matches) { fbFixColors(fb.matches[k]); }
    } catch (e) { fb.matches = {}; }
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
    else { text = "ช่วงล่าสุด: " + escHtml((recent > 0 ? m.home : m.away).name) + " ได้เปรียบ"; }
    return '<div class="fb-mom">' + bars + '<u></u></div><div class="fb-sub">' + text + ' <span class="mu">(ประเมิน)</span></div>';
}

/* ---------- big panel where the forecast strip is: football alert > rain > news > live score ---------- */
function bigLive() {
    var d = new Date(), id, m, g, list = [];
    if (!appState.fbOn || d.getMinutes() % 5 !== 3 || d.getSeconds() >= 30) { return ""; }
    for (id in fb.matches) { m = fb.matches[id]; g = fbGroupOf(m.slug); if (m.state === "in" && g && fbCfg.groups[g.id]) { list.push(m); } }
    if (!list.length) { return ""; }
    list.sort(function (a, b) { return a.id < b.id ? -1 : 1; });
    m = list[Math.floor(d.getMinutes() / 5) % list.length];
    fb.liveColors = [m.home.color, m.away.color];
    return fbRow([fbCell("fb-lg", fbLogo(m.home)), fbCell("fb-mid", '<span class="fb-num">' + fbScore(m) + '</span> <span class="fb-clk">' +
           escHtml(m.status === "STATUS_HALFTIME" ? "พักครึ่ง" : m.clock) + "</span>"), fbCell("fb-lg", fbLogo(m.away))], false) + fbMomentumHtml(m);
}
function bigRender() {
    var html = "", kind = "", live;
    if (appState.fbOn && fb.current) { kind = "alert"; html = fbBarHtml(fb.current.item); }
    else if ($("slots").innerHTML.indexOf("rainslot") === -1) {
        if (appState.bigNews) { kind = "news"; html = appState.bigNews; }
        else { live = bigLive(); if (live) { kind = "live"; html = live; } }
    }
    if (html === (appState.bigHtml || "")) { return; }
    appState.bigHtml = html;
    var ids = [["big-panel", "slots"], ["fc-big", "fc-slots"]], i, el;
    for (i = 0; i < 2; i++) {
        el = $(ids[i][0]);
        el.innerHTML = html;
        el.style.display = html ? "block" : "none";
        $(ids[i][1]).style.display = html ? "none" : "";
        if (kind !== "alert") { el.className = "card big-panel" + (kind === "news" ? " big-news" : " fb-bar fb-one fb-live"); el.removeAttribute("style"); el.style.display = html ? "block" : "none"; }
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
    a.innerHTML = ha; b.innerHTML = hb;
}

/* ---------- sound effects (generated, no files) ---------- */
var fbAudio = null;
function fbUnlock() {
    if (!fbCfg.sound) { return; }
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
function fbGain(at, dur, level) {
    var g = fbAudio.createGain ? fbAudio.createGain() : fbAudio.createGainNode(), v = Math.max(0.0001, level * fbCfg.vol / 100);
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
function fbTone(freq, at, dur, level, type) {
    var o = fbAudio.createOscillator();
    o.type = type || "sine";
    o.frequency.value = freq;
    o.connect(fbGain(at, dur, level));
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
function fbSound(kind) {
    if (!fbCfg.sound || !fbAudio || !fbCfg.vol) { return; }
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
    if (!fbCfg.on) { fbSound(kind); return; }   /* alerts are switched off: sound only */
    var team = function (id, name, color) { return { id: id, name: name, full: name, abbr: name.substr(0, 3).toUpperCase(), color: color, alt: "#ffffff", logo: "", score: 0, stats: {} }; };
    var m = { id: "test", home: team("1", "Home", "#C62828"), away: team("2", "Away", "#1565C0"), events: [] };
    m.home.score = 1;
    fb.queue.unshift({ kind: kind, m: m, ev: kind === "goal" ? { kind: kind, team: "1", min: "23'", who: "ทดสอบ ประตู", note: "" } : null });
    if (fb.current) { fb.current.start = 0; fb.current.steady = true; }   /* show it now */
}
/* browsers only allow sound after a touch */
document.addEventListener("touchend", fbUnlock, false);
document.addEventListener("click", fbUnlock, false);

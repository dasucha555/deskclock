/* music.js : เล่นเพลงจากเครื่อง (สุ่ม ไม่ซ้ำจนครบ, ตั้งเวลาเปิด/ปิด) — เขียนแบบ ES5 ให้ iPad เก่าอ่านได้
   - คอม Chrome/Edge: เลือกโฟลเดอร์ แล้วจำ "ที่จับโฟลเดอร์" ไว้ใน IndexedDB (หลังเปิดใหม่อาจต้องแตะเพื่ออนุญาตอีกครั้ง)
   - เครื่องอื่น: เลือกไฟล์ แล้วคัดลอกเก็บไว้ใน IndexedDB ของเบราว์เซอร์ (ไม่ต้องเลือกใหม่)
   - เล่นผ่าน <audio id="music-audio"> แยกจากวิทยุ ครั้งละอย่างเดียว */
var MUSIC_KEY = KEY_PREFIX + "music", MUSIC_ON_KEY = KEY_PREFIX + "music_on";
var MUSIC_EXT = /\.(mp3|m4a|aac|wav|mp4|m4b|ogg|oga|opus|flac|webm)$/i;
var MUSIC_SILENT = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAESsAACJWAAACABAAZGF0YQAAAAA=";
var musicCfg = { on: "22:00", off: "06:00", onEn: false, offEn: false, days: "1111111", lastOn: "", lastOff: "" };
var music = { tracks: [], order: [], pos: -1, hist: [], wanted: false, name: "", url: "", db: null, dirName: "", dirHandle: null,
              needPerm: false, blocked: false, unlocked: false, errs: 0, note: "", busy: false };

function musicAudio() { return $("music-audio"); }
function saveMusic() { savePref(MUSIC_KEY, JSON.stringify(musicCfg)); }

/* ---------- เก็บข้อมูล (IndexedDB) ---------- */
function musicOpenDb(cb) {
    var req;
    if (music.db) { cb(music.db); return; }
    try {
        req = window.indexedDB.open("deskclock_music", 1);
        req.onupgradeneeded = function () {
            var db = req.result;
            if (!db.objectStoreNames.contains("songs")) { db.createObjectStore("songs", { keyPath: "id", autoIncrement: true }); }
            if (!db.objectStoreNames.contains("meta")) { db.createObjectStore("meta"); }
        };
        req.onsuccess = function () { music.db = req.result; cb(music.db); };
        req.onerror = function () { cb(null); };
        req.onblocked = function () { cb(null); };
    } catch (e) { cb(null); }
}
function musicMetaGet(key, cb) {
    musicOpenDb(function (db) {
        if (!db) { cb(null); return; }
        try {
            var r = db.transaction("meta", "readonly").objectStore("meta").get(key);
            r.onsuccess = function () { cb(r.result || null); };
            r.onerror = function () { cb(null); };
        } catch (e) { cb(null); }
    });
}
function musicMetaSet(key, value, cb) {
    musicOpenDb(function (db) {
        if (!db) { if (cb) { cb(false); } return; }
        try {
            var tx = db.transaction("meta", "readwrite");
            if (value === null) { tx.objectStore("meta")["delete"](key); } else { tx.objectStore("meta").put(value, key); }
            tx.oncomplete = function () { if (cb) { cb(true); } };
            tx.onerror = function () { if (cb) { cb(false); } };
        } catch (e) { if (cb) { cb(false); } }
    });
}
function musicSongsClear(cb) {
    musicOpenDb(function (db) {
        if (!db) { cb(false); return; }
        try {
            var tx = db.transaction("songs", "readwrite");
            tx.objectStore("songs").clear();
            tx.oncomplete = function () { cb(true); };
            tx.onerror = function () { cb(false); };
        } catch (e) { cb(false); }
    });
}
function musicSongPut(file, cb) {
    musicOpenDb(function (db) {
        if (!db) { cb(0); return; }
        try {
            var tx = db.transaction("songs", "readwrite"), r = tx.objectStore("songs").put({ name: file.name, blob: file }), id = 0;
            r.onsuccess = function () { id = r.result; };
            tx.oncomplete = function () { cb(id); };
            tx.onerror = function () { cb(0); };
            tx.onabort = function () { cb(0); };
        } catch (e) { cb(0); }
    });
}
function musicSongsList(cb) {
    musicOpenDb(function (db) {
        var out = [];
        if (!db) { cb(out); return; }
        try {
            var cur = db.transaction("songs", "readonly").objectStore("songs").openCursor();
            cur.onsuccess = function () {
                var c = cur.result;
                if (c) { out.push({ name: c.value.name, id: c.value.id }); c["continue"](); } else { cb(out); }
            };
            cur.onerror = function () { cb(out); };
        } catch (e) { cb(out); }
    });
}
function musicSongBlob(id, cb) {
    musicOpenDb(function (db) {
        if (!db) { cb(null); return; }
        try {
            var r = db.transaction("songs", "readonly").objectStore("songs").get(id);
            r.onsuccess = function () { cb(r.result ? r.result.blob : null); };
            r.onerror = function () { cb(null); };
        } catch (e) { cb(null); }
    });
}

/* ---------- รายการเพลง ---------- */
function musicTrackFile(t, cb) {
    if (t.file) { cb(t.file); }
    else if (t.handle) { t.handle.getFile().then(cb, function () { cb(null); }); }
    else if (t.id) { musicSongBlob(t.id, cb); }
    else { cb(null); }
}
function musicSetTracks(list, note) {
    list.sort(function (a, b) { return a.name < b.name ? -1 : (a.name > b.name ? 1 : 0); });
    music.tracks = list; music.order = []; music.pos = -1; music.hist = []; music.note = note || "";
    musicRender();
}
function musicScanDir(h, depth, out, done) {
    var it = h.values();
    (function step() {
        it.next().then(function (r) {
            var e;
            if (r.done) { done(); return; }
            e = r.value;
            if (e.kind === "file") {
                if (MUSIC_EXT.test(e.name)) { out.push({ name: e.name, handle: e }); }
                step();
            } else if (e.kind === "directory" && depth < 3) {
                musicScanDir(e, depth + 1, out, step);
            } else { step(); }
        }, function () { done(); });
    })();
}
function musicUseDir(h) {
    var out = [];
    music.dirHandle = h; music.dirName = h.name; music.needPerm = false; music.busy = true; musicRender();
    musicScanDir(h, 0, out, function () {
        music.busy = false;
        musicSetTracks(out, out.length ? "" : "ไม่พบไฟล์เพลงในโฟลเดอร์นี้");
        musicResumeIfWanted();
    });
}
function musicPickDir() {
    window.showDirectoryPicker().then(function (h) {
        musicMetaSet("dir", h);
        musicSongsClear(function () {});
        musicUseDir(h);
    }, function () {});
}
function musicAskPerm() {
    var h = music.dirHandle;
    if (!h || !h.requestPermission) { return; }
    h.requestPermission({ mode: "read" }).then(function (p) { if (p === "granted") { musicUseDir(h); } else { musicRender(); } }, function () {});
}
function musicPick() {
    if (window.showDirectoryPicker) { musicPickDir(); } else { $("mu-file").click(); }
}
function musicImport(files) {
    var list = [], i, n = 0, keep = [], stored = true;
    for (i = 0; i < files.length; i++) { if (/^(audio|video)\//.test(files[i].type) || MUSIC_EXT.test(files[i].name)) { list.push(files[i]); } }
    if (!list.length) { music.note = "ไม่พบไฟล์เพลงที่เลือก"; musicRender(); return; }
    music.busy = true; music.dirHandle = null; music.dirName = "";
    musicMetaSet("dir", null);
    musicSongsClear(function () {
        (function next() {
            if (n >= list.length) {
                music.busy = false;
                musicSetTracks(keep, stored ? "" : "เก็บไว้ในแอปไม่ได้ (พื้นที่ไม่พอหรือเครื่องไม่รองรับ) เล่นได้จนกว่าจะปิดหน้านี้");
                return;
            }
            music.note = "กำลังนำเข้า " + (n + 1) + "/" + list.length + " ..."; musicRender();
            musicSongPut(list[n], function (id) {
                if (id) { keep.push({ name: list[n].name, id: id }); } else { stored = false; keep.push({ name: list[n].name, file: list[n] }); }
                n++; next();
            });
        })();
    });
}
function musicClear() {
    musicStop();
    music.dirHandle = null; music.dirName = ""; music.needPerm = false;
    musicMetaSet("dir", null); musicSongsClear(function () {});
    musicSetTracks([], "");
}
function musicLoadLibrary() {
    musicMetaGet("dir", function (h) {
        if (h && h.queryPermission) {
            music.dirHandle = h; music.dirName = h.name;
            h.queryPermission({ mode: "read" }).then(function (p) {
                if (p === "granted") { musicUseDir(h); }
                else { music.needPerm = true; musicRender(); musicArmGesture(); }
            }, function () { music.needPerm = true; musicRender(); });
            return;
        }
        musicSongsList(function (list) { musicSetTracks(list, ""); musicResumeIfWanted(); });
    });
}

/* ---------- เล่น ---------- */
function musicShuffle() {
    var i, j, t, n = music.tracks.length;
    music.order = [];
    for (i = 0; i < n; i++) { music.order.push(i); }
    for (i = n - 1; i > 0; i--) { j = Math.floor(Math.random() * (i + 1)); t = music.order[i]; music.order[i] = music.order[j]; music.order[j] = t; }
    /* เพลงแรกของรอบใหม่ ไม่ซ้ำกับเพลงสุดท้ายของรอบก่อน */
    if (n > 1 && music.last !== undefined && music.order[0] === music.last) { t = music.order[0]; music.order[0] = music.order[1]; music.order[1] = t; }
    music.pos = -1;
}
function musicPlayTrack(idx) {
    var a = musicAudio(), t = music.tracks[idx];
    if (!a || !t) { return; }
    music.cur = idx; music.last = idx; music.name = t.name;
    musicTrackFile(t, function (file) {
        var url, p;
        if (!file || !music.wanted) {
            if (music.wanted) { musicError(); }
            return;
        }
        if (music.url && window.URL && URL.revokeObjectURL) { try { URL.revokeObjectURL(music.url); } catch (e) {} }
        url = (window.URL || window.webkitURL).createObjectURL(file);
        music.url = url;
        a.src = url;
        try {
            p = a.play();
            if (p && typeof p["catch"] === "function") {
                p["catch"](function (err) { if (err && err.name === "NotAllowedError") { musicBlocked(); } });
            }
        } catch (e) { musicError(); }
        musicUiUpdate();
    });
}
function musicNext() {
    var n = music.tracks.length;
    if (!n) { return; }
    if (music.pos + 1 >= music.order.length) { musicShuffle(); }
    music.pos++;
    music.hist.push(music.order[music.pos]);
    if (music.hist.length > 50) { music.hist.shift(); }
    musicPlayTrack(music.order[music.pos]);
}
function musicStep(dir) {
    var a = musicAudio();
    if (!music.wanted) { return; }
    if (dir === 0) { try { a.currentTime = 0; if (a.paused) { a.play(); } } catch (e) {} return; }
    if (dir > 0) { musicNext(); return; }
    /* ย้อนกลับ: ทิ้งเพลงปัจจุบัน แล้วเล่นเพลงที่เล่นก่อนหน้า */
    if (music.hist.length > 1) {
        music.hist.pop();
        musicPlayTrack(music.hist[music.hist.length - 1]);
    } else { try { a.currentTime = 0; } catch (e2) {} }
}
function musicError() {
    music.errs++;
    if (music.errs >= 5 || music.errs >= music.tracks.length) {
        music.note = "เล่นไฟล์ไม่ได้ (รูปแบบไฟล์ที่เครื่องนี้ไม่รองรับ?)";
        musicStop();
        return;
    }
    musicNext();
}
function musicBlocked() {
    music.blocked = true; musicArmGesture(); musicUiUpdate(); musicRender();
}
function musicStopRadio() {
    if (typeof radioPauseForMusic === "function") { radioPauseForMusic(); }
}
function musicStart(auto) {
    var a = musicAudio();
    if (music.wanted && !music.blocked) { return true; }
    if (!music.tracks.length) {
        music.note = music.needPerm ? "แตะเพื่ออนุญาตอ่านโฟลเดอร์ก่อน" : "ยังไม่ได้เลือกเพลง (ไปที่ เมนู 1/3 > เพลงในเครื่อง)";
        musicRender();
        return false;
    }
    musicStopRadio();
    music.wanted = true; music.blocked = false; music.errs = 0; music.note = "";
    savePref(MUSIC_ON_KEY, "1");
    musicNext();
    musicUiUpdate(); musicRender();
    /* เบราว์เซอร์เก่าไม่แจ้งว่าเสียงถูกบล็อก: ถ้า 6 วินาทีแล้วยังไม่เล่น ให้ขอแตะจอ */
    if (auto) { setTimeout(function () { if (music.wanted && a.paused && !music.blocked) { musicBlocked(); } }, 6000); }
    return true;
}
function musicStop() {
    var a = musicAudio();
    music.wanted = false; music.blocked = false;
    savePref(MUSIC_ON_KEY, "0");
    if (a) { try { a.pause(); a.removeAttribute("src"); a.load(); } catch (e) {} }
    if (music.url && window.URL && URL.revokeObjectURL) { try { URL.revokeObjectURL(music.url); } catch (e2) {} }
    music.url = "";
    musicUiUpdate(); musicRender();
}
function musicToggle() {
    if (music.wanted) { musicStop(); } else { musicStart(false); }
}
function musicResumeIfWanted() {
    if (loadPref(MUSIC_ON_KEY, "0") === "1" && !music.wanted && music.tracks.length) { musicStart(true); }
}

/* ---------- เบราว์เซอร์ต้องให้แตะจอก่อนถึงจะเปิดเสียงได้ ---------- */
function musicOnGesture() {
    var a = musicAudio();
    document.removeEventListener("touchend", musicOnGesture, false);
    document.removeEventListener("mousedown", musicOnGesture, false);
    document.removeEventListener("keydown", musicOnGesture, false);
    music.armed = false;
    if (music.needPerm) { musicAskPerm(); return; }
    if (music.wanted && music.blocked) { music.blocked = false; musicPlayTrack(music.cur !== undefined ? music.cur : music.order[music.pos]); musicUiUpdate(); musicRender(); return; }
    if (!music.unlocked && !music.wanted && a) {
        music.unlocked = true;   /* ปลดล็อกเสียงด้วยไฟล์เงียบ จะได้เริ่มเองตามเวลาได้ */
        try { a.src = MUSIC_SILENT; var p = a.play(); if (p && p["catch"]) { p["catch"](function () {}); } setTimeout(function () { if (!music.wanted) { try { a.pause(); a.removeAttribute("src"); } catch (e) {} } }, 300); } catch (e3) {}
    }
}
function musicArmGesture() {
    if (music.armed) { return; }
    music.armed = true;
    document.addEventListener("touchend", musicOnGesture, false);
    document.addEventListener("mousedown", musicOnGesture, false);
    document.addEventListener("keydown", musicOnGesture, false);
}

/* ---------- ตั้งเวลา ---------- */
function musicDue(en, time, last, useDays, now) {
    var cur = now.getHours() * 60 + now.getMinutes(), late = cur - toMinutes(time), stamp = dateKey(now) + " " + time;
    if (!en || (useDays && musicCfg.days.charAt(now.getDay()) !== "1") || late < 0 || late > 1 || musicCfg[last] === stamp) { return false; }
    musicCfg[last] = stamp; saveMusic();
    return true;
}
function musicTick() {
    var now = new Date();
    if (musicDue(musicCfg.onEn, musicCfg.on, "lastOn", true, now)) { musicStart(true); }
    /* เวลาปิด: ปิดเฉพาะตอนเพลงกำลังเล่น ไม่สนวัน (เริ่มคืนวันศุกร์ ปิดเช้าวันเสาร์) */
    if (musicDue(musicCfg.offEn, musicCfg.off, "lastOff", false, now) && music.wanted) { musicStop(); }
    musicRenderStatus();
}
function musicNextEvent() {
    var now = new Date(), cur = now.getHours() * 60 + now.getMinutes(), best = -1, label = "", d, day, m, k;
    function consider(en, time, text, useDays, dayOffset) {
        var at, dd = new Date(now.getTime() + dayOffset * 86400000);
        if (!en || (useDays && musicCfg.days.charAt(dd.getDay()) !== "1")) { return; }
        at = dayOffset * 1440 + toMinutes(time) - cur;
        if (at <= 0 && dayOffset === 0) { return; }
        if (best < 0 || at < best) { best = at; label = text + " " + time + (dayOffset ? " (อีก " + dayOffset + " วัน)" : ""); }
    }
    for (d = 0; d < 8 && best < 0; d++) {
        consider(musicCfg.onEn, musicCfg.on, "เปิด", true, d);
        consider(musicCfg.offEn, musicCfg.off, "ปิด", false, d);
    }
    return label;
}
function musicOnTimeInput(id, field) {
    var v = parseTime($(id).value);
    if (!v) { $(id).value = musicCfg[field]; musicRenderStatus("เวลาไม่ถูกต้อง — พิมพ์เช่น 22:00"); return; }
    if (v !== musicCfg[field]) { musicCfg[field] = v; musicCfg[field === "on" ? "onEn" : "offEn"] = true; saveMusic(); }
    $(id).value = v; musicRender();
}
function musicToggleEn(name) { musicCfg[name] = !musicCfg[name]; saveMusic(); musicRender(); }
function musicSetDays(days) { musicCfg.days = days; saveMusic(); musicRender(); }
function musicToggleDay(i) { var d = musicCfg.days; musicSetDays(d.substr(0, i) + (d.charAt(i) === "1" ? "0" : "1") + d.substr(i + 1)); }

/* ---------- หน้าจอ ---------- */
function musicLabel() {
    var n = music.tracks.length;
    if (music.blocked) { return "🎵 แตะจอเพื่อเริ่มเพลง"; }
    return "🎵 " + (music.name || "กำลังเริ่ม...") + (n ? " · " + (music.pos + 1 > 0 ? Math.min(music.pos + 1, n) : 1) + "/" + n : "");
}
function musicUiUpdate() {
    var b = $("btn-music"), f = $("fc-music"), on = music.wanted;
    if (b) { b.innerHTML = on ? "หยุดเพลง" : "🎵 เล่นเพลง"; }
    if (f) { f.innerHTML = on ? "🎵 เพลง: เปิด" : "🎵 เพลง: ปิด"; f.className = on ? "btn on" : "btn"; }
    if (typeof updatePlayButtonLabel === "function") { updatePlayButtonLabel(); }
}
function musicRenderStatus(message) {
    var next = musicNextEvent();
    setText("mu-status", message || (next ? "บันทึกแล้ว · ครั้งถัดไป: " + next : "ยังไม่ได้เปิดสวิตช์เวลา"));
}
function musicRender() {
    var i, html = "", lib, n = music.tracks.length;
    if (!$("mu-on")) { return; }
    for (i = 0; i < 7; i++) {
        html += '<button type="button" class="btn' + (musicCfg.days.charAt(i) === "1" ? " btn-p" : "") + '" onclick="musicToggleDay(' + i + ')">' + TIMER_DAY_NAMES[i] + "</button>";
    }
    setIfChanged("mu-days", html);
    $("sw-mu-on").className = "sw" + (musicCfg.onEn ? " on" : "");
    $("sw-mu-off").className = "sw" + (musicCfg.offEn ? " on" : "");
    if (document.activeElement !== $("mu-on")) { $("mu-on").value = musicCfg.on; }
    if (document.activeElement !== $("mu-off")) { $("mu-off").value = musicCfg.off; }
    $("mu-pick").innerHTML = window.showDirectoryPicker ? "📁 เลือกโฟลเดอร์เพลง" : "📁 เลือกไฟล์เพลง";
    $("mu-perm").style.display = music.needPerm ? "" : "none";
    $("mu-clear").style.display = (n || music.dirName) ? "" : "none";
    if (music.busy && !music.note) { lib = "กำลังอ่านรายการเพลง..."; }
    else if (n) { lib = "พบเพลง " + n + " ไฟล์" + (music.dirName ? " · โฟลเดอร์ " + music.dirName : " · เก็บไว้ในแอปแล้ว"); }
    else if (music.needPerm) { lib = "โฟลเดอร์ " + music.dirName + " · แตะ \"อนุญาตอ่านโฟลเดอร์\" เพื่อใช้ต่อ"; }
    else { lib = "ยังไม่ได้เลือกเพลง"; }
    setText("mu-lib", lib + (music.note ? " · " + music.note : ""));
    musicRenderStatus();
}
function musicInit() {
    var k, c, a = musicAudio();
    try {
        c = JSON.parse(loadPref(MUSIC_KEY, "null"));
        if (c) { for (k in musicCfg) { if (c.hasOwnProperty(k)) { musicCfg[k] = c[k]; } } }
    } catch (e) {}
    if (a) {
        a.addEventListener("ended", function () { if (music.wanted) { music.errs = 0; musicNext(); } }, false);
        a.addEventListener("error", function () { if (music.wanted && a.getAttribute("src")) { musicError(); } }, false);
        a.addEventListener("playing", function () { music.errs = 0; music.blocked = false; musicUiUpdate(); musicRender(); }, false);
    }
    if ($("mu-on")) {
        $("mu-on").addEventListener("change", function () { musicOnTimeInput("mu-on", "on"); }, false);
        $("mu-off").addEventListener("change", function () { musicOnTimeInput("mu-off", "off"); }, false);
        $("mu-file").addEventListener("change", function () { var f = $("mu-file").files; musicImport(f); $("mu-file").value = ""; }, false);
    }
    musicArmGesture();
    musicRender(); musicUiUpdate();
    musicLoadLibrary();
    musicTick();
    setInterval(musicTick, 1000);
}

/* sound-kit.js — เสียงแจ้งเตือนเป็นไฟล์ MP3 ในโฟลเดอร์ sounds/ เล่นผ่านแท็ก <audio> เหมือนวิทยุ
   ใช้แทน Web Audio (สร้างเสียงเอง) เพราะเครื่อง Android 4.x เสียงไม่ออกจาก Web Audio */
var SOUND_KIT = (function () {
    var cache = {};
    function el(name) {
        if (!cache[name]) {
            var a = new Audio("sounds/" + name + ".mp3");
            a.preload = "auto";
            cache[name] = a;
        }
        return cache[name];
    }
    return {
        /* โหลดไฟล์ล่วงหน้า (เรียกตอนแตะจอ) */
        preload: function (names) {
            for (var i = 0; i < names.length; i++) { try { el(names[i]).load(); } catch (e) {} }
        },
        /* เล่นเสียง vol 0-100 (0 = ไม่เล่น) */
        play: function (name, vol) {
            var v = Math.max(0, Math.min(100, parseInt(vol, 10) || 0)) / 100;
            if (!v) { return; }
            try {
                var a = el(name);
                a.volume = v;
                a.currentTime = 0;
                var p = a.play();
                if (p && p.catch) { p.catch(function () {}); }
            } catch (e) {}
        }
    };
})();

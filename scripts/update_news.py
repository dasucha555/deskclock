"""ดึงหัวข้อข่าวจาก Google News และ Bing News รวมกัน ตัดข่าวซ้ำ (เก็บตัวใหม่สุด) แล้วเก็บเป็นไฟล์ให้หน้าเว็บอ่าน (รันโดย .github/workflows/news.yml)

python scripts/update_news.py --prev <โฟลเดอร์ข้อมูลเดิม> --out <โฟลเดอร์ผลลัพธ์>
ผลลัพธ์: news/p0..p76.json (จังหวัดตามลำดับ PROVINCES), r0..r5.json (ภาค), top/sport/tv/gold/lotto.json
และ README.md (ตารางจำนวนข่าวรายจังหวัด) · คำค้นที่ดึงไม่ได้จะใช้ไฟล์เดิม
"""
import argparse, difflib, json, os, re, shutil, sys, time, unicodedata
import urllib.parse, urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TH = timezone(timedelta(hours=7))
PLAIN_WORDS = {"เลย", "ตาก", "แพร่", "น่าน"}   # ตรงกับ NEWS_PLAIN_WORDS ใน ui.js
KEEP_HOURS = 54   # เก็บสะสมได้ 48 ชม. (ปุ่มสูงสุดของหน้าข่าว) + เผื่อ 6 ชม.


def read_prev_items(path):
    """ข่าวเดิมในไฟล์ที่ copy มาจากรอบก่อน เหลือเฉพาะที่ยังไม่เกิน KEEP_HOURS"""
    try:
        with open(path, encoding="utf-8") as f:
            items = json.load(f).get("items", [])
    except (OSError, ValueError, AttributeError):
        return []
    now = time.time()
    return [i for i in items if len(i) >= 4 and now - i[2] <= KEEP_HOURS * 3600]


def read_places():
    text = open(os.path.join(ROOT, "data.js"), encoding="utf-8").read()
    block = re.search(r"var PROVINCES = (\[.*?\]);", text, re.S).group(1)
    provinces = [p[0] for p in json.loads(block)]
    block = re.search(r"var NEWS_REGIONS = \[(.*?)\n\];", text, re.S).group(1)
    regions = [json.loads(w) for w in re.findall(r"words: (\[.*?\])", block)]
    return provinces, regions


def province_query(name):
    if name in PLAIN_WORDS:
        return '"จังหวัด%s" when:1d' % name
    if name == "กรุงเทพมหานคร":
        return '"กรุงเทพ" OR "กทม" when:1d'
    return '"%s" when:1d' % name


SPORTS = "section:SPORTS"   # หมวดกีฬาของ Google News


def feed_url(query):
    tail = "hl=th&gl=TH&ceid=TH:th"
    if query == SPORTS:
        return "https://news.google.com/rss/headlines/section/topic/SPORTS?" + tail
    if query is None:
        return "https://news.google.com/rss?" + tail
    return "https://news.google.com/rss/search?q=" + urllib.parse.quote(query) + "&" + tail


def bing_url(query):
    return "https://www.bing.com/news/search?format=rss&mkt=th-TH&q=" + urllib.parse.quote(query)


def real_link(link):
    """ลิงก์ของ Bing ชี้ผ่านตัวกลาง ดึงปลายทางจริงจาก url="""
    return urllib.parse.parse_qs(urllib.parse.urlparse(link).query).get("url", [link])[0]


def fetch(url):
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (deskclock news)"})
    with urllib.request.urlopen(req, timeout=20) as res:
        root = ET.fromstring(res.read())
    now = time.time()
    items = []
    for node in root.iter("item"):
        title = (node.findtext("title") or "").strip()
        # Bing ใช้แท็ก News:Source (มี namespace) · Google ใช้ source
        source = next((c.text or "" for c in node if c.tag.split("}")[-1].lower() == "source"), "").strip()
        if source and title.endswith(" - " + source):
            title = title[: -len(source) - 3].strip()
        try:
            stamp = int(parsedate_to_datetime(node.findtext("pubDate")).timestamp())
        except (TypeError, ValueError):
            continue
        if title and now - stamp <= KEEP_HOURS * 3600:
            items.append([title, source, stamp, real_link((node.findtext("link") or "").strip())])
    return items


def norm(title):
    """เหลือแต่ตัวอักษร สระ วรรณยุกต์ และตัวเลข"""
    return "".join(c for c in title.lower() if unicodedata.category(c)[0] in "LMN")


def same_story(a, b):
    if a == b or (len(a) >= 40 and a[:40] == b[:40]):
        return True
    m = difflib.SequenceMatcher(None, a, b, autojunk=False)
    return m.real_quick_ratio() >= 0.75 and m.quick_ratio() >= 0.75 and m.ratio() >= 0.75


def merge(google, bing):
    """รวมสองแหล่ง เรียงใหม่สุดก่อน ข่าวซ้ำเหลือตัวใหม่สุด คืน (ข่าว, จำนวนที่ซ้ำ)"""
    kept, keys = [], []
    for item in sorted(google + bing, key=lambda i: -i[2]):
        key = norm(item[0])
        if any(same_story(key, k) for k in keys):
            continue
        kept.append(item)
        keys.append(key)
    return kept, len(google) + len(bing) - len(kept)


def stats_table(provinces, counts, totals):
    lines = [
        "# จำนวนข่าวรายจังหวัด (24 ชม. ล่าสุด · ไฟล์เก็บสะสมได้ 48 ชม.)",
        "",
        "อัปเดต %s น. · นับหัวข้อจาก Google News และ Bing News ที่มีชื่อจังหวัด หลังตัดข่าวซ้ำ"
        % datetime.now(TH).strftime("%Y-%m-%d %H:%M"),
        "",
        "รอบนี้ (ทุกคำค้นรวมกัน): Google %(google)d ข่าว · Bing %(bing)d ข่าว · ตัดซ้ำ %(dup)d · Bing ดึงไม่ได้ %(bing_failed)d คำค้น" % totals,
        "",
        "| จังหวัด | ข่าว | ชั่วโมงที่เยอะสุด | ข่าวในชั่วโมงนั้น |",
        "|---|---|---|---|",
    ]
    for name, items in sorted(((provinces[i], c) for i, c in counts.items()), key=lambda x: -len(x[1])):
        hours = {}
        for stamp in items:
            h = datetime.fromtimestamp(stamp, TH).hour
            hours[h] = hours.get(h, 0) + 1
        peak = max(hours, key=hours.get) if hours else None
        lines.append("| %s | %d | %s | %s |" % (name, len(items), "-" if peak is None else "%02d:00" % peak,
                                                 "-" if peak is None else hours[peak]))
    return "\n".join(lines) + "\n"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--prev", default="")
    ap.add_argument("--out", required=True)
    args = ap.parse_args()
    provinces, regions = read_places()
    jobs = []
    for i, p in enumerate(provinces):
        if p == "กรุงเทพมหานคร":
            bq, must = "กรุงเทพ", ["กรุงเทพ", "กทม"]
        else:
            bq = "จังหวัด" + p if p in PLAIN_WORDS else p
            must = [bq]
        jobs.append(("p%d" % i, province_query(p), bq, must, 100))
    jobs += [("r%d" % i, " OR ".join('"%s"' % w for w in words) + " when:1d", " OR ".join(words), words, 120)
             for i, words in enumerate(regions)]
    jobs += [("top", None, "ข่าวประเทศไทย", [], 60),
             ("sport", SPORTS, "ข่าวกีฬา", [], 120),
             ("tv", '"ถ่ายทอดสด" OR "ตารางถ่ายทอด" OR "โปรแกรมถ่ายทอด" when:1d', "ตารางถ่ายทอดสดวันนี้", ["ถ่ายทอด"], 40),
             ("gold", "ราคาทองวันนี้ when:1d", "ราคาทองวันนี้", ["ทอง"], 20),
             ("lotto", "ผลสลากกินแบ่งรัฐบาล รางวัลที่ 1 when:1d", "ผลสลากกินแบ่งรัฐบาล", ["สลาก", "หวย", "ลอตเตอรี่"], 20)]

    out = os.path.join(args.out, "news")
    os.makedirs(out, exist_ok=True)
    if args.prev and os.path.isdir(os.path.join(args.prev, "news")):
        shutil.copytree(os.path.join(args.prev, "news"), out, dirs_exist_ok=True)
    counts, ok, failed, streak, bing_streak = {}, 0, [], 0, 0
    totals = {"google": 0, "bing": 0, "dup": 0, "bing_failed": 0}
    for name, query, bq, must, limit in jobs:
        google, bing = None, None
        if streak < 10:             # ถูกจำกัดแล้ว หยุดยิงต่อ
            try:
                google, streak = fetch(feed_url(query)), 0
            except Exception as e:  # noqa: BLE001
                print("fail google", name, e)
                streak += 1
        if bing_streak < 10:
            try:
                bing, bing_streak = fetch(bing_url(bq)), 0
                bing = [i for i in bing if not must or any(w in i[0] for w in must)]
            except Exception as e:  # noqa: BLE001
                print("fail bing", name, e)
                bing_streak += 1
        if bing is None:
            totals["bing_failed"] += 1
        time.sleep(1.5)
        # Google ดึงไม่ได้และ Bing ไม่มีข่าว: ใช้ไฟล์เดิม
        if google is None and not bing:
            failed.append(name)
            continue
        every, dup = merge(google or [], bing or [])
        # สะสมข่าวเดิมต่อ (รอบละ ~24 ชม. จากคำค้น when:1d) ให้ครบ 48 ชม. · ตัวซ้ำเหลือตัวใหม่สุด
        every, _ = merge(every, read_prev_items(os.path.join(out, name + ".json")))
        totals["google"] += len(google or [])
        totals["bing"] += len(bing or [])
        totals["dup"] += dup
        ok += 1
        with open(os.path.join(out, name + ".json"), "w", encoding="utf-8") as f:
            json.dump({"updated": int(time.time()), "items": every[:limit]}, f, ensure_ascii=False, separators=(",", ":"))
        if name.startswith("p"):
            prov = provinces[int(name[1:])]
            day, seen = time.time() - 86400, {}
            for title, _, stamp, _ in every:
                if stamp >= day and (prov in title or (prov == "กรุงเทพมหานคร" and ("กรุงเทพ" in title or "กทม" in title))):
                    seen[title] = stamp
            counts[int(name[1:])] = list(seen.values())

    print("ok %d, failed %d %s" % (ok, len(failed), failed[:20]))
    if not ok:
        sys.exit(1)
    with open(os.path.join(args.out, "README.md"), "w", encoding="utf-8") as f:
        f.write(stats_table(provinces, counts, totals))


if __name__ == "__main__":
    main()

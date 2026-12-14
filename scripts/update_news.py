"""ดึงหัวข้อข่าวจาก Google News เก็บเป็นไฟล์ให้หน้าเว็บอ่าน (รันโดย .github/workflows/news.yml)

python scripts/update_news.py --prev <โฟลเดอร์ข้อมูลเดิม> --out <โฟลเดอร์ผลลัพธ์>
ผลลัพธ์: news/p0..p76.json (จังหวัดตามลำดับ PROVINCES), r0..r5.json (ภาค), top/gold/lotto.json
และ README.md (ตารางจำนวนข่าวรายจังหวัด) · คำค้นที่ดึงไม่ได้จะใช้ไฟล์เดิม
"""
import argparse, json, os, re, shutil, sys, time
import urllib.parse, urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TH = timezone(timedelta(hours=7))
PLAIN_WORDS = {"เลย", "ตาก", "แพร่", "น่าน"}   # ตรงกับ NEWS_PLAIN_WORDS ใน ui.js
KEEP_HOURS = 30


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


def feed_url(query):
    tail = "hl=th&gl=TH&ceid=TH:th"
    if query is None:
        return "https://news.google.com/rss?" + tail
    return "https://news.google.com/rss/search?q=" + urllib.parse.quote(query) + "&" + tail


def fetch(query, limit):
    req = urllib.request.Request(feed_url(query), headers={"User-Agent": "Mozilla/5.0 (deskclock news)"})
    with urllib.request.urlopen(req, timeout=20) as res:
        root = ET.fromstring(res.read())
    now = time.time()
    items = []
    for node in root.iter("item"):
        title = (node.findtext("title") or "").strip()
        source = (node.findtext("source") or "").strip()
        if source and title.endswith(" - " + source):
            title = title[: -len(source) - 3].strip()
        try:
            stamp = int(parsedate_to_datetime(node.findtext("pubDate")).timestamp())
        except (TypeError, ValueError):
            continue
        if title and now - stamp <= KEEP_HOURS * 3600:
            items.append([title, source, stamp, (node.findtext("link") or "").strip()])
    items.sort(key=lambda i: -i[2])
    return items[:limit], items


def stats_table(provinces, counts):
    lines = [
        "# จำนวนข่าวรายจังหวัด (24 ชม. ล่าสุด)",
        "",
        "อัปเดต %s น. · นับหัวข้อจาก Google News ที่มีชื่อจังหวัด ตัดหัวข้อที่ซ้ำกันทุกตัวอักษร (สูงสุดราว 100 ต่อจังหวัด)"
        % datetime.now(TH).strftime("%Y-%m-%d %H:%M"),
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
    jobs = [("p%d" % i, province_query(p), 60) for i, p in enumerate(provinces)]
    jobs += [("r%d" % i, " OR ".join('"%s"' % w for w in words) + " when:1d", 80) for i, words in enumerate(regions)]
    jobs += [("top", None, 40),
             ("gold", "ราคาทองวันนี้ when:1d", 20),
             ("lotto", "ผลสลากกินแบ่งรัฐบาล รางวัลที่ 1 when:1d", 20)]

    out = os.path.join(args.out, "news")
    os.makedirs(out, exist_ok=True)
    if args.prev and os.path.isdir(os.path.join(args.prev, "news")):
        shutil.copytree(os.path.join(args.prev, "news"), out, dirs_exist_ok=True)
    counts, ok, failed, streak = {}, 0, [], 0
    for name, query, limit in jobs:
        if streak >= 10:            # ถูกจำกัดแล้ว หยุดยิงต่อ
            failed.append(name)
            continue
        try:
            items, every = fetch(query, limit)
        except Exception as e:      # noqa: BLE001
            print("fail", name, e)
            failed.append(name)
            streak += 1
            time.sleep(5)
            continue
        ok, streak = ok + 1, 0
        with open(os.path.join(out, name + ".json"), "w", encoding="utf-8") as f:
            json.dump({"updated": int(time.time()), "items": items}, f, ensure_ascii=False, separators=(",", ":"))
        if name.startswith("p"):
            prov = provinces[int(name[1:])]
            day, seen = time.time() - 86400, {}
            for title, _, stamp, _ in every:
                if stamp >= day and (prov in title or (prov == "กรุงเทพมหานคร" and ("กรุงเทพ" in title or "กทม" in title))):
                    seen[title] = stamp
            counts[int(name[1:])] = list(seen.values())
        time.sleep(1.5)

    print("ok %d, failed %d %s" % (ok, len(failed), failed[:20]))
    if not ok:
        sys.exit(1)
    with open(os.path.join(args.out, "README.md"), "w", encoding="utf-8") as f:
        f.write(stats_table(provinces, counts))


if __name__ == "__main__":
    main()

"""ดึงผลกีฬาจาก ESPN เก็บเป็นไฟล์สำรองให้หน้าเว็บ (รันโดย .github/workflows/scores.yml)

python scripts/update_scores.py --prev <โฟลเดอร์ข้อมูลเดิม> --out <โฟลเดอร์ผลลัพธ์>
ผลลัพธ์ (ข้อมูล ESPN ดิบ + ฟิลด์ mirroredAt เป็นวินาที):
  sb/<slug>.json  scoreboard ฟุตบอลทุกรายการใน FB_GROUPS ของ data.js
  tn/<tour>.json  scoreboard เทนนิส (atp, wta)
  st/<slug>.json  ตารางคะแนนลีกใหญ่
ดึงไม่ได้ จะใช้ไฟล์เดิมถ้าอายุไม่เกิน 24 ชม. ไม่งั้นไม่เก็บ (จึงมีข้อมูลไม่เกิน 24 ชม. เสมอ)
บรรทัดสุดท้ายพิมพ์ live=1 ถ้ามีนัดกำลังแข่งหรือใกล้เตะ ให้ workflow ดึงถี่ขึ้น
"""
import argparse, json, os, re, sys, time, urllib.request
from datetime import datetime, timedelta, timezone

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SOCCER = "https://site.api.espn.com/apis/site/v2/sports/soccer/%s/scoreboard"
TENNIS = "https://site.api.espn.com/apis/site/v2/sports/tennis/%s/scoreboard"
TABLE = "https://site.api.espn.com/apis/v2/sports/soccer/%s/standings"
TOURS = ["atp", "wta"]
KEEP_SECONDS = 24 * 3600


def read_slugs():
    text = open(os.path.join(ROOT, "data.js"), encoding="utf-8").read()
    block = text[text.index("var FB_GROUPS"):]
    block = block[:block.index("];")]
    slugs = []
    for arr in re.findall(r"slugs: \[(.*?)\]", block, re.S):
        for s in re.findall(r'"([^"]+)"', arr):
            if s not in slugs:
                slugs.append(s)
    ranked = re.search(r"var FB_RANKED = \{(.*?)\};", open(os.path.join(ROOT, "football.js"), encoding="utf-8").read(), re.S)
    tables = re.findall(r'"([a-z]+\.[0-9]+)"', ranked.group(1)) if ranked else []
    return slugs, tables


def fetch(url):
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (deskclock scores)"})
    for i in range(2):
        try:
            with urllib.request.urlopen(req, timeout=25) as res:
                return json.loads(res.read().decode("utf-8"))
        except Exception as e:
            err = e
            time.sleep(2)
    print("  ดึงไม่ได้ %s: %s" % (url.split("/sports/")[-1], err), file=sys.stderr)
    return None


def keep_old(prev, rel):
    path = os.path.join(prev, rel)
    try:
        data = json.load(open(path, encoding="utf-8"))
        if time.time() - data.get("mirroredAt", 0) <= KEEP_SECONDS:
            return data
    except Exception:
        pass
    return None


def is_live(data):
    now = time.time()
    for ev in (data or {}).get("events", []):
        st = ((ev.get("status") or {}).get("type") or {}).get("state")
        if st == "in":
            return True
        if st == "pre":
            try:
                t = datetime.strptime(ev["date"], "%Y-%m-%dT%H:%MZ").timestamp() + (time.timezone * -1)
            except Exception:
                continue
            if -900 <= now - t <= 600:   # ใกล้เตะภายใน 15 นาที
                return True
    return False


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--prev", default="")
    ap.add_argument("--out", required=True)
    args = ap.parse_args()
    slugs, tables = read_slugs()
    now = datetime.now(timezone.utc)   # ESPN ไม่ใส่ dates= ได้แค่วันเดียว: เมื่อวาน .. +7 วัน
    rng = "%s-%s" % ((now - timedelta(days=1)).strftime("%Y%m%d"), (now + timedelta(days=7)).strftime("%Y%m%d"))
    jobs = [("sb/%s.json" % s, SOCCER % s + "?dates=%s&limit=300" % rng) for s in slugs] + [("tn/%s.json" % t, TENNIS % t) for t in TOURS] \
        + [("st/%s.json" % s, TABLE % s) for s in tables]
    live, ok, old = False, 0, 0
    for rel, url in jobs:
        data = fetch(url)
        if data is not None:
            data["mirroredAt"] = int(time.time()); ok += 1
        else:
            data = keep_old(args.prev, rel) if args.prev else None
            if data is not None:
                old += 1
        if data is None:
            continue
        if rel.startswith(("sb/", "tn/")) and is_live(data):
            live = True
        path = os.path.join(args.out, rel)
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, "w", encoding="utf-8") as f:
            json.dump(data, f, ensure_ascii=False, separators=(",", ":"))
        time.sleep(0.15)
    print("ดึงได้ %d/%d ไฟล์ (ใช้ไฟล์เดิม %d)" % (ok, len(jobs), old))
    if ok == 0:
        sys.exit(1)   # ไม่ได้อะไรเลย: ไม่ต้องเผยแพร่ทับของเดิม
    print("live=%d" % (1 if live else 0))


main()

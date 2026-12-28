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
HIST_DAYS = 3   # เก็บผลย้อนหลังกี่วัน (รวมวันนี้) ไม่เรียก ESPN เพิ่ม: ใช้ผลที่ดึงอยู่แล้วและเก็บสะสมทุกรอบ
TH = timezone(timedelta(hours=7))


def local_day(date_str):
    """วันของแมตช์ตามเวลาไทย (ESPN ส่งเป็น UTC เช่น 2026-12-24T14:00Z)"""
    try:
        dt = datetime.strptime(date_str, "%Y-%m-%dT%H:%MZ").replace(tzinfo=timezone.utc)
        return dt.astimezone(TH).date().isoformat()
    except Exception:
        return None


def archive(rel, data, prev):
    """เก็บผลแยกตามวันไว้ที่ hist/<sb|tn>/<ชื่อ>.json ให้หน้าเว็บดูย้อนหลังได้ 3 วัน
    วันที่อยู่ในช่วงที่ดึงรอบนี้จะถูกเขียนทับด้วยข้อมูลใหม่ วันเก่ากว่านั้นใช้ของรอบก่อน"""
    today = datetime.now(TH).date()
    keep = {(today - timedelta(days=k)).isoformat() for k in range(HIST_DAYS + 1)}
    old = {}
    if prev:
        try:
            old = json.load(open(os.path.join(prev, "hist", rel), encoding="utf-8"))
        except Exception:
            old = {}
    days = {d: v for d, v in (old.get("days") or {}).items() if d in keep}
    fresh = {}
    for ev in data.get("events", []):
        d = local_day(ev.get("date", ""))
        if d in keep:
            fresh.setdefault(d, {})[str(ev.get("id"))] = ev
    for d, m in fresh.items():
        days[d] = list(m.values())
    return {"mirroredAt": int(time.time()), "days": days}


def read_slugs():
    text = open(os.path.join(ROOT, "data.js"), encoding="utf-8").read()
    block = text[text.index("var FB_GROUPS"):]
    block = block[:block.index("];")]
    slugs = []
    block = "\n".join(l for l in block.splitlines() if "local: true" not in l)   # กลุ่มในเครื่อง (บอลไทย) ไม่ดึงจาก ESPN
    for arr in re.findall(r"slugs: \[(.*?)\]", block, re.S):
        for s in re.findall(r'"([^"]+)"', arr):
            if s not in slugs and not s.startswith("thai."):   # thai.* มาจากบอลไทย ไม่ดึงจาก ESPN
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


def fetch_days(base):
    """ESPN ไม่ใส่ dates= ได้แค่ "วันล่าสุดที่มีนัด" และขอเป็นช่วงวัน (dates=a-b) ไม่ได้ (400)
    จึงขอทีละวัน: วันนี้ เมื่อวาน +1 +2 +3 (UTC) แล้วรวม events เป็นไฟล์เดียว"""
    now = datetime.now(timezone.utc)
    merged, seen = None, set()
    for n in (0, -1, 1, 2, 3):
        data = fetch(base + "?dates=" + (now + timedelta(days=n)).strftime("%Y%m%d"))
        if data is None:
            continue
        events = list(data.get("events", []))
        if merged is None:
            merged = data
            merged["events"] = []
        for ev in events:
            if ev.get("id") not in seen:
                seen.add(ev.get("id"))
                merged["events"].append(ev)
        time.sleep(0.05)
    return merged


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
    jobs = [("sb/%s.json" % s, SOCCER % s) for s in slugs] + [("tn/%s.json" % t, TENNIS % t) for t in TOURS] \
        + [("st/%s.json" % s, TABLE % s) for s in tables]
    live, ok, old = False, 0, 0
    for rel, url in jobs:
        data = fetch_days(url) if rel.startswith("sb/") else fetch(url)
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
        if rel.startswith(("sb/", "tn/")):
            hist = archive(rel, data, args.prev)
            hpath = os.path.join(args.out, "hist", rel)
            os.makedirs(os.path.dirname(hpath), exist_ok=True)
            with open(hpath, "w", encoding="utf-8") as f:
                json.dump(hist, f, ensure_ascii=False, separators=(",", ":"))
        time.sleep(0.15)
    print("ดึงได้ %d/%d ไฟล์ (ใช้ไฟล์เดิม %d)" % (ok, len(jobs), old))
    if ok == 0:
        sys.exit(1)   # ไม่ได้อะไรเลย: ไม่ต้องเผยแพร่ทับของเดิม
    print("live=%d" % (1 if live else 0))


main()

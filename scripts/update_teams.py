"""ดึงรายชื่อทีมของลีกที่แอปใช้จาก ESPN เก็บเป็น teams.json ให้หน้าเว็บอ่าน (รันโดย .github/workflows/teams.yml)

python scripts/update_teams.py            ดึงทุกลีก
python scripts/update_teams.py --from-file eng.1=ไฟล์.json   ใช้ไฟล์ที่ดึงไว้แล้วแทนการดึงลีกนั้น (ใช้ทดสอบ)
ลีกที่ดึงไม่ได้ หรือได้ทีมน้อยผิดปกติ จะใช้ข้อมูลเดิมใน teams.json
"""
import argparse, json, os, sys, time, urllib.request
from datetime import datetime, timedelta, timezone

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "teams.json")
API = "https://site.api.espn.com/apis/site/v2/sports/soccer/%s/teams"
# ลีกสูงสุดที่แอปใช้เลือกทีมโปรด (ตรงกับ FB_GROUPS ใน data.js) และจำนวนทีมขั้นต่ำที่ถือว่าปกติ
LEAGUES = {"eng.1": 18, "ger.1": 16, "ita.1": 18, "esp.1": 18, "fra.1": 16, "tha.1": 12}
TH = timezone(timedelta(hours=7))


def trim(t):
    """เก็บเฉพาะฟิลด์ที่ fbTeam() ใน football.js ใช้ (โครงเดียวกับ ESPN)"""
    out = {k: t[k] for k in ("id", "displayName", "shortDisplayName", "abbreviation", "color", "alternateColor") if t.get(k)}
    logos = t.get("logos") or []
    default = [l for l in logos if "default" in (l.get("rel") or [])] or logos
    if default and default[0].get("href"):
        out["logos"] = [{"href": default[0]["href"]}]
    return out


def read(data):
    lg = data["sports"][0]["leagues"][0]
    teams = [trim(x["team"]) for x in lg.get("teams", []) if x.get("team", {}).get("id")]
    teams.sort(key=lambda t: t.get("displayName", ""))
    return {"year": (lg.get("season") or {}).get("year"), "teams": teams}


def fetch(slug):
    req = urllib.request.Request(API % slug, headers={"User-Agent": "Mozilla/5.0 deskclock"})
    for i in range(3):
        try:
            with urllib.request.urlopen(req, timeout=30) as r:
                return json.loads(r.read().decode("utf-8"))
        except Exception as e:
            print("  ลองครั้งที่ %d: %s" % (i + 1, e), file=sys.stderr)
            time.sleep(3)
    return None


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--from-file", action="append", default=[])
    files = dict(a.split("=", 1) for a in ap.parse_args().from_file)
    old = {}
    if os.path.exists(OUT):
        old = json.load(open(OUT, encoding="utf-8")).get("leagues", {})
    leagues, changed = dict(old), False
    for slug, least in LEAGUES.items():
        if slug in files:
            data = json.load(open(files[slug], encoding="utf-8"))
        else:
            data = fetch(slug)
        try:
            new = read(data)
        except Exception:
            new = None
        if not new or len(new["teams"]) < least:
            print("%s: ใช้ข้อมูลเดิม (%s ทีม)" % (slug, len((old.get(slug) or {}).get("teams", []))))
            continue
        print("%s: %d ทีม (ฤดูกาล %s)" % (slug, len(new["teams"]), new["year"]))
        if old.get(slug) != new:
            leagues[slug], changed = new, True
    if not changed and os.path.exists(OUT):
        print("ไม่มีอะไรเปลี่ยน")
        return
    doc = {"updated": datetime.now(TH).strftime("%Y-%m-%d"), "leagues": leagues}
    with open(OUT, "w", encoding="utf-8") as f:
        json.dump(doc, f, ensure_ascii=False, separators=(",", ":"))
        f.write("\n")


main()

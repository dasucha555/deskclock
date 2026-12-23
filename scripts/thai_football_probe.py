import json, os, sys, urllib.error, urllib.parse, urllib.request
from datetime import datetime, timedelta, timezone

# ตัวทดสอบ endpoint แบบรันด้วยมือครั้งเดียว ไม่เก็บข้อมูล พิมพ์ผลสั้นๆ ลง log
BASE = os.environ.get("API_BASE", "https://soccer.highlightly.net")
KEY = os.environ["HIGHLIGHTLY_API_KEY"]
TH = timezone(timedelta(hours=7))
SHOW = 240  # ตัดผลลัพธ์แต่ละรายการให้สั้น

calls = [0]


def get(p, **params):
    calls[0] += 1
    url = BASE + p + ("?" + urllib.parse.urlencode(params) if params else "")
    req = urllib.request.Request(url, headers={"x-rapidapi-key": KEY, "User-Agent": "thai-probe"})
    try:
        with urllib.request.urlopen(req, timeout=20) as r:
            body = r.read().decode("utf-8", "replace")
            code = r.status
    except urllib.error.HTTPError as e:
        code = e.code
        body = e.read().decode("utf-8", "replace")
    except Exception as e:
        return None, "ERR " + type(e).__name__ + ": " + str(e)[:120]
    print("\n== " + p + " " + json.dumps(params, ensure_ascii=False) + " -> HTTP " + str(code))
    print(body[:SHOW].replace("\n", " "))
    try:
        return json.loads(body), None
    except Exception:
        return None, "not json"


today = sys.argv[1] if len(sys.argv) > 1 and sys.argv[1] else str(datetime.now(TH).date())
print("วันที่ทดสอบ", today)
data, err = get("/matches", countryCode="TH", date=today, timezone="Asia/Bangkok", limit=20)
rows = (data or {}).get("data", [])
print("\nพบคู่ไทย", len(rows))
if not rows:
    print("ไม่มีคู่ในวันนี้ ลองใส่วันที่อื่นที่มีแมตช์ (check_date)")
    sys.exit(0)

m = rows[0]
mid = m["id"]
print("ทดสอบคู่", m["homeTeam"]["name"], "vs", m["awayTeam"]["name"], "id", mid,
      "teams", m["homeTeam"].get("id"), m["awayTeam"].get("id"), "league", m["league"].get("id"))

get("/standings", leagueId=m["league"].get("id"), season=m["league"].get("season"))
get("/standings", countryCode="TH", leagueName=m["league"]["name"])
get("/matches/" + str(mid))
get("/events/" + str(mid))
get("/lineups/" + str(mid))
get("/statistics/" + str(mid))
get("/box-score/" + str(mid))
get("/last-five-games", teamId=m["homeTeam"].get("id"))
get("/head-2-head", homeTeamId=m["homeTeam"].get("id"), awayTeamId=m["awayTeam"].get("id"))
print("\nจำนวนการเรียกทั้งหมด", calls[0])

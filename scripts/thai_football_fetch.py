import json, os, re, sys, urllib.parse, urllib.request
from datetime import datetime, timedelta, timezone

# ==== ตั้งค่า (แก้ตรงนี้) ====
# API key ไม่ได้อยู่ในไฟล์นี้ ตั้งเป็น secret ชื่อ HIGHLIGHTLY_API_KEY ใน GitHub (Settings > Secrets and variables > Actions)
# ตัวดึงนี้รันทุก 10 นาที (ดูเวลาใน .github/workflows/thai-football.yml)
# ==========================

BASE = os.environ.get("API_BASE", "https://soccer.highlightly.net")
DATA = os.environ.get("DATA_DIR", "data")
TH = timezone(timedelta(hours=7))
CAP = 95  # เพดานเรียก API ต่อวัน (โควตาฟรี 100/วัน เผื่อไว้ 5)
INTL = [  # ลีกยุโรป/เอเชียที่เอาเฉพาะคู่ที่มีทีมไทย
    "AFC Champions League Elite", "AFC Champions League Two", "ASEAN Club Championship"]
CLUBS = re.compile(r"\b(buriram|bangkok united|port|prachuap|ratchaburi|rayong|ayutthaya|chiang ?rai|"
                   r"si ?sa ?ket|uthai|sukhothai|chonburi|pattani|rasi ?salai|lamphun|pathum)\b", re.I)
LIVE = {"First half", "Second half", "Half time", "Extra time", "Break time", "Penalties", "In progress"}
DONE = {"Finished", "Finished after penalties", "Finished after extra time", "Awarded", "Cancelled", "Postponed"}


LOG_LINES = 200  # เก็บ log ล่าสุดไว้ไม่เกินกี่บรรทัด (ไฟล์ log.txt ในบรานช์ข้อมูล)
API_CALLS_RUN = [0]


def log(msg):
    line = datetime.now(TH).strftime("%d %H:%M") + " " + msg
    print(line)
    try:
        with open(path("log.txt"), encoding="utf-8") as f:
            lines = f.read().splitlines()
    except FileNotFoundError:
        lines = []
    lines.append(line)
    with open(path("log.txt"), "w", encoding="utf-8") as f:
        f.write("\n".join(lines[-LOG_LINES:]) + "\n")


def path(name):
    return os.path.join(DATA, name)


def load(name, default):
    try:
        with open(path(name), encoding="utf-8") as f:
            return json.load(f)
    except FileNotFoundError:
        return default


def save(name, obj):
    with open(path(name), "w", encoding="utf-8") as f:
        json.dump(obj, f, ensure_ascii=False, indent=1)


now = datetime.now(timezone.utc)
st = load("state.json", {})
if st.get("utc_day") != str(now.date()):
    st.update(utc_day=str(now.date()), calls=0)
st.setdefault("matches", {})


def api(p, **params):
    if st["calls"] >= CAP:
        raise RuntimeError("ถึงเพดานโควตาวันนี้")
    st["calls"] += 1
    API_CALLS_RUN[0] += 1
    url = BASE + p + ("?" + urllib.parse.urlencode(params) if params else "")
    req = urllib.request.Request(url, headers={"x-rapidapi-key": os.environ["HIGHLIGHTLY_API_KEY"],
                                               "User-Agent": "thai-alert"})
    with urllib.request.urlopen(req, timeout=20) as r:
        return json.load(r)


def matches(group, date):
    key = {"countryCode": "TH"} if group == "TH" else {"leagueName": group}
    data = api("/matches", date=date, timezone="Asia/Bangkok", limit=100, **key)["data"]
    return [m for m in data if CLUBS.search(m["homeTeam"]["name"]) or CLUBS.search(m["awayTeam"]["name"])]


def check(date):
    # โหมดตรวจว่าลีกไหนมีข้อมูลในวันนั้น ใช้ก่อนเปิดระบบจริง
    for group in ["TH"] + INTL:
        found = matches(group, date)
        print(group, "->", len(found), "คู่")
        for m in found:
            print("  ", m["id"], m["league"]["name"], m["homeTeam"]["name"],
                  m["state"]["score"].get("current"), m["awayTeam"]["name"])
        if found and group == "TH":
            print("  events:", json.dumps(api(f"/events/{found[0]['id']}"), ensure_ascii=False)[:1500])


def record(m, group):
    s = st["matches"].setdefault(str(m["id"]), {"sent": []})
    s.update(group=group, date=m["date"], league=m["league"]["name"], home=m["homeTeam"]["name"],
             away=m["awayTeam"]["name"], status=m["state"]["description"],
             score=m["state"]["score"].get("current") or "0 - 0", clock=m["state"].get("clock"))


def due(s):
    start = datetime.fromisoformat(s["date"].replace("Z", "+00:00"))
    return s["status"] not in DONE and start - timedelta(minutes=5) <= now <= start + timedelta(hours=3, minutes=30)


def main():
    alerts = load("alerts.json", [])

    def alert(mid, s, key, text):
        if key in s["sent"]:
            return
        s["sent"].append(key)
        alerts.append({"id": f"{mid}|{key}", "at": now.isoformat(),
                       "text": f"{text} · {s['home']} {s['score']} {s['away']} ({s['league']})"})

    today = str(now.astimezone(TH).date())
    if st.get("planned") != today:
        st["matches"] = {k: v for k, v in st["matches"].items() if due(v)}
        for g in ["TH"] + INTL:
            for m in matches(g, today):
                record(m, g)
        st["planned"] = today
        log(f"วางแผนวัน {today}: {len(st['matches'])} คู่")

    active = {k: v for k, v in st["matches"].items() if due(v)}
    days = {(v["group"], str(datetime.fromisoformat(v["date"].replace("Z", "+00:00")).astimezone(TH).date()))
            for v in active.values()}
    for g, d in days:
        for m in matches(g, d):
            if str(m["id"]) in active:
                record(m, g)

    if not active:
        log("ไม่มีคู่ในช่วงแข่ง")
        save("alerts.json", alerts[-200:])
        save("live.json", {"updated_at": now.isoformat(), "matches": [], "alerts": alerts[-50:]})
        return

    for mid, s in active.items():
        status = s["status"]
        started = status in LIVE or (status in DONE and status not in ("Cancelled", "Postponed"))
        if not started:
            continue
        changed = s.get("last") != [status, s["score"]]
        if status in LIVE:
            alert(mid, s, "kickoff", "🟢 เริ่มแข่ง")
        if status == "Half time":
            alert(mid, s, "half", "⏸️ พักครึ่ง")
        if changed:  # เรียกเหตุการณ์เฉพาะตอนสกอร์หรือสถานะเปลี่ยน
            seen = {}
            for e in api(f"/events/{mid}"):
                icon = {"Goal": "⚽ ประตู", "Penalty": "⚽ จุดโทษเข้", "Own Goal": "⚽ เข้าประตูตัวเอง",
                        "Yellow Card": "🟨 ใบเหลือง", "Red Card": "🟥 ใบแดง"}.get(e["type"])
                if not icon:
                    continue
                base = f"{e['type']}|{e['time']}|{e.get('player')}"
                seen[base] = seen.get(base, 0) + 1
                alert(mid, s, f"{base}|{seen[base]}", f"{icon} {e['time']}' {e.get('player') or ''} ({e['team']['name']})")
        if s.get("last") != [status, s["score"]]:
            log(f"{s['home']} {s['score']} {s['away']} [{status}]")
        if status.startswith("Finished"):
            alert(mid, s, "full", "🏁 หมดเวลา")
        s["last"] = [status, s["score"]]

    save("alerts.json", alerts[-200:])
    public = [{k: v[k] for k in ("date", "league", "home", "away", "status", "score", "clock")}
              for v in st["matches"].values()]
    save("live.json", {"updated_at": now.isoformat(), "matches": sorted(public, key=lambda x: x["date"]),
                       "alerts": alerts[-50:]})


os.makedirs(DATA, exist_ok=True)
before = st["calls"]
try:
    if len(sys.argv) > 2 and sys.argv[1] == "--check":
        check(sys.argv[2])
    else:
        main()
except Exception as e:
    log(f"ERROR {type(e).__name__}: {e}")
    raise
finally:
    save("state.json", st)
    log(f"รอบนี้ใช้ API {st['calls'] - before} ครั้ง / วันนี้ {st['calls']}")

import json, os, re, sys, urllib.parse, urllib.request
from datetime import datetime, timedelta, timezone

# ==== ตั้งค่า (แก้ตรงนี้) ====
# API key ไม่ได้อยู่ในไฟล์นี้ ตั้งเป็น secret ชื่อ HIGHLIGHTLY_API_KEY ใน GitHub (Settings > Secrets and variables > Actions)
# ตัวดึงนี้รันทุก 5 นาที (ดูเวลาใน .github/workflows/thai-football.yml)
# ==========================

BASE = os.environ.get("API_BASE", "https://soccer.highlightly.net")
DATA = os.environ.get("DATA_DIR", "data")
TH = timezone(timedelta(hours=7))
DETAIL_BUDGET = 85  # ดึงรายละเอียดคู่จบเกมได้ต่อเมื่อใช้ไม่เกินนี้ในวันนั้น
DETAIL_LIVE_SEC = 900  # ระหว่างแข่งดึงรายละเอียดซ้ำทุกกี่วินาที (900 = 15 นาที)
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
    s.update(id=m["id"], group=group, date=m["date"], league=m["league"]["name"], home=m["homeTeam"]["name"],
             away=m["awayTeam"]["name"], league_id=m["league"].get("id"), season=m["league"].get("season"), league_logo=m["league"].get("logo"), home_logo=m["homeTeam"].get("logo"), away_logo=m["awayTeam"].get("logo"),
             status=m["state"]["description"],
             score=m["state"]["score"].get("current") or "0 - 0", clock=m["state"].get("clock"))


def archive(date, found):
    # เก็บผลรายวันไว้ที่ days/YYYY-MM-DD.json รวมกับของเดิม (ไม่เรียก API เพิ่ม)
    os.makedirs(path("days"), exist_ok=True)
    fp = os.path.join("days", date + ".json")
    try:
        with open(path(fp), encoding="utf-8") as f:
            old = {x["id"]: x for x in json.load(f)}
    except FileNotFoundError:
        old = {}
    for m in found:
        old[m["id"]] = {"id": m["id"], "date": m["date"], "league": m["league"]["name"],
                        "home": m["homeTeam"]["name"], "away": m["awayTeam"]["name"],
                        "home_logo": m["homeTeam"].get("logo"), "away_logo": m["awayTeam"].get("logo"),
                        "score": m["state"]["score"].get("current") or "0 - 0",
                        "status": m["state"]["description"]}
    with open(path(fp), "w", encoding="utf-8") as f:
        json.dump(sorted(old.values(), key=lambda x: x["date"]), f, ensure_ascii=False, indent=1)


def due(s):
    start = datetime.fromisoformat(s["date"].replace("Z", "+00:00"))
    return s["status"] not in DONE and start - timedelta(minutes=5) <= now <= start + timedelta(hours=3, minutes=30)


def matches_or_skip(group, date):
    # ถึงเพดานโควตาแล้ว: ข้ามการดึงรอบนี้ แต่ยังบันทึก live.json ตามที่มีอยู่ (ไม่ให้แจ้งเตือนหยุดทั้งรอบ)
    try:
        return matches(group, date)
    except RuntimeError as e:
        log(f"ข้าม {group} {date}: {e}")
        return None


def main():
    alerts = load("alerts.json", [])

    def alert(mid, s, key, text, kind, side=None):
        if key in s["sent"]:
            return
        s["sent"].append(key)
        alerts.append({"id": f"{mid}|{key}", "at": now.isoformat(timespec="milliseconds"),
                       "text": f"{text} · {s['home']} {s['score']} {s['away']} ({s['league']})",
                       "kind": kind, "side": side, "home": s["home"], "away": s["away"], "score": s["score"],
                       "league": s["league"], "league_logo": s.get("league_logo"),
                       "home_logo": s.get("home_logo"), "away_logo": s.get("away_logo")})

    today = str(now.astimezone(TH).date())
    if st.get("planned") != today:
        st["matches"] = {k: v for k, v in st["matches"].items() if due(v)}
        found_today = []
        complete = True
        for g in ["TH"] + INTL:
            got = matches_or_skip(g, today)
            if got is None:
                complete = False
                continue
            for m in got:
                record(m, g)
                found_today.append(m)
        if found_today:
            archive(today, found_today)
        if complete:
            st["planned"] = today
        log(f"วางแผนวัน {today}: {len(st['matches'])} คู่")

    active = {k: v for k, v in st["matches"].items() if due(v)}
    days = {(v["group"], str(datetime.fromisoformat(v["date"].replace("Z", "+00:00")).astimezone(TH).date()))
            for v in active.values()}
    for g, d in days:
        found = matches_or_skip(g, d)
        if found is None:
            continue
        archive(d, found)
        for m in found:
            if str(m["id"]) in active:
                record(m, g)

    if not active:
        log("ไม่มีคู่ในช่วงแข่ง")  # ยังคงเขียนรายการวันนี้ (รวมคู่ที่จบแล้ว) เพื่อให้หน้าเว็บเห็นผลและดึงรายละเอียด

    for mid, s in active.items():
        status = s["status"]
        started = status in LIVE or (status in DONE and status not in ("Cancelled", "Postponed"))
        if not started:
            continue
        changed = s.get("last") != [status, s["score"]]
        if status in LIVE:
            alert(mid, s, "kickoff", "🟢 เริ่มแข่ง", "kickoff")
        if status == "Half time":
            alert(mid, s, "half", "⏸️ พักครึ่ง", "half")
        # ไม่เรียก /events แล้ว: แจ้งเฉพาะเมื่อสกอร์เปลี่ยนจากรอบก่อน (ชื่อคนยิงไม่แสดง)
        last = s.get("last")
        if last and last[1] != s["score"] and started:
            side = None   # ฝั่งที่ทำประตู = ฝั่งที่สกอร์เพิ่มขึ้น
            try:
                ph, pa = [int(x) for x in str(last[1]).split("-")]
                nh, na = [int(x) for x in str(s["score"]).split("-")]
                side = "home" if nh > ph else ("away" if na > pa else None)
            except ValueError:
                side = None
            alert(mid, s, f"score|{s['score']}", "⚽ สกอร์", "score", side)
        if status.startswith("Finished"):
            alert(mid, s, "full", "🏁 หมดเวลา", "full")
        s["last"] = [status, s["score"]]

    save("alerts.json", alerts[-200:])
    public = [{k: (int(mid) if k == "id" else v.get(k)) for k in ("id", "date", "league", "league_logo", "home", "away", "home_logo", "away_logo", "status", "score", "clock")}
              for mid, v in st["matches"].items()]
    save("live.json", {"updated_at": now.isoformat(timespec="milliseconds"), "matches": sorted(public, key=lambda x: x["date"]),
                       "alerts": alerts[-50:]})
    try:
        extras()
    except Exception as e:
        log(f"extras ERROR {type(e).__name__}: {e}")


def extras():
    # ตารางคะแนนวันละครั้ง และรายละเอียดคู่ที่จบแล้ว (ประตู ไลน์อัพ) เก็บเป็นไฟล์แยก
    # ห่อด้วย try ใน main เพื่อไม่ให้กระทบการแจ้งเตือนเดิม
    td = str(now.astimezone(TH).date())
    # ตารางคะแนนเฉพาะลีกไทย (ไม่หยิบลีกเอเชียที่เจอเป็นคนแรก)
    league = next((v for v in st["matches"].values() if v.get("group") == "TH" and v.get("league_id")), None)
    if league and st.get("standings_day") != td:
        lid, season = league["league_id"], league.get("season")
        data = api("/standings", leagueId=lid, season=season)
        rows = []
        for g in data.get("groups", []):
            for r in g.get("standings", []):
                h, a = r.get("home", {}), r.get("away", {})
                w = h.get("wins", 0) + a.get("wins", 0)
                d = h.get("draws", 0) + a.get("draws", 0)
                gf = h.get("scoredGoals", 0) + a.get("scoredGoals", 0)
                ga = h.get("receivedGoals", 0) + a.get("receivedGoals", 0)
                rows.append({"team": r["team"]["name"], "logo": r["team"].get("logo"),
                             "played": h.get("games", 0) + a.get("games", 0), "won": w, "drawn": d,
                             "lost": h.get("loses", 0) + a.get("loses", 0), "gf": gf, "ga": ga,
                             "gd": gf - ga, "points": 3 * w + d})
        rows.sort(key=lambda x: (-x["points"], -x["gd"], -x["gf"]))
        save("standings.json", {"updated_at": now.isoformat(timespec="milliseconds"), "table": rows})
        st["standings_day"] = td
    os.makedirs(path("detail"), exist_ok=True)
    now_ts = now.timestamp()
    at = st.setdefault("detail_at", {})     # เวลาที่ดึงรายละเอียดล่าสุดของแต่ละคู่
    final = st.setdefault("detail_final", {})  # ดึงตอนจบแล้วครั้งหนึ่งแล้ว
    for mid, v in st["matches"].items():
        live = v["status"] in LIVE
        done = v["status"].startswith("Finished")
        if not (live or done):
            continue
        if done and final.get(mid):
            continue
        fp = os.path.join("detail", mid + ".json")
        if live and os.path.exists(path(fp)) and now_ts - at.get(mid, 0) < DETAIL_LIVE_SEC:
            continue  # ระหว่างแข่งดึงซ้ำทุก 15 นาที เพื่อไม่ให้ใช้โควตาเกิน
        if st["calls"] >= DETAIL_BUDGET:  # กันชน: ถ้าใช้โควตาไปมากแล้ว ข้ามไปก่อนเพื่อไม่ให้การแจ้งเตือนหยุด
            log("ข้ามรายละเอียดคู่ เพราะใกล้เพดานโควตา")
            break
        md = api("/matches/" + mid)
        md = md[0] if isinstance(md, list) and md else (md if isinstance(md, dict) else {})
        events = [{"time": e.get("time"), "type": e.get("type"), "player": e.get("player"),
                   "assist": e.get("assist"), "team": (e.get("team") or {}).get("name")}
                  for e in md.get("events", []) if e.get("type")]
        save(fp, {"id": mid, "updated_at": now.isoformat(timespec="milliseconds"), "live": live, "events": events})
        at[mid] = now_ts
        if done:
            final[mid] = True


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

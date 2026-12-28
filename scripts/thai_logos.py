# เก็บโลโก้ทีมบอลไทยจากลิงก์ที่ Highlightly ให้มา ลงในบรานช์ thai-football-data
# ทำงานหลังดึงข้อมูลแต่ละรอบ · โหลดเฉพาะรูปที่ยังไม่มี · ล้มเหลวไม่หยุดระบบ (exit 0 เสมอ)
# ผล: logos/<ชื่อไฟล์>.png และ logos/index.json = {ลิงก์เดิม: ชื่อไฟล์} ให้แอปอ่านจาก GitHub แทนลิงก์เดิม
import json, os, glob, sys, urllib.request

DATA = os.environ.get("DATA_DIR", "data")
OUT = os.path.join(DATA, "logos")
UA = {"User-Agent": "Mozilla/5.0 (deskclock logo collector)"}


def urls():
    found = set()
    files = glob.glob(os.path.join(DATA, "days", "*.json")) + [os.path.join(DATA, "live.json")]
    for fp in files:
        try:
            with open(fp, encoding="utf-8") as f:
                d = json.load(f)
        except (OSError, ValueError):
            continue
        rows = d.get("matches", []) if isinstance(d, dict) else d
        for m in rows or []:
            for k in ("home_logo", "away_logo"):
                if m.get(k):
                    found.add(m[k])
    return sorted(found)


def main():
    os.makedirs(OUT, exist_ok=True)
    idx_path = os.path.join(OUT, "index.json")
    try:
        with open(idx_path, encoding="utf-8") as f:
            index = json.load(f)
    except (OSError, ValueError):
        index = {}
    got = fail = 0
    for url in urls():
        name = os.path.basename(url.split("?")[0]) or "logo.png"
        if index.get(url) and os.path.exists(os.path.join(OUT, index[url])):
            continue
        try:
            req = urllib.request.Request(url, headers=UA)
            with urllib.request.urlopen(req, timeout=20) as r:
                data = r.read()
            if not data or len(data) > 2 * 1024 * 1024:
                raise ValueError("ขนาดรูปผิดปกติ")
            with open(os.path.join(OUT, name), "wb") as f:
                f.write(data)
            index[url] = name
            got += 1
        except Exception as e:  # ไม่หยุดทั้งรอบ เพราะโลโก้เป็นของเสริม
            fail += 1
            print("โหลดโลโก้ไม่ได้:", url, e, file=sys.stderr)
    with open(idx_path, "w", encoding="utf-8") as f:
        json.dump(index, f, ensure_ascii=False, indent=1, sort_keys=True)
    print("โลโก้: โหลดใหม่ %d · ล้มเหลว %d · ทั้งหมด %d" % (got, fail, len(index)))


if __name__ == "__main__":
    main()
    sys.exit(0)

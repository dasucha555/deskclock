"""สร้าง holidays.json และ version.json จาก python-holidays + custom.json (รันโดย GitHub Actions)"""
import datetime
import hashlib
import json
import re
import sys

import holidays

# ชื่อยาวจาก python-holidays -> ชื่อสั้นที่พอดีกับปฏิทิน
FATHER = "คล้ายวันเฉลิมพระชนมพรรษาพระบาทสมเด็จพระบรมชนกาธิเบศร มหาภูมิพลอดุลยเดชมหาราช บรมนาถบพิตร"
QUEEN_MOTHER = "วันเฉลิมพระชนมพรรษาสมเด็จพระบรมราชชนนีพันปีหลวง"
KING = "วันเฉลิมพระชนมพรรษาพระบาทสมเด็จพระปรเมนทรรามาธิบดีศรีสินทรมหาวชิราลงกรณ พระวชิรเกล้าเจ้าอยู่หัว"
QUEEN = "วันเฉลิมพระชนมพรรษาสมเด็จพระนางเจ้าสุทิดา พัชรสุธาพิมลลักษณ พระบรมราชินี"
CHAKRI = "วันพระบาทสมเด็จพระพุทธยอดฟ้าจุฬาโลกมหาราช และวันที่ระลึกมหาจักรีบรมราชวงศ์"
SHORT = {
    "วัน" + FATHER + "; วันชาติ; วันพ่อแห่งชาติ": "วันพ่อแห่งชาติ",
    "ชดเชยวัน" + FATHER + "; ชดเชยวันชาติ; ชดเชยวันพ่อแห่งชาติ": "ชดเชยวันพ่อฯ",
    QUEEN_MOTHER + "; วันแม่แห่งชาติ": "วันแม่แห่งชาติ",
    "ชดเชย" + QUEEN_MOTHER + "; ชดเชยวันแม่แห่งชาติ": "ชดเชยวันแม่ฯ",
    KING: "วันเฉลิมฯ ร.10",
    "ชดเชย" + KING: "ชดเชยวันเฉลิมฯ ร.10",
    QUEEN: "วันเฉลิมฯ พระราชินี",
    "ชดเชย" + QUEEN: "ชดเชยวันเฉลิมฯ พระราชินี",
    CHAKRI: "วันจักรี",
    "ชดเชย" + CHAKRI: "ชดเชยวันจักรี",
}
SKIP = {"วันเด็กแห่งชาติ"}  # ไม่ใช่วันหยุดราชการ


def short(name):
    if name in SHORT:
        return SHORT[name]
    parts = [SHORT.get(p, p) for p in name.split("; ") if p not in SKIP]
    return " / ".join(parts)


def check_date(text):
    return datetime.datetime.strptime(text, "%Y-%m-%d").strftime("%Y%m%d")


def read_json(path, default):
    try:
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    except FileNotFoundError:
        return default


def write_json(path, data):
    with open(path, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=1)
        f.write("\n")


def main():
    today = datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=7))).date()
    years = range(2025, max(2041, today.year + 10))
    days = {}
    for date, name in holidays.country_holidays("TH", years=years, language="th").items():
        label = short(name)
        if label:
            days[date.strftime("%Y%m%d")] = label
    # ถ้าไลบรารีให้ข้อมูลผิดปกติ ให้หยุด (ของเดิมยังอยู่)
    for year in range(2025, 2041):
        count = sum(1 for k in days if k.startswith(str(year)))
        if count < 12:
            sys.exit("ข้อมูลปี %d มีแค่ %d วัน ยกเลิกการอัปเดต" % (year, count))

    custom = read_json("custom.json", {})
    for key, name in custom.get("add", {}).items():
        if not name or re.search(r"[<>|;]", name):
            sys.exit("custom.json: ชื่อวันหยุดไม่ถูกต้อง " + key)
        k = check_date(key)
        days[k] = days[k] + " / " + name if k in days and days[k] != name else name
    for key in custom.get("remove", []):
        days.pop(check_date(key), None)

    days = dict(sorted(days.items()))
    digest = hashlib.sha1(json.dumps(days, ensure_ascii=False, sort_keys=True).encode("utf-8")).hexdigest()[:12]
    version = read_json("version.json", {"web": 2})
    changed = version.get("holidays") != digest
    try:
        stale = (today - datetime.date.fromisoformat(version["checked"])).days >= 7
    except (KeyError, ValueError):
        stale = True
    if changed:
        write_json("holidays.json", {"version": digest, "days": days})
        version["holidays"] = digest
        version["updated"] = today.isoformat()
    if changed or stale:
        version["checked"] = today.isoformat()
        write_json("version.json", version)
    print("changed" if changed else "no change", digest, len(days))


if __name__ == "__main__":
    main()

#!/usr/bin/env python3
"""Save small team logos to logos/<team id>.png for every league slug in data.js.

Old Android devices cannot show the images straight from ESPN, so the page
serves its own copies and only falls back to ESPN when one is missing.
"""
import json
import pathlib
import re
import sys
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parent.parent
TEAMS = "https://site.api.espn.com/apis/site/v2/sports/soccer/%s/teams?limit=1000"
CDN = "https://a.espncdn.com"
PNG = b"\x89PNG\r\n\x1a\n"


def get(url):
    req = urllib.request.Request(url, headers={"User-Agent": "deskclock-logos"})
    with urllib.request.urlopen(req, timeout=30) as res:
        return res.read()


def league_slugs():
    text = (ROOT / "data.js").read_text(encoding="utf-8")
    groups = re.search(r"var FB_GROUPS\s*=\s*\[(.*?)\n\];", text, re.S).group(1)
    return [s for block in re.findall(r"slugs:\s*\[([^\]]*)\]", groups) for s in re.findall(r'"([^"]+)"', block)]


def team_logos(slug):
    data = json.loads(get(TEAMS % slug))
    for entry in data["sports"][0]["leagues"][0]["teams"]:
        team = entry["team"]
        logos = team.get("logos") or []
        href = logos[0].get("href", "") if logos else ""
        if str(team.get("id", "")).isdigit() and href.startswith(CDN + "/i/"):
            yield str(team["id"]), CDN + "/combiner/i?img=" + href[len(CDN):] + "&w=96&h=96"


def main():
    logos = {}
    for slug in league_slugs():
        try:
            logos.update(team_logos(slug))
        except Exception as err:  # one broken league must not stop the others
            print("skip league", slug, err)

    out = ROOT / "logos"
    out.mkdir(exist_ok=True)
    saved = changed = 0
    for team_id, url in sorted(logos.items()):
        try:
            image = get(url)
        except Exception as err:
            print("skip team", team_id, err)
            continue
        if not image.startswith(PNG):
            print("skip team", team_id, "not a PNG")
            continue
        saved += 1
        path = out / (team_id + ".png")
        if not path.exists() or path.read_bytes() != image:
            path.write_bytes(image)
            changed += 1

    print("teams %d, saved %d, changed %d" % (len(logos), saved, changed))
    return 0 if saved else 1


if __name__ == "__main__":
    sys.exit(main())

"""Copy the portal content published in the claude.ai staff dashboard into this repository.

Used by the hourly scheduled Claude task. Usage:
    python3 tools/relay.py PUBLISHED_JSON [ASSET_DIR]

PUBLISHED_JSON is the `site/published` document read from the claude.ai portal
({"content": {...}, "publishedAt": ..., "publishedBy": ...}).
ASSET_DIR (optional) holds photos uploaded in the dashboard, saved as <asset id>.<ext>.

Exit code 0 = content.json changed, 3 = nothing new to publish, 1 = error.
"""
import json, os, re, shutil, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ASSET_ID = re.compile(r"^[A-Za-z0-9_-]+$")


def main():
    if len(sys.argv) < 2:
        print(__doc__); return 1
    doc = json.load(open(sys.argv[1], encoding="utf-8"))
    content = doc.get("content")
    if not isinstance(content, dict) or not isinstance(content.get("pages"), list):
        print("No published content found."); return 1
    asset_dir = sys.argv[2] if len(sys.argv) > 2 else None
    missing = []
    path = os.path.join(ROOT, "content.json")
    prev = json.load(open(path, encoding="utf-8")) if os.path.isfile(path) else {}
    prev_pages = {p.get("id"): p for p in prev.get("pages", [])}
    prev_home = prev.get("home") or {}
    prev_ws = {w.get("id"): w for w in prev_home.get("whatsup") or []}

    def photo(v, old=""):
        if not isinstance(v, str) or not v or v.startswith("img/"):
            return v
        if ASSET_ID.match(v):
            for ext in ("jpg", "jpeg", "png", "webp"):
                src = asset_dir and os.path.join(asset_dir, f"{v}.{ext}")
                if src and os.path.isfile(src):
                    name = f"img/upload-{v.lower()}.{'jpg' if ext == 'jpeg' else ext}"
                    shutil.copyfile(src, os.path.join(ROOT, name))
                    return name
            missing.append(v)
            return old if isinstance(old, str) and old.startswith("img/") else ""
        return ""

    for p in content["pages"]:
        o = prev_pages.get(p.get("id"), {})
        p["photo"] = photo(p.get("photo"), o.get("photo"))
        p["thumb"] = photo(p.get("thumb"), o.get("thumb"))
    home = content.get("home") or {}
    if "hero" in home:
        home["hero"] = photo(home.get("hero"), prev_home.get("hero"))
    for w in home.get("whatsup") or []:
        w["photo"] = photo(w.get("photo"), prev_ws.get(w.get("id"), {}).get("photo"))

    content["publishedAt"] = doc.get("publishedAt")
    old = open(path, encoding="utf-8").read() if os.path.isfile(path) else ""
    new = json.dumps(content, ensure_ascii=False, indent=1) + "\n"
    if old == new:
        print("Nothing new to publish."); return 3
    open(path, "w", encoding="utf-8").write(new)
    if missing:
        print("Photos not found, kept the previous photo or left blank:", ", ".join(missing))
    print("content.json updated.")
    return 0


if __name__ == "__main__":
    sys.exit(main())

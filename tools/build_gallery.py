"""Builds the gallery from the screenshot folder.

    python tools/build_gallery.py            (needs: pip install pillow)

Turns every .png or .jpg in photos/ into web-sized copies in images/ and lists
them in gallery.js. Photos deleted from photos/ leave the gallery too.
photos/ itself is never changed and is not uploaded to GitHub.
"""
import json, os, re
from concurrent.futures import ProcessPoolExecutor
from datetime import datetime, timedelta
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / "photos"
FULL, THUMB = ROOT / "images" / "full", ROOT / "images" / "thumb"
SET_GAP = timedelta(minutes=21)  # shots closer together than this form one set


def taken(path):
    m = re.search(r"(\d{4})-(\d\d)-(\d\d) (\d\d)-(\d\d)-(\d\d)_(\d+)", path.name)
    if m:
        return datetime(*map(int, m.groups()[:6]), int(m[7]) * 1000)
    return datetime.fromtimestamp(path.stat().st_mtime).replace(microsecond=0)


def convert(job):
    src, name = job
    full, thumb = FULL / name, THUMB / name
    new = not (full.exists() and thumb.exists())
    if new:
        im = Image.open(src).convert("RGB")  # new files carry no metadata
        big = im.copy()
        big.thumbnail((2200, 2200), Image.LANCZOS)
        big.save(full, "WEBP", quality=86, method=4)
        im.thumbnail((1200, 900), Image.LANCZOS)
        im.save(thumb, "WEBP", quality=80, method=4)
    with Image.open(full) as im:
        return im.size, new


def main():
    FULL.mkdir(parents=True, exist_ok=True)
    THUMB.mkdir(parents=True, exist_ok=True)
    files = [f for f in SOURCE.glob("*") if f.suffix.lower() in (".png", ".jpg", ".jpeg")]
    if not files:
        raise SystemExit(f"No photos found in {SOURCE}")
    files.sort(key=lambda f: (taken(f), f.name))
    names, used = [], set()
    for f in files:
        base = taken(f).strftime("%Y%m%d-%H%M%S-%f")[:-3]
        name, n = base, 2
        while name in used:
            name, n = f"{base}-{n}", n + 1
        used.add(name)
        names.append(name + ".webp")

    with ProcessPoolExecutor(min(8, os.cpu_count() or 4)) as pool:
        done = list(pool.map(convert, zip(files, names)))

    sets, last = [], None
    for f, name, (size, new) in zip(files, names, done):
        if new:
            print("added", f.name)
        if last is None or taken(f) - last > SET_GAP:
            sets.append([])
        sets[-1].append([name, *size])
        last = taken(f)
    for folder in (FULL, THUMB):  # drop copies of photos that are gone
        for old in folder.glob("*.webp"):
            if old.name not in names:
                old.unlink()
    sets.reverse()  # newest set first
    (ROOT / "gallery.js").write_text(
        "// Made by tools/build_gallery.py\nwindow.GALLERY = " + json.dumps(sets, separators=(",", ":")) + ";\n", "utf-8")
    print(f"{len(files)} photos in {len(sets)} sets")


if __name__ == "__main__":
    main()

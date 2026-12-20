"""Pixel diff of the visual.js screenshots. Usage: python3 -I tools/tests/pixdiff.py OUT_DIR"""
import json, sys
from PIL import Image, ImageChops
out = sys.argv[1]
rows = json.load(open(f"{out}/visual.json"))
for r in rows:
    if r["kind"] != "orig":
        continue
    a = Image.open(r["file"]).convert("RGB")
    b = Image.open(r["file"].replace("-orig.png", "-built.png")).convert("RGB")
    built = next(x for x in rows if x["name"] == r["name"] and x["w"] == r["w"] and x["kind"] == "built")
    same_size = a.size == b.size
    diff = ImageChops.difference(a, b).getbbox() if same_size else "size differs"
    print(f'{r["name"]:15} {r["w"]:5}px  size {a.size} vs {b.size}  diff={diff}  '
          f'hscroll={built["hscroll"]}  sticky={built["sticky"]}  h1={built["h1"]}  fonts={len(built["fonts"])}')
    print(f'{"":15} picture areas {r.get("boxes")} -> photos {built.get("boxes")}')

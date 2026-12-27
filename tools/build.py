#!/usr/bin/env python3
"""Build the landing pages from the approved HTML in source/.

The approved files are never edited. Each page is copied and only these mechanical
changes are applied (each one is checked, so a changed source fails loudly):
  - fonts served as WOFF2 (same families and weights)
  - og:url added next to the canonical; domain / OG image / privacy / WhatsApp number
    filled from tools/config.json when they are set (empty = bracket stays). With a
    domain and an og_photo, the share image (og.jpg) is made from the hero photo
  - tracking loader (window.SU_TRACK) after the TRACKING [IG] comment
  - an id on the hero, each section and the footer (for section reports)
  - width/height on the logo images, lazy loading on the footer logo
  - each empty picture area (data-picture-slot) replaced by its photo from photos/,
    when config lists one: an <img> filling the same box (object-fit: cover), alt =
    the area's aria-label, the hero scrim stays on top
  - fonts and logo copied from assets-web/ into the page's assets/
  - the page script replaced by tools/templates/runtime.js (same validation,
    messages and thank-you state; adds lead delivery and tracking)
  - a page with "thank_you" in config also gets that file copied as is next to it, named
    "thank_you_file" (thankyou-healthcare.html, as on IG's site); its form opens it after
    a successful send
Run: python3 tools/build.py
"""
import json
import os
import re
import shutil
import sys

from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def read(p):
    with open(os.path.join(ROOT, p), encoding="utf-8") as f:
        return f.read()


def sub_once(html, old, new, count=1, what=""):
    n = html.count(old)
    if n != count:
        sys.exit(f"build: expected {count} x {what or old!r}, found {n}")
    return html.replace(old, new)


SLOT = re.compile(r'<div data-picture-slot aria-label="([^"]+)" style="([^"]+)">[^<]*</div>')
HERO_SLOT_STYLE = "position: absolute; inset: 0; "
SIDE_SLOT_STYLE = "flex: 1 1 340px; min-width: 0; aspect-ratio: 4 / 3; "


def place_photos(name, page, html):
    photos = page.get("photos", {})
    img_dir = os.path.join(ROOT, os.path.dirname(page["out"]), "assets", "img")

    def repl(m):
        alt, style = m.group(1), m.group(2)
        src = photos.get(alt)
        if not src:
            return m.group(0)  # no photo yet: the area stays as it is
        im = Image.open(os.path.join(ROOT, src))
        w, h = im.size
        base = os.path.splitext(os.path.basename(src))[0].rsplit("-", 1)[-1]  # mba-saudi-hero -> hero
        os.makedirs(img_dir, exist_ok=True)
        if style.startswith(HERO_SLOT_STYLE):
            shutil.copyfile(os.path.join(ROOT, src), os.path.join(img_dir, base + ".webp"))
            return (f'<img data-photo src="assets/img/{base}.webp" alt="{alt}" width="{w}" height="{h}" '
                    f'fetchpriority="high" decoding="async" style="position: absolute; inset: 0; '
                    f'width: 100%; height: 100%; object-fit: cover; display: block">')
        if style.startswith(SIDE_SLOT_STYLE):
            shutil.copyfile(os.path.join(ROOT, src), os.path.join(img_dir, base + ".webp"))
            half = im.resize((w // 2, h // 2), Image.LANCZOS)
            half.save(os.path.join(img_dir, f"{base}-{w // 2}.webp"), "WEBP", quality=82, method=6)
            return (f'<img data-photo src="assets/img/{base}.webp" '
                    f'srcset="assets/img/{base}-{w // 2}.webp {w // 2}w, assets/img/{base}.webp {w}w" '
                    f'sizes="(max-width: 875px) calc(100vw - 48px), 462px" alt="{alt}" width="{w}" height="{h}" '
                    f'loading="lazy" decoding="async" style="flex: 1 1 340px; min-width: 0; aspect-ratio: 4 / 3; '
                    f'height: auto; object-fit: cover; border-radius: 18.9px; display: block; background: #dbe1e7">')
        sys.exit(f"build: {name}: unknown picture area style for {alt!r}")

    html, n = SLOT.subn(repl, html)
    if n != 2:
        sys.exit(f"build: {name}: expected 2 picture areas, found {n}")
    unknown = set(photos) - {alt for alt, _ in SLOT.findall(read(page["source"]))}
    if unknown:
        sys.exit(f"build: {name}: photos listed for areas that do not exist: {unknown}")
    return html


def make_og(page):
    """Share image 1200 x 630: the hero photo, a navy shade at the top, the white logo top right."""
    from PIL import ImageDraw
    W, H = 1200, 630
    im = Image.open(os.path.join(ROOT, page["og_photo"])).convert("RGB")
    s = max(W / im.width, H / im.height)
    im = im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS)
    x, y = (im.width - W) // 2, (im.height - H) // 2
    im = im.crop((x, y, x + W, y + H)).convert("RGBA")
    shade = Image.new("RGBA", (W, H))
    d = ImageDraw.Draw(shade)
    for j in range(H // 2):  # soft navy band at the top for the logo
        d.line([(0, j), (W, j)], fill=(13, 21, 42, round(170 * (1 - j / (H / 2)))))
    im = Image.alpha_composite(im, shade)
    logo = Image.open(os.path.join(ROOT, "assets-web", "img", "ig-logo-white.png")).convert("RGBA")
    lh = 84
    logo = logo.resize((round(logo.width * lh / logo.height), lh), Image.LANCZOS)
    im.alpha_composite(logo, (W - logo.width - 48, 40))
    out = os.path.join(ROOT, os.path.dirname(page["out"]), "assets", "img", "og.jpg")
    os.makedirs(os.path.dirname(out), exist_ok=True)
    im.convert("RGB").save(out, "JPEG", quality=85, optimize=True, progressive=True)


def build(name, page, cfg):
    html = read(page["source"])

    # fonts -> WOFF2
    html = sub_once(
        html,
        '<link rel="preload" href="assets/fonts/graphology-bold.ttf" as="font" type="font/ttf" crossorigin>',
        '<link rel="preload" href="assets/fonts/graphology-bold.woff2" as="font" type="font/woff2" crossorigin>',
        what="font preload",
    )
    html, n = re.subn(
        r'src:url\("assets/fonts/([A-Za-z_-]+)\.ttf"\)',
        r'src:url("assets/fonts/\1.woff2") format("woff2")',
        html,
    )
    if n != 4:
        sys.exit(f"build: expected 4 @font-face, found {n}")

    # og:url next to the canonical
    html = sub_once(
        html,
        '<meta property="og:type" content="website">',
        f'<meta property="og:type" content="website">\n<meta property="og:url" content="[IG: domain]/ar/{name}">',
        what="og:type",
    )

    # tracking loader
    tr = {k: str(cfg["tracking"].get(k, "")).strip() for k in ("ga4", "meta", "snap", "clarity", "tiktok")}
    head = read("tools/templates/head-tracking.html").replace("__SU_TRACK__", json.dumps(tr))
    marker = "The Lead event is already fired by the script at the end of this file, after a successful send. -->"
    html = sub_once(html, marker, marker + "\n" + head.rstrip("\n"), what="TRACKING comment")

    # ids for section reports
    html = sub_once(html, '<header class="dk" style=', '<header id="hero" class="dk" style=', what="hero header")
    ids = page["sections"]
    parts = html.split("<section ")
    if len(parts) - 1 != len(ids):
        sys.exit(f"build: {name} has {len(parts) - 1} sections, config lists {len(ids)}")
    html = parts[0] + "".join(f'<section id="{i}" ' + p for i, p in zip(ids, parts[1:]))
    html = sub_once(html, '<footer class="dk foot"', '<footer id="footer" class="dk foot"', what="footer")

    # logo images: intrinsic size (904 x 412), lazy footer logo
    html = sub_once(
        html,
        '<img src="assets/img/ig-logo-white.png" alt="Innovation Gate" style="height: 52px; width: auto; display: block">',
        '<img src="assets/img/ig-logo-white.png" alt="Innovation Gate" width="904" height="412" fetchpriority="high" style="height: 52px; width: auto; display: block">',
        what="hero logo",
    )
    html = sub_once(
        html,
        '<img src="assets/img/ig-logo-white.png" alt="Innovation Gate" style="height: 40px; width: auto">',
        '<img src="assets/img/ig-logo-white.png" alt="Innovation Gate" width="904" height="412" loading="lazy" decoding="async" style="height: 40px; width: auto">',
        what="footer logo",
    )

    # photos
    html = place_photos(name, page, html)

    # page script
    start = html.rfind("<script>\n(function () {")
    end = html.rfind("</script>\n</body>")
    if start < 0 or end < start:
        sys.exit("build: page script not found")
    fn = cfg["functions_url"].rstrip("/")
    js = (
        read("tools/templates/runtime.js")
        .replace("__PAGE__", name)
        .replace("__LEAD_ENDPOINT__", fn + "/" + cfg["lead_function"])
        .replace("__TRACK_ENDPOINT__", fn + "/" + cfg["track_function"])
        .replace("__SHEET_URL__", cfg.get("sheet_url", "").strip())
        .replace("__F3__", page["f3"])
        .replace("__F4__", page["f4"])
        .replace("__THANKS_URL__", page.get("thank_you_file", "") if page.get("thank_you") else "")
    )
    html = html[:start] + "<script>\n" + js.rstrip("\n") + "\n" + html[end:]

    # values IG supplies later
    domain = cfg.get("domain", "").strip().rstrip("/")
    if domain:
        html = sub_once(html, "[IG: domain]", domain, count=2, what="[IG: domain]")
    og = cfg.get("og_image", "").strip()
    if not og and domain and page.get("og_photo"):
        make_og(page)
        og = f"{domain}/ar/{name}/assets/img/og.jpg"
    if og:
        html = sub_once(html, "[IG: OG image URL]", og, what="[IG: OG image URL]")
    privacy = cfg.get("privacy_url", "").strip()
    if privacy:
        html = sub_once(html, 'href="#privacy"', f'href="{privacy}"', count=2, what="privacy links")
    wa = re.sub(r"\D", "", cfg.get("whatsapp_number", ""))
    if wa:  # some pages have no WhatsApp links (healthcare is form only)
        html = html.replace("https://wa.me/?text=", f"https://wa.me/{wa}?text=")
        html = html.replace("[الرقم]", f'<span dir="ltr">+{wa}</span>')

    out = os.path.join(ROOT, page["out"])
    os.makedirs(os.path.dirname(out), exist_ok=True)
    # shared files every page needs: WOFF2 fonts and the white logo (assets-web/)
    for sub in ("fonts", "img"):
        src_dir = os.path.join(ROOT, "assets-web", sub)
        dst_dir = os.path.join(os.path.dirname(out), "assets", sub)
        os.makedirs(dst_dir, exist_ok=True)
        for f in os.listdir(src_dir):
            shutil.copyfile(os.path.join(src_dir, f), os.path.join(dst_dir, f))
    with open(out, "w", encoding="utf-8") as f:
        f.write(html)
    print(f"built {page['out']} ({len(html.encode('utf-8'))} bytes)")
    # optional thank-you page, next to the page (same name as on IG's site, so uploads match it);
    # the form goes there after a successful send
    if page.get("thank_you"):
        ty = os.path.join(os.path.dirname(out), page["thank_you_file"])
        shutil.copyfile(os.path.join(ROOT, page["thank_you"]), ty)
        print(f"built {os.path.relpath(ty, ROOT)}")


def main():
    cfg = json.loads(read("tools/config.json"))
    for name, page in cfg["pages"].items():
        build(name, page, cfg)


if __name__ == "__main__":
    main()

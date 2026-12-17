#!/usr/bin/env python3
"""Build the landing pages from the approved HTML in source/.

The approved files are never edited. Each page is copied and only these mechanical
changes are applied (each one is checked, so a changed source fails loudly):
  - fonts served as WOFF2 (same families and weights)
  - og:url added next to the canonical; domain / OG image / privacy / WhatsApp number
    filled from tools/config.json when they are set (empty = bracket stays)
  - tracking loader (window.SU_TRACK) after the TRACKING [IG] comment
  - an id on the hero, each section and the footer (for section reports)
  - width/height on the logo images, lazy loading on the footer logo
  - the page script replaced by tools/templates/runtime.js (same validation,
    messages and thank-you state; adds lead delivery and tracking)
Run: python3 tools/build.py
"""
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def read(p):
    with open(os.path.join(ROOT, p), encoding="utf-8") as f:
        return f.read()


def sub_once(html, old, new, count=1, what=""):
    n = html.count(old)
    if n != count:
        sys.exit(f"build: expected {count} x {what or old!r}, found {n}")
    return html.replace(old, new)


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
    )
    html = html[:start] + "<script>\n" + js.rstrip("\n") + "\n" + html[end:]

    # values IG supplies later
    domain = cfg.get("domain", "").strip().rstrip("/")
    if domain:
        html = sub_once(html, "[IG: domain]", domain, count=2, what="[IG: domain]")
    og = cfg.get("og_image", "").strip()
    if og:
        html = sub_once(html, "[IG: OG image URL]", og, what="[IG: OG image URL]")
    privacy = cfg.get("privacy_url", "").strip()
    if privacy:
        html = sub_once(html, 'href="#privacy"', f'href="{privacy}"', count=2, what="privacy links")
    wa = re.sub(r"\D", "", cfg.get("whatsapp_number", ""))
    if wa:
        html = sub_once(html, "https://wa.me/?text=", f"https://wa.me/{wa}?text=", count=2, what="WhatsApp links")
        html = sub_once(html, "[الرقم]", f'<span dir="ltr">+{wa}</span>', what="[الرقم]")

    out = os.path.join(ROOT, page["out"])
    os.makedirs(os.path.dirname(out), exist_ok=True)
    with open(out, "w", encoding="utf-8") as f:
        f.write(html)
    print(f"built {page['out']} ({len(html.encode('utf-8'))} bytes)")


def main():
    cfg = json.loads(read("tools/config.json"))
    for name, page in cfg["pages"].items():
        build(name, page, cfg)


if __name__ == "__main__":
    main()

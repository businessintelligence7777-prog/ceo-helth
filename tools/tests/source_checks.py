"""View-source checks + banned words. Usage: python3 -I tools/tests/source_checks.py FILE..."""
import re, sys, json
BANNED = ["معتمد", "معترف به", "معادلة", "accredited", "recognised", "recognized"]
for path in sys.argv[1:]:
    h = open(path, encoding="utf-8").read()
    faq = re.search(r'<div class="faq">(.*?)</div></div></section>', h, re.S).group(1)
    q = re.findall(r"<summary>(.*?)</summary>", faq)
    a = re.findall(r'<div class="ans">(.*?)</div>', faq, re.S)
    ld = json.loads(re.search(r'<script type="application/ld\+json">(.*?)</script>', h, re.S).group(1))
    print(path)
    print("  h1:", h.count("<h1"), "| title:", bool(re.search(r"<title>[^<]+</title>", h)),
          "| description:", 'name="description"' in h,
          "| og:", sorted(set(re.findall(r'property="(og:[a-z]+)"', h))))
    print("  FAQ in source:", len(q), "questions,", len(a), "answers | schema:", len(ld["mainEntity"]),
          "| bracket answers in schema:", any("[" in e["acceptedAnswer"]["text"] for e in ld["mainEntity"]))
    print("  ids:", re.findall(r'<(?:header|section|footer) id="([^"]+)"', h))
    text = h.lower()
    for w in BANNED:
        for m in re.finditer(re.escape(w.lower()), text):
            line = h[:m.start()].count("\n") + 1
            ctx = h[max(0, m.start() - 60): m.end() + 20].replace("\n", " ")
            print(f"  BANNED '{w}' line {line}: …{ctx}…")
    print("  secrets:", [k for k in ("service_role", "sb_secret", "SUPABASE_SERVICE", "eyJ") if k in h] or "none")

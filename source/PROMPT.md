# Prompt for Claude Code — Innovation Gate landing pages

Paste everything below this line into Claude Code, run from the folder that contains this file.

---

You are implementing two Arabic landing pages for Innovation Gate (IG). The design and copy are finished and approved. Your job is to ship them exactly as they are and wire the parts that need a backend. You are not designing or writing.

## What is in this folder

- `mba-saudi.html` — final page for `/ar/mba-saudi`. Source of truth for that page.
- `mba-healthcare.html` — final page for `/ar/mba-healthcare`. Source of truth for that page.
- `assets/fonts/` — Graphology (400, 500, 700) and Montserrat (variable). The only fonts allowed.
- `assets/img/` — the official IG logo, white and blue variants.
- `reference/brand-rules.md` and `reference/tokens.json` — IG brand rules and exact values. Read them before touching any style.
- `content/saudi.md` and `content/healthcare.md` — the copy documents the pages were built from, including the audience logic, SEO fields and tracking rules. Read both first.

## The one rule

Reproduce the two HTML files exactly. Every word, colour, size, spacing value, radius, section order and behaviour stays as written.

- Do not rewrite, shorten, translate, "improve" or correct any copy. That includes the dialect wording; it is intentional.
- Do not add sections, testimonials, statistics, badges, icons, images, animations, a nav menu, or links. The only outbound link allowed is WhatsApp.
- Do not swap fonts, add a CSS framework, or change the inline values. If you move the pages into a framework (Next.js, Astro, WordPress theme, etc.), the rendered result must match the HTML files pixel for pixel at 390 px, 768 px and 1360 px wide.
- Keep `lang="ar"` and `dir="rtl"`. The logo stays physically on the left in the hero and the footer; do not mirror it.
- The FAQ answers must stay in the HTML source (`<details>`), not injected by JavaScript.

If something in the files looks like a mistake, stop and ask. Do not fix it yourself.

## Placeholders: leave them alone

Every piece of text in square brackets, such as `[الجامعة]`, `[المدة]`, `[رد IG]`, `[الرقم]` or `[ ]`, is information IG has not supplied yet.

- Never fill a bracket with a guess, an example or a "reasonable default". No invented university names, durations, fees, dates, phone numbers or answers.
- Leave each bracket visible exactly as it is until I give you the real value.
- At the end, give me one list of every bracket still open, per page.

## Banned words and claims

Never introduce these, anywhere, including meta tags, alt text and schema: `معتمد`, `معترف به`, `معادلة`, `accredited`, `recognised` / `recognized`. Never add any promise about promotion, jobs, salary, or licensing and classification bodies. (The Saudi FAQ contains one question about whether the degree is equated in Saudi Arabia. Keep that question as written; do not answer it.)

## What you do need to build

1. **Find out where these go.** Look at the repository first. If there is an existing site, add the two pages at `/ar/mba-saudi` and `/ar/mba-healthcare` following its routing and deployment conventions, without importing its header, footer, nav or global styles into these pages. If there is no site, ship them as static files. Tell me which you found before you start changing things.

2. **Lead endpoint.** In each file's script, `LEAD_ENDPOINT` is empty, which puts the page in demo mode (it shows the thank-you state and sends nothing). Ask me for the endpoint or CRM, then wire it. The payload shape is already built: name, country code, phone, the two page-specific fields, consent, `best_time` (healthcare only, optional) and the `utm` object. Lead data goes in the POST body only, never in a URL. Do not ship with `LEAD_ENDPOINT` empty.

3. **Tracking.** Add Meta Pixel, Snap Pixel and GA4 in the `<head>` where the `TRACKING [IG]` comment is, using IDs I give you. Do not invent IDs. Page view only in the head. The `Lead` event is already fired in the script after a successful send; keep it there and never fire it on the button click. If a Conversions API is used, send the event only; never upload lead lists to the platforms.

4. **Images.** Each page has two empty picture areas marked `data-picture-slot`, with the approved alt text in `aria-label`. When I give you the photos, replace each area with an `<img>` that fills the same box (`object-fit: cover`), uses that `aria-label` text as `alt`, and keeps the hero scrim on top of the hero photo. Until then leave the areas as they are. Do not source or generate photos yourself.

5. **Open values in the head.** `canonical` and `og:image` contain `[IG: …]` brackets. Ask me for the domain and the share image.

6. **WhatsApp.** The links use `https://wa.me/?text=…` with the approved pre-filled message and no number. When I give you IG's number, insert it after `wa.me/` in every WhatsApp link on that page and replace `[الرقم]` in the thank-you text. Change nothing else in the message.

7. **Privacy policy.** The "سياسة الخصوصية" links point to `#privacy`. Ask me for the real URL.

8. **FAQ schema.** The JSON-LD in each head lists only questions that already have a final answer. When a bracketed answer gets its real text, add that question to the schema. Never put a bracketed answer in the schema.

9. **Fonts.** Serve the four font files from `assets/fonts/` yourself. Convert to WOFF2 if you like, keeping the same family names and weights. No Google Fonts, no CDN, no fallback font substitution. Confirm with me that IG's Graphology licence covers web embedding before going live.

## Checks before you tell me it is done

- Both pages render identically to the supplied HTML at 390, 768 and 1360 px. Serve them over `http://localhost`, not `file://`, so the fonts load.
- No horizontal scroll at any width. The sticky bottom button shows only at 760 px and below and disappears after a successful submit.
- Submitting the empty form shows the five error messages and sends nothing. A Saudi number must be 9 digits starting with 5 (a leading 0 is accepted).
- A valid submit posts once, shows the thank-you state and fires `Lead` once.
- UTM parameters in the URL arrive in the payload.
- View source shows all FAQ answers, one `<h1>`, the title, the description and the OG tags.
- Keyboard: every field, the checkbox, the buttons and the FAQ items are reachable and show a visible focus ring.
- Search the output for the banned words. There should be no hits other than the one FAQ question noted above.

## Do not publish

`mba-saudi` must not go live until I confirm IG has given its official answer to the equivalence question in the FAQ. Build and stage it; do not deploy it to production. Ask me before deploying either page.

## How to report

When you finish, give me: what you found in the repo, what you changed (file list), the open-bracket list per page, anything you needed from me that is still missing, and the result of each check above. If you could not run a check, say so.

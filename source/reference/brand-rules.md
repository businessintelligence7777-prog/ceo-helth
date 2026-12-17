Navy leads. Gold creates emphasis. White gives content space. This system is a production standard for Innovation Gate reports, pages and digital experiences — not a set of templates. Understand the content's purpose, audience and hierarchy before choosing any visual treatment; every piece should be distinctive and still recognisably Innovation Gate.

## Content

- Treat supplied content as the source of truth. Do not rewrite, summarise, translate, correct, remove or add substantive content without approval. Flag errors and contradictions with a proposed fix instead.
- Functional navigation labels are fine. Invented marketing copy is not.
- Never invent claims, rankings, affiliations, statistics or partner relationships. Keep accreditation, membership, recognition and partnership distinct, and never turn "eligible to apply" into guaranteed admission.
- Keep every qualifier, unit, disclaimer and link. Use descriptive link labels and verify real destinations.
- No emoji anywhere.

## Language and direction

- Design for any supplied language and script; never auto-translate missing content.
- Facing bilingual content: English left, Arabic right. Balance optical mass (width, height, weight, line spacing) — equal font sizes are not equal visual weight.
- Arabic sets in `ar-*` styles with natural RTL shaping and no added letter-spacing. English sets in `en-*` styles.
- Use Western digits in both languages. Isolate LTR acronyms, URLs, numbers and units inside RTL text.
- Graphology has no Latin letters: Latin inside Arabic text falls through to Montserrat via `--font-ar`.
- Long paragraphs follow their natural reading direction. Centre only short stacked labels and values.

## Colour

| Token | Value | Use |
| --- | --- | --- |
| `navy` | #1B3563 | Text, headings and structure on `white` |
| `gold` | #C9A04D | Selective emphasis, rules, active states |
| `deep-navy` | #0D152A | Covers, fixed header, highlight panels |
| `white` | #FFFFFF | Default interior ground |
| `navy-tint` | #F3F5F8 | Soft panels, alternating table rows |
| `navy-line` | #DBE1E7 | Hairline borders and dividers |
| `gold-on-dark` | #E6C780 | Panel headings on `deep-navy` |

- Default to a `white` interior with `navy` text and structure. Spend `gold` sparingly: one highlighted word in a heading, a thin rule, an active state.
- Set small labels in `navy`, never `gold` on `white`. Gold on white is reserved for large display words.
- On `deep-navy`, set body in `white` and headings in `gold-on-dark` or `gold`.
- On a `gold` fill, set text in `deep-navy` or `navy`, never white.
- Derive further tints and shades from `navy` when needed. Do not introduce Light Gold or Light Grey as independent colours, and avoid pink or unrelated hues.
- The gold gradient belongs to the logo. Beyond it, use a gradient only on decorative accents and a cover hero title; headings, numbers, charts and tables stay solid. Do not guess the logo's gradient stops.
- Photography and official partner logos keep their own colours. `status-error` and `status-success` signal state, always with an icon or words as a second cue.
- Extra colours may encode real categories inside one infographic. That is a local exception, not a palette.
- There is no dark theme and no dark-mode toggle.

## Typography

Two families only: Montserrat for English, Graphology for Arabic.

| Role | Montserrat | Graphology | Styles |
| --- | --- | --- | --- |
| Cover / H1 | Black 900 | Bold 700 | `en-cover` `en-h1` · `ar-cover` `ar-h1` |
| H2 / H3 | Bold 700 | Bold 700 | `en-h2` `en-h3` · `ar-h2` `ar-h3` |
| Key numbers | ExtraBold 800 | Bold 700 | `en-statistic` · `ar-statistic` |
| Table labels | SemiBold 600 | Medium 500 | `en-table-header` · `ar-table-header` |
| Emphasis | Medium 500 / Bold | Medium 500 | `en-emphasis` · `ar-emphasis` |
| Body / notes | Regular 400 | Regular 400 | `en-body` `en-note` · `ar-body` `ar-note` |

- Sizes in the styles are the A4 print scale (36 / 26 / 18 / 14 / 11 / 9 pt). On screen, size type responsively per device.
- Line spacing: 1.4 for English running text, 1.6 for Arabic.
- Never shrink body to fit. Add space, reflow, or add a page.
- Graphology Light 300, SemiBold 600 and ExtraBold 800 are supplied but are not default role weights.
- Never synthesise a missing weight or silently substitute a font. Poppins (English) and Cairo (Arabic) are fallbacks only with explicit approval for the job.
- Confirm font licensing before web embedding or redistribution.

## Logo

- Use the files in `assets/Logos` unaltered: `ig-logo-blue.png` on light grounds, `ig-logo-white.png` on dark.
- Place it upper left. Upper centre is an alternative on covers. Never mirror it for RTL.
- In HTML: once on the cover, then one fixed interface logo at the left of the header. Do not repeat it inside sections.
- Co-branded covers: IG left, partner right, centred as a balanced lockup with a thin vertical `gold` divider. Use the partner's official artwork and clear space.

## Spacing, shape and layout

- Follow the spacing rhythm: `space-after-h1`, `space-after-h2`, `space-paragraph`, `space-section`, `space-card-gap`, `space-card-padding`.
- Reach for hierarchy, whitespace, line breaks and dividers before containers. Use one shared panel for related points; separate cards only for independent items.
- Avoid repetitive card grids. Vary composition across adjacent pages or sections.
- Round corners coherently: `radius-card` for cards and tables, `radius-panel` for large panels, `radius-pill` for buttons and capsules. These are references, not fixed rules.
- Rules are thin: a 1 px `gold` rule under headers and above footers, 1 px `navy-line` hairlines between rows.
- No exaggerated shadows.

## Imagery

- Use premium, cinematic, subject-specific corporate photography, tasteful abstract visuals or realistic 3D assets. Keep natural photographic colour.
- Do not repeat, distort or destructively crop images, and do not use irrelevant stock.
- Every text-over-image composition needs a contrast-protected safe zone. Keep that zone fixed across languages at each breakpoint; change only alignment and wrapping inside it. Use a localised scrim, never blanket darkening.

## Icons

- Prefer filled, single-colour vector icons in `navy`, `gold` or `white`. Outline or limited duotone is acceptable when a whole group uses it.
- Keep optical size, stroke and style consistent within a group.
- No icon set is included yet; supply approved icons as SVG before production.

## Data

- Tables are real text, not images: `navy` header, `white` and `navy-tint` rows, thin rules, rounded outer corners. No gradients in cells.
- Charts are flat and 2D with truthful scales, real values, units and labels. Never perspective or extrusion.
- Build charts only from supplied numbers. Do not invent order, links or percentages; a conceptual wheel is not a pie chart.

## Print

- A4 portrait only, `space-page-margin` on all sides, white interior by default.
- Header: small original logo left with a `gold` rule. Footer: report name left, website right with a globe icon, `gold` rule. No page numbers.
- Covers are dark, navy-led and cinematic, with a full-bleed subject image and the title dominant. Data capsules are optional and use supplied facts only.
- Do not force a fixed page count, a table of contents, or an invented conclusion. A closing page or a light cover needs approval.

## Digital

- Mobile is the primary experience. HTML is its own art direction, not exported pages.
- Open with a full-bleed viewport cover and an integrated call to action, with no edge gaps.
- Compact each section on mobile; no horizontal scroll, no tiny type, natural balanced margins.
- After the cover, use the `Header`: fixed, never auto-hiding, logo physically left, full report name centred, language control right.
- Navigate with the `NavCapsule` at the right edge, a contents panel that opens from the right on `deep-navy`, and a thin `gold` progress line fixed at the bottom showing real scroll position.
- No forced scroll, no video, no autoplay audio.
- Deliver one standalone file that works offline: embed permitted fonts and images, no required CDN, no trackers unless the job calls for them.
- Provide touch-friendly targets, visible focus, keyboard support and meaningful alt text. Nothing essential may be hover-only.

## Motion

- Plan motion by meaning: a subtle staged reveal for ordinary text, a cinematic transition for the cover and major scene changes, scroll-linked storytelling for real sequences.
- Animate transforms and opacity only. No cartoon bounce, no repetitive fades, no forced waits.
- No white seams, flashes, layer leaks or overlaps at any intermediate frame, in either scroll direction. If an effect fails, simplify it.
- Respect reduced-motion settings; content must read with motion or JavaScript off.

## Components and references

- `Header`, `NavCapsule`, `Callout` and `DataTable` are drawn from the guidebook's own specimens.
- `assets/References` holds the approved example covers, print compositions, infographics and V4 digital screens.

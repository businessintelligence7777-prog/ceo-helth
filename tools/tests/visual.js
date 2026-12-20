// Compares the built pages with the approved HTML, pixel for pixel, at 320 / 390 / 768 / 1360 px.
// Where the built page has a photo, the same <img> is put into the approved page's empty
// picture area before the screenshot, so everything else must still match exactly; the
// area's box size before and after is recorded as well.
// Usage: node tools/tests/visual.js http://localhost:8765 OUT_DIR
const { chromium } = require('playwright');
const fs = require('fs');
const base = process.argv[2], out = process.argv[3];
const pages = [
  ['healthcare', '/drafts/healthcare.html', '/site/ar/healthcare/'],
  ['mba-healthcare', '/source/mba-healthcare.html', '/staging/ar/mba-healthcare/'],
  ['mba-saudi', '/source/mba-saudi.html', '/staging/ar/mba-saudi/'],
];
(async () => {
  const browser = await chromium.launch();
  const result = [];
  for (const [name, orig, built] of pages) {
    for (const w of [320, 390, 768, 1360]) {
      let photos = [];
      for (const [kind, path] of [['built', built], ['orig', orig]]) {
        const ctx = await browser.newContext({ viewport: { width: w, height: 900 }, deviceScaleFactor: 1 });
        const page = await ctx.newPage();
        await page.route(/supabase\.co|script\.google/, (r) => r.abort()); // no live calls in the visual test
        // drafts/ has no assets of its own: serve the approved fonts and logo from source/assets/
        await page.route(/\/drafts\/assets\//, (r) => r.continue({ url: r.request().url().replace('/drafts/assets/', '/source/assets/') }));
        await page.goto(base + path, { waitUntil: 'networkidle' });
        await page.evaluate(() => document.fonts.ready);
        let boxes;
        if (kind === 'built') {
          photos = await page.$$eval('img[data-photo]', (els) => els.map((e) => {
            const c = e.cloneNode(); c.src = e.src; c.removeAttribute('loading');
            if (e.srcset) c.srcset = e.getAttribute('srcset').replace(/assets\//g, new URL('assets/', location.href).href);
            const r = e.getBoundingClientRect();
            return { html: c.outerHTML, box: [Math.round(r.width), Math.round(r.height)] };
          }));
          boxes = photos.map((p) => p.box);
          // the hero scrim must stay above the hero photo
          const top = await page.evaluate(() => { const h = document.querySelector('header'); const r = h.getBoundingClientRect();
            const el = document.elementFromPoint(r.width / 4, 200); return el && el.tagName === 'IMG' ? 'photo' : 'scrim/text'; });
          boxes.push('hero top layer: ' + top);
        } else {
          boxes = await page.$$eval('[data-picture-slot]', (els, html) => els.map((e, i) => {
            const r = e.getBoundingClientRect(); const box = [Math.round(r.width), Math.round(r.height)];
            if (html[i]) e.outerHTML = html[i];
            return box;
          }), photos.map((p) => p.html));
        }
        await page.evaluate(() => Promise.all([...document.images].map((i) => { i.loading = 'eager'; return i.decode().catch(() => {}); })));
        const info = await page.evaluate(() => ({
          fonts: [...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family + ' ' + f.weight),
          hscroll: document.documentElement.scrollWidth > document.documentElement.clientWidth,
          sticky: getComputedStyle(document.querySelector('.sticky')).display,
          h1: document.querySelectorAll('h1').length,
        }));
        const file = `${out}/${name}-${w}-${kind}.png`;
        await page.screenshot({ path: file, fullPage: true });
        result.push({ name, w, kind, file, boxes, ...info });
        await ctx.close();
      }
    }
  }
  await browser.close();
  fs.writeFileSync(`${out}/visual.json`, JSON.stringify(result, null, 1));
})();

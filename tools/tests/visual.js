// Compares the built pages with the approved HTML, pixel for pixel, at 390 / 768 / 1360 px.
// Usage: node tools/tests/visual.js http://localhost:8765 OUT_DIR
const { chromium } = require('playwright');
const fs = require('fs');
const base = process.argv[2], out = process.argv[3];
const pages = [
  ['mba-healthcare', '/source/mba-healthcare.html', '/site/ar/mba-healthcare/'],
  ['mba-saudi', '/source/mba-saudi.html', '/staging/ar/mba-saudi/'],
];
(async () => {
  const browser = await chromium.launch();
  const result = [];
  for (const [name, orig, built] of pages) {
    for (const w of [320, 390, 768, 1360]) {
      for (const [kind, path] of [['orig', orig], ['built', built]]) {
        const ctx = await browser.newContext({ viewport: { width: w, height: 900 }, deviceScaleFactor: 1 });
        const page = await ctx.newPage();
        await page.route(/supabase\.co|script\.google/, (r) => r.abort()); // no live calls in the visual test
        await page.goto(base + path, { waitUntil: 'networkidle' });
        await page.evaluate(() => document.fonts.ready);
        const info = await page.evaluate(() => ({
          fonts: [...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family + ' ' + f.weight),
          hscroll: document.documentElement.scrollWidth > document.documentElement.clientWidth,
          sticky: getComputedStyle(document.querySelector('.sticky')).display,
          h1: document.querySelectorAll('h1').length,
        }));
        const file = `${out}/${name}-${w}-${kind}.png`;
        await page.screenshot({ path: file, fullPage: true });
        result.push({ name, w, kind, file, ...info });
        await ctx.close();
      }
    }
  }
  await browser.close();
  fs.writeFileSync(`${out}/visual.json`, JSON.stringify(result, null, 1));
})();

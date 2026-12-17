// Scrolls the page, opens an FAQ, clicks the CTAs and WhatsApp; checks the sticky bar visibility.
const { chromium } = require('playwright');
(async () => {
  const proxy = process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY, bypass: 'localhost,127.0.0.1' } : undefined;
  const browser = await chromium.launch({ proxy });
  for (const w of [760, 761]) {
    const p = await (await browser.newContext({ viewport: { width: w, height: 800 } })).newPage();
    await p.route(/supabase\.co/, (r) => r.abort());
    await p.goto(process.argv[2]);
    console.log('sticky visible at', w, await p.isVisible('.sticky'));
  }
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage();
  await page.goto(process.argv[2] + '?utm_source=qa_test', { waitUntil: 'networkidle' });
  for (let y = 0; y < 30; y++) { await page.mouse.wheel(0, 300); await page.waitForTimeout(250); }
  await page.click('.faq summary >> nth=0');
  await page.click('section#objection a[href="#lead"]');
  await page.$eval('a[href*="wa.me"]:not([hidden] *)', (a) => { a.addEventListener('click', (e) => e.preventDefault(), { once: true }); });
  await page.click('section#final-cta a[href*="wa.me"]', { noWaitAfter: true }).catch(() => {});
  await page.waitForTimeout(6000);
  await page.close();
  await new Promise((r) => setTimeout(r, 2000));
  await browser.close();
})();

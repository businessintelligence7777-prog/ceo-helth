// Live form + tracking test against the real Edge Functions.
// Usage: node tools/tests/functional.js http://localhost:8765/site/ar/healthcare/
const { chromium } = require('playwright');
const url = process.argv[2];
const KEY = 'su_' + url.replace(/\/+$/, '').split('/').pop() + '_pending'; // e.g. su_healthcare_pending
const log = (k, v) => console.log(k.padEnd(44), typeof v === 'string' ? v : JSON.stringify(v));
const stub = () => {
  window.SU_NO_REDIRECT = true; // steps 1-6 stay on the page; step 7 checks the thank-you page
  window.__calls = [];
  window.fbq = function () { window.__calls.push(['fbq'].concat([].slice.call(arguments))); };
  window.snaptr = function () { window.__calls.push(['snaptr'].concat([].slice.call(arguments))); };
  window.gtag = function () { window.__calls.push(['gtag'].concat([].slice.call(arguments))); };
};
(async () => {
  const proxy = process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY, bypass: 'localhost,127.0.0.1' } : undefined;
  const browser = await chromium.launch({ proxy });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await ctx.addInitScript(stub);
  const posts = [];
  ctx.on('request', (r) => { if (r.method() === 'POST') posts.push({ url: r.url(), body: r.postData() }); });
  const page = await ctx.newPage();
  const q = '?utm_source=qa_test&utm_medium=cpc&utm_campaign=qa_campaign&utm_content=ad1&fbclid=QA123';
  await page.goto(url + q, { waitUntil: 'networkidle' });

  // 1. empty submit
  await page.click('#lead-form button[type=submit]');
  const errs = await page.$$eval('#lead-form [data-err]:not([hidden])', (els) => els.map((e) => e.getAttribute('data-err')));
  log('1 empty submit: visible errors', errs);
  log('1 empty submit: POSTs to /lead', String(posts.filter((p) => p.url.endsWith('/ceo-health-lead')).length));

  // 2. Saudi number rule
  const rule = await page.evaluate(() => {
    const f = document.getElementById('lead-form'), p = f.elements.phone, out = {};
    for (const v of ['512345678', '0512345678', '412345678', '51234567', '5123456789']) {
      p.value = v; f.requestSubmit();
      out[v] = document.querySelector('[data-err="Phone"]').hidden ? 'valid' : 'invalid';
    }
    p.value = ''; return out;
  });
  log('2 +966 rule', rule);
  log('2 POSTs to /lead so far', String(posts.filter((p) => p.url.endsWith('/ceo-health-lead')).length));

  // 3. valid submit
  await page.fill('#name', 'اختبار QA');
  await page.fill('#phone', '0500000001');
  if (await page.$('#email')) await page.fill('#email', 'qa1@example.com');
  await page.selectOption('#f3', 'طبيب');
  await page.fill('#f4', 'رئيس قسم');
  await page.check('input[name=best_time][value=evening]');
  await page.check('input[name=consent]');
  await page.click('#lead-form button[type=submit]');
  await page.waitForSelector('[data-when="sent"]:not([hidden])', { timeout: 30000 });
  await page.waitForTimeout(1500);
  const leadPosts = posts.filter((p) => p.url.endsWith('/ceo-health-lead'));
  log('3 POSTs to /lead', String(leadPosts.length));
  const body = JSON.parse(leadPosts[0].body);
  log('3 lead url has no data', String(!/name|phone/.test(leadPosts[0].url)));
  log('3 payload utm', body.utm);
  log('3 payload fields', { specialty: body.specialty, current_position: body.current_position, best_time: body.best_time, click_id: body.click_id, lead_id: body.lead_id });
  const calls = await page.evaluate(() => window.__calls);
  log('3 Lead calls', calls.filter((c) => /Lead|SIGN_UP|generate_lead/.test(c.join(' '))));
  log('3 sticky after submit', await page.$eval('.sticky', (e) => getComputedStyle(e).display));
  log('3 pending left in storage', await page.evaluate((k) => localStorage.getItem(k), KEY));

  // 4. same phone again on a new page view -> same lead_id
  await page.goto(url + q, { waitUntil: 'networkidle' });
  await page.fill('#name', 'اختبار QA');
  await page.fill('#phone', '500000001');
  if (await page.$('#email')) await page.fill('#email', 'qa1@example.com');
  await page.selectOption('#f3', 'طبيب');
  await page.fill('#f4', 'رئيس قسم');
  await page.check('input[name=consent]');
  await page.click('#lead-form button[type=submit]');
  await page.waitForSelector('[data-when="sent"]:not([hidden])', { timeout: 30000 });
  const body2 = JSON.parse(posts.filter((p) => p.url.endsWith('/ceo-health-lead')).pop().body);
  log('4 resubmit same lead_id', String(body2.lead_id === body.lead_id));
  const calls2 = await page.evaluate(() => window.__calls);
  log('4 Lead fired again', String(calls2.some((c) => c[1] === 'track' && c[2] === 'Lead')));

  // 5. offline -> error + kept; back online -> delivered
  await page.goto(url, { waitUntil: 'networkidle' });
  await ctx.setOffline(true);
  await page.fill('#name', 'اختبار أوفلاين');
  await page.fill('#phone', '500000002');
  if (await page.$('#email')) await page.fill('#email', 'qa2@example.com');
  await page.selectOption('#f3', 'صيدلي');
  await page.fill('#f4', 'مدير صيدلية');
  await page.check('input[name=consent]');
  await page.click('#lead-form button[type=submit]');
  await page.waitForSelector('[data-err="Send"]:not([hidden])', { timeout: 20000 });
  const kept = await page.evaluate((k) => JSON.parse(localStorage.getItem(k) || '[]').map((e) => e.id), KEY);
  log('5 offline: error shown, lead kept', kept);
  await ctx.setOffline(false);
  await page.waitForSelector('[data-when="sent"]:not([hidden])', { timeout: 30000 });
  log('5 back online: thank-you shown', 'yes');
  log('5 pending after delivery', await page.evaluate((k) => localStorage.getItem(k), KEY));
  log('5 offline lead_id', kept[0]);

  // 6. keyboard focus
  await page.goto(url, { waitUntil: 'networkidle' });
  const stops = [];
  for (let i = 0; i < 40; i++) {
    await page.keyboard.press('Tab');
    stops.push(await page.evaluate(() => {
      const a = document.activeElement, s = getComputedStyle(a);
      return (a.id || a.name || a.tagName.toLowerCase() + ':' + (a.textContent || '').trim().slice(0, 18)) + '|' + s.outlineStyle + ' ' + s.outlineWidth;
    }));
  }
  log('6 tab stops', stops);
  await page.close(); // pagehide -> beacon
  await new Promise((r) => setTimeout(r, 2500));

  // 7. thank-you page (only on pages that have one): opens after a successful send, no lead data in its URL
  let ty = null;
  const ctx7 = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const p7 = await ctx7.newPage();
  await p7.goto(url + q, { waitUntil: 'networkidle' });
  const tyFile = await p7.evaluate(() => (document.documentElement.innerHTML.match(/var THANKS_URL = '([^']*)'/) || [])[1] || '');
  if (tyFile) {
    await p7.fill('#name', 'اختبار صفحة الشكر');
    await p7.fill('#phone', '500000003');
    if (await p7.$('#email')) await p7.fill('#email', 'qa3@example.com');
    await p7.selectOption('#f3', 'تمريض');
    await p7.fill('#f4', 'ممرض');
    await p7.check('input[name=consent]');
    const posted = p7.waitForRequest((r) => r.method() === 'POST' && r.url().includes('/ceo-health-lead'));
    await p7.click('#lead-form button[type=submit]');
    ty = JSON.parse((await posted).postData()).lead_id;
    await p7.waitForURL((u) => u.pathname.endsWith('/' + tyFile), { timeout: 15000 });
    log('7 thank-you page url', new URL(p7.url()).pathname + new URL(p7.url()).search);
    log('7 thank-you heading', await p7.textContent('h1'));
    log('7 back link', await p7.$eval('main a', (a) => a.getAttribute('href')));
  } else log('7 thank-you page', 'none on this page (stays on the page)');
  await ctx7.close();

  await browser.close();
  console.log('lead_ids', JSON.stringify([body.lead_id, kept[0]].concat(ty ? [ty] : [])));
})().catch((e) => { console.error(e); process.exit(1); });

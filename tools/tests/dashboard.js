// Renders the dashboard with a mocked report response (layout check only).
const { chromium } = require('playwright');
const mock = { ok: true, from: '2026-12-11', days: 7, page: null, pages: ['mba-healthcare', 'mba-saudi'],
  daily: [{ page: 'mba-healthcare', day: '2026-12-17', visitors: 120, sessions: 140, page_views: 150, avg_engaged_seconds: 48, form_starts: 22, cta_clicks: 31, whatsapp_clicks: 6, leads: 9, conversion_pct: 6.43 }],
  sources: [{ page: 'mba-healthcare', day: '2026-12-17', source: 'meta', medium: 'cpc', campaign: 'doctors_q1', sessions: 100, visitors: 90, leads: 7 }, { page: 'mba-healthcare', day: '2026-12-17', source: 'direct', medium: '', campaign: '', sessions: 40, visitors: 30, leads: 2 }],
  sections: [{ page: 'mba-healthcare', day: '2026-12-17', section: 'hero', sessions: 140, total_seconds: 2100 }, { page: 'mba-healthcare', day: '2026-12-17', section: 'faq', sessions: 50, total_seconds: 1500 }],
  leads: [{ page: 'mba-healthcare', created_cairo: '2026-12-17 · 14:05', name: 'اسم تجريبي', phone: '500000001', country_code: '+966', specialty: 'طبيب', current_position: 'رئيس قسم', best_time: 'evening', whatsapp_url: 'https://wa.me/966500000001', source: 'meta', utm_campaign: 'doctors_q1', utm_content: 'ad1', visit_no: 2 }],
  abandon: [{ page: 'mba-healthcare', started_cairo: '2026-12-17 · 13:00', last_field: 'phone', fields_filled: 2, last_invalid: 'phone', had_error: false, source: 'meta', campaign: 'doctors_q1' }] };
(async () => {
  const b = await chromium.launch();
  for (const w of [390, 1280]) {
    const p = await (await b.newContext({ viewport: { width: w, height: 900 } })).newPage();
    const errors = []; p.on('pageerror', (e) => errors.push(e.message));
    await p.route(/functions\/v1\/ceo-health-report/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(mock) }));
    await p.goto(process.argv[2]);
    await p.fill('#pw', 'x'); await p.click('button[type=submit]');
    await p.waitForSelector('.tiles');
    await p.screenshot({ path: `${process.argv[3]}/dash-${w}.png`, fullPage: true });
    console.log(w, 'errors', errors, 'hscroll', await p.evaluate(() => document.documentElement.scrollWidth > innerWidth));
  }
  await b.close();
})();

(function () {
  // ---------------------------------------------------------------------------
  // Lead form + visitor attribution + behaviour tracking.  Built by tools/build.py.
  // The form validation, messages and thank-you state are the approved originals.
  // ---------------------------------------------------------------------------
  var PAGE = '__PAGE__';
  // [IG] Lead endpoint: Supabase Edge Function "ceo-health-lead" (writes to ceo_health_leads only).
  var LEAD_ENDPOINT = '__LEAD_ENDPOINT__';
  // Behaviour events: Supabase Edge Function "ceo-health-track" (writes to ceo_health_events only).
  var TRACK_ENDPOINT = '__TRACK_ENDPOINT__';
  // Google Sheet for sales: Apps Script Web app URL. Empty = the sheet is skipped.
  var SHEET_URL = '__SHEET_URL__';
  var F3 = '__F3__', F4 = '__F4__';
  // Thank-you page, a file in this page's folder ('thankyou-healthcare.html'). Empty = the thank-you stays on this page.
  var THANKS_URL = '__THANKS_URL__';

  // Every key is per page, so pages on the same domain never share or mix stored data.
  var P = 'su_' + PAGE + '_';
  var form = document.getElementById('lead-form');

  // ---- storage (never throws: private mode / blocked storage) ----
  function store(kind) {
    return {
      get: function (k) { try { return window[kind].getItem(k); } catch (e) { return null; } },
      set: function (k, v) { try { window[kind].setItem(k, v); } catch (e) {} },
      del: function (k) { try { window[kind].removeItem(k); } catch (e) {} }
    };
  }
  var LS = store('localStorage'), SS = store('sessionStorage');
  function jget(s, k, d) { try { var v = JSON.parse(s.get(k)); return v == null ? d : v; } catch (e) { return d; } }
  function jset(s, k, v) { s.set(k, JSON.stringify(v)); }
  function uuid() {
    if (window.crypto && crypto.randomUUID) { try { return crypto.randomUUID(); } catch (e) {} }
    var b = new Uint8Array(16);
    if (window.crypto && crypto.getRandomValues) crypto.getRandomValues(b);
    else for (var i = 0; i < 16; i++) b[i] = Math.floor(Math.random() * 256);
    b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128;
    var h = []; for (var j = 0; j < 16; j++) h.push((b[j] + 256).toString(16).slice(1));
    return h.slice(0, 4).join('') + '-' + h.slice(4, 6).join('') + '-' + h.slice(6, 8).join('') + '-' + h.slice(8, 10).join('') + '-' + h.slice(10).join('');
  }

  // ---- who the visitor is ----
  var now = Date.now();
  var visitorId = LS.get(P + 'vid'); if (!visitorId) { visitorId = uuid(); LS.set(P + 'vid', visitorId); }
  var sessionId = SS.get(P + 'sid');
  var lastSeen = +LS.get(P + 'last') || 0;
  var visitNo = +LS.get(P + 'vno') || 0;
  if (!sessionId || now - lastSeen > 30 * 60 * 1000) {
    sessionId = uuid(); SS.set(P + 'sid', sessionId);
    visitNo += 1; LS.set(P + 'vno', String(visitNo));
    SS.del(P + 'utm'); SS.del(P + 'ref');
  }
  if (!visitNo) { visitNo = 1; LS.set(P + 'vno', '1'); }
  var lastTouch = 0;
  function touch() { var t = Date.now(); if (t - lastTouch > 5000) { lastTouch = t; LS.set(P + 'last', String(t)); } }
  touch();

  // ---- where they came from ----
  var qs; try { qs = new URLSearchParams(location.search); } catch (e) { qs = null; }
  var utm = {};
  if (qs) qs.forEach(function (v, k) { if (k.indexOf('utm_') === 0) utm[k] = v; });
  if (Object.keys(utm).length) jset(SS, P + 'utm', utm); else utm = jget(SS, P + 'utm', {});
  var refHost = '';
  try { refHost = document.referrer ? new URL(document.referrer).host : ''; } catch (e) {}
  if (document.referrer && refHost && refHost !== location.host) SS.set(P + 'ref', document.referrer);
  var referrer = SS.get(P + 'ref') || '';
  var clickId = '';
  if (qs) ['fbclid', 'gclid', 'ttclid', 'ScCid'].forEach(function (k) { if (!clickId && qs.get(k)) clickId = k + ':' + qs.get(k); });
  if (clickId) LS.set(P + 'click', clickId); else clickId = LS.get(P + 'click') || '';
  var first = jget(LS, P + 'first', null);
  if (!first) {
    var src = utm.utm_source || '';
    if (!src) { try { src = referrer ? new URL(referrer).host.replace(/^www\./, '') : 'direct'; } catch (e) { src = 'direct'; } }
    first = { s: src, c: utm.utm_campaign || '' };
    jset(LS, P + 'first', first);
  }
  var wd = navigator.webdriver === true;
  var sw = window.screen ? screen.width : 0;
  var device = sw && sw < 768 ? 'mobile' : sw && sw < 1024 ? 'tablet' : 'desktop';

  function ctx() {
    return {
      page: PAGE, visitor_id: visitorId, session_id: sessionId, visit_no: visitNo,
      utm_source: utm.utm_source || '', utm_medium: utm.utm_medium || '', utm_campaign: utm.utm_campaign || '',
      utm_content: utm.utm_content || '', utm_term: utm.utm_term || '',
      first_utm_source: first.s || '', first_utm_campaign: first.c || '',
      click_id: clickId, referrer: referrer, device: device, screen_w: sw,
      lang: navigator.language || '', wd: wd
    };
  }

  // ---- behaviour events: batched every 5 s, sendBeacon when the page closes ----
  var Q = [];
  function track(ev, detail, extra) {
    var e = { event: ev };
    if (detail !== undefined && detail !== null && detail !== '') e.detail = String(detail).slice(0, 300);
    if (extra) for (var k in extra) if (Object.prototype.hasOwnProperty.call(extra, k)) e[k] = extra[k];
    Q.push(e);
    if (Q.length > 500) Q.splice(0, Q.length - 500);
    if (Q.length >= 50) flush();
  }
  var sending = false;
  function flush(beacon) {
    if (!TRACK_ENDPOINT || !Q.length) return;
    if (beacon) {
      while (Q.length) {
        var part = Q.splice(0, 60);
        var ok = false;
        try { ok = navigator.sendBeacon && navigator.sendBeacon(TRACK_ENDPOINT, new Blob([JSON.stringify({ ctx: ctx(), events: part })], { type: 'text/plain' })); } catch (e) {}
        if (!ok) {
          try { fetch(TRACK_ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ ctx: ctx(), events: part }), keepalive: true }); } catch (e) {}
        }
      }
      return;
    }
    if (sending) return;
    sending = true;
    var batch = Q.splice(0, 60);
    fetch(TRACK_ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ ctx: ctx(), events: batch }), keepalive: true })
      .then(function (r) { if (!r.ok && r.status >= 500) throw new Error(r.status); })
      .catch(function () {
        // one more try: put the batch back once
        batch = batch.filter(function (e) { return !e._retry; });
        batch.forEach(function (e) { e._retry = 1; });
        Q = batch.concat(Q);
      })
      .then(function () { sending = false; });
  }
  setInterval(function () { flush(); }, 5000);

  // ---- sections: view, time ----
  var secs = [].slice.call(document.querySelectorAll('header[id], section[id], footer[id]'));
  var secSeen = {}, secMs = {}, secIn = {};
  function secOf(el) { var s = el && el.closest ? el.closest('header[id], section[id], footer[id]') : null; return s ? s.id : ''; }
  if ('IntersectionObserver' in window) {
    var th = []; for (var t = 0; t <= 20; t++) th.push(t / 20);
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        var id = en.target.id, vh = window.innerHeight || 1;
        var h = en.intersectionRect.height;
        var seen = en.isIntersecting && (h >= en.boundingClientRect.height * 0.5 || h >= vh * 0.4);
        if (seen && !secSeen[id]) { secSeen[id] = 1; track('section_view', id); }
        secIn[id] = en.isIntersecting && (h >= en.boundingClientRect.height * 0.5 || h >= vh * 0.25);
      });
    }, { threshold: th });
    secs.forEach(function (s) { io.observe(s); });
  }
  function flushSectionTime() {
    Object.keys(secMs).forEach(function (id) {
      var s = Math.round(secMs[id] / 1000);
      if (s >= 1) { track('section_time', id, { seconds: s }); secMs[id] = 0; }
    });
  }

  // ---- engaged time: page visible and the visitor moved in the last 30 s; heartbeat every 20 s ----
  var lastAct = Date.now(), engagedMs = 0, beat = 0;
  ['scroll', 'pointerdown', 'pointermove', 'keydown', 'touchstart', 'wheel'].forEach(function (n) {
    window.addEventListener(n, function () { lastAct = Date.now(); touch(); }, { passive: true, capture: true });
  });
  function visible() { return document.visibilityState === 'visible'; }
  setInterval(function () {
    if (!visible()) return;
    Object.keys(secIn).forEach(function (id) { if (secIn[id]) secMs[id] = (secMs[id] || 0) + 1000; });
    if (Date.now() - lastAct < 30000) engagedMs += 1000;
    if (++beat >= 20) {
      beat = 0;
      if (engagedMs >= 1000) { track('engaged', null, { seconds: Math.round(engagedMs / 1000) }); engagedMs = 0; }
      flushSectionTime();
    }
  }, 1000);

  // ---- scroll depth ----
  var depthDone = {};
  function depth() {
    var d = document.documentElement, h = Math.max(d.scrollHeight, document.body.scrollHeight);
    var pct = h <= 0 ? 100 : ((window.scrollY || d.scrollTop) + window.innerHeight) / h * 100;
    [25, 50, 75, 100].forEach(function (m) { if (pct >= m - 0.5 && !depthDone[m]) { depthDone[m] = 1; track('scroll_depth', String(m), { value: m }); } });
  }
  window.addEventListener('scroll', depth, { passive: true });

  // ---- clicks: CTA, WhatsApp, footer links, rage clicks ----
  var clicks = [];
  document.addEventListener('click', function (ev) {
    var a = ev.target && ev.target.closest ? ev.target.closest('a') : null;
    var where = secOf(ev.target);
    if (a) {
      var href = a.getAttribute('href') || '';
      var label = (a.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 80);
      if (href.indexOf('wa.me/') !== -1) {
        var lid = LS.get(P + 'lead_' + PAGE) || '';
        track('whatsapp_click', where + ' · ' + label, lid ? { lead_id: lid } : null);
      } else if (href === '#lead') {
        track('cta_click', where + ' · ' + label);
      } else if (a.closest('footer')) {
        track('footer_link_click', label + ' · ' + href);
      }
    }
    var t = Date.now(), x = ev.clientX, y = ev.clientY;
    clicks = clicks.filter(function (c) { return t - c.t < 800 && Math.abs(c.x - x) < 30 && Math.abs(c.y - y) < 30; });
    clicks.push({ t: t, x: x, y: y });
    if (clicks.length === 3) {
      var el = ev.target, d = el ? el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') : '';
      var txt = el ? (el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 60) : '';
      track('rage_click', where + ' · ' + d + (txt ? ' · ' + txt : ''));
    }
  }, true);

  // ---- FAQ ----
  [].forEach.call(document.querySelectorAll('.faq details'), function (d) {
    d.addEventListener('toggle', function () {
      if (d.open) { var s = d.querySelector('summary'); track('faq_open', s ? s.textContent.trim() : ''); }
    });
  });

  // ---- form behaviour (field names only, never values) ----
  var started = false, lastField = '', converted = false, fieldsDone = {};
  form.addEventListener('focusin', function (ev) {
    if (!started) { started = true; track('form_start', ev.target && ev.target.name || ''); }
  });
  form.addEventListener('change', function (ev) {
    var n = ev.target && ev.target.name; if (!n) return;
    lastField = n;
    if (!fieldsDone[n]) { fieldsDone[n] = 1; track('form_field', n); }
  });

  // ---- lead delivery: never lose a lead ----
  function validPhone(cc, raw) {
    var d = String(raw).replace(/[^0-9]/g, '').replace(/^0+/, '');
    return cc === '+966' ? /^5[0-9]{8}$/.test(d) : /^[0-9]{7,12}$/.test(d);
  }
  function show(key, on) { var el = form.querySelector('[data-err="' + key + '"]'); if (el) el.hidden = !on; }
  function pending() { return jget(LS, P + 'pending', []); }
  function savePending(list) { if (list.length) jset(LS, P + 'pending', list); else LS.del(P + 'pending'); }
  function persist(entry) {
    var list = pending().filter(function (e) { return e.id !== entry.id; });
    var finished = entry.db !== 0 && entry.sheet !== 0;
    if (!finished) list.push(entry);
    savePending(list);
  }
  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  // One POST with a 12 s timeout. Resolves 'ok' | 'rejected' | 'fail'.
  function post(dest, entry) {
    var url = dest === 'db' ? LEAD_ENDPOINT : SHEET_URL;
    var ctl = window.AbortController ? new AbortController() : null;
    var timer = setTimeout(function () { if (ctl) ctl.abort(); }, 12000);
    var opts = { method: 'POST', body: JSON.stringify(entry.payload) };
    if (ctl) opts.signal = ctl.signal;
    // Lead data goes in the POST body only. Never put it in the URL.
    if (dest === 'db') opts.headers = { 'Content-Type': 'application/json' };
    else { opts.headers = { 'Content-Type': 'text/plain;charset=utf-8' }; opts.redirect = 'follow'; }
    return fetch(url, opts).then(function (r) {
      if (dest === 'db') return r.ok ? 'ok' : r.status === 400 ? 'rejected' : 'fail';
      if (!r.ok) return 'fail';
      return r.json().then(function (j) { return j && j.ok ? 'ok' : j && j.rejected ? 'rejected' : 'fail'; }, function () { return 'fail'; });
    }, function () { return 'fail'; }).then(function (res) { clearTimeout(timer); return res; });
  }
  function sendTo(dest, entry, tries) {
    var n = 0;
    function go() {
      n++;
      return post(dest, entry).then(function (res) {
        if (res === 'fail' && n < tries) return wait(1500).then(go);
        return res;
      });
    }
    return go();
  }
  // Sends to the database and the sheet together. Resolves true as soon as one of them has the lead.
  function deliver(entry, tries) {
    return new Promise(function (resolve) {
      var left = 0, won = entry.db === 1 || entry.sheet === 1, said = false;
      function say(v) { if (!said) { said = true; resolve(v); } }
      ['db', 'sheet'].forEach(function (d) {
        if (entry[d] !== 0) return;
        left++;
        sendTo(d, entry, tries).then(function (res) {
          entry[d] = res === 'ok' ? 1 : res === 'rejected' ? 2 : 0;
          persist(entry);
          if (res === 'ok') { won = true; say(true); }
          if (--left === 0) say(won);
        });
      });
      if (left === 0) say(won);
    });
  }
  function fired(id) { return (jget(LS, P + 'fired', []) || []).indexOf(id) !== -1; }
  function markFired(id) { var f = jget(LS, P + 'fired', []); f.push(id); jset(LS, P + 'fired', f.slice(-50)); }

  var current = null; // the lead submitted on this page view
  function done(leadId) {
    // Lead fires only after a successful send, never on the button click.
    converted = true;
    if (!fired(leadId)) {
      markFired(leadId);
      if (window.fbq) window.fbq('track', 'Lead', {}, { eventID: leadId });
      if (window.snaptr) window.snaptr('track', 'SIGN_UP', { client_dedup_id: leadId });
      if (window.gtag) window.gtag('event', 'generate_lead');
      if (window.ttq) window.ttq.track('SubmitForm', {}, { event_id: leadId });
      if (window.clarity) window.clarity('event', 'generate_lead');
      track('generate_lead', PAGE, { lead_id: leadId });
      flush();
    }
    document.querySelectorAll('[data-when="open"]').forEach(function (el) { el.hidden = true; });
    document.querySelectorAll('[data-when="sent"]').forEach(function (el) { el.hidden = false; });
    var card = document.getElementById('lead'); if (card && card.scrollIntoView) card.scrollIntoView({ block: 'center' });
    goThanks(leadId);
  }
  // Opens the thank-you page once the lead is saved. GTM (if loaded) hears 'generate_lead' first;
  // the page opens when GTM is done or after 1 s at most. No lead data goes in the URL.
  // window.SU_NO_REDIRECT (set by the tests only) keeps the visitor on this page.
  var leaving = false;
  function goThanks(leadId) {
    if (!THANKS_URL || leaving || window.SU_NO_REDIRECT) return;
    leaving = true;
    // this page's folder: /healthcare/ for /healthcare/, /healthcare/index.html and /healthcare
    var path = location.pathname, last = path.slice(path.lastIndexOf('/') + 1);
    var dir = last === '' ? path : /\.[a-z0-9]+$/i.test(last) ? path.slice(0, path.length - last.length) : path + '/';
    var go = function () { if (go.done) return; go.done = true; location.href = dir + THANKS_URL; };
    try {
      if (window.dataLayer && window.dataLayer.push) {
        window.dataLayer.push({ event: 'generate_lead', lead_page: PAGE, lead_id: leadId, eventCallback: go, eventTimeout: 900 });
      }
    } catch (e) {}
    setTimeout(go, 1000);
  }

  // Background retries: every 15 s (8 rounds), when the connection comes back, and on the next visit.
  var rounds = 0, timerBg = null, busyBg = false;
  function retryAll() {
    if (busyBg) return;
    var list = pending();
    if (!list.length) return;
    busyBg = true;
    Promise.all(list.map(function (entry) {
      if (submitting && current && current.id === entry.id) return null; // the form is sending it right now
      if (!SHEET_URL && entry.sheet === 0) entry.sheet = 3;
      if (!LEAD_ENDPOINT && entry.db === 0) entry.db = 3;
      return deliver(entry, 1).then(function (ok) {
        if (!ok) return;
        if (current && current.id === entry.id) { show('Send', false); done(entry.id); }
        else if (!fired(entry.id)) { markFired(entry.id); track('generate_lead', entry.page, { lead_id: entry.id }); }
      });
    })).then(function () { busyBg = false; });
  }
  function startBg() {
    if (timerBg) return;
    rounds = 0;
    timerBg = setInterval(function () {
      if (++rounds > 8 || !pending().length) { clearInterval(timerBg); timerBg = null; return; }
      retryAll();
    }, 15000);
  }
  window.addEventListener('online', function () { retryAll(); startBg(); });
  if (pending().length) { setTimeout(retryAll, 1500); startBg(); }

  var submitting = false;
  form.addEventListener('submit', function (ev) {
    ev.preventDefault();
    if (submitting) return;
    var f = form.elements, bad = false, invalid = [];
    function check(key, ok, field) { show(key, !ok); if (!ok) { bad = true; invalid.push(field); } }
    check('Name', f['name'].value.trim().length >= 3, 'name');
    check('Phone', validPhone(f['country_code'].value, f['phone'].value), 'phone');
    // email (only on pages that have the field): required, must look like an address
    var email = f['email'] ? f['email'].value.replace(/\s+/g, '') : '';
    if (f['email']) check('Email', /^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(email), 'email');
    check('F3', f[F3].value.trim() !== '', F3);
    check('F4', f[F4].value.trim() !== '', F4);
    check('Consent', f['consent'].checked, 'consent');
    if (bad) { track('form_invalid', invalid.join(',')); return; }
    var data = { page: PAGE, name: f['name'].value.trim(), country_code: f['country_code'].value,
      phone: f['phone'].value.replace(/[^0-9]/g, '').replace(/^0+/, ''), consent: true, utm: utm };
    data[F3] = f[F3].value.trim();
    data[F4] = f[F4].value.trim();
    if (f['best_time']) data.best_time = f['best_time'].value || '';
    if (email) data.email = email;
    // the same phone on this page keeps the same lead_id
    var key = PAGE + '|' + data.country_code + data.phone;
    var ids = jget(LS, P + 'ids', {});
    var leadId = ids[key] || uuid();
    ids[key] = leadId; jset(LS, P + 'ids', ids);
    LS.set(P + 'lead_' + PAGE, leadId);
    var c = ctx();
    data.lead_id = leadId;
    data.visitor_id = c.visitor_id; data.session_id = c.session_id; data.visit_no = c.visit_no;
    data.utm_source = c.utm_source; data.utm_medium = c.utm_medium; data.utm_campaign = c.utm_campaign;
    data.utm_content = c.utm_content; data.utm_term = c.utm_term;
    data.first_utm_source = c.first_utm_source; data.first_utm_campaign = c.first_utm_campaign;
    data.click_id = c.click_id; data.page_referrer = c.referrer;
    data.submitted_at = new Date().toISOString(); data.user_agent = navigator.userAgent; data.wd = wd;
    var entry = { id: leadId, page: PAGE, payload: data, db: LEAD_ENDPOINT ? 0 : 3, sheet: SHEET_URL ? 0 : 3, at: Date.now() };
    if (!LEAD_ENDPOINT && !SHEET_URL) { console.warn('DEMO mode: no endpoint is set, nothing was sent.', data); done(leadId); return; }
    current = entry;
    persist(entry); // kept in localStorage until a server confirms it
    show('Send', false);
    submitting = true;
    deliver(entry, 3).then(function (ok) {
      submitting = false;
      if (ok) { done(leadId); return; }
      show('Send', true);
      track('form_error', 'db:' + entry.db + ' sheet:' + entry.sheet, { lead_id: leadId });
      flush();
      startBg();
    });
  });

  // ---- page close ----
  var closed = false;
  function onHide() {
    flushSectionTime();
    if (engagedMs >= 1000) { track('engaged', null, { seconds: Math.round(engagedMs / 1000) }); engagedMs = 0; }
    if (started && !converted && !closed) { closed = true; track('form_abandon', lastField); }
    flush(true);
  }
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') onHide(); });
  window.addEventListener('pagehide', onHide);

  track('page_view', location.pathname);
  depth();
  flush();
})();

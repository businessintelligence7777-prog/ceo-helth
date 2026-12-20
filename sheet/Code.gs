/**
 * Innovation Gate ceo-health pages (healthcare, mba-healthcare, mba-saudi) -> Google Sheet for sales.
 * Paste this whole file into Extensions > Apps Script of the ONE sales sheet, then
 * Deploy > New deployment > Web app (Execute as: Me, Who has access: Anyone).
 *
 * - One tab per page (created automatically on the first lead).
 * - Never writes the same lead_id twice.
 * - Phone is text with the country code (+966 50 123 4567), date is text in Cairo time.
 * - Any value starting with = + - @ is written as text, never as a formula.
 * - Reply: {"ok":true} or {"ok":false,"rejected":true} when name or phone is missing.
 */

// Leave empty when this code sits inside the sheet itself (Extensions → Apps Script).
// For a separate project (script.google.com), paste the sheet's ID here: the long code
// between /d/ and /edit in the sheet's link. Paste it in the Apps Script editor only,
// never in this repo: the repo is public.
var SHEET_ID = '';

var TZ = 'Africa/Cairo';
var STATUS = ['جديد', 'اتكلمنا', 'ماردش', 'عرض متحدد', 'اتباع', 'مش مهتم'];

// Form fields per page: [column title, payload key]
var PAGES = {
  'healthcare': { tab: 'طلبات · healthcare', fields: [['التخصص', 'specialty'], ['المنصب الحالي', 'current_position'], ['أنسب وقت', 'best_time']] },
  'mba-healthcare': { tab: 'طلبات · mba-healthcare', fields: [['التخصص', 'specialty'], ['المنصب الحالي', 'current_position'], ['أنسب وقت', 'best_time']] },
  'mba-saudi': { tab: 'طلبات · mba-saudi', fields: [['المسمى الوظيفي', 'job_title'], ['سنوات الخبرة', 'experience_years']] }
};
var BEST_TIME = { morning: 'صباحًا', evening: 'مساءً' };

function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    var d = parseBody_(e);
    var name = clean_(d.name, 120);
    var phone = String(d.phone || '').replace(/\D/g, '').slice(0, 20);
    if (!name || !phone) return json_({ ok: false, rejected: true, error: 'name and phone are required' });
    var leadId = /^[0-9a-f-]{36}$/i.test(String(d.lead_id || '')) ? String(d.lead_id).toLowerCase() : Utilities.getUuid();
    var conf = PAGES[d.page];
    // This sheet takes leads from the ceo-health pages only; any other page is refused.
    if (!conf) return json_({ ok: false, rejected: true, error: 'unknown page' });

    lock.waitLock(20000);
    var sh = tab_(conf);
    var idCol = 8 + conf.fields.length; // رقم الطلب: 4 fixed columns + page fields + جه منين، الحملة، الإعلان، then this one
    var last = sh.getLastRow();
    if (last > 1 && sh.getRange(2, idCol, last - 1, 1).createTextFinder(leadId).matchEntireCell(true).findNext()) {
      return json_({ ok: true, duplicate: true, lead_id: leadId });
    }

    var cc = String(d.country_code || '').replace(/[^\d+]/g, '');
    var wa = waDigits_(cc, phone);
    var row = [
      Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd · HH:mm'),
      name,
      prettyPhone_(cc, phone),
      'فتح واتساب'
    ];
    conf.fields.forEach(function (f) {
      var v = d[f[1]];
      if ((v === undefined || v === null || v === '') && f[2]) v = d[f[2]];
      if (f[1] === 'best_time') v = BEST_TIME[v] || v;
      row.push(clean_(v, 150));
    });
    var src = clean_(d.utm_source, 100) || hostOf_(d.page_referrer) || 'direct';
    row.push(src, clean_(d.utm_campaign, 150), clean_(d.utm_content, 150), leadId, 'جديد', '', '');

    var r = sh.getLastRow() + 1;
    var cells = row.map(safe_);
    cells[0] = "'" + row[0]; // date stays text, never converted to a date value
    sh.getRange(r, 1, 1, cells.length).setValues([cells]);
    sh.getRange(r, 4).setRichTextValue(
      SpreadsheetApp.newRichTextValue().setText('فتح واتساب').setLinkUrl('https://wa.me/' + wa).build());
    sh.getRange(r, idCol + 1).setDataValidation(
      SpreadsheetApp.newDataValidation().requireValueInList(STATUS, true).setAllowInvalid(false).build());
    return json_({ ok: true, duplicate: false, lead_id: leadId });
  } catch (err) {
    return json_({ ok: false, error: String(err && err.message || err) });
  } finally {
    try { lock.releaseLock(); } catch (x) {}
  }
}

// Opening the Web app link in a browser shows this (useful to check the link works without sign-in).
function doGet() { return json_({ ok: true, service: 'IG leads sheet' }); }

function parseBody_(e) {
  var raw = e && e.postData && e.postData.contents;
  if (raw) { try { var o = JSON.parse(raw); if (o && typeof o === 'object') return o; } catch (x) {} }
  return (e && e.parameter) || {};
}
function tab_(conf) {
  var ss = SHEET_ID ? SpreadsheetApp.openById(SHEET_ID) : SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(conf.tab);
  if (sh) return sh;
  sh = ss.insertSheet(conf.tab);
  var head = ['التاريخ والوقت', 'الاسم', 'الموبايل', 'واتساب']
    .concat(conf.fields.map(function (f) { return f[0]; }))
    .concat(['جه منين', 'الحملة', 'الإعلان', 'رقم الطلب', 'الحالة', 'المسؤول', 'ملاحظات']);
  sh.getRange(1, 1, 1, head.length).setValues([head]).setFontWeight('bold');
  sh.setFrozenRows(1);
  sh.setRightToLeft(true);
  return sh;
}
function clean_(v, max) {
  if (v === undefined || v === null) return '';
  return String(v).replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max || 200);
}
// = + - @ at the start would be read as a formula: keep it as text.
function safe_(v) { v = String(v); return /^[=+\-@]/.test(v) ? "'" + v : v; } // the leading ' is hidden by Sheets
function hostOf_(u) { var m = String(u || '').match(/^[a-z]+:\/\/([^\/:?#]+)/i); return m ? m[1].replace(/^www\./, '') : ''; }
function waDigits_(cc, phone) {
  var c = cc.replace(/\D/g, '');
  var p = phone.replace(/^0+/, '');
  return c && p.indexOf(c) !== 0 ? c + p : p;
}
// +966 50 123 4567 · +20 10 1234 5678 · +965 5123 4567
function prettyPhone_(cc, phone) {
  var p = phone.replace(/^0+/, '');
  var g;
  if (p.length === 9) g = [p.slice(0, 2), p.slice(2, 5), p.slice(5)];
  else if (p.length === 10) g = [p.slice(0, 2), p.slice(2, 6), p.slice(6)];
  else if (p.length === 8) g = [p.slice(0, 4), p.slice(4)];
  else g = [p];
  return (cc ? cc + ' ' : '') + g.join(' ');
}
function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

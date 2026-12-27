// Offline test of supabase/functions/ceo-health-lead/sheet.ts: Google is mocked, nothing is sent.
// Run: deno test --allow-env tools/tests/sheet_test.ts
import { writeLead, SheetError } from "../../supabase/functions/ceo-health-lead/sheet.ts";

const kp = await crypto.subtle.generateKey(
  { name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["sign", "verify"]);
const der = new Uint8Array(await crypto.subtle.exportKey("pkcs8", kp.privateKey));
const pem = "-----BEGIN PRIVATE KEY-----\n" + btoa(String.fromCharCode(...der)).match(/.{1,64}/g)!.join("\n") + "\n-----END PRIVATE KEY-----\n";
Deno.env.set("GOOGLE_SERVICE_ACCOUNT_JSON", JSON.stringify({ client_email: "bot@x.iam.gserviceaccount.com", private_key: pem }));
Deno.env.set("CEO_HEALTH_SHEET_ID", "SHEET");

type Tab = { id: number; rows: string[][] };
let tabs: Record<string, Tab> = {};
let calls: string[] = [];
let fail403 = false;
const assert = (c: unknown, m: string) => { if (!c) throw new Error(m); };
const unq = (r: string) => decodeURIComponent(r).replace(/^'(.*)'!.*$/, "$1").replace(/''/g, "'");

globalThis.fetch = async (input: string | URL | Request, init?: RequestInit) => {
  const url = String(input);
  const body = init?.body ? (typeof init.body === "string" ? init.body : String(init.body)) : "";
  calls.push((init?.method ?? "GET") + " " + url);
  const ok = (o: unknown) => new Response(JSON.stringify(o), { status: 200 });
  if (url.startsWith("https://oauth2.googleapis.com/token")) {
    const a = new URLSearchParams(body).get("assertion")!.split(".");
    const valid = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", kp.publicKey,
      Uint8Array.from(atob(a[2].replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0)),
      new TextEncoder().encode(a[0] + "." + a[1]));
    assert(valid, "JWT signature does not verify");
    return ok({ access_token: "T", expires_in: 3600 });
  }
  if (fail403) return new Response(JSON.stringify({ error: { message: "The caller does not have permission" } }), { status: 403 });
  const p = url.replace("https://sheets.googleapis.com/v4/spreadsheets/SHEET", "");
  if (p.startsWith("?fields")) return ok({ sheets: Object.entries(tabs).map(([title, t]) => ({ properties: { title, sheetId: t.id } })) });
  if (p === ":batchUpdate") {
    const req = JSON.parse(body).requests[0];
    if (req.addSheet) { const id = 100 + Object.keys(tabs).length; tabs[req.addSheet.properties.title] = { id, rows: [] }; return ok({ replies: [{ addSheet: { properties: { sheetId: id } } }] }); }
    return ok({});
  }
  const m = p.match(/^\/values\/([^?:]+)(:append)?/)!;
  const range = decodeURIComponent(m[1]); const tab = tabs[unq(m[1])];
  if (init?.method === "PUT") {
    const v = JSON.parse(body).values[0];
    const c = range.match(/!([A-Z]+)1$/)![1].charCodeAt(0) - 65;
    if (c === 0) tab.rows[0] = v; else { tab.rows[0] = tab.rows[0] ?? []; tab.rows[0][c] = v[0]; }
    return ok({});
  }
  if (m[2]) { tab.rows.push(JSON.parse(body).values[0]); return ok({ updates: { updatedRange: `'x'!A${tab.rows.length}:Z${tab.rows.length}` } }); }
  if (range.endsWith("!1:1")) return ok({ values: [tab.rows[0] ?? []] });
  const col = range.match(/!([A-Z]+)2:/)![1].charCodeAt(0) - 65;
  return ok({ values: tab.rows.slice(1).map((r) => [String(r[col] ?? "").replace(/^'/, "")]) });
};

const lead = { lead_id: "11111111-2222-3333-4444-555555555555", page: "healthcare", name: "=HYPERLINK(\"evil\")", phone: "0501234567",
  country_code: "+966", email: "dr.x@example.com", specialty: "طبيب", current_position: "+cmd", best_time: "morning", utm_source: null, utm_campaign: "c1", utm_content: null,
  page_referrer: "https://www.instagram.com/x", job_title: null, experience_years: null };

Deno.test("new tab: header, row, no formula from visitor values", async () => {
  tabs = {}; calls = [];
  assert(await writeLead(lead) === "written", "first write");
  const t = tabs["طلبات · healthcare"]; assert(t, "tab created");
  const [h, r] = t.rows;
  const v = (name: string) => r[h.indexOf(name)];
  assert(h.length === 15 && h[3] === "الإيميل" && h[12] === "الحالة", "header layout: " + JSON.stringify(h));
  assert(v("الإيميل") === "'dr.x@example.com", "email written");
  assert(v("الاسم") === "'=HYPERLINK(\"evil\")", "name kept as text");
  assert(v("المنصب الحالي") === "'+cmd", "position kept as text");
  assert(v("الموبايل") === "'+966 50 123 4567", "phone pretty + text");
  assert(v("واتساب") === '=HYPERLINK("https://wa.me/966501234567","فتح واتساب")', "wa link: " + v("واتساب"));
  assert(v("أنسب وقت") === "'صباحًا", "best time translated");
  assert(v("جه منين") === "'instagram.com", "source from referrer");
  assert(v("رقم الطلب") === "'" + lead.lead_id && v("الحالة") === "جديد", "id + status");
  assert(/^'\d{4}-\d\d-\d\d · \d\d:\d\d$/.test(v("التاريخ والوقت")), "date text");
  assert(calls.some((c) => c.includes(":batchUpdate")), "dropdown set");
});
Deno.test("same lead twice: second is a duplicate, one row", async () => {
  assert(await writeLead(lead) === "duplicate", "duplicate detected");
  assert(tabs["طلبات · healthcare"].rows.length === 2, "still one data row");
});
Deno.test("existing tab with its own column order", async () => {
  tabs = { "طلبات · mba-saudi": { id: 7, rows: [["رقم الطلب", "الاسم", "الحالة", "عمود قديم"]] } };
  const r = await writeLead({ ...lead, lead_id: "aaaaaaaa-2222-3333-4444-555555555555", page: "mba-saudi", name: "سارة", job_title: "مديرة" });
  assert(r === "written", "written");
  const row = tabs["طلبات · mba-saudi"].rows[1];
  const h = tabs["طلبات · mba-saudi"].rows[0];
  assert(h.length === 5 && h[4] === "الإيميل", "email header added at the end: " + JSON.stringify(h));
  assert(row.length === 5 && row[0] === "'aaaaaaaa-2222-3333-4444-555555555555" && row[1] === "'سارة" && row[2] === "جديد" && row[3] === "" && row[4] === "'dr.x@example.com", "placed by header: " + JSON.stringify(row));
});
Deno.test("no email: empty cell, header stays", async () => {
  tabs = {};
  await writeLead({ ...lead, lead_id: "bbbbbbbb-2222-3333-4444-555555555555", email: null });
  const [h, r] = tabs["طلبات · healthcare"].rows;
  assert(h.filter((x) => x === "الإيميل").length === 1 && r[h.indexOf("الإيميل")] === "", "empty email cell");
});
Deno.test("unknown page and missing sheet access raise SheetError", async () => {
  let e: unknown; try { await writeLead({ ...lead, page: "mba-engineers" }); } catch (x) { e = x; }
  assert(e instanceof SheetError, "unknown page refused");
  fail403 = true; e = undefined;
  try { await writeLead(lead); } catch (x) { e = x; }
  fail403 = false;
  assert(e instanceof SheetError && String((e as Error).message).includes("bot@x.iam.gserviceaccount.com"), "403 names the email to share with: " + e);
});

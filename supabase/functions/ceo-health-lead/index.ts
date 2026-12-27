// ceo-health-lead: receives one lead from the ceo-health pages (healthcare, mba-healthcare, mba-saudi)
// and stores it in public.ceo_health_leads. Not used by any other landing page.
// - accepts JSON, application/x-www-form-urlencoded and multipart/form-data
// - CORS open (the page calls it from the browser)
// - upsert on lead_id with ignoreDuplicates: the same lead twice = 200, nothing written the second time
// - 400 when name or phone is missing
// Page-specific fields: specialty, current_position, best_time (healthcare); job_title, experience_years (saudi).
// Optional on every page: email.
// - then, after the reply, writes the lead to the sales Google Sheet (sheet.ts, Google service
//   account). One writer per lead (sheet_claimed_at), never twice (sheet_written_at); a failure is
//   kept in sheet_error and retried when the same lead arrives again.
import { createClient } from "npm:@supabase/supabase-js@2";
import { SheetError, writeLead } from "./sheet.ts";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Max-Age": "86400",
};
const BOT_UA =
  /bot|crawl|spider|slurp|headless|lighthouse|pagespeed|facebookexternalhit|preview|monitor|curl|wget|python|axios|node-fetch|go-http|java\/|okhttp|scrapy|phantom|selenium|playwright|puppeteer/i;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function serviceKey(): string {
  const legacy = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (legacy) return legacy;
  try {
    const keys = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}");
    return keys.default ?? Object.values(keys)[0] ?? "";
  } catch {
    return "";
  }
}
const db = createClient(Deno.env.get("SUPABASE_URL")!, serviceKey(), {
  auth: { persistSession: false, autoRefreshToken: false },
});

const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

// Text field: trimmed, control characters removed, length capped. Empty -> null.
function txt(v: unknown, max = 300): string | null {
  if (v === undefined || v === null) return null;
  const s = typeof v === "object" ? JSON.stringify(v) : String(v);
  const t = s.replace(/[\u0000-\u001f\u007f]/g, " ").trim();
  return t ? t.slice(0, max) : null;
}
// Optional email: lowercased, kept only when it looks like an address (anything else -> null).
function emailOf(v: unknown): string | null {
  const t = txt(v, 200)?.toLowerCase().replace(/\s+/g, "") ?? null;
  return t && /^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(t) ? t : null;
}
function int(v: unknown): number | null {
  if (v === undefined || v === null || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? Math.max(0, Math.min(1_000_000, Math.trunc(n))) : null;
}
function bool(v: unknown): boolean {
  return v === true || ["true", "on", "1", "yes"].includes(String(v).toLowerCase());
}
function date(v: unknown): string | null {
  if (!v) return null;
  const d = new Date(String(v));
  return isNaN(d.getTime()) ? null : d.toISOString();
}
// utm can arrive as an object (JSON) or as a JSON string (form posts).
function utmObj(v: unknown): Record<string, unknown> {
  if (v && typeof v === "object" && !Array.isArray(v)) return v as Record<string, unknown>;
  if (typeof v === "string" && v.trim().startsWith("{")) {
    try {
      const o = JSON.parse(v);
      return o && typeof o === "object" && !Array.isArray(o) ? o : {};
    } catch { /* ignore */ }
  }
  return {};
}

async function readBody(req: Request): Promise<Record<string, unknown>> {
  const ct = (req.headers.get("content-type") ?? "").toLowerCase();
  if (ct.includes("application/x-www-form-urlencoded") || ct.includes("multipart/form-data")) {
    const fd = await req.formData();
    const out: Record<string, unknown> = {};
    for (const [k, v] of fd.entries()) if (typeof v === "string") out[k] = v;
    return out;
  }
  const raw = await req.text();
  if (!raw.trim()) return {};
  try {
    const o = JSON.parse(raw);
    return o && typeof o === "object" && !Array.isArray(o) ? o : {};
  } catch {
    return Object.fromEntries(new URLSearchParams(raw)); // urlencoded body sent without its header
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  if (req.method !== "POST") return reply(405, { ok: false, error: "POST only" });

  let b: Record<string, unknown>;
  try {
    b = await readBody(req);
  } catch {
    return reply(400, { ok: false, error: "unreadable body" });
  }

  const name = txt(b.name, 120);
  const phone = txt(b.phone, 40)?.replace(/[^\d+]/g, "") || null;
  if (!name || !phone) return reply(400, { ok: false, error: "name and phone are required" });

  const ua = txt(b.user_agent, 400) ?? txt(req.headers.get("user-agent"), 400);
  const leadId = UUID.test(String(b.lead_id ?? "")) ? String(b.lead_id).toLowerCase() : crypto.randomUUID();
  const u = utmObj(b.utm);
  const pick = (k: string) => txt(b[k] ?? u[k], 200);

  const row = {
    lead_id: leadId,
    page: txt(b.page, 100) ?? "unknown",
    name,
    phone,
    email: emailOf(b.email),
    country_code: txt(b.country_code, 8),
    specialty: txt(b.specialty, 100),
    current_position: txt(b.current_position, 150),
    job_title: txt(b.job_title, 150),
    best_time: txt(b.best_time, 20),
    experience_years: txt(b.experience_years, 100),
    consent: bool(b.consent),
    utm: txt(b.utm, 1000),
    utm_source: pick("utm_source"),
    utm_medium: pick("utm_medium"),
    utm_campaign: pick("utm_campaign"),
    utm_content: pick("utm_content"),
    utm_term: pick("utm_term"),
    first_utm_source: txt(b.first_utm_source, 200),
    first_utm_campaign: txt(b.first_utm_campaign, 200),
    click_id: txt(b.click_id, 500),
    page_referrer: txt(b.page_referrer, 500),
    visitor_id: txt(b.visitor_id, 64),
    session_id: txt(b.session_id, 64),
    visit_no: int(b.visit_no),
    submitted_at: date(b.submitted_at),
    user_agent: ua,
    is_bot: bool(b.wd) || BOT_UA.test(ua ?? "") || BOT_UA.test(req.headers.get("user-agent") ?? ""),
  };

  const { data, error } = await db
    .from("ceo_health_leads")
    .upsert(row, { onConflict: "lead_id", ignoreDuplicates: true })
    .select("lead_id");
  if (error) {
    console.error("lead insert failed", error.message);
    return reply(500, { ok: false, error: "could not save" });
  }
  // Bots and automated checks stay in the table (the reports filter them) but not in the sales sheet.
  const sync = (row.is_bot ? Promise.resolve() : syncSheet(leadId)).catch((e) => console.error("sheet sync", String(e)));
  // deno-lint-ignore no-explicit-any
  const rt = (globalThis as any).EdgeRuntime;
  if (rt?.waitUntil) rt.waitUntil(sync); else await sync;
  return reply(200, { ok: true, lead_id: leadId, duplicate: (data ?? []).length === 0 });
});

const SHEET_COLS =
  "lead_id, page, name, phone, email, country_code, specialty, current_position, job_title, best_time, experience_years, utm_source, utm_campaign, utm_content, page_referrer";

async function syncSheet(leadId: string) {
  const stale = new Date(Date.now() - 2 * 60_000).toISOString();
  const { data: claimed, error } = await db
    .from("ceo_health_leads")
    .update({ sheet_claimed_at: new Date().toISOString() })
    .eq("lead_id", leadId)
    .is("sheet_written_at", null)
    .or(`sheet_claimed_at.is.null,sheet_claimed_at.lt.${stale}`)
    .select(SHEET_COLS);
  if (error) throw new Error("claim failed: " + error.message);
  if (!claimed?.length) return; // already in the sheet, or another request is writing it now
  try {
    const { data: setting } = await db.from("ceo_health_settings").select("value").eq("key", "sheet_id").maybeSingle();
    await writeLead(claimed[0], setting?.value);
    await db.from("ceo_health_leads")
      .update({ sheet_written_at: new Date().toISOString(), sheet_error: null })
      .eq("lead_id", leadId);
  } catch (e) {
    const msg = e instanceof SheetError ? e.message : "unexpected: " + String(e);
    console.error("sheet write failed", msg);
    await db.from("ceo_health_leads")
      .update({ sheet_error: msg.slice(0, 500), sheet_claimed_at: null })
      .eq("lead_id", leadId);
  }
}

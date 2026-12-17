// track: receives a batch of behaviour events from a landing page and stores them in public.events.
// Body: { ctx: {...visitor and attribution...}, events: [{ event, detail?, value?, seconds?, lead_id? }] }
// - known events only, at most 60 per request
// - is_bot from navigator.webdriver (ctx.wd) or the User-Agent
// - accepts text/plain (sendBeacon) and application/json
// (Deployed as-is; unchanged by the IG pages work. Copy kept here for the record.)
import { createClient } from "npm:@supabase/supabase-js@2";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Max-Age": "86400",
};
const BOT_UA =
  /bot|crawl|spider|slurp|headless|lighthouse|pagespeed|facebookexternalhit|preview|monitor|curl|wget|python|axios|node-fetch|go-http|java\/|okhttp|scrapy|phantom|selenium|playwright|puppeteer/i;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_EVENTS = 60;
const KNOWN = new Set([
  "page_view", "section_view", "section_time", "scroll_depth", "engaged",
  "cta_click", "whatsapp_click", "footer_link_click", "rage_click",
  "gallery_view", "calculator_start", "calculator_result", "faq_open", "video_view",
  "form_start", "form_field", "form_invalid", "form_abandon", "form_error", "generate_lead",
]);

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

function txt(v: unknown, max = 200): string | null {
  if (v === undefined || v === null) return null;
  const t = String(v).replace(/[\u0000-\u001f\u007f]/g, " ").trim();
  return t ? t.slice(0, max) : null;
}
function num(v: unknown, min: number, max: number): number | null {
  if (v === undefined || v === null || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : null;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  if (req.method !== "POST") return reply(405, { ok: false, error: "POST only" });

  let body: { ctx?: Record<string, unknown>; events?: unknown[] };
  try {
    body = JSON.parse(await req.text());
  } catch {
    return reply(400, { ok: false, error: "body must be JSON" });
  }
  const ctx = body?.ctx && typeof body.ctx === "object" ? body.ctx : {};
  const list = Array.isArray(body?.events) ? body.events : [];
  if (list.length > MAX_EVENTS) return reply(413, { ok: false, error: `max ${MAX_EVENTS} events per request` });

  const ua = req.headers.get("user-agent") ?? "";
  const isBot = ctx.wd === true || String(ctx.wd) === "true" || BOT_UA.test(ua);
  const base = {
    visitor_id: txt(ctx.visitor_id, 64),
    session_id: txt(ctx.session_id, 64),
    visit_no: num(ctx.visit_no, 0, 1_000_000),
    utm_source: txt(ctx.utm_source),
    utm_medium: txt(ctx.utm_medium),
    utm_campaign: txt(ctx.utm_campaign),
    utm_content: txt(ctx.utm_content),
    utm_term: txt(ctx.utm_term),
    first_utm_source: txt(ctx.first_utm_source),
    first_utm_campaign: txt(ctx.first_utm_campaign),
    click_id: txt(ctx.click_id, 500),
    referrer: txt(ctx.referrer, 500),
    device: txt(ctx.device, 20),
    screen_w: num(ctx.screen_w, 0, 100_000),
    lang: txt(ctx.lang, 20),
    is_bot: isBot,
    page: txt(ctx.page, 100) ?? "unknown",
  };

  const rows = [];
  let dropped = 0;
  for (const raw of list) {
    const e = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
    const name = String(e.event ?? "");
    if (!KNOWN.has(name)) {
      dropped++;
      continue;
    }
    rows.push({
      ...base,
      event: name,
      detail: txt(e.detail, 300),
      value: num(e.value, -1e12, 1e12),
      seconds: num(e.seconds, 0, 86_400),
      lead_id: UUID.test(String(e.lead_id ?? "")) ? String(e.lead_id).toLowerCase() : null,
    });
  }
  if (rows.length) {
    const { error } = await db.from("events").insert(rows);
    if (error) {
      console.error("events insert failed", error.message);
      return reply(500, { ok: false, error: "could not save" });
    }
  }
  return reply(200, { ok: true, saved: rows.length, dropped });
});

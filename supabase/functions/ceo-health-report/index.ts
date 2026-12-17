// ceo-health-report: feeds dashboard/index.html from the locked ceo_health_report_* views.
// Body: { password, page?: string, days?: number }
// The password is the Edge Function secret CEO_HEALTH_REPORT_PASSWORD (set in Supabase, never in a file).
import { createClient } from "npm:@supabase/supabase-js@2";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Max-Age": "86400",
};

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
  new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, "Content-Type": "application/json", "Cache-Control": "no-store" },
  });

async function sha(s: string): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
}
async function samePassword(a: string, b: string): Promise<boolean> {
  const [x, y] = await Promise.all([sha(a), sha(b)]);
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
  return diff === 0;
}
// Cairo calendar date `days` days ago (inclusive window).
function cairoDate(daysAgo: number): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo" })
    .format(new Date(Date.now() - daysAgo * 86_400_000));
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  if (req.method !== "POST") return reply(405, { ok: false, error: "POST only" });

  const secret = Deno.env.get("CEO_HEALTH_REPORT_PASSWORD") ?? "";
  if (secret.length < 8) return reply(503, { ok: false, error: "CEO_HEALTH_REPORT_PASSWORD is not set" });

  let b: { password?: string; page?: string; days?: number };
  try {
    b = await req.json();
  } catch {
    return reply(400, { ok: false, error: "body must be JSON" });
  }
  if (!(await samePassword(String(b.password ?? ""), secret))) {
    await new Promise((r) => setTimeout(r, 1200)); // slow down guessing
    return reply(401, { ok: false, error: "wrong password" });
  }

  const days = Math.max(1, Math.min(365, Math.trunc(Number(b.days) || 30)));
  const from = cairoDate(days - 1);
  const page = typeof b.page === "string" && b.page.trim() ? b.page.trim() : null;

  // deno-lint-ignore no-explicit-any
  const q = (view: string, cols = "*", order = "day", limit = 5000): any => {
    let r = db.from(view).select(cols).gte("day", from).order(order, { ascending: false }).limit(limit);
    if (page) r = r.eq("page", page);
    return r;
  };

  const [daily, sources, sections, leads, abandon, pages] = await Promise.all([
    q("ceo_health_report_daily"),
    q("ceo_health_report_sources"),
    q("ceo_health_report_sections"),
    q(
      "ceo_health_report_leads",
      "page,day,created_cairo,lead_id,name,phone,country_code,specialty,current_position,best_time,job_title,experience_years,whatsapp_url,source,utm_medium,utm_campaign,utm_content,visit_no",
      "created_at",
      300,
    ),
    q("ceo_health_report_form_abandon", "*", "started_cairo", 300),
    db.from("ceo_health_report_daily").select("page").limit(10000),
  ]);
  const failed = [daily, sources, sections, leads, abandon, pages].find((r) => r.error);
  if (failed) {
    console.error("report query failed", failed.error.message);
    return reply(500, { ok: false, error: "query failed" });
  }

  return reply(200, {
    ok: true,
    from,
    days,
    page,
    pages: [...new Set((pages.data ?? []).map((r: { page: string }) => r.page))].sort(),
    daily: daily.data,
    sources: sources.data,
    sections: sections.data,
    leads: leads.data,
    abandon: abandon.data,
  });
});

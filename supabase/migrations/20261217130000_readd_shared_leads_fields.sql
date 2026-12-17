-- The shared objects' owner (mba-engineers agent) had approved and saved 20261217120000_ig_pages_fields
-- before 20261217124000_restore_shared_leads_report removed it. This puts the shared leads table and
-- report_leads view back to that approved state (additive only). The shared lead / report Edge Functions
-- were redeployed with the same approved v2 code (supabase/functions/lead and report at commit 727e713).
alter table public.leads
  add column if not exists current_position text,
  add column if not exists job_title text,
  add column if not exists best_time text;
create or replace view public.report_leads with (security_invoker = on) as
select page,
  ((created_at at time zone 'Africa/Cairo'))::date as day,
  to_char((created_at at time zone 'Africa/Cairo'), 'YYYY-MM-DD · HH24:MI') as created_cairo,
  lead_id, name, phone, country_code, specialty, experience,
  public.lp_whatsapp(phone, country_code) as whatsapp_url,
  public.lp_source(utm_source, page_referrer) as source,
  utm_medium, utm_campaign, utm_content, utm_term,
  first_utm_source, first_utm_campaign, click_id, visit_no, created_at,
  current_position, job_title, best_time
from public.leads
where not is_bot;
revoke all on public.report_leads from anon, authenticated;

-- Registry rows for this repo's pages (applied with execute_sql):
-- insert into public.landing_pages (page, title, owner, repo_path, sheet_tab, notes) values
--   ('mba-healthcare', ...), ('mba-saudi', ...);

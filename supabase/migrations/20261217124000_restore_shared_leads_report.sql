-- Undo 20261217120000_ig_pages_fields: the shared leads table and report_leads view (used by the
-- other landing pages) go back exactly as they were. The ceo-health pages now use their own
-- ceo_health_* tables (20261217123000_ceo_health_own_tables).
drop view public.report_leads;
alter table public.leads drop column if exists current_position, drop column if exists job_title, drop column if exists best_time;
create view public.report_leads with (security_invoker = on) as
select page,
  ((created_at at time zone 'Africa/Cairo'))::date as day,
  to_char((created_at at time zone 'Africa/Cairo'), 'YYYY-MM-DD · HH24:MI') as created_cairo,
  lead_id, name, phone, country_code, specialty, experience,
  public.lp_whatsapp(phone, country_code) as whatsapp_url,
  public.lp_source(utm_source, page_referrer) as source,
  utm_medium, utm_campaign, utm_content, utm_term,
  first_utm_source, first_utm_campaign, click_id, visit_no, created_at
from public.leads
where not is_bot;
revoke all on public.report_leads from anon, authenticated;

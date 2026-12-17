-- IG landing pages (mba-healthcare, mba-saudi): page-specific form fields.
-- Additive only: the existing leads table and views keep working for the earlier page.
alter table public.leads
  add column if not exists current_position text,  -- mba-healthcare: المنصب الحالي
  add column if not exists job_title text,         -- mba-saudi: المسمى الوظيفي
  add column if not exists best_time text;         -- mba-healthcare: أنسب وقت (morning / evening), optional
-- mba-saudi experience_years is stored in the existing "experience" column.

-- report_leads: same columns as before, plus the new ones at the end.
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

-- Views stay locked: no access for anon / authenticated (read only through the report Edge Function).
revoke all on public.report_leads from anon, authenticated;

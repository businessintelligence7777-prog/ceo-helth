-- ceo-health pages (mba-healthcare, mba-saudi from this repo) get their OWN tables, views and helpers.
-- Nothing here touches the other landing pages' objects (leads, events, report_*, lp_*).

create table if not exists public.ceo_health_leads (
  id bigint generated always as identity primary key,
  lead_id uuid not null unique,
  page text not null,
  name text not null,
  phone text not null,
  country_code text,
  specialty text,            -- mba-healthcare: التخصص
  current_position text,     -- mba-healthcare: المنصب الحالي
  best_time text,            -- mba-healthcare: أنسب وقت (morning / evening)
  job_title text,            -- mba-saudi: المسمى الوظيفي
  experience_years text,     -- mba-saudi: سنوات الخبرة
  consent boolean not null default false,
  utm text,
  utm_source text, utm_medium text, utm_campaign text, utm_content text, utm_term text,
  first_utm_source text, first_utm_campaign text,
  click_id text, page_referrer text,
  visitor_id text, session_id text, visit_no integer,
  submitted_at timestamptz, user_agent text,
  is_bot boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists ceo_health_leads_page_created on public.ceo_health_leads (page, created_at);
create index if not exists ceo_health_leads_session on public.ceo_health_leads (session_id);

create table if not exists public.ceo_health_events (
  id bigint generated always as identity primary key,
  event text not null,
  detail text, value numeric, seconds numeric,
  visitor_id text, session_id text, visit_no integer, lead_id uuid,
  utm_source text, utm_medium text, utm_campaign text, utm_content text, utm_term text,
  first_utm_source text, first_utm_campaign text,
  click_id text, referrer text, device text, screen_w integer, lang text,
  is_bot boolean not null default false,
  page text not null,
  created_at timestamptz not null default now()
);
create index if not exists ceo_health_events_page_created on public.ceo_health_events (page, created_at);
create index if not exists ceo_health_events_session on public.ceo_health_events (session_id);

-- RLS on, no policies, no grants: written only by the ceo-health-* Edge Functions (service role).
alter table public.ceo_health_leads enable row level security;
alter table public.ceo_health_events enable row level security;
revoke all on public.ceo_health_leads, public.ceo_health_events from anon, authenticated;

create or replace function public.ceo_health_source(p_utm_source text, p_referrer text)
returns text language sql immutable set search_path = '' as $$
  select coalesce(
    nullif(lower(trim(p_utm_source)), ''),
    nullif(regexp_replace(lower(substring(p_referrer from '^[a-zA-Z]+://([^/:?#]+)')), '^www\.', ''), ''),
    'direct')
$$;
create or replace function public.ceo_health_whatsapp(p_phone text, p_country_code text)
returns text language sql immutable set search_path = '' as $$
  select 'https://wa.me/' ||
    case
      when coalesce(regexp_replace(p_country_code, '\D', '', 'g'), '') <> ''
       and regexp_replace(p_phone, '\D', '', 'g') not like regexp_replace(p_country_code, '\D', '', 'g') || '%'
      then regexp_replace(p_country_code, '\D', '', 'g') || regexp_replace(regexp_replace(p_phone, '\D', '', 'g'), '^0+', '')
      else regexp_replace(p_phone, '\D', '', 'g')
    end
$$;
revoke all on function public.ceo_health_source(text, text), public.ceo_health_whatsapp(text, text) from public, anon, authenticated;

-- Report views (Cairo time, bots excluded), locked like the tables.
create or replace view public.ceo_health_report_daily with (security_invoker = on) as
with e as (
  select page, (created_at at time zone 'Africa/Cairo')::date as day,
    count(distinct visitor_id) filter (where event = 'page_view') as visitors,
    count(distinct session_id) filter (where event = 'page_view') as sessions,
    count(*) filter (where event = 'page_view') as page_views,
    coalesce(sum(seconds) filter (where event = 'engaged'), 0) as engaged_seconds,
    count(distinct session_id) filter (where event = 'form_start') as form_starts,
    count(*) filter (where event = 'cta_click') as cta_clicks,
    count(*) filter (where event = 'whatsapp_click') as whatsapp_clicks
  from public.ceo_health_events where not is_bot group by 1, 2
), l as (
  select page, (created_at at time zone 'Africa/Cairo')::date as day, count(*) as leads
  from public.ceo_health_leads where not is_bot group by 1, 2
)
select coalesce(e.page, l.page) as page, coalesce(e.day, l.day) as day,
  coalesce(e.visitors, 0) as visitors, coalesce(e.sessions, 0) as sessions, coalesce(e.page_views, 0) as page_views,
  round(coalesce(e.engaged_seconds, 0) / nullif(e.sessions, 0)) as avg_engaged_seconds,
  coalesce(e.form_starts, 0) as form_starts, coalesce(e.cta_clicks, 0) as cta_clicks,
  coalesce(e.whatsapp_clicks, 0) as whatsapp_clicks, coalesce(l.leads, 0) as leads,
  round(100.0 * coalesce(l.leads, 0) / nullif(e.sessions, 0), 2) as conversion_pct
from e full join l on l.page = e.page and l.day = e.day;

create or replace view public.ceo_health_report_sources with (security_invoker = on) as
with s as (
  select page, (created_at at time zone 'Africa/Cairo')::date as day,
    public.ceo_health_source(utm_source, referrer) as source,
    coalesce(nullif(utm_medium, ''), '') as medium, coalesce(nullif(utm_campaign, ''), '') as campaign,
    count(distinct session_id) as sessions, count(distinct visitor_id) as visitors
  from public.ceo_health_events where event = 'page_view' and not is_bot group by 1, 2, 3, 4, 5
), l as (
  select page, (created_at at time zone 'Africa/Cairo')::date as day,
    public.ceo_health_source(utm_source, page_referrer) as source,
    coalesce(nullif(utm_medium, ''), '') as medium, coalesce(nullif(utm_campaign, ''), '') as campaign,
    count(*) as leads
  from public.ceo_health_leads where not is_bot group by 1, 2, 3, 4, 5
)
select coalesce(s.page, l.page) as page, coalesce(s.day, l.day) as day, coalesce(s.source, l.source) as source,
  coalesce(s.medium, l.medium) as medium, coalesce(s.campaign, l.campaign) as campaign,
  coalesce(s.sessions, 0) as sessions, coalesce(s.visitors, 0) as visitors, coalesce(l.leads, 0) as leads
from s full join l on l.page = s.page and l.day = s.day and l.source = s.source and l.medium = s.medium and l.campaign = s.campaign;

create or replace view public.ceo_health_report_sections with (security_invoker = on) as
select page, (created_at at time zone 'Africa/Cairo')::date as day, detail as section,
  count(distinct session_id) filter (where event = 'section_view') as sessions,
  coalesce(sum(seconds) filter (where event = 'section_time'), 0) as total_seconds
from public.ceo_health_events
where event in ('section_view', 'section_time') and not is_bot and detail is not null
group by 1, 2, 3;

create or replace view public.ceo_health_report_leads with (security_invoker = on) as
select page, (created_at at time zone 'Africa/Cairo')::date as day,
  to_char(created_at at time zone 'Africa/Cairo', 'YYYY-MM-DD · HH24:MI') as created_cairo,
  lead_id, name, phone, country_code, specialty, current_position, best_time, job_title, experience_years,
  public.ceo_health_whatsapp(phone, country_code) as whatsapp_url,
  public.ceo_health_source(utm_source, page_referrer) as source,
  utm_medium, utm_campaign, utm_content, utm_term, first_utm_source, first_utm_campaign,
  click_id, visit_no, created_at
from public.ceo_health_leads where not is_bot;

create or replace view public.ceo_health_report_form_abandon with (security_invoker = on) as
with f as (
  select page, session_id, min(visitor_id) as visitor_id, min(created_at) as started_at,
    (array_agg(detail order by created_at desc) filter (where event = 'form_field'))[1] as last_field,
    count(distinct detail) filter (where event = 'form_field') as fields_filled,
    (array_agg(detail order by created_at desc) filter (where event = 'form_invalid'))[1] as last_invalid,
    bool_or(event = 'form_error') as had_error,
    bool_or(event = 'generate_lead') as converted,
    min(public.ceo_health_source(utm_source, referrer)) as source,
    min(nullif(utm_campaign, '')) as campaign
  from public.ceo_health_events
  where not is_bot and session_id is not null
    and event in ('form_start', 'form_field', 'form_invalid', 'form_error', 'form_abandon', 'generate_lead')
  group by page, session_id
)
select page, (started_at at time zone 'Africa/Cairo')::date as day,
  to_char(started_at at time zone 'Africa/Cairo', 'YYYY-MM-DD · HH24:MI') as started_cairo,
  session_id, visitor_id, last_field, fields_filled, last_invalid, had_error, source, campaign
from f
where not converted
  and not exists (select 1 from public.ceo_health_leads l where l.session_id = f.session_id and l.page = f.page);

revoke all on public.ceo_health_report_daily, public.ceo_health_report_sources, public.ceo_health_report_sections,
  public.ceo_health_report_leads, public.ceo_health_report_form_abandon from anon, authenticated;

-- (applied separately as ceo_health_lock_sequences)
revoke all on sequence public.ceo_health_leads_id_seq, public.ceo_health_events_id_seq from anon, authenticated;

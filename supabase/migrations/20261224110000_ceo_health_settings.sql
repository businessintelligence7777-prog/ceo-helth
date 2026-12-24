-- ceo_health_settings: small key/value settings for this repo's Edge Functions only.
-- Row 'sheet_id' = the sales Google Sheet's ID (inserted by hand, never in this public repo).
-- RLS on with no policy, and no rights for anon/authenticated: only the service role reads it.
create table if not exists public.ceo_health_settings (
  key text primary key,
  value text not null,
  updated_at timestamptz not null default now()
);
alter table public.ceo_health_settings enable row level security;
revoke all on public.ceo_health_settings from anon, authenticated;

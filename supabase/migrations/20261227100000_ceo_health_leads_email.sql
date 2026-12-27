-- ceo_health_leads.email: optional email from the healthcare form (added 27 Dec while an ad runs).
-- Additive only: old page versions don't send it and keep working (null).
alter table public.ceo_health_leads add column if not exists email text;

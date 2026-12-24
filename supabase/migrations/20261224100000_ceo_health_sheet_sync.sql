-- ceo_health_leads: the lead function now writes each lead to the sales Google Sheet itself
-- (Google service account, secret GOOGLE_SERVICE_ACCOUNT_JSON + CEO_HEALTH_SHEET_ID).
-- Additive only, on this repo's own table. Nothing else changes.
--   sheet_claimed_at: one worker at a time per lead (a resubmit can't write it twice)
--   sheet_written_at: the row is in the sheet; never written again
--   sheet_error:      the last failure, so the reason can be read without logs
alter table public.ceo_health_leads
  add column if not exists sheet_claimed_at timestamptz,
  add column if not exists sheet_written_at timestamptz,
  add column if not exists sheet_error text;

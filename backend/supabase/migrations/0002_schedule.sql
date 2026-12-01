-- Daily job: move commissions past their 30-day hold to "approved".
-- Supabase: Database → Extensions → enable pg_cron first.
create extension if not exists pg_cron;
select cron.schedule('dialed-approve-commissions', '15 9 * * *', $$select public.approve_due_commissions()$$);

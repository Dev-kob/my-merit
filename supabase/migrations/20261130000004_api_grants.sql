-- New Supabase projects no longer grant table access to the API roles automatically, so grant exactly what the app uses.
-- RLS still decides which rows each user can touch; deletes are never granted.
grant select, update         on public.profiles             to authenticated;
grant select, insert, update on public.beneficiaries        to authenticated;
grant select, insert, update on public.donations            to authenticated;
grant select, update         on public.statues              to authenticated;
grant select, insert         on public.edit_requests        to authenticated;
grant select, insert, update on public.complaints           to authenticated;
grant select                 on public.audit_log            to authenticated;
grant select                 on public.beneficiary_progress to authenticated;

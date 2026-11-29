-- Phone login needs a paid SMS provider, so accounts use the Email provider with "<phone>@mymerit.app" as the login.
-- The phone is taken from metadata, else from that email, else from auth phone; the name falls back to the phone
-- so a user added by hand in the dashboard (no metadata) still gets a profile.
-- Donors sign up themselves and pick their own password; only staff-created accounts (default password) must change it.
create or replace function private.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_phone text := coalesce(new.raw_user_meta_data ->> 'phone',
                           nullif(split_part(new.email, '@', 1), ''),
                           '0' || substr(new.phone, 3));
  v_name  text := coalesce(nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''), v_phone);
  v_staff boolean := coalesce((new.raw_user_meta_data ->> 'created_by_staff')::boolean, false);
begin
  insert into public.profiles (id, full_name, phone, must_change_password) values (new.id, v_name, v_phone, v_staff);
  insert into public.beneficiaries (donor_id, name, relation) values (new.id, v_name, 'ตนเอง');
  return new;
end $$;

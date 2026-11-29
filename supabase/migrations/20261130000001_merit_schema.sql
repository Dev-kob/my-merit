-- บุญของฉัน (My Merit) — core schema
-- donor account (profiles) → merit names (beneficiaries) → donations; every 10,000 verified baht per name = 1 statue

create schema if not exists private;

-- ---------- types ----------
create type public.app_role        as enum ('donor', 'staff', 'admin');
create type public.donation_status as enum ('pending', 'verified', 'rejected');
create type public.donation_channel as enum ('transfer', 'promptpay', 'qr');
create type public.donation_source as enum ('donor', 'staff', 'legacy');
create type public.engrave_status  as enum ('pending', 'engraving', 'done', 'review');
create type public.gift_status     as enum ('waiting', 'given');
create type public.request_status  as enum ('open', 'approved', 'rejected');
create type public.complaint_status as enum ('open', 'done');

create function private.statue_goal() returns numeric
language sql immutable as $$ select 10000::numeric $$;

-- ---------- tables ----------
create sequence private.donor_code_seq;

create table public.profiles (
  id                   uuid primary key references auth.users (id) on delete cascade,
  donor_code           text not null unique default 'D' || lpad(nextval('private.donor_code_seq')::text, 4, '0'),
  full_name            text not null check (length(trim(full_name)) >= 3),
  phone                text not null unique check (phone ~ '^0[0-9]{9}$'),
  role                 public.app_role not null default 'donor',
  active               boolean not null default true,
  must_change_password boolean not null default true,
  created_at           timestamptz not null default now()
);

create table public.beneficiaries (
  id          uuid primary key default gen_random_uuid(),
  donor_id    uuid not null references public.profiles (id) on delete restrict,
  name        text not null check (length(trim(name)) >= 3),
  relation    text not null default 'ตนเอง',
  is_deceased boolean not null default false,
  created_at  timestamptz not null default now(),
  unique (donor_id, name)
);
create index on public.beneficiaries (donor_id);

create table public.donations (
  id             bigint generated always as identity primary key,
  beneficiary_id uuid not null references public.beneficiaries (id) on delete restrict,
  amount         numeric(12, 2) not null check (amount > 0),
  transfer_date  date not null default (now() at time zone 'Asia/Bangkok')::date,
  channel        public.donation_channel not null,
  source         public.donation_source not null,
  status         public.donation_status not null default 'pending',
  slip_path      text unique,
  receipt_no     text unique,
  reject_reason  text,
  note           text,
  created_by     uuid default auth.uid() references public.profiles (id),
  created_at     timestamptz not null default now(),
  verified_by    uuid references public.profiles (id),
  verified_at    timestamptz,
  check (slip_path is not null or source = 'legacy'),
  check (status <> 'rejected' or reject_reason is not null)
);
create index on public.donations (beneficiary_id);
create index on public.donations (created_at) where status = 'pending';

create table public.statues (
  id                  bigint generated always as identity primary key,
  beneficiary_id      uuid not null references public.beneficiaries (id) on delete restrict,
  statue_no           int not null check (statue_no >= 1),
  inscription         text not null,
  engrave_status      public.engrave_status not null default 'pending',
  prev_engrave_status public.engrave_status,
  gift_status         public.gift_status not null default 'waiting',
  engraved_at         timestamptz,
  gifted_at           timestamptz,
  created_at          timestamptz not null default now(),
  unique (beneficiary_id, statue_no),
  check (gift_status = 'waiting' or engrave_status <> 'pending')
);

create table public.edit_requests (
  id           bigint generated always as identity primary key,
  donation_id  bigint not null references public.donations (id),
  new_amount   numeric(12, 2) not null check (new_amount > 0),
  reason       text not null check (length(trim(reason)) >= 5),
  status       public.request_status not null default 'open',
  requested_by uuid not null default auth.uid() references public.profiles (id),
  decided_by   uuid references public.profiles (id),
  decided_at   timestamptz,
  created_at   timestamptz not null default now()
);

create table public.complaints (
  id          bigint generated always as identity primary key,
  donor_id    uuid not null default auth.uid() references public.profiles (id),
  message     text not null check (length(trim(message)) >= 5),
  status      public.complaint_status not null default 'open',
  resolved_by uuid references public.profiles (id),
  resolved_at timestamptz,
  created_at  timestamptz not null default now()
);

create table public.audit_log (
  id         bigint generated always as identity primary key,
  at         timestamptz not null default now(),
  actor      uuid,
  table_name text not null,
  row_id     text not null,
  action     text not null,
  old_data   jsonb,
  new_data   jsonb
);
create index on public.audit_log (table_name, row_id);

create table private.receipt_counters (
  be_year int primary key,
  last_no int not null
);

-- ---------- helpers ----------
create function private.is_staff() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = auth.uid() and active and role in ('staff', 'admin'))
$$;

create function private.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = auth.uid() and active and role = 'admin')
$$;

create function private.owns_beneficiary(p_bid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.beneficiaries where id = p_bid and donor_id = auth.uid())
$$;

-- Receipt numbers restart every Buddhist-era year: DON-2569-00001
create function private.next_receipt_no() returns text
language plpgsql security definer set search_path = '' as $$
declare
  y int := extract(year from now() at time zone 'Asia/Bangkok')::int + 543;
  n int;
begin
  insert into private.receipt_counters as c values (y, 1)
  on conflict (be_year) do update set last_no = c.last_no + 1
  returning last_no into n;
  return format('DON-%s-%s', y, lpad(n::text, 5, '0'));
end $$;

-- Create a statue for each 10,000 verified baht; a statue whose total later drops is flagged 'review', never deleted (admin decides).
create function private.sync_statues(p_bid uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  b_name text;
  earned int;
  have int;
begin
  select name into b_name from public.beneficiaries where id = p_bid for update;  -- serializes concurrent verifications per name
  select floor(coalesce(sum(amount), 0) / private.statue_goal())::int into earned
    from public.donations where beneficiary_id = p_bid and status = 'verified';
  select count(*) into have from public.statues where beneficiary_id = p_bid;

  insert into public.statues (beneficiary_id, statue_no, inscription)
  select p_bid, n, b_name from generate_series(have + 1, earned) as n;

  update public.statues set prev_engrave_status = engrave_status, engrave_status = 'review'
   where beneficiary_id = p_bid and statue_no > earned and engrave_status <> 'review';
  update public.statues set engrave_status = coalesce(prev_engrave_status, 'pending'), prev_engrave_status = null
   where beneficiary_id = p_bid and statue_no <= earned and engrave_status = 'review';
end $$;

-- ---------- triggers ----------
create function private.donations_before() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and old.status = 'verified'
     and (new.amount, new.beneficiary_id, new.status) is distinct from (old.amount, old.beneficiary_id, old.status)
     and coalesce(current_setting('app.allow_verified_edit', true), '') <> 'on' then
    raise exception 'ยอดที่ยืนยันแล้วแก้ได้เฉพาะผ่านคำขอแก้ไขที่ผู้บริหารอนุมัติ';
  end if;
  if new.status = 'verified' and (tg_op = 'INSERT' or old.status <> 'verified') then
    new.receipt_no  := private.next_receipt_no();
    new.verified_at := now();
    new.verified_by := auth.uid();
  elsif new.status <> 'verified' then
    new.receipt_no := null; new.verified_at := null; new.verified_by := null;
  end if;
  return new;
end $$;

create function private.donations_after() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.sync_statues(new.beneficiary_id);
  if tg_op = 'UPDATE' and old.beneficiary_id <> new.beneficiary_id then
    perform private.sync_statues(old.beneficiary_id);
  end if;
  return null;
end $$;

create trigger donations_before before insert or update on public.donations
  for each row execute function private.donations_before();
create trigger donations_after after insert or update of status, amount, beneficiary_id on public.donations
  for each row execute function private.donations_after();

create function private.statues_stamp() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.engrave_status = 'done' and old.engrave_status <> 'done' then new.engraved_at := now(); end if;
  if new.gift_status = 'given' and old.gift_status <> 'given' then new.gifted_at := now(); end if;
  return new;
end $$;
create trigger statues_stamp before update on public.statues
  for each row execute function private.statues_stamp();

create function private.profiles_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- auth.uid() is null for the SQL editor / service role, which is how the first admin gets promoted
  if new.role <> old.role and auth.uid() is not null and not private.is_admin() then
    raise exception 'เฉพาะผู้บริหารเปลี่ยนสิทธิ์ผู้ใช้ได้';
  end if;
  return new;
end $$;
create trigger profiles_guard before update on public.profiles
  for each row execute function private.profiles_guard();

-- Account created by staff through the Edge Function (service role) with user_metadata {full_name, phone}; role is never read from metadata.
create function private.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_name  text := new.raw_user_meta_data ->> 'full_name';
  v_phone text := coalesce(new.raw_user_meta_data ->> 'phone', '0' || substr(new.phone, 3));
begin
  insert into public.profiles (id, full_name, phone) values (new.id, v_name, v_phone);
  insert into public.beneficiaries (donor_id, name, relation) values (new.id, v_name, 'ตนเอง');
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function private.handle_new_user();

create function private.audit() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.audit_log (actor, table_name, row_id, action, old_data, new_data)
  values (
    auth.uid(), tg_table_name,
    case when tg_op = 'DELETE' then to_jsonb(old) ->> 'id' else to_jsonb(new) ->> 'id' end,
    tg_op,
    case when tg_op <> 'INSERT' then to_jsonb(old) end,
    case when tg_op <> 'DELETE' then to_jsonb(new) end);
  return null;
end $$;

create trigger audit after insert or update or delete on public.profiles      for each row execute function private.audit();
create trigger audit after insert or update or delete on public.beneficiaries for each row execute function private.audit();
create trigger audit after insert or update or delete on public.donations     for each row execute function private.audit();
create trigger audit after insert or update or delete on public.statues       for each row execute function private.audit();
create trigger audit after insert or update or delete on public.edit_requests for each row execute function private.audit();
create trigger audit after insert or update or delete on public.complaints    for each row execute function private.audit();

-- ---------- RPC (exposed in public, checks the caller itself) ----------
create function public.decide_edit_request(p_id bigint, p_approve boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare r public.edit_requests;
begin
  if not private.is_admin() then raise exception 'เฉพาะผู้บริหารอนุมัติคำขอแก้ไขได้'; end if;
  select * into r from public.edit_requests where id = p_id and status = 'open' for update;
  if not found then raise exception 'ไม่พบคำขอแก้ไขที่รออนุมัติ'; end if;
  if p_approve then
    perform set_config('app.allow_verified_edit', 'on', true);
    update public.donations set amount = r.new_amount where id = r.donation_id;
    perform set_config('app.allow_verified_edit', 'off', true);
  end if;
  update public.edit_requests
     set status = case when p_approve then 'approved'::public.request_status else 'rejected'::public.request_status end,
         decided_by = auth.uid(), decided_at = now()
   where id = p_id;
end $$;

create function public.mark_password_changed() returns void
language sql security definer set search_path = '' as $$
  update public.profiles set must_change_password = false where id = auth.uid()
$$;

-- ---------- views ----------
create view public.beneficiary_progress with (security_invoker = true) as
select b.id, b.donor_id, b.name, b.relation, b.is_deceased,
       t.verified                                        as total_verified,
       t.pending                                         as total_pending,
       floor(t.verified / private.statue_goal())::int    as statues_earned,
       mod(t.verified, private.statue_goal())            as progress,
       private.statue_goal() - mod(t.verified, private.statue_goal()) as remaining
from public.beneficiaries b
cross join lateral (
  select coalesce(sum(amount) filter (where status = 'verified'), 0) as verified,
         coalesce(sum(amount) filter (where status = 'pending'), 0)  as pending
  from public.donations d where d.beneficiary_id = b.id
) t;

-- ---------- row level security ----------
alter table public.profiles      enable row level security;
alter table public.beneficiaries enable row level security;
alter table public.donations     enable row level security;
alter table public.statues       enable row level security;
alter table public.edit_requests enable row level security;
alter table public.complaints    enable row level security;
alter table public.audit_log     enable row level security;

create policy "own or staff read"  on public.profiles for select to authenticated using (id = auth.uid() or private.is_staff());
create policy "staff edit"         on public.profiles for update to authenticated using (private.is_staff()) with check (private.is_staff());

create policy "own or staff read"  on public.beneficiaries for select to authenticated using (donor_id = auth.uid() or private.is_staff());
create policy "donor adds own"     on public.beneficiaries for insert to authenticated with check (donor_id = auth.uid() or private.is_staff());
create policy "staff edit"         on public.beneficiaries for update to authenticated using (private.is_staff()) with check (private.is_staff());

create policy "own or staff read"  on public.donations for select to authenticated
  using (private.owns_beneficiary(beneficiary_id) or private.is_staff());
create policy "donor reports transfer" on public.donations for insert to authenticated
  with check (private.owns_beneficiary(beneficiary_id) and source = 'donor' and status = 'pending'
              and receipt_no is null and verified_by is null and created_by = auth.uid());
create policy "staff records"      on public.donations for insert to authenticated with check (private.is_staff());
create policy "staff checks pending" on public.donations for update to authenticated
  using (private.is_staff() and status = 'pending') with check (private.is_staff());

create policy "own or staff read"  on public.statues for select to authenticated
  using (private.owns_beneficiary(beneficiary_id) or private.is_staff());
create policy "staff edit"         on public.statues for update to authenticated using (private.is_staff()) with check (private.is_staff());

create policy "staff read"         on public.edit_requests for select to authenticated using (private.is_staff());
create policy "staff requests"     on public.edit_requests for insert to authenticated
  with check (private.is_staff() and requested_by = auth.uid() and status = 'open'
              and exists (select 1 from public.donations d where d.id = donation_id and d.status = 'verified'));

create policy "own or staff read"  on public.complaints for select to authenticated using (donor_id = auth.uid() or private.is_staff());
create policy "donor reports"      on public.complaints for insert to authenticated with check (donor_id = auth.uid() and status = 'open');
create policy "staff resolves"     on public.complaints for update to authenticated using (private.is_staff()) with check (private.is_staff());

create policy "admin reads"        on public.audit_log for select to authenticated using (private.is_admin());

-- ---------- privileges ----------
revoke all on all tables in schema public from anon;
revoke insert, update, delete on public.audit_log from authenticated;
revoke delete on all tables in schema public from authenticated;
grant usage on schema private to authenticated;
revoke all on all functions in schema private from public;
grant execute on function private.is_staff(), private.is_admin(), private.owns_beneficiary(uuid), private.statue_goal() to authenticated;
revoke all on function public.decide_edit_request(bigint, boolean), public.mark_password_changed() from public, anon;
grant execute on function public.decide_edit_request(bigint, boolean), public.mark_password_changed() to authenticated;

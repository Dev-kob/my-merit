// Runs the schema migration on PGlite (real Postgres in WASM) with a minimal stand-in for Supabase's auth schema,
// then checks RLS and the 10,000-baht statue logic as donor / staff / admin.  Run: npm test
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const db = new PGlite();
await db.exec(`
  create role anon; create role authenticated;
  create schema auth;
  create table auth.users (id uuid primary key default gen_random_uuid(), phone text, email text, raw_user_meta_data jsonb);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth to anon, authenticated;
  grant usage on schema public to anon, authenticated;
  alter default privileges in schema public grant all on tables to anon, authenticated;
  alter default privileges in schema public grant all on sequences to anon, authenticated;
`);
for (const f of ['20261130000001_merit_schema.sql', '20261130000003_phone_as_email_login.sql'])
  await db.exec(readFileSync(new URL('../migrations/' + f, import.meta.url), 'utf8'));

const user = async (name, phone) =>
  (await db.query(`insert into auth.users (phone, raw_user_meta_data) values ($1, $2) returning id`,
    ['66' + phone.slice(1), { full_name: name }])).rows[0].id;
const admin = await user('พระครูสุธรรม', '0811111111');
const staff = await user('สมศรี รักษ์ธรรม', '0822222222');
const donorA = await user('นายสมชาย ใจบุญ', '0812345678');
const donorB = await user('นางมาลี ศรีสุข', '0898765432');
await db.query(`update public.profiles set role = 'admin' where id = $1`, [admin]);
await db.query(`update public.profiles set role = 'staff' where id = $1`, [staff]);

const as = (uid, fn) => db.transaction(async tx => {
  await tx.exec(`set local role ${uid ? 'authenticated' : 'anon'}`);
  await tx.query(`select set_config('request.jwt.claim.sub', $1, true)`, [uid ?? '']);
  return fn((q, p) => tx.query(q, p).then(r => r.rows));
});
const fails = async (p, re) => assert.match(await p.then(() => 'no error', e => e.message), re);
let n = 0; const ok = m => console.log(`ok ${++n} - ${m}`);

// signup trigger
const prof = (await db.query(`select donor_code, phone from public.profiles where id = $1`, [donorA])).rows[0];
assert.equal(prof.phone, '0812345678'); assert.match(prof.donor_code, /^D\d{4}$/);
ok('new auth user gets a profile and a first merit name (self)');

const byEmail = (await db.query(`insert into auth.users (email) values ('0855555555@mymerit.app') returning id`)).rows[0].id;
assert.deepEqual((await db.query(`select phone, full_name, must_change_password m from public.profiles where id = $1`, [byEmail])).rows[0],
  {phone: '0855555555', full_name: '0855555555', m: false});
ok('self signup by email only → phone from email, name falls back to phone, keeps own password');

const byStaff = (await db.query(`insert into auth.users (email, raw_user_meta_data) values ('0866666666@mymerit.app', '{"full_name":"นายทดสอบ","created_by_staff":true,"role":"admin"}') returning id`)).rows[0].id;
assert.deepEqual((await db.query(`select role, must_change_password m from public.profiles where id = $1`, [byStaff])).rows[0], {role: 'donor', m: true});
ok('staff-created account must change password; role in metadata is ignored');

const selfA = (await db.query(`select id from public.beneficiaries where donor_id = $1`, [donorA])).rows[0].id;
const selfB = (await db.query(`select id from public.beneficiaries where donor_id = $1`, [donorB])).rows[0].id;

// donor A adds a name and reports a transfer
const motherA = await as(donorA, async q =>
  (await q(`insert into public.beneficiaries (donor_id, name, relation, is_deceased) values ($1, 'อุทิศแด่ นางทองใบ ใจบุญ', 'มารดา', true) returning id`, [donorA]))[0].id);
ok('donor adds a merit name for a parent');

const d1 = await as(donorA, async q =>
  (await q(`insert into public.donations (beneficiary_id, amount, channel, source, slip_path) values ($1, 4000, 'qr', 'donor', $2) returning id, receipt_no`, [motherA, donorA + '/s1.jpg']))[0]);
assert.equal(d1.receipt_no, null);
ok('donor reports a transfer → pending, no receipt yet');

await fails(as(donorA, q => q(`insert into public.donations (beneficiary_id, amount, channel, source, slip_path) values ($1, 100, 'qr', 'donor', 'x/1.jpg')`, [selfB])), /row-level security/);
ok('donor cannot donate into another donor\'s name');
await fails(as(donorA, q => q(`insert into public.donations (beneficiary_id, amount, channel, source, status, slip_path) values ($1, 9999, 'qr', 'donor', 'verified', 'x/2.jpg')`, [motherA])), /row-level security/);
ok('donor cannot mark own transfer as verified');
await fails(as(donorA, q => q(`insert into public.donations (beneficiary_id, amount, channel, source) values ($1, 500, 'qr', 'donor')`, [motherA])), /check constraint/);
ok('slip is required for non-legacy donations');

// staff verifies; second staff-recorded donation completes 10,000
const r1 = await as(staff, async q => (await q(`update public.donations set status = 'verified' where id = $1 returning receipt_no`, [d1.id]))[0].receipt_no);
assert.match(r1, /^DON-\d{4}-00001$/);
ok(`verification issues receipt ${r1}`);
await as(staff, q => q(`insert into public.donations (beneficiary_id, amount, channel, source, status, slip_path) values ($1, 6000, 'transfer', 'staff', 'verified', 'staff/s2.jpg')`, [motherA]));
let st = await as(donorA, q => q(`select statue_no, inscription, engrave_status from public.statues where beneficiary_id = $1`, [motherA]));
assert.deepEqual(st, [{statue_no: 1, inscription: 'อุทิศแด่ นางทองใบ ใจบุญ', engrave_status: 'pending'}]);
ok('reaching 10,000 creates statue 1 with that name');

const prog = (await as(donorA, q => q(`select total_verified::int t, statues_earned e, progress::int p from public.beneficiary_progress where id = $1`, [motherA])))[0];
assert.deepEqual(prog, {t: 10000, e: 1, p: 0});
ok('progress view: 10,000 → 1 statue, 0 toward next');

// privacy
assert.equal((await as(donorB, q => q(`select * from public.donations`))).length, 0);
assert.equal((await as(donorB, q => q(`select * from public.statues`))).length, 0);
assert.equal((await as(donorB, q => q(`select * from public.profiles`))).length, 1);
ok('donor B sees none of donor A\'s donations, statues or profile');
await fails(as(null, q => q(`select * from public.donations`)), /permission denied/);
ok('anonymous access is denied');

// edit lock + admin approval
await as(staff, q => q(`update public.donations set amount = 3000 where id = $1`, [d1.id]));
await fails(db.query(`update public.donations set amount = 3000 where id = $1`, [d1.id]), /ผู้บริหารอนุมัติ/);
const still = (await db.query(`select amount::int a from public.donations where id = $1`, [d1.id])).rows[0].a;
assert.equal(still, 4000);
ok('staff cannot change a verified amount directly');

await as(staff, q => q(`update public.statues set engrave_status = 'engraving' where beneficiary_id = $1`, [motherA]));
const req = await as(staff, async q => (await q(`insert into public.edit_requests (donation_id, new_amount, reason) values ($1, 3000, 'สลิปจริง 3,000 บาท') returning id`, [d1.id]))[0].id);
await fails(as(staff, q => q(`select public.decide_edit_request($1, true)`, [req])), /เฉพาะผู้บริหาร/);
ok('only admin can decide an edit request');
await as(admin, q => q(`select public.decide_edit_request($1, true)`, [req]));
st = (await db.query(`select engrave_status, prev_engrave_status from public.statues where beneficiary_id = $1`, [motherA])).rows[0];
assert.deepEqual(st, {engrave_status: 'review', prev_engrave_status: 'engraving'});
ok('approved edit drops total to 9,000 → statue flagged review, not deleted');

await as(staff, q => q(`insert into public.donations (beneficiary_id, amount, channel, source, status, slip_path) values ($1, 1000, 'qr', 'staff', 'verified', 'staff/s3.jpg')`, [motherA]));
st = (await db.query(`select engrave_status from public.statues where beneficiary_id = $1`, [motherA])).rows[0];
assert.equal(st.engrave_status, 'engraving');
ok('topping back up to 10,000 restores the previous status');

// roles + audit
await fails(as(staff, q => q(`update public.profiles set role = 'admin' where id = $1`, [staff])), /เฉพาะผู้บริหาร/);
assert.equal((await as(donorA, q => q(`update public.profiles set role = 'admin' where id = $1 returning id`, [donorA]))).length, 0);
ok('staff and donors cannot promote themselves');
assert.equal((await as(staff, q => q(`select * from public.audit_log`))).length, 0);
assert.ok((await as(admin, q => q(`select * from public.audit_log`))).length > 5);
await fails(as(admin, q => q(`delete from public.audit_log`)), /permission denied/);
ok('audit log: admin-only, cannot be deleted');

// 25,000 on one name → 2 statues
await as(staff, q => q(`insert into public.donations (beneficiary_id, amount, channel, source, status, slip_path) values ($1, 25000, 'transfer', 'staff', 'verified', 'staff/s4.jpg')`, [selfA]));
assert.equal((await db.query(`select count(*)::int c from public.statues where beneficiary_id = $1`, [selfA])).rows[0].c, 2);
ok('one 25,000 donation → 2 statues, 5,000 carried to the next');

console.log(`\nall ${n} checks passed`);

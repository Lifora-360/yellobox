// Applies the migration and seed to an in-memory Postgres with a stand-in for Supabase auth,
// then runs supabase/tests/access.sql. Usage: npm run test:db
import { PGlite } from '@electric-sql/pglite';
import fs from 'fs';
const db = new PGlite();
await db.exec(`
create role anon; create role authenticated; create role service_role;
create schema auth;
create table auth.users(id uuid primary key default gen_random_uuid(), instance_id uuid, aud text, role text, phone text, email text, is_anonymous boolean default false, raw_app_meta_data jsonb default '{}'::jsonb, raw_user_meta_data jsonb default '{}'::jsonb, created_at timestamptz default now(), updated_at timestamptz, confirmation_token text, recovery_token text, email_change_token_new text, email_change text, phone_change text, phone_change_token text, email_change_token_current text, reauthentication_token text);
create table auth.identities(id uuid primary key default gen_random_uuid(), provider_id text not null, user_id uuid not null references auth.users, identity_data jsonb not null, provider text not null, created_at timestamptz, updated_at timestamptz);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true),'')::uuid $$;
grant usage on schema auth to anon, authenticated;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
create function auth.jwt() returns jsonb language sql stable as $$ select '{}'::jsonb $$;
`);
for (const f of process.argv.slice(2)) {
  try { await db.exec(fs.readFileSync(f,'utf8')); console.log('OK', f); }
  catch (e) { console.log('FAIL', f, e.message, e.position, e.where ?? ''); process.exit(1); }
}
if (process.env.TESTS) {
  const blocks = fs.readFileSync(process.env.TESTS,'utf8').split(/^-- @/m).filter(b=>b.trim());
  for (const b of blocks) {
    const [title, ...rest] = b.split('\n'); const expectFail = title.includes('EXPECT FAIL');
    try { const r = await db.exec('begin;' + rest.join('\n') + ';commit;'); const out = r.filter(x=>x.rows.length).map(x=>JSON.stringify(x.rows)).join(' ');
      console.log(expectFail ? 'BAD ' : 'ok  ', title, out); if (expectFail) process.exitCode = 1; }
    catch (e) { await db.exec('rollback'); console.log(expectFail ? 'ok  ' : 'BAD ', title, '->', e.message); if (!expectFail) process.exitCode = 1; }
  }
}

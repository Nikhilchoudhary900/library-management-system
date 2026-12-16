begin;
create table if not exists public.reading_versions(
 rev bigint primary key,
 records jsonb not null,
 saved_at timestamptz not null default now()
);
alter table public.reading_versions enable row level security;
revoke all on public.reading_versions from public, anon, authenticated;
grant select,insert,delete on public.reading_versions to service_role;
insert into public.reading_versions(rev,records)
select 0,'{"capacity":40,"students":[],"payments":[],"rates":[]}'::jsonb
where not exists(select 1 from public.reading_versions);
commit;
begin;
create table if not exists public.reading_admin(
 id integer primary key check (id=1),
 version integer not null default 0,
 salt text,
 verifier text,
 check ((version=0 and salt is null and verifier is null) or (version>0 and salt is not null and verifier is not null))
);
alter table public.reading_admin enable row level security;
revoke all on public.reading_admin from public, anon, authenticated;
grant select,update on public.reading_admin to service_role;
insert into public.reading_admin(id) values(1) on conflict do nothing;
commit;

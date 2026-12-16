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

begin;
create table if not exists public.jatra_tickets (
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  pnr text not null check (length(pnr) between 6 and 24),
  ticket jsonb not null check (
    jsonb_typeof(ticket) = 'object'
    and ticket ? 'pnr' and ticket ->> 'pnr' = pnr
    and jsonb_typeof(ticket -> 'seats') = 'array'
    and octet_length(ticket::text) < 32768
  ),
  created_at timestamptz not null default now(),
  primary key (owner_id, pnr)
);
alter table public.jatra_tickets enable row level security;
revoke all on public.jatra_tickets from public, anon, authenticated;
grant select, insert on public.jatra_tickets to authenticated;
drop policy if exists read_own_jatra_tickets on public.jatra_tickets;
drop policy if exists insert_own_jatra_tickets on public.jatra_tickets;
create policy read_own_jatra_tickets on public.jatra_tickets
  for select to authenticated using ((select auth.uid()) = owner_id);
create policy insert_own_jatra_tickets on public.jatra_tickets
  for insert to authenticated with check ((select auth.uid()) = owner_id);
commit;

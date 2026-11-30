-- 9SM Platform, stage 13: each client's monthly giveaway and activation budget,
-- what is planned against it, and a ticket for every winner the client has to pay.

alter table public.clients add column if not exists monthly_budget numeric(12, 2);
alter table public.clients add column if not exists budget_currency text not null default 'USD';

-- A different figure for one month only (a bigger December, say).
create table if not exists public.budget_months (
  client_id uuid not null references public.clients on delete cascade,
  month date not null,
  amount numeric(12, 2) not null check (amount >= 0),
  primary key (client_id, month)
);

-- One giveaway, batch of codes or activation, and what it costs.
create table if not exists public.budget_items (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients on delete cascade,
  on_date date not null,
  kind text not null check (kind in ('Giveaway', 'Codes', 'Activation', 'Other')),
  title text not null,
  amount numeric(12, 2) not null check (amount >= 0),
  status text not null default 'Planned' check (status in ('Planned', 'Live', 'Done', 'Cancelled')),
  channel text,
  notes text,
  created_by uuid references public.profiles on delete set null default auth.uid(),
  created_at timestamptz not null default now()
);
create index if not exists budget_items_client on public.budget_items (client_id, on_date);

-- A winner the client needs to pay or credit.
create table if not exists public.giveaway_winners (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references public.budget_items on delete cascade,
  client_id uuid not null references public.clients on delete cascade,
  username text not null,
  platform text,
  prize text not null,
  pay_to text,
  paid_at timestamptz,
  paid_by uuid references public.profiles on delete set null,
  created_by uuid references public.profiles on delete set null default auth.uid(),
  created_at timestamptz not null default now()
);
create index if not exists giveaway_winners_client on public.giveaway_winners (client_id, paid_at);

alter table public.budget_months enable row level security;
alter table public.budget_items enable row level security;
alter table public.giveaway_winners enable row level security;

-- Staff manage everything. A client reads their own.
drop policy if exists budget_months_read on public.budget_months;
create policy budget_months_read on public.budget_months for select to authenticated
  using (public.is_staff() or public.is_member(client_id));
drop policy if exists budget_months_staff on public.budget_months;
create policy budget_months_staff on public.budget_months for all to authenticated
  using (public.is_staff()) with check (public.is_staff());

drop policy if exists budget_items_read on public.budget_items;
create policy budget_items_read on public.budget_items for select to authenticated
  using (public.is_staff() or public.is_member(client_id));
drop policy if exists budget_items_staff on public.budget_items;
create policy budget_items_staff on public.budget_items for all to authenticated
  using (public.is_staff()) with check (public.is_staff());

drop policy if exists giveaway_winners_read on public.giveaway_winners;
create policy giveaway_winners_read on public.giveaway_winners for select to authenticated
  using (public.is_staff() or public.is_member(client_id));
drop policy if exists giveaway_winners_staff on public.giveaway_winners;
create policy giveaway_winners_staff on public.giveaway_winners for all to authenticated
  using (public.is_staff()) with check (public.is_staff());

-- The one thing a client changes: ticking a winner off as credited.
create or replace function public.mark_winner_paid(p_winner uuid, p_paid boolean)
returns void language plpgsql security definer set search_path = public as $$
declare
  cid uuid;
  owner uuid;
  who text;
begin
  select w.client_id, w.created_by, w.username into cid, owner, who from public.giveaway_winners w where w.id = p_winner;
  if cid is null or not (public.is_staff() or public.is_member(cid)) then
    raise exception 'Not allowed';
  end if;
  update public.giveaway_winners
    set paid_at = case when p_paid then now() else null end,
        paid_by = case when p_paid then auth.uid() else null end
    where id = p_winner;
  -- Tell whoever logged the winner, unless they ticked it themselves.
  if p_paid and owner is not null and owner <> auth.uid() then
    insert into public.notifications (user_id, body, link)
      values (owner, who || ' has been credited by the client', '/c/' || cid || '/budget');
  end if;
end;
$$;
revoke execute on function public.mark_winner_paid(uuid, boolean) from public, anon;
grant execute on function public.mark_winner_paid(uuid, boolean) to authenticated;

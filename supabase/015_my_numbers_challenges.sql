-- 9SM Platform, stage 15: team leads, and the weekly caption challenge.

-- Leads see their own team's numbers and can set challenges.
alter table public.profiles add column if not exists is_lead boolean not null default false;

create or replace function public.can_lead() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'staff' and (is_admin or is_lead));
$$;
revoke execute on function public.can_lead() from public, anon;
grant execute on function public.can_lead() to authenticated;

create or replace function public.admin_update_profile(p_id uuid, p_title text, p_team text, p_admin boolean, p_lead boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then
    raise exception 'Only an admin can change someone else';
  end if;
  if p_id = auth.uid() and not p_admin then
    raise exception 'You cannot remove your own admin rights';
  end if;
  update public.profiles
    set title = nullif(trim(coalesce(p_title, '')), ''),
        team = nullif(trim(coalesce(p_team, '')), ''),
        is_admin = coalesce(p_admin, false),
        is_lead = coalesce(p_lead, false)
    where id = p_id and role = 'staff';
end;
$$;
revoke execute on function public.admin_update_profile(uuid, text, text, boolean, boolean) from public, anon;
grant execute on function public.admin_update_profile(uuid, text, text, boolean, boolean) to authenticated;

-- A challenge: a prompt, a deadline, and later a winner with a line on why it won.
create table if not exists public.challenges (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  prompt text not null,
  image_path text,
  closes_at timestamptz not null,
  winner_entry uuid,
  feedback text,
  created_by uuid references public.profiles on delete set null default auth.uid(),
  created_at timestamptz not null default now()
);
create table if not exists public.challenge_entries (
  id uuid primary key default gen_random_uuid(),
  challenge_id uuid not null references public.challenges on delete cascade,
  author uuid not null references public.profiles on delete cascade default auth.uid(),
  body text not null,
  created_at timestamptz not null default now(),
  unique (challenge_id, author)
);
alter table public.challenges drop constraint if exists challenges_winner_fk;
alter table public.challenges add constraint challenges_winner_fk
  foreign key (winner_entry) references public.challenge_entries on delete set null;

alter table public.challenges enable row level security;
alter table public.challenge_entries enable row level security;

drop policy if exists challenges_read on public.challenges;
create policy challenges_read on public.challenges for select to authenticated using (public.is_staff());
drop policy if exists challenges_run on public.challenges;
create policy challenges_run on public.challenges for all to authenticated
  using (public.can_lead()) with check (public.can_lead());

-- You always see your own entry. Everyone else's stays hidden until the deadline,
-- including from the person who set the challenge.
drop policy if exists entries_read on public.challenge_entries;
create policy entries_read on public.challenge_entries for select to authenticated
  using (public.is_staff() and (author = auth.uid()
         or exists (select 1 from public.challenges c where c.id = challenge_id and c.closes_at <= now())));
drop policy if exists entries_add on public.challenge_entries;
create policy entries_add on public.challenge_entries for insert to authenticated
  with check (public.is_staff() and author = auth.uid()
              and exists (select 1 from public.challenges c where c.id = challenge_id and c.closes_at > now()));
drop policy if exists entries_edit on public.challenge_entries;
create policy entries_edit on public.challenge_entries for update to authenticated
  using (author = auth.uid() and exists (select 1 from public.challenges c where c.id = challenge_id and c.closes_at > now()))
  with check (author = auth.uid());

-- How many people are in so far, without showing what they wrote.
create or replace function public.challenge_entry_count(p_challenge uuid) returns integer
language sql stable security definer set search_path = public as $$
  select case when public.is_staff() then (select count(*)::int from public.challenge_entries where challenge_id = p_challenge) else 0 end;
$$;
revoke execute on function public.challenge_entry_count(uuid) from public, anon;
grant execute on function public.challenge_entry_count(uuid) to authenticated;

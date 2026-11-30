-- 9SM Platform, stage 12: real staff logins, admins, and who can see invoice requests.

alter table public.profiles add column if not exists is_admin boolean not null default false;
update public.profiles set is_admin = true where email = 'harry@9thstreet.media';
-- Demo visitors see everything while demo mode is on. They go when it is switched off.
update public.profiles set is_admin = true where email = 'demo visitor';

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'staff' and is_admin);
$$;

-- Invoice requests carry the talent fee and the markup. Ops, the talent team and
-- admins see them all. Everyone else sees only the ones they raised or were given.
create or replace function public.can_see_finance() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles
                 where id = auth.uid() and role = 'staff' and (is_admin or team in ('Operations', 'Talent')));
$$;
revoke execute on function public.is_admin() from public, anon;
revoke execute on function public.can_see_finance() from public, anon;
grant execute on function public.is_admin() to authenticated;
grant execute on function public.can_see_finance() to authenticated;

drop policy if exists briefs_staff on public.briefs;
create policy briefs_staff on public.briefs for all to authenticated
  using (public.is_staff() and (team <> 'finance' or requested_by = auth.uid() or assignee = auth.uid() or public.can_see_finance()))
  with check (public.is_staff());
-- Notes and checklist steps follow the task they belong to.
drop policy if exists brief_notes_staff on public.brief_notes;
create policy brief_notes_staff on public.brief_notes for all to authenticated
  using (public.is_staff() and exists (select 1 from public.briefs b where b.id = brief_id))
  with check (public.is_staff() and exists (select 1 from public.briefs b where b.id = brief_id));
drop policy if exists brief_items_staff on public.brief_items;
create policy brief_items_staff on public.brief_items for all to authenticated
  using (public.is_staff() and exists (select 1 from public.briefs b where b.id = brief_id))
  with check (public.is_staff() and exists (select 1 from public.briefs b where b.id = brief_id));

-- A person's team decides what they can see, so they can no longer set it themselves.
create or replace function public.update_my_profile(p_name text, p_title text, p_photo text default null, p_team text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_staff() then
    raise exception 'Only staff have a profile to edit';
  end if;
  if p_photo is not null and p_photo not like 'https://%' then
    raise exception 'Photo must be an https address';
  end if;
  update public.profiles
    set full_name = nullif(trim(coalesce(p_name, '')), ''),
        title = nullif(trim(coalesce(p_title, '')), ''),
        team = case when is_admin then nullif(trim(coalesce(p_team, '')), '') else team end,
        photo_url = coalesce(p_photo, photo_url)
    where id = auth.uid();
end;
$$;

-- Admins set anyone's title, team and admin rights.
create or replace function public.admin_update_profile(p_id uuid, p_title text, p_team text, p_admin boolean)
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
        is_admin = coalesce(p_admin, false)
    where id = p_id and role = 'staff';
end;
$$;
revoke execute on function public.admin_update_profile(uuid, text, text, boolean) from public, anon;
grant execute on function public.admin_update_profile(uuid, text, text, boolean) to authenticated;

-- A new staff member picks their placeholder from the list ("that's me") and takes
-- over its name, title, team, clients and tasks. The placeholder is then removed.
create or replace function public.claim_profile(p_placeholder uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  ph public.profiles%rowtype;
begin
  if not public.is_staff() then
    raise exception 'Only staff can do this';
  end if;
  if exists (select 1 from public.profiles where id = me and full_name is not null) then
    raise exception 'Your profile is already set up';
  end if;
  select * into ph from public.profiles where id = p_placeholder and email like '%.demo@example.com';
  if not found then
    raise exception 'That profile is not available';
  end if;
  update public.profiles set full_name = ph.full_name, title = ph.title, team = ph.team,
    photo_url = coalesce(photo_url, ph.photo_url), is_admin = is_admin or ph.is_admin where id = me;
  update public.clients set smm_id = me where smm_id = ph.id;
  update public.briefs set assignee = me where assignee = ph.id;
  update public.briefs set requested_by = me where requested_by = ph.id;
  update public.brief_notes set created_by = me where created_by = ph.id;
  update public.onboarding_items set assignee = me where assignee = ph.id;
  update public.notifications set user_id = me where user_id = ph.id;
  delete from auth.users where id = ph.id;
end;
$$;
revoke execute on function public.claim_profile(uuid) from public, anon;
grant execute on function public.claim_profile(uuid) to authenticated;

-- Anyone signing in with a 9thstreet.media address is staff. Outside addresses
-- (a personal Gmail, say) still need to be invited by email from the clients page.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  r text := 'pending';
begin
  if coalesce(new.is_anonymous, false) then
    if exists (select 1 from public.app_flags where key = 'open_demo' and is_on) then
      insert into public.profiles (id, email, role, is_admin) values (new.id, 'demo visitor', 'staff', true)
        on conflict (id) do nothing;
    end if;
    return new;
  end if;
  if lower(new.email) like '%@9thstreet.media'
     or exists (select 1 from public.invites where lower(email) = lower(new.email) and role = 'staff') then
    r := 'staff';
  elsif exists (select 1 from public.invites where lower(email) = lower(new.email) and role = 'operator') then
    r := 'operator';
  end if;
  insert into public.profiles (id, email, role) values (new.id, new.email, r)
    on conflict (id) do nothing;
  insert into public.client_members (client_id, user_id)
    select client_id, new.id from public.invites
    where lower(email) = lower(new.email) and role = 'operator'
    on conflict do nothing;
  return new;
end;
$$;

-- 9SM Platform, stage 14: content types, post numbers, reply numbers, and replies as their own promised line.

-- One list of content types for every client, so results can be compared across brands.
create table if not exists public.content_types (
  name text primary key,
  position integer not null default 0
);
insert into public.content_types (name, position) values
  ('General meme', 1), ('Casino meme', 2), ('Trending topic', 3), ('Branded post', 4),
  ('Football', 5), ('NFL', 6), ('NBA', 7), ('Other', 99)
on conflict (name) do nothing;
alter table public.content_types enable row level security;
drop policy if exists content_types_read on public.content_types;
create policy content_types_read on public.content_types for select to authenticated using (true);
drop policy if exists content_types_admin on public.content_types;
create policy content_types_admin on public.content_types for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

alter table public.posts add column if not exists content_type text
  references public.content_types (name) on update cascade on delete set null;

-- Numbers for a post on one channel. Filled in by the platform connections (see docs/INTEGRATIONS.md).
-- source says where a row came from: 'api' once connected, 'demo' for made-up demo rows.
create table if not exists public.post_metrics (
  post_id uuid not null references public.posts on delete cascade,
  channel text not null,
  views bigint not null default 0,
  likes integer not null default 0,
  replies integer not null default 0,
  reposts integer not null default 0,
  link_clicks integer not null default 0,
  source text not null default 'api',
  updated_at timestamptz not null default now(),
  primary key (post_id, channel)
);
alter table public.post_metrics enable row level security;
-- Whoever can see the post can see its numbers. The check on posts applies its own rules.
drop policy if exists post_metrics_read on public.post_metrics;
create policy post_metrics_read on public.post_metrics for select to authenticated
  using (exists (select 1 from public.posts p where p.id = post_id));
drop policy if exists post_metrics_staff on public.post_metrics;
create policy post_metrics_staff on public.post_metrics for all to authenticated
  using (public.is_staff()) with check (public.is_staff());

-- Replies the team sent from the client's account, per day. Agorapulse does not
-- measure these; the X connection does.
create table if not exists public.reply_stats (
  client_id uuid not null references public.clients on delete cascade,
  channel text not null,
  day date not null,
  replies_sent integer not null default 0,
  views bigint not null default 0,
  likes integer not null default 0,
  source text not null default 'api',
  primary key (client_id, channel, day)
);
alter table public.reply_stats enable row level security;
drop policy if exists reply_stats_read on public.reply_stats;
create policy reply_stats_read on public.reply_stats for select to authenticated
  using (public.is_staff() or public.is_member(client_id));
drop policy if exists reply_stats_staff on public.reply_stats;
create policy reply_stats_staff on public.reply_stats for all to authenticated
  using (public.is_staff()) with check (public.is_staff());

-- A promised line can now be counted from replies, separately from posts.
alter table public.scope_items drop constraint if exists scope_items_counts_check;
alter table public.scope_items add constraint scope_items_counts_check check (counts in ('manual', 'posts', 'replies'));

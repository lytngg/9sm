-- Run this once, on the day the team starts using the platform for real.
-- It removes the made-up demo content and keeps the real client names, the
-- team's placeholder profiles (until each person claims theirs), the task
-- templates, fields and departments.
-- DO NOT run it before then: the demo needs this content.

-- 1. Demo mode off: no more automatic sign-in as "demo visitor".
update public.app_flags set is_on = false where key = 'open_demo';
delete from auth.users where is_anonymous;

-- 2. Made-up numbers and content.
delete from public.channel_stats;
delete from public.posts;
delete from public.requests;
delete from public.calendar_entries;
delete from public.scope_items;
delete from public.department_requests;
delete from public.client_plugins;
delete from public.briefs;
delete from public.onboarding_items;
delete from public.notifications;
delete from public.talent where bio like 'Demo profile.%';
delete from public.client_profile;
update public.clients set smm_id = null, paused_at = null, paused_by = null, pause_reason = null;

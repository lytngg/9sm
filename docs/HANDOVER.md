# Handover

Start here. This repo is a working concept for the 9SM platform, built quickly with Harry to show his team what the product should do. Treat it as a detailed, clickable spec. Keep what helps and rebuild what doesn't.

Read in this order:

1. This file. What exists, how it runs, what is fake, what to fix first.
2. `docs/PRODUCT.md`. Why it exists, how 9SM sells and works, the full vision, and every decision Harry made.
3. `docs/BACKLOG.md`. What was asked for and not built, plus open questions.
4. `docs/INTEGRATIONS.md`. Every outside service, what each needs and what it costs.

## What it is

Two sides on one codebase.

- Staff side. 9SM's own team runs clients here: tasks between teams, calendars, posts and approvals, onboarding, budgets, reporting, talent, trending, challenges.
- Operator side. Each client (a gambling operator) sees only their own brand: calendar, approvals, channel health, reports, budget, talent matched to them, and the 9SM services they can add.

The longer plan is to sell it to other agencies as a competitor to Agorapulse. Nothing in the code is multi-agency yet.

## Where everything lives

| Thing | Where |
| --- | --- |
| Code | GitHub `lytngg/9sm`, branch `main` |
| Live demo | https://9sm-beta.vercel.app (Vercel project `9sm`, deploys on every push to main) |
| Database, auth, file storage | Supabase project `alknhjmrcejtajvktcwr` |
| Process source material | Google Doc `9SM_OPERATIONS` (Kathy's onboarding and ops process), staff feedback PDF `9SM_Product_Feedback`, Kathy's feedback doc. Ask Harry for access. |

Harry owns all three accounts. He needs to add you to GitHub, Vercel and Supabase.

## Stack

- Next.js 16 with React 19 and TypeScript. This Next version has breaking changes from older ones. `AGENTS.md` explains. Things that will catch you out: `proxy.ts` replaces middleware, `params` and `searchParams` are Promises, and the lint rules forbid `Date.now()` in server components.
- Supabase: Postgres with row level security, Auth, Storage. Accessed with `@supabase/supabase-js` and `@supabase/ssr`.
- Plain CSS in `app/globals.css`. No component library, no Tailwind.
- No ORM, no tests, no CI beyond Vercel's build.

## Run it locally

```bash
cp .env.example .env.local   # Supabase URL and the publishable key
npm install
npm run dev
```

`npm run build` and `npm run lint` both pass on main.

For a fresh database, run the files in `supabase/` in order: `schema.sql`, then `002` to `015`, then `demo_seed.sql` for demo content. They are plain SQL written to be pasted into the Supabase SQL editor. The numbered files are written to be re-runnable. The demo seed is destructive (see below).

## State of the live database

This matters before you touch anything.

- Run on live: `schema.sql` and `002` to `011`, plus an older version of `demo_seed.sql`.
- Not run on live: `012` (real logins and roles), `013` (budgets), `014` (reporting), `015` (my numbers and challenges), and the current `demo_seed.sql`.
- The deployed code expects 012 to 015. Pages mostly cope with the missing tables, but the edit form on People will fail until 015 is run.
- `demo_seed.sql` deletes and recreates demo content. Check nobody has added real data before running it.
- `go_live_cleanup.sql` removes all demo content and turns demo mode off. It has never been run.

## Demo mode

Login is switched off on purpose so Harry can show the team.

- `lib/demo.ts` has `DEMO_OPEN = true`.
- `proxy.ts` signs every visitor in anonymously.
- A database trigger gives anonymous users a staff profile while `app_flags.open_demo` is on.
- A switch in the rail flips between the staff view and the operator view using cookies.

Anyone with the link has full staff access. No real client data should go in until this is off. Turning it off means setting `DEMO_OPEN = false`, running `go_live_cleanup.sql`, and having Google sign-in working.

## Sign-in

Built and untested on live: Google sign-in, an emailed link, and password. Any `@9thstreet.media` address becomes staff automatically after 012. Staff then pick themselves from a list on `/welcome`, which hands them the placeholder profile already attached to their clients and tasks.

Google sign-in still needs an OAuth client in Google Cloud and its ID and secret pasted into Supabase. Redirect URI: `https://alknhjmrcejtajvktcwr.supabase.co/auth/v1/callback`.

## How access is enforced

The database decides who sees what. Pages are not trusted.

- Every table has row level security.
- Helper functions: `is_staff()`, `is_member(client_id)`, `is_admin()`, `can_see_finance()`, `can_lead()`.
- Operators never write to tables directly. They go through security definer functions such as `review_post`, `save_client_profile` and `mark_winner_paid`.
- Server actions check the role again before acting.
- Files sit in a private Supabase bucket under `<client id>/...` and are served with signed URLs.

Rules that came from Harry and should survive a rebuild:

- An operator sees only their own brand and never the staff side.
- An operator never sees a post before it reaches client review.
- Every staff member can open every client.
- Invoice requests carry fees and markup. Only Operations, Talent, the requester and the assignee can see them.
- A person's numbers are visible to them, their team lead and admins.
- Challenge entries are hidden from everyone until the deadline.
- The platform does not store clients' social account passwords. Use each platform's delegate access and record that access was confirmed.

## What is built

Staff side:

| Page | Route | Notes |
| --- | --- | --- |
| Tasks | `/briefs` | Requests between teams, replacing Slack forms. Board, table, calendar and by-person views. Grouping, drag and drop, side panel, checklists, custom fields, notes with mentions, templates. Each team has its own form and statuses in `lib/flows.ts`. |
| Inbox | `/inbox` | In-app notifications. |
| Clients | `/clients` | Searchable list. Adding a client starts its onboarding checklist. |
| People | `/people` | Staff by team with open and late task counts. Admins edit title, team, lead and admin. |
| My numbers | `/me` | An SMM's own results across the clients they run. |
| Challenges | `/challenges` | Weekly caption challenges. Training dressed as a game. |
| Onboarding | `/onboarding` | Board of clients being onboarded. The steps are in `lib/onboarding-steps.ts`, taken from the ops doc. |
| Budgets | `/budgets` | Every client's monthly pot at a glance. |
| Trending | `/trending` | Watchlist plus sample posts. Not connected. |
| Talent | `/talent` | Roster of creators and streamers. |
| Events | `/events` | Shared sports and esports dates that land on client calendars by market. |
| Departments | `/departments` | The 9SM teams sold to clients as plugins. |

Per client, under `/c/[id]`:

| Page | Notes |
| --- | --- |
| Overview | Promised scope against delivery, pause switch, assigned SMM. |
| Channel health | Green and red per channel, with an analytics page per channel. Sample numbers. |
| Calendar | Posts, approvals, and things the client adds (casino offers, sports offers, events, birthdays, uploads). Approvals and requests live here by Harry's choice. |
| Write posts | Staff only. Team lead approval, then client approval. Publishing is by hand. |
| Reports | Date ranges, comparison with the period before, best posts, content types, print to PDF. Replaces the mid-month and monthly reports. |
| Budget | One monthly pot. Giveaways, codes, activations. The client marks winners as paid. |
| Talent | Creators matched to the client's tags, with guide prices and an interest button. |
| Plugins | One page per 9SM service: what it does, what's on offer, what's happening in the market, and a brief form. |
| Onboarding and hub | Client steps, the team checklist, brand files. |

## What is fake

Do not mistake any of this for real data.

- All numbers: views, engagement, followers, reply stats, channel health. Rows are marked `source = 'demo'` where the table has a source column.
- Trending posts. They come from `lib/trending-sample.ts` with invented `@sample_*` accounts.
- Talent. 17 invented profiles.
- Plugin page copy in `lib/plugins.ts`. Written by me as placeholder. Harry has not approved any of it as real commercial copy, and no prices in it are real.
- Posts, calendar entries, budgets, tasks and challenge entries in the demo seed.
- Client details. The 27 client names are real. Their types, markets, contacts and stats are made up, except that SirBetalot was used as the fully dressed demo client.
- Staff. The 26 names and titles are real. Their emails are placeholders ending `.demo@example.com`.

Nothing is connected to any social platform. No posts are published by the tool.

## Shortcuts you should not carry forward

Being straight about the quality: this was built for speed in one long session.

- No automated tests. Access rules were checked by hand against a local Postgres with stubbed `auth` functions.
- Migrations are hand-run SQL files with no migration tool or history table. Move to the Supabase CLI or similar.
- Pages do their own queries inline and several are long. There is no data layer.
- Server actions return by redirect. There is little error handling and no optimistic UI.
- One global CSS file for the whole app.
- The task tool is called `briefs` in code and tables for historical reasons.
- The staff and operator split inside shared pages is done with role checks in the page. A cleaner split would be two route groups.
- Team names are free text on `profiles.team` and matched by string.
- No multi-tenancy for other agencies. Everything assumes one agency.
- Supabase's default email sender is in use, which is rate limited and unbranded.
- The repo is public. Make it private. The seed file contains staff names.

## First things to do

1. Get access to GitHub, Vercel and Supabase from Harry. Make the repo private.
2. Decide whether you are extending this or rebuilding from it. If rebuilding, the SQL files and `docs/PRODUCT.md` are the most reusable parts.
3. If extending: run 012 to 015 on live, set up Google sign-in, test it, then turn demo mode off.
4. Start the X developer account. It blocks reporting numbers, best posts, reply stats and trending. See `docs/INTEGRATIONS.md`.
5. Rotate the Supabase account password. It was pasted into a chat during the build.

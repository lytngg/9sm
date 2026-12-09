# Product

What the platform is for and the decisions behind it. Everything here came from Harry or his team unless it says otherwise.

## The business

9th Street Media is a marketing studio for gambling and iGaming operators: crypto casinos, sweeps, regulated brands. Clients pay a monthly retainer for organic social run by a social media manager (SMM), with design and video included. Other teams are sold on top: community, talent, paid media, CRM, PR, clipping.

Today the work runs across Slack, Notion, Google Sheets and Agorapulse. The platform is meant to replace that patchwork, give clients one place to see what they are getting, and later be sold to other agencies.

## Why Harry is building it

His reasoning: operators all spend on the same things and only rent players, they never own them. A real software product makes 9SM's offer stronger than another agency's and gives the client something tangible to log into.

It also replaces Agorapulse, which costs 9SM about 4 to 5 thousand a month. He expects to cut that by building the platform himself.

The priority now is strengthening the 9SM offering. After that he wants to take it B2B, possibly in a separate company and outside gambling, for other social teams and companies building social in-house. He wants to market it as the ultimate social media managers' suite, built by one of the most bespoke social agencies. Build with that in mind.

## How 9SM sells and works

This is what the operator side has to reflect.

- Retainer of €6,666 a month, about 80K a year, pitched as a team of five for the cost of one hire: a Head of Social, a gambling-native SMM, a creative resource with unlimited image and video requests, and a project manager.
- Clients can go live within 10 days. Flexible terms, no 12-month lock-ins.
- Community management is a separate plug-in at €2,500 a month. A team of seven covers client channels 24/7 with no gaps.
- Talent is pitched separately and is not part of the retainer. 9SM adds a markup on talent fees, which is why invoice requests are restricted.
- Other plug-ins: paid media, CRM, PR, clipping. 9SM has its own clipping platform with a client dashboard.
- Brand assets are refreshed seasonally as part of the package, for example Halloween logo variants.
- Client types: crypto casinos, sweeps, regulated brands, sportsbooks, prediction markets, raffles, loot boxes, card rips. These are the operator tags in the tool, and talent carries the same tags so the two can be matched.
- Every client gets the same strategy framework, made bespoke per brand.
- Ways of working: a shared calendar with every client that SMMs fill in advance with sports, product roadmap, campaigns and offers. Most posts go out live in the browser. Agorapulse is used for the few that are scheduled. SMMs should reply to clients in under 5 minutes in most cases.
- SMMs are meant to be account managers and creative marketers. Harry's words: 9SM doesn't hire posters.
- No AI for posting or scheduling. No AI-generated graphics for gambling brands. Designers make all external assets.
- Prices are not shown on the 9SM website. Check with Harry before showing the retainer or plug-in prices to operators inside the tool. Talent guide prices are the exception: he wants operators to see those.

## The full vision

The concept covers part of this. The rest is in `docs/BACKLOG.md`.

Staff side
- Does what Agorapulse, Hootsuite and Later do, and makes the SMM's job easier.
- Its own scheduler. Harry insists on this and does not want it dropped.
- Workflows between teams inside the tool, to replace Slack requests and to help train people.
- Social listening for staff only: what other crypto and sweeps casinos are posting and what has taken off in the last hour, as daily inspiration.

Operator side
- A tidy back office showing how 9SM is running their channels: X, Instagram, Facebook, TikTok, YouTube, Discord, Telegram.
- Health scores per channel.
- Attribution of registrations and first deposits to social, directly or indirectly. He wants the value to feel tangible even where part of it is assumed.
- Operators submit offers and anything they want posted through the portal.
- A "your social media manager" card with the person's photo.
- Talent shown so it feels like a hot offer and gets them excited.
- The goal is a very positive experience that makes the client happy.

Additions he approved
- Benchmarks across 9SM's brands.
- A trust score.
- Player insights. Important to him.
- Offer testing.
- The 9SM clipping dashboard folded into the same product.

Streamers and KOLs
- Many 9SM brands buy streamers through 9SM or already have their own.
- Use the Kick API for gambling streamers.
- A talent browser and a live talent view.
- Tracking of hours and streams.
- Contract delivery: hours and streams owed against delivered, with renewals.
- A code generator for streamers.
- Operators can flag streamers they want 9SM to contact.
- He asked that features such as a viewbot check be confirmed as buildable before they are promised.

Talent flow
- The talent team adds people to the roster on the staff side.
- Matching profiles are shown to operators by tag.
- The operator clicks if interested and the request goes back to the talent team.

Design rule
- Clean, and as far from typical AI-looking design as possible, including boxes and layout.

## Users

Staff, about 26 people. Teams: Social, Design, Video, Community, Talent, Operations, Paid Media, plus CRM, PR and Clipping as services.

- Head of Social (Ish) and two team leads (Callum, Pat) run the SMMs.
- Head of Ops (Kathy, Cathrine Simpson) owns onboarding and process. Her ops document is the source for the onboarding steps and the request forms.
- Admin is Harry.

Operators. The client's marketing lead or founder. They want to approve posts, add their offers and dates, see results and see what else they can buy.

## Principles Harry set

- Navigation sits in a left rail on both sides.
- The operator side should make the client excited about what 9SM does. Plugin pages carry real information about the service and the market. They are not forms that send a Slack message.
- Approvals and client requests live inside the calendar. No separate tabs for them.
- An operator with one brand never sees a brand switcher.
- The task tool should behave like a Notion board: grouping, inline add, property cards, a side panel. It does not need to look identical.
- Late and open tasks are flagged per person.
- No AI posting or scheduling. Humans write and post.
- No weekly note from the SMM on channel health. He removed it.

## Decisions from the step-by-step build

Logins and roles
- Staff sign in with Google.
- Every staff member can open every client.
- Invoice requests are visible to Operations, Talent and the requester only.
- The Slack request forms are switched off on day one and replaced by Tasks.

Budgets and giveaways
- One monthly pot per client.
- 9SM staff set the budget.
- The client marks giveaway winners as paid, because the client credits the player.
- Going over budget shows a warning and is allowed.

Reporting
- Replies are counted separately from posts and can be their own promised line.
- One list of content types owned by 9SM, used across all clients.
- Best content is the top posts by numbers, picked automatically.
- No hand-typed numbers. Wait for the platform connection.

SMM numbers and challenges (from the Head of Social)
- The Reports page replaces the mid-month and monthly reports.
- A person's numbers are visible to them, their lead and heads.
- A lead picks the challenge winner and writes why it won.
- Entries are hidden until the deadline.

## Request flows between teams

Defined in `lib/flows.ts`, taken from the ops document.

| Team | Statuses |
| --- | --- |
| Design, Video | New Request, In Design, In Review, Ongoing, Paused, Complete |
| Talent | New Request, Sourcing Talent, Ready for Review, Complete |
| Invoicing | Open, Complete, Cancelled |
| Everything else | Requested, In progress, In review, Delivered |

Priorities: Low, Medium, High, Super Urgent.

## Post approval

Draft, team lead review, client review, approved, posted. The client only ever sees a post from client review onwards. "2 to approve" on a client row means two posts are waiting on that client.

## Onboarding

Around 30 steps in phases, each with an owning team, in `lib/onboarding-steps.ts`. Adding a client creates the checklist. The client sees their own steps and a button to book the intro call.

One thing to handle with care: the ops document names a personal email address used as the Meta admin. It is deliberately not in the code.

## Community reporting

When the Community plugin is active, the plugin page shows a Discord and Telegram report: members, active members, messages, tickets and response time, events run. All sample data today.

## Design

Dark interface. Purple marks 9SM's move, pink marks the client's move, green means done. Cal Sans for headings, Inter for text. Talent platform badges are text labels with generic icons because no official logo files were supplied.

## Things Harry has not decided

See the open questions in `docs/BACKLOG.md`.

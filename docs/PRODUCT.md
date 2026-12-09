# Product

What the platform is for and the decisions behind it. Everything here came from Harry or his team unless it says otherwise.

## The business

9th Street Media is a marketing studio for gambling and iGaming operators: crypto casinos, sweeps, regulated brands. Clients pay a monthly retainer for organic social run by a social media manager (SMM), with design and video included. Other teams are sold on top: community, talent, paid media, CRM, PR, clipping.

Today the work runs across Slack, Notion, Google Sheets and Agorapulse. The platform is meant to replace that patchwork, give clients one place to see what they are getting, and later be sold to other agencies.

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

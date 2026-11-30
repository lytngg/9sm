import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { today } from "@/lib/workspace";
import { isClosed } from "@/lib/flows";

type Post = { id: string; client_id: string; body: string; publish_date: string; content_type: string | null };
type Metric = { post_id: string; views: number; likes: number; replies: number; reposts: number; source: string };
const short = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)}m` : n >= 1e4 ? `${Math.round(n / 1e3)}k` : Math.round(n).toLocaleString("en"));
const iso = (d: Date) => d.toISOString().slice(0, 10);
const day = (v: string) => new Date(v + "T00:00:00Z").toLocaleString("en", { day: "numeric", month: "short", timeZone: "UTC" });

// A social media manager's own numbers across the clients they run. Private to
// them, their team's leads and admins.
export default async function MyNumbers({ searchParams }: { searchParams: Promise<{ who?: string; p?: string }> }) {
  const me = await requireStaff();
  const q = await searchParams;
  const supabase = await createClient();
  const { data: staff } = await supabase.from("profiles").select("*").eq("role", "staff").not("full_name", "is", null).order("full_name");
  // Admins see anyone. Leads see their own team. Everyone else sees only themselves.
  const allowed = (staff ?? []).filter((s) => s.id === me.id || me.is_admin || (me.is_lead && s.team && s.team === me.team));
  const who = allowed.find((s) => s.id === q.who) ?? allowed.find((s) => s.id === me.id) ?? null;
  const whoId = who?.id ?? me.id;

  const now = today();
  const monthStart = `${now.slice(0, 7)}-01`;
  const lastEnd = iso(new Date(Date.parse(monthStart) - 86400000));
  const mid = `${now.slice(0, 7)}-15`;
  const PERIODS: Record<string, [string, string, string]> = {
    month: ["This month so far", monthStart, now],
    mid: ["Mid-month, 1st to 15th", monthStart, mid < now ? mid : now],
    last: ["Last month", `${lastEnd.slice(0, 7)}-01`, lastEnd],
  };
  const pk = PERIODS[q.p ?? ""] ? (q.p as string) : "month";
  const [label, from, to] = PERIODS[pk];
  const span = Math.round((Date.parse(to) - Date.parse(from)) / 86400000) + 1;
  const prevTo = iso(new Date(Date.parse(from) - 86400000));
  const prevFrom = iso(new Date(Date.parse(from) - span * 86400000));

  const { data: clientRows } = await supabase.from("clients").select("id, name").eq("smm_id", whoId).order("name");
  const clients = clientRows ?? [];
  const ids = clients.map((c) => c.id as string);
  const none = { data: [] as never[] };
  const [{ data: postRows }, { data: prevRows }, { data: replyRows }, { data: scope }, { data: waiting }, { data: tasks }] = ids.length
    ? await Promise.all([
        supabase.from("posts").select("id, client_id, body, publish_date, content_type").in("client_id", ids).eq("status", "Posted").gte("publish_date", from).lte("publish_date", to),
        supabase.from("posts").select("id, client_id").in("client_id", ids).eq("status", "Posted").gte("publish_date", prevFrom).lte("publish_date", prevTo),
        supabase.from("reply_stats").select("client_id, replies_sent, views").in("client_id", ids).gte("day", from).lte("day", to),
        supabase.from("scope_items").select("client_id, label, monthly_target, counts").in("client_id", ids),
        supabase.from("posts").select("client_id").in("client_id", ids).eq("status", "Client review"),
        supabase.from("briefs").select("team, status, due").eq("assignee", whoId),
      ])
    : [none, none, none, none, none, await supabase.from("briefs").select("team, status, due").eq("assignee", whoId)];
  const posts = (postRows ?? []) as Post[];
  const prevPosts = (prevRows ?? []) as { id: string; client_id: string }[];
  const { data: metricRows } = posts.length || prevPosts.length
    ? await supabase.from("post_metrics").select("post_id, views, likes, replies, reposts, source").in("post_id", [...posts, ...prevPosts].map((p) => p.id))
    : { data: [] };
  const metrics = (metricRows ?? []) as Metric[];
  const viewsOf = (list: { id: string }[]) => metrics.filter((m) => list.some((p) => p.id === m.post_id)).reduce((a, m) => a + Number(m.views), 0);
  const engOf = (list: { id: string }[]) => metrics.filter((m) => list.some((p) => p.id === m.post_id)).reduce((a, m) => a + m.likes + m.replies + m.reposts, 0);
  const connected = metrics.some((m) => posts.some((p) => p.id === m.post_id));
  const sample = metrics.some((m) => m.source === "demo");
  const openTasks = (tasks ?? []).filter((t) => !isClosed(t.team, t.status));
  const lateTasks = openTasks.filter((t) => t.due && t.due < now).length;
  const change = (a: number, b: number) => (b > 0 ? ((a - b) / b) * 100 : null);
  const repliesAll = (replyRows ?? []).reduce((a, r) => a + Number(r.replies_sent), 0);
  // A month's promise, scaled to the part of the month being looked at.
  const share = pk === "last" ? 1 : span / new Date(Date.UTC(Number(now.slice(0, 4)), Number(now.slice(5, 7)), 0)).getUTCDate();

  const rows = clients.map((c) => {
    const mine = posts.filter((p) => p.client_id === c.id);
    const before = prevPosts.filter((p) => p.client_id === c.id);
    const target = (scope ?? []).find((s) => s.client_id === c.id && s.counts === "posts")?.monthly_target as number | undefined;
    const replyTarget = (scope ?? []).find((s) => s.client_id === c.id && s.counts === "replies")?.monthly_target as number | undefined;
    const replies = (replyRows ?? []).filter((r) => r.client_id === c.id);
    return {
      id: c.id as string,
      name: c.name as string,
      posts: mine.length,
      target: target ? Math.round(target * share) : null,
      replies: replies.length ? replies.reduce((a, r) => a + Number(r.replies_sent), 0) : null,
      replyTarget: replyTarget ? Math.round(replyTarget * share) : null,
      views: viewsOf(mine),
      move: change(viewsOf(mine), viewsOf(before)),
      waiting: (waiting ?? []).filter((w) => w.client_id === c.id).length,
    };
  });
  const best = posts
    .map((p) => ({ p, views: viewsOf([p]) }))
    .filter((r) => r.views > 0)
    .sort((a, b) => b.views - a.views)
    .slice(0, 3);
  const types = [...new Set(posts.map((p) => p.content_type ?? "Not tagged"))]
    .map((name) => {
      const mine = posts.filter((p) => (p.content_type ?? "Not tagged") === name);
      return { name, count: mine.length, per: mine.length ? viewsOf(mine) / mine.length : 0 };
    })
    .sort((a, b) => b.per - a.per || b.count - a.count);
  const bestPer = Math.max(1, ...types.map((t) => t.per));
  const clientName = new Map(clients.map((c) => [c.id as string, c.name as string]));
  const href = (o: { who?: string; p?: string }) => {
    const sp = new URLSearchParams();
    const w = o.who ?? (whoId !== me.id ? whoId : "");
    if (w && w !== me.id) sp.set("who", w);
    const pp = o.p ?? pk;
    if (pp !== "month") sp.set("p", pp);
    const s = sp.toString();
    return s ? `/me?${s}` : "/me";
  };

  return (
    <>
      <h1>{whoId === me.id ? "My numbers" : `${who?.full_name}'s numbers`}</h1>
      <p className="sub">
        {label}, {day(from)} to {day(to)}, across {clients.length} {clients.length === 1 ? "client" : "clients"}. Compared with the {span} days before.
      </p>
      <div className="nbar">
        <div className="filters" style={{ margin: 0 }}>
          {Object.entries(PERIODS).map(([k, v]) => (
            <Link key={k} className={pk === k ? "filter on" : "filter"} href={href({ p: k })}>
              {v[0]}
            </Link>
          ))}
        </div>
        {allowed.length > 1 ? (
          <form className="row" action="/me" style={{ gap: 8 }}>
            {pk !== "month" ? <input type="hidden" name="p" value={pk} /> : null}
            <select name="who" defaultValue={whoId} aria-label="Whose numbers">
              {allowed.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.id === me.id ? "Me" : s.full_name}
                </option>
              ))}
            </select>
            <button className="btn ghost sm">Show</button>
          </form>
        ) : null}
      </div>

      {clients.length === 0 ? (
        <p className="empty">
          {whoId === me.id ? "You are not set as the social media manager on any client yet. That is done on each client's Overview page." : "They are not the social media manager on any client yet."}
        </p>
      ) : (
        <>
          <div className="tiles">
            <div className="tile">
              <span>Posts published</span>
              <b>{posts.length}</b>
              <em style={{ color: change(posts.length, prevPosts.length) === null ? "var(--mute)" : posts.length >= prevPosts.length ? "var(--good)" : "var(--bad)" }}>
                {change(posts.length, prevPosts.length) === null ? "Nothing to compare with" : `${posts.length >= prevPosts.length ? "+" : ""}${change(posts.length, prevPosts.length)!.toFixed(0)}% on the period before`}
              </em>
            </div>
            <div className="tile">
              <span>Views</span>
              {connected ? <b>{short(viewsOf(posts))}</b> : <b className="mute" style={{ fontSize: 18 }}>Not connected yet</b>}
              <em className="mute">{connected && change(viewsOf(posts), viewsOf(prevPosts)) !== null ? `${viewsOf(posts) >= viewsOf(prevPosts) ? "+" : ""}${change(viewsOf(posts), viewsOf(prevPosts))!.toFixed(0)}% on the period before` : "Across all your clients"}</em>
            </div>
            <div className="tile">
              <span>Likes, replies and reposts</span>
              {connected ? <b>{short(engOf(posts))}</b> : <b className="mute" style={{ fontSize: 18 }}>Not connected yet</b>}
              <em className="mute">On your posts</em>
            </div>
            <div className="tile">
              <span>Replies sent</span>
              {(replyRows ?? []).length ? <b>{short(repliesAll)}</b> : <b className="mute" style={{ fontSize: 18 }}>Not connected yet</b>}
              <em className="mute">From your clients&apos; accounts</em>
            </div>
            <Link className="tile" href={`/briefs?who=${whoId}`} style={{ textDecoration: "none", color: "inherit" }}>
              <span>Open tasks</span>
              <b>{openTasks.length}</b>
              <em style={{ color: lateTasks ? "var(--bad)" : "var(--mute)" }}>{lateTasks ? `${lateTasks} late` : "None late"}</em>
            </Link>
          </div>
          {sample ? <p className="mute small" style={{ marginTop: 10 }}>These are sample numbers for the demo.</p> : null}

          <section className="plug-sec">
            <h3>By client</h3>
            <div className="tw" style={{ marginTop: 10 }}>
              <table>
                <thead>
                  <tr>
                    <th>Client</th>
                    <th>Posts</th>
                    <th>Replies</th>
                    <th>Views</th>
                    <th>Against the period before</th>
                    <th>Waiting on the client</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.id}>
                      <td>
                        <Link href={`/c/${r.id}`}>{r.name}</Link>
                      </td>
                      <td>
                        {r.posts}
                        {r.target !== null ? (
                          <span style={{ color: r.posts >= r.target ? "var(--good)" : "var(--warn)" }}> of {r.target} promised so far</span>
                        ) : null}
                      </td>
                      <td>
                        {r.replies === null ? <span className="mute">Not connected</span> : short(r.replies)}
                        {r.replies !== null && r.replyTarget !== null ? (
                          <span style={{ color: r.replies >= r.replyTarget ? "var(--good)" : "var(--warn)" }}> of {r.replyTarget}</span>
                        ) : null}
                      </td>
                      <td>{r.views ? short(r.views) : <span className="mute">Not connected</span>}</td>
                      <td style={{ color: r.move === null ? "var(--mute)" : r.move >= 0 ? "var(--good)" : "var(--bad)" }}>
                        {r.move === null ? "" : `${r.move >= 0 ? "+" : ""}${r.move.toFixed(0)}%`}
                      </td>
                      <td>{r.waiting ? <span className="pill pink">{r.waiting} to approve</span> : <span className="mute">None</span>}</td>
                      <td>
                        <Link href={`/c/${r.id}/reports?from=${from}&to=${to}`}>Full report</Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="plug-sec">
            <div className="grid">
              <div className="card">
                <h2>Your best posts</h2>
                {best.map((r) => (
                  <div key={r.p.id} className="post">
                    <div className="row" style={{ justifyContent: "space-between" }}>
                      <span className="mute small">
                        {clientName.get(r.p.client_id)}, {day(r.p.publish_date)}
                      </span>
                      <b>{short(r.views)} views</b>
                    </div>
                    <p className="post-body">{r.p.body}</p>
                    {r.p.content_type ? <span className="chip">{r.p.content_type}</span> : null}
                  </div>
                ))}
                {best.length === 0 ? <p className="empty">Your top posts show here once the platforms are connected.</p> : null}
              </div>
              <div className="card">
                <h2>What is working for you</h2>
                {types.map((t) => (
                  <div key={t.name} style={{ padding: "9px 0", borderTop: "1px solid var(--line-soft)" }}>
                    <div className="row" style={{ justifyContent: "space-between" }}>
                      <span>{t.name === "Not tagged" ? <span className="mute">Not tagged</span> : t.name}</span>
                      <span className="mute small">
                        {t.count} {t.count === 1 ? "post" : "posts"}
                        {connected ? `, ${short(t.per)} views each` : ""}
                      </span>
                    </div>
                    {connected ? (
                      <div className="track" style={{ margin: "6px 0 0" }}>
                        <i className="met" style={{ width: `${(t.per / bestPer) * 100}%` }} />
                      </div>
                    ) : null}
                  </div>
                ))}
                {types.length === 0 ? <p className="empty">Nothing published in this period.</p> : null}
                {types.some((t) => t.name === "Not tagged") ? <p className="mute small" style={{ marginTop: 10 }}>Tag your posts with a content type and this gets more useful.</p> : null}
              </div>
            </div>
          </section>
        </>
      )}
    </>
  );
}

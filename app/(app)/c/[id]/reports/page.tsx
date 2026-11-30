import Link from "next/link";
import { CHANNELS, loadWorkspace, today } from "@/lib/workspace";
import { PrintButton } from "@/components/print-button";

type Post = { id: string; body: string; publish_date: string; channels: string[]; content_type: string | null; is_offer: boolean; live_url: string | null };
type Metric = { post_id: string; channel: string; views: number; likes: number; replies: number; reposts: number; link_clicks: number; source: string };
const short = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)}m` : n >= 1e4 ? `${Math.round(n / 1e3)}k` : Math.round(n).toLocaleString("en"));
const day = (iso: string) => new Date(iso + "T00:00:00Z").toLocaleString("en", { day: "numeric", month: "short", timeZone: "UTC" });
const iso = (d: Date) => d.toISOString().slice(0, 10);
const valid = (v?: string) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : undefined);

export default async function Reports({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ from?: string; to?: string; ch?: string }>;
}) {
  const { id } = await params;
  const q = await searchParams;
  const { supabase, client } = await loadWorkspace(id);
  const now = today();
  // Default: this month so far. Any range can be picked.
  const from = valid(q.from) ?? `${now.slice(0, 7)}-01`;
  const to = valid(q.to) && (valid(q.to) as string) >= from ? (valid(q.to) as string) : now;
  const span = Math.round((Date.parse(to) - Date.parse(from)) / 86400000) + 1;
  const prevTo = iso(new Date(Date.parse(from) - 86400000));
  const prevFrom = iso(new Date(Date.parse(from) - span * 86400000));
  const channel = CHANNELS.includes(q.ch ?? "") ? (q.ch as string) : undefined;

  const [{ data: postRows }, { data: prevRows }, { data: replyRows }, { data: prevReplyRows }] = await Promise.all([
    supabase.from("posts").select("id, body, publish_date, channels, content_type, is_offer, live_url").eq("client_id", id).eq("status", "Posted").gte("publish_date", from).lte("publish_date", to).order("publish_date", { ascending: false }),
    supabase.from("posts").select("id, channels").eq("client_id", id).eq("status", "Posted").gte("publish_date", prevFrom).lte("publish_date", prevTo),
    supabase.from("reply_stats").select("channel, replies_sent, views, likes, source").eq("client_id", id).gte("day", from).lte("day", to),
    supabase.from("reply_stats").select("channel, replies_sent, views").eq("client_id", id).gte("day", prevFrom).lte("day", prevTo),
  ]);
  const inChannel = <T extends { channels: string[] }>(rows: T[]) => (channel ? rows.filter((p) => p.channels.includes(channel)) : rows);
  const posts = inChannel((postRows ?? []) as Post[]);
  const prevPosts = inChannel((prevRows ?? []) as { id: string; channels: string[] }[]);
  const ids = [...posts.map((p) => p.id), ...prevPosts.map((p) => p.id)];
  const { data: metricRows } = ids.length ? await supabase.from("post_metrics").select("*").in("post_id", ids) : { data: [] };
  const metrics = ((metricRows ?? []) as Metric[]).filter((m) => !channel || m.channel === channel);
  const of = (postId: string) => metrics.filter((m) => m.post_id === postId);
  const sum = (rows: Metric[], k: "views" | "likes" | "replies" | "reposts" | "link_clicks") => rows.reduce((a, m) => a + Number(m[k]), 0);
  const cur = metrics.filter((m) => posts.some((p) => p.id === m.post_id));
  const old = metrics.filter((m) => prevPosts.some((p) => p.id === m.post_id));
  const connected = cur.length > 0;
  const sample = metrics.some((m) => m.source === "demo") || (replyRows ?? []).some((r) => r.source === "demo");
  const replies = (replyRows ?? []).filter((r) => !channel || r.channel === channel);
  const prevReplies = (prevReplyRows ?? []).filter((r) => !channel || r.channel === channel);
  const repliesSent = replies.reduce((a, r) => a + Number(r.replies_sent), 0);
  const replyViews = replies.reduce((a, r) => a + Number(r.views), 0);
  const prevRepliesSent = prevReplies.reduce((a, r) => a + Number(r.replies_sent), 0);
  const prevReplyViews = prevReplies.reduce((a, r) => a + Number(r.views), 0);
  const engaged = (rows: Metric[]) => sum(rows, "likes") + sum(rows, "replies") + sum(rows, "reposts");
  const change = (a: number, b: number) => (b > 0 ? ((a - b) / b) * 100 : null);

  const tiles: { label: string; value: string; move: number | null; wait?: boolean }[] = [
    { label: "Posts published", value: String(posts.length), move: change(posts.length, prevPosts.length) },
    { label: "Views", value: connected ? short(sum(cur, "views")) : "", move: connected ? change(sum(cur, "views"), sum(old, "views")) : null, wait: !connected },
    { label: "Likes, replies and reposts", value: connected ? short(engaged(cur)) : "", move: connected ? change(engaged(cur), engaged(old)) : null, wait: !connected },
    { label: "Link clicks", value: connected ? short(sum(cur, "link_clicks")) : "", move: connected ? change(sum(cur, "link_clicks"), sum(old, "link_clicks")) : null, wait: !connected },
    { label: "Replies we sent", value: replies.length ? short(repliesSent) : "", move: replies.length ? change(repliesSent, prevRepliesSent) : null, wait: !replies.length },
    { label: "Views on our replies", value: replies.length ? short(replyViews) : "", move: replies.length ? change(replyViews, prevReplyViews) : null, wait: !replies.length },
  ];

  // The best posts, by views. Fills itself in once numbers arrive.
  const ranked = posts
    .map((p) => ({ p, views: sum(of(p.id), "views"), eng: engaged(of(p.id)), clicks: sum(of(p.id), "link_clicks") }))
    .filter((r) => r.views > 0)
    .sort((a, b) => b.views - a.views);
  const top = ranked.slice(0, 6);

  // What kind of content is working.
  const typeNames = [...new Set(posts.map((p) => p.content_type ?? "Not tagged"))];
  const byType = typeNames
    .map((name) => {
      const mine = posts.filter((p) => (p.content_type ?? "Not tagged") === name);
      const rows = cur.filter((m) => mine.some((p) => p.id === m.post_id));
      return { name, count: mine.length, views: sum(rows, "views"), per: mine.length ? sum(rows, "views") / mine.length : 0, eng: engaged(rows) };
    })
    .sort((a, b) => b.per - a.per || b.count - a.count);
  const bestPer = Math.max(1, ...byType.map((t) => t.per));
  const offers = posts.filter((p) => p.is_offer).length;

  const link = (o: { from?: string; to?: string; ch?: string | null }) => {
    const p = new URLSearchParams({ from: o.from ?? from, to: o.to ?? to });
    const c = o.ch === null ? undefined : (o.ch ?? channel);
    if (c) p.set("ch", c);
    return `/c/${id}/reports?${p}`;
  };
  const monthStart = `${now.slice(0, 7)}-01`;
  const lastMonthEnd = iso(new Date(Date.parse(monthStart) - 86400000));
  const presets: [string, string, string][] = [
    ["This month", monthStart, now],
    ["Mid-month", monthStart, `${now.slice(0, 7)}-15` < now ? `${now.slice(0, 7)}-15` : now],
    ["Last month", `${lastMonthEnd.slice(0, 7)}-01`, lastMonthEnd],
    ["Last 7 days", iso(new Date(Date.parse(now) - 6 * 86400000)), now],
    ["Last 90 days", iso(new Date(Date.parse(now) - 89 * 86400000)), now],
  ];

  return (
    <div className="report">
      <div className="plug-head">
        <div>
          <h2>Report</h2>
          <p className="mute" style={{ margin: "6px 0 0" }}>
            {client.name}, {day(from)} to {day(to)}
            {channel ? `, ${channel} only` : ""}. Compared with the {span} days before.
          </p>
        </div>
        <PrintButton label="Download as PDF" />
      </div>

      <div className="nbar noprint" style={{ marginTop: 14 }}>
        <div className="filters" style={{ margin: 0 }}>
          {presets.map(([label, f, t]) => (
            <Link key={label} className={from === f && to === t ? "filter on" : "filter"} href={link({ from: f, to: t })}>
              {label}
            </Link>
          ))}
        </div>
        <form className="row" action={`/c/${id}/reports`} style={{ gap: 8 }}>
          {channel ? <input type="hidden" name="ch" value={channel} /> : null}
          <input type="date" name="from" defaultValue={from} aria-label="From" />
          <input type="date" name="to" defaultValue={to} aria-label="To" />
          <button className="btn ghost sm">Show</button>
        </form>
      </div>
      <div className="filters noprint" style={{ margin: "0 0 6px" }}>
        <Link className={!channel ? "filter on" : "filter"} href={link({ ch: null })}>
          Every channel
        </Link>
        {CHANNELS.map((c) => (
          <Link key={c} className={channel === c ? "filter on" : "filter"} href={link({ ch: c })}>
            {c}
          </Link>
        ))}
      </div>

      <div className="tiles">
        {tiles.map((t) => (
          <div key={t.label} className="tile">
            <span>{t.label}</span>
            {t.wait ? (
              <>
                <b className="mute" style={{ fontSize: 18 }}>Not connected yet</b>
                <em className="mute">Fills in once the platform is connected</em>
              </>
            ) : (
              <>
                <b>{t.value}</b>
                <em style={{ color: t.move === null ? "var(--mute)" : t.move >= 0 ? "var(--good)" : "var(--bad)" }}>
                  {t.move === null ? "Nothing to compare with" : `${t.move >= 0 ? "+" : ""}${t.move.toFixed(0)}% on the period before`}
                </em>
              </>
            )}
          </div>
        ))}
      </div>
      {sample ? <p className="mute small" style={{ marginTop: 10 }}>These are sample numbers for the demo. Real ones replace them when the platforms are connected.</p> : null}

      <section className="plug-sec">
        <h3>Best posts</h3>
        {top.length ? (
          <div className="approve-grid">
            {top.map((r, i) => (
              <div key={r.p.id} className="approve" style={{ borderTopColor: "var(--good)" }}>
                <div className="row" style={{ justifyContent: "space-between" }}>
                  <span className="mute small">
                    {i + 1}. {day(r.p.publish_date)}, {r.p.channels.join(", ")}
                  </span>
                  {r.p.content_type ? <span className="chip">{r.p.content_type}</span> : null}
                </div>
                <p className="post-body">{r.p.body}</p>
                <div className="row" style={{ gap: 18 }}>
                  <span>
                    <b>{short(r.views)}</b> <span className="mute small">views</span>
                  </span>
                  <span>
                    <b>{short(r.eng)}</b> <span className="mute small">engaged</span>
                  </span>
                  {r.clicks ? (
                    <span>
                      <b>{short(r.clicks)}</b> <span className="mute small">clicks</span>
                    </span>
                  ) : null}
                </div>
                {r.p.live_url ? (
                  <a className="small noprint" href={r.p.live_url} target="_blank" rel="noreferrer">
                    Open the post
                  </a>
                ) : null}
              </div>
            ))}
          </div>
        ) : (
          <p className="empty">The highest performing posts appear here by themselves once the platforms are connected and numbers start arriving.</p>
        )}
      </section>

      <section className="plug-sec">
        <h3>What kind of content</h3>
        {posts.length ? (
          <div className="tw" style={{ marginTop: 10 }}>
            <table>
              <thead>
                <tr>
                  <th>Content type</th>
                  <th>Posts</th>
                  {connected ? <th>Views per post</th> : null}
                  {connected ? <th style={{ width: "32%" }} /> : null}
                  {connected ? <th>Engaged</th> : null}
                </tr>
              </thead>
              <tbody>
                {byType.map((t) => (
                  <tr key={t.name}>
                    <td>{t.name === "Not tagged" ? <span className="mute">Not tagged</span> : t.name}</td>
                    <td>{t.count}</td>
                    {connected ? <td>{short(t.per)}</td> : null}
                    {connected ? (
                      <td>
                        <div className="track" style={{ margin: 0 }}>
                          <i className="met" style={{ width: `${(t.per / bestPer) * 100}%` }} />
                        </div>
                      </td>
                    ) : null}
                    {connected ? <td>{short(t.eng)}</td> : null}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="empty">Nothing was published in this period.</p>
        )}
        {posts.length ? (
          <p className="mute small" style={{ marginTop: 10 }}>
            {offers} of {posts.length} posts were offers.
          </p>
        ) : null}
      </section>
    </div>
  );
}

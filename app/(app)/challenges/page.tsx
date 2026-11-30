import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { signedUrls } from "@/lib/files";
import { Avatar } from "@/components/avatar";
import { When } from "@/components/when";
import { deleteChallenge, enter, pickWinner, setChallenge } from "./actions";

type Challenge = { id: string; title: string; prompt: string; image_path: string | null; closes_at: string; winner_entry: string | null; feedback: string | null; created_by: string | null };
type Entry = { id: string; challenge_id: string; author: string; body: string };

export default async function Challenges({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const me = await requireStaff();
  const { error } = await searchParams;
  const supabase = await createClient();
  const canRun = Boolean(me.is_admin || me.is_lead);
  const [{ data: rows }, { data: entryRows }, { data: staff }] = await Promise.all([
    supabase.from("challenges").select("*").order("closes_at", { ascending: false }).limit(40),
    // The database only returns other people's entries once a challenge has closed.
    supabase.from("challenge_entries").select("id, challenge_id, author, body").order("created_at").limit(2000),
    supabase.from("profiles").select("id, full_name, photo_url").eq("role", "staff").not("full_name", "is", null),
  ]);
  const all = (rows ?? []) as Challenge[];
  const entries = (entryRows ?? []) as Entry[];
  const person = new Map((staff ?? []).map((s) => [s.id as string, { name: String(s.full_name), photo: s.photo_url as string | null }]));
  const nameOf = (id: string) => person.get(id)?.name ?? "Someone";
  // The page is rendered per request, so reading the clock here is fine.
  const nowIso = new Date().toISOString();
  const open = all.filter((c) => c.closes_at > nowIso);
  const closed = all.filter((c) => c.closes_at <= nowIso);
  const files = await signedUrls(supabase, all.map((c) => c.image_path));
  const counts = new Map<string, number>();
  await Promise.all(
    open.map(async (c) => {
      const { data } = await supabase.rpc("challenge_entry_count", { p_challenge: c.id });
      counts.set(c.id, Number(data ?? 0));
    }),
  );
  // Wins and entries per person, from finished challenges.
  const board = new Map<string, { wins: number; entered: number }>();
  closed.forEach((c) => {
    entries.filter((e) => e.challenge_id === c.id).forEach((e) => {
      const b = board.get(e.author) ?? { wins: 0, entered: 0 };
      b.entered += 1;
      if (c.winner_entry === e.id) b.wins += 1;
      board.set(e.author, b);
    });
  });
  const ranking = [...board.entries()].sort((a, b) => b[1].wins - a[1].wins || b[1].entered - a[1].entered).slice(0, 10);

  return (
    <>
      <h1>Challenges</h1>
      <p className="sub">One prompt, one deadline, best entry wins. Nobody sees anyone else&apos;s entry until time is up.</p>
      {error ? <div className="msg">{error}</div> : null}

      {open.map((c) => {
        const mine = entries.find((e) => e.challenge_id === c.id && e.author === me.id);
        const n = counts.get(c.id) ?? 0;
        return (
          <div key={c.id} className="challenge">
            <div className="row" style={{ justifyContent: "space-between" }}>
              <span className="pill pink">Open</span>
              <span className="mute small">
                <When iso={c.closes_at} />
              </span>
            </div>
            <h2 style={{ margin: "10px 0 6px" }}>{c.title}</h2>
            <p className="post-body" style={{ whiteSpace: "pre-line", fontSize: 16 }}>{c.prompt}</p>
            {c.image_path && files[c.image_path] ? (
              // A short-lived link to a private file, so the image optimiser is not used.
              // eslint-disable-next-line @next/next/no-img-element
              <img className="creative" src={files[c.image_path]} alt="The image for this challenge" style={{ maxWidth: 420 }} />
            ) : null}
            <form className="f" action={enter.bind(null, c.id)} style={{ marginTop: 14 }}>
              <label>
                {mine ? "Your entry. You can change it until the deadline." : "Your entry"}
                <textarea name="body" rows={3} defaultValue={mine?.body ?? ""} required />
              </label>
              <div className="row" style={{ justifyContent: "space-between" }}>
                <button className="btn">{mine ? "Update my entry" : "Submit"}</button>
                <span className="mute small">
                  {n} {n === 1 ? "person is" : "people are"} in so far
                </span>
              </div>
            </form>
            {canRun ? (
              <form action={deleteChallenge.bind(null, c.id)} style={{ marginTop: 10 }}>
                <button className="btn ghost sm">Remove this challenge</button>
              </form>
            ) : null}
          </div>
        );
      })}
      {open.length === 0 ? <p className="empty">No challenge is open right now.</p> : null}

      <div className="grid" style={{ marginTop: 36 }}>
        <div>
          <h3 style={{ font: "19px/1.2 var(--display)", margin: "0 0 10px" }}>Results</h3>
          {closed.map((c) => {
            const list = entries.filter((e) => e.challenge_id === c.id);
            const winner = list.find((e) => e.id === c.winner_entry);
            return (
              <details key={c.id} className="bitem" open={!c.winner_entry && canRun}>
                <summary style={{ gridTemplateColumns: "minmax(0,3fr) minmax(0,2fr) 110px" }}>
                  <b>{c.title}</b>
                  <span className="mute small">{winner ? `Won by ${nameOf(winner.author)}` : `${list.length} entries`}</span>
                  <span className={winner ? "pill good" : "pill purple"}>{winner ? "Result in" : "To be judged"}</span>
                </summary>
                <div className="bitem-body" style={{ paddingLeft: 4 }}>
                  <p className="mute" style={{ whiteSpace: "pre-line", marginTop: 0 }}>{c.prompt}</p>
                  {c.feedback ? (
                    <div className="rules">
                      <b>Why it won</b>
                      <p>{c.feedback}</p>
                    </div>
                  ) : null}
                  {list.map((e) => (
                    <div key={e.id} className={e.id === c.winner_entry ? "entry won" : "entry"}>
                      <div className="row" style={{ gap: 8 }}>
                        <Avatar name={nameOf(e.author)} photoUrl={person.get(e.author)?.photo ?? null} size={24} />
                        <b>{nameOf(e.author)}</b>
                        {e.id === c.winner_entry ? <span className="pill good">Winner</span> : null}
                      </div>
                      <p className="post-body" style={{ whiteSpace: "pre-line", margin: "6px 0" }}>{e.body}</p>
                      {canRun && !c.winner_entry ? (
                        <form className="row" action={pickWinner.bind(null, c.id, e.id)}>
                          <input type="text" name="feedback" placeholder="Why this one wins, for everyone to read" style={{ flex: 1, minWidth: 180 }} />
                          <button className="btn sm">Pick as winner</button>
                        </form>
                      ) : null}
                    </div>
                  ))}
                  {list.length === 0 ? <p className="empty">Nobody entered this one.</p> : null}
                </div>
              </details>
            );
          })}
          {closed.length === 0 ? <p className="empty">No finished challenges yet.</p> : null}
        </div>

        <div>
          {ranking.length ? (
            <div className="card" style={{ marginBottom: 28 }}>
              <h2>Leaderboard</h2>
              {ranking.map(([id, b], i) => (
                <div key={id} className="offer" style={{ padding: "9px 0" }}>
                  <span className="row" style={{ gap: 10 }}>
                    <span className="mute" style={{ width: 16 }}>{i + 1}</span>
                    <Avatar name={nameOf(id)} photoUrl={person.get(id)?.photo ?? null} size={26} />
                    {nameOf(id)}
                  </span>
                  <span className="mute small">
                    <b style={{ color: "var(--text)" }}>{b.wins}</b> {b.wins === 1 ? "win" : "wins"}, {b.entered} entered
                  </span>
                </div>
              ))}
            </div>
          ) : null}
          {canRun ? (
            <div className="card">
              <form className="f" action={setChallenge}>
                <h2>Set a challenge</h2>
                <label>
                  Name
                  <input type="text" name="title" placeholder="Best caption wins" required />
                </label>
                <label>
                  The prompt
                  <textarea name="prompt" rows={4} placeholder="This topic is going viral. Write the caption you would post for a crypto casino." required />
                </label>
                <label>
                  Image, if there is one
                  <input type="file" name="image" accept="image/jpeg,image/png,image/webp,image/gif" />
                </label>
                <label>
                  Open for
                  <select name="hours" defaultValue="48">
                    <option value="24">24 hours</option>
                    <option value="48">2 days</option>
                    <option value="72">3 days</option>
                    <option value="120">5 days</option>
                    <option value="168">7 days</option>
                  </select>
                </label>
                <div>
                  <button className="btn">Open the challenge</button>
                </div>
              </form>
              <p className="mute small">The social and community teams are told in their Inbox. You cannot see entries until it closes either.</p>
            </div>
          ) : null}
        </div>
      </div>
    </>
  );
}

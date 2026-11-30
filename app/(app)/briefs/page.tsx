import Link from "next/link";
import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { TASK_TEAMS, teamName, today } from "@/lib/workspace";
import { BUCKETS, bucketOf, FLOWS, flowFor, isClosed, PRIORITIES, toneOf } from "@/lib/flows";
import { FlowFields } from "@/components/flow-fields";
import { TaskBoard, type BoardGroup, type BoardTask } from "@/components/task-board";
import { TaskDetail } from "@/components/task-detail";
import { addField, createBrief, quickAdd, removeField, setTaskProp } from "./actions";

type Task = {
  id: string; client_id: string | null; team: string; title: string; format: string | null; due: string | null; urgent: boolean; priority: string;
  status: string; assignee: string | null; requested_by: string | null; updated_at: string; fields: Record<string, string> | null;
};
type Field = { id: string; name: string; kind: string; options: string[] };
type Template = { id: string; name: string; team: string; format: string | null; details: string | null; items: string[] };
const day = (iso: string) => new Date(iso + "T00:00:00Z").toLocaleString("en", { day: "numeric", month: "short", timeZone: "UTC" });
const PILLS: Record<string, string> = { grey: "pill", purple: "pill purple", pink: "pill pink", good: "pill good" };
const pill = (team: string, status: string) => PILLS[toneOf(team, status)] ?? "pill";

export default async function Tasks({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; open?: string; g?: string; new?: string; v?: string; team?: string; who?: string; m?: string; client?: string; title?: string; details?: string; due?: string; template?: string }>;
}) {
  const me = await requireStaff();
  const q = await searchParams;
  // Teams that work a queue land on their own queue. Everyone else sees the lot.
  const QUEUE: Record<string, string> = { Design: "design", Video: "video", Talent: "talent", Community: "community" };
  if (Object.keys(q).length === 0 && me.team && QUEUE[me.team]) redirect(`/briefs?team=${QUEUE[me.team]}`);
  const supabase = await createClient();
  const [{ data: taskRows }, { data: clients }, { data: staff }, { data: itemRows }, { data: fieldRows }, { data: templateRows }] = await Promise.all([
    supabase.from("briefs").select("id, client_id, team, title, format, due, urgent, priority, status, assignee, requested_by, updated_at, fields").order("urgent", { ascending: false }).order("due", { nullsFirst: false }).limit(1000),
    supabase.from("clients").select("id, name").order("name"),
    supabase.from("profiles").select("id, full_name").eq("role", "staff").not("full_name", "is", null).order("full_name"),
    supabase.from("brief_items").select("brief_id, done").limit(10000),
    supabase.from("task_fields").select("id, name, kind, options").order("position").order("name"),
    supabase.from("task_templates").select("id, name, team, format, details, items").order("name"),
  ]);
  const now = today();
  const base = new Date(now + "T00:00:00Z").getTime();
  const weekEnd = new Date(base + 7 * 86400000).toISOString().slice(0, 10);
  const recentCut = new Date(base - 14 * 86400000).toISOString();
  const all = (taskRows ?? []) as Task[];
  const fields = (fieldRows ?? []) as Field[];
  const templates = (templateRows ?? []) as Template[];
  const template = templates.find((t) => t.id === q.template);
  const clientName = new Map((clients ?? []).map((c) => [c.id as string, c.name as string]));
  const person = new Map((staff ?? []).map((s) => [s.id as string, String(s.full_name)]));
  const first = (id: string | null) => (id ? (person.get(id) ?? "Someone").split(" ")[0] : null);
  const progress = new Map<string, [number, number]>();
  (itemRows ?? []).forEach((i) => {
    const p = progress.get(i.brief_id) ?? [0, 0];
    progress.set(i.brief_id, [p[0] + (i.done ? 1 : 0), p[1] + 1]);
  });

  const view = q.v === "table" || q.v === "calendar" || q.v === "people" ? q.v : "board";
  const team = TASK_TEAMS.some((t) => t.key === q.team) ? q.team : undefined;
  // who is "mine", "raised", "nobody", or one person's id.
  const who = q.who === "mine" || q.who === "raised" || q.who === "nobody" || person.has(q.who ?? "") ? q.who : undefined;
  const shown = all.filter(
    (b) =>
      (!team || b.team === team) &&
      (who === "mine" ? b.assignee === me.id : who === "raised" ? b.requested_by === me.id : who === "nobody" ? !b.assignee : who ? b.assignee === who : true),
  );
  // Everyone's load, worst first: late, then due this week, then open.
  const openTeam = all.filter((b) => !isClosed(b.team, b.status) && (!team || b.team === team));
  const perPerson = [...new Set(openTeam.map((b) => b.assignee ?? ""))]
    .map((pid) => {
      const mine = openTeam.filter((b) => (b.assignee ?? "") === pid);
      return {
        id: pid,
        name: pid ? (person.get(pid) ?? "Someone") : "Nobody yet",
        tasks: mine,
        open: mine.length,
        late: mine.filter((b) => b.due && b.due < now).length,
        week: mine.filter((b) => b.due && b.due >= now && b.due <= weekEnd).length,
        review: mine.filter((b) => bucketOf(b.team, b.status) === "review").length,
        waiting: mine.filter((b) => bucketOf(b.team, b.status) === "new").length,
      };
    })
    .sort((a, b) => b.late - a.late || b.week - a.week || b.open - a.open);
  const by = q.g === "person" || q.g === "team" ? q.g : "status";
  const href = (o: { v?: string; team?: string | null; who?: string | null; m?: string; g?: string }) => {
    const p = new URLSearchParams();
    const vv = o.v ?? view;
    if (vv !== "board") p.set("v", vv);
    const gg = o.g ?? by;
    if (gg !== "status" && vv === "board") p.set("g", gg);
    const tt = o.team === null ? undefined : (o.team ?? team);
    const ww = o.who === null ? undefined : (o.who ?? who);
    if (tt) p.set("team", tt);
    if (ww) p.set("who", ww);
    if (o.m) p.set("m", o.m);
    const s = p.toString();
    return s ? `/briefs?${s}` : "/briefs";
  };
  const usedTeams = TASK_TEAMS.filter((t) => all.some((b) => b.team === t.key) || ["design", "video"].includes(t.key));
  const load = usedTeams.map((d) => {
    const open = all.filter((b) => b.team === d.key && !isClosed(b.team, b.status));
    return {
      ...d,
      open: open.length,
      waiting: open.filter((b) => bucketOf(b.team, b.status) === "new").length,
      week: open.filter((b) => b.due && b.due <= weekEnd).length,
      late: open.filter((b) => b.due && b.due < now).length,
    };
  });
  const formTeam = template ? template.team : q.new && (FLOWS[q.new] || q.new === "other") ? q.new : (team && FLOWS[team] ? team : "design");
  const formFlow = flowFor(formTeam);
  const prefill = Boolean(q.client || q.title || template || q.new);

  const onBoard = shown.filter((t) => !isClosed(t.team, t.status) || (by === "status" && t.updated_at > recentCut));
  const boardTasks: BoardTask[] = onBoard.map((t) => ({
    id: t.id,
    title: t.title,
    group: by === "status" ? (team ? t.status : `b:${bucketOf(t.team, t.status)}`) : by === "team" ? t.team : (t.assignee && person.has(t.assignee) ? t.assignee : ""),
    client: t.client_id ? (clientName.get(t.client_id) ?? null) : null,
    teamKey: t.team,
    teamName: teamName(t.team),
    status: t.status,
    dueLabel: t.due ? day(t.due) : null,
    late: Boolean(t.due && t.due < now),
    urgent: t.priority === "Super Urgent",
    priority: t.priority,
    tone: toneOf(t.team, t.status),
    owner: t.assignee ? (person.get(t.assignee) ?? null) : null,
    done: progress.get(t.id)?.[0] ?? 0,
    total: progress.get(t.id)?.[1] ?? 0,
    closed: isClosed(t.team, t.status),
  }));
  const groups: BoardGroup[] =
    by === "status"
      ? team
        ? flowFor(team).stages.map(([st]) => ({ key: st, label: st, tone: toneOf(team, st) }))
        : BUCKETS.map((k) => ({ key: `b:${k.key}`, label: k.label, tone: k.tone }))
      : by === "team"
        ? TASK_TEAMS.filter((t) => boardTasks.some((b) => b.group === t.key) || ["social", "design", "video"].includes(t.key)).map((t) => ({ key: t.key, label: t.name, tone: "grey" }))
        : [
            { key: "", label: "Nobody yet", tone: "grey" },
            ...[...new Set(boardTasks.map((b) => b.group).filter(Boolean))]
              .map((pid) => ({ key: pid, label: person.get(pid) ?? "Someone", tone: boardTasks.some((b) => b.group === pid && b.late) ? "bad" : "purple" }))
              .sort((x, y) => x.label.localeCompare(y.label)),
          ];
  const boardQuery = href({}).split("?")[1] ?? "";
  const openId = /^[0-9a-f-]{36}$/.test(q.open ?? "") ? (q.open as string) : undefined;

  // Calendar view
  const month = /^\d{4}-(0[1-9]|1[0-2])$/.test(q.m ?? "") ? (q.m as string) : now.slice(0, 7);
  const [y, mo] = month.split("-").map(Number);
  const days = new Date(Date.UTC(y, mo, 0)).getUTCDate();
  const startDay = new Date(Date.UTC(y, mo - 1, 1)).getUTCDay();
  const shift = (n: number) => new Date(Date.UTC(y, mo - 1 + n, 1)).toISOString().slice(0, 7);
  const monthTitle = new Date(Date.UTC(y, mo - 1, 1)).toLocaleString("en", { month: "long", year: "numeric", timeZone: "UTC" });

  return (
    <>
      <h1>Tasks</h1>
      {q.error && !openId ? <div className="msg">{q.error}</div> : null}

      <div className="ntabs">
          {[
            ["board", "Board"],
            ["table", "Table"],
            ["calendar", "Calendar"],
            ["people", "By person"],
          ].map(([k, label]) => (
            <Link key={k} className={view === k ? "on" : undefined} href={href({ v: k })}>
              {label}
            </Link>
          ))}
      </div>
      <div className="nbar">
        {view === "board" ? (
          <span className="ngroup">
            Group by
            {[
              ["status", "Status"],
              ["person", "Person"],
              ["team", "Team"],
            ].map(([k, label]) => (
              <Link key={k} className={by === k ? "on" : undefined} href={href({ g: k })}>
                {label}
              </Link>
            ))}
          </span>
        ) : null}
        <div className="filters" style={{ margin: 0 }}>
          <Link className={!who ? "filter on" : "filter"} href={href({ who: null })}>
            Everyone
          </Link>
          <Link className={who === "mine" ? "filter on" : "filter"} href={href({ who: "mine" })}>
            Assigned to me
          </Link>
          <Link className={who === "raised" ? "filter on" : "filter"} href={href({ who: "raised" })}>
            Raised by me
          </Link>
          {who && person.has(who) ? <span className="filter on">{person.get(who)}</span> : null}
          {who === "nobody" ? <span className="filter on">Nobody yet</span> : null}
          <span style={{ width: 8 }} />
          <Link className={!team ? "filter on" : "filter"} href={href({ team: null })}>
            Every team
          </Link>
          {usedTeams.map((d) => (
            <Link key={d.key} className={team === d.key ? "filter on" : "filter"} href={href({ team: d.key })}>
              {d.name}
            </Link>
          ))}
        </div>
      </div>

      <details className="newbrief" open={prefill}>
        <summary className="btn sm">New request</summary>
        <div className="card" style={{ marginTop: 14, maxWidth: 760 }}>
          <div className="row" style={{ marginBottom: 6, gap: 8 }}>
            <span className="mute small">What is it</span>
            {Object.entries(FLOWS).map(([k, f]) => (
              <Link key={k} className={!template && formTeam === k ? "filter on" : "filter"} href={`/briefs?new=${k}${q.client ? `&client=${q.client}` : ""}`}>
                {f.formName}
              </Link>
            ))}
            <Link className={!template && formTeam === "other" ? "filter on" : "filter"} href={`/briefs?new=other${q.client ? `&client=${q.client}` : ""}`}>
              Something else
            </Link>
          </div>
          <div className="row" style={{ marginBottom: 14, gap: 8 }}>
            <span className="mute small">Or start from a checklist</span>
            {templates.map((t) => (
              <Link key={t.id} className={template?.id === t.id ? "filter on" : "filter"} href={`/briefs?template=${t.id}${q.client ? `&client=${q.client}` : ""}`}>
                {t.name}
              </Link>
            ))}
          </div>
          <form className="f" action={createBrief} key={(template?.id ?? "") + formTeam}>
            {template ? <input type="hidden" name="template" value={template.id} /> : null}
            <label>
              Request title
              <input type="text" name="title" defaultValue={q.title ?? (template ? `${template.name}: ` : formFlow.formName === "Invoice request" ? "Invoice request" : "")} placeholder="A short title" required />
            </label>
            <div className="brief-grid">
              {formTeam === "other" ? (
                <label>
                  Team
                  <select name="team" defaultValue={team ?? "social"}>
                    {TASK_TEAMS.map((d) => (
                      <option key={d.key} value={d.key}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </label>
              ) : (
                <input type="hidden" name="team" value={formTeam} />
              )}
              <label>
                Client or brand
                <select name="client" defaultValue={q.client ?? ""}>
                  <option value="">No client, internal</option>
                  {(clients ?? []).map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Priority
                <select name="priority" defaultValue="Medium">
                  {PRIORITIES.map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
              </label>
              <label>
                {formTeam === "talent" ? "Required by" : "Due date"}
                <input type="date" name="due" defaultValue={q.due ?? ""} />
              </label>
              <FlowFields flow={formFlow} />
              <label>
                Assignee
                <select name="assignee" defaultValue="">
                  <option value="">{formFlow.assignTo ? `The ${teamName(formTeam)} team` : "Whoever picks it up"}</option>
                  {(staff ?? []).map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.full_name}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <label>
              {formFlow.detailsLabel ?? "Details"}
              <textarea name="details" rows={formFlow.detailsDefault ? 9 : 4} defaultValue={q.details ?? template?.details ?? formFlow.detailsDefault ?? ""} />
            </label>
            {template && template.items.length ? (
              <p className="mute small" style={{ margin: 0 }}>
                Comes with a checklist: {template.items.join(", ")}.
              </p>
            ) : null}
            <label>
              Reference link
              <input type="url" name="reference" placeholder="https://" />
            </label>
            <label>
              Upload a file
              <input type="file" name="file" accept="image/jpeg,image/png,image/webp,image/gif,application/pdf" />
            </label>
            <div>
              <button className="btn">Send request</button>
            </div>
          </form>
        </div>
      </details>

      {view === "board" ? (
        <TaskBoard by={by} groups={groups} tasks={boardTasks} query={boardQuery} team={team ?? "social"} move={setTaskProp} add={quickAdd} />
      ) : null}

      {openId ? (
        <>
          <Link className="peek-shade" href={href({})} scroll={false} aria-label="Close the task" />
          <aside className="peek">
            <TaskDetail id={openId} meId={me.id} error={q.error} closeHref={href({})} />
          </aside>
        </>
      ) : null}

      {view === "table" ? (
        <>
          <div className="tw">
            <table>
              <thead>
                <tr>
                  <th>Task</th>
                  <th>Client</th>
                  <th>Team</th>
                  <th>Status</th>
                  <th>With</th>
                  <th>Priority</th>
                  <th>Needed by</th>
                  <th>Checklist</th>
                  {fields.map((f) => (
                    <th key={f.id}>{f.name}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {shown.map((b) => {
                  const late = b.due && b.due < now && !isClosed(b.team, b.status);
                  const p = progress.get(b.id);
                  return (
                    <tr key={b.id}>
                      <td>
                        <Link href={`/briefs/${b.id}`}>{b.title}</Link>
                        {b.priority === "Super Urgent" && !isClosed(b.team, b.status) ? <span style={{ color: "var(--bad)" }}> super urgent</span> : null}
                      </td>
                      <td className="mute">{b.client_id ? clientName.get(b.client_id) : "Internal"}</td>
                      <td>
                        <span className={`teamtag t-${b.team}`}>{teamName(b.team)}</span>
                      </td>
                      <td>
                        <span className={pill(b.team, b.status)}>{b.status}</span>
                      </td>
                      <td>{b.assignee ? person.get(b.assignee) : <span className="mute">Nobody yet</span>}</td>
                      <td style={{ color: b.priority === "Super Urgent" ? "var(--bad)" : b.priority === "High" ? "var(--warn)" : "var(--mute)", whiteSpace: "nowrap" }}>{b.priority}</td>
                      <td style={{ color: late ? "var(--bad)" : undefined, whiteSpace: "nowrap" }}>{b.due ? day(b.due) : ""}</td>
                      <td className="mute">{p ? `${p[0]}/${p[1]}` : ""}</td>
                      {fields.map((f) => {
                        const v = b.fields?.[f.id];
                        return (
                          <td key={f.id}>
                            {v && f.kind === "link" ? (
                              <a href={v} target="_blank" rel="noreferrer">
                                Open
                              </a>
                            ) : (
                              v ?? ""
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
                {shown.length === 0 ? (
                  <tr>
                    <td colSpan={8 + fields.length} className="mute">
                      No tasks match that.
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
          <section className="plug-sec">
            <h3>Fields</h3>
            <p className="mute small">Extra columns on every task. Add what your team tracks.</p>
            <div className="grid" style={{ marginTop: 14 }}>
              <div className="card">
                {fields.map((f) => (
                  <div key={f.id} className="offer" style={{ padding: "10px 0" }}>
                    <span>
                      <b>{f.name}</b>{" "}
                      <span className="mute small">
                        {f.kind === "select" ? `Choice: ${f.options.join(", ")}` : f.kind === "link" ? "Link" : f.kind === "date" ? "Date" : f.kind === "number" ? "Number" : "Text"}
                      </span>
                    </span>
                    <form action={removeField.bind(null, f.id)}>
                      <button className="btn ghost sm">Remove</button>
                    </form>
                  </div>
                ))}
                {fields.length === 0 ? <p className="empty">No extra fields yet.</p> : null}
              </div>
              <div className="card">
                <form className="f" action={addField}>
                  <h2>Add a field</h2>
                  <div className="brief-grid">
                    <label>
                      Name
                      <input type="text" name="name" placeholder="Campaign" required />
                    </label>
                    <label>
                      Type
                      <select name="kind">
                        <option value="text">Text</option>
                        <option value="select">Choice</option>
                        <option value="date">Date</option>
                        <option value="number">Number</option>
                        <option value="link">Link</option>
                      </select>
                    </label>
                  </div>
                  <label>
                    Choices, separated by commas. Only for the Choice type.
                    <input type="text" name="options" placeholder="Low, Medium, High" />
                  </label>
                  <div>
                    <button className="btn">Add field</button>
                  </div>
                </form>
              </div>
            </div>
          </section>
        </>
      ) : null}

      {view === "people" ? (
        <div>
      <div className="tiles" style={{ margin: "0 0 22px" }}>
        {load.map((d) => (
          <Link key={d.key} className="tile" href={href({ team: d.key })} style={{ textDecoration: "none", color: "inherit" }}>
            <span>{d.name}</span>
            <b>{d.open}</b>
            <em className="mute">
              {d.waiting} not picked up, {d.week} due in 7 days
              {d.late ? <span style={{ color: "var(--bad)" }}>, {d.late} late</span> : null}
            </em>
          </Link>
        ))}
      </div>


          {perPerson.map((p) => (
            <details key={p.id || "nobody"} className="pload" open={p.late > 0}>
              <summary>
                <b>{p.name}</b>
                <span className="pload-nums">
                  <span>{p.open} open</span>
                  <span style={{ color: p.late ? "var(--bad)" : "var(--faint)", fontWeight: p.late ? 600 : 400 }}>{p.late} late</span>
                  <span style={{ color: p.week ? "var(--warn)" : "var(--faint)" }}>{p.week} due in 7 days</span>
                  <span style={{ color: p.review ? "var(--pink)" : "var(--faint)" }}>{p.review} in review</span>
                  {p.id ? <span style={{ color: p.waiting ? undefined : "var(--faint)" }}>{p.waiting} not started</span> : null}
                </span>
                <Link className="btn ghost sm" href={href({ v: "board", who: p.id || "nobody" })}>
                  Open their board
                </Link>
              </summary>
              {p.tasks.map((b) => {
                const late = b.due && b.due < now;
                return (
                  <Link key={b.id} href={`/briefs/${b.id}`} className="pload-task">
                    <span>{b.title}</span>
                    <span className="mute small">{b.client_id ? clientName.get(b.client_id) : "Internal"}</span>
                    <span className={pill(b.team, b.status)}>{b.status}</span>
                    <span style={{ color: late ? "var(--bad)" : "var(--mute)", whiteSpace: "nowrap" }}>{b.due ? `${late ? "Late, " : ""}${day(b.due)}` : "No date"}</span>
                  </Link>
                );
              })}
            </details>
          ))}
          {perPerson.length === 0 ? <p className="empty">No open tasks.</p> : null}
        </div>
      ) : null}

      {view === "calendar" ? (
        <>
          <div className="calbar">
            <div className="row">
              <b>{monthTitle}</b>
              <Link className="btn ghost sm" href={href({ m: shift(-1) })}>
                Previous
              </Link>
              <Link className="btn ghost sm" href={href({ m: shift(1) })}>
                Next
              </Link>
            </div>
            <span className="mute small">Tasks sit on the day they are needed by.</span>
          </div>
          <div className="tw">
            <div className="cal">
              {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
                <div className="dh" key={d}>
                  {d}
                </div>
              ))}
              {Array.from({ length: Math.ceil((startDay + days) / 7) * 7 }, (_, i) => {
                const n = i - startDay + 1;
                const inMonth = n >= 1 && n <= days;
                const date = inMonth ? `${month}-${String(n).padStart(2, "0")}` : "";
                return (
                  <div key={i} className={`day${inMonth ? "" : " out"}${date === now ? " today" : ""}`}>
                    <div className="n">{inMonth ? n : ""}</div>
                    {shown
                      .filter((b) => inMonth && b.due === date)
                      .map((b) => (
                        <Link key={b.id} href={`/briefs/${b.id}`} className={isClosed(b.team, b.status) ? "ev good" : bucketOf(b.team, b.status) === "review" ? "ev wait" : "ev"} style={{ textDecoration: "none", color: "inherit" }}>
                          <span className="ev-tag">
                            {teamName(b.team)}
                            {b.assignee ? `, ${first(b.assignee)}` : ""}
                          </span>
                          <span className="ev-text">{b.title}</span>
                        </Link>
                      ))}
                  </div>
                );
              })}
            </div>
          </div>
          {shown.some((b) => !b.due && !isClosed(b.team, b.status)) ? (
            <p className="mute small" style={{ marginTop: 12 }}>
              {shown.filter((b) => !b.due && !isClosed(b.team, b.status)).length} open tasks have no date and are not on the calendar.
            </p>
          ) : null}
        </>
      ) : null}
    </>
  );
}

import Link from "next/link";
import { CHANNELS, loadWorkspace, today } from "@/lib/workspace";
import { BUDGET_KINDS, CURRENCIES, money, totals } from "@/lib/money";
import { addItem, addWinner, deleteItem, deleteWinner, markPaid, setBudget, setItemStatus, setMonthBudget } from "./actions";

type Item = { id: string; on_date: string; kind: string; title: string; amount: number; status: string; channel: string | null; notes: string | null };
type Winner = { id: string; item_id: string; username: string; platform: string | null; prize: string; pay_to: string | null; paid_at: string | null };
const PILL: Record<string, string> = { Planned: "pill purple", Live: "pill pink", Done: "pill good", Cancelled: "pill" };
const NEXT: Record<string, [string, string][]> = {
  Planned: [["Live", "It is live"], ["Cancelled", "Cancel"]],
  Live: [["Done", "It is done"], ["Cancelled", "Cancel"]],
  Done: [["Live", "Reopen"]],
  Cancelled: [["Planned", "Bring back"]],
};

export default async function Budget({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ m?: string; error?: string }>;
}) {
  const { id } = await params;
  const { m, error } = await searchParams;
  const { supabase, client, isStaff } = await loadWorkspace(id);
  const now = today();
  const month = /^\d{4}-(0[1-9]|1[0-2])$/.test(m ?? "") ? (m as string) : now.slice(0, 7);
  const [y, mo] = month.split("-").map(Number);
  const first = `${month}-01`;
  const last = `${month}-${String(new Date(Date.UTC(y, mo, 0)).getUTCDate()).padStart(2, "0")}`;
  const shift = (n: number) => new Date(Date.UTC(y, mo - 1 + n, 1)).toISOString().slice(0, 7);
  const title = new Date(Date.UTC(y, mo - 1, 1)).toLocaleString("en", { month: "long", year: "numeric", timeZone: "UTC" });

  const [{ data: itemRows }, { data: override }, { data: unpaidRows }] = await Promise.all([
    supabase.from("budget_items").select("*").eq("client_id", id).gte("on_date", first).lte("on_date", last).order("on_date"),
    supabase.from("budget_months").select("amount").eq("client_id", id).eq("month", first).maybeSingle(),
    supabase.from("giveaway_winners").select("*").eq("client_id", id).is("paid_at", null).order("created_at"),
  ]);
  const items = (itemRows ?? []) as Item[];
  const { data: winnerRows } = items.length
    ? await supabase.from("giveaway_winners").select("*").in("item_id", items.map((i) => i.id)).order("created_at")
    : { data: [] };
  const winners = (winnerRows ?? []) as Winner[];
  const unpaid = (unpaidRows ?? []) as Winner[];
  const currency: string = client.budget_currency ?? "USD";
  const usual: number | null = client.monthly_budget === null || client.monthly_budget === undefined ? null : Number(client.monthly_budget);
  const budget = override ? Number(override.amount) : usual;
  const t = totals(items, budget);
  const cash = (n: number) => money(n, currency);
  const scale = Math.max(budget ?? 0, t.used, 1);

  return (
    <>
      {error ? <div className="msg">{error}</div> : null}
      <div className="calbar">
        <div className="row">
          <h2 style={{ margin: 0 }}>Budget, {title}</h2>
          <Link className="btn ghost sm" href={`/c/${id}/budget?m=${shift(-1)}`}>
            Previous
          </Link>
          <Link className="btn ghost sm" href={`/c/${id}/budget?m=${shift(1)}`}>
            Next
          </Link>
        </div>
        <span className="mute small">Giveaways, codes and activations all come out of one monthly budget.</span>
      </div>

      {budget === null ? (
        <p className="empty">{isStaff ? "No monthly budget set for this client yet. Set it below." : "Your monthly budget has not been set up yet."}</p>
      ) : (
        <>
          <div className="tiles" style={{ marginTop: 6 }}>
            <div className="tile">
              <span>Budget</span>
              <b>{cash(budget)}</b>
              <em className="mute">{override ? "Set for this month only" : "Every month"}</em>
            </div>
            <div className="tile">
              <span>Spent</span>
              <b>{cash(t.spent)}</b>
              <em className="mute">Finished giveaways and activations</em>
            </div>
            <div className="tile">
              <span>Planned</span>
              <b>{cash(t.planned)}</b>
              <em className="mute">Live now or still to come</em>
            </div>
            <div className="tile">
              <span>{t.over ? "Over budget by" : "Left"}</span>
              <b style={{ color: t.over ? "var(--bad)" : "var(--good)" }}>{cash(t.over ? t.over : (t.left ?? 0))}</b>
              <em className="mute">{t.over ? "More is planned than the budget covers" : "Still free to use this month"}</em>
            </div>
          </div>
          <div className="budget-bar" role="img" aria-label={`${cash(t.spent)} spent and ${cash(t.planned)} planned of ${cash(budget)}`}>
            <i style={{ width: `${(t.spent / scale) * 100}%`, background: "var(--good)" }} />
            <i style={{ width: `${(t.planned / scale) * 100}%`, background: t.over ? "var(--bad)" : "var(--purple)" }} />
            <b style={{ left: `${(budget / scale) * 100}%` }} />
          </div>
          {t.over ? (
            <div className="msg" style={{ marginTop: 14 }}>
              {isStaff
                ? `What is planned for ${title} adds up to ${cash(t.used)}, which is ${cash(t.over)} more than the budget. Cut something or agree a higher budget with the client.`
                : `What is planned for ${title} is ${cash(t.over)} over your budget. Your 9SM team will be in touch about it.`}
            </div>
          ) : null}
        </>
      )}

      {unpaid.length ? (
        <section className="plug-sec">
          <h3>
            {isStaff ? "Winners the client still has to credit" : "Winners for you to credit"}
            <span className="count">{unpaid.length}</span>
          </h3>
          <div className="approve-grid">
            {unpaid.map((w) => (
              <div key={w.id} className="approve">
                <div className="row" style={{ justifyContent: "space-between" }}>
                  <b>{w.username}</b>
                  {w.platform ? <span className="mute small">{w.platform}</span> : null}
                </div>
                <div>{w.prize}</div>
                {w.pay_to ? (
                  <div className="small">
                    <span className="mute">Send to </span>
                    <code style={{ wordBreak: "break-all" }}>{w.pay_to}</code>
                  </div>
                ) : null}
                <form action={markPaid.bind(null, id, w.id, first, true)}>
                  <button className={isStaff ? "btn ghost sm" : "btn"} style={isStaff ? undefined : { width: "100%" }}>
                    {isStaff ? "Mark as credited" : "I have credited this winner"}
                  </button>
                </form>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      <section className="plug-sec">
        <h3>{title}</h3>
        {items.map((i) => {
          const mine = winners.filter((w) => w.item_id === i.id);
          return (
            <details key={i.id} className="bitem" open={mine.some((w) => !w.paid_at)}>
              <summary>
                <span className="mute small">{i.on_date.slice(5)}</span>
                <span>
                  <b>{i.title}</b>{" "}
                  <span className="mute small">
                    {i.kind}
                    {i.channel ? `, ${i.channel}` : ""}
                  </span>
                </span>
                <span className="mute small">{mine.length ? `${mine.filter((w) => w.paid_at).length} of ${mine.length} credited` : ""}</span>
                <span style={{ textDecoration: i.status === "Cancelled" ? "line-through" : undefined, fontWeight: 600 }}>{cash(Number(i.amount))}</span>
                <span className={PILL[i.status] ?? "pill"}>{i.status}</span>
              </summary>
              <div className="bitem-body">
                {i.notes ? <p className="post-body">{i.notes}</p> : null}
                {mine.map((w) => (
                  <div key={w.id} className="offer" style={{ padding: "10px 0" }}>
                    <span>
                      <b>{w.username}</b> <span className="mute small">{w.platform}</span>
                      <br />
                      {w.prize}
                      {w.pay_to ? (
                        <>
                          <br />
                          <code className="small" style={{ wordBreak: "break-all" }}>{w.pay_to}</code>
                        </>
                      ) : null}
                    </span>
                    <span className="row">
                      <span className={w.paid_at ? "pill good" : "pill pink"}>{w.paid_at ? "Credited" : "To credit"}</span>
                      <form action={markPaid.bind(null, id, w.id, first, !w.paid_at)}>
                        <button className="btn ghost sm">{w.paid_at ? "Undo" : "Mark as credited"}</button>
                      </form>
                      {isStaff ? (
                        <form action={deleteWinner.bind(null, id, w.id, first)}>
                          <button className="btn ghost sm">Remove</button>
                        </form>
                      ) : null}
                    </span>
                  </div>
                ))}
                {isStaff ? (
                  <>
                    <form className="row" action={addWinner.bind(null, id, i.id, first)} style={{ marginTop: 10, alignItems: "flex-end" }}>
                      <label style={{ flex: 1, minWidth: 130 }}>
                        Winner&apos;s username
                        <input type="text" name="username" required />
                      </label>
                      <label>
                        Where
                        <select name="platform" defaultValue={i.channel ?? ""}>
                          <option value="">Not set</option>
                          {CHANNELS.map((c) => (
                            <option key={c}>{c}</option>
                          ))}
                        </select>
                      </label>
                      <label style={{ flex: 1, minWidth: 130 }}>
                        Prize
                        <input type="text" name="prize" placeholder="50 USDT" required />
                      </label>
                      <label style={{ flex: 2, minWidth: 180 }}>
                        Their player ID or wallet, for the client
                        <input type="text" name="pay_to" />
                      </label>
                      <button className="btn sm">Add winner</button>
                    </form>
                    <div className="row" style={{ marginTop: 12 }}>
                      {(NEXT[i.status] ?? []).map(([s, label]) => (
                        <form key={s} action={setItemStatus.bind(null, id, i.id, first, s)}>
                          <button className="btn ghost sm">{label}</button>
                        </form>
                      ))}
                      <form action={deleteItem.bind(null, id, i.id, first)}>
                        <button className="btn ghost sm">Delete</button>
                      </form>
                    </div>
                  </>
                ) : null}
              </div>
            </details>
          );
        })}
        {items.length === 0 ? <p className="empty">Nothing planned for {title} yet.</p> : null}
      </section>

      {isStaff ? (
        <section className="plug-sec">
          <div className="grid">
            <div className="card">
              <form className="f" action={addItem.bind(null, id)}>
                <h2>Plan a giveaway, codes or an activation</h2>
                <div className="brief-grid">
                  <label>
                    What is it
                    <select name="kind">
                      {BUDGET_KINDS.map((k) => (
                        <option key={k}>{k}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Date
                    <input type="date" name="date" defaultValue={now.startsWith(month) ? now : first} required />
                  </label>
                  <label>
                    Cost, in {currency}
                    <input type="text" name="amount" inputMode="decimal" placeholder="500" required />
                  </label>
                  <label>
                    Where
                    <select name="channel" defaultValue="">
                      <option value="">Not set</option>
                      {CHANNELS.map((c) => (
                        <option key={c}>{c}</option>
                      ))}
                    </select>
                  </label>
                </div>
                <label>
                  Name
                  <input type="text" name="title" placeholder="Friday reply giveaway" required />
                </label>
                <label>
                  Notes
                  <input type="text" name="notes" placeholder="Ten winners, 50 each" />
                </label>
                <div>
                  <button className="btn">Add to the budget</button>
                </div>
              </form>
            </div>
            <div className="card">
              <form className="f" action={setBudget.bind(null, id)}>
                <h2>Monthly budget</h2>
                <input type="hidden" name="month" value={first} />
                <div className="brief-grid">
                  <label>
                    Every month
                    <input type="text" name="amount" inputMode="decimal" defaultValue={usual ?? ""} placeholder="2000" />
                  </label>
                  <label>
                    Currency
                    <select name="currency" defaultValue={currency}>
                      {CURRENCIES.map((c) => (
                        <option key={c}>{c}</option>
                      ))}
                    </select>
                  </label>
                </div>
                <div>
                  <button className="btn ghost sm">Save</button>
                </div>
              </form>
              <form className="f" action={setMonthBudget.bind(null, id, first)} style={{ marginTop: 22 }}>
                <label>
                  A different budget for {title} only
                  <input type="text" name="amount" inputMode="decimal" defaultValue={override ? Number(override.amount) : ""} placeholder="Leave empty to use the usual one" />
                </label>
                <div>
                  <button className="btn ghost sm">Save for this month</button>
                </div>
              </form>
              <p className="mute small">The client sees the budget and everything planned against it, but cannot change either.</p>
            </div>
          </div>
        </section>
      ) : null}
    </>
  );
}

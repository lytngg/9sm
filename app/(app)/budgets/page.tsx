import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { today } from "@/lib/workspace";
import { money, totals } from "@/lib/money";

// Every client's budget for this month on one page: who is close, who is over,
// and whose winners are still waiting to be credited.
export default async function Budgets() {
  await requireStaff();
  const supabase = await createClient();
  const now = today();
  const first = `${now.slice(0, 7)}-01`;
  const [y, mo] = now.slice(0, 7).split("-").map(Number);
  const last = `${now.slice(0, 7)}-${String(new Date(Date.UTC(y, mo, 0)).getUTCDate()).padStart(2, "0")}`;
  const title = new Date(Date.UTC(y, mo - 1, 1)).toLocaleString("en", { month: "long", year: "numeric", timeZone: "UTC" });
  const [{ data: clients }, { data: items }, { data: months }, { data: unpaid }] = await Promise.all([
    supabase.from("clients").select("*").order("name"),
    supabase.from("budget_items").select("client_id, amount, status").gte("on_date", first).lte("on_date", last),
    supabase.from("budget_months").select("client_id, amount").eq("month", first),
    supabase.from("giveaway_winners").select("client_id").is("paid_at", null),
  ]);
  const override = new Map((months ?? []).map((m) => [m.client_id as string, Number(m.amount)]));
  const waiting = new Map<string, number>();
  (unpaid ?? []).forEach((w) => waiting.set(w.client_id, (waiting.get(w.client_id) ?? 0) + 1));
  const rows = (clients ?? [])
    .map((c) => {
      const budget = override.get(c.id) ?? (c.monthly_budget === null || c.monthly_budget === undefined ? null : Number(c.monthly_budget));
      const t = totals((items ?? []).filter((i) => i.client_id === c.id), budget);
      return { id: c.id as string, name: c.name as string, currency: (c.budget_currency ?? "USD") as string, budget, t, waiting: waiting.get(c.id) ?? 0 };
    })
    .filter((r) => r.budget !== null || r.t.used > 0 || r.waiting > 0)
    .sort((a, b) => b.t.over - a.t.over || b.waiting - a.waiting || a.name.localeCompare(b.name));
  const none = (clients ?? []).filter((c) => !rows.some((r) => r.id === c.id));
  return (
    <>
      <h1>Budgets</h1>
      <p className="sub">Giveaway, code and activation budgets for {title}. Anything over budget is at the top.</p>
      <div className="tw" style={{ marginTop: 18 }}>
        <table>
          <thead>
            <tr>
              <th>Client</th>
              <th>Budget</th>
              <th>Spent</th>
              <th>Planned</th>
              <th>Left</th>
              <th>Winners waiting on the client</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td>
                  <Link href={`/c/${r.id}/budget`}>{r.name}</Link>
                </td>
                <td>{r.budget === null ? <span className="mute">Not set</span> : money(r.budget, r.currency)}</td>
                <td>{money(r.t.spent, r.currency)}</td>
                <td>{money(r.t.planned, r.currency)}</td>
                <td>
                  {r.budget === null ? (
                    ""
                  ) : r.t.over ? (
                    <span style={{ color: "var(--bad)", fontWeight: 600 }}>Over by {money(r.t.over, r.currency)}</span>
                  ) : (
                    <span style={{ color: (r.t.left ?? 0) < r.budget * 0.15 ? "var(--warn)" : undefined }}>{money(r.t.left ?? 0, r.currency)}</span>
                  )}
                </td>
                <td>{r.waiting ? <span className="pill pink">{r.waiting} to credit</span> : <span className="mute">None</span>}</td>
              </tr>
            ))}
            {rows.length === 0 ? (
              <tr>
                <td colSpan={6} className="mute">
                  No client has a budget set yet. Open a client and set one on its Budget page.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
      {none.length && rows.length ? (
        <p className="mute small" style={{ marginTop: 16 }}>
          No budget set: {none.map((c) => c.name).join(", ")}
        </p>
      ) : null}
    </>
  );
}

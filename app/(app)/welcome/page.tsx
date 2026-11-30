import Link from "next/link";
import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Avatar } from "@/components/avatar";
import { claim } from "./actions";

// First sign-in for a member of staff. The team is already listed, so they
// pick themselves and inherit their clients and tasks.
export default async function Welcome({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const me = await requireStaff();
  if (me.full_name) redirect("/");
  const { error } = await searchParams;
  const supabase = await createClient();
  const { data } = await supabase
    .from("profiles")
    .select("id, full_name, title, team")
    .eq("role", "staff")
    .like("email", "%.demo@example.com")
    .order("full_name");
  const people = data ?? [];
  // Their Google name usually matches, so put the likeliest ones first.
  const hint = me.email.split("@")[0].toLowerCase().replace(/[^a-z]/g, "");
  const score = (name: string) => (name.toLowerCase().split(" ").some((w) => w.length > 2 && (hint.includes(w.slice(0, 3)) || w.includes(hint.slice(0, 3)))) ? 0 : 1);
  people.sort((a, b) => score(String(a.full_name)) - score(String(b.full_name)));
  return (
    <>
      <h1>Which one is you?</h1>
      <p className="sub">Pick yourself and your clients and tasks come with you. You only do this once.</p>
      {error ? <div className="msg">{error}</div> : null}
      <div className="plug-grid" style={{ marginTop: 22 }}>
        {people.map((p) => (
          <form key={p.id} action={claim.bind(null, p.id)}>
            <button className="plug-card" style={{ display: "flex", gap: 14, alignItems: "center", width: "100%", textAlign: "left", cursor: "pointer", font: "inherit" }}>
              <Avatar name={String(p.full_name)} photoUrl={null} size={44} />
              <span>
                <span className="smm-name" style={{ display: "block" }}>{p.full_name}</span>
                <span className="mute small">
                  {p.title}
                  {p.team ? `, ${p.team}` : ""}
                </span>
              </span>
            </button>
          </form>
        ))}
      </div>
      <p className="mute" style={{ marginTop: 26 }}>
        Not on the list? <Link href="/profile">Set your profile up by hand</Link> and ask an admin to put you on the right team.
      </p>
    </>
  );
}

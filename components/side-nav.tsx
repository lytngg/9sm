"use client";

import { usePathname } from "next/navigation";
import { NavLink } from "./nav-link";

type Item = { id: string; name: string };
type Dept = { key: string; name: string };

// The left rail. Everything a person can open lives here, so there is one
// place to look. Staff find a client through All clients, which has search. Inside a client workspace it lists that workspace's pages
// and the plugins underneath.
export function SideNav({
  isStaff, clients, depts, unread = 0, team = null, everything = false,
}: {
  isStaff: boolean;
  clients: Item[];
  depts: Dept[];
  unread?: number;
  team?: string | null;
  everything?: boolean;
}) {
  const path = usePathname();
  const open = path.match(/^\/c\/([^/]+)/)?.[1];

  const pages = (id: string) => (
    <>
      <NavLink href={`/c/${id}`} exact>
        Overview
      </NavLink>
      <NavLink href={`/c/${id}/health`}>Channel health</NavLink>
      <NavLink href={`/c/${id}/calendar`}>Calendar</NavLink>
      <NavLink href={`/c/${id}/reports`}>Reports</NavLink>
      <NavLink href={`/c/${id}/budget`}>Budget</NavLink>
      {isStaff ? <NavLink href={`/c/${id}/posts`}>Write posts</NavLink> : null}
      <NavLink href={`/c/${id}/hub`}>{isStaff ? "Onboarding and hub" : "Your brand"}</NavLink>
      <div className="side-label">Plugins</div>
      {depts.map((d) => (
        <NavLink key={d.key} href={d.key === "talent" ? `/c/${id}/talent` : `/c/${id}/plugins/${d.key}`}>
          {d.name}
        </NavLink>
      ))}
      <NavLink href={`/c/${id}/plugins`} exact>
        All plugins
      </NavLink>
    </>
  );

  if (!isStaff) {
    const id = open ?? clients[0]?.id;
    const current = clients.find((c) => c.id === id);
    return (
      <nav className="side-scroll">
        {current ? <div className="side-brand">{current.name}</div> : <div className="side-label">No workspace yet</div>}
        {id ? pages(id) : null}
        {clients.length > 1 ? (
          <>
            <div className="side-label">Switch brand</div>
            {clients
              .filter((c) => c.id !== id)
              .map((c) => (
                <NavLink key={c.id} href={`/c/${c.id}`}>
                  {c.name}
                </NavLink>
              ))}
          </>
        ) : null}
      </nav>
    );
  }

  // Each team sees what it uses every day. Everything else sits under More.
  const ALL: [string, string, boolean][] = [
    ["/inbox", "Inbox", true],
    ["/briefs", "Tasks", false],
    ["/clients", "All clients", true],
    ["/me", "My numbers", true],
    ["/challenges", "Challenges", true],
    ["/budgets", "Budgets", true],
    ["/trending", "Trending", true],
    ["/talent", "Talent", true],
    ["/onboarding", "Onboarding", true],
    ["/events", "Events", true],
    ["/people", "People", true],
    ["/departments", "Teams", true],
  ];
  const EXTRA: Record<string, string[]> = {
    Social: ["/me", "/challenges", "/budgets", "/trending", "/talent", "/events"],
    Community: ["/challenges", "/budgets", "/trending", "/events"],
    Talent: ["/talent", "/trending"],
    Operations: ["/budgets", "/onboarding", "/talent", "/events", "/departments"],
    "Paid Media": ["/trending"],
    CRM: ["/trending"],
    PR: ["/trending"],
    Clipping: ["/trending"],
    Design: [],
    Video: [],
  };
  const core = ["/inbox", "/briefs", "/clients", "/people"];
  const mine = everything || !team || !EXTRA[team] ? ALL.map((x) => x[0]) : [...core, ...EXTRA[team]];
  const link = ([href, label, exact]: [string, string, boolean]) => (
    <NavLink key={href} href={href} exact={exact}>
      {label}
      {href === "/inbox" && unread ? <span className="badge">{unread}</span> : null}
    </NavLink>
  );
  const rest = ALL.filter((x) => !mine.includes(x[0]));
  return (
    <nav className="side-scroll">
      {ALL.filter((x) => mine.includes(x[0])).map(link)}
      {rest.length ? (
        <details className="side-more" open={rest.some((x) => path.startsWith(x[0]))}>
          <summary>More</summary>
          {rest.map(link)}
        </details>
      ) : null}
      {clients
        .filter((c) => c.id === open)
        .map((c) => (
          <div key={c.id} className="side-open">
            <div className="side-brand">{c.name}</div>
            {pages(c.id)}
          </div>
        ))}
    </nav>
  );
}

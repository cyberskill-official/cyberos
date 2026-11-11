import Link from "next/link";
import { currentUserId, transitionClient } from "@/db/server";
import { Gate, Panel, SignOut } from "@/ui/Shell";
export const dynamic = "force-dynamic";

import { ItemList, when, type Item } from "@/ui/ItemList";

type Resume = { projects: Array<{ project_id: string; name: string; is_approver: boolean; waiting: Item[]; recent: Array<{ operation: string; at: string; href?: string }> }>; admission: Item[] };

export default async function Home({ searchParams }: { searchParams?: Promise<{ signin?: string | string[] }> }) {
  const actorId = await currentUserId();
  if (!actorId) { const signin = (await searchParams)?.signin; return <Gate state="signed-out" signin={typeof signin === "string" ? signin : undefined} />; }
  const db = transitionClient();
  const { data, error } = await db.rpc("my_projects", { p_actor: actorId });
  if (error) console.error("home: my_projects failed:", error.message);
  const projects = (data ?? []) as Array<{ project_id: string; name: string; is_approver: boolean }>;
  const { data: me, error: meError } = await db.from("users").select("email, admitted_at").eq("id", actorId).maybeSingle();
  if (meError) console.error("home: user read failed:", meError.message);   // unknown, not "not admitted" (as on devices; REC-AUDIT-005 ui-server-1#3)
  const { data: isS } = await db.rpc("is_org_admin", { p_user: actorId });
  // Resume view (REQ-J01-04, AC-36): derived from records this user may read; it changes nothing.
  const { data: rv, error: rvError } = await db.rpc("resume_view", { p_actor: actorId });
  if (rvError) console.error("home: resume_view failed:", rvError.message);
  const resume = (rv ?? { projects: [], admission: [] }) as Resume;
  const waitingCount = resume.projects.reduce((n, p) => n + p.waiting.length, 0) + resume.admission.length;
  return (
    <main>
      <h1>CyberOS — SDD</h1>
      {/* a div, not a p: SignOut is a form, which a p may not contain (home-signout-nesting) */}
      <div className="app-spaced">{me?.email ?? actorId}{meError || me?.admitted_at ? "" : " — signed in but not yet admitted; ask your organization admin to admit your account."} {isS ? <><Link href="/admin">Organization administration</Link> · </> : null}<Link href="/devices">Workstation connections</Link> · <SignOut /></div>
      <Panel title={`Where you left off${waitingCount ? ` — ${waitingCount} waiting on you` : ""}`}>
        {rvError ? <p>The resume view is unavailable right now{error ? "" : "; your projects are listed below"}.</p>
          : waitingCount === 0 && resume.projects.every((p) => p.recent.length === 0) ? <p>Nothing is waiting on you.</p>
          : <>
              {resume.admission.length > 0 && <><h3>Admission (organization)</h3><ItemList items={resume.admission} /></>}
              {resume.projects.filter((p) => p.waiting.length || p.recent.length).map((p) => (
                <section key={p.project_id}>
                  <h3><Link href={`/projects/${p.project_id}`}>{p.name}</Link>{p.is_approver ? " — you are the approver" : ""}</h3>
                  {p.waiting.length > 0 ? <ItemList items={p.waiting} /> : <p>Nothing waiting on you here.</p>}
                  {/* each last action links to its record (REQ-J01-05, AC-47) */}
                  {p.recent.length > 0 && <p><small>Your last actions: {p.recent.map((r, i) => { const t = `${r.operation.replace(/_/g, " ")} (${when(r.at)})`;
                    return <span key={i}>{i > 0 ? " · " : ""}{r.href ? <Link href={r.href}>{t}</Link> : t}</span>; })}</small></p>}
                </section>
              ))}
            </>}
      </Panel>
      <Panel title="Your projects (only those you are assigned to)">
        {/* a failed read is said, never shown as no projects (REC-AUDIT-005 ui-server-1#5) */}
        {error ? <p>Your projects are unavailable right now; try again shortly.</p> : projects.length === 0 ? <p>No projects assigned.</p> : <ul>{projects.map((p) => <li key={p.project_id}><Link href={`/projects/${p.project_id}`}>{p.name}</Link>{p.is_approver ? " — you are the approver" : ""}</li>)}</ul>}
      </Panel>
    </main>
  );
}

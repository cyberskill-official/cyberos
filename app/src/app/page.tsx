import Link from "next/link";
import { currentUserId, transitionClient } from "@/db/server";
import { Gate, Panel } from "@/ui/Shell";
export const dynamic = "force-dynamic";

type Item = { kind: string; label: string; href?: string; at?: string | null };
type Resume = { projects: Array<{ project_id: string; name: string; is_approver: boolean; waiting: Item[]; recent: Array<{ operation: string; at: string }> }>; admission: Item[] };

const when = (at?: string | null) => (at ? new Date(at).toLocaleString("en-GB", { timeZone: "Asia/Saigon", dateStyle: "medium", timeStyle: "short" }) : "");
const ItemList = ({ items }: { items: Item[] }) => (
  <ul>{items.map((w, i) => <li key={i}>{w.href ? <Link href={w.href}>{w.label}</Link> : w.label}{w.at ? <small> — {when(w.at)}</small> : null}</li>)}</ul>
);

export default async function Home() {
  const actorId = await currentUserId();
  if (!actorId) return <Gate state="signed-out" />;
  const db = transitionClient();
  const { data, error } = await db.rpc("my_projects", { p_actor: actorId });
  if (error) console.error("home: my_projects failed:", error.message);
  const projects = (data ?? []) as Array<{ project_id: string; name: string; is_approver: boolean }>;
  const { data: me } = await db.from("users").select("email, admitted_at").eq("id", actorId).maybeSingle();
  // Resume view (REQ-J01-04, AC-36): derived from records this user may read; it changes nothing.
  const { data: rv, error: rvError } = await db.rpc("resume_view", { p_actor: actorId });
  if (rvError) console.error("home: resume_view failed:", rvError.message);
  const resume = (rv ?? { projects: [], admission: [] }) as Resume;
  const waitingCount = resume.projects.reduce((n, p) => n + p.waiting.length, 0) + resume.admission.length;
  return (
    <main>
      <h1>CyberOS — SDD</h1>
      <p>{me?.email ?? actorId}{me?.admitted_at ? "" : " — signed in but not yet admitted; ask Stephen to admit your account."} <a href="/auth/signout">Sign out</a></p>
      <Panel title={`Where you left off${waitingCount ? ` — ${waitingCount} waiting on you` : ""}`}>
        {rvError ? <p>The resume view is unavailable right now; your projects are listed below.</p>
          : waitingCount === 0 && resume.projects.every((p) => p.recent.length === 0) ? <p>Nothing is waiting on you.</p>
          : <>
              {resume.admission.length > 0 && <><h3>Admission (organization)</h3><ItemList items={resume.admission} /></>}
              {resume.projects.filter((p) => p.waiting.length || p.recent.length).map((p) => (
                <section key={p.project_id}>
                  <h3><Link href={`/projects/${p.project_id}`}>{p.name}</Link>{p.is_approver ? " — you are the approver" : ""}</h3>
                  {p.waiting.length > 0 ? <ItemList items={p.waiting} /> : <p>Nothing waiting on you here.</p>}
                  {p.recent.length > 0 && <p><small>Your last actions: {p.recent.map((r) => `${r.operation.replace(/_/g, " ")} (${when(r.at)})`).join(" · ")}</small></p>}
                </section>
              ))}
            </>}
      </Panel>
      <Panel title="Your projects (only those you are assigned to)">
        {projects.length === 0 ? <p>No projects assigned.</p> : <ul>{projects.map((p) => <li key={p.project_id}><Link href={`/projects/${p.project_id}`}>{p.name}</Link>{p.is_approver ? " — you are the approver" : ""}</li>)}</ul>}
      </Panel>
    </main>
  );
}

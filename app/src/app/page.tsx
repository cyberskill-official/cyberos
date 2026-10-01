import Link from "next/link";
import { currentUserId, transitionClient } from "@/db/server";
import { Gate, Panel } from "@/ui/Shell";
export const dynamic = "force-dynamic";
export default async function Home() {
  const actorId = await currentUserId();
  if (!actorId) return <Gate state="signed-out" />;
  const { data, error } = await transitionClient().rpc("my_projects", { p_actor: actorId });
  if (error) console.error("home: my_projects failed:", error.message);
  const projects = (data ?? []) as Array<{ project_id: string; name: string; is_approver: boolean }>;
  const { data: me } = await transitionClient().from("users").select("email, admitted_at").eq("id", actorId).maybeSingle();
  return (
    <main>
      <h1>CyberOS — SDD</h1>
      <p>{me?.email ?? actorId}{me?.admitted_at ? "" : " — signed in but not yet admitted; ask Stephen to admit your account."} <a href="/auth/signout">Sign out</a></p>
      <Panel title="Your projects (only those you are assigned to)">
        {projects.length === 0 ? <p>No projects assigned.</p> : <ul>{projects.map((p) => <li key={p.project_id}><Link href={`/projects/${p.project_id}`}>{p.name}</Link>{p.is_approver ? " — you are the approver" : ""}</li>)}</ul>}
      </Panel>
    </main>
  );
}

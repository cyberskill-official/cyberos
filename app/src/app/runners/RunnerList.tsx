"use client";
// The runner screens' lists and forms (T-RUN01-02; spec REQ-RUN-03 to REQ-RUN-05, REQ-RUN-07; ADR-019 point 4; DEC-248 clauses 4
// and 5). Each runner shows its state, its refusal, when it was last heard from, its current work and its spending against its
// caps. A runner paused at a cap or stopped also shows "not heard from" when the server's heard_from is false (revision v0.33,
// DEC-531). The server gives each state, heard_from and the refusal (runner_state, runner_heard_from, work_item_state,
// runner_refusal): this file does not compute them. Each action uses the shared action hook: busy until settled, one request id for each intent, the result read back from the
// server's answer and announced, and the page read again.
import { OWNER_ACCESS_ENDED_WAITS } from "@/ui/ownerAccessEnded";
import { useState } from "react";
import { useAction } from "@/ui/announce";
import { ENDED_TEXT_KEPT } from "@/ui/refusal";
import type { ApiResult } from "@/ui/api";
import { when } from "@/ui/ItemList";
import { Term } from "@/ui/Term";
import type { ModuleStates } from "@/domain/modules";
import type { Runner, RunnersView, WorkItem } from "@/app/api/v1/runners/_runners";
import { refusalWords, runnerStateWordsOf, usd, workItemStateWords, workItemWordsOf } from "./words";

/** The spending lines of a runner (REQ-RUN-05): what it spent in the UTC day and month, against the cap and the allowances that
 *  granted spending requests added. */
export function spendingLines(r: Pick<Runner, "spending" | "refused_spend">): string[] {
  const s = r.spending;
  const x = r.refused_spend;
  // the refused spending reports of the month (security review of T-RUN01-01): they do not count, and each reader of the runner sees them
  const refused = Number(x.month_count) > 0
    ? [`Refused this month: ${x.month_count} spending report${Number(x.month_count) === 1 ? "" : "s"} for ${usd(x.month_usd)}, the last ${when(x.last_at)}. They do not count against the caps or the shared budget.`]
    : [];
  const room = (cap: number | null, allowance: number) => (cap === null ? "no cap set" : Number(allowance) > 0
    ? `the cap ${usd(cap)} and ${usd(allowance)} granted` : `the cap ${usd(cap)}`);
  return [`Today (${s.day}, UTC): ${usd(s.day_usd)} of ${room(s.daily_cap_usd, s.day_allowance_usd)}`,
    `This month (${s.month}, UTC): ${usd(s.month_usd)} of ${room(s.monthly_cap_usd, s.month_allowance_usd)}`, ...refused];
}

/** The message for a settled act on a runner or a work item, from the server's answer (DEC-248 clause 4): `unchanged` says that
 *  nothing changed and gives the state the server has now. */
export function doneWords(r: ApiResult, done: string): string {
  const body = r.data as { status?: string; runner?: { state?: string; write_refusal?: string | null; heard_from?: boolean }; work_item?: { state?: string } } | null;
  if (body?.status === "unchanged") {
    const now = body.runner?.state ? runnerStateWordsOf({ state: body.runner.state, write_refusal: body.runner.write_refusal, heard_from: body.runner.heard_from }) : body.work_item?.state ? workItemStateWords(body.work_item.state) : null;
    return now ? `Nothing changed. It is now: ${now}.` : "Nothing changed.";
  }
  return done;
}

/** Each runner the person reads. `owner`: S, who alone clears a stop switch. Anyone else who reads a runner on this screen manages
 *  it (S or the approver of a project where its agent account works), so the stop switch is offered to each of them. */
export function RunnerList({ runners, owner, waits = false }: { runners: Runner[]; owner: boolean; waits?: boolean }) {
  const { run, region, busy } = useAction({ lead: "Not done: " });
  if (runners.length === 0) return <p>No runner is set for an agent account that you see.</p>;
  return (
    <div>
      {waits ? <p data-owner-waits>{OWNER_ACCESS_ENDED_WAITS}</p> : null}
      <ul data-runners>{runners.map((r) => {
        const about = { "aria-describedby": `runner-${r.id}` };
        const refusal = refusalWords(r.refusal);
        // a second refusal that stops the writes too, when the claim refusal is another one (ADR-019 point 4)
        const writeRefusal = r.write_refusal && r.write_refusal !== r.refusal ? refusalWords(r.write_refusal) : null;
        return (
          <li key={r.id} data-runner-state={r.state}>
            <span id={`runner-${r.id}`}><strong>{r.name}</strong> ({r.agent_account_name ?? "an agent account"}): {runnerStateWordsOf(r)}</span>
            {refusal ? <p data-runner-refusal={r.refusal}>Why: {refusal}</p> : null}
            {writeRefusal ? <p data-runner-write-refusal={r.write_refusal}>Writes: {writeRefusal}</p> : null}
            <p>Last heard from: {r.last_seen_at ? when(r.last_seen_at) : "never"}.</p>
            <p>AI profile: {r.profile_name ?? "none named"}{r.profile_name && !r.profile_enabled ? " (not enabled)" : ""}.</p>
            <ul data-spending>{spendingLines(r).map((l) => <li key={l}>{l}</li>)}</ul>
            {r.current_work.length > 0
              ? <ul data-current-work>{r.current_work.map((w) => <li key={w.id}>{w.task_ref}{w.light ? " (light)" : ""}: {workItemStateWords(w.state)}, lease until {when(w.lease_until)}</li>)}</ul>
              : <p>No current work.</p>}
            {r.stop_set_at === null
              ? waits ? null : <button disabled={busy} {...about} onClick={() => void run({ url: `/api/v1/runners/${r.id}/stop`, key: `runner-stop:${r.id}`, stateful: true, body: {} },
                  (x) => doneWords(x, `The stop switch of ${r.name} is set. It may not claim work or write until the organization owner clears it. It still reports that it lives and what it spends, and it keeps its work items.`))}>Set the stop switch</button>
              : <p>The stop switch is set, {when(r.stop_set_at)}.{owner ? "" : " Only the organization owner clears it."}</p>}
            {owner && r.stop_set_at !== null ? <>{" "}
              <button disabled={busy} {...about} onClick={() => void run({ url: `/api/v1/runners/${r.id}/stop/clearance`, key: `runner-stop-clearance:${r.id}`, stateful: true, body: {} },
                (x) => doneWords(x, `The stop switch of ${r.name} is cleared.`))}>Clear the stop switch</button></> : null}
          </li>);
      })}</ul>
      {region}
    </div>
  );
}

/** The body of S's set-runner call, from the form's fields. A cap that is not a number is sent as given, so the server refuses it. */
export function runnerBody(f: { agentAccount: string; name: string; profileId: string; daily: string; monthly: string; confirmed: boolean }) {
  return { agentAccount: f.agentAccount, name: f.name.trim(), profileId: f.profileId === "" ? null : f.profileId,
    dailyCapUsd: Number(f.daily), monthlyCapUsd: Number(f.monthly), providerLimitConfirmed: f.confirmed };
}

/** The profile and the caps the form starts with for an agent account: those of its runner, or empty for a new runner. So a change
 *  of a runner keeps its profile and caps unless S changes them. S removes a profile only by choosing "None". */
export function runnerFormFor(existing: Pick<Runner, "profile_id" | "daily_cap_usd" | "monthly_cap_usd"> | undefined) {
  return { profile: existing?.profile_id ?? "", daily: existing?.daily_cap_usd != null ? String(existing.daily_cap_usd) : "",
    monthly: existing?.monthly_cap_usd != null ? String(existing.monthly_cap_usd) : "" };
}

/** S sets a runner for an agent account, or changes it: its name, its profile and both caps (REQ-RUN-03, REQ-RUN-04). A profile is
 *  named only with S's confirmation that the provider's own limit on the runner's key is no higher than the daily cap.
 *  `states`: the module states that the page read, for the link to the term in help. */
export function RunnerSet({ accounts, profiles, runners, states }: Pick<RunnersView, "profiles" | "runners"> & { accounts: RunnersView["agent_accounts"]; states: ModuleStates }) {
  const { run, region, busy } = useAction({ lead: "Not set: ", ended: ENDED_TEXT_KEPT });
  const [account, setAccount] = useState(accounts[0]?.id ?? "");
  const existing = runners.find((r) => r.agent_account === account);
  const start = runnerFormFor(existing);
  const [name, setName] = useState(""); const [profile, setProfile] = useState(start.profile);
  const [daily, setDaily] = useState(start.daily); const [monthly, setMonthly] = useState(start.monthly); const [confirmed, setConfirmed] = useState(false);
  const pick = (id: string) => {
    const f = runnerFormFor(runners.find((r) => r.agent_account === id));
    setAccount(id); setName(""); setProfile(f.profile); setDaily(f.daily); setMonthly(f.monthly); setConfirmed(false);
  };
  if (accounts.length === 0) return <p>No agent account is registered. Register one on the <Term states={states}>Organization</Term> screen first.</p>;
  const shown = name || existing?.name || "";
  return (
    <div>
      <p><label>Agent account <select value={account} onChange={(e) => pick(e.target.value)}>
          {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></label>{" "}
        <label>Runner name <input value={shown} maxLength={200} onChange={(e) => setName(e.target.value)} /></label>{" "}
        <label>AI profile <select value={profile} onChange={(e) => setProfile(e.target.value)}>
          <option value="">None</option>
          {profiles.map((p) => <option key={p.id} value={p.id}>{p.name}{p.enabled ? "" : " (not enabled)"}</option>)}</select></label></p>
      <p><label>Daily cap in USD <input type="number" min="0" step="0.01" value={daily} placeholder={existing?.daily_cap_usd != null ? `now ${existing.daily_cap_usd}` : undefined} onChange={(e) => setDaily(e.target.value)} /></label>{" "}
        <label>Monthly cap in USD <input type="number" min="0" step="0.01" value={monthly} placeholder={existing?.monthly_cap_usd != null ? `now ${existing.monthly_cap_usd}` : undefined} onChange={(e) => setMonthly(e.target.value)} /></label></p>
      {profile !== "" ? <p><label><input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} /> I confirm that the
        provider&apos;s own spending limit on this runner&apos;s key is no higher than the daily cap.</label></p> : null}
      <button disabled={busy || !account || !shown.trim() || daily === "" || monthly === "" || (profile !== "" && !confirmed)}
        onClick={() => void run({ url: "/api/v1/runners", key: "runner-register", body: runnerBody({ agentAccount: account, name: shown, profileId: profile, daily, monthly, confirmed }) },
          (x) => (x.data as { status?: string } | null)?.status === "created" ? `The runner ${shown.trim()} is set.` : `The runner ${shown.trim()} is changed.`,
          { onOk: () => { setName(""); setConfirmed(false); } })}>{existing ? "Change the runner" : "Set the runner"}</button>
      {region}
    </div>
  );
}

/** The body of the make-work-item call, from the form's fields. */
export function workItemBody(f: { projectId: string; agentAccount: string; repository: string; baseBranch: string; taskRef: string; instructions: string; light: boolean }) {
  return { projectId: f.projectId, agentAccount: f.agentAccount, repository: f.repository.trim(), baseBranch: f.baseBranch.trim(),
    taskRef: f.taskRef.trim(), instructions: f.instructions.trim(), light: f.light };
}

/** S or a project's approver makes a work item for an agent account that is a current member of the project (REQ-RUN-07). */
export function WorkItemForm({ projects }: { projects: RunnersView["projects"] }) {
  const { run, region, busy } = useAction({ lead: "Not made: ", ended: ENDED_TEXT_KEPT });
  const [projectId, setProjectId] = useState(projects[0]?.id ?? "");
  const project = projects.find((p) => p.id === projectId) ?? projects[0];
  const [account, setAccount] = useState("");
  const accountId = project?.agent_accounts.some((a) => a.id === account) ? account : project?.agent_accounts[0]?.id ?? "";
  const [repository, setRepository] = useState(""); const [baseBranch, setBaseBranch] = useState("main");
  const [taskRef, setTaskRef] = useState(""); const [instructions, setInstructions] = useState(""); const [light, setLight] = useState(false);
  if (!project) return null;
  const ready = accountId !== "" && repository.trim() !== "" && baseBranch.trim() !== "" && taskRef.trim() !== "" && instructions.trim() !== "";
  return (
    <div>
      <p><label>Project <select value={project.id} onChange={(e) => setProjectId(e.target.value)}>
          {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>{" "}
        {project.agent_accounts.length === 0 ? <span>No agent account is a member of this project.</span>
          : <label>Agent account <select value={accountId} onChange={(e) => setAccount(e.target.value)}>
              {project.agent_accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></label>}</p>
      <p><label>Repository <input value={repository} maxLength={200} onChange={(e) => setRepository(e.target.value)} /></label>{" "}
        <label>Base branch <input value={baseBranch} maxLength={200} onChange={(e) => setBaseBranch(e.target.value)} /></label>{" "}
        <label>Approved task <input value={taskRef} maxLength={200} onChange={(e) => setTaskRef(e.target.value)} /></label></p>
      <p><label>Instructions <textarea value={instructions} maxLength={16000} onChange={(e) => setInstructions(e.target.value)} /></label></p>
      <p><label><input type="checkbox" checked={light} onChange={(e) => setLight(e.target.checked)} /> Light: a runner may take it while it
        holds a heavy work item</label></p>
      <button disabled={busy || !ready} onClick={() => void run({ url: "/api/v1/work-items", key: "work-item-create",
        body: workItemBody({ projectId: project.id, agentAccount: accountId, repository, baseBranch, taskRef, instructions, light }) },
        `The work item for ${taskRef.trim()} is queued.`, { onOk: () => { setTaskRef(""); setInstructions(""); } })}>Make the work item</button>
      {region}
    </div>
  );
}

/** The work items the person reads, newest first. A work item that is not done or stopped offers the stop control: on this screen
 *  only S and the project's approver read work items, and each of them stops one. */
export function WorkItemList({ items, projects, runners = [], waits = false }: { items: WorkItem[]; projects: RunnersView["projects"]; runners?: Pick<Runner, "id" | "state">[]; waits?: boolean }) {
  const { run, region, busy } = useAction({ lead: "Not stopped: " });
  if (items.length === 0) return <p>No work item that you see.</p>;
  const projectName = (id: string) => projects.find((p) => p.id === id)?.name ?? "a project";
  // the server's state of the runner that holds the item (state audit L-4 of the v0.33 code); the screen computes nothing
  const runnerStateOf = (id: string | null | undefined) => runners.find((r) => r.id === id)?.state ?? null;
  return (
    <div>
      {waits ? <p data-owner-waits>{OWNER_ACCESS_ENDED_WAITS}</p> : null}
      <ul data-work-items>{items.map((w) => (
        <li key={w.id} data-work-item-state={w.state}>
          <span id={`work-${w.id}`}><strong>{w.task_ref}</strong>{w.light ? " (light)" : ""} in {projectName(w.project_id)}, for {w.agent_account_name ?? "an agent account"}: {workItemWordsOf(w, runnerStateOf(w.claimed_by))}</span>
          <p>{w.repository}, from {w.base_branch}. Made {when(w.created_at)}.</p>
          {w.progress ? <p>Progress: {w.progress}</p> : null}
          {!waits && w.state !== "done" && w.state !== "stopped" ? <button disabled={busy} aria-describedby={`work-${w.id}`}
            onClick={() => void run({ url: `/api/v1/work-items/${w.id}/stop`, key: `work-item-stop:${w.id}`, body: {} },
              (x) => doneWords(x, `The work item ${w.task_ref} is stopped. Its runner no longer holds it.`))}>Stop this work item</button> : null}
        </li>))}</ul>
      {region}
    </div>
  );
}

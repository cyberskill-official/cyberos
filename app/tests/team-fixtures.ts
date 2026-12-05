// Fixtures of the team-size suites (T-TEAM01-03; ADR-013): a project whose approver is appointed by S and whose other members are
// given, a package created after them, a ready revision with its contribution, the independent review with its bound report, a
// member's review, a C-11 override and the verdict's label. tests/db.ts's seed is untouched. Synthetic, low-entropy data only.
import { randomUUID } from "node:crypto";
import { U, type Db } from "./db";
import type { TeamLabel } from "@/domain/team";
import { overrideByAct } from "./god-override-step";

export const rid = () => randomUUID();
export function teamFixtures(getDb: () => Db) {
  const q = async <T = Record<string, unknown>>(sql: string, p: unknown[] = []) => (await getDb().query<T>(sql, p)).rows;
  const one = async <T = Record<string, unknown>>(sql: string, p: unknown[] = []) => (await q<T>(sql, p))[0];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- the jsonb answer of a transition function; the tests read its documented fields
  const rpc = async (fn: string, args: unknown[]) => (await one<{ r: any }>(`select ${fn}(${args.map((_, i) => `$${i + 1}`).join(",")}) as r`, args)).r;
  let n = 0; let blob = 0;
  const f = {
    q, one, rpc,
    async person(display: string | null = null): Promise<string> {
      const id = randomUUID();
      await q(`insert into users (id, email, display_name, admitted_at) values ($1, $2, $3, now())`, [id, `team${++n}.synthetic@example.test`, display]);
      return id;
    },
    /** A project with `approver` appointed by S and `others` as members, and one package created after them. */
    async project(approver: string, others: string[] = []) {
      const project = (await one<{ id: string }>(`insert into projects (name, created_by) values ('Team', $1) returning id`, [U.stephen])).id;
      await rpc("appoint_approver", [project, approver, U.stephen, rid()]);
      for (const o of others) await q(`insert into memberships (project_id, user_id, created_by) values ($1, $2, $3)`, [project, o, U.stephen]);
      const pkg = (await rpc("create_package", [project, "Team package", approver, rid()])).package_id as string;
      return { project, pkg };
    },
    /** A revision contributed by `contributor`, ready unless `ready` is false. */
    async revision(pkg: string, contributor: string, o: { predecessor?: string | null; ready?: boolean; declare?: boolean } = {}) {
      const content = JSON.stringify({ spec_set: { title: `t${++n}`, text: "t" }, policy_version: "CONST-SDD-001 v0.3", adr_refs: [], plan: { text: "p" },
        tasks: [{ id: "T-1", title: "t" }], criteria: [{ id: "AC-1", text: "c", check: "team.test" }] });
      const r = await rpc("create_revision", [pkg, o.predecessor ?? null, content, contributor, rid()]);
      if (o.declare !== false) await rpc("declare_contribution", [r.revision_id, contributor, "authored", null, contributor, rid()]);
      if (o.ready !== false) await rpc("mark_ready", [r.revision_id, r.content_sha256, contributor, rid()]);
      return { id: r.revision_id as string, sha: r.content_sha256 as string };
    },
    /** An independent review of the exact revision, its report uploaded and bound to the project. */
    async independentReview(project: string, rev: { id: string; sha: string }, approver: string, identity = "Reviewer Bot 2.1", kind: "revision" | "delivery" = "revision") {
      const sha = (++blob).toString(16).padStart(64, "0");
      await q(`insert into objects (sha256, size_bytes, mime, storage_path, created_by) values ($1, 10, 'text/plain', 'evidence/x', $2) on conflict do nothing`, [sha, approver]);
      await q(`insert into object_bindings (sha256, project_id, created_by) values ($1, $2, $3)`, [sha, project, approver]);
      const up = (await one<{ id: string }>(`insert into object_uploads (project_id, sha256, size_bytes, mime, storage_path, status, request_id, created_by, bound_at)
        values ($1, $2, 10, 'text/plain', 'evidence/x', 'bound', $3, $4, now()) returning id`, [project, sha, rid(), approver])).id;
      return (await rpc("record_independent_review", [kind, rev.id, rev.sha, "agent", identity, `the whole ${kind}`, up, approver, rid()])).independent_review_id as string;
    },
    review: (rev: { id: string; sha: string }, reviewer: string) => rpc("record_review", [rev.id, rev.sha, "the whole revision", "[]", 0, reviewer, rid()]),
    /** A C-11 (or other) override on the exact revision by `holder`, made a GOD holder if not yet. */
    async override(project: string, rev: { id: string; sha: string }, holder: string, rule = "C-11") {
      await q(`insert into god_holders (user_id, granted_by) select $1, $2 where not exists (select 1 from god_holders where user_id = $1 and effective_to is null)`, [holder, U.stephen]);
      return (await overrideByAct(rpc, [project, rule, "revision", rev.id, rev.sha, `test: ${rule}`, holder, rid()])).override_id as string;
    },
    approve: (rev: { id: string; sha: string }, actor: string, override: string | null = null) => rpc("gate1_approve", [rev.id, rev.sha, actor, rid(), override]),
    label: async (decision: string) => (await one<{ l: TeamLabel | null }>(`select team_label as l from decisions where id = $1`, [decision])).l,
    setting: (required: boolean) => rpc("set_full_separation", [required, U.stephen, rid()]),
    sorted: (ids: string[]) => [...ids].sort(),

    // ---- Gate 2 (T-TEAM01-04) ----
    /** S designates the evidence reviewer. */
    designate: async (project: string, user: string) => {
      // PGlite's clock ticks in milliseconds and the designation intervals are [from, to): without the wait, a proof recorded in the
      // same millisecond would be attributed to the incoming evidence reviewer (PR #617 review L-1, team-proof-views-flake)
      await new Promise((r) => setTimeout(r, 2));
      return rpc("designate_evidence_reviewer", [project, user, U.stephen, rid()]);
    },
    /** A delivery version of the package's current approved revision, submitted by `submitter`, `declared` its contributors (members),
     *  naming `runs`; `delivery` adds a version. One criterion, AC-1, with passing evidence. */
    async submit(pkg: string, rev: { id: string; sha: string }, submitter: string, o: { declared?: string[]; runs?: string[]; output?: string; delivery?: string } = {}) {
      const s = await rpc("submit_delivery", [pkg, o.delivery ?? null, o.delivery ? null : `Delivery ${++n}`, rev.id, rev.sha, o.output ?? "commit G", null, "Claude Code",
        JSON.stringify((o.declared ?? [submitter]).map((h) => ({ human_id: h, role: "contributor" }))), JSON.stringify([{ criterion_id: "AC-1", result: "pass", summary: "ok" }]),
        null, submitter, rid(), JSON.stringify(o.runs ?? [])]);
      return { id: s.submission_id as string, sha: s.content_sha256 as string, delivery: s.delivery_id as string };
    },
    assess: (sub: { id: string; sha: string }, actor: string, verdict = "satisfied") => rpc("record_assessment", [sub.id, sub.sha, "AC-1", verdict, "AC-1 checked", actor, rid()]),
    deliveryReview: (sub: { id: string; sha: string }, reviewer: string) => rpc("record_submission_review", [sub.id, sub.sha, "the whole delivery", reviewer, rid()]),
    async deliveryOverride(project: string, sub: { id: string; sha: string }, holder: string, rule = "C-11") {
      await q(`insert into god_holders (user_id, granted_by) select $1, $2 where not exists (select 1 from god_holders where user_id = $1 and effective_to is null)`, [holder, U.stephen]);
      return (await overrideByAct(rpc, [project, rule, "delivery", sub.id, sub.sha, `test: ${rule}`, holder, rid()])).override_id as string;
    },
    /** Gate 2 with generated scope stated: not applicable, or applicable with the contract and the cited run. */
    async accept(sub: { id: string; sha: string }, actor: string, o: { override?: string | null; contract?: string; run?: string } = {}) {
      const project = (await one<{ p: string }>(`select project_id as p from submissions where id = $1`, [sub.id])).p;
      const version = await rpc("coverage_inventory_version", [project]);
      const gs = o.run ? { applies: true, changed_units: ["app/src/gen/a.ts"], coverage_version: version, contract_id: o.contract, run_manifest_id: o.run }
        : { applies: false, changed_units: ["app/src/hand.ts"], coverage_version: version };
      return rpc("gate2_accept", [sub.id, sub.sha, actor, rid(), o.override ?? null, JSON.stringify(gs)]);
    },
    /** Generated scope: the unit app/src/gen classified generated by the approver, and a contract bound by them to the revision. */
    async generated(project: string, rev: { id: string }, approver: string) {
      await rpc("record_coverage_unit", [project, "app/src/gen", "generated", "generated scope", "{}", "eligible", approver, rid()]);
      return rpc("create_generation_contract", [project, rev.id, `gen-${++n}`, "e".repeat(64), "[]", JSON.stringify({ lockfile_sha256: "c".repeat(64) }), "{}", "[]",
        JSON.stringify([{ check: "c", criterion: "AC-1" }]), approver, rid()]) as Promise<{ contract_id: string; contract_sha256: string }>;
    },
    /** A clean regeneration run of the contract for the revision, output "commit G", recorded by `creator`. */
    run: async (k: { contract_id: string; contract_sha256: string }, rev: { sha: string }, creator: string) =>
      (await rpc("record_run_manifest", [k.contract_id, k.contract_sha256, "clean-regeneration", JSON.stringify({ package: rev.sha }), "{}", "[]", "{}", "regenerate", "ws-1", "{}",
        "commit G", JSON.stringify({ "app/src/gen/a.ts": "a".repeat(64) }), JSON.stringify([{ check: "c", criterion: "AC-1", outcome: "pass", evidence: "r.json" }]), "[]", "[]", creator, rid()])).run_manifest_id as string,
    prove: (run: string, actor: string, verdict = "pass") => rpc("record_proof", [run, verdict, "re-ran the checks", "[]", actor, rid()]),
    counted: async (run: string, sub: { id: string }) => (await one<{ c: string | null }>(`select counted_proof($1, $2) as c`, [run, sub.id])).c,
    /** The generated-scope proof's blockers for the version and run (generated_scope_proof, unchanged by 0126). */
    proofBlockers: async (sub: { id: string }, k: { contract_id: string }, run: string) =>
      (await one<{ b: { blockers: string[] } }>(`select generated_scope_proof($1, array['app/src/gen/a.ts'], $2, $3) as b`, [sub.id, k.contract_id, run])).b.blockers,
    count: async (sql: string, p: unknown[] = []) => (await one<{ n: number }>(`select count(*)::int as n from ${sql}`, p)).n,
  };
  return f;
}

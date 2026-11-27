// Fixtures of the team-size suites (T-TEAM01-03; ADR-013): a project whose approver is appointed by S and whose other members are
// given, a package created after them, a ready revision with its contribution, the independent review with its bound report, a
// member's review, a C-11 override and the verdict's label. tests/db.ts's seed is untouched. Synthetic, low-entropy data only.
import { randomUUID } from "node:crypto";
import { U, type Db } from "./db";
import type { TeamLabel } from "@/domain/team";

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
    async independentReview(project: string, rev: { id: string; sha: string }, approver: string, identity = "Reviewer Bot 2.1") {
      const sha = (++blob).toString(16).padStart(64, "0");
      await q(`insert into objects (sha256, size_bytes, mime, storage_path, created_by) values ($1, 10, 'text/plain', 'evidence/x', $2) on conflict do nothing`, [sha, approver]);
      await q(`insert into object_bindings (sha256, project_id, created_by) values ($1, $2, $3)`, [sha, project, approver]);
      const up = (await one<{ id: string }>(`insert into object_uploads (project_id, sha256, size_bytes, mime, storage_path, status, request_id, created_by, bound_at)
        values ($1, $2, 10, 'text/plain', 'evidence/x', 'bound', $3, $4, now()) returning id`, [project, sha, rid(), approver])).id;
      return (await rpc("record_independent_review", ["revision", rev.id, rev.sha, "agent", identity, "the whole revision", up, approver, rid()])).independent_review_id as string;
    },
    review: (rev: { id: string; sha: string }, reviewer: string) => rpc("record_review", [rev.id, rev.sha, "the whole revision", "[]", 0, reviewer, rid()]),
    /** A C-11 (or other) override on the exact revision by `holder`, made a GOD holder if not yet. */
    async override(project: string, rev: { id: string; sha: string }, holder: string, rule = "C-11") {
      await q(`insert into god_holders (user_id, granted_by) select $1, $2 where not exists (select 1 from god_holders where user_id = $1 and effective_to is null)`, [holder, U.stephen]);
      return (await rpc("record_override", [project, rule, "revision", rev.id, rev.sha, `test: ${rule}`, holder, rid()])).override_id as string;
    },
    approve: (rev: { id: string; sha: string }, actor: string, override: string | null = null) => rpc("gate1_approve", [rev.id, rev.sha, actor, rid(), override]),
    label: async (decision: string) => (await one<{ l: TeamLabel | null }>(`select team_label as l from decisions where id = $1`, [decision])).l,
    setting: (required: boolean) => rpc("set_full_separation", [required, U.stephen, rid()]),
    sorted: (ids: string[]) => [...ids].sort(),
  };
  return f;
}

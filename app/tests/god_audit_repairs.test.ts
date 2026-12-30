// The repairs of the state audit of GOD (T-GOD03-09; DEC-248 clauses 1 to 4; migration god_audit_repairs): each state has one test, on
// the real functions and the rendered screens. Security-sensitive: access rights.
import { describe, it, expect, beforeAll, vi } from "vitest";
import { createHash, randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { ReactElement } from "react";
import { as, boot, serverMock, state } from "./api/_harness";
import { withSessionCode } from "./_session_code";
import { openLocalAt, seed, U, withRollback, type Db } from "./db";
vi.mock("@/db/server", () => serverMock());
vi.mock("next/navigation", async (orig) => ({ ...(await orig<object>()), useRouter: () => ({ refresh: () => undefined, push: () => undefined }) }));
import AdminPage from "@/app/admin/page";
import DevicesPage from "@/app/devices/page";
import GodActPage from "@/app/god/acts/[actId]/page";
import KeysPage from "@/app/keys/page";
import { ACT_APPROVAL_STATE_TEXT, ACT_STATE_TEXT, actStateText } from "@/app/god/statement";
import { GOD_STANDING_RISKS } from "@/domain/god";
import { MODULES } from "@/domain/modules";

const { renderToStaticMarkup } = createRequire(import.meta.url)("react-dom/server") as { renderToStaticMarkup: (el: ReactElement) => string };
const text = (h: string) => h.replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&");
const q = <T = Record<string, unknown>>(sql: string, p: unknown[] = []) => state.db!.query<T>(sql, p).then((r) => r.rows);
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the jsonb answer of a transition function
const rpc = async (fn: string, args: unknown[]): Promise<any> => (await q<{ r: unknown }>(`select ${fn}(${args.map((_, i) => `$${i + 1}`).join(",")}) as r`, args))[0].r;
const rid = () => randomUUID();
const sha = (t: string) => createHash("sha256").update(t, "utf8").digest("hex");
const later = (ms: number) => new Date(Date.now() + ms).toISOString();
const person = async (name: string) => { const id = rid(); await q(`insert into users (id, email, display_name, admitted_at, admitted_by) values ($1, $2, $3, now(), $4)`, [id, `${id.slice(0, 8)}@example.test`, name, U.stephen]); return id; };
const email = async (id: string) => (await q<{ email: string }>(`select email from users where id = $1`, [id]))[0].email;
const agent = async (unattended = false, answerable: string = U.stephen) =>
  (await rpc("register_service_identity", ["Agent", answerable, unattended, "job", later(86_400_000), sha(rid()), U.stephen, rid(), "session"])).identity_id as string;
const token = async (identity: string, by: string = U.stephen) => (await rpc("create_direction_token", [identity, "session-1", later(3_600_000), sha(rid()), by, rid()])).token_id as string;
const propose = async (op: string, codes: string[], kind: string, id: string, args: object, who: string, direction: [string, string] | [null, null] = [null, null]) => {
  const [{ s }] = await q<{ s: string }>(`select god_act_subject_sha256($1, $2, $3, god_operation_input($1, $4::jsonb, $3)) as s`, [op, kind, id, JSON.stringify(args)]);
  return rpc("propose_god_act", [op, JSON.stringify(await withSessionCode(q, op, codes, kind, id, args, who)), kind, id, s, JSON.stringify(args), ...direction, who, rid()]);
};
const change = async (kind: string, id: string, fields: object, who: string, more: string[] = []) => {
  const p = await propose("god_change", id === U.stephen ? ["god:not_owner", "core:person_is_approver", "core:person_is_evidence_reviewer", "core:person_is_answerable"] : ["god:not_owner", ...more], kind, id, { p_fields: fields }, who);
  expect(await rpc("approve_god_act", [p.act_id, p.statement_sha256, who, rid()])).toMatchObject({ status: "applied" });
  return p.act_id as string;
};
async function refused(fn: () => Promise<unknown>): Promise<string> {
  await state.db!.exec("savepoint r");
  try { await fn(); } catch (e) { await state.db!.exec("rollback to savepoint r"); return (e as Error).message; }
  await state.db!.exec("release savepoint r"); throw new Error("expected a refusal");
}
const admin = async () => { as(U.stephen); return text(renderToStaticMarkup(await AdminPage({ searchParams: Promise.resolve({}) }))); };
const actPage = async (id: string, who: string) => { as(who); return text(renderToStaticMarkup(await GodActPage({ params: Promise.resolve({ actId: id }) }))); };
const decisions = (id: string) => q(`select actor_id, email, request_id, reason, decided_at from installation_decisions where method = 'admission-ended' and subject_user = $1 order by decided_at, id`, [id]);
const GONE = { admitted_at: null };
const inTx = (f: () => Promise<void>) => () => withRollback(state.db!, f);
let holder: string;

beforeAll(async () => { await boot(); holder = await person("Holder Person"); await rpc("grant_god", [holder, U.stephen, rid()]); }, 120_000);

describe("M-1: an admission that a GOD change ended is ended, not waiting (REQ-KEY-09)", () => {
  it("the act writes one decision with its holder, its run request and the address after the change, and the screen offers a new admission", inTx(async () => {
    const x = await person("Person X"); const y = await person("Person Y");
    const id = await change("users", x, { ...GONE, email: "moved.x@example.test" }, holder); await change("users", y, { display_name: "Other name" }, holder);
    const [{ run }] = await q<{ run: string }>(`select run_request_id as run from god_acts where id = $1`, [id]);
    expect(await decisions(x)).toEqual([{ actor_id: holder, email: "moved.x@example.test", request_id: run, reason: `Ended by the GOD act ${id} (god_change).`, decided_at: expect.anything() }]);
    expect(await decisions(y)).toEqual([]);   // a change of another field ends nothing
    const html = await admin();
    expect(html).toMatch(/moved\.x@example\.test <small>admission ended [^<]+<\/small> <button aria-label="Admit moved\.x@example\.test again"[^>]*>Admit this person again</);
    expect(html).toContain("<p>One person waits for admission. The admission of one person ended.</p>");
  }));
  it("an end after a new admission is a second decision; an end_admission act writes one, not two", inTx(async () => {
    const w = rid(); await q(`insert into users (id, email) values ($1, 'waits@example.test')`, [w]); await change("users", w, GONE, holder); expect(await decisions(w)).toEqual([]);   // this person only waited
    const x = await person("Person X"); await rpc("end_admission", [x, "left", U.stephen, rid()]); await rpc("admit_user", [x, await email(x), U.stephen, rid()]);
    await change("users", x, GONE, holder); expect((await decisions(x)).map((d) => d.actor_id).sort()).toEqual([U.stephen, holder].sort());
    const y = await person("Person Y"); const p = await propose("end_admission", ["core:not_owner", "channel:approval_needs_session"], "users", y, { p_reason: "left" }, holder);
    expect(await rpc("approve_god_act", [p.act_id, p.statement_sha256, holder, rid()])).toMatchObject({ status: "applied" }); expect(await decisions(y)).toHaveLength(1);
  }));
  it("the migration writes the decision of each earlier act that the records prove, at the time of the act, and no other", async () => {
    const dir = join(process.cwd(), "supabase/migrations"); const files = readdirSync(dir).sort(); const at = files.findIndex((f) => f.endsWith("_god_audit_repairs.sql"));
    const old = await openLocalAt(files[at - 1].slice(0, 4)); const now = state.db;
    try {
      state.db = old as unknown as Db; await seed(state.db); const by = await person("Holder Person"); await rpc("grant_god", [by, U.stephen, rid()]);
      const waits = async () => { const id = rid(); await q(`insert into users (id, email, display_name) values ($1, $2, 'A person')`, [id, `${id.slice(0, 8)}@example.test`]); return id; };
      const admit = async (id: string) => { await rpc("admit_user", [id, await email(id), U.stephen, rid()]); return id; };
      const end = async (id: string) => rpc("end_admission", [id, "left", U.stephen, rid()]);
      // first_owner and recover_owner log the person as the actor, and need a new installation or a recovery: the log row is made here
      for (const fn of ["first_owner(uuid,uuid,text)", "recover_owner(uuid,uuid,text)"])
        expect((await q<{ d: string }>(`select pg_get_functiondef($1::regprocedure) as d`, [fn]))[0].d).toContain(`log_and_return(p_request_id, '${fn.split("(")[0]}', p_actor`);
      const logged = async (fn: string) => { const id = await person(fn); await q(`insert into request_log (request_id, operation, actor_id, response) values ($1, $2, $3, '{}')`, [rid(), fn, id]); return id; };
      const member = await admit(await waits()); const first = await logged("first_owner"); const recovered = await logged("recover_owner"); const again = await admit(await waits());
      const want = [[member, await change("users", member, GONE, by)], [first, await change("users", first, GONE, by)], [recovered, await change("users", recovered, GONE, by)], [again, await change("users", again, GONE, by)]];
      await change("users", again, GONE, by);   // nothing was left to end
      await admit(again); want.push([again, await change("users", again, GONE, by)]);
      // a deleted person who signed in again has a row for the decision; the delete was the end
      const gone = await admit(await waits()); const address = await email(gone); const d = await propose("god_delete", ["god:not_owner", "core:record_immutable"], "users", gone, {}, by);
      expect(await rpc("approve_god_act", [d.act_id, d.statement_sha256, by, rid()])).toMatchObject({ status: "applied" });
      await q(`insert into users (id, email) values ($1, $2)`, [gone, address]); want.push([gone, d.act_id]);
      // no decision: a person who only waited, one with no admission in the log, one that a GOD change admitted again, one whose
      // admission end_admission had ended, one that end_admission ended later too, and a change of another field
      const waited = await waits(); await change("users", waited, GONE, by);
      await change("users", await person("No proof"), GONE, by);
      const byGod = await admit(await waits()); await end(byGod); await change("users", byGod, { admitted_at: "2026-01-01T00:00:00Z", admitted_by: by }, by); await change("users", byGod, GONE, by);
      const twice = await admit(await waits()); await end(twice); await change("users", twice, GONE, by);
      const later = await admit(await waits()); await change("users", later, GONE, by); await admit(later); await end(later);
      await change("users", await admit(await waits()), { display_name: "Kept" }, by);
      await old.exec(readFileSync(join(dir, files[at]), "utf8"));
      const made = await q<{ who: string; act: string; same: boolean }>(`select d.subject_user as who, a.id as act, d.decided_at = a.decided_at and d.actor_id = a.holder and d.reason = 'Ended by the GOD act ' || a.id || ' (' || a.operation || ').' as same
        from installation_decisions d join god_acts a on a.run_request_id = d.request_id where d.method = 'admission-ended'`);
      expect(made.map((m) => [m.who, m.act, m.same]).sort()).toEqual(want.map((w) => [...w, true]).sort());
      expect(await q(`select 1 from pg_proc where proname = 'v0272_patch'`)).toEqual([]);
    } finally { state.db = now; await old.close(); }
  }, 120_000);
});

describe("M-4: an approver who is not admitted reads why, on the screen and in the refusal", () => {
  it("the owner's own act: the state, the line, no approve control and the reason; for another reader the state is not_approver", inTx(async () => {
    const p = await propose("set_notice_setting", ["C-26"], "users", U.stephen, { p_on: true }, U.stephen);
    const seen = async (who: string) => { const v = await rpc("god_act_view", [p.act_id, who]); return [v.approval_state, v.can_approve]; };
    expect(await seen(U.stephen)).toEqual(["waits", true]); expect(await actPage(p.act_id, U.stephen)).not.toContain(ACT_APPROVAL_STATE_TEXT.approver_not_admitted!);
    await change("users", U.stephen, GONE, holder);
    expect(await seen(U.stephen)).toEqual(["approver_not_admitted", false]);
    expect((await q<{ s: string }>(`select god_act_approval_state(a, $2) as s from god_acts a where id = $1`, [p.act_id, holder]))[0].s).toBe("not_approver");
    const html = await actPage(p.act_id, U.stephen);
    expect(html).toContain(ACT_APPROVAL_STATE_TEXT.approver_not_admitted!); expect(html).toContain("Cancel the act"); expect(html).not.toContain("Approve this statement and run the act");
    expect(await refused(() => rpc("approve_god_act", [p.act_id, p.statement_sha256, U.stephen, rid()]))).toMatch(/^ERR_FORBIDDEN: \[god:statement_not_approved\] .* Its approver is not admitted now: the organization owner admits themselves again on the Organization screen\.$/);
  }));
  it("a person who directs an agent: the token is the reason, because a new admission does not make it valid again", inTx(async () => {
    const x = await person("Person X"); const a = await agent(false, x); await rpc("grant_god", [a, "The agent may act.", U.stephen, rid(), "session"]); const t = await token(a, x);
    const [{ hash }] = await q<{ hash: string }>(`select token_sha256 as hash from god_direction_tokens where id = $1`, [t]);
    const p = await propose("god_change", ["god:not_owner"], "users", holder, { p_fields: { display_name: "By the agent" } }, a, [hash, "session-1"]);
    await rpc("set_answerable_person", [a, U.stephen, U.stephen, rid()]); await rpc("end_admission", [x, "left", U.stephen, rid()]);
    expect((await rpc("god_act_view", [p.act_id, x])).approval_state).toBe("token_not_valid");
    expect(await refused(() => rpc("approve_god_act", [p.act_id, p.statement_sha256, x, rid()]))).toMatch(/\[god:direction_missing\] .*the direction token is revoked$/);
  }));
});

describe("L-1: the screen of an unattended act says that the standing statement covers it", () => {
  it("applied at once: its own line; an act that a person approved keeps the other line", inTx(async () => {
    const a = await agent(true); await rpc("grant_god", [a, `The agent may act alone.\n\n- ${GOD_STANDING_RISKS.lockOut}\n- ${GOD_STANDING_RISKS.auditLoss}`, U.stephen, rid(), "session"]);
    const p = await propose("god_change", ["god:not_owner"], "users", holder, { p_fields: { display_name: "By the agent" } }, a); expect(p.state).toBe("applied");
    const html = await actPage(p.act_id, U.stephen);
    expect(html).toContain("Applied at once under the standing statement of the agent's override right, and its entry is in the override record."); expect(html).not.toContain(ACT_STATE_TEXT.applied);
    expect(await actPage(await change("users", await person("Other"), { display_name: "Other name" }, holder), holder)).toContain(ACT_STATE_TEXT.applied);
    expect(actStateText({ state: "proposed", unattended: true })).toBe(ACT_STATE_TEXT.proposed);
  }));
});

describe("L-3: one function says who reads the GOD record", () => {
  it("god_notice_people and god_reads_record ask god_record_reader; the other channels have no owner's read", inTx(async () => {
    const def = async (f: string) => (await q<{ d: string }>(`select pg_get_functiondef($1::regprocedure) as d`, [f]))[0].d;
    const d = await def("god_notice_people(timestamptz)"); expect(d).toContain("'reads_record', god_record_reader(u.id)"); expect(d).not.toMatch(/is_current_god|is_org_admin/);
    expect(await def("god_reads_record(uuid,text)")).toContain("then god_record_reader(p_actor)");
    const reads = async (who: string | null) => { const out: boolean[] = []; for (const c of ["session", "agent", "cli", null]) out.push(await rpc("god_reads_record", [who, c])); return out; };
    const x = await person("Person X"); expect(await reads(x)).toEqual([false, false, false, false]); expect(await reads(null)).toEqual([false, false, false, false]);
    expect(await reads(holder)).toEqual([true, true, false, false]);
    // the owner without the override right reads in the session only
    await q(`update org_admins set god_revoked_at = now() where user_id = $1`, [U.stephen]); await q(`update god_holders set effective_to = now() where user_id = $1`, [U.stephen]);
    expect(await reads(U.stephen)).toEqual([true, false, false, false]);
  }));
});

describe("L-4: a direction token does not direct an agent that runs unattended", () => {
  it("the token is not valid, its act is not approved, and the owner sees the token and cancels the act; when the agent is directed again, the token is valid", inTx(async () => {
    const a = await agent(); await rpc("grant_god", [a, "The agent may act.", U.stephen, rid(), "session"]); const t = await token(a);
    const tokenState = async () => (await q<{ s: string }>(`select direction_token_state($1) as s`, [t]))[0].s;
    const [{ hash }] = await q<{ hash: string }>(`select token_sha256 as hash from god_direction_tokens where id = $1`, [t]);
    const p = await propose("god_change", ["god:not_owner"], "users", holder, { p_fields: { display_name: "By the agent" } }, a, [hash, "session-1"]);
    expect(await tokenState()).toBe("valid");
    await change("service_identities", a, { unattended: true }, holder, ["agent:agent_unattended"]);
    expect(await tokenState()).toBe("not_directable");
    expect(await refused(() => rpc("approve_god_act", [p.act_id, p.statement_sha256, U.stephen, rid()]))).toMatch(/\[god:direction_missing\] .*the direction token is not_directable$/);
    const html = await admin(); expect(html).toContain('data-token-state="not_directable"'); expect(html).toContain(`data-waiting-act="${p.act_id}"`);
    expect(await refused(() => token(a))).toMatch(/\[god:identity_unattended\]/);   // the answer of the write stays
    await change("service_identities", a, { unattended: false }, holder); expect(await tokenState()).toBe("valid");
    await change("service_identities", a, { unattended: true }, holder, ["agent:agent_unattended"]);
    expect(await rpc("cancel_god_act", [p.act_id, U.stephen, rid()])).toMatchObject({ status: "cancelled" });
  }));
});

describe("L-5: one function gives the expiry of a pairing code (0269 has the function that says if a code is open)", () => {
  it("create_pairing_code takes the time from pairing_code_expiry, and the answer to the person agrees", inTx(async () => {
    const [{ d }] = await q<{ d: string }>(`select pg_get_functiondef('create_pairing_code(uuid,uuid,text)'::regprocedure) as d`);
    expect(d).toContain("pairing_code_expiry(now())"); expect(d).not.toContain("interval");
    const x = await person("Person X"); const { expires_in_seconds } = await rpc("create_pairing_code", [x, rid()]);
    expect((await q(`select extract(epoch from expires_at - now())::int as s from pairing_codes where user_id = $1`, [x]))[0]).toEqual({ s: expires_in_seconds });
  }));
});

describe("L-6: the tool text of the cancellation says who cancels what", () => {
  it("names a proposed act, its holder, its approver, and the two cases of the organization owner", () => {
    const t = MODULES.flatMap((m) => m.tools ?? []).find((x) => x.name === "god_act_cancel")!.summary;
    expect(t).toBe("Cancels a proposed GOD act: its holder, its approver, or the organization owner when its token or its holding is no longer valid.");
  });
});

describe("L-2 and L-8: what the guides say", () => {
  const guide = (f: string) => readFileSync(join(process.cwd(), "..", "docs", "guide", f), "utf8");
  it("the alert counts the act of a deleted row (ADR-012 point 8), and a restore brings back tokens and admissions", () => {
    expect(guide("operator.md")).toContain("It also counts each act whose own row a later GOD act deleted, because that row says if the act was unattended.");
    const step = guide("operator.md").split("\n").find((l) => l.startsWith("5. The restored database has the state of the time before the act."))!;
    const restore = guide("org-admin.md").split("\n").find((l) => l.startsWith("- **A restore loses data.**"))!;
    for (const l of [step, restore]) for (const w of ["direction token", 'press "Revoke this token"', "is admitted again", '"End admission of ..."']) expect(l.replace("Then ask the owner to press", "press")).toContain(w);
  });
});

describe("L-9: a screen says who admits the person now", () => {
  const pages = async (who: string) => { as(who); return [await DevicesPage(), await (KeysPage as unknown as () => Promise<ReactElement>)()].map((e) => text(renderToStaticMarkup(e))); };
  it("a person whose admission ended asks the owner; the owner gets the link to the Organization screen", async () => {   // no transaction: the refusal of the keys view would end it

    const x = await person("Person X"); await rpc("end_admission", [x, "left", U.stephen, rid()]);
    for (const h of await pages(x)) { expect(h).toContain("Your account is not admitted now, so "); expect(h).toContain("Ask your organization owner to admit it."); expect(h).not.toContain("not admitted yet"); }
    await change("users", U.stephen, GONE, holder);
    for (const h of await pages(U.stephen)) { expect(h).toContain('You are the organization owner. Admit yourself again on the <a href="/admin#admission">Organization</a> screen.'); expect(h).not.toContain("Ask your organization owner"); }
    await q(`update users set admitted_at = now() where id = $1`, [U.stephen]);
  });
});

// no transaction in the two tests below: the refusal of a view, which the page takes as an answer, would end it. The owner stays not admitted
describe("M-3: both lists of the holders name an owner who is not admitted (REQ-GOD-01, REQ-DIST-14)", () => {
  const lists = (html: string) => ({ roles: /About this right[\s\S]*?<ul>([\s\S]*?)<\/ul>/.exec(html)![1], handover: /People who may record rule overrides now: ([^:]*?)\. A handover/.exec(html)![1] });
  it("an ended admission: the owner is in both lists with that state, and is no candidate for the handover", async () => {
    const s = await email(U.stephen); let l = lists(await admin());
    expect(l.roles).toContain(`${s} (organization owner)`); expect(l.roles).not.toContain("admission ended");
    await change("users", U.stephen, GONE, holder); expect(await rpc("is_current_god", [U.stephen])).toBe(true);
    const html = await admin(); l = lists(html);
    expect(l.roles.match(new RegExp(s.replace(/\./g, "\\."), "g"))).toHaveLength(1);
    expect(l.roles).toContain(`<li>${s} (organization owner, admission ended) — may record overrides</li>`);
    expect(l.handover).toContain(`${s} (organization owner, admission ended)`); expect(html).not.toContain(`<option value="${U.stephen}"`);
    expect(l.roles).not.toContain("pending@example.test");   // a waiting person holds nothing
  });
  it("an owner whose override right an act ended too holds nothing, so no list names them", async () => {
    await q(`update org_admins set god_revoked_at = now() where user_id = $1`, [U.stephen]); await q(`update god_holders set effective_to = now() where user_id = $1`, [U.stephen]);
    const l = lists(await admin()); expect(l.roles).not.toContain("admission ended"); expect(l.handover).not.toContain("admission ended");
  });
});

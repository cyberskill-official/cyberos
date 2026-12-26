// T-GOD02-04c deciding evidence (spec section 26 REQ-GOD-05 and REQ-GOD-11, AC-89; ADR-016 point 4; plan section 24 rows GOD-05
// and 89; migration god_sdd_guards; DEC-398, DEC-403, DEC-404). SDD's guards ask god_set_aside for each rule code. A fixture act
// that applies in the transaction and names the code and the subject lets the refusal through. Without the act, with another
// subject or with another code, the refusal stays as before. Every status-form refusal now answers a declared code. The fixture
// act is written as tests/god_set_aside_core.test.ts writes one; tests/god_acts.test.ts tests the act functions that make a real one.
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { open, seed, withRollback, U, type Db } from "./db";
import { ATTESTATION_NEVER_SET_ASIDE, GOD_CORE_CODES, GOD_NEVER_SET_ASIDE, GOD_NOT_A_RULE_CODES, GOD_NOT_OWNER_CAUSES, GOD_OPERATIONS, GOD_SDD_CODES,
  GOD_STATUS_NEVER_CODES, GOD_CODES, GOD_SEND_READS_AGAIN, GOD_UNDO_RECORDED, GOD_UNDO_SEND_REFUSES, declaredCodeSentence, godRuleCodes, statusRefusalAnswer } from "@/domain/god";
import { INFERENCE_ANSWERS, INFERENCE_REFUSAL_CODES, inferenceHttpStatus } from "@/domain/inference";
import { APPROVAL_FUNCTIONS } from "@/domain/channels";
import { ENTITLEMENT_NEVER_SET_ASIDE } from "@/domain/entitlement";
import { DomainError, fromPostgres } from "@/domain/errors";
import { refusalWords, resultRefusal } from "../connector/refusal";
import { lexSql } from "./support/sql_text";

let db: Db;
let project: string;
beforeAll(async () => { db = await open(); ({ project } = await seed(db)); });
afterAll(async () => { await db.close?.(); });

const snapshot = readFileSync(join(__dirname, "..", "supabase/schema.snapshot.sql"), "utf8");
const q = async <T = Record<string, unknown>>(sql: string, params: unknown[] = []) => (await db.query<T>(sql, params)).rows;
const one = async <T = Record<string, unknown>>(sql: string, params: unknown[] = []) => (await q<T>(sql, params))[0];
const rid = () => randomUUID();

/** A fixture act applying in this transaction, naming `codes` and the subject; cyberos.god_act names it, as god_run_operation does. */
async function applyingAct(codes: string[], kind: string, id: string) {
  const act = randomUUID();
  await q(`select set_config('cyberos.core_write', 'restore', true)`);
  await q(`insert into god_acts (id, holder, holder_ref, operation, rule_codes, subject_kind, subject_id, subject_sha256, statement, statement_sha256,
             state, applying_txid, approved_by, request_id)
           values ($1, $2, 'owner:fixture', 'gate2_accept', $3, $4, $5, $6, 's', encode(sha256('s'::bytea), 'hex'), 'applying', txid_current(), $2, $7)`,
    [act, U.stephen, codes, kind, id, "0".repeat(64), rid()]);
  await q(`select set_config('cyberos.core_write', '', true)`);
  await q(`select set_config('cyberos.god_act', $1, true)`, [act]);
}
/** Runs `fn` in a transaction that is rolled back, inside the fixture act when one is given. */
const run = (fn: () => Promise<void>, act?: [string[], string, string]) =>
  withRollback(db, async () => { if (act) await applyingAct(...act); await fn(); });
/** Runs `fn` inside a fixture act in the current transaction (the caller rolls back). */
const withActOn = async <T>(codes: string[], kind: string, id: string, fn: () => Promise<T>) => { await applyingAct(codes, kind, id); return fn(); };
/** The guard refuses with `answer`: without an act, with an act on another subject, and with an act naming another code. */
async function refusedAlways(code: string, kind: string, id: string, call: () => Promise<unknown>, answer: RegExp) {
  await run(async () => { await expect(call()).rejects.toThrow(answer); });
  await run(async () => { await expect(call()).rejects.toThrow(answer); }, [[code], kind, randomUUID()]);
  await run(async () => { await expect(call()).rejects.toThrow(answer); }, [["C-26"], kind, id]);
}
/** The same for a status-form refusal: the answer is `refused` with `reason` (and `cause`) each time. */
async function refusedAlwaysStatus(code: string, kind: string, id: string, call: () => Promise<Record<string, unknown>>, refused: Record<string, unknown>) {
  await run(async () => { expect(await call()).toMatchObject(refused); });
  await run(async () => { expect(await call()).toMatchObject(refused); }, [[code], kind, randomUUID()]);
  await run(async () => { expect(await call()).toMatchObject(refused); }, [["C-26"], kind, id]);
}
// every rule code a GOD act names and every code never set aside: an act naming them all sets aside every settable rule
const NEVER_CODES = [...Object.keys(GOD_STATUS_NEVER_CODES), ...Object.keys(ATTESTATION_NEVER_SET_ASIDE), ...ENTITLEMENT_NEVER_SET_ASIDE];
const every = () => [...Object.keys(godRuleCodes()), ...GOD_NEVER_SET_ASIDE, ...NEVER_CODES];
const status = async (sql: string, params: unknown[]) => (await one<{ r: Record<string, unknown> }>(sql, params)).r;
const device = async (user: string) => (await one<{ id: string }>(
  `insert into devices (user_id, name, token_hash) values ($1, 'fixture', $2) returning id`, [user, randomUUID().replace(/-/g, "").padEnd(64, "0")])).id;
const identity = async () => (await one<{ r: { identity_id: string } }>(
  `select register_service_identity($1, $2, false, now() + interval '30 days', $3, $2, $4) as r`,
  [`agent-${randomUUID().slice(0, 8)}`, U.stephen, (randomUUID() + randomUUID()).replace(/-/g, ""), rid()])).r.identity_id;
const person = async (admitted: boolean) => (await one<{ id: string }>(
  `insert into users (id, email, admitted_at) values ($1, $2, $3) returning id`, [randomUUID(), `p-${randomUUID().slice(0, 8)}@example.test`, admitted ? new Date() : null])).id;

describe("the declarations: SDD's codes, the status-form codes and the never list (DEC-385 S3, DEC-403)", () => {
  it("each SDD code is a refusal and what the person can do, a rule code a GOD act names, in god_rule_texts() as god.ts says", async () => {
    const rows = await q<{ code: string; sentence: string; undo: string }>(`select code, sentence, undo from god_rule_texts()`);
    expect(Object.keys(GOD_SDD_CODES).length).toBeGreaterThan(70);
    for (const [c, sentence] of Object.entries(GOD_SDD_CODES)) {
      expect(sentence, c).toMatch(/^This is refused because [^]+\. [A-Z][^.]*\.$/);
      expect(godRuleCodes()[`sdd:${c}`]?.sentence, c).toBe(sentence);
      expect(rows.find((r) => r.code === `sdd:${c}`)?.sentence, c).toBe(sentence);
    }
    // the database holds exactly god.ts's rule codes, no more
    expect(rows.map((r) => r.code).sort()).toEqual(Object.keys(godRuleCodes()).sort());
  });
  it("the core's status-form codes are rule codes too, each a refusal and a remedy (DEC-398)", () => {
    for (const c of ["not_key_owner", "admission_not_current", "person_is_approver", "person_is_evidence_reviewer", "member_keys_not_allowed", "recovery_replaced"] as const) {
      expect(GOD_CORE_CODES[c], c).toMatch(/^This is refused because /);
      expect(godRuleCodes()[`core:${c}`]?.sentence, c).toBe(GOD_CORE_CODES[c]);
    }
  });
  it("the facts and configurations are declared not a rule, in god_not_a_rule_codes() as god.ts says; god_set_aside answers no for each", async () => {
    const rows = await q<{ code: string; sentence: string }>(`select code, sentence from god_not_a_rule_codes()`);
    expect(rows.map((r) => r.code).sort()).toEqual(Object.keys(GOD_NOT_A_RULE_CODES).sort());
    for (const r of rows) expect(r.sentence, r.code).toBe(GOD_NOT_A_RULE_CODES[r.code as keyof typeof GOD_NOT_A_RULE_CODES]);
    await run(async () => {
      for (const c of Object.keys(GOD_NOT_A_RULE_CODES)) expect((await one<{ y: boolean }>(`select god_set_aside($1, 'users', $2::text) as y`, [c, U.demo])).y, c).toBe(false);
    }, [every().concat(Object.keys(GOD_NOT_A_RULE_CODES)), "users", U.demo]);
  });
  it("the never list is declared once: god_never_set_aside() holds the god: codes, the status-form codes, the limit of a workstation confirmation (0274) and the entitlement's (T-ENT01-01); god_set_aside answers no for each", async () => {
    const rows = (await q<{ code: string }>(`select code from god_never_set_aside()`)).map((r) => r.code);
    expect(rows.sort()).toEqual([...GOD_NEVER_SET_ASIDE, ...NEVER_CODES].sort());
    await run(async () => {
      for (const c of rows) expect((await one<{ y: boolean }>(`select god_set_aside($1, 'users', $2::text) as y`, [c, U.demo])).y, c).toBe(false);
      expect((await one<{ y: boolean }>(`select god_set_aside('sdd:not_approver', 'users', $1::text) as y`, [U.demo])).y).toBe(true);
    }, [every(), "users", U.demo]);
  });
  it("propose_god_act refuses each status-form code on the never list as never set aside, and a not-a-rule code as not declared", async () => {
    for (const c of Object.keys(GOD_STATUS_NEVER_CODES)) {
      await run(async () => {
        await expect(q(`select propose_god_act('gate2_accept', $1::jsonb, 'submissions', $2, $3, '{}'::jsonb, null, null, $4, $5)`,
          [JSON.stringify([c]), randomUUID(), "0".repeat(64), U.stephen, rid()])).rejects.toThrow(new RegExp(`the rule code ${c} is never set aside by a GOD act`));
      });
    }
    await run(async () => {
      await expect(q(`select propose_god_act('gate2_accept', $1::jsonb, 'submissions', $2, $3, '{}'::jsonb, null, null, $4, $5)`,
        [JSON.stringify(["core:never_owned"]), randomUUID(), "0".repeat(64), U.stephen, rid()])).rejects.toThrow(/the rule code core:never_owned is not declared/);
    });
  });
  it("inference_refusal_code maps each stored reason to god.ts's code, and any other value to none", async () => {
    for (const [stored, code] of Object.entries(INFERENCE_REFUSAL_CODES))
      expect((await one<{ c: string }>(`select inference_refusal_code($1) as c`, [stored])).c, stored).toBe(code);
    for (const v of [null, "", "CAP", "sdd:allowance_cap"]) expect((await one<{ c: string | null }>(`select inference_refusal_code($1) as c`, [v])).c, String(v)).toBeNull();
  });
  it("the causes of god:not_owner each have a sentence and a remedy, also listed under not_owner (who is or becomes S)", () => {
    const also = GOD_CODES.not_owner.also.map((a) => a.sentence);
    for (const [k, c] of Object.entries(GOD_NOT_OWNER_CAUSES)) {
      // revision v0.29 (T-GOD03-01): a GOD act sets each cause aside, so no sentence says "also not by a GOD act"
      expect(c.sentence, k).toMatch(/^[A-Z].*\.$/);
      expect(c.sentence, k).not.toMatch(/also not by a GOD act/);
      expect(also, k).toContain(c.sentence);
    }
  });
  it("the new helpers have no EXECUTE beyond the owner", async () => {
    for (const fn of ["god_act_subject_kind()", "god_act_subject_id()", "god_never_set_aside()", "inference_refusal_code(text)", "god_set_aside_record(text, text, uuid)"])
      for (const role of ["anon", "authenticated", "service_role"])
        expect((await one<{ y: boolean }>(`select has_function_privilege($1, $2, 'execute') as y`, [role, `public.${fn}`])).y, `${role} ${fn}`).toBe(false);
  });
});

describe("every SDD rule code is asked of god_set_aside, with its subject (REQ-GOD-11; T-GOD02-04c)", () => {
  it("each code is asked in at least one god_set_aside call (sdd:key_unavailable is a fact: review of 29e77c747, M3)", () => {
    const named = new Set([...snapshot.matchAll(/god_set_aside(?:_record)?\('sdd:([a-z_]+)'/g)].map((m) => m[1]));
    expect(Object.keys(GOD_SDD_CODES).filter((c) => !named.has(c))).toEqual([]);
    expect(named.has("key_unavailable")).toBe(false);
  });
  it("over the whole snapshot, a function that is no operation asks with the record it checks; only two declared functions ask with the act's subject", () => {
    // maintenance_window_check, the check of maintenance_guard (ADR-016 point 4; T-OWNER01-03), and module_write_allowed (T-GOD02-04b) check no record of their own. bootstrap_load asks
    // with the installation subject (review of 71a615c0f, M2).
    const ACT_SUBJECT = new Set(["maintenance_window_check", "module_write_allowed"]);
    const opFns = new Set(Object.values(GOD_OPERATIONS as Record<string, { fn: string | null }>).map((o) => o.fn).filter(Boolean));
    const problems: string[] = []; let checked = 0;
    for (const m of snapshot.matchAll(/^CREATE OR REPLACE FUNCTION public\.([a-z_0-9]+)\([\s\S]*?\$function\$;/gm)) {
      const [body, fn] = [m[0], m[1]];
      if (opFns.has(fn) || fn === "god_set_aside" || fn === "god_set_aside_record") continue;   // the operations' subjects: tests/god_set_aside_core.test.ts
      const trigger = /RETURNS trigger/.test(body.slice(0, body.indexOf("AS $function$")));
      for (const c of body.matchAll(/\bgod_set_aside(_record)?\(/g)) {
        checked++;
        // the arguments, read to the closing parenthesis
        let depth = 1, i = c.index + c[0].length;
        for (; i < body.length && depth > 0; i++) depth += body[i] === "(" ? 1 : body[i] === ")" ? -1 : 0;
        const args = body.slice(c.index + c[0].length, i - 1).replace(/^'[^']+', /, "");   // without the code
        // the record checked: a named kind (a literal), or a row trigger's own table; never the act's subject read back
        const recordForm = /^'[a-z_]+', /.test(args) || (trigger && /^tg_table_name::text, /.test(args));
        if (recordForm && !/god_act_subject|subject_kind|subject_id|v_kind/.test(args)) continue;
        if (ACT_SUBJECT.has(fn) && !c[1]) continue;
        problems.push(`${fn}: ${args}`);
      }
      // a row trigger runs as the writer, who may not execute god_set_aside: every call is its own statement, run only when an act is set
      if (trigger && /god_set_aside\(/.test(body) && /<<god_aside>>/.test(body)) for (const c of body.matchAll(/god_set_aside\(/g))
        expect(body.slice(Math.max(0, c.index - 160), c.index), fn).toMatch(/<<god_aside>> begin if coalesce\(current_setting\('cyberos\.god_act', true\), ''\) <> '' then if $/);
    }
    expect(checked).toBeGreaterThan(60);
    expect(problems).toEqual([]);
    // each of the two still exists; bootstrap_load asks with the installation subject only
    for (const fn of ACT_SUBJECT) expect(new RegExp(`FUNCTION public\\.${fn}\\(`).test(snapshot), fn).toBe(true);
    const boot = snapshot.match(/^CREATE OR REPLACE FUNCTION public\.bootstrap_load\([\s\S]*?\$function\$;/m)?.[0] ?? "";
    expect(boot).toContain("god_set_aside('core:not_owner', 'installation', god_installation_id())");
    expect(boot).not.toMatch(/god_act_subject/);
  });
  it("from each operation, every god_set_aside_record call it reaches checks the subject's own kind or a pair of the allow list (review of 0056662e4, L-2)", () => {
    // The functions of the snapshot, without comments, and the calls between them (a name followed by an opening parenthesis).
    // A pass that reads each literal as one piece removes the comments, so a "--" in a literal does not hide the rest of its line
    // (review of c1ce512b9, L-3). The pass (lexSql) also decodes a Unicode name to a double-quoted name. A call is a name, an
    // optional closing double quote and an opening parenthesis (CALL). Thus "god_set_aside_record"(...) and
    // U&"god\005fset_aside_record"(...) count as calls of god_set_aside_record (reviews of 14f4e19d2, L-3, and of d0c3d8b77, L-4).
    const bodies = new Map<string, string>();
    for (const m of snapshot.matchAll(/^CREATE OR REPLACE FUNCTION public\.([a-z_0-9]+)\([\s\S]*?\$function\$([\s\S]*?)\$function\$;/gm))
      bodies.set(m[1], (bodies.get(m[1]) ?? "") + lexSql(m[2]));
    const CALL = /\b([a-z_][a-z0-9_]*)"?\s*\(/g;
    for (const src of [`perform god_set_aside_record('c', 't', x);`, `perform "god_set_aside_record"('c', 't', x);`,
      `perform U&"god\\005fset_aside_record"('c', 't', x);`, `perform public.god_set_aside_record ('c', 't', x);`])
      expect([...lexSql(src).matchAll(CALL)].map((c) => c[1]), src).toContain("god_set_aside_record");
    const calls = new Map([...bodies].map(([fn, body]) =>
      [fn, new Set([...body.matchAll(CALL)].map((c) => c[1]).filter((c) => c !== fn && bodies.has(c)))]));
    const reach = (root: string) => {
      const seen = new Set([root]); const todo = [root];
      while (todo.length) for (const c of calls.get(todo.pop()!) ?? []) if (!seen.has(c)) { seen.add(c); todo.push(c); }
      return seen;
    };
    // the allow list, read from god_set_aside_record itself: (checked table, subject table)
    const helper = bodies.get("god_set_aside_record") ?? "";
    const list = helper.match(/from \(values ([\s\S]*?)\) l\(kind, subject\)/)?.[1] ?? "";
    const allow = new Set([...list.matchAll(/\('([a-z_]+)', '([a-z_]+)'\)/g)].map((e) => `${e[1]}>${e[2]}`));
    expect([...allow].sort()).toEqual(["exports>package_revisions", "exports>projects", "exports>submissions", "inference_jobs>conversations"]);
    // The check counts each occurrence of the text god_set_aside_record in a body (the bodies are in lower case). It counts a
    // quoted name, a name after public. and a name before a comment too. Each occurrence must be a call in the literal form: the
    // name, an optional quote, an opening parenthesis, then the code and the checked table as literals. Any other occurrence is
    // a problem (reviews of 2d9270e22, L-A, and of bf7a7daff, L-1).
    const recordCalls = new Map<string, Array<[string, string]>>();
    const badCalls: string[] = [];
    let all = 0;
    for (const [fn, body] of bodies) {
      if (fn === "god_set_aside_record") continue;
      for (const start of body.matchAll(/god_set_aside_record/g)) {
        all++;
        const c = body.slice(start.index).match(/^god_set_aside_record"?\s*\(\s*('[^']*')\s*,\s*('[^']*')\s*,/);
        if (!c) { badCalls.push(`${fn}: ${body.slice(start.index, start.index + 60)}`); continue; }
        recordCalls.set(fn, [...(recordCalls.get(fn) ?? []), [c[1].slice(1, -1), c[2].slice(1, -1)]]);
      }
    }
    expect(badCalls).toEqual([]);
    expect(all).toBeGreaterThan(5);
    // the operations: god_operations() in the snapshot, each (name, fn, subject kind)
    const opsBody = bodies.get("god_operations") ?? "";
    // run_job has no function (the job routes' gate uses its act by use_god_act and calls no guard)
    const lit = (v: string) => (v === "null" ? null : v.slice(1, -1));
    const ops = [...opsBody.matchAll(/^\s+\('([a-z0-9_]+)', (null|'[a-z0-9_]+'), (null|'[a-z_]+'),/gm)].map((r) => ({ name: r[1], fn: lit(r[2]), subject: lit(r[3]) }));
    expect(ops.length).toBe(Object.keys(GOD_OPERATIONS).length);
    expect(ops.filter((o) => o.fn === null).map((o) => o.name)).toEqual(["run_job"]);
    const problems: string[] = []; const used = new Set<string>(); const reached = new Set<string>();
    for (const op of ops) for (const fn of op.fn ? reach(op.fn) : []) for (const [code, kind] of recordCalls.get(fn) ?? []) {
      reached.add(op.name);
      if (op.subject === kind) continue;
      if (op.subject && allow.has(`${kind}>${op.subject}`)) { used.add(`${kind}>${op.subject}`); continue; }
      problems.push(`${op.name} (subject ${op.subject}) -> ${fn}: ${code} on ${kind}`);
    }
    expect(problems).toEqual([]);
    // every entry of the allow list is used by an operation, and the operations that reach the helper are the known ones
    expect([...used].sort()).toEqual([...allow].sort());
    expect([...reached].sort()).toEqual(["bind_attachment", "create_inference_request", "export_project_archive", "export_review_bundle_delivery",
      "export_review_bundle_revision", "export_task_bundle", "queue_inference", "raise_finding", "record_assessment", "record_submission_review"]);
  });
  it("god_act_subject_kind and god_act_subject_id answer null without an applying act, and its subject inside one", async () => {
    await run(async () => { expect(await one(`select god_act_subject_kind() as k, god_act_subject_id() as i`)).toEqual({ k: null, i: null }); });
    await run(async () => { expect(await one(`select god_act_subject_kind() as k, god_act_subject_id() as i`)).toEqual({ k: "projects", i: project }); },
      [["C-26"], "projects", project]);
    // an act named but only proposed, not applying in this transaction, answers nothing
    await run(async () => {
      const act = randomUUID();
      await q(`select set_config('cyberos.core_write', 'restore', true)`);
      await q(`insert into god_acts (id, holder, holder_ref, operation, rule_codes, subject_kind, subject_id, subject_sha256, statement, statement_sha256, state, request_id)
               values ($1, $2, 'owner:fixture', 'gate2_accept', '{C-26}', 'projects', $3, $4, 's', encode(sha256('s'::bytea), 'hex'), 'proposed', $5)`,
        [act, U.stephen, project, "0".repeat(64), rid()]);
      await q(`select set_config('cyberos.core_write', '', true)`);
      await q(`select set_config('cyberos.god_act', $1, true)`, [act]);
      expect(await one(`select god_act_subject_kind() as k, god_act_subject_id() as i`)).toEqual({ k: null, i: null });
    });
  });
});

describe("each kind of wrap sets aside its rule in a fixture act and refuses without one (REQ-GOD-05)", () => {
  it("an operation's own subject: add_member's sdd:not_approver and sdd:person_not_admitted (projects, p_project)", async () => {
    const add = (user: string, actor: string) => status(`select add_member($1, $2, $3, $4) as r`, [project, user, actor, rid()]);
    await refusedAlways("sdd:not_approver", "projects", project, () => add(U.outsider, U.demo), /^ERR_FORBIDDEN: \[sdd:not_approver\] This is refused because only the project's designated approver does this\./);
    await run(async () => { expect((await add(U.outsider, U.demo)).status).toBe("added"); }, [["sdd:not_approver"], "projects", project]);
    const fresh = await person(false);
    await refusedAlways("sdd:person_not_admitted", "projects", project, () => add(fresh, U.stephen), /\[sdd:person_not_admitted\]/);
    // each code sets aside its own rule only
    await run(async () => { await expect(add(fresh, U.demo)).rejects.toThrow(/\[sdd:person_not_admitted\]/); }, [["sdd:not_approver"], "projects", project]);
  });
  it("a split check: revoke_device answers a missing device and another person's device both not found; only the rule is set aside", async () => {
    const theirs = await device(U.stephen);
    const revoke = (d: string, actor: string) => status(`select revoke_device($1, $2, $3) as r`, [d, actor, rid()]);
    await refusedAlways("sdd:not_device_owner", "devices", theirs, () => revoke(theirs, U.demo), /^ERR_NOT_FOUND: \[sdd:not_device_owner\]/);
    await run(async () => { expect((await revoke(theirs, U.demo)).status).toBe("revoked"); }, [["sdd:not_device_owner"], "devices", theirs]);
    // a missing device answers with the rule's own words, word for word, also inside an act naming every code: the answer does
    // not tell whether the device exists (DEC-160), and no act lets a missing device through
    const missing = randomUUID();
    const raw = async (d: string) => { try { await revoke(d, U.demo); return "revoked"; } catch (e) { return (e as Error).message; } };
    let [m, t] = ["", ""];   // each refusal aborts its transaction: one run each
    await run(async () => { m = await raw(missing); });
    await run(async () => { t = await raw(theirs); });
    expect(m).toMatch(/^ERR_NOT_FOUND: \[sdd:not_device_owner\]/); expect(m).toBe(t);
    await run(async () => { await expect(revoke(missing, U.demo)).rejects.toThrow(/^ERR_NOT_FOUND: \[sdd:not_device_owner\]/); }, [every(), "devices", missing]);
    const asAnswer = async (d: string) => { try { await revoke(d, U.demo); return null; } catch (e) { return (fromPostgres(e as { message: string }) as DomainError); } };
    for (const d of [missing, theirs]) await run(async () => {
      const a = await asAnswer(d);
      expect([a?.code, a?.message, a?.reason]).toEqual(["NOT_FOUND", "NOT_FOUND", undefined]);
    });
    // a revoked device stays not found to its owner, as before
    await run(async () => {
      const mine = await device(U.demo);
      expect((await revoke(mine, U.demo)).status).toBe("revoked");
      await expect(revoke(mine, U.demo)).rejects.toThrow(/^ERR_NOT_FOUND: \[sdd:not_device_owner\]/);
    });
  });
  it("record_attestation: another person's device is sdd:not_device_owner, answered not found, set aside on the device", async () => {
    const theirs = await device(U.stephen);
    const attest = () => status(`select record_attestation($1, $2, $3, $4, $5, $6, $7) as r`,
      [theirs, "runtime", JSON.stringify({}), JSON.stringify({}), new Date(Date.now() + 86400000).toISOString(), U.demo, rid()]).catch((e) => { throw e; });
    await run(async () => { await expect(attest()).rejects.toThrow(/^ERR_NOT_FOUND: \[sdd:not_device_owner\]/); });
    // a missing device: the same words, and no act lets it through (DEC-160)
    const missing = randomUUID();
    const attestMissing = () => status(`select record_attestation($1, $2, $3, $4, $5, $6, $7) as r`,
      [missing, "runtime", JSON.stringify({}), JSON.stringify({}), new Date(Date.now() + 86400000).toISOString(), U.demo, rid()]);
    await run(async () => { await expect(attestMissing()).rejects.toThrow(/^ERR_NOT_FOUND: \[sdd:not_device_owner\]/); }, [every(), "devices", missing]);
    // When the act sets aside the code, the call refuses with its next check. That check reads the inputs (here of the wrong
    // shape) or the actor's own state.
    await run(async () => { await expect(attest()).rejects.not.toThrow(/\[sdd:not_device_owner\]/); }, [["sdd:not_device_owner"], "devices", theirs]);
  });
  it("create_generation_contract: deciding checks not a list is sdd:input_shape, never set aside; an empty list is sdd:deciding_checks_missing (review of 29e77c747, M4)", async () => {
    const contract = (checks: string) => status(`select create_generation_contract($1, null, $2, $3, '[]'::jsonb, '{}'::jsonb, '{}'::jsonb, '[]'::jsonb, $4::jsonb, $5, $6) as r`,
      [project, `gen-${randomUUID().slice(0, 8)}`, "a".repeat(64), checks, U.demo, rid()]);
    // not a list: a malformed input, not a rule, also inside an act naming every code
    for (const v of ['{"x":1}', '"x"', "null"]) {
      await run(async () => { await expect(contract(v)).rejects.toThrow(/^ERR_UNPROCESSABLE: \[sdd:input_shape\] An input is not of the shape the operation takes: deciding checks must be approved before generation$/); });
      await run(async () => { await expect(contract(v)).rejects.toThrow(/\[sdd:input_shape\]/); }, [every(), "projects", project]);
    }
    // an empty list: the rule, set aside only by an act on the project that names it
    await refusedAlways("sdd:deciding_checks_missing", "projects", project, () => contract("[]"),
      /^ERR_UNPROCESSABLE: \[sdd:deciding_checks_missing\] This is refused because a generation contract names at least one approved deciding check\. Name the approved deciding checks\. Detail: deciding checks must be approved before generation$/);
    await run(async () => { expect((await contract("[]")).status).toBe("frozen"); }, [["sdd:deciding_checks_missing"], "projects", project]);
    await run(async () => { expect((await contract('["npm test"]')).status).toBe("frozen"); });
    // the answer keeps the former words after Detail:, so a reader of the former text reads them as before
    await run(async () => { try { await contract("[]"); } catch (e) { expect(refusalWords((e as Error).message.replace(/^ERR_UNPROCESSABLE: /, ""))).toBe("deciding checks must be approved before generation"); } });
  });
  it("a row trigger: role_holder_person_only's core:not_admitted, set aside only on its table's row (SDD's trigger)", async () => {
    await withRollback(db, async () => {
      const i = await identity();
      const id = randomUUID();
      const insert = () => q(`insert into memberships (id, project_id, user_id, created_by) values ($1, $2, $3, $4)`, [id, project, i, U.stephen]);
      await db.exec("savepoint a");
      await expect(insert()).rejects.toThrow(/\[core:not_admitted\] Only an admitted person does this: an agent or service identity holds no project role, and only a current agent account holds a membership\./);
      await db.exec("rollback to savepoint a");
      await applyingAct(["core:not_admitted"], "memberships", randomUUID());   // another row
      await db.exec("savepoint b");
      await expect(insert()).rejects.toThrow(/\[core:not_admitted\]/);
      await db.exec("rollback to savepoint b");
      await applyingAct(["core:not_admitted"], "memberships", id);
      await insert();
      expect(await q(`select 1 from memberships where id = $1`, [id])).toHaveLength(1);
    });
  });
});

describe("a check of another record is never set aside by an act on another subject (security review of 29e77c747)", () => {
  const view = () => one(`select project_view($1, $2) as r`, [project, U.outsider]);
  it("an act for project A that names C-06-membership does not let a non-member read project B; an act for B does", async () => {
    const other = (await one<{ id: string }>(`insert into projects (name, created_by) values ('Other', $1) returning id`, [U.stephen])).id;
    const notMember = /^ERR_NOT_FOUND: \[C-06-membership\] This needs an admitted member of the project\./;
    await run(async () => { await expect(view()).rejects.toThrow(notMember); });
    await run(async () => { await expect(view()).rejects.toThrow(notMember); }, [["C-06-membership"], "projects", other]);
    // a subject outside every project, and a subject that is no record, are not this project either
    await run(async () => { await expect(view()).rejects.toThrow(notMember); }, [["C-06-membership"], "users", U.outsider]);
    await run(async () => { await expect(view()).rejects.toThrow(notMember); }, [["C-06-membership"], "projects", "not-a-uuid"]);
    await run(async () => { expect((await view()).r).toBeTruthy(); }, [["C-06-membership"], "projects", project]);
    // the same act, its subject in project A, reads A but not B in one transaction
    await run(async () => {
      expect((await view()).r).toBeTruthy();
      await expect(one(`select project_view($1, $2) as r`, [other, U.outsider])).rejects.toThrow(notMember);
    }, [["C-06-membership"], "projects", project]);
  });
  it("exact scope: an act whose subject is another record of project A does not let a non-member read project A (review of 8530b79eb, M1)", async () => {
    const notMember = /^ERR_NOT_FOUND: \[C-06-membership\] This needs an admitted member of the project\./;
    const pkg = (await one<{ id: string }>(`insert into packages (project_id, title, created_by) values ($1, 'P', $2) returning id`, [project, U.stephen])).id;
    await run(async () => { await expect(view()).rejects.toThrow(notMember); }, [["C-06-membership"], "packages", pkg]);
  });
  it("a child-kind subject: an act on a conversation of project A sets aside current_question for that conversation only, never project_view of A", async () => {
    const notMember = /^ERR_NOT_FOUND: \[C-06-membership\] This needs an admitted member of the project\./;
    const draft = (await status(`select create_draft($1, 'D', $2, $3) as r`, [project, U.demo, rid()])).draft_id as string;
    const conv = async () => (await one<{ id: string }>(`insert into conversations (project_id, draft_id, created_by) values ($1, $2, $3) returning id`, [project, draft, U.demo])).id;
    const [c1, c2] = [await conv(), await conv()];
    const question = (c: string) => one(`select current_question($1, $2) as r`, [c, U.outsider]);
    await run(async () => { await expect(question(c1)).rejects.toThrow(notMember); });
    await run(async () => { expect((await question(c1)).r).toBeTruthy(); }, [["C-06-membership"], "conversations", c1]);
    await run(async () => { await expect(question(c2)).rejects.toThrow(notMember); }, [["C-06-membership"], "conversations", c1]);
    await run(async () => { await expect(view()).rejects.toThrow(notMember); }, [["C-06-membership"], "conversations", c1]);
  });
  it("god_set_aside_record: the subject itself and the rows its allow list binds to the subject; nothing else (review of 71a615c0f, M1)", async () => {
    const ask = (code: string, kind: string, id: string | null) => one<{ r: boolean }>(`select god_set_aside_record($1, $2, $3::uuid) as r`, [code, kind, id]);
    const other = (await one<{ id: string }>(`insert into projects (name, created_by) values ('Other', $1) returning id`, [U.stephen])).id;
    const exportRow = async (p: string, request: string) => (await one<{ id: string }>(
      `insert into exports (project_id, kind, scope, manifest, manifest_sha256, request_id, created_by) values ($1, 'task-bundle', '{}', '{}', $2, $3, $4) returning id`,
      [p, "0".repeat(64), request, U.stephen])).id;
    const runRequest = async () => (await one<{ r: string }>(`select run_request_id::text as r from god_acts where id = current_setting('cyberos.god_act')::uuid`)).r;
    await run(async () => { expect((await ask("C-06-membership", "projects", project)).r).toBe(false); });   // no act
    // the act's subject is the project: the project, and a row of this project that the act's operation wrote. A row that only
    // refers to the project is not bound (review of 0056662e4, L-1)
    await run(async () => {
      const written = await exportRow(project, await runRequest());
      const mine = await exportRow(project, rid()); const theirs = await exportRow(other, rid());
      expect((await ask("C-06-membership", "projects", project)).r).toBe(true);
      expect((await ask("C-06-membership", "exports", written)).r).toBe(true);
      expect((await ask("C-06-membership", "exports", mine)).r).toBe(false);
      expect((await ask("C-06-membership", "exports", theirs)).r).toBe(false);
      expect((await ask("C-06-membership", "projects", other)).r).toBe(false);
      expect((await ask("C-06-membership", "projects", null)).r).toBe(false);
      expect((await ask("sdd:not_approver", "projects", project)).r).toBe(false);   // a code the act does not name
      expect((await ask("C-06-membership", "exports", randomUUID())).r).toBe(false);   // no such row
    }, [["C-06-membership"], "projects", project]);
    // the act's subject is a revision: an export of the same project is bound only when the act's operation wrote it
    const pkg = (await one<{ id: string }>(`insert into packages (project_id, title, created_by) values ($1, 'P', $2) returning id`, [project, U.stephen])).id;
    const rev = (await status(`select create_revision($1, null, $2, $3, $4) as r`, [pkg, JSON.stringify({ plan: { text: "p" } }), U.demo, rid()])).revision_id as string;
    await run(async () => {
      const written = await exportRow(project, await runRequest()); const unrelated = await exportRow(project, rid());
      expect((await ask("C-06-membership", "exports", written)).r).toBe(true);
      expect((await ask("C-06-membership", "exports", unrelated)).r).toBe(false);
      expect((await ask("C-06-membership", "projects", project)).r).toBe(false);   // the parent of the subject is not bound
    }, [["C-06-membership"], "package_revisions", rev]);
    // the set-aside counts in every project that the act names (T-GOD03-05; DEC-427): a row of another project that the act's own
    // operation wrote is bound as one of this project is. A row of another project that it did not write stays unbound (control)
    await run(async () => {
      const written = await exportRow(other, await runRequest()); const theirs = await exportRow(other, rid());
      expect((await ask("C-06-membership", "exports", written)).r).toBe(true);
      expect((await ask("C-06-membership", "exports", theirs)).r).toBe(false);
    }, [["C-06-membership"], "package_revisions", rev]);
    // the act's subject is a conversation: no entry binds an export to it, also one the act's operation wrote
    const draft = (await status(`select create_draft($1, 'D', $2, $3) as r`, [project, U.demo, rid()])).draft_id as string;
    const conv = (await one<{ id: string }>(`insert into conversations (project_id, draft_id, created_by) values ($1, $2, $3) returning id`, [project, draft, U.demo])).id;
    await run(async () => {
      const written = await exportRow(project, await runRequest());
      expect((await ask("C-06-membership", "exports", written)).r).toBe(false);
      expect((await ask("C-06-membership", "conversations", conv)).r).toBe(true);   // the subject itself
    }, [["C-06-membership"], "conversations", conv]);
  });
  it("a check of a person asks with that person: my_provider_keys_view's core:not_admitted, set aside only on the person's users row", async () => {
    const fresh = await person(false);
    const keys = () => one(`select my_provider_keys_view($1) as r`, [fresh]);
    await run(async () => { await expect(keys()).rejects.toThrow(/\[core:not_admitted\]/); });
    await run(async () => { await expect(keys()).rejects.toThrow(/\[core:not_admitted\]/); }, [["core:not_admitted"], "users", U.outsider]);
    await run(async () => { await expect(keys()).rejects.toThrow(/\[core:not_admitted\]/); }, [["core:not_admitted"], "projects", project]);
    await run(async () => { expect((await keys()).r).toBeTruthy(); }, [["core:not_admitted"], "users", fresh]);
  });
});

describe("an operation that reaches a check of another record: the act's own subject decides (review of 71a615c0f, H1, M1, M2, L-c)", () => {
  /** A fixture act applying in this transaction, its operation run as approve_god_act runs it: god_run_operation inside the act. */
  async function runApplying(operation: string, given: string[], kind: string, id: string, args: Record<string, unknown>, holder = U.stephen) {
    // An act that runs an approval function names channel:approval_needs_session, or god_run_operation refuses it (review M1).
    // These tests check the other codes, so the fixture adds that code.
    const codes = (APPROVAL_FUNCTIONS as readonly string[]).includes(operation) ? [...given, "channel:approval_needs_session"] : given;
    const act = randomUUID();
    await q(`select set_config('cyberos.core_write', 'restore', true)`);
    await q(`insert into god_acts (id, holder, holder_ref, operation, rule_codes, subject_kind, subject_id, subject_sha256, statement, statement_sha256,
               state, applying_txid, approved_by, args, request_id)
             values ($1, $2, 'owner:fixture', $3, $4, $5, $6, $7, 's', encode(sha256('s'::bytea), 'hex'), 'applying', txid_current(), $8, $9, $10)`,
      [act, holder, operation, codes, kind, id, "0".repeat(64), U.stephen, JSON.stringify(args), rid()]);
    await q(`select set_config('cyberos.core_write', '', true)`);
    await q(`select set_config('cyberos.god_act', $1, true)`, [act]);
    return (await one<{ r: Record<string, unknown> }>(`select god_run_operation(a) as r from god_acts a where a.id = $1`, [act])).r;
  }
  /** The answer of `fn` in a transaction that is rolled back: its result, or the message of its refusal. */
  async function outcome(fn: () => Promise<unknown>): Promise<Record<string, unknown> | string> {
    let r: Record<string, unknown> | string = "";
    await withRollback(db, async () => { try { r = (await fn()) as Record<string, unknown>; } catch (e) { r = (e as Error).message; } });
    return r;
  }
  const content = (plan: string) => JSON.stringify({ spec_set: { title: "S", text: "..." }, policy_version: "CONST-SDD-001 v0.3", adr_refs: [], plan: { text: plan },
    tasks: [{ id: "T-GOD02-04c" }], criteria: [{ id: "AC-10", text: "override", check: "t" }, { id: "AC-16", text: "blockers", check: "t" }] });
  const ev = JSON.stringify([{ criterion_id: "AC-10", result: "pass", summary: "ok" }, { criterion_id: "AC-16", result: "pass", summary: "ok" }]);
  type Rev = { revision_id: string; content_sha256: string };
  type Sub = { submission_id: string; content_sha256: string };
  let pkg: string; let approved: Rev; let successor: Rev; let s1: Sub; let s2: Sub;
  const revision = async (p: string, pred: string | null, plan: string) =>
    (await status(`select create_revision($1, $2, $3, $4, $5) as r`, [p, pred, content(plan), U.demo, rid()])) as unknown as Rev;
  const submit = async (title: string) => (await status(`select submit_delivery($1, null, $2, $3, $4, 'commit 1', null, 'Claude Code', $5, $6, null, $7, $8) as r`,
    [pkg, title, approved.revision_id, approved.content_sha256, JSON.stringify([{ human_id: U.demo, role: "contributor" }]), ev, U.demo, rid()])) as unknown as Sub;
  const override = async (rule: string, kind: string, subject: string, sha: string, inProject = project) => (await one<{ id: string }>(
    `insert into overrides (project_id, rule_id, subject_kind, subject_id, subject_sha256, actor_id, rationale, request_id) values ($1, $2, $3, $4, $5, $6, 'fixture', $7) returning id`,
    [inProject, rule, kind, subject, sha, U.stephen, rid()])).id;
  beforeAll(async () => {
    pkg = (await status(`select create_package($1, 'Bound', $2, $3) as r`, [project, U.stephen, rid()])).package_id as string;
    approved = await revision(pkg, null, "v1");
    await q(`select declare_contribution($1, $2, 'authored', null, $2, $3)`, [approved.revision_id, U.demo, rid()]);
    await q(`select mark_ready($1, $2, $3, $4)`, [approved.revision_id, approved.content_sha256, U.demo, rid()]);
    await q(`select gate1_approve($1, $2, $3, $4, null)`, [approved.revision_id, approved.content_sha256, U.stephen, rid()]);
    successor = await revision(pkg, approved.revision_id, "v2");
    s1 = await submit("Delivery 1"); s2 = await submit("Delivery 2");
  });

  it("gate1_approve: an override recorded on another revision is set aside only by an act on the revision the gate decides", async () => {
    const pkgOf = async (t: string) => (await status(`select create_package($1, $2, $3, $4) as r`, [project, t, U.stephen, rid()])).package_id as string;
    const [a, b] = [await revision(await pkgOf("A"), null, "a"), await revision(await pkgOf("B"), null, "b")];
    const o = await override("C-10", "revision", b.revision_id, a.content_sha256);
    const gate = (codes: string[], subject: string) => () => runApplying("gate1_approve", codes, "package_revisions", subject,
      { p_subject_sha256: a.content_sha256, p_override: o });
    const other = /^ERR_UNPROCESSABLE: \[sdd:override_other_subject\]/;
    // The act is on the revision that the gate decides. The act sets aside the override's subject. The gate refuses with its
    // next check (no contribution).
    expect(await outcome(gate(["sdd:override_other_subject"], a.revision_id))).toMatch(/^ERR_UNPROCESSABLE: \[sdd:attribution_missing\]/);
    // controls: another code on the same revision; the code on the override's own revision, which the gate does not decide
    expect(await outcome(gate(["C-26"], a.revision_id))).toMatch(other);
    expect(await outcome(() => withActOn(["sdd:override_other_subject"], "package_revisions", b.revision_id, () =>
      q(`select gate1_approve($1, $2, $3, $4, $5)`, [a.revision_id, a.content_sha256, U.stephen, rid(), o])))).toMatch(other);
  });
  it("gate2_accept: an override recorded on another delivered version is set aside only by an act on the version the gate decides", async () => {
    const o = await override("C-12", "delivery", s2.submission_id, s1.content_sha256);
    const scope = JSON.stringify({ applies: false, changed_units: ["app/src/hand-written.ts"],
      coverage_version: (await one<{ v: unknown }>(`select coverage_inventory_version($1) as v`, [project])).v });
    const args = { p_submission_sha256: s1.content_sha256, p_override: o, p_generated_scope: JSON.parse(scope) };
    const other = /^ERR_UNPROCESSABLE: \[sdd:override_other_subject\]/;
    // the act on the version decided: the gate accepts, and the verdict cites the override
    expect(await outcome(() => runApplying("gate2_accept", ["sdd:override_other_subject"], "submissions", s1.submission_id, args)))
      .toMatchObject({ status: "accepted", override_id: o, override_rule: "C-12" });
    expect(await outcome(() => runApplying("gate2_accept", ["C-26"], "submissions", s1.submission_id, args))).toMatch(other);
    expect(await outcome(() => withActOn(["sdd:override_other_subject"], "submissions", s2.submission_id, () =>
      q(`select gate2_accept($1, $2, $3, $4, $5, $6)`, [s1.submission_id, s1.content_sha256, U.stephen, rid(), o, scope])))).toMatch(other);
  });
  it("an override of another project is never set aside, also by an act on the gate's own subject (review of 0056662e4, M-1)", async () => {
    const other = (await one<{ id: string }>(`insert into projects (name, created_by) values ('Other', $1) returning id`, [U.stephen])).id;
    const scope = JSON.stringify({ applies: false, changed_units: ["app/src/hand-written.ts"],
      coverage_version: (await one<{ v: unknown }>(`select coverage_inventory_version($1) as v`, [project])).v });
    const accept = (o: string, codes: string[]) => outcome(() => runApplying("gate2_accept", codes, "submissions", s1.submission_id,
      { p_submission_sha256: s1.content_sha256, p_override: o, p_generated_scope: JSON.parse(scope) }));
    const all = ["sdd:override_other_subject", "sdd:subject_changed", "sdd:override_not_for_gate"];
    // an override of the other project, on another subject, with another digest, and of a rule this gate does not honour: each
    // check refuses in turn, also when the act names every code. Since the review of 4b3a36864 (M-D), an override of another project
    // answers as a missing one, so the answer does not show that the id exists there
    const onOther = await override("C-12", "delivery", s2.submission_id, s1.content_sha256, other);
    expect(await accept(onOther, all)).toMatch(/^ERR_NOT_FOUND: \[sdd:record_missing\] The record named does not exist: override not found$/);
    const staleOther = await override("C-12", "delivery", s1.submission_id, "f".repeat(64), other);
    expect(await accept(staleOther, all)).toMatch(/^ERR_NOT_FOUND: \[sdd:record_missing\] The record named does not exist: override not found$/);
    const ruleOther = await override("C-10", "delivery", s1.submission_id, s1.content_sha256, other);
    expect(await accept(ruleOther, all)).toMatch(/^ERR_NOT_FOUND: \[sdd:record_missing\] The record named does not exist: override not found$/);
    // These are the controls. The same act sets aside the same overrides in the gate's project (review of bf7a7daff, M-4).
    const onThis = await override("C-12", "delivery", s2.submission_id, s1.content_sha256);
    expect(await accept(onThis, all)).toMatchObject({ status: "accepted", override_id: onThis });
    const staleThis = await override("C-12", "delivery", s1.submission_id, "f".repeat(64));
    expect(await accept(staleThis, all)).toMatchObject({ status: "accepted", override_id: staleThis });
    // A C-10 override does not cover C-12 at Gate 2. With the three codes, the gate refuses with its next check (C-12). With C-12
    // named too, the gate accepts.
    const ruleThis = await override("C-10", "delivery", s1.submission_id, s1.content_sha256);
    expect(await accept(ruleThis, all)).toMatch(/^ERR_UNPROCESSABLE: \[C-12\]/);
    expect(await accept(ruleThis, [...all, "C-12"])).toMatchObject({ status: "accepted", override_id: ruleThis });
    // gate1_approve: the same for a revision
    const pkgOf = async (t: string) => (await status(`select create_package($1, $2, $3, $4) as r`, [project, t, U.stephen, rid()])).package_id as string;
    const [a, b] = [await revision(await pkgOf("A"), null, "a"), await revision(await pkgOf("B"), null, "b")];
    const approve = (o: string, codes = all) => outcome(() => runApplying("gate1_approve", codes, "package_revisions", a.revision_id,
      { p_subject_sha256: a.content_sha256, p_override: o }));
    const revOther = await override("C-10", "revision", b.revision_id, a.content_sha256, other);
    expect(await approve(revOther)).toMatch(/^ERR_NOT_FOUND: \[sdd:record_missing\] The record named does not exist: override not found$/);
    const revStaleOther = await override("C-10", "revision", a.revision_id, "f".repeat(64), other);
    expect(await approve(revStaleOther)).toMatch(/^ERR_NOT_FOUND: \[sdd:record_missing\] The record named does not exist: override not found$/);
    const revRuleOther = await override("C-12", "revision", a.revision_id, a.content_sha256, other);
    expect(await approve(revRuleOther)).toMatch(/^ERR_NOT_FOUND: \[sdd:record_missing\] The record named does not exist: override not found$/);
    // These are the controls. The act sets aside the same overrides in the gate's project. The gate refuses with its next
    // check (no contribution).
    const revThis = await override("C-10", "revision", b.revision_id, a.content_sha256);
    expect(await approve(revThis)).toMatch(/^ERR_UNPROCESSABLE: \[sdd:attribution_missing\]/);
    const revStaleThis = await override("C-10", "revision", a.revision_id, "f".repeat(64));
    expect(await approve(revStaleThis)).toMatch(/^ERR_UNPROCESSABLE: \[sdd:attribution_missing\]/);
    // A C-12 override does not cover C-10 at Gate 1. With the three codes, the gate refuses with its next check (C-10). With C-10
    // named too, the gate refuses with the check after it (no contribution).
    const revRuleThis = await override("C-12", "revision", a.revision_id, a.content_sha256);
    expect(await approve(revRuleThis)).toMatch(/^ERR_UNPROCESSABLE: \[C-10\]/);
    expect(await approve(revRuleThis, [...all, "C-10"])).toMatch(/^ERR_UNPROCESSABLE: \[sdd:attribution_missing\]/);
  });
  it("an act on the override row itself sets nothing aside at either gate (review of 0056662e4, L-3)", async () => {
    const o2 = await override("C-12", "delivery", s2.submission_id, s1.content_sha256);
    const scope = JSON.stringify({ applies: false, changed_units: ["app/src/hand-written.ts"],
      coverage_version: (await one<{ v: unknown }>(`select coverage_inventory_version($1) as v`, [project])).v });
    expect(await outcome(() => withActOn(["sdd:override_other_subject"], "overrides", o2, () =>
      q(`select gate2_accept($1, $2, $3, $4, $5, $6)`, [s1.submission_id, s1.content_sha256, U.stephen, rid(), o2, scope]))))
      .toMatch(/^ERR_UNPROCESSABLE: \[sdd:override_other_subject\]/);
    const pkgOf = async (t: string) => (await status(`select create_package($1, $2, $3, $4) as r`, [project, t, U.stephen, rid()])).package_id as string;
    const [a, b] = [await revision(await pkgOf("A"), null, "a"), await revision(await pkgOf("B"), null, "b")];
    const o1 = await override("C-10", "revision", b.revision_id, a.content_sha256);
    expect(await outcome(() => withActOn(["sdd:override_other_subject"], "overrides", o1, () =>
      q(`select gate1_approve($1, $2, $3, $4, $5)`, [a.revision_id, a.content_sha256, U.stephen, rid(), o1]))))
      .toMatch(/^ERR_UNPROCESSABLE: \[sdd:override_other_subject\]/);
  });
  it("apply_proposal: an act on the proposal applies it for a non-member; save_draft_write asks no second check of the draft", async () => {
    const draft = (await status(`select create_draft($1, 'Proposal', $2, $3) as r`, [project, U.demo, rid()])).draft_id as string;
    const conv = (await one<{ id: string }>(`insert into conversations (project_id, draft_id, created_by) values ($1, $2, $3) returning id`, [project, draft, U.demo])).id;
    const proposal = async () => (await status(`select propose($1, 0, $2, 'manual', $3, $4) as r`, [conv, JSON.stringify({ intent: "x" }), U.demo, rid()])).proposal_id as string;
    const [p1, p2] = [await proposal(), await proposal()];
    const apply = (codes: string[], subject: string) => () => runApplying("apply_proposal", codes, "proposals", subject, { p_content: null }, U.outsider);
    expect(await outcome(apply(["C-06-membership"], p1))).toMatchObject({ proposal_status: "applied", status: "saved", version: 1 });
    // controls: another code on the proposal; the code on another proposal, applied directly in that act
    expect(await outcome(apply(["C-26"], p1))).toMatch(/^ERR_NOT_FOUND: \[C-06-membership\]/);
    expect(await outcome(() => withActOn(["C-06-membership"], "proposals", p2, () =>
      q(`select apply_proposal($1, null, $2, $3)`, [p1, U.outsider, rid()])))).toMatch(/^ERR_NOT_FOUND: \[C-06-membership\]/);
    // save_draft itself still asks the member check of the draft; save_draft_write is no role's to call
    expect(await outcome(() => q(`select save_draft($1, $2, 0, '{}'::jsonb, $3, $4)`, [project, draft, U.outsider, rid()]))).toMatch(/^ERR_NOT_FOUND: \[C-06-membership\]/);
    for (const role of ["anon", "authenticated", "service_role"])
      expect((await one<{ y: boolean }>(`select has_function_privilege($1, 'public.save_draft_write(uuid, uuid, integer, jsonb, uuid, uuid)', 'execute') as y`, [role])).y, role).toBe(false);
  });
  it("probes: an act on a revision does not reach its parent package or its successor revision (review of 71a615c0f, M1)", async () => {
    const notMember = /^ERR_NOT_FOUND: \[C-06-membership\]/;
    expect((await one<{ c: string }>(`select current_approved_revision::text as c from packages where id = $1`, [pkg])).c).toBe(approved.revision_id);
    const onApproved = (fn: () => Promise<unknown>) => outcome(() => withActOn(["C-06-membership"], "package_revisions", approved.revision_id, fn));
    // the subject itself is set aside: the control
    expect(await onApproved(() => one(`select revision_view($1, $2) as r`, [approved.revision_id, U.outsider]))).toMatchObject({ r: expect.anything() });
    // the parent package (packages.current_approved_revision refers to the subject) and the successor (predecessor_id) are not
    expect(await onApproved(() => one(`select package_view($1, $2) as r`, [pkg, U.outsider]))).toMatch(notMember);
    expect(await onApproved(() => one(`select revision_view($1, $2) as r`, [successor.revision_id, U.outsider]))).toMatch(notMember);
    expect(await onApproved(async () => [
      (await one<{ r: boolean }>(`select god_set_aside_record('C-06-membership', 'packages', $1) as r`, [pkg])).r,
      (await one<{ r: boolean }>(`select god_set_aside_record('C-06-membership', 'package_revisions', $1) as r`, [successor.revision_id])).r,
      (await one<{ r: boolean }>(`select god_set_aside_record('C-06-membership', 'package_revisions', $1) as r`, [approved.revision_id])).r])).toEqual([false, false, true]);
  });
  it("bootstrap_load asks with the installation subject: an act on any other subject does not set aside core:not_owner (review of 71a615c0f, M2)", async () => {
    const load = () => q(`select bootstrap_load('{}'::jsonb, $1, $2)`, [U.demo, rid()]);
    const notOwner = /^ERR_FORBIDDEN: \[core:not_owner\] only the organization owner loads the seed/;
    expect(await outcome(load)).toMatch(notOwner);
    expect(await outcome(() => withActOn(["core:not_owner"], "projects", project, load))).toMatch(notOwner);
    expect(await outcome(() => withActOn(["C-26"], "installation", "00000000-0000-0000-0000-000000000000", load))).toMatch(notOwner);
    // When the act on the installation sets aside the code, the call refuses with its next check. The bundle has the wrong shape.
    expect(await outcome(() => withActOn(["core:not_owner"], "installation", "00000000-0000-0000-0000-000000000000", load))).toMatch(/^ERR_UNPROCESSABLE: \[sdd:input_shape\]/);
  });
  it("real runs that bind through the run request id (review of 71a615c0f, L-c; review of 0056662e4, L-1)", async () => {
    // export_project_archive: export_archive_response asks of the export row, which the act's own run wrote under its request id
    expect(await outcome(() => runApplying("export_project_archive", ["sdd:not_approver"], "projects", project, {}, U.demo))).toMatchObject({ status: "exported" });
    expect(await outcome(() => runApplying("export_project_archive", ["C-26"], "projects", project, {}, U.demo))).toMatch(/^ERR_FORBIDDEN: \[sdd:not_approver\]/);
    // export_review_bundle: export_review_bundle_response asks of the export row the act's own run wrote
    const codes = ["sdd:not_approver", "team:not_one_person_case"];
    expect(await outcome(() => runApplying("export_review_bundle_revision", codes, "package_revisions", approved.revision_id, {}, U.demo))).toMatchObject({ status: "exported" });
    expect(await outcome(() => runApplying("export_review_bundle_revision", ["C-26"], "package_revisions", approved.revision_id, {}, U.demo))).toMatch(/\[sdd:not_approver\]|\[team:not_one_person_case\]/);
    // export_review_bundle_delivery: the same, the delivered version as the subject (review of 0056662e4, L-3)
    expect(await outcome(() => runApplying("export_review_bundle_delivery", codes, "submissions", s1.submission_id, {}, U.demo))).toMatchObject({ status: "exported" });
    expect(await outcome(() => runApplying("export_review_bundle_delivery", ["C-26"], "submissions", s1.submission_id, {}, U.demo))).toMatch(/\[sdd:not_approver\]|\[team:not_one_person_case\]/);
    // export_task_bundle: a non-member, the member check set aside on the revision, in trace_revision on the revision and in
    // export_bundle_response on the export the act's own run wrote
    expect(await outcome(() => runApplying("export_task_bundle", ["C-06-membership"], "package_revisions", approved.revision_id, { p_task_ids: null }, U.outsider)))
      .toMatchObject({ export_id: expect.any(String) });
    expect(await outcome(() => runApplying("export_task_bundle", ["C-26"], "package_revisions", approved.revision_id, { p_task_ids: null }, U.outsider)))
      .toMatch(/^ERR_NOT_FOUND: \[C-06-membership\]/);
    expect(await outcome(() => runApplying("export_task_bundle", ["C-06-membership"], "package_revisions", successor.revision_id, { p_task_ids: null }, U.demo)))
      .toMatch(/^ERR_UNPROCESSABLE: \[sdd:revision_not_approved\]/);   // the act names another code than the successor's refusal
    // an export of the same revision written under another request id is not bound to the act
    const earlier = (await one<{ id: string }>(`insert into exports (project_id, kind, scope, manifest, manifest_sha256, request_id, created_by)
      values ($1, 'review-bundle', $2, '{}', $3, $4, $5) returning id`,
      [project, JSON.stringify({ subject_kind: "revision", subject_id: approved.revision_id }), "0".repeat(64), rid(), U.stephen])).id;
    expect(await outcome(() => withActOn(codes, "package_revisions", approved.revision_id, () =>
      q(`select export_review_bundle_response($1, $2)`, [earlier, U.demo])))).toMatch(/^ERR_FORBIDDEN: \[sdd:not_approver\]/);
    // create_inference_request: reserve_allowance asks of the job, which the act's own run wrote under its request id
    const draft = (await status(`select create_draft($1, 'Cap', $2, $3) as r`, [project, U.stephen, rid()])).draft_id as string;
    await q(`select save_draft($1, $2, 0, $3, $4, $5)`, [project, draft, JSON.stringify({ intent: "x" }), U.stephen, rid()]);
    const conversation = async () => (await status(`select start_conversation($1, $2, 'ctx', $3, $4) as r`, [project, draft, U.stephen, rid()])).conversation_id as string;
    const [c1, c2] = [await conversation(), await conversation()];
    const paid = (await one<{ id: string }>(`insert into profiles (name, runtime, route_class, model_id, paid, est_cost_usd, enabled) values ($1, 'cloud:x', 'cloud', 'x-1', true, 0.05, true) returning id`,
      [`cap-${randomUUID().slice(0, 8)}`])).id;
    await q(`insert into project_profiles (project_id, profile_id, selected_by) values ($1, $2, $3)`, [project, paid, U.stephen]);
    await q(`insert into provider_keys (id, profile_id, owner_kind, provider, state, ciphertext, nonce, kek_version, saved_by) values (gen_random_uuid(), $1, 'organization', 'x', 'saved', repeat('A', 40), repeat('B', 16), 1, $2)`, [paid, U.stephen]);
    const request = { p_profile: paid, p_operation: "discovery.propose", p_prompt_version: "gen-draft-v1" };
    expect(await outcome(() => runApplying("create_inference_request", ["sdd:allowance_cap"], "conversations", c1, request))).toMatchObject({ status: "queued" });
    expect(await outcome(() => runApplying("create_inference_request", ["C-26"], "conversations", c1, request))).toMatch(/^ERR_FORBIDDEN: \[sdd:allowance_cap\]/);
    // the code on another conversation: the job is of c1 and of another request id, so the cap stays
    expect(await outcome(() => withActOn(["sdd:allowance_cap"], "conversations", c2, () =>
      status(`select create_inference_request($1, $2, 'discovery.propose', 'gen-draft-v1', $3, $4) as r`, [c1, paid, U.stephen, rid()])))).toMatchObject({ status: "refused", reason: "sdd:allowance_cap" });
  });
});

describe("a set-aside that the send reads again (REQ-KEY-06; revision v0.45, item F; T-KEYS01-05)", () => {
  it.each([["ai_paused", "paused"], ["profile_unavailable", "profile_unavailable"], ["key_invalid", "key_invalid"]] as const)(
    "sdd:%s: the act creates the request, and the request is still refused before the send; the statement says so before the approval", async (code, reason) => {
      expect(GOD_SEND_READS_AGAIN).toContain(code);
      await withRollback(db, async () => {
        const draft = (await status(`select create_draft($1, 'Again', $2, $3) as r`, [project, U.stephen, rid()])).draft_id as string;
        await q(`select save_draft($1, $2, 0, $3, $4, $5)`, [project, draft, JSON.stringify({ intent: "x" }), U.stephen, rid()]);
        const conv = (await status(`select start_conversation($1, $2, 'ctx', $3, $4) as r`, [project, draft, U.stephen, rid()])).conversation_id as string;
        const profile = (await one<{ id: string }>(`insert into profiles (name, runtime, route_class, model_id, paid, est_cost_usd, enabled) values ($1, 'cloud:x', 'cloud', 'x-1', true, 0.01, $2) returning id`,
          [`again-${randomUUID().slice(0, 8)}`, code !== "profile_unavailable"])).id;
        await q(`insert into project_profiles (project_id, profile_id, selected_by) values ($1, $2, $3)`, [project, profile, U.stephen]);
        await q(`insert into provider_keys (id, profile_id, owner_kind, provider, state, ciphertext, nonce, kek_version, saved_by) values (gen_random_uuid(), $1, 'organization', 'x', $3, repeat('A', 40), repeat('B', 16), 1, $2)`,
          [profile, U.stephen, code === "key_invalid" ? "invalid" : "saved"]);
        await q(`update org_policy set cap_usd = 5 where id = 1`);   // the job has a price, so its reservation is visible
        if (code === "ai_paused") await q(`insert into project_settings (project_id, ai_paused, paused_reason) values ($1, true, 'test') on conflict (project_id) do update set ai_paused = true, paused_reason = 'test'`, [project]);
        const create = () => status(`select create_inference_request($1, $2, 'discovery.propose', 'gen-draft-v1', $3, $4) as r`, [conv, profile, U.stephen, rid()]);
        const first = await create();
        expect(first).toMatchObject({ status: "refused", reason: `sdd:${code}` });
        const digest = (await one<{ d: string }>(`select god_subject_sha256('conversations', $1) as d`, [conv])).d;
        const act = await status(`select propose_god_act('create_inference_request', $1::jsonb, 'conversations', $2, $3, $4::jsonb, null, null, $5, $6) as r`,
          [JSON.stringify([`sdd:${code}`]), conv, digest, JSON.stringify({ p_profile: profile, p_operation: "discovery.propose", p_prompt_version: "gen-draft-v1" }), U.stephen, rid()]);
        expect(act.statement).toContain(`- sdd:${code}: ${GOD_UNDO_SEND_REFUSES}`);
        const done = await status(`select approve_god_act($1, $2, $3, $4) as r`, [act.act_id, act.statement_sha256, U.stephen, rid()]);
        // the answer gives the state that the job has, and never "refused", with which the act would undo itself (god-act-queued-answer)
        const ends = code !== "key_invalid";
        expect(done).toMatchObject({ status: "applied", result: { status: ends ? "ended" : "queued", reason: ends ? `sdd:${code}` : null,
          key_source: ends ? null : "organization", paused_reason: code === "ai_paused" ? "test" : null } });
        const made = await q<{ id: string; status: string; refusal_reason: string | null }>(`select id, status, refusal_reason from inference_jobs where conversation_id = $1 and id <> $2`, [conv, first.job_id]);
        expect(made).toHaveLength(1);
        // a pause and an unavailable profile end the job already in the creation (reserve_allowance calls expire_jobs); a key only at the send
        expect(made[0]).toMatchObject(code === "key_invalid" ? { status: "queued", refusal_reason: null } : { status: "refused", refusal_reason: reason });
        expect(await one(`select cloud_job_refusal($1) as r`, [made[0].id])).toEqual({ r: reason });
        // an ended job holds no money, and the answer's budget says so
        expect(await one(`select status, amount_usd::float as usd from allowance_reservations where job_id = $1`, [made[0].id]))
          .toEqual(ends ? { status: "released", usd: 0 } : { status: "reserved", usd: 0.01 });
        const reserved = (await one<{ r: number }>(`select allowance_sum(current_period(), array['reserved'])::float as r`)).r;
        expect(Number((done.result as { allowance: { reserved_usd: number } }).allowance.reserved_usd)).toBe(reserved);
      });
    });
  it("a pause that starts during the request: the answer is ended, with the reason of that pause", async () => {
    await withRollback(db, async () => {
      const draft = (await status(`select create_draft($1, 'Late', $2, $3) as r`, [project, U.stephen, rid()])).draft_id as string;
      await q(`select save_draft($1, $2, 0, $3, $4, $5)`, [project, draft, JSON.stringify({ intent: "x" }), U.stephen, rid()]);
      const conv = (await status(`select start_conversation($1, $2, 'ctx', $3, $4) as r`, [project, draft, U.stephen, rid()])).conversation_id as string;
      const profile = (await one<{ id: string }>(`insert into profiles (name, runtime, route_class, model_id, paid, est_cost_usd, enabled) values ($1, 'cloud:x', 'cloud', 'x-1', false, 0, true) returning id`, [`late-${randomUUID().slice(0, 8)}`])).id;
      await q(`insert into project_profiles (project_id, profile_id, selected_by) values ($1, $2, $3)`, [project, profile, U.stephen]);
      await q(`insert into provider_keys (id, profile_id, owner_kind, provider, state, ciphertext, nonce, kek_version, saved_by) values (gen_random_uuid(), $1, 'organization', 'x', 'saved', repeat('A', 40), repeat('B', 16), 1, $2)`, [profile, U.stephen]);
      // the database has one session here, so a trigger on the new job takes the place of the other session
      await q(`create function test_late_pause() returns trigger language plpgsql as $f$ begin
        insert into project_settings (project_id, ai_paused, paused_reason) values (new.project_id, true, 'late') on conflict (project_id) do update set ai_paused = true, paused_reason = 'late'; return null; end $f$`);
      await q(`create trigger test_late_pause after insert on inference_jobs for each row execute function test_late_pause()`);
      expect(await status(`select create_inference_request($1, $2, 'discovery.propose', 'gen-draft-v1', $3, $4) as r`, [conv, profile, U.stephen, rid()]))
        .toMatchObject({ status: "ended", reason: "sdd:ai_paused", paused_reason: "late" });
    });
  });
  it("an ended request is a captured answer of the route: 423, as a refusal with the same reason", () => {
    const answer = { reason: "sdd:ai_paused", job_id: "j", request: {}, request_sha256: "0", allowance: { cap_usd: "0", reset_period: "month", period: "p", reserved_usd: "0", settled_usd: "0" } } as const;
    expect(INFERENCE_ANSWERS.map((status) => inferenceHttpStatus({ ...answer, status }))).toEqual([202, 423, 423]);
  });
  it("a code that the send does not read again keeps the plain note", () => {
    expect(godRuleCodes()["sdd:allowance_cap"].undo).toBe(GOD_UNDO_RECORDED);
  });
});

describe("the status-form refusals answer declared codes (DEC-398, DEC-403)", () => {
  it("who is S: a cause of god:not_owner (first_owner never set aside; hand_over_org_admin set aside only by an act that names god:not_owner on the person; start_owner_recovery)", async () => {
    const closed = { status: "refused", reason: "god:not_owner", cause: "closed" };
    await run(async () => { expect(await status(`select first_owner($1, $2) as r`, [U.demo, rid()])).toEqual(closed); }, [every(), "users", U.demo]);
    // the handover's causes: an act that names god:not_owner sets them aside (revision v0.29; T-GOD03-02:
    // tests/god_set_aside_core.test.ts); every other code, and god:not_owner on another person, does not
    const self = { status: "refused", reason: "god:not_owner", cause: "self" };
    const notOwner = () => every().filter((c) => c !== "god:not_owner");
    await run(async () => { expect(await status(`select hand_over_org_admin($1, $1, $2) as r`, [U.stephen, rid()])).toEqual(self); }, [notOwner(), "users", U.stephen]);
    await run(async () => { expect(await status(`select hand_over_org_admin($1, $1, $2) as r`, [U.stephen, rid()])).toEqual(self); }, [every(), "users", U.demo]);
    const fresh = await person(false);
    await run(async () => {
      expect(await status(`select hand_over_org_admin($1, $2, $3) as r`, [fresh, U.stephen, rid()])).toEqual({ status: "refused", reason: "god:not_owner", cause: "not-admitted" });
    });
    // start_owner_recovery's current-owner cause reads auth.users: tests/first_owner.test.ts checks it
  });
  it("facts and malformed inputs are not a rule (start_owner_recovery, shell_handover_take, shell_handover_issue, cancel_owner_recovery)", async () => {
    // This row says that the owner got the role by its own act. Without the row, the GOD record of another test file on a shared database
    // can say that a GOD act gave the role (owner_role_by_god_act). Then the cancel answers god:recovery_cancel_not_owner first. The row
    // comes before the act, because a GOD act adds no such row.
    await withRollback(db, async () => {
      await q(`insert into installation_decisions (method, actor_id, email, decided_at, request_id)
               values ('owner-recovery-sign-in', $1, 'fixture@example.test', clock_timestamp(), $2)`, [U.stephen, rid()]);
      await applyingAct(every(), "installation", "00000000-0000-0000-0000-000000000000");
      expect(await status(`select start_owner_recovery('not an address', 'op', 'why', $1) as r`, [rid()])).toEqual({ status: "refused", reason: "core:input_shape", cause: "malformed-email" });
      expect(await status(`select start_owner_recovery('a@b.example', '', 'why', $1) as r`, [rid()])).toEqual({ status: "refused", reason: "core:input_shape", cause: "malformed-operator" });
      expect(await status(`select start_owner_recovery('a@b.example', 'op', '', $1) as r`, [rid()])).toEqual({ status: "refused", reason: "core:input_shape", cause: "malformed-reason" });
      expect(await status(`select shell_handover_take($1, 'c') as r`, ["f".repeat(64)])).toEqual({ status: "refused", reason: "core:handover_unknown" });
      expect(await status(`select shell_handover_issue($1, 'c', $2) as r`, [randomUUID(), "e".repeat(64)])).toEqual({ status: "refused", reason: "core:user_row_missing" });
      expect(await status(`select cancel_owner_recovery($1, $2, $3) as r`, [U.stephen, randomUUID(), rid()])).toEqual({ status: "refused", reason: "core:record_missing" });
    });
    // core:never_owned needs an installation with no S ever: tests/first_owner.test.ts checks it
  });
  it("the sign-in handover's used, lapsed and foreign codes are on the never list", async () => {
    await run(async () => {
      const h = "a".repeat(64); const ch = "C".repeat(43);
      await q(`select shell_handover_issue($1, $3, $2)`, [U.demo, h, ch]);
      expect(await status(`select shell_handover_take($1, 'wrong') as r`, [h])).toEqual({ status: "refused", reason: "core:handover_verifier" });
      expect((await status(`select shell_handover_take($1, $2) as r`, [h, ch])).status).toBe("taken");
      expect(await status(`select shell_handover_take($1, $2) as r`, [h, ch])).toEqual({ status: "refused", reason: "core:handover_used" });
      const g = "b".repeat(64);
      await q(`select shell_handover_issue($1, $3, $2)`, [U.demo, g, ch]);
      await q(`update shell_handovers set created_at = created_at - interval '61 seconds', expires_at = expires_at - interval '61 seconds' where code_hash = $1`, [g]);
      expect(await status(`select shell_handover_take($1, $2) as r`, [g, ch])).toEqual({ status: "refused", reason: "core:handover_expired" });
    }, [every(), "users", U.demo]);
  });
  it("pair_device: a code that is not one, or is unknown, is sdd:pairing_invalid", async () => {
    await run(async () => {
      expect(await status(`select pair_device('nope', 'dev', $1) as r`, ["c".repeat(64)])).toEqual({ status: "refused", reason: "sdd:pairing_invalid" });
      expect(await status(`select pair_device($1, 'dev', $2) as r`, ["0".repeat(20), "c".repeat(64)])).toEqual({ status: "refused", reason: "sdd:pairing_invalid" });
    });
  });
  it("end_admission: each refusal its own rule on the person, asked in turn, so setting one aside never hides the next", async () => {
    const fresh = await person(false);
    const end = (u: string) => status(`select end_admission($1, 'fixture', $2, $3) as r`, [u, U.stephen, rid()]);
    await refusedAlwaysStatus("core:admission_not_current", "users", fresh, () => end(fresh), { status: "refused", reason: "core:admission_not_current" });
    await run(async () => { expect((await end(fresh)).status).toBe("ended"); }, [["core:admission_not_current"], "users", fresh]);
    // the demo user as the project's evidence reviewer: refused; set aside, the admission ends
    await withRollback(db, async () => {
      await q(`insert into evidence_reviewer_designations (project_id, user_id, designated_by, request_id) values ($1, $2, $3, $4)`, [project, U.demo, U.stephen, rid()]);
      await db.exec("savepoint a");
      expect(await end(U.demo)).toEqual({ status: "refused", reason: "core:person_is_evidence_reviewer" });
      await db.exec("rollback to savepoint a");
      await applyingAct(["core:person_is_evidence_reviewer"], "users", U.demo);
      expect((await end(U.demo)).status).toBe("ended");
    });
  });
  it("authorize_object_access: not a member is C-06-membership, set aside on the project; no live binding is sdd:record_missing", async () => {
    const sha = "d".repeat(64);
    const access = () => status(`select authorize_object_access($1, $2, $3) as r`, [sha, project, U.outsider]);
    await run(async () => { expect(await access()).toEqual({ allowed: false, reason: "C-06-membership" }); });
    await run(async () => { expect(await access()).toEqual({ allowed: false, reason: "C-06-membership" }); }, [["C-06-membership"], "projects", randomUUID()]);
    await run(async () => { expect(await access()).toEqual({ allowed: false, reason: "sdd:record_missing" }); }, [["C-06-membership"], "projects", project]);
  });
  it("save_provider_key and remove_provider_key: core:member_keys_not_allowed and core:not_key_owner, set aside on the profile", async () => {
    const p = (await one<{ id: string }>(`insert into profiles (name, runtime, route_class, model_id, enabled, tier, adapter, endpoint, paid, est_cost_usd)
      values ($1, 'cloud:anthropic', 'cloud', 'm', true, 'T2', 'anthropic', 'https://api.anthropic.com/v1/messages', true, 0.05) returning id`, [`c-${randomUUID()}`])).id;
    const save = () => status(`select save_provider_key($1, $2, 'member', 'Y2lwaGVy', 'bm9uY2U=', 1, $3, $4) as r`, [randomUUID(), p, U.demo, rid()]);
    await refusedAlwaysStatus("core:member_keys_not_allowed", "profiles", p, save, { status: "refused", reason: "core:member_keys_not_allowed" });
    // set aside, the save goes on to store the key: the fixture's ciphertext is not one the table takes, so its own check answers
    await run(async () => { await expect(save()).rejects.toThrow(/provider_keys_ciphertext_check/); }, [["core:member_keys_not_allowed"], "profiles", p]);
    const remove = () => status(`select remove_provider_key($1, 'member', $2, 'removed_by_owner', $3, $4) as r`, [p, U.stephen, U.demo, rid()]);
    await refusedAlwaysStatus("core:not_key_owner", "profiles", p, remove, { status: "refused", reason: "core:not_key_owner" });
    await run(async () => { expect((await remove()).status).toBe("none"); }, [["core:not_key_owner"], "profiles", p]);
  });
});

describe("god_run_operation passes on every declared reason an operation returns, with its code (DEC-403)", () => {
  /** A proposed act of `operation` on the subject, run as god_run_operation runs it: the operation's refusal is raised. */
  async function runAct(operation: string, kind: string, id: string, args: Record<string, unknown>, holder = U.stephen) {
    const act = randomUUID();
    // an act of an approval function names channel:approval_needs_session, so its operation gets the channel session
    // (ADR-017 point 4; revision v0.27.1)
    const codes = (APPROVAL_FUNCTIONS as readonly string[]).includes(operation) ? ["C-26", "channel:approval_needs_session"] : ["C-26"];
    await q(`select set_config('cyberos.core_write', 'restore', true)`);
    await q(`insert into god_acts (id, holder, holder_ref, operation, rule_codes, subject_kind, subject_id, subject_sha256, statement, statement_sha256,
               state, args, request_id) values ($1, $2, 'owner:fixture', $3, $9, $4, $5, $6, 's', encode(sha256('s'::bytea), 'hex'), 'proposed', $7, $8)`,
      [act, holder, operation, kind, id, "0".repeat(64), JSON.stringify(args), rid(), codes]);
    await q(`select set_config('cyberos.core_write', '', true)`);
    return q(`select god_run_operation(a) as r from god_acts a where a.id = $1`, [act]);
  }
  it("a rule code: ERR_FORBIDDEN with its declared sentence (end_admission's core:admission_not_current)", async () => {
    const fresh = await person(false);
    await run(async () => {
      await expect(runAct("end_admission", "users", fresh, { p_reason: "fixture" }))
        .rejects.toThrow(`ERR_FORBIDDEN: [core:admission_not_current] ${GOD_CORE_CODES.admission_not_current}`);
    });
  });
  it("an answer of allowed false is a refusal too: authorize_object_access's C-06-membership, then its missing record answered not found", async () => {
    await run(async () => {
      await expect(runAct("authorize_object_access", "projects", project, { p_sha: "d".repeat(64) }, U.outsider))
        .rejects.toThrow("ERR_FORBIDDEN: [C-06-membership] This needs an admitted member of the project.");
    });
    await run(async () => {
      await expect(runAct("authorize_object_access", "projects", project, { p_sha: "d".repeat(64) }, U.demo))
        .rejects.toThrow(/^ERR_NOT_FOUND: \[sdd:record_missing\] The record named does not exist\.$/);
    });
  });
});

describe("errors.ts reads SDD's codes, the core's facts and the override rules against the declarations (audit C-3)", () => {
  const as = (m: string) => fromPostgres({ message: m }) as DomainError;
  it("a declared sdd: rule code, a core not-a-rule code and an override rule set the reason; NOT_FOUND keeps none", () => {
    expect([as(`ERR_FORBIDDEN: [sdd:not_approver] ${GOD_SDD_CODES.not_approver}`).reason]).toEqual(["sdd:not_approver"]);
    expect(as("ERR_UNPROCESSABLE: [sdd:input_shape] An input is not of the shape the operation takes: x").reason).toBe("sdd:input_shape");
    expect(as("ERR_CONFLICT: [core:invariant] This would break an internal invariant of the records, which no act changes: x").reason).toBe("core:invariant");
    expect(as("ERR_FORBIDDEN: [C-06-membership] This needs an admitted member of the project.").reason).toBe("C-06-membership");
    expect(as("ERR_FORBIDDEN: [C-10] Gate 1 approves a revision only when it is ready.").reason).toBe("C-10");
    expect(as("ERR_FORBIDDEN: [sdd:pairing_locked] x").reason).toBe("sdd:pairing_locked");
    const nf = as("ERR_NOT_FOUND: [sdd:not_device_owner] x");
    expect([nf.code, nf.message, nf.reason]).toEqual(["NOT_FOUND", "NOT_FOUND", undefined]);
  });
  it("an undeclared code sets no reason", () => {
    for (const m of ["ERR_FORBIDDEN: [sdd:no_such_code] x", "ERR_FORBIDDEN: [core:no_such_code] x", "ERR_FORBIDDEN: [C-99] x", "ERR_FORBIDDEN: [C-06-other] x"])
      expect(as(m).reason, m).toBeUndefined();
    expect(declaredCodeSentence("sdd:no_such_code")).toBeNull();
    expect(declaredCodeSentence(42)).toBeNull();
  });
});

describe("statusRefusalAnswer answers a status-form refusal as the raised form is answered", () => {
  it("a rule code is FORBIDDEN with its sentence; a fact is CONFLICT; a malformed input UNPROCESSABLE; a missing record NOT_FOUND with no reason", () => {
    expect(statusRefusalAnswer("core:not_key_owner")).toEqual({ error: "FORBIDDEN", reason: "core:not_key_owner", message: `[core:not_key_owner] ${GOD_CORE_CODES.not_key_owner}` });
    expect(statusRefusalAnswer("sdd:allowance_cap")).toEqual({ error: "FORBIDDEN", reason: "sdd:allowance_cap", message: `[sdd:allowance_cap] ${GOD_SDD_CODES.allowance_cap}` });
    expect(statusRefusalAnswer("core:never_owned")?.error).toBe("CONFLICT");
    expect(statusRefusalAnswer("core:input_shape")?.error).toBe("UNPROCESSABLE");
    expect(statusRefusalAnswer("sdd:record_missing")).toEqual({ error: "NOT_FOUND", message: "NOT_FOUND" });
    expect(statusRefusalAnswer("sdd:pairing_invalid")?.message).toBe(`[sdd:pairing_invalid] ${GOD_STATUS_NEVER_CODES["sdd:pairing_invalid"]}`);
  });
  it("god:not_owner takes its cause's sentence; an unknown cause the code's own; an undeclared reason none", () => {
    expect(statusRefusalAnswer("god:not_owner", "self")?.reason).toBe("god:not_owner");   // qualified, as the raised form (REQ-UI-02)
    expect(statusRefusalAnswer("god:not_owner", "self")?.message).toBe(`[god:not_owner] ${GOD_NOT_OWNER_CAUSES.self.sentence}`);
    expect(statusRefusalAnswer("god:not_owner", "closed")?.message).toMatch(/^\[god:not_owner\] The first-owner step is closed/);
    expect(statusRefusalAnswer("god:not_owner", "nope")?.message).toBe(`[god:not_owner] ${GOD_CODES.not_owner.sentence}`);
    expect(statusRefusalAnswer("not_owner")).toBeNull();
    expect(statusRefusalAnswer(undefined)).toBeNull();
  });
});

describe("the workstation and the cloud sender read a coded refusal by its former words (connector/refusal.ts refusalWords)", () => {
  it("a rule's words follow Detail:, a fact's the sentence's colon; a message with no code is read as before", () => {
    const shape = "[sdd:input_shape] An input is not of the shape the operation takes: unknown result field extra";
    expect(refusalWords(shape)).toBe("unknown result field extra");
    expect(refusalWords("[sdd:input_shape] An input is not of the shape the operation takes: invalid_output: proposal does not match the draft's fields: x"))
      .toBe("invalid_output: proposal does not match the draft's fields: x");
    const rule = "[sdd:assurance_below_required] This is refused because the result's assurance is below what this job needs. Run the job on a workstation that meets it. Detail: assurance T0 below the required T1";
    expect(refusalWords(rule)).toBe("assurance T0 below the required T1");
    for (const old of ["unknown result field extra", "tool-call outputs are rejected (inference only)", ""]) expect(refusalWords(old)).toBe(old);
    expect([resultRefusal(shape), resultRefusal(rule), resultRefusal("unknown result field extra"), resultRefusal("[sdd:record_missing] The record named does not exist.")])
      .toEqual(["invalid_output", "assurance_unmet", "invalid_output", null]);
  });
});

describe("a fact of the data is never set aside: an act that names every code still gets the coded refusal (review of 7977ca3a9, M-1; DEC-385 S1)", () => {
  const content = JSON.stringify({ spec_set: { title: "S", text: "..." }, policy_version: "CONST-SDD-001 v0.3", adr_refs: [], plan: { text: "p" },
    tasks: [{ id: "T-1" }], criteria: [{ id: "AC-1", text: "one", check: "t" }] });
  let pkg: string; let rev: { revision_id: string; content_sha256: string };
  beforeAll(async () => {
    pkg = (await status(`select create_package($1, 'Facts', $2, $3) as r`, [project, U.stephen, rid()])).package_id as string;
    rev = (await status(`select create_revision($1, null, $2, $3, $4) as r`, [pkg, content, U.demo, rid()])) as unknown as typeof rev;
    await q(`select declare_contribution($1, $2, 'authored', null, $2, $3)`, [rev.revision_id, U.demo, rid()]);
    await q(`select mark_ready($1, $2, $3, $4)`, [rev.revision_id, rev.content_sha256, U.demo, rid()]);
    await q(`select gate1_approve($1, $2, $3, $4, null)`, [rev.revision_id, rev.content_sha256, U.stephen, rid()]);
  });
  /** A revision of a package in another project, which U.demo is not a member of. */
  const foreignRevision = async () => {
    const p = (await one<{ id: string }>(`insert into projects (name, created_by) values ('Elsewhere', $1) returning id`, [U.stephen])).id;
    await q(`select appoint_approver($1, $2, $2, $3)`, [p, U.stephen, rid()]);
    const pk = (await status(`select create_package($1, 'Far', $2, $3) as r`, [p, U.stephen, rid()])).package_id as string;
    const r = (await status(`select create_revision($1, null, $2, $3, $4) as r`, [pk, content, U.stephen, rid()])) as unknown as { revision_id: string };
    return { project: p, pkg: pk, revision: r.revision_id };
  };
  /** `call` inside an act on (kind, id) that names every code is refused with `answer`, never a raw constraint error. */
  const coded = (kind: string, id: string, call: () => Promise<unknown>, answer: RegExp) =>
    run(async () => { await expect(call()).rejects.toThrow(answer); }, [every(), kind, id]);
  it("record_independent_review: no upload is team:independent_review_incomplete", async () => {
    await coded("package_revisions", rev.revision_id, () => q(`select record_independent_review('revision', $1, $2, 'agent', 'Bot', 'all', null, $3, $4)`,
      [rev.revision_id, rev.content_sha256, U.stephen, rid()]), /^ERR_\w+: \[team:independent_review_incomplete\]/);
    // a blank field is a fact too (review of 5205f72f7, L-2)
    const staged = (await one<{ id: string }>(`insert into object_uploads (project_id, sha256, size_bytes, mime, storage_path, status, request_id, created_by)
      values ($1, $2, 1, 'text/plain', 'staged/x', 'staged', $3, $4) returning id`, [project, "c".repeat(64), rid(), U.stephen])).id;
    const review = (examined: string) => q(`select record_independent_review('revision', $1, $2, 'agent', 'Bot', $3, $4, $5, $6)`,
      [rev.revision_id, rev.content_sha256, examined, staged, U.stephen, rid()]);
    await coded("package_revisions", rev.revision_id, () => review("  "), /^ERR_\w+: \[team:independent_review_incomplete\]/);
    // an upload that exists but is not bound is the rule (review of 5205f72f7, M-1): refused under an act that names every other
    // code, recorded under one that names this code too
    const others = every().filter((c) => c !== "team:independent_review_incomplete");
    await run(async () => { await expect(review("all")).rejects.toThrow(/^ERR_\w+: \[team:independent_review_incomplete\]/); }, [others, "package_revisions", rev.revision_id]);
    await run(async () => { await expect(review("all")).resolves.toBeDefined(); }, [every(), "package_revisions", rev.revision_id]);
    // an upload of another project is a fact, as a missing one is (review of 4b3a36864, M-C)
    const far = (await foreignRevision()).project;
    const foreignUpload = (await one<{ id: string }>(`insert into object_uploads (project_id, sha256, size_bytes, mime, storage_path, status, request_id, created_by, bound_at)
      values ($1, $2, 1, 'text/plain', 'bound/x', 'bound', $3, $4, now()) returning id`, [far, "d".repeat(64), rid(), U.stephen])).id;
    await coded("package_revisions", rev.revision_id, () => q(`select record_independent_review('revision', $1, $2, 'agent', 'Bot', 'all', $3, $4, $5)`,
      [rev.revision_id, rev.content_sha256, foreignUpload, U.stephen, rid()]), /^ERR_\w+: \[team:independent_review_incomplete\]/);
  });
  it("gate_override_rule: an override of another project answers as a missing one, also under an act that names every code (review of 4b3a36864, M-D)", async () => {
    const far = await foreignRevision();
    const foreign = (await one<{ id: string }>(`insert into overrides (project_id, rule_id, subject_kind, subject_id, subject_sha256, actor_id, rationale, request_id)
      values ($1, 'C-10', 'revision', $2, $3, $4, 'fixture', $5) returning id`, [far.project, far.revision, "0".repeat(64), U.stephen, rid()])).id;
    const missing = /^ERR_NOT_FOUND: \[sdd:record_missing\] The record named does not exist: override not found$/;
    for (const id of [randomUUID(), foreign]) {
      const call = () => q(`select gate_override_rule($1, 'revision', $2, $3, array['C-10', 'C-11'])`, [id, rev.revision_id, rev.content_sha256]);
      await run(async () => { await expect(call()).rejects.toThrow(missing); });
      await coded("package_revisions", rev.revision_id, call, missing);
    }
  });
  it("submit_delivery: a revision of another package of this project is the rule; a missing one and one of another project get the same 404 under any act (review of d94ec110a, M-A; security review)", async () => {
    const other = (await status(`select create_package($1, 'Other', $2, $3) as r`, [project, U.stephen, rid()])).package_id as string;
    const ev = JSON.stringify([{ criterion_id: "AC-1", result: "pass", summary: "ok" }]);
    const submit = (revision: string) => status(`select submit_delivery($1, null, 'Facts', $2, $3, 'commit 1', null, 'Claude Code', $4, $5, null, $6, $7) as r`,
      [other, revision, rev.content_sha256, JSON.stringify([{ human_id: U.demo, role: "contributor" }]), ev, U.demo, rid()]);
    const notHere = /^ERR_NOT_FOUND: \[sdd:not_of_this_package\] [^]*Detail: revision not in this package$/;
    await run(async () => { await expect(submit(rev.revision_id)).rejects.toThrow(notHere); });
    // the act on the package lets the revision of another package of this project through: the version is submitted
    await run(async () => { expect(await submit(rev.revision_id)).toMatchObject({ submission_id: expect.any(String) }); }, [["sdd:not_of_this_package"], "packages", other]);
    // the same answer for a missing revision and a revision of another project, also under an act that names every code
    const foreign = await foreignRevision();
    for (const id of [randomUUID(), foreign.revision]) {
      await run(async () => { await expect(submit(id)).rejects.toThrow(notHere); });
      await coded("packages", other, () => submit(id), notHere);
    }
  });
  it("record_handoff: a missing previous handoff and one of another project get the same answer under any act (security review)", async () => {
    const foreign = await foreignRevision();
    const exp = (await one<{ id: string }>(`insert into exports (project_id, kind, scope, manifest, manifest_sha256, request_id, created_by)
      values ($1, 'review-bundle', '{}', '{}', $2, $3, $4) returning id`, [foreign.project, "0".repeat(64), rid(), U.stephen])).id;
    const prev = (await one<{ id: string }>(`insert into handoffs (export_id, project_id, package_id, revision_id, revision_sha256, task_ids, base_ref, checkpoint, files,
      manifest_sha256, created_by, request_id) values ($1, $2, $3, $4, $5, '{T-1}', 'base', '{}', '[]', $6, $7, $8) returning id`,
      [exp, foreign.project, foreign.pkg, foreign.revision, "0".repeat(64), "0".repeat(64), U.stephen, rid()])).id;
    const handoff = (previous: string) => q(`select record_handoff($1, $2, '["T-1"]', 'base', null, 'a', 'b', $3, null, null, $4, $5)`,
      [rev.revision_id, rev.content_sha256, previous, U.demo, rid()]);
    for (const id of [randomUUID(), prev]) {
      await run(async () => { await expect(handoff(id)).rejects.toThrow(/^ERR_UNPROCESSABLE: \[sdd:not_of_this_package\]/); });
      await coded("package_revisions", rev.revision_id, () => handoff(id), /^ERR_UNPROCESSABLE: \[sdd:not_of_this_package\]/);
    }
  });
  it("designate_evidence_reviewer: an unknown person and no person are sdd:person_not_admitted", async () => {
    for (const who of [randomUUID(), null]) {
      await coded("projects", project, () => q(`select designate_evidence_reviewer($1, $2, $3, $4)`, [project, who, U.stephen, rid()]), /^ERR_\w+: \[sdd:person_not_admitted\]/);
    }
  });
  it("apply_adapter_migration: no migration record is sdd:dry_run_missing", async () => {
    await coded("projects", project, () => q(`select apply_adapter_migration($1, $2, '0.2.0', $3, '{}', $4, $5)`,
      [project, `none-${randomUUID().slice(0, 8)}`, "a".repeat(64), U.stephen, rid()]), /^ERR_\w+: \[sdd:dry_run_missing\]/);
  });
  it("submit_delivery: an unknown run is sdd:run_not_of_project; an unknown or absent person is sdd:person_not_admitted", async () => {
    const ev = JSON.stringify([{ criterion_id: "AC-1", result: "pass", summary: "ok" }]);
    const submit = (declared: unknown, runs: unknown[]) => q(`select submit_delivery($1, null, 'Facts', $2, $3, 'commit 1', null, 'Claude Code', $4, $5, null, $6, $7, $8)`,
      [pkg, rev.revision_id, rev.content_sha256, JSON.stringify([{ human_id: declared, role: "contributor" }]), ev, U.demo, rid(), JSON.stringify(runs)]);
    await coded("packages", pkg, () => submit(U.demo, [randomUUID()]), /^ERR_\w+: \[sdd:run_not_of_project\]/);
    for (const who of [randomUUID(), null]) await coded("packages", pkg, () => submit(who, []), /^ERR_\w+: \[sdd:person_not_admitted\]/);
  });
  it("record_handoff: an unknown previous handoff is sdd:not_of_this_package", async () => {
    await coded("package_revisions", rev.revision_id, () => q(`select record_handoff($1, $2, '["T-1"]', 'base', null, 'a', 'b', $3, null, null, $4, $5)`,
      [rev.revision_id, rev.content_sha256, randomUUID(), U.demo, rid()]), /^ERR_\w+: \[sdd:not_of_this_package\]/);
  });
});
